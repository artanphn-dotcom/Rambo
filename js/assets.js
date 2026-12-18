/* Image loading with real progress, plus sprite drawing helpers. */
(function (KG) {
  const img = KG.img = {}, S = KG.SPRITE_SCALE = 2; // one art pixel = two scene pixels
  KG.load = onProgress => {
    const list = KG.ATLAS.images, total = list.reduce((a, l) => a + l[2], 0); let done = 0;
    const fonts = document.fonts ? Promise.all(['16px "Kuvendi Arcade"', '16px "Jersey 10"'].map(f => document.fonts.load(f, 'ËÇëç'))).catch(() => {}) : 0;
    return Promise.all(list.map(([key, src, bytes]) => new Promise((ok, no) => {
      const i = new Image(); img[key] = i;
      i.onload = () => { const end = () => { done += bytes; onProgress(done / total); ok(); }; i.decode ? i.decode().then(end, end) : end(); };
      i.onerror = () => no(new Error('Nuk u ngarkua: ' + src)); i.src = src;
    })).concat(fonts));
  };
  KG.drawSprite = (g, sheet, f, x, y, flip) => {
    const a = KG.ATLAS.sheets[sheet], i = img[sheet], sx = (f % a.cols) * a.cw, sy = ((f / a.cols) | 0) * a.ch;
    x = Math.round(x); y = Math.round(y);
    if (flip) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(i, sx, sy, a.cw, a.ch, -a.ax * S, y - a.ay * S, a.cw * S, a.ch * S); g.restore(); }
    else g.drawImage(i, sx, sy, a.cw, a.ch, x - a.ax * S, y - a.ay * S, a.cw * S, a.ch * S);
  };
  KG.rnd = (a, b) => a + Math.random() * (b - a);
  KG.pick = a => a[(Math.random() * a.length) | 0];
  KG.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
})(window.KG);
