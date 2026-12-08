/* Core: namespace, stage scaling, element helpers, the scene clock (Flow),
   camera, idle hints and the hand gesture. */
(function () {
  'use strict';
  const G = (window.G = {});
  G.W = 1280; G.H = 720;
  const qs = new URLSearchParams(location.search);
  G.qs = qs;
  G.fast = qs.has('fast');          // test: everything 12x
  G.auto = qs.has('auto');          // test: interactions answer themselves
  G.reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  G.timeScale = G.fast ? 12 : (parseFloat(qs.get('speed')) || (G.reduced ? 2 : 1));
  gsap.globalTimeline.timeScale(G.timeScale);
  gsap.defaults({ ease: 'power2.inOut', duration: 0.4 });
  /* Lesson tempo. Every tween and every wait in a scene runs PACE times slower than its written
     time, so the lesson moves calmly; 1 = as written. The voice is not affected, and beats tied
     to a spoken word still start on that word. The start screen and Swifty keep their own pace.
     ?pace=1 in the URL overrides it for testing. */
  G.PACE = parseFloat(qs.get('pace')) || 1.3;
  /* holds between beats (ms, before PACE): between marks of one drawing, between lines, and
     after a finished step, so it can be looked at */
  G.T = { SHORT: 280, BEAT: 560, LOOK: 1400 };

  /* run fn when the page is idle (between frames), or soon if there is no idle time; fn gets
     the idle deadline. For background work that must not hold up an animation. */
  G.idle = (fn, timeout = 1000) => {
    // G.holdIdle(ms) keeps this work back while something must run smoothly (the Play transition)
    const wait = G.idleHeld - performance.now();
    if (wait > 0) return setTimeout(() => G.idle(fn, timeout), wait);
    return window.requestIdleCallback ? requestIdleCallback(fn, { timeout }) : setTimeout(() => fn(null), 40);
  };
  G.idleHeld = 0;
  G.holdIdle = (ms) => { G.idleHeld = Math.max(G.idleHeld, performance.now() + ms); };

  G.$ = (s, r) => (r || document).querySelector(s);

  /* ---------- stage fit (16:9 logical 1280×720) ---------- */
  const stage = G.$('#stage');
  G.stage = stage;
  G.scale = 1;
  function fit() {
    const w = innerWidth, h = innerHeight;
    const s = Math.min(w / 1280, h / 720);
    G.scale = s;
    stage.style.transform = `translate(${(w - 1280 * s) / 2}px, ${(h - 720 * s) / 2}px) scale(${s})`;
  }
  addEventListener('resize', fit);
  fit();

  /* client point -> stage logical coords */
  G.toStage = (cx, cy) => {
    const r = stage.getBoundingClientRect();
    return { x: (cx - r.left) / G.scale, y: (cy - r.top) / G.scale };
  };
  /* client point -> world (board) coords, honours the camera */
  G.toWorld = (cx, cy) => {
    const r = G.$('#board').getBoundingClientRect();
    return { x: (cx - r.left) / r.width * 1280, y: (cy - r.top) / r.height * 720 };
  };
  /* world -> stage coords (for HUD things pointing at world things) */
  G.worldToStage = (x, y) => ({ x: x * G.Cam.s + G.Cam.x, y: y * G.Cam.s + G.Cam.y });
  /* logical rect of an element, in stage coords */
  G.rectOf = (el) => {
    const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
    return { x: (r.left - s.left) / G.scale, y: (r.top - s.top) / G.scale, w: r.width / G.scale, h: r.height / G.scale };
  };

  /* ---------- element helpers ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  G.S = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  G.H = (tag, attrs, parent, html) => {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (attrs[k] == null) continue;
      if (k === 'class') e.className = attrs[k];
      else if (k === 'style') e.style.cssText = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  G.fmt = (s) => String(s)
    .replace(/(\d)\s*\/\s*(\d)/g, '$1/$2');

  /* ---------- Flow: the scene clock ----------
     Every wait in a scene goes through Flow so leaving a scene cancels it.
     A stale await throws G.CANCEL, which the scene runner swallows. */
  const CANCEL = (G.CANCEL = { cancelled: true });
  const Flow = (G.Flow = {
    token: 0,
    live: new Set(),
    cleanups: [],
    begin() { this.token++; return this.token; },
    end() {
      this.token++;
      this.live.forEach((a) => a.kill());
      this.live.clear();
      this.cleanups.splice(0).forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    },
    guard(p) {
      const t = this.token;
      return Promise.resolve(p).then((v) => { if (t !== this.token) throw CANCEL; return v; });
    },
    wait(ms) { return this.guard(new Promise((r) => setTimeout(r, (ms * G.PACE) / G.timeScale))); },
    track(a) { this.live.add(a); return a; },
    play(a) {
      this.track(a);
      return this.guard(new Promise((r) => a.then(() => { this.live.delete(a); r(); })));
    },
    onEnd(fn) { this.cleanups.push(fn); },
    /* fn, made safe to call later: it does nothing once the scene it was made in has ended */
    bind(fn) { const t = this.token; return (...a) => { if (t === this.token) return fn(...a); }; },
  });
  /* tween helpers returning guarded promises; all run at the lesson tempo (G.PACE) */
  const paced = (t) => (G.PACE !== 1 ? t.timeScale(1 / G.PACE) : t);
  G.to = (t, v) => Flow.play(paced(gsap.to(t, v)));
  G.from = (t, v) => Flow.play(paced(gsap.from(t, v)));
  G.fromTo = (t, a, b) => Flow.play(paced(gsap.fromTo(t, a, b)));
  G.tl = (v) => Flow.track(paced(gsap.timeline(v)));
  G.wait = (ms) => Flow.wait(ms);
  /* fire-and-forget tween that is still killed with the scene */
  G.go = (t, v) => Flow.track(paced(gsap.to(t, v)));
  G.goFrom = (t, a, b) => Flow.track(paced(gsap.fromTo(t, a, b)));

  /* ---------- Camera (moves #world) ---------- */
  const world = G.$('#world');
  G.Cam = {
    x: 0, y: 0, s: 1,
    set(x, y, s) { this.x = x; this.y = y; this.s = s; gsap.set(world, { x, y, scale: s, transformOrigin: '0 0' }); },
    to(x, y, s, dur = 0.8, ease = 'power2.inOut') {
      this.x = x; this.y = y; this.s = s;
      if (G.reduced) { this.set(x, y, s); return Promise.resolve(); }
      return G.to(world, { x, y, scale: s, transformOrigin: '0 0', duration: dur, ease });
    },
    /* zoom gently around a world point */
    focus(px, py, s = 1.05, dur = 0.7) { return this.to(px * (1 - s), py * (1 - s), s, dur); },
    reset(dur = 0.7) { return this.to(0, 0, 1, dur); },
  };

  /* ---------- Hand gesture (idle hint) ---------- */
  const handEl = G.$('#hand');
  G.Hand = {
    tl: null,
    hide() {
      if (this.tl) { this.tl.kill(); this.tl = null; }
      gsap.to(handEl, { opacity: 0, duration: 0.15, overwrite: true });
    },
    /* point = fingertip in stage coords (tip sits at ~ (20, 2) of the 56×70 box) */
    _at(x, y) { return { x: x - 20, y: y - 2 }; },
    tap(x, y) {
      if (G.reduced) return;
      this.hide();
      const p = this._at(x, y);
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 });
      tl.set(handEl, { x: p.x + 34, y: p.y + 46, opacity: 0, scale: 1, rotation: -8 })
        .to(handEl, { opacity: 1, x: p.x, y: p.y, duration: 0.55, ease: 'power3.out' })
        .to(handEl, { scale: 0.88, duration: 0.14, ease: 'power2.in', transformOrigin: '20px 2px' })
        .to(handEl, { scale: 1, duration: 0.18, ease: 'power2.out' })
        .to(handEl, { scale: 0.88, duration: 0.14, ease: 'power2.in' }, '+=0.15')
        .to(handEl, { scale: 1, duration: 0.18, ease: 'power2.out' })
        .to(handEl, { opacity: 0, duration: 0.3 }, '+=0.35');
      this.tl = tl;
    },
    drag(x1, y1, x2, y2) {
      if (G.reduced) return;
      this.hide();
      const a = this._at(x1, y1), b = this._at(x2, y2);
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.9 });
      tl.set(handEl, { x: a.x + 24, y: a.y + 34, opacity: 0, scale: 1, rotation: -8 })
        .to(handEl, { opacity: 1, x: a.x, y: a.y, duration: 0.45, ease: 'power3.out' })
        .to(handEl, { scale: 0.88, duration: 0.15, transformOrigin: '20px 2px' })
        .to(handEl, { x: b.x, y: b.y, duration: 1.1, ease: 'power2.inOut' })
        .to(handEl, { scale: 1, duration: 0.15 })
        .to(handEl, { opacity: 0, duration: 0.3 }, '+=0.2');
      this.tl = tl;
    },
  };

  /* ---------- Idle: after ~5 s with nothing done, show the hint ---------- */
  G.Idle = {
    timer: null, fn: null, el: null,
    arm(fn, delay = 5000) {
      this.disarm();
      this.fn = fn;
      if (G.auto || G.fast) return;
      this.timer = setTimeout(() => { if (this.fn) this.fn(); }, delay);
    },
    poke() {
      G.Hand.hide();
      if (this.fn) { const f = this.fn; clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.fn === f) f(); }, 8000); }
    },
    disarm() { clearTimeout(this.timer); this.timer = null; this.fn = null; G.Hand.hide(); },
  };
  document.addEventListener('pointerdown', () => G.Idle.poke(), true);
  document.addEventListener('keydown', () => G.Idle.poke(), true);

  /* ---------- small helpers ---------- */
  G.shake = (el, amp = 9) => G.go(el, { keyframes: { x: [0, -amp, amp, -amp * 0.7, amp * 0.5, 0] }, duration: 0.42, ease: 'none' });
  G.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  G.seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
})();
