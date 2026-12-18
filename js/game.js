/* Boot and main loop. */
(function (KG) {
  const cv = document.getElementById('game'), g = cv.getContext('2d', { alpha: false }), S = KG.scenes;
  let quality = 1, last = 0, slow = 0, n = 0;
  KG.hitStop = 0;
  // Cheap phones drop to half resolution, which is exactly the native pixel-art grid.
  const setQuality = q => { quality = q; KG.ui.layout(); };
  KG.resize = () => { // resizing clears the canvas, so repaint at once (the game may be paused)
    const w = Math.round(KG.view.w * quality), h = Math.round(KG.map.H * quality); if (cv.width === w && cv.height === h) return;
    cv.width = w; cv.height = h; if (S.world) draw(S.world);
  };

  function draw(w) { g.setTransform(quality, 0, 0, quality, -Math.round(KG.view.x * quality), 0); g.imageSmoothingEnabled = false; w.draw(g); }
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000; last = now; const w = S.world;
    if (!w || S.now !== 'play' || S.paused) return;
    if (raw > .25) return; // came back from a background tab
    if (quality === 1 && w.time > 1) { n++; if (raw > .024) slow++; if (n === 120) { if (slow > 60) setQuality(.5); n = slow = 0; } }
    let dt = Math.min(raw, .05);
    if (KG.hitStop > 0) { KG.hitStop -= dt; dt *= .12; } // a blink of hit-stop gives slaps weight
    KG.input.update(raw); w.update(dt); if (S.now !== 'play') return;
    KG.ui.camera(raw * (w.time < 1.5 ? 2.2 : 6)); draw(w); KG.ui.update(w, raw);
    const a = KG.input.anchor, s = document.getElementById('stick');
    s.classList.toggle('on', !!a); if (a) s.style.transform = `translate(${a.ax}px,${a.ay}px)`;
  }

  S.bind(); KG.input.bind(document.getElementById('stage')); KG.input.bind(document.getElementById('pad')); KG.input.onMute = KG.ui.mute; KG.ui.volumes();
  document.querySelectorAll('.btn-mute').forEach(b => b.addEventListener('click', KG.ui.mute));
  document.getElementById('btn-pause').addEventListener('click', () => S.pause());
  const sp = document.getElementById('btn-special'); sp.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); KG.input.specialT = .16; });
  addEventListener('resize', KG.ui.layout); addEventListener('orientationchange', () => setTimeout(KG.ui.layout, 200));
  document.addEventListener('visibilitychange', () => { if (document.hidden) S.pause(true); });
  if (/[?&]low\b/.test(location.search)) setQuality(.5);
  KG.ui.layout(); S.loading(); requestAnimationFrame(frame);
})(window.KG);
