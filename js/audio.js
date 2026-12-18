/* Original chiptune music and sound effects, synthesised with the Web Audio API. */
(function (KG) {
  let ac, master, duck, voiceBus, voice, musicBus, sfxBus, noiseBuf, chatter, timer;
  const A = KG.audio = { muted: false, music: .7, sfx: .9, chaos: 0 };
  const N = {}; 'C C# D D# E F F# G G# A A# B'.split(' ').forEach((n, i) => { for (let o = 1; o < 8; o++) N[n + o] = 440 * Math.pow(2, (i + (o - 4) * 12 - 9) / 12); });

  A.unlock = () => {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      ac = new C(); master = ac.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 5;
      A.out = ac.createGain(); duck = ac.createGain(); master.connect(duck); duck.connect(A.out);
      voiceBus = ac.createGain(); voiceBus.connect(A.out); // past the compressor, so speech stays on top of the mix
       A.out.connect(ac.destination);
      musicBus = ac.createGain(); sfxBus = ac.createGain(); musicBus.connect(master); sfxBus.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A.apply(); loadClips();
      document.addEventListener('visibilitychange', () => { if (document.hidden) ac.suspend(); else ac.resume(); });
    }
    if (ac.state === 'suspended') ac.resume();
  };
  A.blocked = () => !ac || ac.state !== 'running';
  A.apply = () => { if (!ac) return; A.out.gain.value = A.muted ? 0 : 1; musicBus.gain.value = A.music * .5; sfxBus.gain.value = A.sfx; voiceBus.gain.value = A.sfx * 1.45; };
  A.toggle = () => { A.muted = !A.muted; A.apply(); return A.muted; };

  // ---- voices -------------------------------------------------------------
  function tone(f, t, d, type, v, slide, bus, att) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + (att || .004)); g.gain.setValueAtTime(v * .8, t + d * .5); g.gain.exponentialRampToValueAtTime(.0005, t + d);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + d + .02);
  }
  function noise(t, d, f, v, type, bus, slide) {
    const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true;
    q.type = type || 'bandpass'; q.frequency.setValueAtTime(f, t); if (slide) q.frequency.exponentialRampToValueAtTime(slide, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + d);
    s.connect(q); q.connect(g); g.connect(bus); s.start(t, Math.random() * .5); s.stop(t + d + .02);
  }
  const kick = (t, v) => tone(150, t, .12, 'sine', v, 42, musicBus), snare = (t, v) => { noise(t, .11, 1800, v, 'highpass', musicBus); tone(220, t, .06, 'triangle', v * .6, 120, musicBus); }, hat = (t, v) => noise(t, .035, 7000, v, 'highpass', musicBus);

  // ---- sound effects --------------------------------------------------------
  const FX = {
    nav: t => tone(660, t, .06, 'square', .14, 0, sfxBus),
    confirm: t => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .06, .1, 'square', .15, 0, sfxBus)),
    start: t => { FX.gavel(t); [392, 523, 659, 784].forEach((f, i) => tone(f, t + .35 + i * .09, .16, 'square', .15, 0, sfxBus)); },
    whoosh: t => noise(t, .12, 900, .22, 'bandpass', sfxBus, 3200),
    slap: t => { const k = KG.rnd(.9, 1.15); noise(t, .05, 2600 * k, .9, 'bandpass', sfxBus); noise(t, .12, 1300 * k, .45, 'highpass', sfxBus); tone(330 * k, t, .09, 'square', .22, 90, sfxBus); },
    big: t => { FX.slap(t); tone(170, t, .28, 'sawtooth', .3, 45, sfxBus); noise(t, .25, 600, .5, 'lowpass', sfxBus); },
    step: t => noise(t, .035, 420, .13, 'lowpass', sfxBus),
    run: t => noise(t, .04, 620, .1, 'lowpass', sfxBus),
    paper: t => { for (let i = 0; i < 5; i++) noise(t + i * .035, .05, KG.rnd(3000, 6500), .1, 'bandpass', sfxBus); },
    bottle: t => [0, .11, .18, .22].forEach((d, i) => { tone(880 - i * 60, t + d, .05, 'triangle', .2 - i * .04, 500, sfxBus); noise(t + d, .03, 2500, .1, 'bandpass', sfxBus); }),
    combo: (t, n) => { const b = 440 * Math.pow(2, Math.min(n, 5) / 6); [1, 1.25, 1.5, 2].forEach((m, i) => tone(b * m, t + i * .045, .09, 'square', .16, 0, sfxBus)); },
    chaos: t => { for (let i = 0; i < 6; i++) tone(i % 2 ? 880 : 587, t + i * .09, .09, 'sawtooth', .15, 0, sfxBus); FX.big(t); },
    guard: t => { [0, .16].forEach(d => { tone(2350, t + d, .12, 'square', .09, 2600, sfxBus); noise(t + d, .12, 4200, .12, 'bandpass', sfxBus); }); },
    gavel: t => [0, .17, .34].forEach(d => { tone(240, t + d, .07, 'square', .3, 90, sfxBus); noise(t + d, .05, 900, .5, 'bandpass', sfxBus); }),
    grab: t => { tone(160, t, .25, 'sawtooth', .25, 70, sfxBus); noise(t, .1, 500, .4, 'lowpass', sfxBus); },
    tick: t => tone(1100, t, .03, 'square', .12, 0, sfxBus),
    escape: t => [392, 494, 587, 784, 988].forEach((f, i) => tone(f, t + i * .05, .08, 'square', .16, 0, sfxBus)),
    pickup: t => [784, 1175].forEach((f, i) => tone(f, t + i * .07, .1, 'triangle', .3, 0, sfxBus)),
    dodge: t => tone(500, t, .14, 'triangle', .28, 1400, sfxBus),
    hop: t => tone(260, t, .2, 'square', .1, 720, sfxBus),
    yelp: t => { const b = KG.rnd(380, 760); tone(b, t, .13, 'sawtooth', .1, b * 1.7, sfxBus); tone(b * 1.6, t + .12, .12, 'sawtooth', .07, b * .8, sfxBus); },
    voice: (t, b) => { for (let i = 0; i < 6; i++) tone((b || 420) * KG.rnd(.85, 1.25), t + i * .075, .06, 'sawtooth', .055, 0, sfxBus); },
    warn: t => tone(988, t, .08, 'square', .16, 0, sfxBus),
    tired: t => tone(300, t, .35, 'triangle', .2, 110, sfxBus)
  };
  A.play = (n, arg) => { if (ac && ac.state === 'running' && !A.muted) FX[n](ac.currentTime + .001, arg); };

  // Recorded clips (js/voices.js), decoded once the audio is unlocked.
  const clips = {};
  function loadClips() {
    for (const k in KG.VOICES) {
      const raw = atob(KG.VOICES[k]), b = new Uint8Array(raw.length); for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i);
      ac.decodeAudioData(b.buffer, buf => { clips[k] = buf; }, () => {});
    }
  }
  // Plays a clip with everything else turned down; returns its length in seconds, or 0 if there is none (the caller then uses a synth blip).
  A.clip = k => {
    const buf = clips[k]; if (!buf || ac.state !== 'running') return 0;
    if (voice) try { voice.stop(); } catch (e) {} // she never talks over herself
    const s = voice = ac.createBufferSource(), t = ac.currentTime, m = duck.gain; s.buffer = buf; s.connect(voiceBus); s.start();
    m.cancelScheduledValues(t); m.setTargetAtTime(.3, t, .03); m.setTargetAtTime(1, t + buf.duration, .15);
    return buf.duration;
  };

  // ---- music ----------------------------------------------------------------
  // Each song is a step function called by a look-ahead scheduler.
  const seq = s => s.trim().split(/\s+/);
  const C_MEL = seq('D4 . . A4 . . F#4 G4 A4 . . . D5 . . . B4 . . A4 G4 . F#4 . E4 . . . A4 . . . D4 . . A4 . . F#4 G4 A4 . . . D5 . . . E5 . . D5 C#5 . B4 . D5 . . . . . . .');
  const C_BAS = seq('D2 D2 G2 A2 G2 D2 A2 A2 D2 D2 F#2 B2 G2 A2 D2 D2'), C_HAR = seq('F#4 F#4 F#4 F#4 G4 F#4 E4 E4 F#4 F#4 F#4 F#4 G4 E4 F#4 F#4');
  const S_BAS = seq('A2 . A2 E3 . A2 C3 . F2 . F2 C3 . F2 G2 G#2'), S_ARP = seq('A4 C5 E5 C5 A4 C5 E5 G5 F4 A4 C5 A4 G#4 B4 D5 E5');
  // In-game loop: 7/8 (3+2+2) in D phrygian dominant, a nod to local dance rhythms.
  const G_BAS = ['D2 . D2 . A2 . D2 . C3 . D2 . D#2 .', 'D2 . D2 . A2 . D2 . C3 . A#2 . A2 .', 'G2 . G2 . D3 . G2 . F2 . G2 . G#2 .', 'A2 . A2 . E3 . A2 . G2 . D#2 . D2 .'].map(seq);
  const G_ARP = ['D4 F#4 A4 F#4 D5 A4 F#4 A4 D5 C5 A4 F#4 D#4 F#4', 'D4 F#4 A4 F#4 D5 A4 G4 A#4 D5 A#4 A4 G4 F#4 D#4', 'G4 A#4 D5 A#4 G5 D5 A#4 D5 G5 F5 D5 A#4 G4 A4', 'A4 C5 D#5 C5 A5 D#5 C5 A4 F#4 G4 A4 C5 D#5 D5'].map(seq);
  const G_MEL = ['D5 . . D#5 F#5 . G5 . F#5 . D#5 . D5 .', 'A5 . . G5 F#5 . G5 F#5 D#5 . D5 . C5 .', 'A#5 . . A5 G5 . F5 . G5 . D5 . A#4 .', 'A5 . G5 . F#5 . D#5 . F#5 D#5 D5 C5 D5 .'].map(seq);
  const n = (x, t, d, ty, v) => x && x !== '.' && tone(N[x], t, d, ty, v, 0, musicBus);
  const SONGS = {
    intro: { dt: () => .165, step(i, t) {
      const k = i % 64, b = k >> 2; n(C_MEL[k], t, .42, 'square', .13); n(C_MEL[k], t, .42, 'sawtooth', .05);
      if (!(k & 3)) { n(C_BAS[b], t, .55, 'triangle', .34); n(C_HAR[b], t, .6, 'square', .045); }
      if (k % 8 === 0) kick(t, .5); if (k % 8 === 4) snare(t, .12); if (k % 16 > 12) snare(t, .07); } },
    select: { dt: () => .135, step(i, t) { const k = i % 16; n(S_BAS[k], t, .14, 'triangle', .36); if (i % 64 > 15) n(S_ARP[k], t, .09, 'square', .07); if (k % 4 === 0) kick(t, .5); if (k % 8 === 4) snare(t, .14); if (k & 1) hat(t, .06); } },
    game: { dt: () => .125 - .042 * Math.min(1, A.chaos / 100), step(i, t) {
      const k = i % 14, bar = ((i / 14) | 0) % 4, c = A.chaos, part = ((i / 56) | 0) % 4;
      n(G_BAS[bar][k], t, .13, 'triangle', .38); if (c > 55) n(G_BAS[bar][k], t, .1, 'sawtooth', .09);
      if (k === 0 || k === 6 || k === 10) kick(t, .55); if (k === 4 || k === 12 || (c > 70 && k === 8)) snare(t, .15);
      if (c > 12 && !(k & 1)) hat(t, .06); if (c > 65 && (k & 1)) hat(t, .05);
      if (c > 20 || part === 1) n(G_ARP[bar][k], t, .07, 'square', .045);
      if ((c > 35 && part !== 2) || part === 3) n(G_MEL[bar][k], t, .17, 'square', .1);
      if (c > 80 && G_MEL[bar][k] !== '.') tone(N[G_MEL[bar][k]] / 2, t, .15, 'sawtooth', .06, 0, musicBus); } }
  };
  let cur = null, step = 0, next = 0;
  const sched = () => { if (!cur || ac.state !== 'running') return; if (next < ac.currentTime - .3) next = ac.currentTime + .05; while (next < ac.currentTime + .14) { SONGS[cur].step(step++, next); next += SONGS[cur].dt(); } };
  A.song = name => { if (!ac || cur === name) return; cur = name; step = 0; next = ac.currentTime + .08; clearInterval(timer); if (name) timer = setInterval(sched, 35); };
  A.jingle = win => {
    if (!ac) return; A.song(null); const t = ac.currentTime + .08;
    if (win) ['D4', 'F#4', 'A4', 'D5', 'A4', 'D5', 'F#5'].forEach((x, i) => { n(x, t + i * .13, i > 5 ? .9 : .16, 'square', .17); n(x, t + i * .13, i > 5 ? .9 : .16, 'triangle', .2); });
    else ['A4', 'G#4', 'G4', 'F#4', 'F4', 'D4'].forEach((x, i) => { n(x, t + i * .2, i > 4 ? 1 : .2, 'square', .15); n(x.replace('4', '2'), t + i * .2, .22, 'triangle', .35); });
  };

  // Crowd murmur: noise shaped by a few wandering formant filters.
  A.murmur = on => {
    if (!ac) return;
    if (!on) { if (chatter) { chatter.s.stop(); clearInterval(chatter.i); chatter = null; } return; }
    if (chatter) return;
    if (clips.background_noise) { // the real chamber, louder as the chaos grows
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = clips.background_noise; s.loop = true; g.gain.value = .35; s.connect(g); g.connect(sfxBus); s.start();
      chatter = { s, i: setInterval(() => { g.gain.setTargetAtTime(.35 + A.chaos * .006, ac.currentTime, .5); s.playbackRate.setTargetAtTime(1 + A.chaos * .0008, ac.currentTime, .5); }, 250) }; return;
    }
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; g.gain.value = .05; g.connect(sfxBus);
    const fs = [320, 540, 900, 1400].map(f => { const q = ac.createBiquadFilter(), v = ac.createGain(); q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 7; s.connect(q); q.connect(v); v.connect(g); return { q, v, f }; });
    s.start(); chatter = { s, i: setInterval(() => { const t = ac.currentTime; g.gain.setTargetAtTime(.05 + A.chaos * .0011, t, .5); fs.forEach(o => { o.q.frequency.setTargetAtTime(o.f * KG.rnd(.8, 1.3), t, .05); o.v.gain.setTargetAtTime(Math.random() < .3 ? .15 : KG.rnd(.5, 1.6), t, .04); }); }, 110) };
  };
  A.pause = p => { if (ac) p ? ac.suspend() : ac.resume(); };
})(window.KG);
