/* Loading, character select, pause and end-of-round screens. */
(function (KG) {
  const $ = id => document.getElementById(id), S = KG.scenes = { now: 'loading', world: null, chosen: 'ramush', level: 2 };
  const TITLES = [[0, 'Deputet i qetë'], [4000, 'Deputet aktiv'], [10000, 'Seancë e tensionuar'], [20000, 'Kaos parlamentar'], [35000, 'Seancë e ndërprerë']];
  // The high score survives across rounds in this session.
  let best = 0;
  const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
  const show = id => { document.querySelectorAll('.screen').forEach(e => e.classList.toggle('on', e.id === id)); document.body.dataset.scene = S.now; };

  S.loading = () => {
    show('loading'); S.theme();
    KG.load(p => { const n = Math.round(p * 24); $('bar').style.setProperty('--p', n / 24); $('pct').textContent = Math.round(p * 100) + '%'; })
      .then(() => {
        KG.occluders = KG.map.buildOccluders(KG.img.scene); $('loading').classList.add('ready'); $('btn-start').focus({ preventScroll: true });
      })
      .catch(e => { $('pct').textContent = e.message; });
  };
  // Theme during loading. Browsers hold the sound back until the first tap or key, so any of them starts it.
  S.theme = () => {
    const ev = ['pointerup', 'touchend', 'click', 'keydown'], hint = () => { $('hint').hidden = !KG.audio.blocked(); };
    const go = () => { KG.audio.unlock(); setTimeout(() => { hint(); if (!KG.audio.blocked()) ev.forEach(n => removeEventListener(n, go, true)); }, 150); };
    ev.forEach(n => addEventListener(n, go, true)); KG.audio.unlock(); KG.audio.song('intro'); setTimeout(hint, 400);
  };
  S.title = () => { // the first tap unlocks audio; the theme plays while the arms are on screen
    KG.audio.unlock(); KG.audio.play('confirm'); S.select(true);
    if (KG.input.touch || matchMedia('(pointer:coarse)').matches) {
      const r = document.documentElement; if (r.requestFullscreen) r.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }
  };
  S.select = first => {
    S.now = 'select'; S.world = null; KG.input.active = false; KG.audio.murmur(false); show('select'); S.pickChar(S.chosen, true); S.pickLevel(S.level, true); KG.audio.song(first ? 'intro' : 'select');
  };
  S.pickLevel = (l, quiet) => {
    S.level = l; document.querySelectorAll('.lvl').forEach(c => { const on = +c.dataset.l === l; c.classList.toggle('sel', on); c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1; });
    if (!quiet) KG.audio.play('nav');
  };
  S.pickChar = (id, quiet) => {
    S.chosen = id; document.querySelectorAll('.card').forEach(c => { const on = c.dataset.id === id; c.classList.toggle('sel', on); c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1; });
    if (!quiet) KG.audio.play('nav');
  };
  S.start = () => {
    KG.audio.unlock(); KG.audio.song(null); S.now = 'play'; S.paused = false; KG.ui.hero(S.chosen);
    const w = new KG.World(S.chosen, S.level); S.world = w;
    KG.view.x = (KG.map.W - KG.view.w) / 2; KG.input.active = true; show(null);
    KG.ui.reset(); KG.ui.banner(KG.LEVELS[S.level].name + ' – NIVELI ' + S.level, 'total'); KG.audio.play('start'); KG.audio.murmur(true); setTimeout(() => S.now === 'play' && KG.audio.song('game'), 900);
    document.activeElement && document.activeElement.blur();
  };
  S.pause = on => {
    if (S.now !== 'play' || (S.world && S.world.over)) return; if (on === undefined) on = !S.paused; if (on === S.paused) return;
    S.paused = on; KG.input.active = !on; KG.input.reset(); KG.audio.pause(on && !S.sliding); show(on ? 'pause' : null); if (on) $('btn-resume').focus({ preventScroll: true });
  };
  S.quit = () => { S.paused = false; KG.audio.pause(false); KG.ui.reset(); S.select(); };
  S.end = w => {
    if (S.now !== 'play') return; S.now = 'end'; KG.input.active = false; KG.audio.murmur(false); KG.ui.reset();
    const survived = Math.round(w.time); let t = TITLES[0][1]; for (const [m, n] of TITLES) if (w.score >= m) t = n;
    best = Math.max(best, w.score); S.result = { score: w.score, best };
    $('end-portrait').src = KG.ATLAS.portraits[w.player.id]; $('end-name').textContent = w.player.c.name; $('end-title').textContent = t; $('end-score').textContent = fmt(w.score);
    $('end-slaps').textContent = w.slaps; $('end-combo').textContent = w.bestCombo; $('end-time').textContent = survived + ' s'; $('end-esc').textContent = w.escapes;
    const eb = $('end-best'); if (eb) eb.textContent = fmt(best);
    $('end-how').textContent = w.over === 'caught' ? 'Sigurimi ju përcolli te dera.' : 'I mbijetuat seancës deri në fund!';
    show('end'); KG.audio.song('select');
    S.endAt = performance.now(); setTimeout(() => S.now === 'end' && $('btn-again').focus({ preventScroll: true }), 1200); // frantic SPACE presses must not restart the round
  };
  S.share = async () => {
    const c = document.querySelector('link[rel=canonical]'), url = c && c.href && /^https?:/.test(location.protocol) ? c.href : location.origin + location.pathname;
    const text = 'Unë grumbullova ' + fmt(S.result.score) + ' pikë në Kuvend! A mundesh ma shumë?';
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: document.title, text, url }); } catch (_) {} return; }
    const full = text; let ok = false;
    try { await navigator.clipboard.writeText(full); ok = true; } catch (_) { const a = document.createElement('textarea'); a.value = full; document.body.appendChild(a); a.select(); ok = document.execCommand('copy'); a.remove(); }
    KG.ui.toast(ok ? 'Teksti u kopjua!' : 'Kopjimi nuk funksionoi.');
  };

  S.bind = () => {
    const on = (id, f) => $(id).addEventListener('click', () => { KG.audio.unlock(); f(); });
    on('btn-start', S.title); on('btn-go', () => { KG.audio.play('confirm'); S.start(); });
    on('btn-resume', () => S.pause(false)); on('btn-quit', S.quit); on('btn-again', () => { if (performance.now() - S.endAt > 600) S.start(); }); on('btn-other', () => { KG.audio.play('nav'); S.select(); }); on('btn-share', S.share);
    document.querySelectorAll('.card').forEach(c => { c.addEventListener('click', () => { KG.audio.unlock(); S.pickChar(c.dataset.id); }); c.addEventListener('dblclick', S.start); });
    document.querySelectorAll('.lvl').forEach(c => { c.addEventListener('click', () => { KG.audio.unlock(); S.pickLevel(+c.dataset.l); }); });
    addEventListener('keydown', e => {
      if (S.now !== 'select' || e.repeat) return;
      if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) { e.preventDefault(); S.pickChar(S.chosen === 'ramush' ? 'beke' : 'ramush'); document.querySelector('.card.sel').focus({ preventScroll: true }); }
      if (['Digit1', 'Numpad1'].includes(e.code)) S.pickLevel(1);
      if (['Digit2', 'Numpad2'].includes(e.code)) S.pickLevel(2);
      if (['Digit3', 'Numpad3'].includes(e.code)) S.pickLevel(3);
      if (e.code === 'Enter' || e.code === 'Space') { if (e.target.id === 'btn-go') return; e.preventDefault(); KG.audio.unlock(); KG.audio.play('confirm'); S.start(); }
    });
    KG.input.onPause = () => S.pause();
    for (const k of ['music', 'sfx']) document.querySelectorAll('#vol-' + k + ' button').forEach(b => b.addEventListener('click', () => { KG.audio[k] = KG.clamp(Math.round((KG.audio[k] + +b.dataset.d * .2) * 10) / 10, 0, 1); KG.audio.apply(); KG.ui.volumes(); }));
  };
})(window.KG);
