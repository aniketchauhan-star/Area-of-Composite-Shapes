/* Swifty: the mascot, played from the Swiftee sprite sheets. One Swifty for the whole lesson,
   in three spots:

   ground  At the start and between sections. The lesson panel moves away, Swifty jumps up onto
           the grass and says the lines from a speech bubble up and to the right, word by word
           with the voice. Then Swifty hops away and the panel comes back.
             await UI.interlude(['learnComposite'])        (js/ui.js calls Swifty.interlude)
   head    The rest of the lesson. Swifty drops in from above beside the heading, and the line
           Swifty says appears in the pill beside it. Swifty talks along with every voiced line,
           looks confused at a wrong answer and happy at a right one.   (js/ui.js does this)
   stage   A free spot on the lesson: on the completion screen Swifty celebrates there.

   Sheets: assets/swifty/<clip>.webp, the 2x Swiftee set (512 px cells, 20 frames a second).
   Every frame pivots on the cell centre with the feet at 87.7 % of the cell height, so one clip
   can cut to the next without Swifty shifting. Each expression is a start -> loop -> stop triad;
   between them Swifty blinks. */
(function () {
  'use strict';

  const SHEETS = {
    fps: 20,
    baseline: 0.877,
    idle: 'blinking',
    clips: {
      blinking:        { frames: 40, cols: 7, rows: 6 },
      celebrate_start: { frames: 8, cols: 3, rows: 3 },
      celebrate_stop:  { frames: 10, cols: 4, rows: 3 },
      celebrating:     { frames: 50, cols: 8, rows: 7 },
      confused:        { frames: 40, cols: 7, rows: 6 },
      confused_start:  { frames: 7, cols: 3, rows: 3 },
      confused_stop:   { frames: 7, cols: 3, rows: 3 },
      happy:           { frames: 40, cols: 7, rows: 6 },
      happy_start:     { frames: 7, cols: 3, rows: 3 },
      happy_stop:      { frames: 7, cols: 3, rows: 3 },
      proud:           { frames: 40, cols: 7, rows: 6 },
      proud_start:     { frames: 7, cols: 3, rows: 3 },
      proud_stop:      { frames: 7, cols: 3, rows: 3 },
      puzzle_start:    { frames: 7, cols: 3, rows: 3 },
      puzzle_stop:     { frames: 7, cols: 3, rows: 3 },
      puzzleing:       { frames: 37, cols: 7, rows: 6 },
      talk_start:      { frames: 3, cols: 2, rows: 2 },
      talk_stop:       { frames: 5, cols: 3, rows: 2 },
      talking:         { frames: 8, cols: 3, rows: 3 },
      wave_start:      { frames: 7, cols: 3, rows: 3 },
      wave_stop:       { frames: 8, cols: 3, rows: 3 },
      waving:          { frames: 30, cols: 6, rows: 5 },
    },
    states: {
      waving:      { start: 'wave_start', loop: 'waving', stop: 'wave_stop' },
      talking:     { start: 'talk_start', loop: 'talking', stop: 'talk_stop' },
      happy:       { start: 'happy_start', loop: 'happy', stop: 'happy_stop' },
      confused:    { start: 'confused_start', loop: 'confused', stop: 'confused_stop' },
      puzzleing:   { start: 'puzzle_start', loop: 'puzzleing', stop: 'puzzle_stop' },
      celebrating: { start: 'celebrate_start', loop: 'celebrating', stop: 'celebrate_stop' },
      proud:       { start: 'proud_start', loop: 'proud', stop: 'proud_stop' },
    },
  };
  const DIR = 'assets/swifty/';
  /* fetched while the start screen waits for Play; celebrating loads during the lesson */
  const FIRST = ['blinking', 'wave_start', 'waving', 'wave_stop', 'talk_start', 'talking', 'talk_stop',
    'happy_start', 'happy', 'happy_stop', 'confused_start', 'confused', 'confused_stop'];
  const LATER = ['celebrate_start', 'celebrating', 'celebrate_stop'];

  /* Pacing, in seconds. Raise these to make Swifty calmer still. */
  const PACE = {
    jumpUp: 0.62,       // rising from below the screen onto the grass
    land: 0.36,
    settle: 0.6,        // the squash on landing springs back
    drop: 0.5,          // falling into the heading from above the screen
    bubbleOpen: 0.55,
    swap: 0.5,          // the bubble changes size for the next line
    bubbleClose: 0.4,
    exit: 0.85,         // hopping away
    panelOut: 0.6,      // the lesson panel moving away, and coming back
    panelIn: 0.8,
    beforeLines: 0.45,  // after landing, before the first line
    betweenLines: 0.5,
    afterLines: 1.5,    // the last line stays up to be read
  };
  /* Free spots (stage px): the top-left corner and size of Swifty's 512 px cell */
  const SPOTS = { finish: { x: 296, y: 250, size: 260 } };   // on the platform, beside the house
  const SLOT_W = 94;    // Swifty's room in the heading row: 80 px of bird and a 14 px gap
  const STAGE_H = 720;

  const { H } = G;
  const hud = G.$('#hud'), handEl = G.$('#hand');
  const instr = G.$('#instr'), slot = G.$('#instr .sw-slot');
  const panel = G.$('#panel');
  const root = H('div', { id: 'swifty', 'aria-hidden': 'true' });
  const shadow = H('div', { class: 'sw-shadow' }, root);
  const body = H('div', { class: 'sw-body' }, root);
  const sprite = H('div', { class: 'sw-sprite' }, body);
  const bubble = H('div', { id: 'swBubble' });
  bubble.insertAdjacentHTML('beforeend', '<svg class="tail" viewBox="0 -3 40 39" aria-hidden="true">'
    + '<path class="f" d="M5 -3 H35 V0 C29 14 19 25 2 34 C8 24 9 12 5 0 Z"/><path class="s" d="M35 3 C29 14 19 25 2 34 C8 24 9 12 5 3"/></svg>');
  const txt = H('div', { class: 'txt' }, bubble);
  hud.insertBefore(root, handEl);
  hud.insertBefore(bubble, handEl);
  gsap.set(body, { transformOrigin: `50% ${SHEETS.baseline * 100}%` });
  gsap.set(bubble, { yPercent: -100, transformOrigin: '6% 100%' });
  gsap.set([root, bubble], { autoAlpha: 0 });

  /* a tween or timeline as a promise that settles whether it finishes or is killed */
  const done = (t) => new Promise((r) => { t.eventCallback('onComplete', r); t.eventCallback('onInterrupt', r); });

  /* ---------- sheets: fetched and decoded before they are painted ---------- */
  const sheets = {};
  function warm(clip) {
    if (sheets[clip]) return sheets[clip].p;
    const img = new Image();
    const s = (sheets[clip] = { img, ok: false, url: new URL(DIR + clip + '.webp', document.baseURI).href });
    const mark = () => { s.ok = img.naturalWidth > 0; };
    const loaded = () => new Promise((r) => { if (img.complete) r(); else img.onload = img.onerror = r; });
    img.src = s.url;
    s.p = img.decode ? img.decode().then(mark, () => loaded().then(mark)) : loaded().then(mark);
    return s.p;
  }

  /* ---------- the player ---------- */
  const FRAME_MS = 1000 / SHEETS.fps;
  let program = [], step = null, frame = 0, pass = 0, accum = 0, lastT = 0;
  let running = false, raf = 0, waiters = [];
  let spot = 'off';                 // off | ground | head | stage
  let voiceOn = false, voiceN = 0;  // a voiced line is playing (Swifty talks along with it)
  let moodUntil = 0, moodName = null;
  let headP = null;                 // Swifty on the way into the heading
  const shown = { url: null, size: null, pos: null };
  const talkSpot = () => spot === 'head' || spot === 'stage';

  function paint() {
    const d = SHEETS.clips[step.clip];
    const s = sheets[step.clip];
    if (!s || !s.ok) { warm(step.clip); return; }       // not decoded yet: hold the last frame
    const col = frame % d.cols, row = (frame / d.cols) | 0;
    const size = `${d.cols * 100}% ${d.rows * 100}%`;
    const pos = `${d.cols > 1 ? (col / (d.cols - 1)) * 100 : 0}% ${d.rows > 1 ? (row / (d.rows - 1)) * 100 : 0}%`;
    if (shown.url !== s.url) { shown.url = s.url; sprite.style.backgroundImage = `url("${s.url}")`; }
    if (shown.size !== size) { shown.size = size; sprite.style.backgroundSize = size; }
    if (shown.pos !== pos) { shown.pos = pos; sprite.style.backgroundPosition = pos; }
  }
  const atIdle = () => !step || step.clip === SHEETS.idle;
  function advance() {
    step = program.shift() || null;
    frame = 0; pass = 0;
    if (atIdle()) {
      waiters.splice(0).forEach((r) => r());
      // a mood ended while a line is still being said: back to talking
      if (step && voiceOn && talkSpot()) { run(build('talking', Infinity)); return; }
    }
    if (step) paint();
  }
  function tick(t) {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    if (!step) return;
    if (!lastT) lastT = t;
    let dt = t - lastT;
    lastT = t;
    if (dt > 250) dt = FRAME_MS;                        // back from a hidden tab: one frame, not a fast-forward
    accum += dt * G.timeScale;
    while (step && accum >= FRAME_MS) {
      accum -= FRAME_MS;
      if (++frame >= SHEETS.clips[step.clip].frames) {
        if (++pass >= step.repeat) advance();
        else frame = 0;
      }
    }
    if (step) paint();
  }
  /* start (once) -> loop (passes) -> stop (once) -> blink */
  function build(state, passes) {
    const st = SHEETS.states[state];
    const p = [];
    if (st) {
      p.push({ clip: st.start, repeat: 1 }, { clip: st.loop, repeat: passes }, { clip: st.stop, repeat: 1 });
      p.forEach((x) => warm(x.clip));
    }
    p.push({ clip: SHEETS.idle, repeat: Infinity });
    return p;
  }
  function run(p) { program = p; accum = 0; advance(); }
  function startLoop() {
    if (running) return;
    running = true; lastT = 0;
    raf = requestAnimationFrame(tick);
  }
  function stopLoop() { running = false; cancelAnimationFrame(raf); }
  /* the loop being held open (the clip name), or null */
  function heldLoop() {
    const all = step ? [step, ...program] : program;
    const h = all.find((x) => x.repeat === Infinity && x.clip !== SHEETS.idle);
    return h ? h.clip : null;
  }
  /* blink from a frame past the blink at the top of the clip, so Swifty arrives eyes open */
  function idleNow() { run(build(null)); frame = 8; paint(); startLoop(); }

  /* ---------- spots ---------- */
  function place(where, o) {
    root.classList.remove('at-ground', 'at-head', 'at-stage');
    root.style.left = root.style.top = root.style.width = root.style.height = '';
    if (where === 'head' && slot) slot.appendChild(root);
    else if (root.parentNode !== hud) hud.insertBefore(root, bubble);
    if (where !== 'off') root.classList.add('at-' + where);
    if (where === 'stage') Object.assign(root.style, { left: o.x + 'px', top: o.y + 'px', width: o.size + 'px', height: o.size + 'px' });
    spot = where;
    if (instr) instr.classList.toggle('has-swifty', where === 'head');
  }

  /* rise from below the screen onto the spot, with a squash on landing (ground, stage) */
  function riseIn() {
    idleNow();
    gsap.set(root, { autoAlpha: 1 });
    gsap.set(body, { y: 0, scaleX: 1, scaleY: 1 });
    if (G.reduced) return done(gsap.fromTo(root, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }));
    gsap.set(body, { y: STAGE_H - root.offsetTop + 20, scaleX: 0.92, scaleY: 1.1 });
    gsap.set(shadow, { opacity: 0, scale: 0.4 });
    G.Audio.sfx('fly');
    const t = gsap.timeline();
    t.to(body, { y: -70, scaleX: 1, scaleY: 1, duration: PACE.jumpUp, ease: 'power2.out' })
      .to(body, { y: 0, duration: PACE.land, ease: 'power2.in' })
      .to(shadow, { opacity: 1, scale: 1, duration: PACE.jumpUp + PACE.land, ease: 'power1.in' }, 0)
      .add(() => G.Audio.sfx('tap', { rate: 0.72, vol: 0.9 }))      // a soft landing
      .to(body, { scaleX: 1.12, scaleY: 0.86, duration: 0.12, ease: 'power2.out' })
      .to(body, { scaleX: 1, scaleY: 1, duration: PACE.settle, ease: 'elastic.out(1, 0.45)' });
    return done(t);
  }
  /* a little crouch, a hop, and down out of sight (ground, stage) */
  function hopOut() {
    if (G.reduced) return done(gsap.to(root, { autoAlpha: 0, duration: 0.4 })).then(off);
    G.Audio.sfx('whoosh');
    const t = gsap.timeline();
    t.to(body, { scaleX: 1.1, scaleY: 0.88, duration: 0.16, ease: 'power2.out' })
      .to(body, { y: -60, scaleX: 0.94, scaleY: 1.08, duration: PACE.exit * 0.35, ease: 'power2.out' })
      .to(body, { y: STAGE_H - root.offsetTop + 20, scaleX: 1, scaleY: 1, duration: PACE.exit * 0.65, ease: 'power2.in' })
      .to(shadow, { opacity: 0, scale: 0.4, duration: PACE.exit * 0.5 }, 0.16);
    return done(t).then(off);
  }
  /* fall into the heading from above the screen; the heading row opens to make room.
     Resolves on touching down: the line can start while the landing squash springs back. */
  function dropIn() {
    idleNow();
    place('head');
    gsap.killTweensOf(slot);
    gsap.to(slot, { width: SLOT_W, duration: 0.38, ease: 'power2.inOut' });
    gsap.set(root, { autoAlpha: 1 });
    if (G.reduced) {
      gsap.set(body, { y: 0, scaleX: 1, scaleY: 1 });
      return done(gsap.fromTo(root, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }));
    }
    gsap.set(body, { y: -(instr.offsetTop + root.offsetHeight + 30), scaleX: 0.94, scaleY: 1.08 });
    G.Audio.sfx('fly', { rate: 0.85 });
    return new Promise((landed) => {
      const t = gsap.timeline({ onInterrupt: landed });
      t.to(body, { y: 0, scaleX: 1, scaleY: 1, duration: PACE.drop, ease: 'power2.in' }, 0.1)
        .add(() => { G.Audio.sfx('tap', { rate: 0.8, vol: 0.7 }); landed(); })
        .to(body, { scaleX: 1.14, scaleY: 0.84, duration: 0.1, ease: 'power2.out' })
        .to(body, { scaleX: 1, scaleY: 1, duration: PACE.settle, ease: 'elastic.out(1, 0.45)' });
    });
  }
  /* crouch, spring up out of the heading, and the row closes behind */
  function springOut() {
    const close = () => { gsap.killTweensOf(slot); return done(gsap.to(slot, { width: 0, duration: 0.35, ease: 'power2.inOut' })); };
    if (G.reduced) return done(gsap.to(root, { autoAlpha: 0, duration: 0.3 })).then(off).then(close);
    G.Audio.sfx('whoosh', { vol: 0.7 });
    const t = gsap.timeline();
    t.to(body, { scaleX: 1.12, scaleY: 0.86, duration: 0.14, ease: 'power2.out' })
      .to(body, { y: -(instr.offsetTop + root.offsetHeight + 40), scaleX: 0.92, scaleY: 1.1, duration: 0.42, ease: 'power2.in' });
    return done(t).then(off).then(close);
  }
  /* out of sight: nothing plays until Swifty is needed again */
  function off() {
    gsap.set(root, { autoAlpha: 0 });
    gsap.set(body, { y: 0, scaleX: 1, scaleY: 1 });
    program = []; step = null;
    voiceOn = false; moodUntil = 0;
    waiters.splice(0).forEach((r) => r());
    stopLoop();
    place('off');
  }
  function leave() {
    if (spot === 'head') return springOut();
    if (spot === 'ground' || spot === 'stage') return hopOut();
    return Promise.resolve();
  }

  /* ---------- the bubble (ground) ---------- */
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const wordsHtml = (t) => esc(t).split(/(\s+)/).map((w) => (w.trim() ? `<span class="w">${w}</span>` : w)).join('');
  let open = false;

  /* put a line in the bubble, words hidden; opens the bubble or resizes it to the new line */
  async function setLine(text) {
    if (!open) {
      txt.innerHTML = wordsHtml(text);
      gsap.set(txt.querySelectorAll('.w'), G.UI.WAIT);
      gsap.set(bubble, { width: 'auto', height: 'auto' });
      open = true;
      G.Audio.sfx('pop');
      if (G.reduced) gsap.fromTo(bubble, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 });
      else gsap.fromTo(bubble, { autoAlpha: 0, scale: 0.25 }, { autoAlpha: 1, scale: 1, duration: PACE.bubbleOpen, ease: 'back.out(1.6)' });
      // the voice starts while the bubble settles, so it is never seen empty
      return G.wait(PACE.bubbleOpen * 600);
    }
    const old = txt.querySelectorAll('.w');
    if (old.length) await G.Flow.guard(done(gsap.to(old, { opacity: 0, y: -8, duration: 0.25, stagger: 0.02, ease: 'power1.in' })));
    const w0 = bubble.offsetWidth, h0 = bubble.offsetHeight;
    gsap.set(bubble, { width: 'auto', height: 'auto' });
    txt.innerHTML = wordsHtml(text);
    gsap.set(txt.querySelectorAll('.w'), G.UI.WAIT);
    const w1 = bubble.offsetWidth, h1 = bubble.offsetHeight;
    // height grows upwards: the bubble hangs from its bottom edge, where the tail is
    gsap.fromTo(bubble, { width: w0, height: h0 }, { width: w1, height: h1, duration: PACE.swap, ease: 'power2.inOut',
      onComplete: () => gsap.set(bubble, { width: 'auto', height: 'auto' }) });
    // the next line starts while the bubble is still growing, so it is never seen empty
    return G.wait(PACE.swap * 600);
  }
  /* say a voiced line from the bubble while Swifty plays `mood` */
  async function sayLine(key, mood) {
    await setLine(G.VO.text(key));
    Swifty.hold(mood);
    // each word comes into the bubble as it is said (js/vo_cues.js)
    await G.Flow.guard(rawPlay(key, { remember: true, cues: G.UI.wordCues(key, txt.querySelectorAll('.w')) }));
    Swifty.release();
    await G.Flow.guard(Swifty.settled());
  }
  function closeBubble() {
    if (!open) return Promise.resolve();
    open = false;
    G.Audio.sfx('pick');
    return done(gsap.to(bubble, G.reduced ? { autoAlpha: 0, duration: 0.3 }
      : { autoAlpha: 0, scale: 0.3, duration: PACE.bubbleClose, ease: 'back.in(1.4)' }));
  }

  /* ---------- the lesson panel ---------- */
  function panelHide(instant) {
    gsap.killTweensOf(panel);
    if (instant) { gsap.set(panel, { autoAlpha: 0 }); return Promise.resolve(); }
    return done(gsap.to(panel, { autoAlpha: 0, scale: 0.985, duration: PACE.panelOut, ease: 'power2.in' }));
  }
  function panelShow(instant) {
    gsap.killTweensOf(panel);
    if (instant || G.reduced) { gsap.set(panel, { autoAlpha: 1, scale: 1 }); return Promise.resolve(); }
    if (gsap.getProperty(panel, 'opacity') >= 1) return Promise.resolve();
    return done(gsap.to(panel, { autoAlpha: 1, scale: 1, duration: PACE.panelIn, ease: 'power2.out' }));
  }

  /* ---------- talking along with the voice (head, stage) ---------- */
  const rawPlay = G.VO.play.bind(G.VO);
  G.VO.play = function (key, o) {
    const p = rawPlay(key, o);
    if (talkSpot() && running) talkAlong(p);
    return p;
  };
  function talkAlong(p) {
    const id = ++voiceN;
    voiceOn = true;
    if (performance.now() >= moodUntil && heldLoop() !== 'talking') Swifty.hold('talking');
    p.then(() => setTimeout(() => {
      if (id !== voiceN) return;                     // the next line has started
      voiceOn = false;
      if (heldLoop() === 'talking') Swifty.release();
    }, 140));
  }

  const Swifty = (G.Swifty = {
    SHEETS, PACE, SPOTS,
    ready: false,
    get spot() { return spot; },
    /* fetch and decode the sheets; resolves true if Swifty can be shown */
    preload() {
      return Promise.all(FIRST.map(warm)).then(() => {
        LATER.forEach(warm);
        return (this.ready = FIRST.every((k) => sheets[k].ok));
      });
    },
    /* a one-shot expression that settles back to blinking on its own */
    play(state, passes = 1) { run(build(state, passes)); },
    /* an expression held until release() */
    hold(state) { run(build(state, Infinity)); },
    /* let the held loop finish its pass, then play its stop clip */
    release() {
      const all = step ? [step, ...program] : program;
      const held = all.find((x) => x.repeat === Infinity && x.clip !== SHEETS.idle);
      if (held) held.repeat = held === step ? pass + 1 : 1;
    },
    /* resolves when Swifty is back to blinking */
    settled() { return atIdle() || !running ? Promise.resolve() : new Promise((r) => waiters.push(r)); },
    /* how long an expression takes once through, in ms of lesson time */
    ms(state, passes = 1) {
      const st = SHEETS.states[state];
      if (!st) return 0;
      const C = SHEETS.clips;
      return (C[st.start].frames + C[st.loop].frames * passes + C[st.stop].frames) * FRAME_MS;
    },

    /* A moment between sections: the panel moves away, Swifty jumps up onto the grass and says
       the lines from the bubble, then hops away and the panel comes back.
       lines: keys, or [key, mood] pairs (mood: waving, talking, happy...).
       o.instant: the panel is hidden at once (the lesson's very first moment, under the flash). */
    async interlude(lines, o = {}) {
      const list = lines.map((l) => (Array.isArray(l) ? l : [l, 'talking']));
      const guard = (p) => G.Flow.guard(p);
      // left early (Back / Next, a skip): Swifty goes, the panel fades back in
      G.Flow.onEnd(() => { if (spot === 'ground') { Swifty.reset(); } panelShow(); });
      if (spot !== 'off' && spot !== 'ground') await guard(leave());
      G.UI.instr('');
      await guard(panelHide(o.instant));
      place('ground');
      await guard(riseIn());
      await G.wait(PACE.beforeLines * 1000);
      for (let i = 0; i < list.length; i++) {
        if (i) await G.wait(PACE.betweenLines * 1000);
        await sayLine(list[i][0], list[i][1]);
      }
      await G.wait(PACE.afterLines * 1000);
      await guard(closeBubble());
      await G.wait(300);
      await guard(hopOut());
      await guard(panelShow());
      await G.wait(350);
    },
    /* Swifty beside the heading: drops in if not there yet. Resolves when Swifty has landed. */
    toHead() {
      if (!Swifty.ready || !slot) return Promise.resolve();
      if (headP) return headP;
      if (spot === 'head') return Promise.resolve();
      headP = Promise.resolve(spot === 'off' ? null : leave()).then(dropIn).then(() => { headP = null; });
      return headP;
    },
    /* Swifty at a free spot on the lesson (see SPOTS) */
    async toStage(name) {
      if (!Swifty.ready) return;
      if (spot !== 'off') await leave();
      place('stage', SPOTS[name]);
      await riseIn();
    },
    leave,
    /* a short reaction where Swifty stands (head, stage): confused, happy, celebrating... */
    react(mood, passes = 1) {
      if (!talkSpot() || !running) return;
      const now = performance.now();
      if (moodName === mood && now < moodUntil) return;      // already showing it
      moodName = mood;
      moodUntil = now + Swifty.ms(mood, passes) / G.timeScale;
      Swifty.play(mood, passes);
    },
    /* off the screen at once, the bubble closed and the heading row shut */
    reset() {
      open = false;
      headP = null;
      gsap.killTweensOf([root, body, shadow, bubble, slot]);
      gsap.set(bubble, { autoAlpha: 0, width: 'auto', height: 'auto' });
      if (slot) gsap.set(slot, { width: 0 });
      txt.innerHTML = '';
      off();
    },
  });
})();
