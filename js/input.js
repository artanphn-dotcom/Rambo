/* Keyboard and touch input. Read `x`,`y` (-1..1) and consume `slap` / `special` edges. */
(function (KG) {
  const keys = {}, I = KG.input = { x: 0, y: 0, slapT: 0, specialT: 0, active: false, touch: false, anchor: null, onPause: null, onMute: null };
  const MOVE = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
  const BUFFER = .16; // an early press still counts for this long
  addEventListener('keydown', e => {
    if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey) I.onMute && I.onMute();
    if (e.code === 'Escape' && !e.repeat) I.onPause && I.onPause();
    if (!I.active || e.ctrlKey || e.metaKey) return;
    if (MOVE[e.code]) { keys[MOVE[e.code]] = 1; e.preventDefault(); }
    if (e.code === 'Space') { if (!e.repeat) I.slapT = BUFFER; e.preventDefault(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (!e.repeat) I.specialT = BUFFER; e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (MOVE[e.code]) keys[MOVE[e.code]] = 0; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = 0; drag = null; I.anchor = null; });

  // Touch: the first dragging finger steers relative to where it landed; any quick tap slaps.
  const DEAD = 10, FULL = 42, TAP_MS = 230, pts = new Map(); let drag = null;
  I.bind = el => {
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { if (I.active) I.slapT = BUFFER; return; }
      I.touch = true; e.preventDefault();
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, ax: e.clientX, ay: e.clientY, t: performance.now(), moved: false });
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (!p.moved && Math.hypot(p.x - p.ax, p.y - p.ay) > DEAD) { p.moved = true; if (drag === null || !pts.has(drag)) drag = e.pointerId; }
      if (drag === e.pointerId) { // the anchor trails the finger so reversing direction is instant
        const dx = p.x - p.ax, dy = p.y - p.ay, l = Math.hypot(dx, dy);
        if (l > FULL) { p.ax += dx * (1 - FULL / l); p.ay += dy * (1 - FULL / l); }
      }
    });
    const up = e => {
      const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId);
      if (drag === e.pointerId) drag = null;
      if (e.type === 'pointerup' && !p.moved && performance.now() - p.t < TAP_MS) I.slapT = BUFFER;
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  };
  ['touchmove', 'gesturestart', 'dblclick'].forEach(n => document.addEventListener(n, e => { if (!(e.target.closest && e.target.closest('.scroll'))) e.preventDefault(); }, { passive: false }));

  I.update = dt => {
    let x = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), y = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    I.anchor = null;
    const p = drag !== null && pts.get(drag);
    if (p) {
      const dx = p.x - p.ax, dy = p.y - p.ay, l = Math.hypot(dx, dy); I.anchor = p;
      if (l > DEAD * .6) { const s = Math.min(1, l / (FULL * .7)) / l; x = dx * s; y = dy * s; }
    } else { const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } }
    I.x = x; I.y = y;
    I.slapT = Math.max(0, I.slapT - dt); I.specialT = Math.max(0, I.specialT - dt);
  };
  I.reset = () => { for (const k in keys) keys[k] = 0; pts.clear(); drag = null; I.slapT = I.specialT = I.x = I.y = 0; I.anchor = null; };
})(window.KG);
