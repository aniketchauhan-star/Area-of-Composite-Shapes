/* Confetti: the celebration when the whole lesson is done.
   Pieces are drawn on one canvas over the lesson; it never takes a click.
   They are cut in the lesson's own shapes and colours (squares, triangles,
   circles, semicircles, parallelograms and paper strips) and tumble in 3D,
   showing a darker back face as they flip.
   G.Confetti.celebrate()  two party poppers from the bottom corners, then a shower
   G.Confetti.cannon(x, y, angle, o) / .shower(dur, rate)  the parts
   G.Confetti.stop(fade)  clears it (the completion scene calls it on exit) */
(function () {
  'use strict';
  const TAU = Math.PI * 2, W = 1280, HT = 720;

  /* [front, back]: the game palette, back face a shade darker */
  const INKS = [
    ['#00E5FF', '#0A8FA8'], // cyan
    ['#46A8FF', '#1C5DA3'], // blue
    ['#9B7BFF', '#5636B8'], // purple
    ['#FFBE45', '#C27F18'], // gold
    ['#42DDA4', '#1C8F66'], // green
    ['#F2F8FF', '#98AFCF'], // white
  ];
  /* strips are the classic confetti, so they come up most often */
  const SHAPES = ['strip', 'strip', 'strip', 'sq', 'tri', 'circ', 'semi', 'para'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];

  let cv = null, ctx = null, k = 1, raf = 0, last = 0;
  const parts = [], emitters = [], timers = [];

  function canvas() {
    if (cv) return;
    cv = G.H('canvas', { id: 'confetti', 'aria-hidden': 'true' });
    G.stage.insertBefore(cv, G.$('#start'));
    ctx = cv.getContext('2d');
    addEventListener('resize', () => { if (raf) size(); });
  }
  /* the stage is CSS-scaled, so the canvas is sized in real pixels to stay sharp */
  function size() {
    k = Math.min(3, G.scale * (window.devicePixelRatio || 1));
    cv.width = Math.round(W * k);
    cv.height = Math.round(HT * k);
  }

  /* one piece. Motion is linear air drag: a launch push that dies away fast,
     then a steady fall at its own speed vt, swaying side to side. */
  function piece(x, y, vx, vy, o = {}) {
    const calm = o.calm ? 0.25 : 1;
    parts.push({
      x, y, vx, vy,
      k: rnd(3.6, 4.8),                 // air drag, per second
      vt: rnd(120, 220),                // falling speed once the push is spent
      sway: rnd(25, 70), sw: rnd(0, TAU), sws: rnd(2.2, 5),
      rot: rnd(0, TAU), vr: rnd(-7, 7) * calm,
      flip: rnd(0, TAU), vf: rnd(5, 12) * (Math.random() < 0.5 ? -1 : 1) * calm,
      s: rnd(10, 17), shape: pick(SHAPES), ink: pick(INKS),
      age: 0, life: rnd(5.5, 8), delay: o.delay || 0,
    });
  }

  /* a party popper at (x, y): n pieces fanned around `angle` degrees (0 = right, -90 = up) */
  function cannon(x, y, angle, o = {}) {
    const n = o.n || 110, spread = o.spread || 24;
    for (let i = 0; i < n; i++) {
      const a = (angle + rnd(-spread, spread)) * Math.PI / 180;
      const v = rnd(o.min || 1700, o.max || 3400);
      piece(x + rnd(-10, 10), y + rnd(-10, 10), Math.cos(a) * v, Math.sin(a) * v, { delay: rnd(0, 0.09) });
    }
    run();
  }

  /* pieces drifting down from above the top edge, `rate` a second for `dur` seconds */
  function shower(dur = 3, rate = 40, o = {}) {
    emitters.push({ t: 0, dur, rate, acc: 0, calm: !!o.calm });
    run();
  }

  function run() {
    canvas();
    gsap.killTweensOf(cv);
    cv.style.opacity = 1;
    if (!raf) { size(); last = performance.now(); raf = requestAnimationFrame(step); }
  }

  function step(now) {
    // clamp: a hidden tab or a slow frame must not make pieces jump
    const dt = Math.min(0.05, (now - last) / 1000) * G.timeScale;
    last = now;
    for (let i = emitters.length - 1; i >= 0; i--) {
      const e = emitters[i];
      e.t += dt;
      e.acc += e.rate * Math.min(1, (e.dur - e.t) / 0.8 + 0.15) * dt; // thins out at the end
      while (e.acc >= 1) {
        e.acc--;
        piece(rnd(-20, W + 20), rnd(-40, -12), rnd(-60, 60), rnd(40, 160), { calm: e.calm });
      }
      if (e.t >= e.dur) emitters.splice(i, 1);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      const e = Math.exp(-p.k * dt);
      p.vx *= e;
      p.vy = p.vt + (p.vy - p.vt) * e;
      p.sw += p.sws * dt;
      p.x += (p.vx + Math.sin(p.sw) * p.sway) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
      if (p.age > p.life || p.y > HT + 30 || p.x < -90 || p.x > W + 90) { parts.splice(i, 1); continue; }
      draw(p);
    }
    if (parts.length || emitters.length) raf = requestAnimationFrame(step);
    else clear();
  }

  function draw(p) {
    const c = Math.cos(p.flip), cr = Math.cos(p.rot), sr = Math.sin(p.rot), s = p.s;
    // stage scale · translate · rotate · squash on one axis (the 3D flip)
    ctx.setTransform(k * cr, k * sr, -k * sr * c, k * cr * c, k * p.x, k * p.y);
    ctx.globalAlpha = Math.min(1, (p.life - p.age) / 0.6);
    ctx.fillStyle = c >= 0 ? p.ink[0] : p.ink[1];
    ctx.beginPath();
    switch (p.shape) {
      case 'strip': ctx.rect(-s * 0.22, -s * 0.6, s * 0.44, s * 1.2); break;
      case 'sq': ctx.rect(-s * 0.38, -s * 0.38, s * 0.76, s * 0.76); break;
      case 'tri': ctx.moveTo(0, -s * 0.5); ctx.lineTo(s * 0.48, s * 0.34); ctx.lineTo(-s * 0.48, s * 0.34); ctx.closePath(); break;
      case 'circ': ctx.arc(0, 0, s * 0.38, 0, TAU); break;
      case 'semi': ctx.arc(0, s * 0.16, s * 0.46, Math.PI, TAU); ctx.closePath(); break;
      case 'para': ctx.moveTo(-s * 0.5, s * 0.24); ctx.lineTo(s * 0.2, s * 0.24); ctx.lineTo(s * 0.5, -s * 0.24); ctx.lineTo(-s * 0.2, -s * 0.24); ctx.closePath(); break;
    }
    ctx.fill();
  }

  function clear() {
    timers.splice(0).forEach(clearTimeout);
    parts.length = 0;
    emitters.length = 0;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (!cv) return;
    gsap.killTweensOf(cv);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    cv.width = cv.height = 0; // free the pixels while idle
    cv.style.opacity = 1;
  }

  const later = (ms, fn) => timers.push(setTimeout(fn, ms / G.timeScale));

  G.Confetti = {
    cannon, shower,
    /* the big moment: left popper, right popper, then a shower over the whole screen */
    celebrate() {
      if (G.reduced) { shower(2.6, 24, { calm: true }); return; }
      G.Audio.sfx('confetti', { pan: -0.6 });
      cannon(-10, HT + 12, -60);
      later(150, () => { G.Audio.sfx('confetti', { pan: 0.6 }); cannon(W + 10, HT + 12, -120); });
      later(500, () => shower(3.2, 38));
    },
    /* fade: let the pieces dissolve (leaving the scene) instead of vanishing */
    stop(fade) {
      timers.splice(0).forEach(clearTimeout);
      emitters.length = 0;
      if (!raf) return clear();
      if (fade) gsap.to(cv, { opacity: 0, duration: 0.35, onComplete: clear });
      else clear();
    },
  };
})();
