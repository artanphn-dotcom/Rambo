/* Parliament security: enter by the side doors, surround, telegraph, lunge, restrain. */
(function (KG) {
  const M = KG.map, buf = { x: 0, y: 0 }, SAY = ['Ndal!', 'Mos lëviz!', 'Qetësohuni!', 'Ejani me ne!', 'Hej, ju!'];

  class Guard {
    constructor(sheet, door, n) {
      Object.assign(this, {
        sheet, n, x: door.x, y: door.y, face: door.x < 836 ? 1 : -1, state: 'enter', t: 0, anim: KG.rnd(0, 3), vx: 0, vy: 0, stepT: 0,
        chase: 0, lost: 0, cool: KG.rnd(.3, 1), speed: KG.rnd(.92, 1.08), back: false, side: 1, stun: 0, near: false
      });
      const a = KG.ATLAS.sheets[sheet]; this.an = a.anims; this.h = a.h * 2;
    }
    get headX() { return this.x; }
    get headY() { return this.y - this.h; }
    get depth() { return this.y; }
    get target() { return !['stun', 'enter', 'hold', 'escort'].includes(this.state); }
    set(s) { this.state = s; this.t = 0; }
    hit(w, dir, knock, stun) { this.set('stun'); this.vx = dir * knock * .7; this.stun = stun * .95; this.face = -dir; this.chase = 0; KG.fx.sweat(this.x, this.y - 110); }

    update(dt, w) {
      this.t += dt; this.anim += dt; this.cool -= dt;
      const p = w.player, dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy * 1.15);
      switch (this.state) {
        case 'enter': if (this.t > .35) { this.set('chase'); if (Math.random() < .7) KG.fx.say(this, KG.pick(SAY), 1.1, true); } return;
        case 'escort': return;
        case 'stun': M.move(this, this.vx * dt, 0); this.vx *= 1 - 5 * dt; if (this.t > this.stun) this.set('chase'); return;
        case 'hold': {
          const k = Math.min(1, dt * 14); this.x += (p.x + this.side * 46 - this.x) * k; this.y += (p.y + 2 - this.y) * k; this.face = -this.side; return;
        }
        case 'windup': // a readable "!" before every lunge
          this.face = dx > 0 ? 1 : -1;
          if (this.t > Math.max(.26, .46 - w.time * .002)) {
            const l = Math.hypot(dx, dy) || 1; this.vx = dx / l * 560; this.vy = dy / l * 476; this.near = d < 130;
            this.set('lunge'); KG.audio.play('whoosh'); KG.fx.dust(this.x, this.y, 3);
          } return;
        case 'lunge':
          M.move(this, this.vx * dt, this.vy * dt);
          if (p.state !== 'grabbed' && p.invuln <= 0 && !w.over && Math.abs(dx) < 46 && Math.abs(dy) < 26) { this.side = this.x < p.x ? -1 : 1; this.set('hold'); p.grab(w, this); return; }
          if (this.t > .3) {
            if (this.near && d > 48 && p.state !== 'grabbed' && w.dodgeT <= 0 && !w.over) { w.dodgeT = .6; w.award(150, 'SHMANGIE +150', p.x, p.y - 170, '#7fe08a'); KG.audio.play('dodge'); }
            this.set('recover');
          } return;
        case 'recover': if (this.t > 1) { this.set('chase'); this.cool = KG.rnd(.6, 1.3); } return;
        case 'watch': this.face = dx > 0 ? 1 : -1; if (p.state !== 'grabbed') this.set('chase'); return;
      }
      if (p.state === 'grabbed') { // a second guard joins in, the rest form a ring
        if (w.holding() < 2 && d < 130) { this.side = -p.holder.side; this.set('hold'); return; }
        if (d < 150) { this.set('watch'); return; }
      }
      // Aim for a slot around the player instead of queueing behind each other.
      let mx, my;
      if (d < 260 && M.sight(this.x, this.y, p.x, p.y)) {
        const ang = this.n * 2.4 + w.time * .25, ring = d > 170 ? 0 : 58, ax = dx + Math.cos(ang) * ring, ay = dy + Math.sin(ang) * ring * .5, l = Math.hypot(ax, ay) || 1;
        mx = ax / l; my = ay / l;
      } else { M.steer(w.field, this.x, this.y, buf); mx = buf.x; my = buf.y; }
      for (const o of w.guards) if (o !== this) {
        const ax = this.x - o.x, ay = this.y - o.y;
        if (Math.abs(ax) < 48 && Math.abs(ay) < 24) { mx += ax >= 0 ? .5 : -.5; my += ay >= 0 ? .3 : -.3; }
      }
      const sp = Math.min(p.c.speed * .9, 160 + w.time * .7 + w.chaos * .3) * this.speed, a = Math.min(1, dt * 8);
      this.vx += (mx * sp - this.vx) * a; this.vy += (my * sp * .8 - this.vy) * a; M.move(this, this.vx * dt, this.vy * dt);
      if (Math.abs(this.vx) > 12) this.face = this.vx > 0 ? 1 : -1;
      this.back = this.vy < -40 && Math.abs(this.vy) > Math.abs(this.vx) * 1.5;
      if ((this.stepT -= dt) < 0) { this.stepT = .24; KG.fx.dust(this.x, this.y, 1); }
      // Shaking off a guard who was really on your heels counts as an escape.
      if (d < 240) { this.chase += dt; this.lost = 0; }
      else if (this.chase > 2.5 && d > 360 && (this.lost += dt) > .7) { this.chase = this.lost = 0; w.escaped(); }
      if (d < 104 && Math.abs(dy) < 60 && this.cool < 0 && p.invuln <= .2 && w.lunging() < 1 + (w.time / 45 | 0)) { this.set('windup'); this.cool = KG.rnd(1, 1.8); KG.audio.play('warn'); }
    }

    frame() {
      const a = this.an, loop = (n, f) => a[n][(this.anim * f | 0) % a[n].length];
      switch (this.state) {
        case 'stun': return a.stun[0];
        case 'hold': case 'escort': return a.hold[0];
        case 'windup': return a.spread[0];
        case 'lunge': return a.lunge[0];
        case 'recover': return this.t < .25 ? a.lunge[0] : a.idle[0];
        case 'watch': return this.anim * 2 % 2 < 1 ? a.point[0] : a.spread[0];
        case 'enter': return loop('walk', 8);
      }
      return this.back ? a.back[0] : loop('run', 11);
    }
    draw(g) {
      if (this.state === 'hold' && KG.scenes.world.player.state === 'grabbed') return; // drawn as part of the player's restrained frames
      const beat = f => (this.anim * f | 0) & 1; let flip = this.face < 0, y = this.y;
      if (this.back && this.state === 'chase') { flip = !!beat(9); y -= flip ? 2 : 0; }
      if (this.state === 'escort') y -= beat(7) * 2;
      KG.drawSprite(g, this.sheet, this.frame(), this.x, y, flip);
      if (this.state === 'stun') KG.fx.orbit(g, this.x, this.y - this.h * .68, this.anim);
      if (this.state === 'windup') {
        g.font = '24px "Kuvendi Arcade"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = '#0b0a14';
        g.strokeText('!', this.x, y - this.h - 14); g.fillStyle = '#ff4b3a'; g.fillText('!', this.x, y - this.h - 14);
      }
    }
  }
  KG.Guard = Guard;
})(window.KG);
