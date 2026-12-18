/* Particles, floating scores and speech bubbles. Drawn on the 2px art grid. */
(function (KG) {
  const P = 2, list = [], texts = [], bubbles = [], decals = [];
  const FX = KG.fx = { texts, bubbles, particles: list };
  const px = v => Math.round(v / P) * P;
  // Tiny sprites as pixel maps; every letter is a palette entry.
  const PAL = { k: '#0b0a14', w: '#fff', y: '#ffd21f', o: '#f58a1c', c: '#e9e4ee', g: '#a9a3b8', b: '#5fb4ee', d: '#2c6fb5', t: '#8a4a22', r: '#e03a3a', s: '#f2e6c8' };
  const MAPS = {
    star: ['...k...', '..kyk..', 'kkkykkk', 'kyywyyk', '.kyyyk.', 'kyykyyk', 'kkk.kkk'],
    paper: ['kkkkkkkk', 'kwwwwwwk', 'kwgggcwk', 'kwwwwwwk', 'kwggggwk', 'kwwwwwwk', 'kwggcwwk', 'kkkkkkkk'],
    paper2: ['..kkkkk.', '.kwwwwkk', 'kwggwwk.', 'kwwwwk..', 'kkkkk...'],
    bottle: ['..kk..', '..bb..', '.kbbk.', 'kbwbbk', 'kbwbbk', 'kddddk', 'kdwwdk', 'kddddk', 'kbwbbk', 'kbbbbk', '.kkkk.'],
    coffee: ['...w..w...', '..w..w....', 'kkkkkkkk..', 'kttssttkkk', 'kwwwwwwk.k', 'kwwrrwwkkk', 'kwwwwwwk..', '.kwwwwk...', '..kkkk....'],
    sweat: ['.k.', 'kbk', 'kbk', '.k.']
  };
  const SPR = FX.icon = {};
  for (const n in MAPS) {
    const m = MAPS[n], c = document.createElement('canvas'); c.width = m[0].length * P; c.height = m.length * P;
    const g = c.getContext('2d');
    m.forEach((r, y) => [...r].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x * P, y * P, P, P); } }));
    SPR[n] = c;
  }
  // Impact burst, two frames.
  SPR.burst = [0, 1].map(f => {
    const c = document.createElement('canvas'), R = 22; c.width = c.height = R * 2 * P; const g = c.getContext('2d');
    for (let y = -R; y < R; y++) for (let x = -R; x < R; x++) {
      const a = Math.atan2(y, x), r = Math.hypot(x, y), e = (f ? 13 : 9) + (f ? 8 : 6) * Math.pow(Math.abs(Math.cos(a * 4 + f * .4)), 3);
      if (r < e) { g.fillStyle = r > e - 1.6 ? '#d9531e' : r > e * .68 ? '#ffb01f' : r > e * .4 ? '#ffe75a' : '#fff'; g.fillRect((x + R) * P, (y + R) * P, P, P); }
    }
    return c;
  });
  FX.clear = () => { list.length = texts.length = bubbles.length = decals.length = 0; };
  const add = p => { if (list.length < 130) list.push(p); };
  FX.burst = (x, y) => add({ k: 'burst', x, y, z: 2000, t: 0, l: .16, vx: 0, vy: 0, g: 0 });
  FX.stars = (x, y, n) => { for (let i = 0; i < n; i++) { const a = KG.rnd(0, 6.3); add({ k: 'star', x, y, z: 2000, t: 0, l: KG.rnd(.35, .6), vx: Math.cos(a) * 210, vy: Math.sin(a) * 170 - 60, g: 420 }); } };
  FX.dust = (x, y, n) => { for (let i = 0; i < n; i++) add({ k: 'dust', x: x + KG.rnd(-10, 10), y: y - 2, z: y - 1, t: 0, l: KG.rnd(.25, .45), vx: KG.rnd(-40, 40), vy: KG.rnd(-26, -6), g: 0, s: KG.pick([4, 6, 8]) }); };
  FX.papers = (x, y, n) => {
    for (let i = 0; i < n; i++) add({ k: 'paper', x, y: y - KG.rnd(60, 110), z: y + 30, floor: y + KG.rnd(-14, 18), t: 0, l: 4, vx: KG.rnd(-150, 150), vy: KG.rnd(-230, -90), g: 330, sway: KG.rnd(0, 6), drag: 1 });
    KG.audio.play('paper');
  };
  FX.bottle = (x, y) => { add({ k: 'bottle', x, y: y - 70, z: y + 8, floor: y + 6, t: 0, l: 2.5, vx: KG.rnd(-110, 110), vy: -190, g: 800 }); KG.audio.play('bottle'); };
  FX.sweat = (x, y) => add({ k: 'sweat', x, y, z: 2000, t: 0, l: .5, vx: KG.rnd(-50, 50), vy: -70, g: 300 });
  FX.text = (s, x, y, col, size) => {
    if (texts.length > 14) texts.shift();
    for (const t of texts) if (t.t < .6 && Math.abs(t.x - x) < 190 && Math.abs(t.y - y) < 26) y = t.y - 28; // stack instead of overlapping
    texts.push({ s, x: KG.clamp(x, 150, KG.map.W - 150), y: Math.max(y, 90), col: col || '#ffd21f', size: size || 18, t: 0 });
  };
  // One bubble per owner; `who` is any object with headX/headY.
  FX.say = (who, s, dur, small) => {
    const i = bubbles.findIndex(b => b.who === who); if (i >= 0) bubbles.splice(i, 1);
    if (small && bubbles.some(b => Math.abs(b.who.headX - who.headX) < 210 && Math.abs(b.who.headY - who.headY) < 60)) return; // keep bubbles readable
    bubbles.push({ who, s, t: 0, l: dur || 2, small });
  };

  FX.update = dt => {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]; p.t += dt; p.vy += p.g * dt;
      if (p.drag) { p.vx *= 1 - 1.6 * dt; if (p.vy > 70) p.vy = 70; p.x += Math.sin(p.t * 6 + p.sway) * 34 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.floor && p.y > p.floor) {
        if (p.k === 'paper') {
          if (KG.map.point(p.x, p.y)) { decals.push({ x: px(p.x), y: px(p.y), k: KG.pick(['paper', 'paper2']) }); if (decals.length > 22) decals.shift(); }
          list.splice(i, 1); continue;
        }
        p.y = p.floor; p.vy *= -.4; p.vx *= .6; if (Math.abs(p.vy) < 30) p.vy = 0;
      }
      if (p.t > p.l) list.splice(i, 1);
    }
    for (let i = texts.length - 1; i >= 0; i--) if ((texts[i].t += dt) > 1.05) texts.splice(i, 1);
    for (let i = bubbles.length - 1; i >= 0; i--) if ((bubbles[i].t += dt) > bubbles[i].l) bubbles.splice(i, 1);
  };

  FX.drawFloor = g => { for (const d of decals) g.drawImage(SPR[d.k], d.x - 8, d.y - 8); };
  FX.drawParticle = (g, p) => {
    const x = px(p.x), y = px(p.y);
    if (p.k === 'burst') g.drawImage(SPR.burst[p.t > .06 ? 1 : 0], x - 44, y - 44);
    else if (p.k === 'dust') { const a = p.t / p.l < .5, s = a ? p.s : p.s / 2; g.fillStyle = a ? '#e2b98c' : '#b98458'; g.fillRect(x - s / 2, y - s / 2, s, s); }
    else if (p.k === 'paper') g.drawImage(SPR[Math.sin(p.t * 7 + p.sway) > 0 ? 'paper' : 'paper2'], x - 8, y - 8);
    else if (p.k === 'bottle') {
      if (p.t > 2 && (p.t * 12 | 0) & 1) return;
      g.save(); g.translate(x, y - 6); g.rotate((p.vy ? Math.floor(p.t * 12) : 1) * Math.PI / 2); g.drawImage(SPR.bottle, -6, -11); g.restore();
    } else g.drawImage(SPR[p.k], x - SPR[p.k].width / 2, y - SPR[p.k].height / 2);
  };
  // Dizzy stars orbiting a head.
  FX.orbit = (g, x, y, t) => { for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; g.drawImage(SPR.star, px(x + Math.cos(a) * 24) - 7, px(y + Math.sin(a) * 7) - 7); } };

  FX.drawTop = g => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'miter'; g.miterLimit = 2;
    const v = KG.view, v0 = v.x, v1 = v.x + v.w;
    for (const b of bubbles) {
      if (b.small && (b.who.headX < v0 || b.who.headX > v1)) continue; // off camera
      const fs = b.small ? 27 : 35; g.font = fs + 'px "Jersey 10"';
      const w = px(g.measureText(b.s).width / 2) * 2 + 28, h = fs + 12;
      const x = px(KG.clamp(b.who.headX, v0 + w / 2 + 8, v1 - w / 2 - 8)), y = px(Math.max(h + 6, b.who.headY - 14)), L = x - w / 2, T = y - h;
      g.fillStyle = '#0b0a14'; g.fillRect(L + 4, T - 4, w - 8, h + 8); g.fillRect(L - 4, T + 4, w + 8, h - 8); g.fillRect(L, T, w, h);
      const tx = px(KG.clamp(b.who.headX, L + 14, L + w - 14));
      g.fillRect(tx - 10, y + 4, 20, 4); g.fillRect(tx - 6, y + 8, 12, 4); g.fillRect(tx - 4, y + 12, 8, 4);
      g.fillStyle = '#fff'; g.fillRect(L + 4, T, w - 8, h); g.fillRect(L, T + 4, w, h - 8); g.fillRect(tx - 6, y - 1, 12, 5); g.fillRect(tx - 2, y + 4, 4, 6);
      g.fillStyle = '#16142a'; g.fillText(b.s, x, T + h / 2 + 1);
    }
    for (const t of texts) { // pops in, then drifts up
      if (t.t > .85 && (t.t * 24 | 0) & 1) continue;
      const s = t.t < .07 ? t.size * 1.35 : t.size, y = px(t.y - Math.min(1, t.t * 2.2) * 40);
      g.font = Math.round(s) + 'px "Kuvendi Arcade"'; g.lineWidth = 8; g.strokeStyle = '#0b0a14'; const half = g.measureText(t.s).width / 2 + 8, tx = px(KG.clamp(t.x, v0 + half, v1 - half)); g.strokeText(t.s, tx, y);
      g.fillStyle = t.col; g.fillText(t.s, tx, y);
    }
  };
})(window.KG);
