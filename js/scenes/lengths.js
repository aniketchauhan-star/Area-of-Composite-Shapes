/* Scenes: finding missing lengths (pages 15–35) + composite by removal.
   Each screen goes one step at a time: the figure, the lengths we know (one by one), then "Find
   the missing lengths" with the blank arrows coming in on "missing". One box is asked at a time:
   it pops in and glows as the voice asks for it ("Tap the glowing box, then choose a length." for
   the first, "Now find this length." for the second) and its arrow lights up. After each answer the
   voice says why, and each mark of the reason is drawn on the word that names it, while the
   marks that play no part dim. */
(function () {
  'use strict';
  const { UI, Beat: B, COL } = G;
  const SC = G.SCENES;
  const BW = 112; // answer box width

  /* a promise that is let run on its own: a scene that ends while it runs is no error */
  const loose = (p) => { if (p && p.catch) p.catch(() => {}); return p; };
  const hide = (...els) => els.forEach((e) => gsap.set(e.g || e, { opacity: 0 }));
  const unlit = (...ds) => ds.forEach((d) => B.lit(d, false));
  /* marks come in one at a time */
  async function popDims(c, dims) {
    for (const d of dims) { gsap.set(d.g || d, { opacity: 1 }); await B.pop(d.g || d, 0.32); await c.wait(G.T.SHORT); }
  }
  /* only the marks in `keep` stay bright and the rest dim; only(all) brings them all back */
  const only = (all, keep) => all.forEach((d) => G.go(d.g || d, { opacity: !keep || keep.includes(d) ? 1 : 0.28, duration: 0.4 }));
  /* trace an edge or a dotted line */
  const trace = (el, dur = 0.5) => { gsap.set(el, { opacity: 1 }); return loose(B.draw(el, dur)); };
  /* draw the eye to an answer box or a label */
  const nod = (el, s = 1.1) => G.goFrom(el, { scale: 1 }, { scale: s, duration: 0.22, yoyo: true, repeat: 1, ease: 'power2.out', transformOrigin: '50% 50%' });
  /* a band blinks once and stays */
  const flash = (el) => G.goFrom(el, { opacity: 1 }, { opacity: 0.35, duration: 0.2, yoyo: true, repeat: 1 });
  /* Ask for one length: on `word` of the line `key` (no line: at once) its arrow lights and the
     box pops in and starts to glow. Resolves with the answer, the arrow back to normal. */
  function ask(q, dim, key, word) {
    const go = () => {
      if (dim) { G.go(dim.g, { opacity: 1, duration: 0.3 }); if (dim.label) B.lit(dim, true); }
      loose(q.show());
      q.activate();
    };
    if (key) loose(UI.say(key, 'top', { at: [[word, go]] }));
    else go();
    return q.result.then((v) => { if (dim && dim.label) B.lit(dim, false); return v; });
  }
  /* the box for a blank arrow along the bottom sits on the arrow, so its menu has room below */
  const onArrow = (d) => ({ x: d.ax, y: d.ay });

  /* ---------- Challenge 1 — square + rectangle (pages 15–18) ---------- */
  SC.push({
    id: 'len1', title: 'Missing lengths', continuous: true,
    async run(c) {
      const f = G.buildFig(c.board, 'L1', { u: 26, ox: 406, oy: 460 });
      const d8 = f.dimH('t8', 0, 8, 8, -34, '8 cm');
      const d10 = f.dimH('t10', 8, 18, 6, -34, '10 cm');
      const d6 = f.dimV('r6', 0, 6, 18, 38, '6 cm');
      const dL = f.dimV('l', 0, 8, 0, -40, '');
      const dB = f.dimH('b', 0, 18, 0, 40, '');
      const all = [d8, d10, d6, dL, dB];
      hide(...all);
      const sqOut = f.edge('sqo', [[0, 0], [0, 8], [8, 8], [8, 0], [0, 0]], COL.gold, 5);
      const t1 = f.ticks('tk1', [0, 8], [8, 8]), t2 = f.ticks('tk2', [0, 0], [0, 8]);
      const bottom = f.edge('bot', [[0, 0], [18, 0]], COL.ok, 6);
      hide(t1, t2);

      /* the lengths we know, one at a time; "Find the missing lengths" brings the blanks */
      await c.wait(G.T.SHORT);
      await popDims(c, [d8, d10, d6]);
      let blanks = Promise.resolve();
      await UI.say('findLengths', 'top', { at: [['missing', () => { blanks = loose(popDims(c, [dL, dB])); }]] });
      await blanks;

      /* 1. the left side. "Tap the glowing box, then choose a length." */
      const pL = G.boxAt(dL, BW);
      const q1 = UI.lengthBox({ x: pL.x, y: pL.y, w: BW, options: ['6 cm', '8 cm', '10 cm'], answer: '8 cm', hints: ['hl1a'], hidden: true,
        onWrong: () => { B.lit(d8); trace(sqOut, 0.5); } });
      only(all, [d8, d10, d6, dL]);
      await ask(q1, dL, 'tapBox', 'glowing');
      /* why: "A square has equal sides. So this side is also 8 cm." */
      await UI.say('l1a', 'top', { at: [
        ['square', () => { only(all, [d8, dL]); loose(B.focus(f, ['sq'], 0.3)); trace(sqOut, 0.7); }],
        ['equal sides', () => { B.pop(t1); B.pop(t2); }],
        ['this side', () => nod(q1.el)],
        ['8', () => { B.lit(d8); nod(d8.label, 1.18); }],
      ] });
      await c.wait(G.T.BEAT);
      G.go([sqOut, t1, t2], { opacity: 0, duration: 0.4 });
      loose(B.unfocus(f));
      unlit(d8);
      only(all, [d8, d10, d6, dL]);
      await c.wait(G.T.SHORT);

      /* 2. the bottom. "Now find this length." */
      const q2 = UI.lengthBox({ ...onArrow(dB), w: BW, options: ['10 cm', '18 cm', '16 cm'], answer: '18 cm', hints: ['hl1b'], hidden: true,
        onWrong: () => { B.lit(d8); B.lit(d10); } });
      await ask(q2, dB, 'nextLen', 'this length');
      /* why: "8 + 10 = 18 cm": each number flies down to the box as it is said */
      const to = G.worldToStage(dB.ax, dB.ay);
      await UI.say('l1b', 'top', { at: [
        ['8', () => { only(all, [d8, d10, dB]); B.lit(d8); loose(UI.fly(d8.label, '8', to)); }],
        ['10', () => { B.lit(d10); loose(UI.fly(d10.label, '10', to)); }],
        ['18', () => { trace(bottom, 0.6); nod(q2.el); }],
      ] });
      await c.wait(G.T.BEAT);
      unlit(d8, d10);
      only(all);
      G.go(bottom, { opacity: 0, duration: 0.5 });
      await UI.next();
    },
  });

  /* ---------- Challenge 2 — rectangle + semicircle (pages 19–22) ---------- */
  SC.push({
    id: 'len2', title: 'Missing lengths',
    async run(c) {
      const u = 22, ox = 640 - 7 * u, oy = 530;
      const f = G.buildFig(c.board, 'SEMI', { u, ox, oy, hidden: true });
      const semi = f.parts.semi;
      const d15 = f.dimV('t15', 0, 15, 14, 40, '15 cm', { ext2: 7 });
      const d14 = f.dimH('b14', 0, 14, 0, 38, '14 cm');
      const dR = f.radius('rad', 7, 8, 7, 0, COL.gold);
      const dH = f.dimV('l', 0, 8, 0, -40, '');
      const all = [d15, d14, dR, dH];
      hide(...all);
      const diam = f.edge('diam', [[0, 8], [14, 8]], COL.gold, 6);
      const side = f.edge('side', [[0, 0], [0, 8]], COL.ok, 6);

      await c.wait(G.T.SHORT);
      await G.revealFig(f, 1.0);
      await c.wait(G.T.SHORT);
      await popDims(c, [d14, d15]);
      let blanks = Promise.resolve();
      const drawBlanks = async () => {
        gsap.set(dR.g, { opacity: 1 });
        await B.draw(dR.line, 0.45);
        await c.wait(G.T.SHORT);
        await popDims(c, [dH]);
      };
      await UI.say('findLengths', 'top', { at: [['missing', () => { blanks = loose(drawBlanks()); }]] });
      await blanks;

      /* 1. the radius */
      const q1 = UI.lengthBox({ x: f.X(10.5), y: f.Y(8) - 30, w: BW, options: ['14 cm', '7 cm', '15 cm'], answer: '7 cm', hints: ['hl2a'], hidden: true,
        onWrong: () => { B.lit(d14); trace(diam, 0.4); } });
      only(all, [d15, d14, dR]);
      await ask(q1, dR, 'tapBox', 'glowing');
      /* why: "The radius is half the diameter. 14 ÷ 2 = 7 cm" */
      const halfL = f.inLabel('hl', semi, 3.5, 9.3, '7 cm', 'word-gold');
      const mid = f.ticks('mid', [7, 7.6], [7, 8.4]);
      hide(halfL, mid);
      await UI.say('l2a', 'top', { at: [
        ['radius', () => nod(q1.el)],
        ['diameter', () => { only(all, [d14, dR]); B.lit(d14); trace(diam, 0.6); }],
        ['divided', () => { G.Audio.sfx('split'); B.pop(mid); B.pop(halfL); }],
        ['7', () => nod(q1.el)],
      ] });
      await c.wait(G.T.BEAT);
      G.go([diam, halfL, mid], { opacity: 0, duration: 0.4 });
      unlit(d14);
      only(all);
      await c.wait(G.T.SHORT);

      /* 2. the height of the rectangle. "Now find this length." */
      const pH = G.boxAt(dH, BW);
      const q2 = UI.lengthBox({ x: pH.x, y: pH.y, w: BW, options: ['15 cm', '8 cm', '1 cm'], answer: '8 cm', hints: ['hl2b'], hidden: true,
        onWrong: () => { B.lit(d15); } });
      await ask(q2, dH, 'nextLen', 'this length');
      /* why: "The semicircle is 7 cm tall. 15 − 7 = 8 cm" */
      const up = f.radius('up', 7, 8, 7, 90, COL.gold, { dot: '#FFBE45' });
      const upL = f.inLabel('upl', semi, 6.5, 11.4, '7 cm', 'word-gold', { anchor: 'end' });   // left of the line: the box is on the right
      hide(up, upL);
      await UI.say('l2b', 'top', { at: [
        ['semicircle', () => { only(all, [d15, dH]); loose(B.focus(f, ['semi'], 0.35)); }],
        ['7', () => { gsap.set(up.g, { opacity: 1 }); loose(B.draw(up.line, 0.5).then(() => B.pop(upL))); }],
        ['15', () => { loose(B.unfocus(f)); B.lit(d15); }],
        ['minus 7', () => nod(upL, 1.2)],
        ['8', () => { trace(side, 0.5); nod(q2.el); }],
      ] });
      await c.wait(G.T.BEAT);
      unlit(d15);
      only(all);
      await UI.next();
    },
  });

  /* ---------- Challenge 3 — triangle + square + rectangle (pages 23–26) ---------- */
  SC.push({
    id: 'len3', title: 'Missing lengths',
    async run(c) {
      const u = 20, ox = 640 - 9 * u, oy = 470;
      const f = G.buildFig(c.board, 'HOUSE', { u, ox, oy, hidden: true });
      const d16 = f.dimV('r16', 0, 16, 18, 40, '16 cm', { ext2: 5 });
      const d10 = f.dimV('l10', 0, 10, 0, -40, '10 cm');
      const d8 = f.dimH('t8', 10, 18, 5, -30, '8 cm');
      const th = f.height('th', 5, 16, 10, COL.gold, 1);
      const dT = f.dimV('l6', 10, 16, 0, -40, '');
      const dB = f.dimH('b', 0, 18, 0, 40, '');
      const all = [d16, d10, d8, th, dT, dB];
      hide(...all);
      const sqOut = f.edge('sq', [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]], COL.gold, 5);
      const ticks = [f.ticks('a', [0, 0], [0, 10]), f.ticks('b', [0, 0], [10, 0]), f.ticks('c', [0, 10], [10, 10]), f.ticks('d', [10, 5], [10, 10])];
      const sq10 = f.dimH('sq10', 0, 10, 0, -26, '10 cm', { ext: false });
      const bottom = f.edge('bot', [[0, 0], [18, 0]], COL.ok, 6);
      hide(...ticks, sq10);

      await c.wait(G.T.SHORT);
      await G.revealFig(f, 1.1);
      await c.wait(G.T.SHORT);
      await popDims(c, [d16, d10, d8]);
      let blanks = Promise.resolve();
      const drawBlanks = async () => {
        gsap.set(th.g, { opacity: 1 });
        await B.draw(th.line, 0.4);
        await popDims(c, [dT, dB]);
      };
      await UI.say('findLengths', 'top', { at: [['missing', () => { blanks = loose(drawBlanks()); }]] });
      await blanks;

      /* 1. the height of the triangle */
      const pT = G.boxAt(dT, BW);
      const q1 = UI.lengthBox({ x: pT.x, y: pT.y, w: BW, options: ['16 cm', '6 cm', '10 cm'], answer: '6 cm', hints: ['hl3a'], hidden: true,
        onWrong: () => { B.lit(d16); B.lit(d10); } });
      only(all, [d16, d10, d8, th, dT]);
      await ask(q1, dT, 'tapBox', 'glowing');
      /* why: "16 − 10 = 6 cm" */
      await UI.say('l3a', 'top', { at: [
        ['16', () => { only(all, [d16, d10, th, dT]); B.lit(d16); }],
        ['10', () => B.lit(d10)],
        ['6', () => { loose(B.focus(f, ['tri'], 0.35)); nod(q1.el); }],
      ] });
      await c.wait(G.T.BEAT);
      unlit(d16, d10);
      loose(B.unfocus(f));
      only(all, [d16, d10, d8, th, dT]);
      await c.wait(G.T.SHORT);

      /* the lower-left part is a square, so its bottom is 10 cm too */
      await UI.say('l3sq', 'top', { at: [
        ['square', () => { only(all, [d10]); loose(B.focus(f, ['sq'], 0.3)); trace(sqOut, 0.8); ticks.forEach((t) => B.pop(t)); }],
        ['bottom side', () => { B.lit(sq10, true, COL.cyanH); B.pop(sq10.g); }],
        ['10', () => { B.lit(d10); nod(d10.label, 1.18); }],
      ] });
      await c.wait(G.T.BEAT);
      G.go([sqOut, ...ticks], { opacity: 0, duration: 0.4 });
      loose(B.unfocus(f));
      unlit(d10);
      only(all, [d16, d10, d8, th, dT]);
      await c.wait(G.T.SHORT);

      /* 2. the bottom. "Now find this length." */
      const q2 = UI.lengthBox({ ...onArrow(dB), w: BW, options: ['10 cm', '18 cm', '24 cm'], answer: '18 cm', hints: ['hl3b'], hidden: true,
        onWrong: () => { B.lit(d8); B.lit(sq10, true, COL.gold); } });
      await ask(q2, dB, 'nextLen', 'this length');
      /* why: "10 + 8 = 18 cm" */
      const to = G.worldToStage(dB.ax, dB.ay);
      await UI.say('l3b', 'top', { at: [
        ['10', () => { only(all.concat(sq10), [sq10, d8, dB]); B.lit(sq10, true, COL.gold); loose(UI.fly(sq10.label, '10', to)); }],
        ['8', () => { B.lit(d8); loose(UI.fly(d8.label, '8', to)); }],
        ['18', () => { trace(bottom, 0.6); nod(q2.el); }],
      ] });
      await c.wait(G.T.BEAT);
      unlit(d8);
      only(all.concat(sq10));
      G.go(bottom, { opacity: 0, duration: 0.5 });
      await UI.next();
    },
  });

  /* ---------- Composite by removal (page 27) ---------- */
  const PU = 24, POX = 400, POY = 560;
  SC.push({
    id: 'remove', title: 'Removing a shape',
    async run(c) {
      const f = new G.Fig(c.board, { u: PU, ox: POX, oy: POY });
      const frame = f.part('frame', f.rect(0, 0, 20, 14) + ' ' + f.rect(2, 2, 16, 10), 'blue');
      const inner = f.part('inner', f.rect(2, 2, 16, 10), 'blue');
      const outer = f.outline(f.rect(0, 0, 20, 14));
      const dash = G.S('path', { d: f.rect(2, 2, 16, 10), class: 'div-line' }, f.gLines);
      const hole = G.S('path', { d: f.rect(2, 2, 16, 10), class: 'fig-outline' }, f.gOutline);
      gsap.set([frame.g, inner.g, outer, dash, hole], { opacity: 0 });
      /* a big rectangle */
      await c.wait(G.T.SHORT);
      G.Audio.sfx('draw', { dur: 1.15 });
      await B.draw(outer, 1.0);
      await Promise.all([B.pour(frame), B.pour(inner)]);
      await c.wait(G.T.BEAT);

      /* "A composite shape can also be made by removing one shape from another": the shape to
         take out is marked on "removing", lifts out on "one shape", and what is left lights on
         "another" */
      const cx = POX + 10 * PU, cy = POY - 7 * PU;
      const liftOut = async () => {
        G.Audio.sfx('lift');
        gsap.set(inner.stroke, { opacity: 1 });
        await G.to(inner.g, { y: -26, scale: 1.04, svgOrigin: `${cx} ${cy}`, duration: 0.5, ease: 'power2.out' });
        gsap.set(hole, { opacity: 1 });
        gsap.set(dash, { opacity: 0 });
        await G.to(inner.g, { y: -160, x: 160, scale: 0.6, opacity: 0, duration: 0.8, ease: 'power2.in' });
      };
      const jobs = [];
      await UI.say('defRemove', 'strip', {
        html: 'A <em>composite shape</em> can also be made by removing one shape from another.',
        at: [
          ['removing', () => jobs.push(trace(dash, 0.45))],
          ['one shape', () => jobs.push(loose(liftOut()))],
          ['another', () => G.go(frame.stroke, { opacity: 1, duration: 0.35, yoyo: true, repeat: 1 })],
        ],
      });
      await Promise.all(jobs);
      await c.wait(G.T.SHORT);
      /* "This is also a composite shape": its outline glows on "composite" */
      await UI.say('alsoComposite', 'top', { at: [['composite', () => {
        loose(G.outlineGlow({ outlineEl: hole, gTop: f.gTop }));
        loose(G.outlineGlow({ outlineEl: outer, gTop: f.gTop }));
      }]] });
      await c.wait(G.T.SHORT);
      await UI.next();
    },
  });

  /* ---------- Challenge 4 — rectangular path (pages 28–31) ---------- */
  SC.push({
    id: 'len4', title: 'Missing lengths', continuous: true,
    async run(c) {
      const f = G.buildFig(c.board, 'PATH', { u: PU, ox: POX, oy: POY });
      gsap.set(f.parts.lawn.g, { opacity: 0 });
      G.go(f.parts.lawn.g, { opacity: 1, duration: 0.6 });
      const d20 = f.dimH('t20', 0, 20, 14, -34, '20 m');
      const d14 = f.dimV('r14', 0, 14, 20, 40, '14 m');
      const pw = f.dimH('pw', 0, 2, 7, 0, '', { gold: true, ext: false });
      const pwl = f.label('pwl', -0.6, 7, '2 m', 'word-gold', 'end');
      const cap = f.label('cap', 10, -1.4, '2 m wide path all around', 'sm cap');
      cap.style.fill = COL.text2; cap.style.fontWeight = 500; cap.style.fontSize = '18px';
      const dIL = f.dimH('il', 2, 18, 2, -24, '', { ext: false });
      const dIW = f.dimV('iw', 2, 12, 18, -24, '', { ext: false });
      const all = [d20, d14, pw, pwl, cap, dIL, dIW];
      hide(...all);
      const bandsLR = [G.band(f, 0, 0, 2, 14), G.band(f, 18, 0, 2, 14)];
      const bandsTB = [G.band(f, 0, 12, 20, 2), G.band(f, 0, 0, 20, 2)];

      await c.wait(G.T.BEAT);
      await popDims(c, [d20, d14]);
      gsap.set([pw.g, pwl], { opacity: 1 });
      await Promise.all([B.pop(pw.g), B.pop(pwl)]);
      await c.wait(G.T.SHORT);
      await B.fadeIn(cap, 0.5);
      let blanks = Promise.resolve();
      await UI.say('findLengths', 'top', { at: [['missing', () => { blanks = loose(popDims(c, [dIL, dIW])); }]] });
      await blanks;

      /* 1. the length of the lawn */
      const q1 = UI.lengthBox({ x: dIL.ax, y: dIL.ay - 30, w: BW, options: ['18 m', '16 m', '22 m'], answer: '16 m', hints: ['hl4a'], hidden: true,
        onWrong: () => { B.lit(d20); G.go(bandsLR, { opacity: 1, duration: 0.3, yoyo: true, repeat: 3 }); } });
      only(all, [d20, d14, pw, pwl, cap, dIL]);
      await ask(q1, dIL, 'tapBox', 'glowing');
      /* why: "The path is 2 m wide on both sides. 20 − 2 − 2 = 16 m" */
      await UI.say('l4a', 'top', { at: [
        ['path', () => only(all, [d20, pw, pwl, dIL])],
        ['2', () => nod(pwl, 1.2)],
        ['both sides', () => G.go(bandsLR, { opacity: 1, duration: 0.4, stagger: 0.3 })],
        ['20', () => B.lit(d20)],
        ['minus 2', () => flash(bandsLR[0])],
        ['minus 2', () => flash(bandsLR[1])],
        ['16', () => nod(q1.el)],
      ] });
      await c.wait(G.T.BEAT);
      G.go(bandsLR, { opacity: 0, duration: 0.4 });
      unlit(d20);
      only(all, [d20, d14, pw, pwl, cap, dIL]);
      await c.wait(G.T.SHORT);

      /* 2. the width of the lawn. "Now find this length." */
      const pIW = G.boxAt(dIW, BW);
      pIW.y -= 34;   // a little up the arrow, clear of the first box
      const q2 = UI.lengthBox({ x: pIW.x, y: pIW.y, w: BW, options: ['12 m', '14 m', '10 m'], answer: '10 m', hints: ['hl4b'], hidden: true,
        onWrong: () => { B.lit(d14); G.go(bandsTB, { opacity: 1, duration: 0.3, yoyo: true, repeat: 3 }); } });
      await ask(q2, dIW, 'nextLen', 'this length');
      /* why: "Remove the path at the top and bottom. 14 − 2 − 2 = 10 m" */
      await UI.say('l4b', 'top', { at: [
        ['Remove', () => only(all, [d14, pw, pwl, dIW])],
        ['top', () => G.go(bandsTB[0], { opacity: 1, duration: 0.4 })],
        ['bottom', () => G.go(bandsTB[1], { opacity: 1, duration: 0.4 })],
        ['14', () => B.lit(d14)],
        ['minus 2', () => flash(bandsTB[0])],
        ['minus 2', () => flash(bandsTB[1])],
        ['10', () => nod(q2.el)],
      ] });
      await c.wait(G.T.BEAT);
      G.go(bandsTB, { opacity: 0, duration: 0.4 });
      unlit(d14);
      only(all);
      await UI.next();
    },
  });

  /* ---------- Challenge 5 — circular ring (pages 32–35) ---------- */
  SC.push({
    id: 'len5', title: 'Missing lengths',
    async run(c) {
      const u = 13, ox = 640, oy = 385;
      const f = G.buildFig(c.board, 'RING', { u, ox, oy, hidden: true });
      const ring = f.parts.ring, disc = f.parts.disc;
      const d28 = f.dimV('d28', -14, 14, -14, -40, '28 cm', { extFrom: 0 });
      const t4 = f.dimV('t4', -14, -10, 0, 0, '', { gold: true, ext: false });
      const t4l = f.label('t4l', 0, -15.7, '4 cm', 'word-gold');
      const rO = f.radius('R', 0, 0, 14, 30, COL.gold);
      const rI = f.radius('r', 0, 0, 10, 215, COL.ok, { dot: '#7FC8FF' });
      const all = [d28, t4, t4l, rO, rI];
      hide(...all);
      const diam = f.edge('diam', [[-14, 0], [14, 0]], COL.gold, 5);

      await c.wait(G.T.SHORT);
      await G.revealFig(f, 1.2);
      await c.wait(G.T.SHORT);
      await popDims(c, [d28]);
      gsap.set([t4.g, t4l], { opacity: 1 });
      await Promise.all([B.pop(t4.g), B.pop(t4l)]);
      let blanks = Promise.resolve();
      const drawBlanks = async () => {
        gsap.set(rO.g, { opacity: 1 }); await B.draw(rO.line, 0.45);
        await c.wait(G.T.SHORT);
        gsap.set(rI.g, { opacity: 1 }); await B.draw(rI.line, 0.45);
      };
      await UI.say('findLengths', 'top', { at: [['missing', () => { blanks = loose(drawBlanks()); }]] });
      await blanks;

      /* 1. the big radius */
      const q1 = UI.lengthBox({ x: 884, y: 262, w: BW, options: ['28 cm', '14 cm', '56 cm'], answer: '14 cm', hints: ['hl5a'], hidden: true,
        onWrong: () => { B.lit(d28); trace(diam, 0.5); } });
      only(all, [d28, t4, t4l, rO]);
      await ask(q1, rO, 'tapBox', 'glowing');
      /* why: "The radius is half the diameter. 28 ÷ 2 = 14 cm" */
      const mid = f.ticks('mid', [0, -0.6], [0, 0.6]);
      const hL = f.inLabel('hL', disc, -5, 1.6, '14 cm', 'word-gold');
      const hR = f.inLabel('hR', disc, 5, -1.7, '14 cm', 'word-gold');
      hide(mid, hL, hR);
      await UI.say('l5a', 'top', { at: [
        ['radius', () => nod(q1.el)],
        ['diameter', () => { only(all, [d28, rO]); B.lit(d28); trace(diam, 0.7); }],
        ['divided', () => { G.Audio.sfx('split'); B.pop(mid); B.pop(hL); B.pop(hR); }],
        ['14', () => nod(q1.el)],
      ] });
      await c.wait(G.T.BEAT);
      G.go([diam, mid, hL, hR], { opacity: 0, duration: 0.4 });
      unlit(d28);
      only(all);
      await c.wait(G.T.SHORT);

      /* 2. the small radius. "Now find this length." */
      const q2 = UI.lengthBox({ x: 636, y: 456, w: BW, options: ['10 cm', '18 cm', '24 cm'], answer: '10 cm', hints: ['hl5b'], hidden: true,
        onWrong: () => { loose(B.pulse(t4l)); } });
      await ask(q2, rI, 'nextLen', 'this length');
      /* why: along the big radius, 4 cm is ring and the rest is the small radius.
         "Take away the 4 cm ring. 14 − 4 = 10 cm" */
      const a = Math.PI / 6;
      const ringSeg = f.edge('rs', [[10 * Math.cos(a), 10 * Math.sin(a)], [14 * Math.cos(a), 14 * Math.sin(a)]], COL.gold, 7);
      const inSeg = f.edge('is', [[0, 0], [10 * Math.cos(a), 10 * Math.sin(a)]], COL.ok, 7);
      const rl = f.inLabel('rl', ring, 12 * Math.cos(a) - 0.4, 12 * Math.sin(a) + 1.5, '4', 'word-gold', { pad: 3 });
      const il = f.inLabel('il', disc, 5 * Math.cos(a) - 0.6, 5 * Math.sin(a) + 1.5, '10', '');
      il.style.fill = COL.ok;
      hide(rl, il);
      await UI.say('l5b', 'top', { at: [
        ['ring', () => { only(all, [t4, t4l, rO]); trace(ringSeg, 0.4); B.pop(rl); }],
        ['14', () => nod(q1.el)],
        ['minus 4', () => { nod(rl, 1.25); nod(t4l, 1.2); }],
        ['10', () => { trace(inSeg, 0.5); B.pop(il); nod(q2.el); }],
      ] });
      await c.wait(G.T.BEAT);
      only(all);
      await UI.next();
    },
  });
})();
