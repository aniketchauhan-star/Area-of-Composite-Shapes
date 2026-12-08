/* Audio: the Web Audio engine, sound effects, the voice-over player and the
   sound buttons.
   Mix: effects -> sfx bus (+ small room reverb); music -> hall reverb -> duck ->
   music fader; both -> master -> limiter. The music is lowered (ducked) while
   a voice line plays. Effects are built by G.Synth the first time audio starts
   (no sound files); background music is in js/music.js.
   VO plays assets/vo/<key>.m4a; if a clip is missing it falls back to the
   browser's speech voice, and when muted it holds for reading time so the
   pacing of the lesson is unchanged. */
(function () {
  'use strict';

  /* Mix levels: one place to balance the game. */
  const LEVEL = { master: 0.9, sfx: 0.85, music: 0.46, duck: 0.34 };

  /* Effects: playback level, random pitch spread so no two plays sound
     exactly alike, how many variants to build, and optional pan (or a pan
     sweep [from, to]). Builders are in G.Synth().fx. */
  const FX = {
    tap: { vol: 0.65, vary: 0.06, variants: 3 },
    pick: { vol: 0.42, vary: 0.05 },
    open: { vol: 0.42, vary: 0.05 },
    snap: { vol: 1.15, vary: 0.02, variants: 3 },
    correct: { vol: 0.62 },
    wrong: { vol: 0.42 },
    drop: { vol: 0.45, vary: 0.05 },
    pop: { vol: 0.55, vary: 0.1, variants: 3 },
    draw: { vol: 0.17, vary: 0.04, variants: 2 },
    whoosh: { vol: 0.34, vary: 0.05, pan: [-0.55, 0.55] },
    fly: { vol: 0.22, vary: 0.06 },
    activate: { vol: 0.62 },
    fuse: { vol: 0.58 },
    lift: { vol: 0.42 },
    laser: { vol: 0.36 },
    split: { vol: 1.1, vary: 0.04 },
    success: { vol: 0.6 },
    equal: { vol: 0.52 },
    confetti: { vol: 0.5, vary: 0.04, variants: 2 },
  };

  const A = (G.Audio = {
    ctx: null, ready: false,
    muted: G.qs.has('mute'),
    LEVEL,
    /* Build the engine ahead of time (main.js calls this while the start screen is idle).
       Creating an AudioContext can block the page for hundreds of ms, so it must not happen on
       the Play tap. Before any tap the context starts suspended; init() on the tap resumes it. */
    prepare() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      // iOS: play through the silent switch, like the voice-over does
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* */ }
      let ctx;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
      this.attach(ctx);
      document.addEventListener('visibilitychange', () => this.wake());
    },
    init() {
      if (!this.ctx) this.prepare();
      this.wake();
    },
    /* run the context only while the page is visible and sound is on */
    wake() {
      const c = this.ctx;
      if (!c) return;
      const want = !this.muted && !document.hidden;
      if (want && c.state === 'suspended') c.resume();
      else if (!want && c.state === 'running') {
        clearTimeout(this.sleepT);
        this.sleepT = setTimeout(() => { if (this.muted || document.hidden) c.suspend(); }, 160);
      }
    },
    /* build the mix graph on a context (also used by offline tests) */
    attach(ctx) {
      this.ctx = ctx;
      const S = (this.synth = G.Synth(ctx.sampleRate));
      const gain = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 10; lim.attack.value = 0.003; lim.release.value = 0.2;
      lim.connect(ctx.destination);
      this.master = gain(this.muted ? 0 : LEVEL.master, lim);
      this.sfxBus = gain(LEVEL.sfx, this.master);
      const room = ctx.createConvolver();
      room.buffer = this.buffer(S.impulse(0.6, 5, 0.006, 2.4));
      room.connect(this.sfxBus);
      this.roomSend = gain(0.16, room);
      this.musicVol = gain(0, this.master);
      this.duckGain = gain(1, this.musicVol);
      this.musicIn = gain(1, this.duckGain);
      const hall = ctx.createConvolver();
      hall.buffer = this.buffer(S.impulse(2.8, 9, 0.022, 1));
      hall.connect(this.duckGain);
      this.hallSend = gain(1, hall);
      this.bufs = {};
      this.lastAt = {};
      this.ready = true;
      this.warm();
    },
    /* Float32Array or [L, R] -> AudioBuffer */
    buffer(data) {
      const chs = Array.isArray(data) ? data : [data];
      const b = this.ctx.createBuffer(chs.length, chs[0].length, this.ctx.sampleRate);
      chs.forEach((d, i) => b.getChannelData(i).set(d));
      return b;
    },
    fxBuf(name, v) {
      const k = name + v;
      return this.bufs[k] || (this.bufs[k] = this.buffer(this.synth.fx[name](v)));
    },
    /* build every effect in small slices, so the first tap is never delayed. Slices run when
       the page is idle (between frames), one sound per slice at most once a frame is due;
       then the music's instruments are built the same way (js/music.js). */
    warm() {
      const q = [];
      Object.keys(FX).forEach((n) => { for (let v = 0; v < (FX[n].variants || 1); v++) q.push([n, v]); });
      const step = (dl) => {
        const t0 = performance.now();
        do { const [n, v] = q.shift(); this.fxBuf(n, v); }
        while (q.length && (dl && dl.timeRemaining ? dl.timeRemaining() > 8 : performance.now() - t0 < 6));
        if (q.length) G.idle(step);
        else if (G.Music && G.Music.prewarm) G.Music.prewarm();
      };
      if (q.length) G.idle(step);
    },
    /* Play an effect. o: { at (s from now), vol, rate, pan, dur (lesson seconds:
       fades the sound out when a stroke ends early) } */
    sfx(name, o = {}) {
      if (this.muted || !this.ready || G.fast) return;
      const spec = FX[name];
      if (!spec) return;
      const ms = performance.now();
      if (ms - (this.lastAt[name] || 0) < 35) return; // the same sound twice at once is just louder
      this.lastAt[name] = ms;
      const ctx = this.ctx, t = ctx.currentTime + 0.005 + (o.at || 0);
      const src = ctx.createBufferSource();
      src.buffer = this.fxBuf(name, Math.floor(Math.random() * (spec.variants || 1)));
      const vary = spec.vary || 0;
      src.playbackRate.value = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * vary);
      const g = ctx.createGain();
      const vol = spec.vol * (o.vol == null ? 1 : o.vol) * (0.94 + Math.random() * 0.12);
      g.gain.setValueAtTime(vol, t);
      src.connect(g);
      let out = g;
      const pan = o.pan != null ? o.pan : spec.pan;
      if (pan != null && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        if (Array.isArray(pan)) {
          p.pan.setValueAtTime(pan[0], t);
          p.pan.linearRampToValueAtTime(pan[1], t + src.buffer.duration / src.playbackRate.value);
        } else p.pan.value = pan;
        g.connect(p); out = p;
      }
      out.connect(this.sfxBus);
      out.connect(this.roomSend);
      src.start(t);
      if (o.dur) {
        const end = t + Math.max(0.15, o.dur / G.timeScale);
        if (end < t + src.buffer.duration) {
          g.gain.setValueAtTime(vol, end - 0.14);
          g.gain.linearRampToValueAtTime(0.0001, end);
          src.stop(end + 0.02);
        }
      }
    },
    setMuted(m) {
      this.muted = m;
      if (m) G.VO.stop(true);
      if (this.ready) {
        const p = this.master.gain, t = this.ctx.currentTime;
        p.cancelScheduledValues(t);
        p.setTargetAtTime(m ? 0 : LEVEL.master, t, 0.03);
      }
      this.wake();
    },
    /* lower the music under the voice */
    duck(on) {
      if (!this.ready) return;
      const p = this.duckGain.gain, t = this.ctx.currentTime, v = p.value;
      p.cancelScheduledValues(t);
      p.setValueAtTime(v, t);
      p.setTargetAtTime(on ? LEVEL.duck : 1, t, on ? 0.1 : 0.6);
    },
    /* fade the music fader to v (0..1) over dur seconds */
    musicFade(v, dur) {
      if (!this.ready) return;
      const p = this.musicVol.gain, t = this.ctx.currentTime, cur = p.value;
      p.cancelScheduledValues(t);
      p.setValueAtTime(cur, t);
      p.linearRampToValueAtTime(v * LEVEL.music, t + dur);
    },
  });

  /* ---------------- a sound on every tap ----------------
     Any pressable control gives a soft tock on touch; the result (right,
     wrong, open, snap...) plays its own sound on top. Controls with their own
     press sound are skipped. */
  const PRESSABLE = 'button, [role="button"], [role="option"], .card, .tap-target';
  const pressable = (t) => {
    const el = t && t.closest ? t.closest(PRESSABLE) : null;
    if (!el || el.disabled || el.id === 'btnPlay' || el.getAttribute('aria-disabled') === 'true') return null;
    if (/\b(inactive|done|locked|struck|filled|cut-point)\b/.test(el.getAttribute('class') || '')) return null;
    return el;
  };
  document.addEventListener('pointerdown', (e) => {
    A.init();
    if (e.button > 0) return;
    if (pressable(e.target)) A.sfx('tap');
  }, true);
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && pressable(document.activeElement)) { A.init(); A.sfx('tap'); }
  }, true);
  // some browsers only unlock audio on the end of a touch
  ['pointerup', 'touchend', 'click'].forEach((ev) => document.addEventListener(ev, () => A.init(), true));

  /* ---------------- Voice-over ----------------
     Word timings (js/vo_cues.js, made by tools/make_cues.py) let a line carry cues: things to do
     as a given word is said. VO.play(key, { cues: [{ t, fn }] }) runs each fn when the clip
     reaches t (seconds in the timings' clock; a studio clip of another length is stretched to
     fit). Cues still due when a line ends or is cut off run then, in order, so whatever the
     line was to show is always shown. */
  const LINES = window.VO_LINES || {};
  const CUES = window.VO_CUES || {};
  const cache = {};
  const normW = (w) => String(w).toLowerCase().replace(/[’]/g, "'").replace(/^[^\wπ½']+|[^\wπ²']+$/g, '');
  let speechVoice = null;
  function pickSpeechVoice() {
    if (!window.speechSynthesis) return null;
    const vs = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
    const pref = [/natural/i, /Google UK English Female/i, /Google US English/i, /Samantha/i, /Ava/i, /Zira/i, /en-IN/i];
    for (const re of pref) { const v = vs.find((x) => re.test(x.name) || re.test(x.lang)); if (v) return v; }
    return vs[0] || null;
  }
  if (window.speechSynthesis) {
    speechSynthesis.onvoiceschanged = () => { speechVoice = pickSpeechVoice(); };
    speechVoice = pickSpeechVoice();
  }
  const estimate = (text) => Math.max(1100, text.split(/\s+/).length * 340 + 350);

  /* music ducks while a line plays; it rises again shortly after the last one */
  let duckT = 0;
  const duckOn = () => { clearTimeout(duckT); A.duck(true); };
  const duckOff = () => { clearTimeout(duckT); duckT = setTimeout(() => A.duck(false), 450); };

  const VO = (G.VO = {
    cur: null, curResolve: null, lastKey: null,
    text(key) { return (LINES[key] && LINES[key].text) || key; },
    /* the line's length in seconds (its timings, else a reading-time estimate) */
    dur(key) {
      const c = CUES[key];
      if (c && c.d) return c.d;
      const l = LINES[key];
      return l ? estimate(l.say || l.text) / 1000 : 1;
    },
    /* start times (s) of the words shown on screen, one per word, or null */
    shownTimes(key, n) {
      const c = CUES[key];
      return c && c.w && c.w.length === n ? c.w : null;
    },
    /* When is `phrase` said in the line? Phrases are matched word by word against the spoken
       text, from word `from` on. Returns { t, i } (time in s, index of the word after it), or
       null. Without timings the time is spread by position in the line. */
    find(key, phrase, from = 0) {
      const want = String(phrase).split(/\s+/).map(normW).filter(Boolean);
      const c = CUES[key];
      const l = LINES[key];
      const said = c ? c.s.map((x) => x[0]) : (l ? (l.say || l.text).split(/\s+/) : []);
      const ws = said.map(normW);
      for (let i = from; i + want.length <= ws.length; i++) {
        if (want.every((w, k) => ws[i + k] === w)) {
          const t = c ? c.s[i][1] : (this.dur(key) * 0.9 * i) / Math.max(1, ws.length);
          return { t, i: i + want.length };
        }
      }
      return null;
    },
    preload(keys) {
      (keys || Object.keys(LINES)).forEach((k) => {
        if (cache[k]) return;
        const a = new Audio(); a.preload = 'auto'; a.src = `assets/vo/${k}.m4a`; cache[k] = a;
      });
    },
    stop(resolveIt = true) {
      if (this.cur) { try { this.cur.pause(); } catch (e) { /* */ } this.cur.onended = this.cur.onerror = null; this.cur = null; }
      if (window.speechSynthesis) speechSynthesis.cancel();
      clearTimeout(this.holdT);
      duckOff();
      if (resolveIt && this.curResolve) { const r = this.curResolve; this.curResolve = null; r(); }
    },
    /* Plays a line; resolves when it has finished (or almost at once in fast mode).
       o.cues: [{ t, fn }], run as the line reaches each t (see above). */
    play(key, { remember = false, cues = null } = {}) {
      const line = LINES[key];
      if (!line) { (cues || []).forEach((c) => c.fn()); return Promise.resolve(); }
      if (remember) this.lastKey = key;
      this.stop(true);
      const spoken = line.say || line.text;
      const table = CUES[key];
      const list = (cues || []).slice().sort((a, b) => a.t - b.t);
      let next = 0, raf = 0, clock = null;
      const fire = (upTo) => {
        while (next < list.length && list[next].t <= upTo) {
          const c = list[next++];
          try { c.fn(); } catch (e) { console.error(e); G.errors && G.errors.push('cue ' + key + ': ' + e.message); }
        }
      };
      return new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          cancelAnimationFrame(raf);
          clearTimeout(this.safety);
          fire(Infinity);
          duckOff();
          if (this.curResolve === finish) this.curResolve = null;
          resolve();
        };
        const watch = () => { if (done) return; if (clock) fire(clock()); raf = requestAnimationFrame(watch); };
        this.curResolve = finish;
        if (G.fast) { setTimeout(finish, 60); return; }
        // no sound: hold for as long as the line lasts, so the lesson keeps its pace
        const hold = () => {
          const ms = (table ? table.d * 1000 + 250 : estimate(spoken)) / G.timeScale;
          const t0 = performance.now();
          clock = () => ((performance.now() - t0) * G.timeScale) / 1000;
          this.holdT = setTimeout(finish, ms);
          watch();
        };
        if (A.muted) { hold(); return; }
        duckOn();
        const speak = () => {
          if (done) return;
          if (!window.speechSynthesis) { hold(); return; }
          const u = new SpeechSynthesisUtterance(spoken);
          if (speechVoice) u.voice = speechVoice;
          u.rate = 0.98; u.pitch = 1.05;
          u.onend = finish; u.onerror = finish;
          // the speech voice runs at its own speed: cues follow the word it has reached
          let heard = 0;
          u.onboundary = (e) => { heard = spoken.slice(0, e.charIndex).split(/\s+/).filter(Boolean).length; };
          const t0 = performance.now();
          clock = () => {
            if (table && heard) return table.s[Math.min(heard, table.s.length - 1)][1] + 0.01;
            return ((performance.now() - t0) / 1000) * 0.85;
          };
          speechSynthesis.speak(u);
          watch();
          this.safety = setTimeout(finish, estimate(spoken) * 2 + 2500);
        };
        let a = cache[key];
        if (!a) { a = new Audio(`assets/vo/${key}.m4a`); cache[key] = a; }
        try { a.currentTime = 0; } catch (e) { /* not loaded yet */ }
        this.cur = a;
        a.onended = finish;
        a.onerror = () => { if (this.cur === a) { this.cur = null; speak(); } };
        // the clip's own clock, stretched onto the timings if it is a different recording
        clock = () => {
          if (this.cur !== a) return 0;
          const k = table && isFinite(a.duration) && a.duration > 0 ? table.d / a.duration : 1;
          return a.currentTime * k;
        };
        const p = a.play();
        if (p && p.catch) p.catch(() => { if (this.cur === a) { this.cur = null; clock = null; speak(); } });
        watch();
        this.safety = setTimeout(finish, estimate(spoken) * 2 + 4000);
      });
    },
  });

  /* ---------------- buttons ---------------- */
  const btnSound = G.$('#btnSound');
  const sync = () => {
    btnSound.classList.toggle('muted', A.muted);
    btnSound.setAttribute('aria-label', A.muted ? 'Sound off' : 'Sound on');
  };
  // the tap itself sounds on press; when turning sound back on, confirm with a tap
  btnSound.addEventListener('click', () => { A.init(); A.setMuted(!A.muted); sync(); if (!A.muted) A.sfx('tap'); });
  sync();
  G.$('#btnReplay').addEventListener('click', () => {
    A.init();
    if (A.muted) return;
    if (VO.cur && !VO.cur.paused) { try { VO.cur.currentTime = 0; } catch (e) { /* */ } return; }
    if (VO.lastKey) VO.play(VO.lastKey);
  });
})();
