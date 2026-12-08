/* Scenes: laser cutting (61–64), area in two ways (65–71), final challenge (72), completion.
   One thing at a time, each on its words: the glowing points come in as the voice names them,
   the hand shows the cut on "another", each piece is named inside it as its name is said, and
   every sum is written out piece by piece as it is said. */
(function () {
  'use strict';
  const { UI, Beat: B, H, S, COL } = G;
  const SC = G.SCENES;

  /* a promise that is let run on its own: a scene that ends while it runs is no error */
  const loose = (p) => { if (p && p.catch) p.catch(() => {}); return p; };
  /* a part lights up for a moment: its fill brightens, and its rim flashes if it is off */
  const glowPart = (p) => {
    const op = parseFloat(p.fill.getAttribute('fill-opacity')) || 0.55;
    if ((parseFloat(gsap.getProperty(p.stroke, 'opacity')) || 0) < 0.5) G.go(p.stroke, { opacity: 1, duration: 0.3, yoyo: true, repeat: 1 });
    return G.go(p.fill, { attr: { 'fill-opacity': Math.min(0.95, op + 0.3) }, duration: 0.3, yoyo: true, repeat: 1 });
  };
  /* marks come in one at a time */
  async function popAll(c, items) {
    for (const d of items) { gsap.set(d.g || d, { opacity: 1 }); await B.pop(d.g || d, 0.3); await c.wait(G.T.SHORT); }
  }
  /* A line of working, written out as it is said. pieces: [html, word, beat?] in the order they
     are said: each piece comes in on its word (and its beat starts then). label: [html, word|null,
     beat?], a small caption above the line, on its own word or (null) with the first piece.
     Returns { el, at }: pass `at` to UI.say. */
  function spoken(cls, style, label, pieces) {
    const el = H('div', { class: cls, style }, UI.layer,
      (label ? `<span class="k">${label[0]}</span>` : '') + pieces.map(([h]) => `<span class="s" style="display:inline-block">${h}</span>`).join(''));
    const k = el.querySelector('.k'), ss = el.querySelectorAll('.s');
    if (k) gsap.set(k, { opacity: 0 });
    gsap.set(ss, { opacity: 0 });
    const inS = (e) => G.goFrom(e, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: 'back.out(2)' });
    const at = [];
    if (label && label[1]) at.push([label[1], () => { inS(k); if (label[2]) label[2](); }]);
    pieces.forEach(([, word, beat], i) => at.push([word, () => {
      if (i === 0 && label && !label[1]) inS(k);
      inS(ss[i]);
      if (beat) beat();
    }]));
    return { el, at };
  }

  /* ---------- L-shape pieces for each cut (units) ---------- */
  const PIECES = {
    h: [ // cut across: rectangle + square
      { id: 'rc', rect: [0, 0, 15, 6], color: 'purple', name: 'Rectangle', move: [0, 0], lab: [7.5, 3] },
      { id: 'sq', rect: [9, 6, 6, 6], color: 'blue', name: 'Square', move: [0, -16], lab: [12, 9] },
    ],
    v: [ // cut down: two rectangles
      { id: 'r1', rect: [0, 0, 9, 6], color: 'purple', name: 'Rectangle', move: [-16, 0], lab: [4.5, 3] },
      { id: 'r2', rect: [9, 0, 6, 12], color: 'blue', name: 'Rectangle', move: [0, 0], lab: [12, 6] },
    ],
  };

  /* ---------------- Laser cutting (pages 61–64) ---------------- */
  SC.push({
    id: 'laser', title: 'Cut the shape',
    async run(c) {
      const u = 28, ox = 640 - 7.5 * u, oy = 560;
      const f = G.buildFig(c.board, 'LCUT', { u, ox, oy, hidden: true });
      const d6t = f.dimH('t6', 9, 15, 12, -32, '6 cm'), d6l = f.dimV('l6', 0, 6, 0, -38, '6 cm'), d15 = f.dimH('b15', 0, 15, 0, 38, '15 cm');
      [d6t, d6l, d15].forEach((d) => gsap.set(d.g, { opacity: 0 }));
      /* "Look at this composite shape": it is drawn from "this"; then its lengths, one by one */
      await c.wait(G.T.SHORT);
      let drawn = Promise.resolve();
      await UI.say('lookShape', 'top', { at: [['this', () => { drawn = loose(G.revealFig(f, 1.1)); }]] });
      await drawn;
      await c.wait(G.T.SHORT);
      await popAll(c, [d6t, d6l, d15]);

      /* glowing points (they come in on "glowing points") */
      const PTS = { corner: [9, 6], right: [15, 6], bottom: [9, 0] };
      const gPts = S('g', { class: 'points' }, f.gTop);
      const laser = S('line', { class: 'laser', opacity: 0 }, f.gTop);
      gPts.parentNode.insertBefore(laser, gPts);
      const pts = {};
      Object.entries(PTS).forEach(([k, [x, y]]) => {
        const g = S('g', { class: 'cut-point pulse tap-target', role: 'button', tabindex: 0, 'aria-label': 'Cutting point ' + k }, gPts);
        S('circle', { cx: f.X(x), cy: f.Y(y), r: 26, fill: 'transparent' }, g);
        S('circle', { cx: f.X(x), cy: f.Y(y), r: 17, class: 'halo' }, g);
        S('circle', { cx: f.X(x), cy: f.Y(y), r: 8, class: 'core' }, g);
        pts[k] = { k, g, x: f.X(x), y: f.Y(y) };
      });
      gsap.set(gPts.children, { opacity: 0 });
      const showPoints = () => G.goFrom(gPts.children, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, transformOrigin: '50% 50%', duration: 0.45, stagger: 0.18, ease: 'back.out(2)' });
      const VALID = { 'corner-right': 'h', 'right-corner': 'h', 'corner-bottom': 'v', 'bottom-corner': 'v' };
      /* the hand shows a cut: from the inner corner to the right (h) or down (v) */
      const showCut = (want) => {
        const a = pts.corner, b = want === 'v' ? pts.bottom : pts.right;
        const A2 = G.worldToStage(a.x, a.y), B2 = G.worldToStage(b.x, b.y);
        G.Hand.drag(A2.x, A2.y, B2.x, B2.y);
      };

      /* one cut: resolves 'h' or 'v' */
      const getCut = (want) => G.Flow.guard(new Promise((resolve) => {
        let from = null, dragging = false, moved = false, snap = null, sel = null;
        const nearest = (p, not) => {
          let b = null, bd = 34;
          Object.values(pts).forEach((q) => { if (q === not) return; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; b = q; } });
          return b;
        };
        const hot = (q, on) => q && q.g.classList.toggle('hot', on);
        const showLaser = (a, x, y) => { gsap.set(laser, { attr: { x1: a.x, y1: a.y, x2: x, y2: y }, opacity: 1 }); };
        const tryPair = (a, b) => {
          Object.values(pts).forEach((q) => hot(q, false));
          const kind = VALID[a.k + '-' + b.k];
          if (kind) {
            cleanup();
            resolve({ kind, a, b });
          } else {
            gsap.set(laser, { attr: { x1: a.x, y1: a.y, x2: b.x, y2: b.y }, opacity: 1, stroke: COL.bad });
            gsap.to(laser, { opacity: 0, duration: 0.5, delay: 0.25, onComplete: () => gsap.set(laser, { stroke: '' }) });
            UI.wrong('badCut');
          }
        };
        const down = (q) => (e) => {
          e.preventDefault(); e.stopPropagation();
          G.Audio.init();
          if (sel && sel !== q) { const a = sel; sel = null; tryPair(a, q); return; }
          from = q; dragging = true; moved = false; snap = null;
          hot(q, true);
          G.Audio.sfx('pick');
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
          window.addEventListener('pointercancel', up);
        };
        const move = (e) => {
          if (!dragging) return;
          const p = G.toWorld(e.clientX, e.clientY);
          if (Math.hypot(p.x - from.x, p.y - from.y) > 8) moved = true;
          if (!moved) return;
          const n = nearest(p, from);
          if (n !== snap) { hot(snap, false); snap = n; hot(n, true); if (n) G.Audio.sfx('tap'); }
          showLaser(from, n ? n.x : p.x, n ? n.y : p.y);
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up);
          dragging = false;
          if (!moved) { sel = from; return; } // tap: wait for a second point
          hot(from, false);
          if (snap) tryPair(from, snap);
          else gsap.to(laser, { opacity: 0, duration: 0.25 });
          snap = null;
        };
        const handlers = Object.values(pts).map((q) => {
          const h = down(q);
          const k = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (sel && sel !== q) { const a = sel; sel = null; tryPair(a, q); } else { sel = q; hot(q, true); } } };
          q.g.addEventListener('pointerdown', h);
          q.g.addEventListener('keydown', k);
          return [q, h, k];
        });
        function cleanup() {
          handlers.forEach(([q, h, k]) => { q.g.removeEventListener('pointerdown', h); q.g.removeEventListener('keydown', k); });
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          G.Idle.disarm();
        }
        G.Flow.onEnd(cleanup);
        G.Idle.arm(() => showCut(want));
        if (G.auto) setTimeout(() => { cleanup(); resolve({ kind: want || 'h', a: pts.corner, b: want === 'v' ? pts.bottom : pts.right }); }, 2600);
      }));

      /* the cut, then the pieces part; each is named (inside it) as the voice names it */
      const doCut = async ({ kind, a, b }) => {
        G.Audio.sfx('laser');
        gsap.set(laser, { attr: { x1: a.x, y1: a.y, x2: a.x, y2: a.y }, opacity: 1 });
        const spark = S('circle', { cx: a.x, cy: a.y, r: 7, fill: '#FFFFFF', filter: 'url(#laserGlow)' }, f.gTop);
        await Promise.all([
          G.to(laser, { attr: { x2: b.x, y2: b.y }, duration: 0.8, ease: 'power1.inOut' }),
          G.to(spark, { attr: { cx: b.x, cy: b.y }, duration: 0.8, ease: 'power1.inOut' }),
        ]);
        spark.remove();
        const cut = S('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'cut-line' }, f.gLines);
        gsap.to(laser, { opacity: 0, duration: 0.3 });
        G.go(gPts, { opacity: 0, duration: 0.3 });
        /* replace the whole by its pieces, then part them slightly */
        const pf = new G.Fig(c.board, { u, ox, oy });
        c.board.insertBefore(pf.g, f.g.nextSibling);
        const pieces = PIECES[kind].map((pc) => {
          const p = pf.part(pc.id, pf.rect(...pc.rect), 'blue');
          S('path', { d: pf.rect(...pc.rect), class: 'fig-outline' }, p.g);
          const t = pf.inLabel('n' + pc.id, p, pc.lab[0], pc.lab[1], pc.name, 'name', { into: true });
          gsap.set(t, { opacity: 0 });
          return { pc, p, t };
        });
        gsap.set([f.parts.whole.g, f.outlineEl], { opacity: 0 });
        G.Audio.sfx('split');
        /* a piece's own length mark moves out with it */
        const marks = (pc) => (pc.id === 'sq' ? [d6t.g] : pc.id === 'r1' ? [d6l.g] : []);
        await Promise.all(pieces.map(({ pc, p }) => Promise.all([
          G.to([p.g, ...marks(pc)], { x: pc.move[0], y: pc.move[1], duration: 0.7, ease: 'power3.out' }),
          B.tint(p, pc.color, 0.6),
        ])));
        G.go(cut, { opacity: 0, duration: 0.3 });
        const name = (x) => () => { glowPart(x.p); B.pop(x.t); };
        if (kind === 'h') await UI.say('cutRS', 'top', { at: [['rectangle', name(pieces[0])], ['square', name(pieces[1])]] });
        else await UI.say('cutRR', 'top', { at: [['two', name(pieces[0])], ['rectangles', name(pieces[1])]] });
        await c.wait(G.T.LOOK);
        return { pf, pieces, cut };
      };
      const rejoin = async ({ pf, pieces, cut }) => {
        G.go(pieces.map((x) => x.t), { opacity: 0, duration: 0.25 });
        await Promise.all([
          G.to([d6t.g, d6l.g], { x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }),
          ...pieces.map(({ p }) => Promise.all([G.to(p.g, { x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }), B.tint(p, 'blue', 0.5)])),
        ]);
        G.Audio.sfx('fuse');
        gsap.set([f.parts.whole.g, f.outlineEl], { opacity: 1 });
        pf.g.remove(); cut.remove();
        await G.to(gPts, { opacity: 1, duration: 0.3 });
      };

      /* "Join two glowing points to cut the shape." Then, unless the child has cut already,
         "Drag from one glowing point to another.", the hand showing it on "another" (unless the
         child has a point in hand already) */
      let cutting = false, touched = false;
      gPts.addEventListener('pointerdown', () => { touched = true; }, true);
      const first = loose(getCut().then((r) => { cutting = true; return r; }));
      loose((async () => {
        const still = await UI.say('joinPoints', 'top', { at: [['glowing points', showPoints]] });
        if (still && !cutting) await UI.say('cutHint', 'top', { at: [['another', () => { if (!cutting && !touched) showCut('h'); }]] });
      })());
      const cut1 = await first;
      const r1 = await doCut(cut1);
      await rejoin(r1);
      await c.wait(G.T.SHORT);

      /* "Now try the other cut." (and how, once more) */
      const other = cut1.kind === 'h' ? 'v' : 'h';
      const still = await UI.say('tryOther', 'top');
      touched = false;
      const second = loose((async () => {
        let s = await getCut(other);
        while (s.kind === cut1.kind) {
          gsap.to(laser, { opacity: 0, duration: 0.3 });
          loose(UI.say('tryOther', 'top'));
          s = await getCut(other);
        }
        return s;
      })());
      if (still) loose(UI.say('cutHint', 'top', { at: [['another', () => { if (!touched) showCut(other); }]] }));
      await doCut(await second);
      await UI.next();
    },
  });

  /* ---------------- Area in two ways (pages 65–71) ---------------- */
  SC.push({
    id: 'twoWays', title: 'Two ways',
    async run(c) {
      /* each way: the L on top, its rows under it (the menus drop down below them), the total */
      const u = 15, oy = 366, ROW0 = 436, ROWH = 58, TOTAL = 556;
      const mk = (cx, list, cutPts) => {
        const f = new G.Fig(c.board, { u, ox: cx - 7.5 * u, oy });
        list.forEach((pc) => { const p = f.part(pc.id, f.rect(...pc.rect), 'blue'); p.own = pc.color; p.name = pc.label; });
        f.outline(f.poly([[0, 0], [15, 0], [15, 12], [9, 12], [9, 6], [0, 6]]));
        f.cut = f.line(cutPts[0], cutPts[1], 'cut-line');
        return f;
      };
      const L = mk(320, [
        { id: 'sq', rect: [9, 6, 6, 6], color: 'blue', label: 'Square' },
        { id: 'rc', rect: [0, 0, 15, 6], color: 'purple', label: 'Rectangle' },
      ], [[9, 6], [15, 6]]);
      const R = mk(960, [
        { id: 'r1', rect: [0, 0, 9, 6], color: 'purple', label: 'Rectangle 1' },
        { id: 'r2', rect: [9, 0, 6, 12], color: 'blue', label: 'Rectangle 2' },
      ], [[9, 0], [9, 6]]);
      L.dimH('t6', 9, 15, 12, -22, '6 cm'); L.dimV('l6', 0, 6, 0, -28, '6 cm'); L.dimH('b15', 0, 15, 0, 26, '15 cm');
      R.dimV('l6', 0, 6, 0, -28, '6 cm'); R.dimH('b9', 0, 9, 0, 26, '9 cm'); R.dimH('b6', 9, 15, 0, 26, '6 cm'); R.dimV('r12', 0, 12, 15, 28, '12 cm', { ext2: 9 });

      /* Tap any piece, at any time: it swells a little from its own centre, its rim glows, and it
         springs back to exactly where it was. With it, the side lengths that give its area light
         gold, so the piece is seen with its own length and width (area = length × width). While a
         piece's question is open, its lengths stay lit (held) until it is answered. */
      const SIDES = { sq: [L.dims.t6], rc: [L.dims.b15, L.dims.l6], r1: [R.dims.b9, R.dims.l6], r2: [R.dims.b6, R.dims.r12] };
      const held = new Set();
      const litSides = (p, on) => SIDES[p.id].forEach((d) => B.lit(d, on || held.has(d)));
      const holdSides = (p, on) => { SIDES[p.id].forEach((d) => (on ? held.add(d) : held.delete(d))); litSides(p, on); };
      const tl = new Map();     // piece -> its running pulse
      const NAMES = { sq: 'Square, 6 cm by 6 cm', rc: 'Rectangle, 15 cm by 6 cm', r1: 'Rectangle 1, 9 cm by 6 cm', r2: 'Rectangle 2, 6 cm by 12 cm' };
      const restack = (f) => { if (![...tl.keys()].some((q) => f.parts[q.id] === q)) Object.values(f.parts).forEach((q) => f.gParts.appendChild(q.g)); };
      const pulseShape = (f, p) => {
        if (tl.has(p)) tl.get(p).kill();
        f.gParts.appendChild(p.g);                // on top while it swells, so no neighbour cuts it
        p.halo.setAttribute('stroke', G.INK[p.color].ink);
        litSides(p, true);
        const t = gsap.timeline({ onComplete: () => {
          gsap.set(p.g, { clearProps: 'transform' }); // exactly back where it started
          tl.delete(p); restack(f);                   // and back in its own layer
          litSides(p, false);
        } });
        t.set(p.g, { scale: 1, svgOrigin: p.c })
          .fromTo(p.halo, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: 'power2.out' }, 0)
          .to(p.halo, { opacity: 0, duration: 0.45, ease: 'power2.in' }, 0.55);
        if (!G.reduced) t.to(p.g, { scale: 1.06, duration: 0.16, ease: 'power2.out' }, 0)
          .to(p.g, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.55)' }, 0.16);
        t.to({}, { duration: 0.4 }, 0.6);            // the lengths stay lit a moment after
        tl.set(p, t);
      };
      [L, R].forEach((f) => Object.values(f.parts).forEach((p) => {
        const bb = p.fill.getBBox();
        p.c = `${bb.x + bb.width / 2} ${bb.y + bb.height / 2}`;
        p.halo = S('path', { d: p.d, fill: 'none', 'stroke-width': 5, 'stroke-linejoin': 'round', filter: 'url(#glow)', opacity: 0, 'pointer-events': 'none' }, p.g);
        p.g.classList.add('tappable');
        p.g.setAttribute('role', 'button'); p.g.setAttribute('tabindex', '0'); p.g.setAttribute('aria-label', NAMES[p.id]);
        p.g.addEventListener('click', () => pulseShape(f, p));
        p.g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.g.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
      }));
      G.Flow.onEnd(() => tl.forEach((t) => t.kill()));
      const tL = H('div', { class: 'ws-title on', style: 'left:60px' }, UI.layer, 'Cut across');
      const tR = H('div', { class: 'ws-title', style: 'left:700px' }, UI.layer, 'Cut down');
      const div = H('div', { class: 'ws-div passive' }, UI.layer);
      gsap.set([L.g, R.g, tL, tR, div], { opacity: 0 });

      /* "Find the area in two ways": the first way comes in on "two", the second on "ways" */
      const inL = () => {
        G.go(div, { opacity: 1, duration: 0.4 });
        G.Audio.sfx('whoosh');
        G.goFrom([L.g, tL], { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.8, ease: 'power3.out' });
      };
      const inR = () => G.goFrom([R.g, tR], { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.8, ease: 'power3.out' });
      await UI.say('twoWays', 'top', { at: [['two', inL], ['ways', inR]] });
      await c.wait(G.T.BEAT);
      G.go(R.g, { opacity: 0.4, duration: 0.4 });

      const QS = {
        sq: { opts: ['24 cm²', '36 cm²', '12 cm²'], ans: '36 cm²', vo: 'qSquare', word: 'square', hint: 'hSquare', calc: '6 × 6' },
        rc: { opts: ['42 cm²', '21 cm²', '90 cm²'], ans: '90 cm²', vo: 'qRect', word: 'rectangle', hint: 'hRect', calc: '15 × 6' },
        r1: { opts: ['30 cm²', '15 cm²', '54 cm²'], ans: '54 cm²', vo: 'qRect1', word: 'rectangle 1', hint: 'hRect', calc: '9 × 6' },
        r2: { opts: ['72 cm²', '36 cm²', '18 cm²'], ans: '72 cm²', vo: 'qRect2', word: 'rectangle 2', hint: 'hRect', calc: '6 × 12' },
      };
      /* one way: "Tap a shape to find its area" (the pieces start to glow on "shape"); the piece
         tapped lights, its question is asked, then its row comes in; last, the total is written
         out as it is said */
      const method = async (f, x0, totalKey, sum) => {
        const done = [];
        const parts = Object.values(f.parts);
        let waiting = false;   // a tap is awaited (a late cue must not light the pieces again)
        const glow = () => { if (waiting) parts.forEach((p) => { if (!done.includes(p)) p.g.classList.add('tap-target'); }); };
        for (let n = 0; n < parts.length; n++) {
          waiting = true;
          const tapped = G.Flow.guard(new Promise((res) => {
            const hs = parts.filter((q) => !done.includes(q)).map((q) => {
              const h = () => { hs.forEach(([qq, hh]) => qq.g.removeEventListener('click', hh)); G.Idle.disarm(); res(q); };
              q.g.addEventListener('click', h);
              return [q, h];
            });
            G.Flow.onEnd(() => hs.forEach(([qq, hh]) => qq.g.removeEventListener('click', hh)));
            const t = parts.find((q) => !done.includes(q));
            G.Idle.arm(() => { const bb = t.g.getBBox(); const s = G.worldToStage(bb.x + bb.width / 2, bb.y + bb.height / 2); G.Hand.tap(s.x, s.y); });
            if (G.auto) setTimeout(() => res(t), 1600);
          }));
          if (n === 0) loose(UI.say('tapShape', 'top', { at: [['shape', glow]] }));
          else glow();
          const p = await tapped;
          waiting = false;
          parts.forEach((q) => q.g.classList.remove('tap-target'));
          holdSides(p, true);   // its length and width stay gold while its area is asked
          await Promise.all([B.focus(f, [p.id], 0.25), B.tint(p, p.own, 0.4)]);
          const q = QS[p.id];
          await UI.say(q.vo, 'top', { at: [[q.word, () => glowPart(p)]] });
          const y = ROW0 + n * ROWH;
          const lbl = H('div', { class: 'small-row-lbl', style: `left:${x0}px;top:${y + 12}px` }, UI.layer, `<span class="${p.own === 'blue' ? 'c-blue' : 'c-purple'}">${p.name}</span>`);
          G.goFrom(lbl, { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.3 });
          const dd = UI.dropdown({ parent: UI.layer, x: x0 + 140, y, w: 160, h: 46, options: q.opts, answer: q.ans, hints: [q.hint] });
          gsap.from(dd.el, { opacity: 0, x: -10, duration: 0.3, clearProps: 'opacity,x' });
          await c.wait(G.T.SHORT);
          await dd.activate();
          const calc = H('div', { class: 'small-row-lbl', style: `left:${x0 + 312}px;top:${y + 12}px;color:#A9C4E4;font-family:Inter,sans-serif;font-weight:600` }, UI.layer, '= ' + q.calc);
          await G.fromTo(calc, { opacity: 0, x: -8 }, { opacity: 1, x: 0, duration: 0.3 });
          holdSides(p, false);  // the working "= l × w" is written; the lengths rest again
          done.push(p);
          await B.unfocus(f);
          await c.wait(G.T.SHORT);
        }
        const tot = spoken('total', `left:${x0}px;top:${TOTAL}px`, null, sum);
        await UI.say(totalKey, 'top', { at: tot.at });
        return tot.el;
      };
      /* Total = a + b = 126 cm², each part on its word */
      const sumOf = (a, b) => [['Total&nbsp;=&nbsp;' + a, a], ['&nbsp;+&nbsp;', 'plus'], [b, b], ['&nbsp;=&nbsp;', 'equals'],
        ['<span class="res">126 cm²</span>', '126', () => G.Audio.sfx('correct')]];
      const totL = await method(L, 60, 't126a', sumOf('36', '90'));
      await c.wait(G.T.BEAT);
      tR.classList.add('on'); tL.classList.remove('on');
      G.go(R.g, { opacity: 1, duration: 0.4 });
      G.go(L.g, { opacity: 0.6, duration: 0.4 });
      const totR = await method(R, 700, 't126b', sumOf('54', '72'));
      await c.wait(G.T.SHORT);

      /* "Both ways give the same area!": both totals glow on "Both ways", the = comes in on
         "same", and on "area" both shapes become whole again */
      G.go(L.g, { opacity: 1, duration: 0.4 });
      tL.classList.add('on');
      const eqs = H('div', { class: 'bigeq', style: `top:${TOTAL - 14}px` }, UI.layer, '=');
      const whole = () => {
        [L, R].forEach((f) => {
          G.go(f.cut, { opacity: 0, duration: 0.5 });
          Object.values(f.parts).forEach((p) => loose(B.tint(p, 'blue', 0.5)));
          loose(G.outlineGlow(f));
        });
      };
      await UI.say('bothSame', 'top', { at: [
        ['Both ways', () => { totL.classList.add('glow'); totR.classList.add('glow'); }],
        ['same', () => {
          G.Audio.sfx('equal');
          [totL, totR].forEach((t) => t.querySelector('.res').classList.add('c-ok'));
          G.goFrom(eqs, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(2)' });
        }],
        ['area', whole],
      ] });
      await c.wait(G.T.LOOK);
      await UI.next();
    },
  });

  /* ---------------- Final challenge (page 72) ---------------- */
  SC.push({
    id: 'final', title: 'Final challenge',
    async run(c) {
      const u = 20, f = G.buildFig(c.board, 'FINAL', { u, ox: 384 - 9 * u, oy: 572, hidden: true });
      const { semi, par } = f.parts;
      const h = f.height('h', 5.5, 10, 0, COL.gold, 1);
      const hl = f.inLabel('hl', par, 6.1, 5, '10 cm', 'word-gold', { anchor: 'start' });
      const d14 = f.dimH('b14', 0, 14, 0, 34, '14 cm');
      const top = f.edge('top', [[4, 10], [18, 10]], COL.gold, 6);
      gsap.set([h.g, hl, d14.g], { opacity: 0 });
      /* "Find the area of this composite shape": it is drawn from "this"; then its lengths */
      await c.wait(G.T.SHORT);
      let drawn = Promise.resolve();
      await UI.say('findArea', 'top', { at: [['this', () => { drawn = loose(G.revealFig(f, 1.3)); }]] });
      await drawn;
      await c.wait(G.T.SHORT);
      gsap.set(h.g, { opacity: 1 }); await B.draw(h.line, 0.4); await B.pop(hl);
      await c.wait(G.T.SHORT);
      gsap.set(d14.g, { opacity: 1 }); await B.pop(d14.g);
      await c.wait(G.T.BEAT);

      /* "The top of the parallelogram is the diameter of the semicircle. Use pi = 22/7": the top
         edge is traced on "top", it lights again on "diameter", the semicircle glows on
         "semicircle", and the note comes in on "Use" */
      const note = H('div', { class: 'work', style: 'top:212px;font:600 19px Inter,sans-serif;color:#A9C4E4' }, UI.layer, 'Use <b style="color:#FFBE45">π = 22/7</b>');
      gsap.set(note, { opacity: 0 });
      await UI.say('finalNote', 'top', { at: [
        ['top', () => { gsap.set(top, { opacity: 1 }); loose(B.draw(top, 0.6)); }],
        ['diameter', () => G.goFrom(top, { opacity: 1 }, { opacity: 0.35, duration: 0.25, yoyo: true, repeat: 1 })],
        ['semicircle', () => glowPart(semi)],
        ['Use', () => G.goFrom(note, { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' })],
      ] });
      await c.wait(G.T.SHORT);
      const ask = H('div', { class: 'work', style: 'top:262px;font:500 23px Inter,sans-serif' }, UI.layer, 'The area of the shape is');
      await G.fromTo(ask, { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' });
      const ch = UI.bigChoices({ x: 800, y: 310, options: ['294 cm²', '217 cm²', '147 cm²'], answer: '217 cm²', hints: ['hFinal1', 'hFinal2'],
        onWrong: (n) => {
          if (n === 1) f.divs.forEach((d) => { gsap.set(d, { opacity: 1 }); loose(B.draw(d, 0.5)); });
          if (n >= 2) Object.values(f.parts).forEach((p) => loose(B.tint(p, p.own, 0.5)));
        } });
      await ch.result;
      G.Audio.sfx('success');
      await UI.say('excellent', 'top');

      /* the working: the semicircle lifts off, then each part is worked out as it is said */
      G.go([...ch.btns, ask], { opacity: 0, duration: 0.35 });
      G.go(top, { opacity: 0, duration: 0.3 });
      await G.splitColours(f);
      gsap.to(f.outlineEl, { opacity: 0, duration: 0.3 });
      gsap.to([semi.stroke, par.stroke], { opacity: 1, duration: 0.3 });
      G.Audio.sfx('split');
      await G.to(semi.g, { y: -28, duration: 0.7, ease: 'power3.out' });
      await c.wait(G.T.SHORT);

      /* "Parallelogram. 14 × 10 = 140 cm²": the base is traced on "14", the height swells on
         "times 10" */
      const base = f.edge('base', [[0, 0], [14, 0]], COL.cyanH, 6);
      const w1 = spoken('work', 'top:300px', ['Parallelogram', 'Parallelogram', () => loose(B.focus(f, ['par'], 0.3))], [
        ['<span class="c-blue">14</span>', '14', () => { gsap.set(base, { opacity: 1 }); loose(B.draw(base, 0.5)); }],
        ['<span class="c-blue">&nbsp;×&nbsp;10</span>', 'times 10', () => loose(B.pulse(hl, 1))],
        ['&nbsp;=&nbsp;', 'equals'],
        ['<b>140 cm²</b>', '140'],
      ]);
      await UI.say('finalPar', 'top', { at: w1.at });
      await c.wait(G.T.BEAT);

      /* "Semicircle. ½ × 22/7 × 7 × 7 = 77 cm²": its radius (half the 14 cm top) is drawn on
         the first "times 7" */
      const rad = f.radius('rad', 11, 10, 7, 0, COL.gold, { parent: semi.g });
      const rl = f.inLabel('rl', semi, 14.5, 11.1, '7 cm', 'word-gold', { into: true });
      gsap.set([rad.g, rl], { opacity: 0 });
      const w2 = spoken('work', 'top:376px', ['Semicircle', 'Semicircle', () => {
        loose(B.focus(f, ['semi'], 0.3));
        G.go(base, { opacity: 0, duration: 0.3 });
        G.go([h.g, hl], { opacity: 0.3, duration: 0.3 });     // the parallelogram's height rests
      }], [
        ['<span class="c-gold">½</span>', 'Half'],
        ['<span class="c-gold">&nbsp;×&nbsp;22/7</span>', 'times 22'],
        ['<span class="c-gold">&nbsp;×&nbsp;7</span>', 'times 7', () => { gsap.set(rad.g, { opacity: 1 }); loose(B.draw(rad.line, 0.5).then(() => B.pop(rl))); }],
        ['<span class="c-gold">&nbsp;×&nbsp;7</span>', 'times 7'],
        ['&nbsp;=&nbsp;', 'equals'],
        ['<b>77 cm²</b>', '77'],
      ]);
      await UI.say('finalSemi', 'top', { at: w2.at });
      await c.wait(G.T.BEAT);

      /* "140 + 77 = 217 cm²": the semicircle settles back on "140", the shape glows on "217" */
      const settle = async () => {
        loose(B.unfocus(f));
        G.go([rad.g, rl], { opacity: 0, duration: 0.3 });
        G.go([h.g, hl], { opacity: 1, duration: 0.3 });
        await G.to(semi.g, { y: 0, duration: 0.6, ease: 'power2.inOut' });
        G.Audio.sfx('fuse');
        gsap.to([semi.stroke, par.stroke], { opacity: 0, duration: 0.3 });
        gsap.to(f.outlineEl, { opacity: 1, duration: 0.3 });
        f.divs.forEach((d) => G.go(d, { opacity: 0, duration: 0.4 }));
      };
      const w3 = spoken('work', 'top:452px', ['Total', null], [
        ['140', '140', () => loose(settle())],
        ['&nbsp;+&nbsp;', 'plus'],
        ['77', '77'],
        ['&nbsp;=&nbsp;', 'equals'],
        ['<b class="c-ok">217 cm²</b>', '217', () => loose(G.outlineGlow(f))],
      ]);
      await UI.say('finalTotal', 'top', { at: w3.at });
      await c.wait(G.T.BEAT);
      await UI.next('Finish');
    },
  });

  /* ---------------- Completion ---------------- */
  SC.push({
    id: 'complete', title: 'Complete',
    async run(c) {
      UI.instr('');
      const plat = S('g', { class: 'platform' }, c.board);
      S('ellipse', { cx: 640, cy: 478, rx: 230, ry: 46, fill: 'url(#platGrad)' }, plat);
      S('ellipse', { cx: 640, cy: 478, rx: 200, ry: 36, fill: 'none', stroke: '#46DCFF', 'stroke-width': 2, opacity: 0.7 }, plat);
      S('ellipse', { cx: 640, cy: 478, rx: 150, ry: 26, fill: 'none', stroke: '#46DCFF', 'stroke-width': 1.2, opacity: 0.4 }, plat);
      S('ellipse', { cx: 640, cy: 486, rx: 236, ry: 50, fill: 'none', stroke: '#7952E8', 'stroke-width': 1.5, opacity: 0.45 }, plat);
      const f = G.buildFig(c.board, 'HOUSE', { u: 9, ox: 640 - 9 * 9, oy: 430, unified: false, hidden: true });
      const hd = H('div', { class: 'complete-h' }, UI.layer, 'Fusion Complete!');
      const sb = H('div', { class: 'complete-s' }, UI.layer, 'You can now find the area of composite shapes.');
      const tk = H('div', { class: 'takeaways' }, UI.layer,
        '<div class="takeaway"><span class="ic add">+</span>Add the areas of joined shapes.</div><div class="takeaway"><span class="ic sub">−</span>Subtract the area of removed shapes.</div>');
      const tks = tk.querySelectorAll('.takeaway');
      gsap.set([hd, sb, plat], { opacity: 0 });
      gsap.set(tks, { opacity: 0 });
      G.Audio.sfx('success');
      G.go(plat, { opacity: 1, duration: 0.8 });
      await G.revealFig(f, 0.9);
      G.outlineGlow(f);
      const fl = gsap.to(f.g, { y: -10, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      G.Flow.track(fl);
      G.fromTo(hd, { opacity: 0, y: 20, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: 'back.out(1.4)' });
      /* every activity is done: confetti bursts with the heading */
      G.Flow.onEnd(() => G.Confetti.stop());
      G.Confetti.celebrate();
      /* Swifty jumps up onto the platform beside the house and celebrates */
      const sw = G.Swifty;
      if (sw.ready) sw.toStage('finish').then(() => sw.react('celebrating', 2));
      /* the line under the heading comes in as it is said ("You can now…"), and each takeaway
         on its first word */
      const showIn = (el) => () => G.goFrom(el, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
      await c.wait(400);
      await UI.say('complete', 'voice', { at: [['You', showIn(sb)]] });
      await UI.say('takeaway', 'voice', { at: [['Add', showIn(tks[0])], ['Subtract', showIn(tks[1])]] });
      await UI.next('Play again');
      G.Confetti.stop(true);
      c.restart = true;
    },
  });
})();
