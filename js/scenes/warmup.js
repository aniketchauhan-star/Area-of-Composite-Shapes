/* Scenes: intro, warm-up (names, formulas, summary), joining two shapes. */
(function () {
  'use strict';
  const { UI, Beat: B, H, S, COL } = G;
  const SC = (G.SCENES = G.SCENES || []);

  /* ---------------- Intro (pages 2–3) ---------------- */
  SC.push({
    id: 'intro', title: 'Warm up',
    /* The lesson opens without the panel: Swifty jumps up onto the grass, waves and says hello
       from the bubble, says the next line, hops away, and the panel comes in (js/swifty.js).
       From the next scene on Swifty says everything from the heading. After Play the panel is
       gone at once, under the flash; coming Back to this screen, it fades away. */
    async run(c) {
      await UI.interlude([['heyThere', 'waving'], 'warmUp'], { instant: !c.jumped });
    },
  });

  /* ---------------- Warm-up (pages 4–10) ----------------
     One thing at a time, each as the voice speaks of it: the shapes are drawn one by one; the
     drop zones and the cards come in on the words that name them; in the summary one shape is
     lit at a time and each of its marks is drawn on its word ("Base", "height", "radius"...). */
  /* One grid for the whole activity: five equal columns 240 px apart, centred on the stage. Each
     column is one stack, all centred on its column: the shape, its name box, its formula box,
     and the cards. Rows (stage px, tops): the shapes sit centred in a 140 px cell whose foot is
     BASE; under it a 52 px band keeps the summary's labels ("base", "length") clear of the boxes;
     then each row of boxes or cards follows the one above it with the same 24 px gap. Every box
     and card is BOX_W wide and BOX_H high, so the gap between neighbours is 240 - 216 = 24 px. */
  const COLS = [160, 400, 640, 880, 1120];
  const CELL = 140, BASE = 380, GAP = 24, BOX_W = 216, BOX_H = 58;
  const ROW_NAME = BASE + 52;                     // the name boxes
  const ROW_FORMULA = ROW_NAME + BOX_H + GAP;     // the formula boxes; the name cards wait here first
  const ROW_TRAY = ROW_FORMULA + BOX_H + GAP;     // the formula cards wait here
  const MID = BASE - CELL / 2;                    // every shape's centre line
  const SHAPES = [
    { id: 'par', h: 130, name: 'Parallelogram', formula: 'base × height', vo: 'sumPar', d: (f) => f.poly([[-82, 0], [48, 0], [82, 130], [-48, 130]]) },
    { id: 'cir', h: 136, name: 'Circle', formula: 'π × radius²', vo: 'sumCircle', d: (f) => f.circle(0, 68, 68) },
    { id: 'tri', h: 140, name: 'Triangle', formula: '½ × base × height', vo: 'sumTri', d: (f) => f.poly([[-80, 0], [80, 0], [0, 140]]) },
    { id: 'sq', h: 140, name: 'Square', formula: 'side × side', vo: 'sumSquare', d: (f) => f.rect(-70, 0, 140, 140) },
    { id: 'rec', h: 115, name: 'Rectangle', formula: 'length × breadth', vo: 'sumRect', d: (f) => f.rect(-95, 0, 190, 115) },
  ];
  const NAME_ORDER = ['sq', 'tri', 'rec', 'cir', 'par'];
  const FORMULA_ORDER = ['sq', 'cir', 'par', 'rec', 'tri'];
  const byId = (id) => SHAPES.find((s) => s.id === id);

  /* The summary marks, per shape: [the word that draws them, make(fig, part)] (fig units = px,
     y up). Labels under a shape sit clear of it; labels written in a shape stay fully inside it. */
  const CY = COL.cyanH, GD = COL.gold;
  const SUMMARY = {
    par: [
      ['Base', (f) => [f.edge('b', [[-82, 0], [48, 0]], CY, 5), f.label('bl', -17, -28, 'base', 'sm word-cyan')]],
      ['height', (f, p) => [f.height('h', -48, 130, 0, GD, 1), f.inLabel('hl', p, -36, 70, 'height', 'sm word-gold', { anchor: 'start' })]],
    ],
    cir: [
      ['radius', (f, p) => [f.radius('r', 0, 68, 68, 0, GD), f.inLabel('rl', p, 26, 86, 'radius', 'sm word-gold')]],
    ],
    tri: [
      ['base', (f) => [f.edge('b', [[-80, 0], [80, 0]], CY, 5), f.label('bl', 0, -28, 'base', 'sm word-cyan')]],
      ['height', (f, p) => [f.height('h', 0, 140, 0, GD, 1), f.inLabel('hl', p, -7, 20, 'height', 'sm word-gold', { anchor: 'end' })]],
    ],
    sq: [
      ['Side', (f) => [f.edge('b', [[-70, 0], [70, 0]], CY, 5), f.label('bl', 0, -28, 'side', 'sm word-cyan')]],
      ['side', (f, p) => [f.edge('r', [[70, 0], [70, 140]], GD, 5), f.inLabel('rl', p, 58, 70, 'side', 'sm word-gold', { anchor: 'end' })]],
    ],
    rec: [
      ['Length', (f) => [f.edge('b', [[-95, 0], [95, 0]], CY, 5), f.label('bl', 0, -28, 'length', 'sm word-cyan')]],
      ['breadth', (f, p) => [f.edge('r', [[95, 0], [95, 115]], GD, 5), f.inLabel('rl', p, 83, 57, 'breadth', 'sm word-gold', { anchor: 'end' })]],
    ],
  };
  /* draw marks one after another: an edge is traced, a dotted line drawn, a label pops in */
  async function drawMarks(marks) {
    marks.forEach((m) => gsap.set(m.g || m, { opacity: 0 }));
    for (const m of marks) {
      const el = m.g || m;
      if (el.classList && el.classList.contains('hl-edge')) await B.showEdge(el, 0.4);
      else if (m.line) { gsap.set(el, { opacity: 1 }); await B.draw(m.line, 0.45); }
      else await B.pop(el);
    }
  }
  /* a promise that is let run on its own: a scene that ends while it runs is no error */
  const loose = (p) => { if (p && p.catch) p.catch(() => {}); return p; };

  SC.push({
    id: 'warmup', title: 'Shapes and areas',
    async run(c) {
      const figs = SHAPES.map((s, i) => {
        // centred in its cell, so all five share one centre line (a shorter shape is not left low)
        const f = new G.Fig(c.board, { u: 1, ox: COLS[i], oy: BASE - (CELL - s.h) / 2 });
        const p = f.part(s.id, s.d(f), 'blue');
        p.own = 'blue';
        f.outline(s.d(f));
        gsap.set([p.g, f.outlineEl], { opacity: 0 });
        return { s, f, p, i };
      });
      const fig = (id) => figs.find((x) => x.s.id === id);

      /* "Look at these shapes": from "these" the shapes are drawn one by one */
      const drawAll = async () => {
        for (const w of figs) {
          G.Audio.sfx('draw', { dur: 0.65 });
          G.goFrom(w.f.g, { scale: 0.92, svgOrigin: `${COLS[w.i]} ${MID}` }, { scale: 1, duration: 0.6, ease: 'power3.out' });
          await B.draw(w.f.outlineEl, 0.5);
          loose(B.pour(w.p, 0.4));
          await c.wait(120);
        }
      };
      let drawn = Promise.resolve();
      await UI.say('lookShapes', 'top', { at: [['these', () => { drawn = loose(drawAll()); }]] });
      await drawn;
      await c.wait(G.T.BEAT);

      /* "Each shape has a name": on "name" a drop zone opens under each shape */
      const zone = (i, y, w, h, accept) => {
        const x = COLS[i] - w / 2;
        const el = H('div', { class: 'zone', style: `left:${x}px;top:${y}px;width:${w}px;height:${h}px`, 'aria-label': 'Drop zone under ' + SHAPES[i].name }, UI.layer);
        return { el, x, y, w, h, accept };
      };
      const nameZones = SHAPES.map((s, i) => zone(i, ROW_NAME, BOX_W, BOX_H, s.id));
      gsap.set(nameZones.map((z) => z.el), { opacity: 0 });
      await UI.say('eachName', 'top', { at: [['name', () => G.go(nameZones.map((z) => z.el), { opacity: 1, duration: 0.4, stagger: 0.12, ease: 'power2.out' })]] });
      await c.wait(G.T.SHORT);

      /* Activity 1: "Drag each name to its shape": the name cards come up on "name" */
      const glowShape = (id) => {
        const w = fig(id);
        G.go(w.p.stroke, { opacity: 1, duration: 0.25, yoyo: true, repeat: 1 });
        G.goFrom(w.f.g, { scale: 1 }, { scale: 1.05, duration: 0.2, yoyo: true, repeat: 1, svgOrigin: `${COLS[w.i]} ${MID}` });
      };
      let m1 = null;
      const makeNames = () => {
        if (m1) return;
        m1 = UI.dragMatch({
          cards: NAME_ORDER.map((id) => ({ id, label: byId(id).name })),
          zones: nameZones, cardW: BOX_W, cardY: ROW_FORMULA + BOX_H / 2, cardXs: COLS, cls: 'name',
          onMatch: (z) => glowShape(z.accept),
        });
      };
      await UI.say('dragNames', 'top', { at: [['name', makeNames]] });
      makeNames();
      await m1.done;
      G.Audio.sfx('success');
      await UI.say('great', 'none');

      /* the names settle as captions. Activity 2: "Drag each area formula to its shape": the
         formula cards come up on "formula", their zones open on "shape" */
      m1.cards.forEach((k) => k.el.classList.add('caption'));
      const fZones = SHAPES.map((s, i) => zone(i, ROW_FORMULA, BOX_W, BOX_H, s.id));
      gsap.set(fZones.map((z) => z.el), { opacity: 0 });
      let m2 = null;
      const makeFormulas = () => {
        if (m2) return;
        m2 = UI.dragMatch({
          cards: FORMULA_ORDER.map((id) => ({ id, label: byId(id).formula, html: `<span class="lbl">Area =</span><span>${byId(id).formula}</span>` })),
          zones: fZones, cardW: BOX_W, cardY: ROW_TRAY + BOX_H / 2, cardXs: COLS, cls: 'formula',
          onMatch: (z) => glowShape(z.accept),
        });
      };
      const openZones = () => G.go(fZones.map((z) => z.el), { opacity: 1, duration: 0.4, stagger: 0.1, ease: 'power2.out' });
      await UI.say('dragFormulas', 'top', { at: [['formula', makeFormulas], ['shape', openZones]] });
      makeFormulas();
      await m2.done;
      G.Audio.sfx('success');
      await UI.say('excellent', 'none');
      await c.wait(G.T.SHORT);

      /* Summary: "Here is each shape, and its area." Then one shape at a time: it is lit as its
         name is said (the rest dim), and each mark is drawn on its word. */
      const names = m1.cards, formulas = m2.cards;
      await UI.say('shapeAreas', 'top', { at: [['area', () => {
        formulas.forEach((k) => k.el.classList.add('summary'));
        G.go(formulas.map((k) => k.el), { y: '-=4', duration: 0.3 });
      }]] });
      await c.wait(G.T.SHORT);
      const spot = (w) => {
        figs.forEach((x) => {
          G.go(x.f.g, { opacity: x === w ? 1 : 0.3, duration: 0.4 });
          G.go(x.p.stroke, { opacity: x === w ? 1 : 0, duration: 0.4 });
        });
        names.concat(formulas).forEach((k) => G.go(k.el, { opacity: k.id === w.s.id ? 1 : 0.35, duration: 0.4 }));
      };
      for (const id of ['par', 'cir', 'tri', 'sq', 'rec']) {
        const w = fig(id);
        const jobs = [];
        const at = [[w.s.name, () => spot(w)]].concat(SUMMARY[id].map(([word, make]) => [word, () => jobs.push(loose(drawMarks(make(w.f, w.p))))]));
        await UI.say(w.s.vo, 'none', { at });
        await Promise.all(jobs);
        await c.wait(G.T.BEAT);
      }
      figs.forEach((x) => { G.go(x.f.g, { opacity: 1, duration: 0.5 }); G.go(x.p.stroke, { opacity: 0, duration: 0.5 }); });
      G.go(names.concat(formulas).map((k) => k.el), { opacity: 1, duration: 0.5 });
      await c.wait(G.T.BEAT);
      /* "We have recalled the name and area of different shapes": the names, then the areas */
      const nod = (els) => G.go(els, { scale: 1.06, duration: 0.22, yoyo: true, repeat: 1, stagger: 0.08, ease: 'power2.out' });
      await UI.say('recalled', 'top', { at: [['name', () => nod(names.map((k) => k.el))], ['area', () => nod(formulas.map((k) => k.el))]] });
      await UI.next();
    },
  });

  /* ---------------- Composite by joining (pages 11–14) ---------------- */
  SC.push({
    id: 'compose', title: 'Composite shapes',
    async run(c) {
      await UI.interlude(['learnComposite']);

      const u = 26, OY = 460, SQX = 330, RX0 = 800, TX = SQX + 8 * u;
      const fs = new G.Fig(c.board, { u, ox: SQX, oy: OY });
      const ps = fs.part('sq', fs.rect(0, 0, 8, 8), 'blue'); fs.outline(fs.rect(0, 0, 8, 8));
      const fr = new G.Fig(c.board, { u, ox: RX0, oy: OY });
      const pr = fr.part('rc', fr.rect(0, 0, 10, 6), 'purple'); fr.outline(fr.rect(0, 0, 10, 6));
      [fs, fr].forEach((f) => gsap.set(f.outlineEl, { opacity: 0 }));
      gsap.set([ps.g, pr.g], { opacity: 0 });
      const eS = fs.edge('join', [[8, 0], [8, 8]], COL.gold, 6);
      const eR = fr.edge('join', [[0, 0], [0, 6]], COL.gold, 6);

      /* "Let's take a square and a rectangle": each is drawn as it is named */
      const drawIn = (f, p) => {
        G.Audio.sfx('draw', { dur: 0.75 });
        return loose(B.draw(f.outlineEl, 0.55).then(() => B.pour(p, 0.4)));
      };
      const shown = [];
      await UI.say('takeSqRect', 'top', { at: [['square', () => shown.push(drawIn(fs, ps))], ['rectangle', () => shown.push(drawIn(fr, pr))]] });
      await Promise.all(shown);
      await c.wait(G.T.BEAT);

      /* "Join them together": the two sides that will meet blink gold. The rectangle can be
         dragged from now on; it snaps magnetically when it comes close. */
      const grp = fr.g;
      grp.classList.add('drag-target');
      const tdx = TX - RX0, MAG = 90;
      let near = false, joined = false;
      const setNear = (v) => {
        if (v === near) return;
        near = v;
        gsap.to([eS, eR], { opacity: v ? 1 : 0, duration: 0.2, overwrite: true });
        if (v) G.Audio.sfx('pick');
      };
      const rectAt = () => ({ x: gsap.getProperty(grp, 'x') + RX0 + 130, y: gsap.getProperty(grp, 'y') + OY - 78 });
      const showDrag = () => { const p = rectAt(); G.Hand.drag(p.x, p.y, p.x - 200, p.y); };
      const dragged = G.Flow.guard(new Promise((resolve) => {
        let dragging = false, s0, b0;
        const finish = () => {
          joined = true;
          grp.removeEventListener('pointerdown', down);
          grp.classList.remove('drag-target');
          G.Idle.disarm();
          resolve();
        };
        const down = (e) => {
          e.preventDefault();
          G.Audio.init();
          dragging = true;
          s0 = G.toWorld(e.clientX, e.clientY);
          b0 = { x: gsap.getProperty(grp, 'x'), y: gsap.getProperty(grp, 'y') };
          gsap.to(pr.stroke, { opacity: 1, duration: 0.2 });
          G.Audio.sfx('pick');
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
          window.addEventListener('pointercancel', up);
        };
        const move = (e) => {
          if (!dragging) return;
          const p = G.toWorld(e.clientX, e.clientY);
          let nx = b0.x + p.x - s0.x, ny = b0.y + p.y - s0.y;
          nx = Math.max(-RX0 + 20, Math.min(1280 - RX0 - 280, nx));
          ny = Math.max(-OY + 200, Math.min(700 - OY, ny));
          const d = Math.hypot(nx - tdx, ny);
          setNear(d < MAG);
          if (d < MAG) { const k = 0.45 * (1 - d / MAG); nx += (tdx - nx) * k; ny += (0 - ny) * k; }
          gsap.set(grp, { x: nx, y: ny });
        };
        const up = () => {
          dragging = false;
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up);
          gsap.to(pr.stroke, { opacity: 0, duration: 0.2 });
          if (near) finish();
          else if (Math.abs(gsap.getProperty(grp, 'x')) > 30) { if (UI.feedback) UI.feedback('closer'); else UI.say('closer', 'sub'); }
        };
        grp.addEventListener('pointerdown', down);
        G.Flow.onEnd(() => { grp.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); });
        G.Idle.arm(showDrag);
        if (G.auto) setTimeout(() => { near = true; finish(); }, 1800);
      }));
      const blink = () => G.goFrom([eS, eR], { opacity: 0 }, { opacity: 1, duration: 0.3, yoyo: true, repeat: 3, ease: 'power1.inOut' });
      await Promise.race([dragged, UI.say('joinThem', 'top', { at: [['together', blink]] })]);
      /* "Drag the purple rectangle to the square": the rectangle lights on "purple rectangle",
         and on "square" the hand shows the move */
      if (!joined) {
        const lightRect = () => G.go(pr.stroke, { opacity: 1, duration: 0.3, yoyo: true, repeat: 1 });
        loose(UI.say('joinHint', 'top', { at: [['purple rectangle', lightRect], ['square', () => { if (!joined) showDrag(); }]] }));
      }
      await dragged;

      /* Fusion: magnetic snap, edges flash, the divide fades, the outline unifies */
      G.Hand.hide();
      gsap.to([eS, eR], { opacity: 1, duration: 0.15, overwrite: true });
      await G.to(grp, { x: tdx, y: 0, duration: 0.32, ease: 'back.out(1.6)' });
      G.Audio.sfx('fuse');
      const L = G.buildFig(c.board, 'L1', { u, ox: SQX, oy: OY, unified: false });
      L.parts.rc.fill.setAttribute('fill', G.INK.purple.fill);
      L.parts.rc.color = 'purple';
      const seam = L.line([8, 0], [8, 6], 'fig-outline');
      const seamGold = L.edge('seam', [[8, 0], [8, 6]], COL.gold, 6);
      gsap.set(seamGold, { opacity: 1 });
      fs.g.remove(); fr.g.remove();
      G.go(L.g, { scale: 1.015, svgOrigin: `${SQX + 9 * u} ${OY - 4 * u}`, duration: 0.18, yoyo: true, repeat: 1 });
      await c.wait(250);
      await Promise.all([
        G.to([seam, seamGold], { opacity: 0, duration: 0.6 }),
        B.tint(L.parts.rc, 'blue', 0.6),
      ]);
      await c.wait(G.T.SHORT);
      /* the joined shape glides to the centre */
      G.Audio.sfx('whoosh');
      await G.to(L.g, { x: 406 - SQX, duration: 0.8, ease: 'power2.inOut' });
      await c.wait(G.T.SHORT);

      /* "This is a composite shape": its outline glows on "composite" */
      await UI.say('thisComposite', 'top', { at: [['composite', () => loose(G.outlineGlow(L))]] });
      await c.wait(G.T.BEAT);
      /* "...made by joining two or more simple shapes": on "simple shapes" the two shapes show
         again in their own colours, with the line where they were joined */
      await UI.say('defJoin', 'strip', {
        html: 'A <em>composite shape</em> is a shape made by joining two or more simple shapes.',
        at: [['simple shapes', () => loose(G.splitColours(L))]],
      });
      await UI.next();
    },
  });
})();
