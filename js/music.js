/* Music: "Moonlit Waltz", the background score, written for the lesson's
   moonlit-graveyard art. A playful, slightly spooky waltz in D minor
   (100 bpm, 3/4, 32 bars, about 58 s a time round):
     A (bars 1-16)  celesta melody over pizzicato strings and a soft "ooh" choir
     B (bars 17-32) a theremin sings, the celesta adds twinkles
   A far-off bell tolls at the top of every other round; crickets and an owl give
   the night air. It is played live (no file), so it loops without a seam and
   changes a little each time round (the melody moves up an octave, music-box
   style, on alternate rounds). It plays under the voice-over: the engine ducks
   it whenever a line is spoken. G.Music.start() begins it (on Play). */
(function () {
  'use strict';
  const A = G.Audio;
  const BEAT = 0.6, BAR = 3 * BEAT, LOOP = 32 * BAR;

  /* chords: bass (root, fifth), pizzicato "pah" chord, choir, twinkle notes */
  const CH = {
    Dm: { bass: [38, 45], pah: [53, 57, 62], pad: [57, 62, 65], spark: [86, 89, 93] },
    Gm: { bass: [43, 38], pah: [55, 58, 62], pad: [55, 58, 62], spark: [86, 91, 94] },
    A7: { bass: [45, 40], pah: [52, 55, 61], pad: [55, 61, 64], spark: [85, 88, 91] },
    A: { bass: [45, 40], pah: [52, 57, 61], pad: [52, 57, 61], spark: [85, 88, 93] },
    Bb: { bass: [46, 41], pah: [53, 58, 62], pad: [53, 58, 62], spark: [86, 89, 94] },
    F: { bass: [41, 36], pah: [53, 57, 60], pad: [53, 57, 60], spark: [84, 89, 93] },
  };
  const PROG = ('Dm Dm Gm Gm A7 A7 Dm Dm Dm Dm Gm Gm Bb A7 Dm Dm ' +
    'Bb Bb F F Gm Gm A A7 Bb Bb F F Gm A7 Dm A7').split(' ');

  /* celesta melody: [beat, midi note, length in beats] */
  const MELODY = [
    [0, 69, 1], [1, 74, 1], [2, 77, 1], [3, 76, 2], [5, 74, 1],
    [6, 70, 1], [7, 74, 1], [8, 79, 1], [9, 77, 1.5], [10.5, 76, 0.5], [11, 74, 1],
    [12, 73, 1], [13, 76, 1], [14, 81, 1], [15, 79, 2], [17, 77, 0.5], [17.5, 76, 0.5],
    [18, 77, 1], [19, 74, 1], [20, 69, 1], [21, 74, 2],
    [24, 69, 1], [25, 74, 1], [26, 77, 1], [27, 81, 2], [29, 79, 0.5], [29.5, 77, 0.5],
    [30, 79, 1], [31, 82, 1], [32, 79, 1], [33, 74, 3],
    [36, 77, 1], [37, 74, 1], [38, 70, 1], [39, 73, 1], [40, 76, 1], [41, 79, 1],
    [42, 77, 1.5], [43.5, 76, 0.5], [44, 74, 1], [45, 74, 2],
  ];
  const TURN = [[93, 73, 1], [94, 76, 1], [95, 79, 1]]; // bar 32: back to the top
  /* theremin, bars 17-31 */
  const THEREMIN = [
    [48, 74, 3], [51, 77, 2], [53, 74, 1], [54, 72, 3], [57, 69, 2], [59, 72, 1],
    [60, 74, 3], [63, 70, 2], [65, 67, 1], [66, 69, 3], [69, 73, 1.5], [70.5, 76, 1.5],
    [72, 77, 3], [75, 74, 2], [77, 77, 1], [78, 81, 3], [81, 79, 1], [82, 77, 1], [83, 72, 1],
    [84, 70, 1.5], [85.5, 74, 1.5], [87, 76, 2], [89, 73, 1], [90, 74, 3],
  ];

  /* one time round, as timed events */
  const EV = [];
  const ev = (beat, type, o) => EV.push(Object.assign({ beat, t: beat * BEAT, type }, o));
  let runStart = 0;
  PROG.forEach((name, bar) => {
    const c = CH[name], b0 = bar * 3, B = bar >= 16;
    if (bar === 0 || PROG[bar - 1] !== name) {
      runStart = bar;
      let n = 1;
      while (PROG[bar + n] === name) n++;
      ev(b0, 'pad', { ms: c.pad, len: n * 3, v: B ? 0.42 : 0.36 });
    }
    ev(b0, 'bass', { m: c.bass[(bar - runStart) % 2], v: 0.85 });
    ev(b0 + 1, 'pah', { ms: c.pah, v: B ? 0.34 : 0.4 });
    ev(b0 + 2, 'pah', { ms: c.pah, v: B ? 0.28 : 0.33 });
    if (B && bar % 2 === 0 && bar < 31) c.spark.forEach((m, i) => ev(b0 + 1 + i * 0.5, 'spark', { m, v: 0.5 - i * 0.08 }));
  });
  MELODY.forEach(([b, m]) => ev(b, 'cel', { m, v: b % 3 === 0 ? 0.6 : 0.5, mel: true }));
  TURN.forEach(([b, m]) => ev(b, 'cel', { m, v: 0.45 }));
  ev(48, 'theremin', { notes: THEREMIN, v: 0.5 });
  ev(0, 'bell', { m: 50, v: 0.8 });
  ev(30, 'owl', { v: 0.7 });
  EV.sort((a, b) => a.t - b.t);

  /* ---------------- playback ---------------- */
  let ctx = null, ch = null, waves = null, timer = 0, t0 = 0, loop = 0, idx = 0;
  const live = new Set();
  const samples = {};
  const track = (n) => { live.add(n); n.onended = () => live.delete(n); };

  function sample(kind, m) {
    const k = kind + m;
    if (samples[k]) return samples[k];
    const S = A.synth;
    const data = kind === 'cel' ? S.celesta(m) : kind === 'bass' ? S.pizz(m, 1.1, 0.28)
      : kind === 'pah' ? S.pizz(m, 0.45, 0.42) : kind === 'bell' ? S.bell(m) : S.owl();
    return (samples[k] = A.buffer(data));
  }
  /* a mixer channel: level, optional low-pass, pan, hall-reverb send */
  function strip(level, pan, send, lp) {
    const g = ctx.createGain();
    g.gain.value = level;
    let out = g;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.5; out.connect(f); out = f; }
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; out.connect(p); out = p; }
    out.connect(A.musicIn);
    if (send) { const s = ctx.createGain(); s.gain.value = send; out.connect(s); s.connect(A.hallSend); }
    return g;
  }
  const panned = (pan, to) => {
    if (!ctx.createStereoPanner) return to;
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(to); return p;
  };
  function setup() {
    ch = {
      cel: strip(0.5, 0.18, 0.32),
      spark: strip(0.3, 0.42, 0.6),
      bass: strip(0.65, -0.08, 0.12),
      pah: strip(0.7, -0.3, 0.22),
      pad: strip(0.2, 0, 0.55, 1500),
      th: strip(0.19, 0.12, 0.45),
      bell: strip(0.34, -0.38, 0.9),
      amb: strip(0.08, 0, 0.35),
    };
    const wave = (h) => {
      const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1);
      h.forEach((a, i) => (im[i + 1] = a));
      return ctx.createPeriodicWave(re, im);
    };
    waves = { ooh: wave([1, 0.32, 0.1, 0.045, 0.02]), th: wave([1, 0.14, 0.05, 0.02]) };
  }

  function hit(kind, m, T, vel, dest) {
    const src = ctx.createBufferSource();
    src.buffer = sample(kind, m);
    const g = ctx.createGain();
    g.gain.value = vel;
    src.connect(g); g.connect(dest);
    src.start(T);
    track(src);
  }
  /* soft "ooh" choir: two slightly detuned voices per note, slow swell */
  function pad(ms, T, dur, vel) {
    ms.forEach((m) => [-7, 7].forEach((det) => {
      const o = ctx.createOscillator();
      o.setPeriodicWave(waves.ooh);
      o.frequency.value = G.mtof(m);
      o.detune.value = det + (Math.random() - 0.5) * 6;
      const g = ctx.createGain(), v = vel / 6;
      g.gain.setValueAtTime(0, T);
      g.gain.linearRampToValueAtTime(v, T + 0.9);
      g.gain.setValueAtTime(v, T + dur - 0.1);
      g.gain.setTargetAtTime(0, T + dur - 0.1, 0.4);
      o.connect(g); g.connect(ch.pad);
      o.start(T); o.stop(T + dur + 2.4);
      track(o);
    }));
  }
  /* theremin: one gliding voice for the whole phrase, vibrato on held notes */
  function theremin(T0, notes, vel) {
    const o = ctx.createOscillator(), vib = ctx.createOscillator();
    const depth = ctx.createGain(), g = ctx.createGain();
    o.setPeriodicWave(waves.th);
    vib.frequency.value = 5.4;
    depth.gain.value = 0;
    g.gain.value = 0;
    vib.connect(depth); depth.connect(o.detune);
    o.connect(g); g.connect(ch.th);
    const first = notes[0], last = notes[notes.length - 1];
    const start = T0 + first[0] * BEAT, end = T0 + (last[0] + last[2]) * BEAT;
    o.frequency.setValueAtTime(G.mtof(first[1]) * 0.93, start);
    g.gain.setValueAtTime(0, start);
    notes.forEach(([b, m], i) => {
      const t = T0 + b * BEAT;
      o.frequency.setTargetAtTime(G.mtof(m), t, i ? 0.045 : 0.09);
      if (i) g.gain.setTargetAtTime(vel * 0.55, t - 0.07, 0.025);
      g.gain.setTargetAtTime(vel, t, 0.05);
      depth.gain.setTargetAtTime(3, t, 0.02);
      depth.gain.setTargetAtTime(20, t + 0.2, 0.3);
    });
    g.gain.setTargetAtTime(0, end - 0.15, 0.35);
    o.start(start); vib.start(start);
    o.stop(end + 2.5); vib.stop(end + 2.5);
    track(o); track(vib);
  }
  /* crickets left and right, looping under everything */
  function crickets(T) {
    [[5, 4350, 9.7, 0.92, -0.65], [6, 5080, 11.3, 1.17, 0.6]].forEach(([seed, f, d, every, pan], i) => {
      const src = ctx.createBufferSource();
      src.buffer = A.buffer(A.synth.cricket(seed, f, d, every));
      src.loop = true;
      src.connect(panned(pan, ch.amb));
      src.start(T + i * 3.1);
      track(src);
    });
  }

  function play(e, T) {
    const round = loop % 2 === 1; // alternate rounds: melody up an octave
    let vel = e.v * (0.92 + Math.random() * 0.16);
    T += (Math.random() - 0.5) * 0.012;
    if (e.beat % 3 === 1) T -= 0.015; // waltz lilt: beat two comes a touch early
    switch (e.type) {
      case 'cel':
        if (e.mel && round) hit('cel', e.m + 12, T, vel * 0.7, ch.cel);
        else hit('cel', e.m, T, vel, ch.cel);
        break;
      case 'spark': hit('cel', e.m, T, vel, ch.spark); break;
      case 'bass': hit('bass', e.m, T, vel, ch.bass); break;
      case 'pah': e.ms.forEach((m, i) => hit('pah', m, T + i * 0.012, vel, ch.pah)); break;
      case 'pad': pad(e.ms, T, e.len * BEAT, e.v); break;
      case 'theremin': theremin(T - e.t, e.notes, e.v); break;
      case 'bell': if (loop % 2 === 1) hit('bell', e.m, T, vel, ch.bell); break;
      case 'owl':
        if (Math.random() < 0.55) hit('owl', 0, T + Math.random() * 14, vel, panned(Math.random() * 1.4 - 0.7, ch.amb));
        break;
    }
  }
  /* schedule everything that starts before `until` (context time) */
  function tick(until) {
    const now = ctx.currentTime;
    if (until == null) until = now + 0.5;
    for (;;) {
      if (idx >= EV.length) { idx = 0; loop++; }
      const e = EV[idx], T = t0 + loop * LOOP + e.t;
      if (T > until) break;
      idx++;
      if (T >= now - 0.03) play(e, T); // skip anything already missed
    }
  }
  /* build the instrument samples in small slices, when the page is idle: on the start screen
     once the effects are built (js/audio.js), so the Play transition and the first scene have
     nothing to build. Called again by start(); it runs once. */
  /* Background music on or off. Off: the waltz is never played and its instruments are never
     built. Set to true to bring the music back. */
  const MUSIC_ON = false;
  let warmed = false;
  function prewarm() {
    if (!MUSIC_ON || warmed || !A.ready) return;
    warmed = true;
    const q = [];
    EV.forEach((e) => {
      if (e.type === 'cel') { q.push(['cel', e.m]); if (e.mel) q.push(['cel', e.m + 12]); }
      if (e.type === 'spark') q.push(['cel', e.m]);
      if (e.type === 'bass') q.push(['bass', e.m]);
      if (e.type === 'pah') e.ms.forEach((m) => q.push(['pah', m]));
      if (e.type === 'bell') q.push(['bell', e.m]);
    });
    q.push(['owl', 0]);
    const step = (dl) => {
      const s = performance.now();
      do { const [k, m] = q.shift(); sample(k, m); }
      while (q.length && (dl && dl.timeRemaining ? dl.timeRemaining() > 8 : performance.now() - s < 6));
      if (q.length) G.idle(step);
    };
    G.idle(step);
  }

  G.Music = {
    on: false,
    BEAT, LOOP,
    prewarm, // js/audio.js starts this once the effects are built
    start() {
      if (!MUSIC_ON || this.on || G.fast || !A.ready) return;
      this.on = true;
      ctx = A.ctx;
      setup();
      t0 = ctx.currentTime + 0.35; loop = 0; idx = 0;
      crickets(t0 + 1.5);
      A.musicFade(1, 4);
      tick();
      timer = setInterval(() => tick(), 60);
      prewarm();
    },
    stop(fade = 1.2) {
      if (!this.on) return;
      this.on = false;
      clearInterval(timer);
      A.musicFade(0, fade);
      const end = ctx.currentTime + fade + 0.05;
      live.forEach((n) => { try { n.stop(end); } catch (e) { /* already stopped */ } });
      live.clear();
    },
    _tick: (until) => tick(until), // tests: schedule ahead to a given time
    _strips: () => ch, // tests: solo one instrument
  };
})();
