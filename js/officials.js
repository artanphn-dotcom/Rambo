/* Kuvendi 2: the Speaker and the Prime Minister can be slapped.
   One slap hurls them off the desk; they run around the hall in panic;
   3 hits total knocks them out and they are escorted back to their seat. */
(function (KG) {
  const M = KG.map, buf = { x: 0, y: 0 };
  const VIP_HITS = 3;
  const VIP_LINES = {
    speaker: ['E turpshme!', 'Ju lutem, qetësi!', 'Pse mua?!', 'Kjo është krim!'],
    pm: ['Vazhdoni.', 'Hm.', 'Unë kam imunitet!', 'Kush më thirri?']
  };
  const SAY_UP = ['Ku jam?', 'Pashë yje!', 'Do të ankohem!', 'Mjaft më!'];
  const SAY_FEAR = ['Ikni!', 'Uaaa!', 'Sigurimi!', 'Te dera!', 'Ndihmë!'];
  // Sequences of [frame, seconds] for the two reference sheets (8x3 and 6x2).
  const GAVEL = [[16, .18], [17, .2], [19, .16], [18, .16], [19, .16], [18, .14], [19, .4]];
  const CALM = [[9, .5], [10, .7], [9, .3]], TALK = [[20, .2], [21, .25], [20, .2], [21, .3], [20, .3]],
    POINT = [[13, .3], [14, .25], [13, .3], [14, .4]],
    ARMS = [[11, .3], [12, .25], [11, .3], [12, .3], [11, .3]], SUMMON = [[15, .25], [22, .5], [5, .25], [22, .5]];
  const IDLE = [[[0, 2.2], [2, .14], [0, 1.6], [1, 1.2]], [[8, 2], [7, 1], [0, 1.5]], [[4, .18], [0, .18], [6, .2], [0, 1.4]]];
  const UNBOTHERED = [[[0, 3], [1, .2], [0, 2.2]], [[3, 3.2], [4, 2.5]], [[6, 2.8], [4, 1.2]], [[7, .8], [8, 1.5], [9, .7], [7, .5], [10, 1]], [[1, .4], [2, 2.6], [1, .3]], [[4, 1], [5, 2.8], [4, .6]]];
  const SHAME = 'E turpshme!', SHAME_R = 'Turp, zoti Haradinaj!', PAUSE = 'Pauzë disa minuta!';
  const CLIP = { 'Sigurimi!': 'call_security', [PAUSE]: 'pause_few_minutes', [SHAME]: 'shameful', [SHAME_R]: 'shame_mr_haradinaj' };
  const QUIET = 'Ju lutem, qetësi!', SIT = 'Deputetë, uluni në vendet tuaja!', STOP = 'Mos më detyroni ta ndërpres seancën!', RING = 'Kjo nuk është ring!', SEC = 'Sigurimi!', END = 'Ndërpritet seanca!';

  // A VIP official who can be slapped. One slap hurls them off the desk;
  // they flee around the hall like the other deputies; 3 hits total
  // knocks them out and they are escorted back to their seat after a while.
  class VIP {
    constructor(name, kind, drawX, drawY, deskX, deskY, h, sheet) {
      this.name = name; this.kind = kind;
      this.drawX = drawX; this.drawY = drawY;
      this.x = deskX; this.y = deskY;
      this.homeX = deskX; this.homeY = deskY;
      this.h = h;
      this.hits = 0; this.state = 'desk';
      this.from = null; this.to = null;
      this.vx = 0; this.vy = 0; this.lift = 0;
      this.face = kind === 'speaker' ? -1 : 1;
      this.anim = KG.rnd(0, 5); this.t = 0; this.ko = 0; this.koT = 0;
      this.immune = 0; this.stun = 0; this.hold = 0; this.duck = 0; this.back = false;
      this.rest = KG.rnd(1, 4); this.escorted = false;
      this.sheet = sheet; this.an = KG.ATLAS.sheets[sheet].anims;
      this.h = KG.ATLAS.sheets[sheet].h || h; // match the sprite-sheet anchor
      this.d = { x: 0, y: 0 }; // scratch for steer
    }
    // At the desk they sit behind their dais; on the floor they draw in world order.
    get depth() { return this.seated ? (this.kind === 'speaker' ? 295 : 321) : this.y; }
    get seated() { return this.state === 'desk'; }
    get headX() { return this.seated ? this.drawX : this.x; }
    // Collision point: use the visible sprite anchor while seated, feet position while moving.
    get hitX() { return this.seated ? this.drawX : this.x; }
    // The player attacks from the floor in front of the dais, so use the
    // interaction point rather than the sprite's upper-body screen position.
    get hitY() { return this.seated ? (this.kind === 'speaker' ? 470 : 540) : this.y; }
    get target() {
      if (this.koT > 0 || this.immune > 0) return false;
      if (['fall', 'dazed', 'rise', 'jump'].includes(this.state)) return false;
      return true;
    }
    get headY() {
      if (this.state === 'desk') return this.drawY - this.h * .78;
      return this.y - this.lift - this.h;
    }
    get frame() {
      const a = this.an, idle = a.idle || [0],
        loop = (n, f) => { const s = a[n] || idle; return s[(this.anim * f | 0) % s.length]; };
      switch (this.state) {
        case 'desk': return idle[0];
        case 'hit': return (a.hit || idle)[0];
        case 'jump': return (a.panic || idle)[0];
        case 'fall': return (a.fall || idle)[0];
        case 'dazed': return (a.sit || idle)[0];
        case 'rise': return this.t < .16 ? (a.sit || idle)[0] : (a.hit || idle)[0];
        case 'flee': return this.back ? (a.back || idle)[0] : loop('run', 12);
        case 'home': return this.back ? (a.back || idle)[0] : loop('walk', 8);
        case 'panic': return (a.panic || idle)[0];
      }
      return loop('walk', 8);
    }

    // Hurl off the desk: vault to the nearest open floor spot.
    leap() {
      // Use the visible desk position as the jump origin, not the hidden anchor.
      const ox = this.seated ? this.drawX : this.x;
      const oy = this.seated ? this.drawY + this.h - 18 : this.y;
      let x = ox, y = this.kind === 'speaker' ? 560 : 540;
      for (let i = 0; i < 40 && !M.free(x, y); i++) y += 6;
      if (!M.free(x, y)) { const s = M.randomSpot(); x = s.x; y = s.y; }
      this.x = ox; this.y = oy;
      this.from = { x: ox, y: oy };
      this.to = { x, y };
      this.field = M.field(x, y);
      KG.fx.papers(ox, oy + 20, 3); KG.audio.play('hop');
      this.state = 'jump'; this.t = 0; this.immune = .4;
    }
    // Pick the best of a few random places: far from the player, roughly "away".
    escape(w) {
      const p = w.player; let best = null, bs = -1e9;
      for (let i = 0; i < 7; i++) {
        const s = M.randomSpot(), away = (s.x - this.x) * (this.x - p.x) + (s.y - this.y) * (this.y - p.y) > 0 ? 160 : 0;
        const v = Math.min(Math.hypot(s.x - p.x, s.y - p.y), 620) - Math.hypot(s.x - this.x, s.y - this.y) * .35 + away;
        if (v > bs) { bs = v; best = s; }
      }
      this.field = M.field(best.x, best.y);
    }
    flee(w, time) {
      this.duck = 0; this.state = 'flee'; this.hold = time; this.escape(w);
      // Preserve koT so a VIP who has taken three hits still returns home.
    }
    scare(w) {
      if (!this.target) return;
      if (this.state === 'flee') { this.hold += 2; return; }
      if (this.state === 'desk') this.leap();
      this.flee(w, KG.rnd(2.5, 5));
      if (Math.random() < .5) KG.fx.papers(this.x, this.y, 2);
      if (Math.random() < .4) { KG.fx.say(this, KG.pick(SAY_FEAR), 1.3, true); KG.audio.play('yelp'); }
    }
    hit(w, dir, knock, stun) {
      const wasSeated = this.seated;
      this.hits++; this.ko++;
      this.face = -dir;
      this.t = 0; this.immune = .4;
      KG.fx.papers(this.x, this.y, 2 + (Math.random() * 3 | 0));
      if (Math.random() < .35) KG.fx.bottle(this.x, this.y);
      if (Math.random() < .6) KG.fx.say(this, KG.pick(VIP_LINES[this.kind]), 1.2, true);
      KG.audio.play('yelp');
      if (this.ko >= VIP_HITS) {
        this.ko = 0; this.koT = 14; this.escorted = true;
        KG.ui.banner(this.name.toUpperCase() + ' U SHKUA NË DOLL!', 'total');
        KG.audio.play('chaos');
      }
      if (wasSeated) {
        // Do not overwrite jump with "hit": the jump is what moves them off the dais.
        this.leap();
        this.vx = dir * knock;
        this.pendingKnock = true;
      } else {
        this.state = 'hit';
        this.vx = dir * knock;
      }
    }
    // Head back to the desk. Walk to a spot in front of the desk, then snap to it.
    goHome() {
      this.state = 'home';
      const hx = this.kind === 'speaker' ? 846 : 700, hy = this.kind === 'speaker' ? 480 : 540;
      let f = M.field(hx, hy);
      if (f[0] === 65535) f = M.field(this.kind === 'speaker' ? 846 : 700, 620); // fallback
      this.field = f;
      this.rest = KG.rnd(1, 3);
      this.ko = 0; this.escorted = false; this.koT = 0;
    }
    update(dt, w) {
      this.t += dt; this.anim += dt; this.immune -= dt;
      const p = w.player;
      const dx = this.x - p.x, dy = this.y - p.y, d = Math.hypot(dx, dy * 1.2) || 1;
      switch (this.state) {
        case 'desk': {
          if (this.escorted) this.goHome();
          if (this.koT > 0) this.koT -= dt;
          return;
        }
        case 'jump': {
          const k = Math.min(1, this.t / .55);
          this.x = this.from.x + (this.to.x - this.from.x) * k;
          this.y = this.from.y + (this.to.y - this.from.y) * k;
          this.lift = Math.sin(k * Math.PI) * 70;
          if (k === 1) { this.lift = 0; this.immune = .4; KG.fx.dust(this.x, this.y, 5); this.flee(w, 3); }
          return;
        }
        case 'hit': {
          M.move(this, this.vx * dt, 0); this.vx *= 1 - 4 * dt;
          if (this.t > .2) { this.state = 'fall'; this.t = 0; }
          return;
        }
        case 'fall': {
          M.move(this, this.vx * dt, 0); this.vx *= 1 - 6 * dt;
          if (this.t > .22) { this.state = 'dazed'; this.t = 0; this.stun = this.koT > 0 ? 1.2 : 2.5; KG.fx.dust(this.x, this.y, 4); }
          return;
        }
        case 'dazed': {
          if (this.t > this.stun) { this.state = 'rise'; this.t = 0; if (Math.random() < .4) KG.fx.say(this, KG.pick(SAY_UP), 1.2, true); }
          return;
        }
        case 'rise': {
          if (this.t > .35) { this.immune = 1.6; this.flee(w, KG.rnd(2.5, 4.5)); }
          return;
        }
        case 'flee': case 'home': {
          const flee = this.state === 'flee';
          const left = M.steer(this.field, this.x, this.y, this.d);
          let mx = this.d.x, my = this.d.y;
          if (flee && d < 130) { mx += dx / d * .9; my += dy / d * .7; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; }
          const sp = flee ? 185 : 140;
          const a = Math.min(1, dt * 9);
          this.vx += (mx * sp - this.vx) * a; this.vy += (my * sp * .8 - this.vy) * a;
          M.move(this, this.vx * dt, this.vy * dt);
          if (Math.abs(this.vx) > 14) this.face = this.vx > 0 ? 1 : -1;
          this.back = this.vy < -30 && Math.abs(this.vy) > Math.abs(this.vx) * 1.5;
          if (flee) {
            if (left < 30 || this.t > this.hold) {
              if (this.koT > 0 || this.escorted) { this.goHome(); return; }
              this.rest = KG.rnd(1.5, 4); this.t = 0; this.state = 'rest';
            }
          } else {
            if (left < 30) {
              this.state = 'desk'; this.x = this.homeX; this.y = this.homeY; this.vx = this.vy = 0;
              this.hits = 0; this.ko = 0; this.koT = 0;
              KG.fx.text('MË RIET NË VEND', this.x, this.y - this.h - 8, '#7fd0ff', 14);
              return;
            }
            if (this.t > 10) this.goHome(); // don't wander forever
          }
          return;
        }
        case 'rest': {
          this.rest -= dt;
          if (this.rest <= 0) {
            if (this.koT > 0 || this.escorted) { this.koT -= 0; this.goHome(); }
            else this.flee(w, KG.rnd(2, 4));
          }
          return;
        }
      }
      // Panic when the player gets too close.
      if (this.state === 'flee' || this.state === 'rest') {
        const threat = ((p.aggro > 0 ? 190 : Math.hypot(p.vx, p.vy) > 120 ? 95 : 0) + w.chaos * .7);
        if (threat > 60 && d < threat && p.state !== 'grabbed' && !w.over && this.target) this.scare(w);
      }
    }
    draw(g) {
      const beat = f => (this.anim * f | 0) & 1;
      if (this.state === 'desk') {
        KG.drawSprite(g, this.sheet, this.an.idle[0], this.drawX, this.drawY, false);
        // VIP hit counter while at the desk
        if (this.ko > 0) {
          g.font = '16px "Kuvendi Arcade"'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = 4; g.strokeStyle = '#0b0a14'; g.fillStyle = '#ff4b3a';
          g.strokeText(this.ko + '/' + VIP_HITS, this.x, this.headY - 8); g.fillText(this.ko + '/' + VIP_HITS, this.x, this.headY - 8);
        }
        return;
      }
      let y = this.y - this.lift, flip = this.face < 0;
      if (this.back && this.state === 'home') { flip = !!beat(5); y -= flip ? 2 : 0; }
      if (this.immune > 0 && this.state === 'flee' && beat(14)) g.globalAlpha = .6;
      KG.drawSprite(g, this.sheet, this.frame, this.x, y, flip);
      g.globalAlpha = 1;
      if (this.state === 'dazed') KG.fx.orbit(g, this.x, this.y - this.h * .68, this.anim);
      if (this.ko > 0 || this.koT > 0) {
        g.font = '16px "Kuvendi Arcade"'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 4; g.strokeStyle = '#0b0a14'; g.fillStyle = '#ff4b3a';
        const yy = Math.round(this.headY / 2) * 2 - 8;
        g.strokeText((this.ko || 0) + '/' + VIP_HITS, this.x, yy); g.fillText((this.ko || 0) + '/' + VIP_HITS, this.x, yy);
      }
    }
  }

  class Speaker extends VIP {
    constructor() {
      super('ALBULENA HAXHIU', 'speaker', 837, 284, 846, 206, 80, 'albulena');
      this.cool = 0; this.bag = [];
    }
    say(s, seq, d) {
      if (this.state !== 'desk') return;
      const len = KG.audio.clip(CLIP[s]); KG.fx.say(this, s, Math.max(len, d || 2.2)); this.cool = len + KG.rnd(1.6, 4.2); if (!len) KG.audio.play('voice', 430);
    }
    react(ev, w) {
      if (this.state !== 'desk') return;
      if (ev === 'security') return this.say(SEC, SUMMON);
      if (ev === 'end') return this.say(w.over === 'time' ? PAUSE : END, GAVEL, 2.8);
      if (ev === 'total') return this.say(RING, ARMS, 2.4);
      if (this.cool > 0) return;
      if (!this.spoke || Math.random() < .75) {
        this.spoke = true;
        if (!this.bag.length) {
          this.bag = [SHAME, PAUSE];
          if (w.player.id === 'ramush') this.bag.push(SHAME_R);
          this.bag.sort(() => Math.random() - .5); if (this.bag[this.bag.length - 1] === this.last) this.bag.unshift(this.bag.pop());
        }
        this.last = this.bag.pop();
        return this.say(this.last, this.last === PAUSE ? GAVEL : KG.pick([POINT, ARMS]));
      }
      if (w.chaos < 18) this.say(QUIET, CALM);
      else if (w.chaos < 40) this.say(KG.pick([SIT, SIT, QUIET]), KG.pick([POINT, TALK]));
      else if (w.chaos < 70) this.say(KG.pick([STOP, RING]), KG.pick([GAVEL, ARMS]));
      else this.say(KG.pick([RING, SEC, STOP]), KG.pick([GAVEL, SUMMON, ARMS]));
    }
    update(dt, w) {
      if (this.state === 'desk') {
        this.t += dt; this.anim += dt; this.cool -= dt;
        this.duck = 0;
        const p = w.player, dx = this.x - p.x;
        this.excited = Math.abs(dx) < 130 && p.y < 660 && p.aggro > 0 || w.chaos > 30;
        // The Speaker's gavel when the round ends is handled in w.update
        if (this.escorted) this.goHome();
        return;
      }
      super.update(dt, w);
    }
  }

  class PrimeMinister extends VIP {
    constructor() {
      super('ALBIN KURTI', 'pm', 702, 402, 700, 312, 76, 'albin');
      this.quiet = 14;
    }
    update(dt, w) {
      if (this.state === 'desk') {
        this.t += dt; this.anim += dt;
        this.quiet -= dt;
        if (this.quiet < 0 && w.chaos > 15 && Math.hypot(w.player.x - 700, w.player.y - 560) < 190) {
          this.quiet = KG.rnd(16, 26); KG.fx.say(this, KG.pick(['...', 'Hm.', 'Vazhdoni.']), 1.3, true);
        }
        if (this.escorted) this.goHome();
        return;
      }
      super.update(dt, w);
    }
  }
  KG.Speaker = Speaker; KG.PrimeMinister = PrimeMinister;
})(window.KG);
