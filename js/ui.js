/* UI kit: instruction + narration (each word shown as it is said), feedback, equation chip,
   definition strip, Continue, progress, dropdown answer boxes (the choices drop down under the
   box), big options, drag-and-drop matching. Every wait returns a Flow-guarded promise. */
(function () {
  'use strict';
  const { H, VO } = G;
  const A = G.Audio;
  const $ = G.$;
  const instr = $('#instr'), pill = $('#instr .say'), instrLine = $('#instr .line'), instrSub = $('#instr .sub'), narr = $('#narr');
  const eqEl = $('#eq'), strip = $('#strip'), btnNext = $('#btnNext'), tray = $('#tray');
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const words = (t) => esc(t).split(/(\s+)/).map((w) => (w.trim() ? `<span class="w">${w}</span>` : w)).join('');
  const TICK = '<svg class="tick" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#42DDA4" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const UI = (G.UI = {});
  UI.layer = $('#layer');
  UI.anchors = $('#anchors');

  /* ---------- text ----------
     The heading is a pill beside Swifty (js/swifty.js). Every line Swifty says shows in it, one at
     a time, each replacing the one before: 'top' lines, and 'none' lines too once Swifty is about.
     Words still to be said are hidden (they keep their space, so the box is already the right
     size) and appear one by one with the voice: each pops up into place, crisp, no blur. */
  const settle = (t) => new Promise((r) => { t.eventCallback('onComplete', r); t.eventCallback('onInterrupt', r); });
  const RISE = G.reduced ? 0 : 10;
  UI.WAIT = { opacity: 0, y: RISE, scale: G.reduced ? 1 : 0.9, filter: 'none' };
  const SHOW = { opacity: 1, y: 0, scale: 1, ease: 'back.out(2)' };
  /* bring in the words one by one across the voice line that is playing now */
  UI.revealAlong = (ws) => {
    const a = VO.cur, n = Math.max(1, ws.length);
    const dur = a && isFinite(a.duration) && a.duration > 0 ? a.duration : n * 0.34 + 0.35;
    // the voice runs in real time, the tweens on the lesson clock
    const each = Math.min(0.4, Math.max(0.12, (dur * 0.8) / n)) * G.timeScale;
    return G.go(ws, { ...SHOW, duration: 0.22, stagger: each });
  };
  const lightAll = () => G.go(instrLine.querySelectorAll('.w'), { ...SHOW, duration: 0.22, stagger: 0.06 });
  /* Cues for a line: each shown word comes in as it is said (times from js/vo_cues.js; without
     them, spread evenly across the line). Every cue runs a moment before its word, so the word
     is there as it is heard. */
  const LEAD = 0.06;
  const showWord = (w) => gsap.to(w, { ...SHOW, duration: 0.22, overwrite: true });
  UI.wordCues = (key, ws) => {
    const n = ws.length;
    let ts = VO.shownTimes(key, n);
    if (!ts) { const d = VO.dur(key); ts = Array.from(ws, (_, i) => (d * 0.85 * i) / Math.max(1, n)); }
    return Array.from(ws, (w, i) => ({ t: Math.max(0, ts[i] - LEAD), fn: () => showWord(w) }));
  };
  /* Scene cues: at = [[phrase, fn], ...] in the order they are said. Each fn runs as its phrase
     is said (a repeated word is looked for after the one before it), and never once its scene
     has ended. */
  UI.cues = (key, at) => {
    let from = 0;
    return (at || []).map(([phrase, fn]) => {
      const hit = VO.find(key, phrase, from);
      if (!hit) { if (G.errors) G.errors.push(`cue "${phrase}" is not said in ${key}`); return { t: 1e6, fn: G.Flow.bind(fn) }; }
      from = hit.i;
      return { t: Math.max(0, hit.t - LEAD), fn: G.Flow.bind(fn) };
    });
  };

  let lineTok = 0;
  /* put the words in the pill, waiting, at the width the line needs */
  function fill(text) {
    gsap.set(pill, { width: 'auto' });
    instrLine.innerHTML = words(text);
    instrLine.classList.toggle('long', text.length > 50);
    gsap.set(instrLine.querySelectorAll('.w'), UI.WAIT);
  }
  /* The pill changes to `text`: the old words go, the pill grows or shrinks to the new line and
     the new words wait. Resolves true when they can be lit, false if a newer line came first.
     Empty text: the pill fades away but keeps its width, so Swifty stays where it is.
     quick: the old words go faster and it resolves as soon as the new words are in (the pill
     still eases to its new width), so a reply to the child starts at once. */
  async function swapLine(text, mine, instant, quick) {
    const shown = !instr.classList.contains('empty');
    const old = instrLine.querySelectorAll('.w');
    gsap.killTweensOf(old);
    if (!text) {
      instr.classList.add('empty');
      gsap.killTweensOf(pill);
      if (shown) gsap.set(pill, { width: pill.offsetWidth });
      if (instant || !shown) { gsap.set(pill, { autoAlpha: 0 }); instrLine.innerHTML = ''; return true; }
      await settle(gsap.to(pill, { autoAlpha: 0, duration: 0.3, ease: 'power1.in' }));
      if (mine === lineTok) instrLine.innerHTML = '';
      return mine === lineTok;
    }
    if (shown && old.length && !instant && !G.reduced) {
      await settle(gsap.to(old, { opacity: 0, y: -6, duration: quick ? 0.14 : 0.2, stagger: quick ? 0.006 : 0.012, ease: 'power1.in' }));
      if (mine !== lineTok) return false;
    }
    gsap.killTweensOf(pill);
    const w0 = pill.offsetWidth;
    fill(text);
    const w1 = pill.offsetWidth;
    instr.classList.remove('empty');
    if (instant) { gsap.set(pill, { autoAlpha: 1 }); return true; }
    const t = gsap.timeline();
    if (Math.abs(w1 - w0) > 2 && !G.reduced) {
      t.fromTo(pill, { width: w0 }, { width: w1, duration: 0.4, ease: 'power2.inOut', onComplete: () => gsap.set(pill, { width: 'auto' }) }, 0);
    }
    if (!shown) t.fromTo(pill, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power1.out' }, 0);
    if (t.duration() && !quick) await settle(t);
    return mine === lineTok;
  }
  /* Swifty says a line from the heading: Swifty drops in first if not there yet (the pill takes
     the line's width before, so Swifty lands in place), then the voice and the words go together. */
  async function sayInPill(key, text, o, cues) {
    fbEnd();
    const mine = ++lineTok;
    UI._instr = text;
    const sw = G.Swifty;
    const flush = () => cues.forEach((c) => c.fn());   // a newer line came first: show what this one would have
    if (sw && sw.ready && sw.spot !== 'head') {
      if (instr.classList.contains('empty')) fill(text);
      await G.Flow.guard(sw.toHead());
      if (mine !== lineTok) return flush();
    }
    if (!(await G.Flow.guard(swapLine(text, mine)))) return flush();
    const ws = instrLine.querySelectorAll('.w');
    await G.Flow.guard(VO.play(key, { remember: true, cues: UI.wordCues(key, ws).concat(cues) }));
    return mine === lineTok;                               // still this line's pill
  }
  /* 'none' lines show in the pill as well, unless Swifty is on the grass or at a stage spot */
  const pillSays = () => { const sw = G.Swifty; return !!(sw && sw.ready && (sw.spot === 'head' || sw.spot === 'off')); };

  /* an unvoiced heading (o.instant: no animation) */
  UI.instr = (text, sub, o = {}) => {
    text = text || '';
    fbEnd();
    if (text !== UI._instr || o.instant) {
      UI._instr = text;
      const mine = ++lineTok;
      swapLine(text, mine, o.instant).then((ok) => { if (ok && text) lightAll(); });
    }
    if (sub) UI.sub(sub);
  };
  /* There is no second line under the pill: everything is in Swifty's dialog, one line at a
     time, said aloud (UI.say). Kept only so an old call still works: empty does nothing, and
     text becomes the pill's line (unvoiced; give it a voice line and use UI.say instead). */
  UI.sub = (html) => {
    instrSub.innerHTML = '';
    const t = String(html || '').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&amp;/g, '&').trim();
    if (t) UI.instr(t);
  };
  UI.narr = (text) => {
    gsap.killTweensOf(narr);
    if (!text) { gsap.to(narr, { opacity: 0, duration: 0.3, onComplete: () => { narr.innerHTML = ''; narr.classList.remove('on'); } }); return; }
    narr.innerHTML = words(text);
    gsap.set(narr, { opacity: 1 });
    narr.classList.add('on');
    gsap.fromTo(narr.querySelectorAll('.w'), UI.WAIT, { ...SHOW, duration: 0.3, stagger: 0.08 });
  };
  /* Say a voiced line and show it. where: top (Swifty's pill; 'sub' means the same now) | center
     | eq | strip | none (in the pill when Swifty is about, else not shown) | voice (never shown).
     o.at: [[phrase, fn], ...] beats to start as each phrase is said (see UI.cues). Resolves when
     the line has been said and every beat in it has started.
     o.then: a line Swifty says next in the pill (a how-to after a task, say), once this one has
     been said, unless the pill has moved on by then (a reply to the child, the lesson's next
     line, the scene ending) or o.thenIf() returns false. UI.say does not wait for it. */
  UI.say = (key, where = 'top', o = {}) => {
    const t = VO.text(key);
    const cues = UI.cues(key, o.at);
    if (where === 'top' || where === 'sub' || (where === 'none' && pillSays())) {
      const p = G.Flow.guard(sayInPill(key, t, o, cues));
      if (o.then) {
        p.then((still) => { if (still && (!o.thenIf || o.thenIf())) return UI.say(o.then, 'top'); }).catch(() => {});
      }
      return p;
    }
    if (where === 'center') UI.narr(t);
    else if (where === 'eq') UI.eq(o.html || esc(t));
    else if (where === 'strip') UI.strip(o.html || esc(t));
    return G.Flow.guard(VO.play(key, { remember: where === 'center' || where === 'strip', cues }));
  };
  /* A moment between sections: the panel moves away and Swifty says the lines on the grass
     (js/swifty.js). lines: keys, or [key, mood] pairs. If Swifty's sheets did not load, the
     lines show in the centre instead. */
  UI.interlude = async (lines, o = {}) => {
    const sw = G.Swifty;
    if (sw && !sw.ready) await Promise.race([sw.preload(), G.wait(1500)]);
    if (sw && sw.ready) return sw.interlude(lines, o);
    UI.instr('');
    for (let i = 0; i < lines.length; i++) {
      if (i) await G.wait(600);
      await UI.say(Array.isArray(lines[i]) ? lines[i][0] : lines[i], 'center');
    }
    await G.wait(1000);
    UI.narr('');
    await G.wait(400);
  };

  UI.eq = (html) => {
    gsap.killTweensOf(eqEl);
    eqEl.innerHTML = html;
    return G.fromTo(eqEl, { opacity: 0, y: 14, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: 'back.out(1.5)' });
  };
  UI.eqHide = () => { gsap.killTweensOf(eqEl); gsap.to(eqEl, { opacity: 0, duration: 0.25 }); };
  UI.strip = (html) => {
    strip.innerHTML = html;
    return G.fromTo(strip, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
  };
  UI.stripHide = () => gsap.to(strip, { opacity: 0, duration: 0.25 });

  /* ---------- progress ---------- */
  UI.progress = (f) => {
    const p = Math.round(Math.max(0, Math.min(1, f)) * 100);
    $('.progress i').style.width = p + '%';
    $('.progress').setAttribute('aria-valuenow', p);
  };

  /* ---------- Continue ---------- */
  UI.next = (label = 'Continue') => {
    btnNext.firstChild.nodeValue = label + ' ';
    gsap.killTweensOf(btnNext);
    gsap.set(btnNext, { visibility: 'visible' });
    gsap.fromTo(btnNext, { opacity: 0, x: 20 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' });
    btnNext.classList.add('show');
    G.Idle.arm(() => { const r = G.rectOf(btnNext); G.Hand.tap(r.x + r.w / 2, r.y + r.h / 2); }, 7000);
    const p = new Promise((res) => {
      const go = () => {
        btnNext.removeEventListener('click', go);
        A.init();
        G.Idle.disarm();
        UI.hideNext();
        res();
      };
      btnNext.addEventListener('click', go);
      G.Flow.onEnd(() => btnNext.removeEventListener('click', go));
      if (G.auto) setTimeout(go, 250);
    });
    return G.Flow.guard(p);
  };
  UI.hideNext = () => {
    btnNext.classList.remove('show');
    gsap.to(btnNext, { opacity: 0, duration: 0.2, onComplete: () => gsap.set(btnNext, { visibility: 'hidden' }) });
  };

  /* ---------- feedback ----------
     A wrong answer is said by Swifty from the heading pill, like every other line Swifty says:
     the pill's rim turns coral, "Not quite." comes in coral and the rest in white, each word as
     it is said. Once it has been said and has stood a moment, the pill goes back to the line it
     showed before; a right answer sends it back at once. The same message again while it still
     shows only nudges the pill (no nagging voice). */
  const FB_HOLD = 1800;                    // ms the message stays once it has been said
  const fb = { on: false, id: 0, tok: 0, text: '', back: '', said: false, voice: false, t: 0 };
  const NOT_QUITE = /^Not quite\.\s*/;
  const nWords = (t) => String(t).split(/\s+/).filter(Boolean).length;
  const react = (mood) => { if (G.Swifty) G.Swifty.react(mood); };
  /* another line takes the pill (or the scene ends): the message is over */
  function fbEnd() {
    clearTimeout(fb.t);
    if (!fb.on) return;
    fb.on = false; fb.id++; fb.voice = false;
    instr.classList.remove('fb');
  }
  /* the pill goes back to the line it showed before (after ms), unless another line took it */
  function fbBack(ms) {
    clearTimeout(fb.t);
    const go = () => {
      if (!fb.on) return;
      const mine = fb.tok;
      fbEnd();
      if (mine !== lineTok) return;
      const text = fb.back, tok = ++lineTok;
      UI._instr = text;
      swapLine(text, tok).then((ok) => { if (ok && text) lightAll(); });
    };
    if (ms) fb.t = setTimeout(go, ms); else go();
  }
  async function fbSay(keys, text) {
    VO.stop(true);                         // the line being said stops: Swifty answers the child
    clearTimeout(fb.t);
    if (!fb.on) fb.back = UI._instr;       // a message after a message still goes back to the line
    const id = ++fb.id, mine = ++lineTok;
    Object.assign(fb, { on: true, tok: mine, text, said: false, voice: false });
    UI._instr = text;
    instr.classList.add('fb');
    G.Flow.onEnd(() => { if (fb.id === id) fbEnd(); });
    if (!(await swapLine(text, mine, false, true)) || id !== fb.id) return;
    const ws = Array.from(instrLine.querySelectorAll('.w'));
    const nq = text.match(NOT_QUITE);
    if (nq) ws.slice(0, nWords(nq[0])).forEach((w) => w.classList.add('bad'));
    let at = 0;
    for (const k of keys) {
      const part = ws.slice(at, (at += nWords(VO.text(k))));
      fb.voice = true;
      await VO.play(k, { cues: UI.wordCues(k, part) });
      if (id !== fb.id) return;            // a newer message, a right answer or a new line came
      fb.voice = false;
    }
    fb.said = true;
    fbBack(FB_HOLD);
  }
  /* Swifty says keys (one or more voice lines, in order) as the reply to a wrong answer */
  UI.feedback = (keys) => {
    keys = [].concat(keys);
    const text = keys.map((k) => VO.text(k)).join(' ');
    if (fb.on && fb.text === text) {
      if (!G.reduced) gsap.fromTo(pill, { x: 0 }, { keyframes: { x: [0, -6, 6, -4, 2, 0] }, duration: 0.42, ease: 'none', overwrite: 'auto' });
      if (fb.said) fbBack(FB_HOLD);
      return;
    }
    fbSay(keys, text);
  };
  /* a right answer: the message (if any) leaves now, and the line comes back unless the
     lesson says something new first */
  function fbDone() {
    if (!fb.on) return;
    if (fb.voice) VO.stop(true);
    fb.id++; fb.voice = false;
    instr.classList.remove('fb');
    const old = instrLine.querySelectorAll('.w');
    gsap.killTweensOf(old);
    gsap.to(old, { opacity: 0, y: -6, duration: 0.2, stagger: 0.01, ease: 'power1.in' });
    fbBack(650);
  }
  /* Replay while a message shows: the line comes back and that is what is said again */
  document.addEventListener('click', (e) => {
    if (!fb.on || !e.target.closest || !e.target.closest('#btnReplay')) return;
    if (fb.voice) VO.stop(true);
    fbBack(0);
  }, true);

  UI.wrong = (hintKey) => {
    A.sfx('wrong');
    react('confused');
    UI.feedback(hintKey ? ['notQuite', hintKey] : 'tryAgain');
  };
  UI.right = () => { A.sfx('correct'); fbDone(); react('happy'); };
  UI.praise = () => UI.say(G.pick(['wellDone', 'great', 'excellent']), 'none');

  /* ---------- shared choice logic ---------- */
  function choiceLogic(o, onDone) {
    let attempts = 0, done = false;
    return {
      choose(btn, value) {
        if (done) return;
        if (value === o.answer) {
          done = true;
          btn.classList.add('right');
          UI.right();
          G.Idle.disarm();
          onDone(value, btn);
        } else {
          attempts++;
          btn.classList.add('wrong');
          G.shake(btn, 7);
          setTimeout(() => { btn.classList.remove('wrong'); btn.classList.add('struck'); btn.disabled = true; }, 520);
          const hints = o.hints || [];
          UI.wrong(hints.length ? hints[Math.min(attempts - 1, hints.length - 1)] : null);
          if (o.onWrong) o.onWrong(attempts);
        }
      },
      get done() { return done; },
    };
  }

  /* ---------- Dropdown: tap the box, the choices drop down under it, tap one ----------
     o: { parent, x, y, w, h, center (x, y is the box's centre), options, answer, hints, onWrong,
          aria, hidden (stays invisible until show()) }
     The menu unfolds downward from under the box, as wide as the box or its widest choice.
     Only if the stage has no room below does it open upward. A wrong choice shakes, goes red
     and is struck out, and the menu stays open for another try; the right one turns green,
     the menu folds away and the value drops into the box. Tapping elsewhere closes it. */
  UI.dropdown = (o) => {
    const w = o.w || 190, h = o.h || 50;
    const x = o.center ? o.x - w / 2 : o.x, y = o.center ? o.y - h / 2 : o.y;
    const parent = o.parent || UI.layer;
    const box = H('button', { class: 'ans inactive', 'aria-label': o.aria || 'Choose an answer', 'aria-haspopup': 'listbox', 'aria-expanded': 'false',
      style: `left:${x}px;top:${y}px;width:${w}px;height:${h}px` }, parent, `<span class="v q">?</span><span class="caret"></span>${TICK}`);
    const val = box.querySelector('.v');
    const menu = H('div', { class: 'menu dd hidden', role: 'listbox', style: `left:${x}px;top:${y + h + 8}px;min-width:${w}px` }, parent);
    let resolve, isOpen = false;
    const result = new Promise((r) => (resolve = r));
    const api = { el: box, menu, result: G.Flow.guard(result) };
    if (o.hidden) gsap.set(box, { opacity: 0 });
    const opts = o.options.map((v) => {
      const b = H('button', { class: 'opt', role: 'option', 'aria-label': v }, menu, `<span>${esc(v)}</span>${TICK}`);
      b.addEventListener('click', () => logic.choose(b, v));
      return b;
    });
    const logic = choiceLogic(o, (value) => {
      // the green tick shows on the choice, then the menu folds away and the value drops in
      setTimeout(() => {
        close();
        val.textContent = value;
        val.classList.remove('q');
        box.classList.remove('active');
        box.classList.add('done');
        gsap.fromTo(val, { y: -12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
        gsap.fromTo(box, { scale: 1.08 }, { scale: 1, duration: 0.45, ease: 'back.out(2)' });
        resolve(value);
      }, 450);
    });
    const live = () => opts.filter((b) => !b.disabled && !b.classList.contains('struck'));
    const pointAtBox = () => { const r = G.rectOf(box); G.Hand.tap(r.x + r.w / 2, r.y + r.h / 2); };
    const outside = (e) => { if (!menu.contains(e.target) && !box.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape') { close(); box.focus(); } };
    function open(byKey) {
      if (logic.done || isOpen) return;
      isOpen = true;
      A.init(); A.sfx('open');
      menu.classList.remove('hidden');
      // under the box; above it only if the stage has no room below
      const r = G.rectOf(box), mh = menu.offsetHeight;
      const up = r.y + r.h + 8 + mh > 712 && r.y - 8 - mh > 60;
      const mw = menu.offsetWidth;
      menu.style.left = x + (w - mw) / 2 + 'px';
      menu.style.top = (up ? y - 8 - mh : y + h + 8) + 'px';
      menu.classList.toggle('up', up);
      box.classList.add('open');
      box.setAttribute('aria-expanded', 'true');
      gsap.killTweensOf(menu);
      gsap.fromTo(menu, { opacity: 0, scaleY: 0.55, y: up ? 10 : -10 },
        { opacity: 1, scaleY: 1, y: 0, duration: 0.32, ease: 'power3.out', transformOrigin: up ? '50% 100%' : '50% 0%' });
      gsap.fromTo(opts, { opacity: 0, y: up ? 8 : -8 }, { opacity: (i, b) => (b.classList.contains('struck') ? 0.45 : 1), y: 0, duration: 0.26, stagger: 0.07, delay: 0.1, ease: 'power2.out' });
      document.addEventListener('pointerdown', outside, true);
      document.addEventListener('keydown', onKey, true);
      if (byKey && live()[0]) live()[0].focus({ preventScroll: true });
      G.Idle.arm(() => { const b = live()[0]; if (!b) return; const q = G.rectOf(b); G.Hand.tap(q.x + Math.min(48, q.w / 2), q.y + q.h / 2); }, 6000);
    }
    function close() {
      if (!isOpen) return;
      isOpen = false;
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', onKey, true);
      box.classList.remove('open');
      box.setAttribute('aria-expanded', 'false');
      gsap.killTweensOf(menu);
      gsap.to(menu, { opacity: 0, scaleY: 0.7, duration: 0.22, ease: 'power2.in', onComplete: () => { if (!isOpen) menu.classList.add('hidden'); } });
      if (!logic.done) G.Idle.arm(pointAtBox, 6000);
    }
    G.Flow.onEnd(() => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onKey, true); });
    box.addEventListener('click', (e) => (isOpen ? close() : open(e.detail === 0)));
    /* pop the box in (when it was made hidden) */
    api.show = () => {
      G.Audio.sfx('pop');
      return G.fromTo(box, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(1.8)' });
    };
    api.activate = () => {
      box.classList.remove('inactive');
      box.classList.add('active');
      G.Idle.arm(pointAtBox);
      if (G.auto) setTimeout(() => { open(); setTimeout(() => opts.find((b) => b.textContent === o.answer).click(), 150); }, 200);
      return api.result;
    };
    /* put the answer in without asking (a skipped question) */
    api.fill = (v) => { val.textContent = v; val.classList.remove('q'); box.classList.remove('inactive', 'active'); box.classList.add('done'); gsap.set(box, { opacity: 1 }); };
    return api;
  };

  /* An answer box on the figure (world coords, moves with the camera): a dropdown centred on
     (o.x, o.y). o: { x, y, w, options, answer, hints, onWrong, aria, hidden } */
  UI.lengthBox = (o) => UI.dropdown({ ...o, parent: UI.anchors, center: true, w: o.w || 124, h: 48,
    aria: o.aria || 'Missing length, choose an answer' });

  /* ---------- Big stacked options ---------- */
  UI.bigChoices = (o) => {
    let resolve;
    const result = new Promise((r) => (resolve = r));
    const btns = [];
    const logic = choiceLogic(o, (v, b) => { btns.forEach((x) => x.classList.remove('ask')); setTimeout(() => resolve(v), 300); });
    o.options.forEach((v, i) => {
      const b = H('button', { class: 'bigopt ask', 'aria-label': v, style: `left:${o.x}px;top:${o.y + i * 84}px` }, o.parent || UI.layer, esc(v));
      b.addEventListener('click', () => { A.init(); logic.choose(b, v); });
      btns.push(b);
    });
    gsap.fromTo(btns, { opacity: 0, x: 24 }, { opacity: 1, x: 0, duration: 0.4, stagger: 0.08, ease: 'power3.out' });
    G.Idle.arm(() => { const r = G.rectOf(btns[0]); G.Hand.tap(r.x + r.w / 2, r.y + r.h / 2); });
    if (G.auto) setTimeout(() => btns.find((b) => b.textContent === o.answer).click(), 300);
    return { btns, result: G.Flow.guard(result) };
  };

  /* ---------- Drag & drop matching (drag, or tap card then tap zone) ----------
     o: { cards:[{id,label}], zones:[{el, accept, x, y, w, h}], cardW, cardY, cardXs:[centres], cls, onMatch(zone, card) } */
  UI.dragMatch = (o) => {
    const parent = UI.layer;
    const cw = o.cardW || 200, ch = 58;
    let selected = null, left = o.cards.length, resolve;
    const done = new Promise((r) => (resolve = r));
    const cards = o.cards.map((c, i) => {
      const hx = o.cardXs[i] - cw / 2, hy = o.cardY - ch / 2;
      const el = H('button', { class: 'card ' + (o.cls || ''), 'aria-label': c.label, style: `left:${hx}px;top:${hy}px;width:${cw}px` }, parent, c.html || esc(c.label));
      const card = { ...c, el, hx, hy, cx: hx + cw / 2, cy: hy + ch / 2, locked: false };
      bind(card);
      return card;
    });
    gsap.fromTo(cards.map((c) => c.el), { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.07, ease: 'power3.out' });
    const zones = o.zones.map((z) => {
      z.filled = false;
      z.el.setAttribute('role', 'button');
      z.el.setAttribute('tabindex', '0');
      const tapZone = () => { if (selected && !z.filled) place(selected, z); };
      z.el.addEventListener('click', tapZone);
      z.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapZone(); } });
      return z;
    });
    const zc = (z) => ({ x: z.x + z.w / 2, y: z.y + z.h / 2 });
    function zoneAt(x, y) {
      let best = null, bd = 1e9;
      zones.forEach((z) => {
        if (z.filled) return;
        const pad = 26;
        if (x > z.x - pad && x < z.x + z.w + pad && y > z.y - pad && y < z.y + z.h + pad) {
          const c = zc(z), d = Math.hypot(c.x - x, c.y - y);
          if (d < bd) { bd = d; best = z; }
        }
      });
      return best;
    }
    function select(card) {
      if (selected) selected.el.classList.remove('sel');
      selected = card;
      if (card) { card.el.classList.add('sel'); A.sfx('pick'); zones.forEach((z) => { if (!z.filled) z.el.classList.add('target'); }); }
      else zones.forEach((z) => z.el.classList.remove('target'));
    }
    function home(card) {
      gsap.to(card.el, { x: 0, y: 0, duration: 0.35, ease: 'power3.out', overwrite: 'auto' });
    }
    function place(card, z) {
      zones.forEach((zz) => zz.el.classList.remove('hover', 'target'));
      if (selected) select(null);
      if (z.accept === card.id) {
        card.locked = true; z.filled = true;
        card.el.classList.add('locked');
        card.el.classList.remove('lift', 'sel');
        card.el.setAttribute('tabindex', '-1');
        z.el.classList.add('filled');
        const c = zc(z);
        gsap.to(card.el, { x: c.x - card.cx, y: c.y - card.cy, duration: 0.3, ease: 'power3.out', overwrite: 'auto' });
        A.sfx('snap');
        fbDone();
        react('happy');
        if (o.onMatch) o.onMatch(z, card);
        left--;
        if (!left) { G.Idle.disarm(); setTimeout(resolve, 450); }
      } else {
        A.sfx('wrong');
        react('confused');
        z.el.classList.add('bad');
        setTimeout(() => z.el.classList.remove('bad'), 500);
        G.shake(card.el, 8);
        setTimeout(() => home(card), 300);
        UI.feedback('lookAgain');
      }
    }
    function bind(card) {
      const el = card.el;
      el.addEventListener('pointerdown', (e) => {
        if (card.locked) return;
        e.preventDefault();
        A.init();
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* */ }
        const s = G.toStage(e.clientX, e.clientY);
        const bx = gsap.getProperty(el, 'x'), by = gsap.getProperty(el, 'y');
        let moved = false, hover = null;
        const mv = (ev) => {
          const p = G.toStage(ev.clientX, ev.clientY), dx = p.x - s.x, dy = p.y - s.y;
          if (!moved && Math.hypot(dx, dy) > 7) { moved = true; el.classList.add('lift'); if (selected && selected !== card) select(null); A.sfx('pick'); gsap.to(el, { scale: 1.05, duration: 0.15 }); }
          if (!moved) return;
          gsap.set(el, { x: bx + dx, y: by + dy });
          const z = zoneAt(card.cx + bx + dx, card.cy + by + dy);
          if (z !== hover) { if (hover) hover.el.classList.remove('hover'); hover = z; if (z) z.el.classList.add('hover'); }
        };
        const up = () => {
          el.removeEventListener('pointermove', mv);
          el.removeEventListener('pointerup', up);
          el.removeEventListener('pointercancel', up);
          if (moved) {
            el.classList.remove('lift');
            gsap.to(el, { scale: 1, duration: 0.15 });
            if (hover) place(card, hover); else { home(card); A.sfx('drop'); }
          } else {
            select(selected === card ? null : card);
          }
        };
        el.addEventListener('pointermove', mv);
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
      });
      el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !card.locked) { e.preventDefault(); select(selected === card ? null : card); } });
    }
    G.Idle.arm(function hint() {
      const c = cards.find((k) => !k.locked);
      if (!c) return;
      G.Hand.drag(c.cx, c.cy, c.cx + (640 - c.cx) * 0.25, c.cy - 175);
    });
    if (G.auto) {
      (async () => {
        for (const c of cards) {
          await new Promise((r) => setTimeout(r, 120));
          const z = zones.find((zz) => zz.accept === c.id);
          place(c, z);
        }
      })();
    }
    return { cards, zones, done: G.Flow.guard(done) };
  };

  /* fly a copy of an element's text to a stage point */
  UI.fly = (fromEl, text, to, cls = '') => {
    const r = G.rectOf(fromEl);
    const sx = r.x + r.w / 2, sy = r.y + r.h / 2;
    A.sfx('fly');
    const f = H('div', { class: 'fly ' + cls, style: `left:${sx}px;top:${sy}px` }, $('#hud'), esc(text));
    gsap.set(f, { xPercent: -50, yPercent: -50 });
    return G.to(f, { x: to.x - sx, y: to.y - sy, duration: 0.7, ease: 'power2.inOut' }).then(() => G.to(f, { opacity: 0, scale: 0.6, duration: 0.2 })).then(() => f.remove());
  };

  UI.clear = () => {
    UI.layer.innerHTML = '';
    UI.anchors.innerHTML = '';
    tray.innerHTML = '';
    gsap.killTweensOf([eqEl, strip]);
    gsap.set([eqEl, strip], { opacity: 0 });
    btnNext.classList.remove('show');
    gsap.set(btnNext, { opacity: 0, visibility: 'hidden' });
    document.querySelectorAll('#hud > .fly').forEach((n) => n.remove());
  };
})();
