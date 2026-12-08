/* Main: start screen, Play transition, scene runner, debug hooks. */
(function () {
  'use strict';
  const { S, UI } = G;
  const SCENES = G.SCENES;
  const board = G.$('#board'), cam = G.$('#cam');
  G.errors = [];
  addEventListener('error', (e) => G.errors.push(String(e.message || e)));
  addEventListener('unhandledrejection', (e) => { if (e.reason !== G.CANCEL) G.errors.push('rejection: ' + (e.reason && e.reason.message || e.reason)); });

  G.initDefs(board);

  /* ---------- learning background ----------
     The artwork (assets/background.jpg) is drawn by CSS behind the overlay panel.
     On each new scene it drifts a few pixels, alternating sides, for a light
     sense of travel; the art is oversized by 2% so its edges never show. */
  let bgSide = 1;
  const bgDrift = () => {
    if (G.reduced) return;
    bgSide = -bgSide;
    gsap.to('#bg .art', { x: bgSide * 12, duration: 1.4, ease: 'power2.inOut' });
  };

  /* ---------- start screen ----------
     The approved artwork, rebuilt in layers by tools/make_start_assets.py; js/start_layout.js
     says where each piece sits, in artwork pixels. The plate is the artwork without the
     floating shapes and the Play button. Those are cut out with their own glow, so they can
     float while the screen at rest still matches the artwork. The light rays, glow ring and
     ground glow come from the UI elements sheet. */
  const LAY = window.START_LAYOUT;
  const ART = 'assets/start/';
  const start = G.$('#start'), scene = G.$('#startScene'), btnPlay = G.$('#btnPlay');
  const toStage = G.W / LAY.size[0];                      // artwork px -> stage px
  gsap.set(scene, { scale: toStage, transformOrigin: '0 0' });
  const box = (b) => `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;
  const layer = (el) => (scene.insertBefore(el, btnPlay), el);
  const pic = (file, cls, b, into) => {
    const im = G.H('img', { src: ART + file, alt: '', draggable: 'false', class: cls, style: box(b) });
    return into ? into.appendChild(im) : layer(im);
  };
  const glow = (cls, cx, cy, w, h) => layer(G.H('div', { class: 'st-glow ' + cls, style: box({ x: cx - w / 2, y: cy - h / 2, w, h }) }));

  // light from the moon, the two lanterns and the platform
  const moon = glow('st-moon', 1491.5, 119.5, 560, 560);
  const lamps = [glow('st-lamp', 149, 463, 210, 210), glow('st-lamp', 1528, 463, 210, 210)];
  // the title: lime underline glow + a shine across the lettering
  const tGlow = pic('title-glow.png', 'st-title-glow', LAY.title.glow);
  const shine = layer(G.H('div', { class: 'st-shine', style: box(LAY.title.shine) }));
  // the platform: rays (two copies, one mirrored, for a shimmer), ground glow, glow ring, ripple.
  // The sheet pieces are scaled onto the platform's top: centre (838, 722), ring 292 × 22.
  // They share one wrapper so the entrance can switch the platform on as a whole.
  const fx = LAY.fx;
  const fit = (f, ax, ay, sx, sy, px, py) => ({ x: px - ax * sx, y: py - ay * sy, w: f.w * sx, h: f.h * sy });
  const fxWrap = layer(G.H('div', { class: 'st-fxwrap' }));
  const raysBox = fit(fx['fx-rays'], 133, 110, 3.1, 3.1, 838, 712);
  const rays = [pic('fx-rays.png', 'st-fx', raysBox, fxWrap), pic('fx-rays.png', 'st-fx', raysBox, fxWrap)];
  gsap.set(rays, { transformOrigin: `${133 / fx['fx-rays'].w * 100}% ${110 / fx['fx-rays'].h * 100}%`, opacity: 0.5 });
  gsap.set(rays[1], { scaleX: -1 });
  const ground = pic('fx-ground.png', 'st-fx', fit(fx['fx-ground'], 132.5, 50.5, 2.37, 1.16, 838, 722), fxWrap);
  const ringBox = fit(fx['fx-ring'], 114.5, 28, 2.742, 0.957, 838, 722);
  const ring = pic('fx-ring.png', 'st-fx', ringBox, fxWrap);
  const ripple = pic('fx-ring.png', 'st-fx', ringBox, fxWrap);
  const podium = glow('st-podium', 838, 690, 760, 300);
  gsap.set([ground, ring, ripple], { transformOrigin: '50% 50%' });
  gsap.set(ripple, { opacity: 0 });
  // the floating shapes
  const SHAPES = ['tri', 'para', 'semi', 'square', 'comp'];
  const shapes = {};
  SHAPES.forEach((k) => {
    const L = LAY.shapes[k];
    const w = layer(G.H('div', { class: 'st-shape', 'data-k': k, style: box(L) }));
    const im = G.H('img', { src: ART + `shape-${k}.png`, alt: '', draggable: 'false' }, w);
    // the wrapper floats (idle bob, Play fusion); the image inside does the entrance
    gsap.set([w, im], { transformOrigin: `${L.cx - L.x}px ${L.cy - L.y}px` });
    shapes[k] = w;
  });
  const sides = SHAPES.filter((k) => k !== 'comp').map((k) => shapes[k]);
  // fireflies over the grass and bushes, clear of the title, platform and button; they fly
  // behind the shapes
  const rnd = G.seeded(7);
  const R = (a, b) => a + rnd() * (b - a);
  const flies = [];
  while (flies.length < 16) {
    const x = R(40, 1630), y = R(540, 915);
    if (x > 560 && x < 1120) continue;
    const f = scene.insertBefore(G.H('div', { class: 'st-fly', style: `transform:translate(${x}px,${y}px)` }), shapes[SHAPES[0]]);
    f._home = { x, y };
    flies.push(f);
  }
  // The Play button keeps the artwork's centre but is shown smaller than in the artwork.
  // The stone behind it is redrawn, so any size from 0.6 to 1 looks clean; 0.65 = 65 %.
  const PLAY_SCALE = 0.65;
  const pb = LAY.play, ps = PLAY_SCALE;
  const playBox = { x: pb.cx - (pb.cx - pb.x) * ps, y: pb.cy - (pb.cy - pb.y) * ps, w: pb.w * ps, h: pb.h * ps };
  // a soft shadow on the paving, under the button
  const btnShadow = layer(G.H('div', { class: 'st-btn-shadow', style: box({ x: pb.cx - pb.rx * ps * 0.95, y: pb.cy + pb.ry * ps - 2, w: pb.rx * ps * 1.9, h: 30 }) }));
  btnPlay.style.cssText = box(playBox);
  gsap.set(btnPlay, { transformOrigin: '50% 50%' });

  /* idle life: everything loops until Play; stop() kills it all so nothing runs during the lesson */
  const Ambient = {
    tw: [],
    // finished one-shot tweens (lamp flickers, firefly drifts) are dropped so the list stays small
    add(t) { this.tw = this.tw.filter((x) => x.totalProgress() < 1); this.tw.push(t); return t; },
    start() {
      this.stop();
      if (G.reduced) return;
      const A = this.add.bind(this);
      const BOB = { tri: [5, 2.6, 2.2], para: [4.5, 3.1, -1.8], semi: [5, 2.8, 1.8], square: [4.5, 2.4, -2.4], comp: [3.5, 3.4, 0] };
      SHAPES.forEach((k, i) => {
        const [amp, dur, rot] = BOB[k];
        A(gsap.fromTo(shapes[k], { y: amp, rotation: -rot / 2 }, { y: -amp, rotation: rot / 2, duration: dur, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: -i * 0.7 }));
      });
      A(gsap.fromTo(rays[0], { opacity: 0.3, scaleY: 0.94 }, { opacity: 0.78, scaleY: 1.07, duration: 2.3, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      A(gsap.fromTo(rays[1], { opacity: 0.7, scaleY: 1.05 }, { opacity: 0.22, scaleY: 0.95, duration: 3.1, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      A(gsap.fromTo(ground, { opacity: 0.45, scaleX: 0.95 }, { opacity: 0.9, scaleX: 1.05, duration: 1.9, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      A(gsap.fromTo(ring, { opacity: 0.5 }, { opacity: 1, duration: 1.3, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      A(gsap.fromTo(ripple, { opacity: 0.9, scale: 1 }, { opacity: 0, scale: 1.45, duration: 2.1, ease: 'power1.out', repeat: -1, repeatDelay: 0.7 }));
      A(gsap.fromTo(moon, { opacity: 0.55, scale: 0.98 }, { opacity: 1, scale: 1.04, duration: 4.2, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      A(gsap.fromTo(tGlow, { opacity: 0.25 }, { opacity: 0.75, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      // (the Play button's breathing starts in intro(), once the button has arrived)
      lamps.forEach((l, i) => {
        const flick = () => A(gsap.to(l, { opacity: R(0.62, 1), duration: R(0.06, 0.32), ease: 'none', delay: R(0, 0.25), onComplete: flick }));
        gsap.set(l, { opacity: 0.85 });
        A(gsap.delayedCall(i * 0.13, flick));
      });
      flies.forEach((f) => {
        const h = f._home;
        const drift = () => A(gsap.to(f, { x: h.x + R(-70, 70), y: h.y + R(-45, 45), duration: R(3, 6.5), ease: 'sine.inOut', onComplete: drift }));
        gsap.set(f, { x: h.x, y: h.y });
        drift();
        A(gsap.fromTo(f, { opacity: 0 }, { opacity: R(0.55, 1), duration: R(0.7, 1.6), ease: 'sine.inOut', yoyo: true, repeat: -1, delay: R(0, 2.5), repeatDelay: R(0, 1.2) }));
      });
      const sweep = () => { shine.classList.remove('run'); void shine.offsetWidth; shine.classList.add('run'); A(gsap.delayedCall(6.5, sweep)); };
      A(gsap.delayedCall(1.2, sweep));
    },
    stop() {
      this.tw.splice(0).forEach((t) => t.kill());
      shine.classList.remove('run');
    },
  };

  /* entrance, in order (about 2 s): the scene brightens in and the title's underline flickers
     on like a neon tube; the composite shape pops onto the platform and the platform lights
     switch on; the four part-shapes fly out of the composite to their places; last, the Play
     button pops in. The button cannot be pressed until it has arrived. */
  let introTl = null;
  function playReady() {
    btnPlay.disabled = false;
    btnPlay.classList.add('ready');
  }
  function intro() {
    Ambient.start();
    // #start stays opaque (its dark backdrop hides the lesson HUD); only the artwork fades in
    gsap.set(start, { opacity: 1 });
    const inner = SHAPES.map((k) => shapes[k].firstChild);
    btnPlay.disabled = true;
    btnPlay.classList.remove('ready');
    if (G.reduced) {
      gsap.set(inner, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
      gsap.set([fxWrap, btnShadow], { opacity: 1 });
      gsap.set(btnPlay, { scale: 1, opacity: 1 });
      gsap.fromTo(scene, { opacity: 0 }, { opacity: 1, duration: 0.5 });
      playReady();
      return;
    }
    gsap.set(inner, { opacity: 0 });
    gsap.set([fxWrap, btnShadow], { opacity: 0 });
    gsap.set(btnPlay, { scale: 0.3, opacity: 0 });
    const comp = LAY.shapes.comp;
    const t = introTl = gsap.timeline({ onComplete: () => { introTl = null; } });
    t.fromTo(scene, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power1.out' }, 0)
      .fromTo(start, { scale: 1.06 }, { scale: 1, duration: 1.8, ease: 'power3.out' }, 0)
      .fromTo(tGlow, { opacity: 0 }, { keyframes: { opacity: [0, 0.95, 0.1, 1, 0.3, 0.85, 0.25] }, duration: 0.9, ease: 'none', immediateRender: false }, 0.3)
      // the composite shape, then the platform lights
      .fromTo(shapes.comp.firstChild, { scale: 0.4 }, { scale: 1, duration: 0.55, ease: 'back.out(1.8)' }, 0.45)
      .fromTo(shapes.comp.firstChild, { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0.45)
      .fromTo(fxWrap, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power1.out' }, 0.5);
    // the part-shapes come out from behind the composite and spin into place
    sides.forEach((el, i) => {
      const L = LAY.shapes[el.dataset.k], at = 0.8 + i * 0.08;
      t.fromTo(el.firstChild, { x: comp.cx - L.cx, y: comp.cy - L.cy, scale: 0.3, rotation: i % 2 ? -120 : 120 },
        { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.65, ease: 'back.out(1.4)' }, at)
        .fromTo(el.firstChild, { opacity: 0 }, { opacity: 1, duration: 0.2 }, at);
    });
    // last, the Play button; it can be pressed as soon as it is mostly in
    t.to(btnShadow, { opacity: 1, duration: 0.3 }, 1.45)
      .to(btnPlay, { opacity: 1, duration: 0.2 }, 1.45)
      .to(btnPlay, { scale: 1, duration: 0.55, ease: 'back.out(2.2)' }, 1.45)
      .add(playReady, 1.6)
      .add(() => Ambient.add(gsap.fromTo(btnPlay, { scale: 1 }, { scale: 1.045, duration: 1.05, ease: 'sine.inOut', yoyo: true, repeat: -1 })), 2.0);
  }
  const ready = [...start.querySelectorAll('img')].map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()));
  Promise.race([Promise.all(ready), new Promise((r) => setTimeout(r, 2500))]).then(() => {
    intro();
    if (G.Swifty) G.Swifty.preload();   // Swifty's sheets come down while the start screen waits for Play
  });

  /* ---------- scene runner ---------- */
  let runId = 0;
  const hudFade = () => [G.$('#layer'), G.$('#anchors'), G.$('#eq'), G.$('#strip'), G.$('#tray')];
  function teardown() {
    G.Flow.end();
    G.VO.stop(true);
    G.Idle.disarm();
    UI.clear();
    cam.innerHTML = '';
    G.Cam.set(0, 0, 1);
    UI.instr('', '', { instant: true });
    UI.narr('');
    gsap.set(hudFade(), { opacity: (i) => (i === 2 || i === 3 ? 0 : 1) });
  }
  /* first: the run starts here (a continuous scene then fades in like any other);
     jumped: reached with Back / Next rather than by playing on (c.jumped) */
  async function runScene(sc, i, first, jumped) {
    G.current = sc.id;
    UI.progress(i / (SCENES.length - 1));
    navSync(i);
    G.$('#btnReplay').disabled = false;
    const g = S('g', { class: 'scene', 'data-scene': sc.id }, cam);
    const c = { board: g, wait: G.wait, scene: sc, jumped: !!jumped };
    if (!sc.continuous || first) {
      bgDrift();
      gsap.fromTo(g, { opacity: 0, scale: 0.94, svgOrigin: '640 380' }, { opacity: 1, scale: 1, duration: 0.95, ease: 'power3.out' });
      gsap.fromTo([G.$('#layer'), G.$('#anchors')], { opacity: 0 }, { opacity: 1, duration: 0.6, delay: 0.2 });
    }
    try {
      await sc.run(c);
    } catch (e) {
      if (e === G.CANCEL) return false;
      console.error(e);
      G.errors.push(sc.id + ': ' + (e && e.message));
    }
    const next = SCENES[i + 1];
    try {
      if (next && next.continuous) {
        await G.to(hudFade(), { opacity: 0, duration: 0.25 });
      } else {
        G.Audio.sfx('whoosh');
        await Promise.all([
          G.to(g, { opacity: 0, scale: 1.04, svgOrigin: '640 380', duration: 0.5, ease: 'power2.in' }),
          G.to([...hudFade(), G.$('#instr .col')], { opacity: 0, duration: 0.35 }),   // Swifty stays in the heading
        ]);
      }
    } catch (e) { if (e === G.CANCEL) return false; }
    teardown();
    gsap.set(G.$('#instr .col'), { opacity: 1 });
    return true;
  }
  async function runFrom(start, jumped) {
    const my = ++runId;
    for (let i = start; i < SCENES.length; i++) {
      const ok = await runScene(SCENES[i], i, i === start, jumped && i === start);
      if (!ok || my !== runId) return;
    }
    if (my === runId) backToStart();
  }
  G.jump = (idOrIndex) => {
    const i = typeof idOrIndex === 'number' ? idOrIndex : SCENES.findIndex((s) => s.id === idOrIndex);
    if (i < 0 || i >= SCENES.length) return;
    runId++;
    teardown();
    gsap.set(G.$('#instr .col'), { opacity: 1 });
    runFrom(i, true);
  };

  /* ---------- Back / Next (top bar) ----------
     One screen back or on, from anywhere in a screen (questions need not be answered).
     The screen stops at once (voice, waits, Swifty's moves), fades out quickly, and the
     other screen starts from its beginning. Back is off on the first screen, Next on the last. */
  const navBack = G.$('#navBack'), navNext = G.$('#navNext');
  let navBusy = false;
  function navSync(i) {
    navBack.disabled = navBusy || i <= 0;
    navNext.disabled = navBusy || i >= SCENES.length - 1;
  }
  async function navTo(step) {
    const i = SCENES.findIndex((s) => s.id === G.current) + step;
    if (navBusy || !G.current || start.style.display !== 'none' || i < 0 || i >= SCENES.length) return;
    navBusy = true;
    navSync(i);
    runId++;                          // the screen that is running stops here
    G.Flow.end();                     // (this also ends a Swifty break and brings the panel back)
    G.VO.stop(true);
    G.Idle.disarm();
    if (G.Swifty && G.Swifty.spot === 'stage') G.Swifty.reset();   // celebrating on the last screen
    G.Audio.sfx('whoosh');
    const out = [cam, ...hudFade(), G.$('#instr .col'), G.$('#narr'), G.$('#btnNext')];
    await new Promise((r) => gsap.to(out, { opacity: 0, duration: 0.25, ease: 'power1.in', overwrite: 'auto', onComplete: r, onInterrupt: r }));
    navBusy = false;
    G.jump(i);
    gsap.set(cam, { opacity: 1 });
  }
  navBack.addEventListener('click', () => navTo(-1));
  navNext.addEventListener('click', () => navTo(1));
  addEventListener('keydown', (e) => {
    if (e.shiftKey && e.key === 'N') navTo(1);
    if (e.shiftKey && e.key === 'B') navTo(-1);
  });

  /* ---------- start → learning transition ----------
     Play, kept quick (the lesson starts about 1 s after the tap): the button lights up
     (pressed state), the platform flares, the four shapes snap into the centre shape and
     fuse with it, and the camera dives into it. The lesson starts under the flash. */
  let starting = false;
  async function play() {
    if (starting) return;
    starting = true;
    if (introTl) { introTl.progress(1).kill(); introTl = null; }   // e.g. ?go before the entrance ends
    G.holdIdle(2600);   // no sound building in the background while the transition plays
    G.Audio.init();
    G.Audio.sfx('activate');
    G.Music.start();
    G.VO.preload();
    Ambient.stop();
    btnPlay.classList.add('pressed');
    const comp = LAY.shapes.comp;
    const t = gsap.timeline();
    let go;
    const cut = new Promise((r) => { go = r; });
    if (G.reduced) {
      t.to(start, { opacity: 0, duration: 0.3 }, 0.05).add(go);
    } else {
      t.to(podium, { opacity: 1, duration: 0.2 }, 0)
        .to(ring, { opacity: 1, scaleX: 1.08, scaleY: 1.25, duration: 0.25, ease: 'power2.out' }, 0)
        .to(ground, { opacity: 1, scaleX: 1.15, scaleY: 1.3, duration: 0.25, ease: 'power2.out' }, 0)
        .to(rays, { opacity: 1, scaleY: 1.3, duration: 0.3, ease: 'power2.out' }, 0)
        .fromTo(ripple, { opacity: 1, scale: 1 }, { opacity: 0, scale: 1.7, duration: 0.5, ease: 'power2.out' }, 0)
        .to(btnPlay, { scale: 1, duration: 0.1 }, 0);
      sides.forEach((el, i) => {
        const L = LAY.shapes[el.dataset.k];
        t.to(el, { x: comp.cx - L.cx, y: comp.cy - L.cy, scale: 0.2, rotation: '+=' + (i % 2 ? 140 : -140), opacity: 0, duration: 0.32, ease: 'power2.in' }, 0.04 + i * 0.035);
      });
      t.add(() => G.Audio.sfx('fuse'), 0.36)
        .fromTo(shapes.comp, { scale: 1 }, { keyframes: { scale: [1, 1.12, 1.04] }, duration: 0.3, ease: 'power2.out' }, 0.36)
        .to(shapes.comp.firstChild, { filter: 'brightness(1.6) saturate(1.15)', duration: 0.14, yoyo: true, repeat: 1 }, 0.36)
        .add(() => G.Audio.sfx('whoosh'), 0.42)
        .to(start, { scale: 2.4, duration: 0.55, ease: 'power3.in' }, 0.42)
        .to('#flash', { opacity: 1, duration: 0.2 }, 0.74)
        .to(start, { opacity: 0, duration: 0.12 }, 0.86)
        .add(go, 0.98)
        .to('#flash', { opacity: 0, duration: 0.45 }, 0.98);
    }
    await cut;
    start.style.display = 'none';
    const q = G.qs.get('scene');
    const i = q ? Math.max(0, SCENES.findIndex((s) => s.id === q)) : 0;
    runFrom(i);
  }
  function backToStart() {
    teardown();
    if (G.Swifty) G.Swifty.reset();
    UI.progress(0);
    starting = false;
    btnPlay.classList.remove('pressed');
    gsap.set([...sides, shapes.comp], { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
    gsap.set(shapes.comp.firstChild, { filter: 'none' });
    gsap.set([ring, ground, rays[0], podium], { scaleX: 1, scaleY: 1 });
    gsap.set(rays[1], { scaleX: -1, scaleY: 1 });
    gsap.set(podium, { opacity: 0 });
    gsap.set(btnPlay, { scale: 1 });
    start.style.display = '';
    gsap.set(start, { scale: 1, opacity: 0 });
    intro();
  }
  btnPlay.addEventListener('click', play);
  addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !starting && !btnPlay.disabled && start.style.display !== 'none' && document.activeElement === document.body) play(); });
  if (G.auto || G.qs.has('go')) setTimeout(play, 200);
  /* While the start screen waits for Play: build the sound engine, its effects and the music's
     instruments, and start fetching the voice clips, in idle time once the start screen's
     entrance has played, so the Play tap and the first scene have none of it to do. */
  const prepareAudio = () => setTimeout(() => G.idle(() => { G.Audio.prepare(); G.VO.preload(); }, 2000), 1500);
  if (document.readyState === 'complete') prepareAudio(); else addEventListener('load', prepareAudio);
})();
