/* Fictional deputies. Each one has its own temperament, schedule and panic threshold. */
(function (KG) {
  const M = KG.map, buf = { x: 0, y: 0 };
  const SAY_CALM = ['Fjalën e kam unë!', 'Replikë!', 'Procedurë!', 'Ku është kuorumi?', 'Kjo është skandal!', 'Po votojmë?', 'Kafja u ftoh!', 'Kush e mori mikrofonin?', 'Kërkoj pauzë!'],
    SAY_FEAR = ['Ikni!', 'Uaaa!', 'Jo mua!', 'Sigurimi!', 'Te dera!', 'Unë abstenoj!', 'Ndihmë!', 'Votova kundër!'],
    SAY_HIT = ['Au!', 'Ouu!', 'Faqja ime!', 'Pse unë?!', 'Uh!'], SAY_UP = ['Ku jam?', 'Pashë yje!', 'Do të ankohem!', 'Mjaft më!'];
  const UNTOUCHABLE = ['hit', 'fall', 'dazed', 'jump', 'rise'];
  const SIT_BENCH = 88, SIT_BACK = 76; // visible height above the desk edge

  class Deputy {
    // mode: 'floor' (walks), 'bench' (faces the hall) or 'back' (seen from behind)
    constructor(sheet, mode, x, y, z) {
      Object.assign(this, {
        sheet, mode, x, y, z, home: y, row: 0, face: x < 836 ? 1 : -1, state: mode === 'floor' ? 'idle' : mode, t: KG.rnd(0, 3), anim: KG.rnd(0, 5),
        vx: 0, vy: 0, immune: 0, lift: 0, stepT: 0, stuck: 0, duck: 0, back: false, excited: false, hideAt: false, stun: 0,
        nerve: KG.rnd(.6, 1.4), pace: KG.rnd(52, 84), run: KG.rnd(150, 205), hold: KG.rnd(1, 4), sayT: KG.rnd(2, 14)
      });
      const a = KG.ATLAS.sheets[sheet]; this.an = a.anims; this.h = a.h * 2;
    }
    get seated() { return this.state === 'bench' || this.state === 'back'; }
    get headX() { return this.x; }
    get headY() { return this.y - this.lift - (this.state === 'bench' ? SIT_BENCH : this.state === 'back' ? SIT_BACK : this.h) + this.duck * 40; }
    get target() {
      if (this.immune > 0 || UNTOUCHABLE.includes(this.state)) return false;
      if (!this.seated) return true; // standing on the floor
      // Kuvendi 2: seated deputies can be slapped in place; on hit they leap to the floor and join the crowd.
      return true;
    }
    get depth() {
      if (this.state === 'bench') return [304, 322, 296][this.row];
      return this.state === 'back' ? this.z : this.state === 'jump' ? 1500 : this.y;
    }
    set(s) { this.state = s; this.t = 0; }
    say(list, d) { if (KG.fx.bubbles.length < 4) KG.fx.say(this, KG.pick(list), d || 1.3, true); }
    walkTo(x, y) { this.field = M.field(x, y, this.field); }

    // Pick the best of a few random places: far from the player, roughly "away".
    escape(w) {
      const p = w.player; let best = null, bs = -1e9;
      for (let i = 0; i < 7; i++) {
        const s = M.randomSpot(), away = (s.x - this.x) * (this.x - p.x) + (s.y - this.y) * (this.y - p.y) > 0 ? 160 : 0;
        const v = Math.min(Math.hypot(s.x - p.x, s.y - p.y), 620) - Math.hypot(s.x - this.x, s.y - this.y) * .35 + away;
        if (v > bs) { bs = v; best = s; }
      }
      this.hideAt = Math.random() < .22; // some duck behind the front desks instead
      if (this.hideAt) best = { x: KG.rnd(540, 1130), y: 656 };
      this.walkTo(best.x, best.y);
    }
    flee(w, time) { this.duck = 0; this.set('flee'); this.hold = time; this.escape(w); }
    // Kuvendi 2: a seated deputy that is scared leaps out of the seat to run.
    scare(w) {
      if (!this.target || this.state === 'flee' || this.state === 'panic' || this.state === 'hide') return;
      if (this.seated) { this.leap(); this.flee(w, KG.rnd(2.2, 4.5)); if (Math.random() < .45) KG.fx.papers(this.x, this.y, KG.pick([1, 2, 3])); if (Math.random() < .3) { this.say(SAY_FEAR); KG.audio.play('yelp'); } return; }
      if (Math.random() < .3) { this.set('panic'); this.hold = KG.rnd(.35, .8); } else this.flee(w, KG.rnd(2.2, 4.5));
      if (Math.random() < .45) KG.fx.papers(this.x, this.y, KG.pick([1, 2, 3])); else if (Math.random() < .2) KG.fx.bottle(this.x, this.y);
      if (Math.random() < .3) { this.say(SAY_FEAR); KG.audio.play('yelp'); }
    }
    hit(w, dir, knock, stun) {
      // Kuvendi 2: a deputy hit while still in their seat vaults onto the floor mid-hit.
      if (this.seated) this.leap();
      this.set('hit'); this.vx = dir * knock; this.face = -dir; this.stun = stun; this.duck = 0;
      KG.fx.papers(this.x, this.y, 2 + (Math.random() * 3 | 0)); if (Math.random() < .35) KG.fx.bottle(this.x, this.y);
      if (Math.random() < .5) this.say(SAY_HIT, .9); KG.audio.play('yelp');
    }
    leap() { // vault over the desk to join the crowd on the floor
      let x = this.x, y = 560;
      if (this.mode === 'back') { x = x < 836 ? (x < 420 ? 400 : 455) : (x > 1252 ? 1272 : 1217); y = KG.clamp(this.home, 745, 830); }
      for (let i = 0; i < 24 && !M.free(x, y); i++) y += 5;
      if (!M.free(x, y)) { x = M.randomSpot().x; y = M.randomSpot().y; }
      this.from = { x: this.x, y: this.y + this.h - (this.mode === 'back' ? SIT_BACK : SIT_BENCH) }; this.to = { x, y };
      KG.fx.papers(this.x, this.y + 20, 3); KG.audio.play('hop'); this.duck = 0; this.mode = 'floor'; this.set('jump');
    }

    update(dt, w) {
      this.t += dt; this.anim += dt; this.immune -= dt;
      const p = w.player, dx = this.x - p.x, dy = this.y - p.y, d = Math.hypot(dx, dy * 1.2) || 1;
      if ((this.sayT -= dt) < 0) { this.sayT = KG.rnd(9, 26); if (w.chaos < 40 && Math.random() < .5 && (this.seated || this.state === 'talk' || this.state === 'idle')) this.say(SAY_CALM, 1.8); }
      switch (this.state) {
        case 'bench': { // sits, gestures, ducks under the desk when trouble is close
          const near = Math.abs(dx) < 130 && p.y < 660 && p.aggro > 0;
          this.duck += ((near ? 1 : 0) - this.duck) * Math.min(1, dt * 9); this.excited = near || w.chaos > 30 * this.nerve; return;
        }
        case 'back': this.excited = w.chaos > 35 * this.nerve; return;
        case 'jump': {
          const k = Math.min(1, this.t / .55); this.x = this.from.x + (this.to.x - this.from.x) * k; this.y = this.from.y + (this.to.y - this.from.y) * k;
          this.lift = Math.sin(k * Math.PI) * 70;
          if (k === 1) { this.lift = 0; this.immune = .4; KG.fx.dust(this.x, this.y, 5); this.flee(w, 3); }
          return;
        }
        case 'hit': M.move(this, this.vx * dt, 0); this.vx *= 1 - 4 * dt; if (this.t > .2) this.set('fall'); return;
        case 'fall': M.move(this, this.vx * dt, 0); this.vx *= 1 - 6 * dt; if (this.t > .22) { this.set('dazed'); KG.fx.dust(this.x, this.y, 4); } return;
        case 'dazed': if (this.t > this.stun) { this.set('rise'); if (Math.random() < .4) this.say(SAY_UP, 1.2); } return;
        case 'rise': if (this.t > .35) { this.immune = 1.6; this.flee(w, KG.rnd(3, 5)); } return;
        case 'panic':
          this.face = dx > 0 ? -1 : 1; if (Math.random() < dt * 5) KG.fx.sweat(this.x, this.y - this.h + 20);
          if (this.t > this.hold) this.flee(w, KG.rnd(2, 4)); return;
        case 'hide':
          this.duck = Math.min(1, this.duck + dt * 6);
          if ((d < 70 && this.t > .4) || (this.t > this.hold && d > 200)) this.flee(w, 3); return;
      }

      if (this.state !== 'flee') {
        const threat = ((p.aggro > 0 ? 190 : Math.hypot(p.vx, p.vy) > 120 ? 95 : 0) + w.chaos * .7) * this.nerve;
        if (threat > 60 && d < threat && p.state !== 'grabbed' && !w.over) { this.scare(w); return; }
      }
      if (this.state === 'idle' || this.state === 'talk') {
        if (this.t > this.hold) {
          const r = Math.random(); this.hold = KG.rnd(1.5, 4.5);
          if (r < .5) { const s = M.randomSpot(); if (w.crowd(s.x, s.y) < 3) { this.walkTo(s.x, s.y); this.set('walk'); this.hold = 14; } }
          else if (r < .85) this.set('talk'); else { this.face *= -1; this.set('idle'); }
        }
        const o = this.state === 'talk' && w.neighbour(this); if (o) this.face = o.x > this.x ? 1 : -1;
        this.separate(w, dt); return;
      }

      // Walking or fleeing along the path field.
      const flee = this.state === 'flee', left = M.steer(this.field, this.x, this.y, buf);
      const sp = flee ? this.run * (1 + w.chaos * .0016) : this.pace * (w.chaos > 40 ? 1.5 : 1);
      let mx = buf.x, my = buf.y;
      if (flee && d < 130) { mx += dx / d * .9; my += dy / d * .7; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; }
      const a = Math.min(1, dt * 9); this.vx += (mx * sp - this.vx) * a; this.vy += (my * sp * .8 - this.vy) * a;
      this.stuck = M.move(this, this.vx * dt, this.vy * dt) ? 0 : this.stuck + dt;
      if (Math.abs(this.vx) > 14) this.face = this.vx > 0 ? 1 : -1;
      this.back = this.vy < -30 && Math.abs(this.vy) > Math.abs(this.vx) * 1.5;
      if (flee) {
        if ((this.stepT -= dt) < 0) { this.stepT = .3; KG.fx.dust(this.x, this.y, 1); }
        if (left < 30 && this.hideAt) { this.hideAt = false; this.back = false; this.set('hide'); this.hold = KG.rnd(3, 6); return; }
        if (left < 30 || this.stuck > .35) { this.stuck = 0; if (d < 260) this.escape(w); else this.rest(KG.rnd(.6, 2)); }
        else if (this.t > this.hold && d > 260) this.rest(KG.rnd(.5, 2));
      } else if (left < 22 || this.t > this.hold || this.stuck > .5) { this.stuck = 0; this.rest(KG.rnd(1.5, 5), Math.random() < .6 ? 'talk' : 'idle'); }
      this.separate(w, dt);
    }
    rest(time, s) { this.set(s || 'idle'); this.hold = time; this.back = false; }
    separate(w, dt) {
      for (const o of w.npcs) {
        if (o === this || o.seated) continue;
        const dx = this.x - o.x, dy = this.y - o.y;
        if (Math.abs(dx) < 34 && Math.abs(dy) < 16) M.move(this, (dx >= 0 ? 40 : -40) * dt, (dy >= 0 ? 24 : -24) * dt);
      }
    }

    frame() {
      const a = this.an, loop = (n, f) => a[n][(this.anim * f | 0) % a[n].length];
      switch (this.state) {
        case 'bench': return this.excited ? (this.anim * 1.7 % 3 < 1.6 ? a.panic[0] : a.talk[0]) : this.anim * .5 % 2 < .7 ? a.talk[0] : a.idle[0];
        case 'back': return a.back[0];
        case 'talk': return this.anim * 2 % 2 < 1.2 ? a.talk[0] : a.idle[0];
        case 'walk': return this.back ? a.back[0] : loop('walk', 7);
        case 'flee': return this.back ? a.back[0] : loop('run', 11);
        case 'panic': case 'jump': case 'hide': return a.panic[0];
        case 'hit': return a.hit[0];
        case 'fall': return a.fall[0];
        case 'dazed': return a.sit[0];
        case 'rise': return this.t < .16 ? a.sit[0] : a.hit[0];
      }
      return a.idle[0];
    }
    draw(g) {
      const beat = f => (this.anim * f | 0) & 1; let y = this.y - this.lift, flip = this.face < 0;
      if (this.state === 'bench') y += this.h - SIT_BENCH + this.duck * 46 + (this.excited ? beat(8) * 2 : 0);
      else if (this.state === 'back') y += this.h - SIT_BACK - (this.excited ? beat(7) * 4 : 0);
      else if (this.state === 'hide') y += this.duck * 50;
      else if (this.state === 'panic') y -= beat(12) * 4;
      else if (this.back) { flip = !!beat(this.state === 'flee' ? 9 : 5); y -= flip ? 2 : 0; }
      if (this.immune > 0 && this.state === 'flee' && beat(14)) g.globalAlpha = .6;
      KG.drawSprite(g, this.sheet, this.frame(), this.x, y, flip); g.globalAlpha = 1;
      if (this.state === 'dazed') KG.fx.orbit(g, this.x, this.y - this.h * .68, this.anim);
    }
  }
  KG.Deputy = Deputy;
})(window.KG);
