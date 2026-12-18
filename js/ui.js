/* HUD, banners, layout and volume widgets (DOM, updated only when a value changes). */
(function (KG) {
  const $ = id => document.getElementById(id), cache = {}, U = KG.ui = {};
  const put = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
  const css = (id, k, v) => { if (cache[id + k] !== v) { cache[id + k] = v; $(id).style.setProperty(k, v); } };
  let shown = 0, bt, tt;

  U.hero = id => { const c = KG.CHARS[id]; $('hud-face').src = KG.ATLAS.portraits[id]; put('hud-name', c.name); };
  U.reset = () => { shown = 0; U.prompt(false); $('banner').className = ''; };
  U.update = (w, dt) => {
    const p = w.player, s = Math.ceil(w.left); shown += (w.score - shown) * Math.min(1, dt * 14); if (w.score - shown < 1) shown = w.score;
    put('hud-time', String(s / 60 | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')); put('hud-score', String(Math.round(shown)).padStart(6, '0')); put('hud-combo', '×' + w.mult);
    css('hud-energy', '--v', (p.energy / p.c.energy).toFixed(2)); css('hud-chaos', '--v', (w.chaos / 100).toFixed(2)); css('hud-combo', '--c', (KG.clamp(w.comboT / 3.4, 0, 1) * (w.combo ? 1 : 0)).toFixed(1));
    const st = p.hearts + '|' + (s <= 10) + '|' + w.mult + '|' + (w.chaos > 70) + '|' + p.exhausted + '|' + (p.energy >= 40);
    if (cache.st !== st) {
      cache.st = st; [...$('hud-hearts').children].forEach((h, i) => h.classList.toggle('off', i >= p.hearts));
      const c = $('hud').classList; c.toggle('late', s <= 10); c.toggle('hot', w.chaos > 70); c.toggle('tired', p.exhausted); $('hud-combo').dataset.m = w.mult; $('btn-special').classList.toggle('ready', p.energy >= 40);
    }
  };
  U.banner = (text, kind) => { const b = $('banner'); b.textContent = text; b.className = ''; void b.offsetWidth; b.className = 'on ' + kind; clearTimeout(bt); bt = setTimeout(() => { b.className = ''; }, kind === 'combo' ? 1000 : kind === 'caught' ? 4200 : 1900); };
  U.prompt = on => { $('prompt').classList.toggle('on', !!on); $('prompt').textContent = KG.input.touch ? 'TROKIT SHPEJT PËR T\'U LIRUAR!' : 'SHTYP SPACE SHPEJT PËR T\'U LIRUAR!'; };
  U.toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); };
  U.volumes = () => { for (const k of ['music', 'sfx']) $('vol-' + k).style.setProperty('--v', KG.audio[k]); };
  U.mute = () => { KG.audio.unlock(); const m = KG.audio.toggle(); document.querySelectorAll('.btn-mute').forEach(b => { b.classList.toggle('off', m); b.setAttribute('aria-pressed', m); }); };

  // Landscape shows the whole chamber (phones move the HUD to the side margins).
  // Upright screens zoom in instead: KG.view is the slice of the chamber that the camera shows, in scene pixels.
  KG.view = { x: 0, w: KG.map.W };
  U.layout = () => {
    const W = innerWidth, H = innerHeight, MW = KG.map.W, MH = KG.map.H, A = MW / MH, rs = document.documentElement, root = rs.style, v = KG.view, cls = document.body.classList;
    const tall = H > W * 1.05, side = (W - H * A) / 2, wide = !tall && side >= 92 && H < 620; let bar, w, h, hud, u;
    if (tall) {
      const safe = parseFloat(getComputedStyle(rs).getPropertyValue('--sat')) || 0;
      hud = Math.min(W / 43, H / 70); bar = Math.round(hud * 10.8 + safe); w = W;
      h = Math.round(Math.min(H - bar - Math.max(104, H * .16), W * MH / 620)); v.w = Math.min(MW, Math.round(W / h * MH / 2) * 2); u = Math.min(W / 50, H / 90);
    } else {
      bar = wide ? 0 : Math.max(38, Math.min(76, H * .082)); w = Math.min(W, (H - bar) * A); h = w / A; v.w = MW;
      hud = wide ? Math.min(side / 11.5, H / 30) : Math.min(bar / 5.4, w / 112); u = Math.min(W / 96, H / 54);
    }
    cls.toggle('wide', wide); cls.toggle('tall', tall);
    for (const [k, n] of [['w', w], ['h', h], ['bar', bar], ['side', (W - w) / 2], ['hud', hud], ['u', u]]) root.setProperty('--' + k, n + 'px');
    U.camera(1); KG.resize();
    const cv = $('game'); cv.style.imageRendering = w * (devicePixelRatio || 1) < cv.width * .98 ? 'auto' : 'pixelated';
  };
  // Follows the player with a little look-ahead; a no-op when the whole chamber fits.
  U.camera = k => {
    const v = KG.view, w = KG.scenes.world, max = KG.map.W - v.w; if (max <= 0) { v.x = 0; return; }
    const t = KG.clamp((w ? w.player.x + (w.over ? 0 : KG.input.x * 70) : KG.map.W / 2) - v.w / 2, 0, max); v.x = KG.clamp(v.x + (t - v.x) * Math.min(1, k), 0, max);
  };
})(window.KG);
