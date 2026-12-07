/* Scenes: area of composite shapes (pages 36–60). The figure on the left 60 %, one question at a
   time in the panel on the right. One thing at a time, each on its words: the figure, then its
   lengths one by one, then the task. A part lights as the question names it; its row comes in
   once the question has been asked, and the box glows; the menu drops down under the box. In each
   sum the areas fly down as they are said, and the shape becomes one on the answer. */
(function () {
  'use strict';
  const { UI, Beat: B, H, COL } = G;
  const SC = G.SCENES;
  const SHIFT = 384 - 640; // centre of the left 60 %

  /* a promise that is let run on its own: a scene that ends while it runs is no error */
  const loose = (p) => { if (p && p.catch) p.catch(() => {}); return p; };
  const hideAll = (...els) => els.forEach((e) => gsap.set(e.g || e, { opacity: 0 }));
  const unlit = (...ds) => ds.forEach((d) => B.lit(d, false));
  /* only the marks in `keep` stay bright and the rest dim; only(all) brings them all back */
  const only = (all, keep) => all.forEach((d) => G.go(d.g || d, { opacity: !keep || keep.includes(d) ? 1 : 0.28, duration: 0.4 }));
  /* marks come in one at a time */
  async function popAll(c, items) {
    for (const d of items) { gsap.set(d.g || d, { opacity: 1 }); await B.pop(d.g || d, 0.3); await c.wait(G.T.SHORT); }
  }
  async function slideLeft(f) {
    G.Audio.sfx('whoosh');
    await G.to(f.g, { x: SHIFT, duration: 0.85, ease: 'power2.inOut' });
  }
  /* a part's rim lights for a moment */
  const glowPart = (p) => G.go(p.stroke, { opacity: 1, duration: 0.3, yoyo: true, repeat: 1 });
  /* the parts become one shape again */
  function fuse(f) {
    G.Audio.sfx('fuse');
    f.divs.forEach((d) => G.go(d, { opacity: 0, duration: 0.5 }));
    Object.values(f.parts).forEach((pp) => loose(B.tint(pp, 'blue', 0.6)));
    loose(G.outlineGlow(f));
  }

  /* The panel on the right: a note on top if given (hidden until showNote), then one row per
     question: "The area of the … is [box]", with its working after the box once answered. */
  function panel(noteHTML) {
    const p = H('div', { class: 'panel' }, UI.layer);
    let top = 20, i = 0, note = null;
    if (noteHTML) { note = H('div', { class: 'note' }, p, noteHTML); gsap.set(note, { opacity: 0 }); top = 58; }
    p.showNote = () => (note ? G.fromTo(note, { opacity: 0, x: 20 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }) : Promise.resolve());
    p.row = (labelHTML, dd) => {
      const r = H('div', { class: 'prow', style: `top:${top + i * 118}px` }, p);
      i++;
      const lbl = H('div', { class: 'lbl' }, r, labelHTML);
      const d = UI.dropdown({ parent: r, x: 0, y: 40, w: 190, ...dd });
      const calc = H('div', { class: 'calc' }, r);
      G.goFrom(r, { opacity: 0, x: 24 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out' });
      Array.from(p.querySelectorAll('.prow')).forEach((x) => { if (x !== r) x.classList.add('past'); });
      return { r, lbl, dd: d, calc, box: d.el };
    };
    return p;
  }
  const showCalc = (row, html) => { row.calc.innerHTML = html; return G.fromTo(row.calc, { opacity: 0, x: -8 }, { opacity: 1, x: 0, duration: 0.35 }); };
  /* Ask one question: Swifty asks it (`at`: beats on its words), then its row comes in and the
     box starts to glow. Resolves with the row once it is answered. */
  async function ask(c, p, key, at, labelHTML, dd) {
    await UI.say(key, 'top', { at });
    const row = p.row(labelHTML, dd);
    await c.wait(G.T.SHORT);
    await row.dd.activate();
    return row;
  }
  /* where the areas fly to: the working of a row */
  const calcPoint = (row, dx = 60) => { const r = G.rectOf(row.calc); return { x: r.x + dx, y: r.y + r.h / 2 }; };

  /* ---------- Activity 1 — square + rectangle (pages 36–42) ---------- */
  SC.push({
    id: 'area1', title: 'Area: add the parts',
    async run(c) {
      await UI.interlude(['learntComposite', 'nowArea']);

      const u = 24, f = G.buildFig(c.board, 'L1', { u, ox: 640 - 9 * u, oy: 470, hidden: true });
      const d8 = f.dimH('t8', 0, 8, 8, -32, '8 cm'), d10 = f.dimH('t10', 8, 18, 6, -32, '10 cm');
      const d6 = f.dimV('r6', 0, 6, 18, 36, '6 cm'), dl8 = f.dimV('l8', 0, 8, 0, -36, '8 cm'), d18 = f.dimH('b18', 0, 18, 0, 36, '18 cm');
      const dims = [d8, d10, d6, dl8, d18];
      hideAll(...dims);
      await c.wait(G.T.SHORT);
      await G.revealFig(f, 1.0);
      await c.wait(G.T.SHORT);
      await popAll(c, dims);
      await UI.say('findArea', 'top', { at: [['composite shape', () => loose(G.outlineGlow(f))]] });
      await c.wait(G.T.BEAT);
      await slideLeft(f);
      const p = panel();
      await c.wait(G.T.SHORT);

      /* the square: the parts take their own colours and the square lights on "square" */
      const r1 = await ask(c, p, 'qSquare', [['square', () => {
        loose(G.splitColours(f)); loose(B.focus(f, ['sq'])); only(dims, [d8, dl8]); B.lit(d8); B.lit(dl8);
      }]], 'The area of the <em class="c-blue">square</em> is', { options: ['16 cm²', '64 cm²', '32 cm²'], answer: '64 cm²', hints: ['hSquare'] });
      await showCalc(r1, '= <b>8 × 8</b>');
      unlit(d8, dl8);
      await c.wait(G.T.BEAT);

      /* the rectangle */
      const r2 = await ask(c, p, 'qRect', [['rectangle', () => {
        loose(B.focus(f, ['rc'])); only(dims, [d10, d6]); B.lit(d10); B.lit(d6);
      }]], 'The area of the <em class="c-purple">rectangle</em> is', { options: ['60 cm²', '32 cm²', '16 cm²'], answer: '60 cm²', hints: ['hRect'] });
      await showCalc(r2, '= <b>10 × 6</b>');
      unlit(d10, d6);
      await c.wait(G.T.BEAT);

      /* the whole shape: both parts light again on "whole shape" */
      const r3 = await ask(c, p, 'qWhole', [['whole shape', () => { loose(B.unfocus(f)); only(dims); loose(G.outlineGlow(f)); }]],
        'The area of the <em class="c-cyan">whole shape</em> is', { options: ['124 cm²', '144 cm²', '60 cm²'], answer: '124 cm²', hints: ['hAdd'] });
      /* "64 + 60 = 124 cm²" */
      const to = calcPoint(r3);
      await UI.say('a1done', 'top', { at: [
        ['64', () => { loose(UI.fly(r1.box, '64', to)); glowPart(f.parts.sq); }],
        ['60', () => { loose(UI.fly(r2.box, '60', to)); glowPart(f.parts.rc); }],
        ['equals', () => loose(showCalc(r3, '= <b class="c-blue">64</b> + <b class="c-purple">60</b>'))],
        ['124', () => fuse(f)],
      ] });
      await c.wait(G.T.BEAT);
      await UI.next();
    },
  });

  /* ---------- Activity 2 — semicircle + rectangle (pages 43–47) ---------- */
  SC.push({
    id: 'area2', title: 'Area: add the parts',
    async run(c) {
      const u = 20, f = G.buildFig(c.board, 'SEMI', { u, ox: 640 - 7 * u, oy: 520, hidden: true });
      const semi = f.parts.semi;
      const rad = f.radius('rad', 7, 8, 7, 0, COL.gold);
      const radL = f.inLabel('radL', semi, 10.5, 9.1, '7 cm', 'word-gold');
      const dl8 = f.dimV('l8', 0, 8, 0, -36, '8 cm'), d14 = f.dimH('b14', 0, 14, 0, 36, '14 cm');
      const d15 = f.dimV('r15', 0, 15, 14, 38, '15 cm', { ext2: 7 });
      const dims = [rad, radL, dl8, d14, d15];
      hideAll(...dims);
      await c.wait(G.T.SHORT);
      await G.revealFig(f, 1.0);
      await c.wait(G.T.SHORT);
      gsap.set(rad.g, { opacity: 1 }); await B.draw(rad.line, 0.4); await B.pop(radL);
      await c.wait(G.T.SHORT);
      await popAll(c, [dl8, d14, d15]);
      await UI.say('findArea', 'top', { at: [['composite shape', () => loose(G.outlineGlow(f))]] });
      await c.wait(G.T.BEAT);
      await slideLeft(f);
      const p = panel('Use <b>π = 22/7</b>');
      await UI.say('usePi227', 'top', { at: [['Use', () => loose(p.showNote())]] });
      await c.wait(G.T.SHORT);

      /* the semicircle: lit on "semicircle", with its radius */
      const r1 = await ask(c, p, 'qSemi', [['semicircle', () => {
        loose(G.splitColours(f)); loose(B.focus(f, ['semi'])); only(dims, [rad, radL]);
        G.go(radL, { scale: 1.15, transformOrigin: '50% 50%', duration: 0.3, yoyo: true, repeat: 1 });
      }]], 'The area of the <em class="c-gold">semicircle</em> is', { options: ['154 cm²', '77 cm²', '22 cm²'], answer: '77 cm²', hints: ['hSemi'] });
      await showCalc(r1, '= <b>½ × 22/7 × 7 × 7</b>');
      await c.wait(G.T.BEAT);

      /* the rectangle */
      const r2 = await ask(c, p, 'qRect', [['rectangle', () => {
        loose(B.focus(f, ['rc'])); only(dims, [d14, dl8]); B.lit(d14); B.lit(dl8);
      }]], 'The area of the <em class="c-blue">rectangle</em> is', { options: ['112 cm²', '44 cm²', '22 cm²'], answer: '112 cm²', hints: ['hRect'] });
      await showCalc(r2, '= <b>14 × 8</b>');
      unlit(d14, dl8);
      await c.wait(G.T.BEAT);

      /* the whole shape */
      const r3 = await ask(c, p, 'qWhole', [['whole shape', () => { loose(B.unfocus(f)); only(dims); loose(G.outlineGlow(f)); }]],
        'The area of the <em class="c-cyan">whole shape</em> is', { options: ['189 cm²', '266 cm²', '210 cm²'], answer: '189 cm²', hints: ['hAdd'] });
      /* "77 + 112 = 189 cm²": on "189" the two parts settle together */
      const to = calcPoint(r3);
      const combine = async () => {
        await G.to(semi.g, { y: -14, duration: 0.3, ease: 'power2.out' });
        await G.to(semi.g, { y: 0, duration: 0.35, ease: 'back.out(2)' });
        fuse(f);
      };
      await UI.say('a2done', 'top', { at: [
        ['77', () => { loose(UI.fly(r1.box, '77', to)); glowPart(semi); }],
        ['112', () => { loose(UI.fly(r2.box, '112', to)); glowPart(f.parts.rc); }],
        ['equals', () => loose(showCalc(r3, '= <b class="c-gold">77</b> + <b class="c-blue">112</b>'))],
        ['189', () => loose(combine())],
      ] });
      await c.wait(G.T.BEAT);
      await UI.next();
    },
  });

  /* ---------- Activity 3 — triangle + square + rectangle (pages 48–50) ---------- */
  SC.push({
    id: 'area3', title: 'Area: three parts',
    async run(c) {
      const u = 20, f = G.buildFig(c.board, 'HOUSE', { u, ox: 640 - 9 * u, oy: 520, hidden: true });
      const d6 = f.dimV('l6', 10, 16, 0, -36, '6 cm'), d10 = f.dimV('l10', 0, 10, 0, -36, '10 cm');
      const d8 = f.dimH('t8', 10, 18, 5, -28, '8 cm'), d5 = f.dimV('i5', 0, 5, 18, -18, '5 cm', { ext: false });
      const d16 = f.dimV('r16', 0, 16, 18, 40, '16 cm', { ext2: 5 }), d18 = f.dimH('b18', 0, 18, 0, 36, '18 cm');
      const th = f.height('th', 5, 16, 10, COL.gold, 1);
      const dims = [d6, d10, d8, d5, d16, d18, th];
      hideAll(...dims);
      await c.wait(G.T.SHORT);
      await G.revealFig(f, 1.1);
      await c.wait(G.T.SHORT);
      gsap.set(th.g, { opacity: 1 }); await B.draw(th.line, 0.4);
      await popAll(c, [d6, d10, d8, d5, d16, d18]);
      await UI.say('findArea', 'top', { at: [['composite shape', () => loose(G.outlineGlow(f))]] });
      await c.wait(G.T.BEAT);
      await slideLeft(f);
      const p = panel();
      await c.wait(G.T.SHORT);
      const r1 = p.row('The area of the <em class="c-cyan">shape</em> is', {
        options: ['170 cm²', '200 cm²', '288 cm²'], answer: '170 cm²', hints: ['h3a', 'h3b'],
        onWrong: (n) => {
          if (n === 1) f.divs.forEach((d) => { gsap.set(d, { opacity: 1 }); loose(B.draw(d, 0.5)); });
          if (n >= 2) Object.values(f.parts).forEach((pp) => loose(B.tint(pp, pp.own, 0.5)));
        },
      });
      await c.wait(G.T.SHORT);
      await r1.dd.activate();
      await c.wait(G.T.SHORT);

      /* why: "Triangle, 30. Square, 100. Rectangle, 40. Together, 170 square centimetres."
         On "Triangle" the shape comes apart into its three parts; each part lights as it is named
         and its area is written in it (with its working on the right) as the number is said; on
         "Together" the parts come back together, and the shape glows on "170". */
      const { tri, sq, rc } = f.parts;
      const L1 = f.inLabel('a_tri', tri, 5, 12, '30 cm²', 'area', { into: true });
      const L2 = f.inLabel('a_sq', sq, 5, 5, '100 cm²', 'area', { into: true });
      const L3 = f.inLabel('a_rc', rc, 14, 2.5, '40 cm²', 'area', { into: true });
      hideAll(L1, L2, L3);
      const work = (y, html) => {
        const e = H('div', { class: 'work', style: `top:${y}px` }, UI.layer, html);
        return loose(G.fromTo(e, { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }));
      };
      const apart = () => {
        // the lengths step aside while the parts are apart (they would not line up with them)
        G.go(dims.map((d) => d.g), { opacity: 0, duration: 0.4 });
        loose(G.splitColours(f));
        G.Audio.sfx('split');
        G.go(tri.g, { y: -24, duration: 0.7, ease: 'power3.out' });
        G.go(rc.g, { x: 26, duration: 0.7, ease: 'power3.out' });
        G.go(f.outlineEl, { opacity: 0, duration: 0.4 });
        loose(B.focus(f, ['tri'], 0.35));
      };
      const together = () => {
        loose(B.unfocus(f));
        G.go([L1, L2, L3], { opacity: 0, duration: 0.3 });
        G.go(tri.g, { y: 0, duration: 0.6, ease: 'power2.inOut' });
        G.go(rc.g, { x: 0, duration: 0.6, ease: 'power2.inOut' });
        G.go([tri.stroke, sq.stroke, rc.stroke], { opacity: 0, duration: 0.3, delay: 0.4 });
      };
      await UI.say('a3done', 'top', { at: [
        ['Triangle', apart],
        ['30', () => { B.pop(L1); work(318, '<span class="k">Triangle</span><span class="c-gold">½ × 10 × 6</span> = <b>30 cm²</b>'); }],
        ['Square', () => loose(B.focus(f, ['sq'], 0.35))],
        ['100', () => { B.pop(L2); work(386, '<span class="k">Square</span><span class="c-blue">10 × 10</span> = <b>100 cm²</b>'); }],
        ['Rectangle', () => loose(B.focus(f, ['rc'], 0.35))],
        ['40', () => { B.pop(L3); work(454, '<span class="k">Rectangle</span><span class="c-purple">8 × 5</span> = <b>40 cm²</b>'); }],
        ['Together', together],
        ['170', () => {
          G.Audio.sfx('fuse');
          G.go(f.outlineEl, { opacity: 1, duration: 0.3 });
          G.go(dims.map((d) => d.g), { opacity: 1, duration: 0.4 });
          loose(G.outlineGlow(f));
        }],
      ] });
      await c.wait(G.T.BEAT);
      await UI.next();
    },
  });

  /* ---------- Activity 4 — the path (pages 51–55) ---------- */
  SC.push({
    id: 'area4', title: 'Area: take a part away',
    async run(c) {
      const u = 22, f = G.buildFig(c.board, 'PATH', { u, ox: 640 - 10 * u, oy: 522, hidden: true });
      const d20 = f.dimH('t20', 0, 20, 14, -32, '20 m'), d14 = f.dimV('r14', 0, 14, 20, 38, '14 m');
      const dIL = f.dimH('il', 2, 18, 2, -22, '16 m', { ext: false }), dIW = f.dimV('iw', 2, 12, 18, -22, '10 m', { ext: false });
      const pw = f.dimH('pw', 0, 2, 7, 0, '', { gold: true, ext: false }), pwl = f.label('pwl', -0.6, 7, '2 m', 'word-gold', 'end');
      const dims = [d20, d14, dIL, dIW, pw, pwl];
      hideAll(...dims);
      const { frame, lawn } = f.parts;
      await c.wait(G.T.SHORT);
      await G.revealFig(f, 1.1);
      await c.wait(G.T.SHORT);
      await popAll(c, [d20, d14, pw, pwl, dIL, dIW]);
      await UI.say('findPath', 'top', { at: [['path', () => glowPart(frame)]] });
      await c.wait(G.T.BEAT);
      await slideLeft(f);
      const p = panel();
      const dash = G.S('path', { d: f.rect(2, 2, 16, 10), class: 'div-line' }, f.gLines);
      gsap.set(dash, { opacity: 0 });
      await c.wait(G.T.SHORT);

      /* the big rectangle = path + lawn: on "big rectangle" the lawn takes the path's colour,
         its edge is dashed in and the big outline glows */
      const bigOutline = G.S('path', { d: f.rect(0, 0, 20, 14), class: 'fig-outline', opacity: 0 }, f.gMarks);
      const r1 = await ask(c, p, 'qBigRect', [['big rectangle', () => {
        loose(B.tint(lawn, 'blue', 0.5, 0.55));
        gsap.set(dash, { opacity: 1 }); loose(B.draw(dash, 0.6));
        G.go(f.outlineEl, { opacity: 0.35, duration: 0.4 });
        only(dims, [d20, d14]); B.lit(d20); B.lit(d14);
        loose(G.outlineGlow({ outlineEl: bigOutline, gTop: f.gTop }));
      }]], 'The area of the <em class="c-blue">big rectangle</em> is', { options: ['280 m²', '68 m²', '34 m²'], answer: '280 m²', hints: ['hRect'] });
      await showCalc(r1, '= <b>20 × 14</b>');
      unlit(d20, d14);
      await c.wait(G.T.BEAT);

      /* the smaller rectangle = the lawn */
      const r2 = await ask(c, p, 'qSmallRect', [['smaller rectangle', () => {
        loose(B.focus(f, ['lawn'], 0.25)); loose(B.tint(lawn, 'purple', 0.5));
        only(dims, [dIL, dIW]); B.lit(dIL); B.lit(dIW);
      }]], 'The area of the <em class="c-purple">smaller rectangle</em> is', { options: ['52 m²', '160 m²', '26 m²'], answer: '160 m²', hints: ['hRect'] });
      await showCalc(r2, '= <b>16 × 10</b>');
      unlit(dIL, dIW);
      await c.wait(G.T.BEAT);

      /* "The smaller rectangle is the lawn. Take it away, to leave the path." */
      const cx = f.X(10), cy = f.Y(7);
      const liftOut = async () => {
        G.Audio.sfx('lift');
        gsap.set(lawn.stroke, { opacity: 1 });
        G.go([dIL.g, dIW.g], { opacity: 0, duration: 0.3 });
        await G.to(lawn.g, { y: -22, scale: 1.04, svgOrigin: `${cx} ${cy}`, duration: 0.5, ease: 'power2.out' });
        await G.to(lawn.g, { y: -120, scale: 0.7, opacity: 0, duration: 0.8, ease: 'power2.in' });
        gsap.set(dash, { opacity: 0 });
      };
      const jobs = [];
      const left = [d20, d14, pw, pwl];   // the lawn's own lengths go with it
      await UI.say('liftLawn', 'top', { at: [
        ['lawn', () => {
          loose(B.unfocus(f));
          only(left);
          r2.lbl.innerHTML = 'The area of the <em class="c-purple">lawn</em> is';
          G.goFrom(r2.lbl, { opacity: 0.2 }, { opacity: 1, duration: 0.4 });
        }],
        ['Take it away', () => jobs.push(loose(liftOut()))],
        ['path', () => {
          only(left);
          G.go(f.outlineEl, { opacity: 1, duration: 0.3 });
          G.go(frame.fill, { attr: { 'fill-opacity': 0.78 }, duration: 0.5 });
          loose(G.outlineGlow(f, COL.gold));
        }],
      ] });
      await Promise.all(jobs);
      await c.wait(G.T.SHORT);

      /* the path */
      const r3 = await ask(c, p, 'qPath', [['path', () => glowPart(frame)]],
        'The area of the <em class="c-gold">path</em> is', { options: ['440 m²', '120 m²', '160 m²'], answer: '120 m²', hints: ['hSub'] });
      /* "280 − 160 = 120 m²" */
      const to = calcPoint(r3);
      await UI.say('a4done', 'top', { at: [
        ['280', () => loose(UI.fly(r1.box, '280', to))],
        ['160', () => loose(UI.fly(r2.box, '160', to))],
        ['equals', () => loose(showCalc(r3, '= <b class="c-blue">280</b> − <b class="c-purple">160</b>'))],
        ['120', () => loose(G.outlineGlow(f, COL.gold))],
      ] });
      await c.wait(G.T.BEAT);
      await UI.next();
    },
  });

  /* ---------- Activity 5 — the ring (pages 56–60) ---------- */
  SC.push({
    id: 'area5', title: 'Area: take a part away',
    async run(c) {
      const u = 12, f = G.buildFig(c.board, 'RING', { u, ox: 640, oy: 388, hidden: true });
      const { ring, disc } = f.parts;
      const a = Math.PI / 6;
      const rO = f.radius('R', 0, 0, 14, 30, COL.gold);
      const rOl = f.label('Rl', 14 * Math.cos(a) + 0.8, 14 * Math.sin(a) + 1.2, '14 cm', 'word-gold', 'start');
      const rI = f.radius('r', 0, 0, 10, 215, COL.ok, { dot: '#7FC8FF' });
      const rIl = f.inLabel('rl', disc, -4.6, -5.0, '10 cm', 'sm');
      rIl.style.fill = COL.ok;
      const t4 = f.dimV('t4', -14, -10, 0, 0, '', { gold: true, ext: false }), t4l = f.label('t4l', 0, -15.8, '4 cm', 'sm word-gold');
      const marks = [rO, rOl, rI, rIl, t4, t4l];
      hideAll(...marks);
      await c.wait(G.T.SHORT);
      await G.revealFig(f, 1.2);
      await c.wait(G.T.SHORT);
      gsap.set(rO.g, { opacity: 1 }); await B.draw(rO.line, 0.4); await B.pop(rOl);
      await c.wait(G.T.SHORT);
      gsap.set(rI.g, { opacity: 1 }); await B.draw(rI.line, 0.4); await B.pop(rIl);
      await c.wait(G.T.SHORT);
      await popAll(c, [t4, t4l]);
      await UI.say('findRing', 'top', { at: [['ring', () => glowPart(ring)]] });
      await c.wait(G.T.BEAT);
      await slideLeft(f);
      const p = panel('Use <b>π = 3.14</b>');
      await UI.say('usePi314', 'top', { at: [['Use', () => loose(p.showNote())]] });
      const dash = G.S('path', { d: f.circle(0, 0, 10), class: 'div-line' }, f.gLines);
      gsap.set(dash, { opacity: 0 });
      await c.wait(G.T.SHORT);

      /* the big circle: on "big circle" the small circle takes the ring's colour, its edge is
         dashed in, and the big radius lights */
      const r1 = await ask(c, p, 'qBigCircle', [['big circle', () => {
        loose(B.tint(disc, 'blue', 0.5, 0.55));
        G.go(f.outlineEl, { opacity: 0.35, duration: 0.4 });
        gsap.set(dash, { opacity: 1 }); loose(B.draw(dash, 0.7));
        only(marks, [rO, rOl]);
        G.go(rOl, { scale: 1.15, transformOrigin: '0% 50%', duration: 0.3, yoyo: true, repeat: 1 });
      }]], 'The area of the <em class="c-blue">big circle</em> is', { options: ['615.44 cm²', '87.92 cm²', '2461.76 cm²'], answer: '615.44 cm²', hints: ['hCircle'] });
      await showCalc(r1, '= <b>3.14 × 14 × 14</b>');
      await c.wait(G.T.BEAT);

      /* the small circle */
      const r2 = await ask(c, p, 'qSmallCircle', [['small circle', () => {
        loose(B.focus(f, ['disc'], 0.25)); loose(B.tint(disc, 'purple', 0.5));
        only(marks, [rI, rIl]);
      }]], 'The area of the <em class="c-purple">small circle</em> is', { options: ['62.8 cm²', '314 cm²', '31.4 cm²'], answer: '314 cm²', hints: ['hCircle'] });
      await showCalc(r2, '= <b>3.14 × 10 × 10</b>');
      await c.wait(G.T.BEAT);

      /* "Take the small circle away, to leave the ring." */
      const cx = f.X(0), cy = f.Y(0);
      const liftOut = async () => {
        G.Audio.sfx('lift');
        gsap.set(disc.stroke, { opacity: 1 });
        G.go([rI.g, rIl], { opacity: 0, duration: 0.3 });
        await G.to(disc.g, { y: -22, scale: 1.04, svgOrigin: `${cx} ${cy}`, duration: 0.5, ease: 'power2.out' });
        await G.to(disc.g, { y: -130, scale: 0.6, opacity: 0, duration: 0.8, ease: 'power2.in' });
        gsap.set(dash, { opacity: 0 });
      };
      const jobs = [];
      await UI.say('liftDisc', 'top', { at: [
        ['Take', () => { loose(B.unfocus(f)); only([rO, rOl, t4, t4l]); jobs.push(loose(liftOut())); }],
        ['ring', () => {
          G.go(f.outlineEl, { opacity: 1, duration: 0.3 });
          G.go(ring.fill, { attr: { 'fill-opacity': 0.78 }, duration: 0.5 });
          loose(G.outlineGlow(f, COL.gold));
        }],
      ] });
      await Promise.all(jobs);
      await c.wait(G.T.SHORT);

      /* the ring */
      const r3 = await ask(c, p, 'qRing', [['ring', () => glowPart(ring)]],
        'The area of the <em class="c-gold">ring</em> is', { options: ['929.44 cm²', '50.24 cm²', '301.44 cm²'], answer: '301.44 cm²', hints: ['hSub'] });
      /* "615.44 − 314 = 301.44 cm²" */
      const to = calcPoint(r3, 70);
      await UI.say('a5done', 'top', { at: [
        ['615.44', () => loose(UI.fly(r1.box, '615.44', to))],
        ['314', () => loose(UI.fly(r2.box, '314', to))],
        ['equals', () => loose(showCalc(r3, '= <b class="c-blue">615.44</b> − <b class="c-purple">314</b>'))],
        ['301.44', () => loose(G.outlineGlow(f, COL.gold))],
      ] });
      await c.wait(G.T.BEAT);
      await UI.next();
    },
  });
})();
