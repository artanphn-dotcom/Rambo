/* The selected deputy: movement, slaps, special moves, energy and being restrained. */
(function (KG) {
  // t = [wind-up end, impact end, recovery end] in seconds.
  KG.CHARS = {
    ramush: { name: 'RAMUSH HARADINAJ', first: 'RAMUSH', last: 'HARADINAJ', forca: 95, shpejtesia: 65, energjia: 90, special: 'Shuplaka e dyfishtë', speed: 225, energy: 110, regen: 8.5, reach: 60, width: 46, targets: 2, knock: 400, stun: 3.2, struggle: 12, t: [.07, .19, .36], cost: 7 },
    beke: { name: 'BEKË BERISHA', first: 'BEKË', last: 'BERISHA', forca: 80, shpejtesia: 90, energjia: 75, special: 'Shuplaka turbo', speed: 290, energy: 92, regen: 10, reach: 54, width: 40, targets: 1, knock: 330, stun: 3.1, struggle: 11, t: [.045, .13, .24], cost: 5 }
  };
  const SPECIAL_COST = 40;

  class Player {
    constructor(id) {
      Object.assign(this, {
        id, c: KG.CHARS[id], x: KG.map.DOORS[0].x, y: KG.map.DOORS[0].y, face: 1, dir: 'side', state: 'move', t: 0, anim: 0, hearts: 3,
        invuln: 1.5, boost: 0, exhausted: false, alt: 0, vx: 0, vy: 0, stepT: 0, hits: null, aggro: 0, struggle: 0, ghosts: [], moving: false
      });
      this.energy = this.c.energy; this.an = KG.ATLAS.sheets[id].anims;
    }
    get headX() { return this.x; }
    get headY() { return this.y - 160; }
    get depth() { return this.y; }
    set(s) { this.state = s; this.t = 0; }

    update(dt, w) {
      const I = KG.input, c = this.c;
      this.t += dt; this.anim += dt; this.invuln -= dt; this.boost -= dt; this.aggro -= dt;
      for (let i = this.ghosts.length - 1; i >= 0; i--) if ((this.ghosts[i].t -= dt) <= 0) this.ghosts.splice(i, 1);
      if (this.state === 'grabbed') return this.grabbed(dt, w);
      if (this.state === 'escort' || this.state === 'victory') return;
      this.energy = Math.min(c.energy, this.energy + c.regen * dt * (this.state === 'move' ? 1 : .3));
      if (this.exhausted && this.energy > 30) this.exhausted = false;

      let k = this.exhausted ? .5 : this.boost > 0 ? 1.35 : 1;
      if (this.state === 'slap') k *= .4;
      const a = Math.min(1, dt * 16);
      this.vx += (I.x * c.speed * k - this.vx) * a; this.vy += (I.y * c.speed * .78 * k - this.vy) * a;
      if (this.state === 'special') this.special(dt, w);
      else {
        const want = Math.hypot(I.x, I.y) > .12;
        if (want && this.state === 'move') {
          if (Math.abs(I.x) > .25) this.face = I.x > 0 ? 1 : -1;
          this.dir = Math.abs(I.x) >= Math.abs(I.y) * .75 ? 'side' : I.y > 0 ? 'down' : 'up';
        }
        this.moving = want && KG.map.move(this, this.vx * dt, this.vy * dt);
        if (this.moving && (this.stepT -= dt) < 0) {
          this.stepT = this.boost > 0 ? .17 : .25; KG.audio.play(k > 1 ? 'run' : 'step');
          if (k >= 1) KG.fx.dust(this.x - this.face * 10, this.y, 1);
        }
      }
      if (this.state === 'slap') this.slap(w);
      if (this.state === 'move' || (this.state === 'slap' && this.t > c.t[1])) {
        if (I.specialT > 0) { I.specialT = 0; this.startSpecial(w); }
        else if (I.slapT > 0) { I.slapT = 0; this.startSlap(w); }
      }
    }

    startSlap(w) {
      if (this.energy < this.c.cost) return this.tire();
      this.energy -= this.c.cost; this.set('slap'); this.hits = new Set(); this.alt ^= 1; this.aggro = 2.5;
      // Small aim assist: turn to the nearest target unless the player is steering.
      const n = w.nearest(this, 110); if (n && Math.abs(KG.input.x) < .3) this.face = n.x >= this.x ? 1 : -1;
      this.dir = 'side'; KG.audio.play('whoosh');
    }
    slap(w) {
      const [p, r, e] = this.c.t;
      if (this.t >= p && this.t < r) w.strike(this, this.x + this.face * 36, this.y, this.c.reach, this.c.width, this.c.targets, this.hits, 'slap');
      if (this.t >= e) this.set('move');
    }
    tire() {
      if (this.exhausted) return;
      this.exhausted = true; KG.audio.play('tired'); KG.fx.text('PA ENERGJI!', this.x, this.y - 170, '#7fd0ff', 14);
    }
    startSpecial(w) {
      if (this.energy < SPECIAL_COST) return this.tire();
      this.energy -= SPECIAL_COST; this.set('special'); this.hits = new Set(); this.phase = -1; this.aggro = 4;
      this.invuln = Math.max(this.invuln, .9); this.dir = 'side';
      KG.fx.text(this.c.special.toUpperCase() + '!', this.x, this.y - 175, '#fff', 15); w.specials++;
    }
    special(dt, w) {
      const heavy = this.id === 'ramush', step = heavy ? .3 : .115, phases = heavy ? 2 : 6, ph = Math.floor(this.t / step);
      if (ph !== this.phase && ph < phases) {
        this.phase = ph; KG.audio.play('whoosh');
        if (heavy) { if (ph === 1) this.face *= -1; KG.fx.dust(this.x, this.y, 5); }
      }
      if (heavy) { // two huge slaps, one to each side
        const q = this.t - ph * step;
        if (ph < 2 && q > .08 && q < .2) w.strike(this, this.x + this.face * 48, this.y, 92, 78, 6, this.hits, 'double');
      } else { // a dash with a flurry of slaps
        const last = this.ghosts[this.ghosts.length - 1];
        if (!last || last.t < .12) this.ghosts.push({ x: this.x, y: this.y, f: this.frame(), face: this.face, t: .16 });
        KG.map.move(this, this.face * 430 * dt, KG.input.y * 150 * dt);
        w.strike(this, this.x + this.face * 30, this.y, 66, 56, 3, this.hits, 'double');
      }
      if (this.t > step * phases) { this.set('move'); this.invuln = Math.max(this.invuln, .35); }
    }

    grab(w, guard) {
      this.set('grabbed'); this.holder = guard; this.struggle = 38; this.hearts--; this.moving = false;
      KG.input.slapT = 0; KG.audio.play('grab'); w.onGrab();
    }
    grabbed(dt, w) {
      const I = KG.input; this.struggle -= (9 + w.holding() * 2) * dt;
      if (I.slapT > 0 || I.specialT > 0) {
        I.slapT = I.specialT = 0; this.struggle += this.c.struggle; KG.audio.play('step');
        KG.fx.sweat(this.x + KG.rnd(-20, 20), this.y - 130);
      }
      if (this.hearts <= 0 || this.struggle <= 0 || this.t > 4.5) return w.caught();
      if (this.struggle >= 100) { this.set('move'); this.invuln = 1.6; this.energy = Math.min(this.c.energy, this.energy + 25); w.brokeFree(); }
    }

    frame() {
      const a = this.an, at = (n, i) => a[n][KG.clamp(i | 0, 0, a[n].length - 1)], loop = (n, f) => a[n][(this.anim * f | 0) % a[n].length];
      switch (this.state) {
        case 'slap': {
          const s = a[this.alt ? 'slap2' : 'slap'], [p, r] = this.c.t, n = s.length;
          return this.t < p ? s[0] : this.t < r ? s[Math.min(n - 2, 1 + ((this.t - p) / (r - p) * (n - 2) | 0))] : s[n - 1];
        }
        case 'special': return this.id === 'ramush' ? at('special', (this.t % .3) / .3 * a.special.length) : a.special[(this.t / .0575 | 0) % a.special.length];
        case 'grabbed': return loop('stunned', 8);
        case 'escort': return loop('escort', 8);
        case 'victory': return loop('victory', 7);
      }
      if (this.moving) return loop(this.dir === 'side' ? 'walk' : this.dir, (this.boost > 0 ? 19 : this.exhausted ? 8 : 14) * this.c.speed / 250);
      return this.exhausted ? loop('tired', 4) : loop('idle', 7);
    }
    draw(g) {
      g.globalAlpha = .35; for (const s of this.ghosts) KG.drawSprite(g, this.id, s.f, s.x, s.y, s.face < 0);
      g.globalAlpha = this.invuln > 0 && this.state === 'move' && (this.invuln * 14 | 0) & 1 ? .55 : 1;
      const shake = this.state === 'grabbed' ? ((this.anim * 30 | 0) & 1) * 4 - 2 : 0;
      const mirrored = !(this.state === 'move' && this.moving && this.dir !== 'side') && this.face < 0;
      KG.drawSprite(g, this.id, this.frame(), this.x + shake, this.y, mirrored); g.globalAlpha = 1;
    }
  }
  KG.Player = Player;
})(window.KG);
