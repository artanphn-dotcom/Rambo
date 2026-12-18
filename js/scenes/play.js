/* One round: the world, scoring, chaos, spawning and rendering.
   Kuvendi 2 – three escalating difficulty levels. */
(function (KG) {
  const M = KG.map;
  // Higher level = longer round, earlier and denser security, faster chaos, more pickups, score multiplier.
  const LEVELS = {
    1: { name: 'SEANCË E JASHTËZAKONSHME',   ROUND: 60,  GUARD_STEPS: [14, 30, 48, 66, 84, 98], CHAOS: 1.0,  PICK: 1.0,  SCORE: 1,    SPAWN: 1.0,  DUE: 1.0 },
    2: { name: 'SEANCË E JASHTËZAKONSHME II', ROUND: 90,  GUARD_STEPS: [10, 22, 40, 58, 76, 90], CHAOS: 1.25, PICK: 1.25, SCORE: 1.15, SPAWN: 1.2,  DUE: 1.15 },
    3: { name: 'SEANCË E JASHTËZAKONSHME III', ROUND: 120, GUARD_STEPS: [8, 18, 34, 50, 66, 82], CHAOS: 1.5,  PICK: 1.5,  SCORE: 1.35, SPAWN: 1.4,  DUE: 1.3 }
  };

  class World {
    constructor(id, level) {
      this.level = level || 1;
      this.cfg = LEVELS[this.level] || LEVELS[1];
      KG.fx.clear(); KG.input.reset();
      Object.assign(this, {
        player: new KG.Player(id), npcs: [], guards: [], time: 0, left: this.cfg.ROUND, score: 0, combo: 0, bestCombo: 0, comboT: 0, mult: 1, chaos: 0, slaps: 0, escapes: 0, specials: 0,
        dodgeT: 0, calmT: 0, over: null, overT: 0, total: false, pickups: [], pickT: 9, joinT: 6, fieldT: 0, reactT: 0, clean: true, beep: 10
      });
      this.field = M.field(this.player.x, this.player.y); this.speaker = new KG.Speaker(); this.pm = new KG.PrimeMinister();
      this.cast();
      this.items = []; KG.audio.chaos = 0;
    }
    cast() { // every sheet appears on the floor once before any is reused in a seat; more deputies on higher levels
      const all = KG.ATLAS.deputies.slice().sort(() => Math.random() - .5);
      let k = 0; const next = () => all[k++ % all.length];
      const spots = [[560, 606], [612, 600], [690, 626], [986, 606], [1040, 600], [1110, 618], [1478, 520], [1430, 600], [330, 628], [440, 700], [836, 520], [1262, 800]];
      const floorN = Math.round(spots.length * this.cfg.DUE);
      const picked = spots.slice().sort(() => Math.random() - .5).slice(0, Math.min(spots.length, floorN));
      for (const [x, y] of picked) { const d = new KG.Deputy(next(), 'floor', x + KG.rnd(-8, 8), y + KG.rnd(-5, 5)); if (Math.random() < .6) d.state = 'talk'; this.npcs.push(d); }
      const bench = M.SEATS.bench.slice().sort(() => Math.random() - .5).slice(0, Math.round(13 * this.cfg.SPAWN));
      for (const [x, y, row] of bench) { const d = new KG.Deputy(next(), 'bench', x, y); d.row = row; this.npcs.push(d); }
      const back = M.SEATS.back.slice().sort(() => Math.random() - .5).slice(0, Math.round(9 * this.cfg.SPAWN));
      for (const [x, y, z] of back) this.npcs.push(new KG.Deputy(next(), 'back', x, y, z));
    }

    // ---- queries used by the actors
    nearest(p, r) { let b = null, bd = r; for (const l of [this.npcs, this.guards]) for (const n of l) if (n.target) { const ny = n.seated ? n.headY : n.y; const d = Math.hypot(n.x - p.x, (ny - p.y) * 1.6); if (d < bd) { bd = d; b = n; } } for (const n of [this.speaker, this.pm]) if (n.target) { const d = Math.hypot(n.x - p.x, (n.headY - p.y) * 1.6); if (d < bd) { bd = d; b = n; } } return b; }
    neighbour(n) { for (const o of this.npcs) if (o !== n && !o.seated && Math.abs(o.x - n.x) < 110 && Math.abs(o.y - n.y) < 50) return o; return null; }
    crowd(x, y) { let c = 0; for (const o of this.npcs) if (!o.seated && Math.hypot(o.x - x, o.y - y) < 90) c++; return c; }
    holding() { let c = 0; for (const g of this.guards) if (g.state === 'hold') c++; return c; }
    lunging() { let c = 0; for (const g of this.guards) if (g.state === 'windup' || g.state === 'lunge') c++; return c; }

    // ---- scoring
    award(pts, label, x, y, col) { const v = Math.round(pts * this.mult * this.cfg.SCORE); this.score += v; KG.fx.text(label || '+' + v, x, y, col); }
    strike(p, cx, cy, rx, ry, max, hits, kind) {
      let n = hits.count || 0;
      for (const e of [this.speaker, this.pm]) {
        if (!e.target || hits.has(e)) continue;
        const tx = e.hitX, ty = e.hitY;
        if (Math.abs(tx - cx) > rx * 1.65 || Math.abs(ty - cy) > ry * 1.65) continue;
        hits.add(e); hits.count = ++n; this.land(p, e, kind, n, true);
      }
      for (const list of [this.guards, this.npcs]) for (const e of list) {
        if (n >= max && kind === 'slap') return;
        if (!e.target || hits.has(e)) continue;
        // Kuvendi 2: seated deputies can be slapped in their seat; use their visible head position.
        const tx = e.seated ? e.x : e.x, ty = e.seated ? e.headY : e.y;
        if (Math.abs(tx - cx) > rx || Math.abs(ty - cy) > ry) continue;
        hits.add(e); hits.count = ++n; this.land(p, e, kind, n);
      }
    }
    land(p, e, kind, n, isVip) {
      const guard = list => this.guards.includes(list), dir = e.x === p.x ? p.face : e.x > p.x ? 1 : -1, hy = isVip ? e.headY : e.y - e.h * .78, hx = e.x - dir * 8;
      e.hit(this, dir, p.c.knock * (kind === 'double' ? 1.2 : 1), p.c.stun);
      // Kuvendi 2: seated deputies slapped in their seat vault onto the floor and join the crowd.
      if (!isVip && e.leap && e.seated) e.leap();
      if (!isVip) { KG.fx.burst(hx, hy); KG.fx.stars(hx, hy, kind === 'double' ? 5 : 3); }
      KG.audio.play(kind === 'double' || p.id === 'ramush' ? 'big' : 'slap');
      KG.hitStop = kind === 'double' ? .03 : .045; this.slaps++; this.calmT = 0;
      if (navigator.vibrate && KG.input.touch) navigator.vibrate(18);
      const old = this.mult; this.combo++; this.comboT = 3.4; this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.mult = this.combo >= 10 ? 4 : this.combo >= 5 ? 3 : this.combo >= 3 ? 2 : 1;
      const dbl = kind === 'double' || n === 2;
      let pts;
      if (isVip) {
        // Kuvendi 2: slapping a VIP official is worth far more and stirs up the whole chamber.
        pts = Math.round(500 * this.mult * this.cfg.SCORE);
        this.score += pts;
        KG.fx.text('+' + pts + ' VIP!', e.x, e.headY - 30, '#ff4b3a', 24);
        this.addChaos(4);
        this.vipSlaps = (this.vipSlaps || 0) + 1;
        for (const o of this.npcs) if (o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 170 * o.nerve) o.scare(this);
      } else {
        pts = Math.round((dbl ? 250 : 100) * this.mult * this.cfg.SCORE); this.score += pts;
        KG.fx.text('+' + pts, e.x, e.y - e.h - 8, dbl ? '#ff9d3c' : '#ffd21f', dbl ? 22 : 18);
        this.addChaos(guard(e) ? 1.7 : dbl ? 1.5 : 1.35);
        if (this.mult > old) { KG.ui.banner('COMBO ×' + this.mult, 'combo'); KG.audio.play('combo', this.mult); }
        else if (n === 2 && kind === 'slap') KG.fx.text('DOUBLE!', p.x, p.y - 178, '#fff', 20);
        else if (this.slaps % 4 === 1) KG.fx.text('SHUPLAKË!', p.x, p.y - 178, '#fff', 18);
        for (const o of this.npcs) if (o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 170 * o.nerve) o.scare(this);
        if (!this.speaker.seated || Math.random() < .5) this.speaker.react('hit', this);
      }
    }
    addChaos(v) {
      this.chaos = Math.min(100, this.chaos + v * this.cfg.CHAOS);
      if (this.chaos >= 100 && !this.total) { this.total = true; KG.ui.banner('KAOS TOTAL!', 'total'); KG.audio.play('chaos'); this.speaker.react('total', this); this.award(1000, '+1000', this.player.x, this.player.y - 200, '#ff4b3a'); for (const o of this.npcs) o.scare(this); }
    }
    escaped() {
      if (this.escT > this.time) return; this.escT = this.time + 5; this.escapes++; this.award(300, 'ARRATISJE +' + Math.round(300 * this.cfg.SCORE), this.player.x, this.player.y - 175, '#7fe08a'); KG.audio.play('escape'); }
    onGrab() { this.combo = 0; this.mult = 1; this.clean = false; KG.ui.prompt(this.player.hearts > 0); }
    brokeFree() {
      KG.ui.prompt(false); this.escaped();
      for (const g of this.guards) if (g.state === 'hold' || Math.hypot(g.x - this.player.x, g.y - this.player.y) < 120) { const d = g.x > this.player.x ? 1 : -1; g.hit(this, d, 420, 2.1); KG.fx.stars(g.x, g.y - 110, 3); }
      KG.audio.play('big');
    }
    caught() {
      if (this.over) return;
      const p = this.player; this.over = 'caught'; this.overT = 0; KG.ui.prompt(false); p.set('escort'); p.face = p.x < 836 ? -1 : 1; p.dir = 'side';
      const door = M.DOORS[p.x < 836 ? 0 : 1]; this.exit = M.field(door.x, door.y);
      const two = this.guards.slice().sort((a, b) => (a.state === 'hold' ? -1000 : 0) + Math.hypot(a.x - p.x, a.y - p.y) - ((b.state === 'hold' ? -1000 : 0) + Math.hypot(b.x - p.x, b.y - p.y))).slice(0, 2);
      two.forEach((g, i) => { g.set('escort'); g.side = i ? 1 : -1; }); this.escorts = two;
      KG.ui.banner('JU LUTEM, LARGOHUNI NGA SALLA!', 'caught'); KG.audio.jingle(false); this.speaker.react('end', this);
    }

    // ---- simulation
    update(dt) {
      const p = this.player; this.time += dt; this.dodgeT -= dt; KG.audio.chaos = this.chaos;
      p.update(dt, this); for (const n of this.npcs) n.update(dt, this); for (const g of this.guards) g.update(dt, this);
      this.speaker.update(dt, this); this.pm.update(dt, this); KG.fx.update(dt);
      if (this.over) return this.ending(dt);

      this.left -= dt;
      if (this.left < this.beep && this.left > 0) { this.beep = Math.floor(this.left); KG.audio.play('warn'); }
      if (this.left <= 0) {
        this.left = 0; this.over = 'time'; this.overT = 0; p.set('victory'); KG.ui.prompt(false); KG.ui.banner('SEANCA KA PËRFUNDUAR', 'total low'); KG.audio.jingle(true); this.speaker.react('end', this);
        for (const g of this.guards) g.set('watch'); return;
      }
      if ((this.comboT -= dt) < 0 && this.combo) { this.combo = 0; this.mult = 1; }
      this.calmT += dt; this.chaos = KG.clamp(this.chaos + (this.calmT > 5 ? -.9 : .3) * this.cfg.CHAOS * dt, 0, 100);
      if ((this.reactT -= dt) < 0) { this.reactT = KG.rnd(1.5, 4); if (this.time > 3) this.speaker.react('tick', this); }

      // Security grows with the chaos, and never shrinks again.
      const steps = this.cfg.GUARD_STEPS;
      let want = 0; for (const s of steps) if (this.chaos >= s) want++; if (this.time > 14) want = Math.max(want, 1); if (this.time > 34) want = Math.max(want, 2);
      if (this.level > 1 && this.time > 10) want++; // the new level sends one extra guard in early
      if (want > this.guards.length && (this.guardT = (this.guardT || 0) + dt) > .8) {
        this.guardT = 0; const n = this.guards.length, far = M.DOORS[p.x < 836 ? 1 : 0], door = n % 2 ? M.DOORS[p.x < 836 ? 0 : 1] : far;
        this.guards.push(new KG.Guard(KG.ATLAS.guards[n % KG.ATLAS.guards.length], door, n)); KG.audio.play('guard');
        if (n < 2 || n === 4) { this.speaker.react('security', this); KG.ui.banner(n ? 'PËRFORCIME!' : 'SIGURIMI!', 'combo'); }
      }
      if ((this.fieldT -= dt) < 0) { this.fieldT = .22; if (this.guards.length) M.field(p.x, p.y, this.field); }

      // Seated deputies vault onto the floor as things escalate.
      let floor = 0; for (const n of this.npcs) if (!n.seated) floor++;
      if ((this.joinT -= dt) < 0) { this.joinT = KG.rnd(3, 6) / this.cfg.SPAWN; if (floor < 12 + this.chaos * .07) { const s = this.npcs.filter(n => n.seated && n.row !== 2); if (s.length) KG.pick(s).leap(); } }

      // Pickups: water restores energy, a macchiato makes everyone faster.
      if ((this.pickT -= dt) < 0 && this.pickups.length < 2 + this.level - 1) { this.pickT = KG.rnd(10, 15) / this.cfg.PICK; const s = M.randomSpot(); this.pickups.push({ ...s, k: Math.random() < .6 ? 'bottle' : 'coffee', t: 0 }); }
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const q = this.pickups[i]; q.t += dt;
        if (Math.abs(q.x - p.x) < 34 && Math.abs(q.y - p.y) < 24 && p.state !== 'grabbed') {
          if (q.k === 'bottle') { p.energy = Math.min(p.c.energy, p.energy + 45); p.exhausted = false; KG.fx.text('UJË! +ENERGJI', p.x, p.y - 170, '#7fd0ff', 15); }
          else { p.boost = 6; p.energy = Math.min(p.c.energy, p.energy + 20); KG.fx.text('MAKIATO TURBO!', p.x, p.y - 170, '#e8b27a', 15); }
          KG.audio.play('pickup'); this.pickups.splice(i, 1);
        } else if (q.t > 14) this.pickups.splice(i, 1);
      }
    }
    ending(dt) {
      this.overT += dt; const p = this.player;
      if (this.over === 'caught') {
        const b = {}, left = M.steer(this.exit, p.x, p.y, b);
        if (left > 20) M.move(p, b.x * 190 * dt, b.y * 160 * dt); else this.gone = true;
        if (Math.abs(b.x) > .2) p.face = b.x > 0 ? 1 : -1;
        this.escorts.forEach(g => { g.x += (p.x + g.side * 50 - g.x) * Math.min(1, dt * 10); g.y += (p.y + g.side - g.y) * Math.min(1, dt * 10); g.face = -g.side; });
      }
      if (this.overT > (this.over === 'caught' ? 4.6 : 3.2) || (this.gone && this.overT > 2.6)) KG.scenes.end(this);
    }

    // ---- rendering
    draw(g) {
      g.drawImage(KG.img.scene, 0, 0);
      KG.fx.drawFloor(g);
      const it = this.items; it.length = 0; it.push(this.player, this.speaker, this.pm);
      for (const n of this.npcs) it.push(n); for (const s of this.guards) it.push(s); for (const o of KG.occluders) it.push(o);
      for (const q of KG.fx.particles) it.push(q); for (const q of this.pickups) it.push(q);
      const z = o => o.depth !== undefined ? o.depth : o.z !== undefined ? o.z : o.y;
      it.sort((a, b) => z(a) - z(b));
      // Soft dithered-style contact shadows go under everyone.
      g.fillStyle = 'rgba(20,6,10,.38)';
      for (const n of it) if (n.sheet || n === this.player) { if (n.seated || n.state === 'hide') continue; const w = n.state === 'jump' ? 16 : 24, x = Math.round(n.x / 2) * 2, y = Math.round(n.y / 2) * 2; g.fillRect(x - w, y - 4, w * 2, 6); g.fillRect(x - w + 6, y - 6, w * 2 - 12, 10); }
      for (const o of it) {
        if (o.c && o.c.getContext) g.drawImage(o.c, o.x, o.y);
        else if (o.draw) o.draw(g);
        else if (o.l) KG.fx.drawParticle(g, o);
        else { // pickup
          if (o.t > 11 && (o.t * 8 | 0) & 1) continue;
          const i = KG.fx.icon[o.k], y = Math.round((o.y - 22 - Math.abs(Math.sin(o.t * 4)) * 8) / 2) * 2; g.fillStyle = 'rgba(255,210,31,.4)'; g.fillRect(o.x - 20, o.y - 4, 40, 8); g.fillRect(o.x - 12, o.y - 8, 24, 16); g.drawImage(i, o.x - i.width * .8, y - i.height * .8, i.width * 1.6, i.height * 1.6);
        }
      }
      if (this.time < 7) { this.tag(g, 'ALBULENA HAXHIU', 'KRYETARE E KUVENDIT', 837, 300); this.tag(g, 'ALBIN KURTI', 'KRYEMINISTËR', 690, 424); }
      if (this.player.state === 'grabbed') this.bar(g); else if (!this.over) this.marker(g);
      if (KG.view.w < M.W) this.alerts(g);
      KG.fx.drawTop(g);
    }
    alerts(g) { // zoomed view: a red arrow at the edge for every guard outside the picture
      const v = KG.view; if ((this.time * 6 | 0) % 3 === 0) return;
      for (const s of this.guards) {
        const d = s.x < v.x - 10 ? 1 : s.x > v.x + v.w + 10 ? -1 : 0; if (!d) continue;
        const x = d > 0 ? v.x + 8 : v.x + v.w - 8, y = Math.round((s.y - 70) / 2) * 2;
        g.fillStyle = '#0b0a14'; for (let i = 0; i < 6; i++) g.fillRect(d > 0 ? x + i * 5 - 4 : x - i * 5 - 5, y - 22 + i * 3 - 4, 9, 44 - i * 6 + 8);
        g.fillStyle = '#ff4b3a'; for (let i = 0; i < 6; i++) g.fillRect(d > 0 ? x + i * 5 : x - i * 5 - 5, y - 22 + i * 3, 5, 44 - i * 6);
      }
    }
    tag(g, a, b, x, y) {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '23px "Jersey 10"'; const w = Math.max(g.measureText(a).width, g.measureText(b).width) / 2 | 0;
      g.fillStyle = '#0b0a14'; g.fillRect(x - w - 12, y, w * 2 + 24, 46); g.fillStyle = '#ffc928'; g.fillRect(x - w - 9, y + 3, w * 2 + 18, 40); g.fillStyle = '#12112a'; g.fillRect(x - w - 7, y + 5, w * 2 + 14, 36);
      g.fillStyle = '#fff'; g.fillText(a, x, y + 15); g.fillStyle = '#ffc928'; g.fillText(b, x, y + 32);
    }
    marker(g) { // arcade "P1" arrow so the hero never gets lost in the crowd
      const p = this.player, x = Math.round(p.x / 2) * 2, y = Math.round((p.y - 176 + Math.sin(this.time * 7) * 4) / 2) * 2;
      g.fillStyle = '#0b0a14'; g.fillRect(x - 14, y - 4, 28, 12); g.fillRect(x - 10, y + 8, 20, 4); g.fillRect(x - 6, y + 12, 12, 6);
      g.fillStyle = '#ffd21f'; for (let i = 0; i < 5; i++) g.fillRect(x - 10 + i * 2, y + i * 3, 20 - i * 4, 3);
    }
    bar(g) {
      const p = this.player, x = Math.round(p.x) - 70, y = Math.round(p.y) - 196, f = KG.clamp(p.struggle / 100, 0, 1);
      g.fillStyle = '#0b0a14'; g.fillRect(x - 4, y - 4, 148, 22); g.fillStyle = '#3a1420'; g.fillRect(x, y, 140, 14); g.fillStyle = f > .6 ? '#7fe08a' : f > .3 ? '#ffd21f' : '#ff4b3a'; g.fillRect(x, y, Math.round(f * 35) * 4, 14); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, Math.round(f * 35) * 4, 4);
    }
  }
  KG.World = World;
  KG.LEVELS = LEVELS;
})(window.KG);
