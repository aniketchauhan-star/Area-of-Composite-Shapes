/* Lesson data: every composite figure, defined once in its own units (cm / m)
   and built by G.buildFig at any scale. Question values live in the scenes,
   copied verbatim from the storyboard. */
(function () {
  'use strict';
  const { S } = G;

  G.SHAPES = {
    /* square 8 × 8 joined to rectangle 10 × 6 (pages 12–18, 38–42) */
    L1: {
      parts: [
        { id: 'sq', color: 'blue', name: 'Square', d: (f) => f.rect(0, 0, 8, 8) },
        { id: 'rc', color: 'purple', name: 'Rectangle', d: (f) => f.rect(8, 0, 10, 6) },
      ],
      outline: (f) => f.poly([[0, 0], [18, 0], [18, 6], [8, 6], [8, 8], [0, 8]]),
      div: [[[8, 0], [8, 6]]],
    },
    /* rectangle 14 × 8 with a semicircle (r 7) on top (pages 19–22, 43–47) */
    SEMI: {
      parts: [
        { id: 'semi', color: 'gold', name: 'Semicircle', d: (f) => f.semi(7, 8, 7) },
        { id: 'rc', color: 'blue', name: 'Rectangle', d: (f) => f.rect(0, 0, 14, 8) },
      ],
      outline: (f) => `M${f.X(0)} ${f.Y(0)} L${f.X(14)} ${f.Y(0)} L${f.X(14)} ${f.Y(8)} A${7 * f.u} ${7 * f.u} 0 0 0 ${f.X(0)} ${f.Y(8)} Z`,
      div: [[[0, 8], [14, 8]]],
    },
    /* triangle (b 10, h 6) on a 10 × 10 square, with an 8 × 5 extension (pages 23–26, 48–50) */
    HOUSE: {
      parts: [
        { id: 'tri', color: 'gold', name: 'Triangle', d: (f) => f.poly([[0, 10], [10, 10], [5, 16]]) },
        { id: 'sq', color: 'blue', name: 'Square', d: (f) => f.rect(0, 0, 10, 10) },
        { id: 'rc', color: 'purple', name: 'Rectangle', d: (f) => f.rect(10, 0, 8, 5) },
      ],
      outline: (f) => f.poly([[0, 0], [18, 0], [18, 5], [10, 5], [10, 10], [5, 16], [0, 10]]),
      div: [[[0, 10], [10, 10]], [[10, 0], [10, 5]]],
    },
    /* 20 × 14 garden, 2 m path all around a 16 × 10 lawn (pages 27–31, 51–55) */
    PATH: {
      parts: [
        { id: 'frame', color: 'blue', name: 'Path', d: (f) => f.rect(0, 0, 20, 14) + ' ' + f.rect(2, 2, 16, 10) },
        { id: 'lawn', color: 'dark', name: 'Lawn', d: (f) => f.rect(2, 2, 16, 10) },
      ],
      outline: (f) => f.rect(0, 0, 20, 14) + ' ' + f.rect(2, 2, 16, 10),
      div: [],
    },
    /* ring: outer radius 14, inner radius 10, centred on the origin (pages 32–35, 56–60) */
    RING: {
      parts: [
        { id: 'ring', color: 'blue', name: 'Ring', d: (f) => f.circle(0, 0, 14) + ' ' + f.circle(0, 0, 10) },
        { id: 'disc', color: 'dark', name: 'Small circle', d: (f) => f.circle(0, 0, 10) },
      ],
      outline: (f) => f.circle(0, 0, 14) + ' ' + f.circle(0, 0, 10),
      div: [],
    },
    /* L: 15 × 6 base with a 6 × 6 block on the right (pages 61–71) */
    LCUT: {
      parts: [{ id: 'whole', color: 'blue', name: 'Composite', d: (f) => f.poly([[0, 0], [15, 0], [15, 12], [9, 12], [9, 6], [0, 6]]) }],
      outline: (f) => f.poly([[0, 0], [15, 0], [15, 12], [9, 12], [9, 6], [0, 6]]),
      div: [],
    },
    /* parallelogram (b 14, h 10, slant 4) with a semicircle on its top side (page 72) */
    FINAL: {
      parts: [
        { id: 'semi', color: 'gold', name: 'Semicircle', d: (f) => f.semi(11, 10, 7) },
        { id: 'par', color: 'blue', name: 'Parallelogram', d: (f) => f.poly([[0, 0], [14, 0], [18, 10], [4, 10]]) },
      ],
      outline: (f) => `M${f.X(0)} ${f.Y(0)} L${f.X(14)} ${f.Y(0)} L${f.X(18)} ${f.Y(10)} A${7 * f.u} ${7 * f.u} 0 0 0 ${f.X(4)} ${f.Y(10)} Z`,
      div: [[[4, 10], [18, 10]]],
    },
  };

  /* Build a figure. unified: every component wears the same blue (a composite
     seen as one shape); otherwise each component wears its own colour. */
  G.buildFig = (parent, key, { u, ox, oy, unified = true, hidden = false } = {}) => {
    const sp = G.SHAPES[key];
    const f = new G.Fig(parent, { u, ox, oy });
    f.key = key;
    f.spec = sp;
    sp.parts.forEach((p) => {
      const color = unified && p.color !== 'dark' ? 'blue' : p.color;
      const part = f.part(p.id, p.d(f), color, { opacity: p.color === 'dark' ? 0.92 : undefined });
      part.own = p.color; part.name = p.name;
    });
    f.outline(sp.outline(f));
    f.divs = (sp.div || []).map(([a, b]) => { const l = f.line(a, b); gsap.set(l, { opacity: 0 }); return l; });
    if (hidden) {
      Object.values(f.parts).forEach((p) => gsap.set(p.g, { opacity: 0 }));
      gsap.set(f.outlineEl, { opacity: 0 });
    }
    return f;
  };

  /* Pen-draw a figure's outline, then pour its colour. */
  G.revealFig = async (f, dur = 1.1) => {
    G.Audio.sfx('draw', { dur: dur + 0.15 });
    gsap.set(f.outlineEl, { opacity: 1 });
    const parts = Object.values(f.parts);
    parts.forEach((p) => gsap.set(p.g, { opacity: 0 }));
    await G.Beat.draw(f.outlineEl, dur);
    await Promise.all(parts.map((p) => G.Beat.pour(p, 0.45, p.own === 'dark' ? 0.92 : (G.INK[p.color].op || 0.55))));
  };

  /* Show the component colours + dashed join lines (decomposition view). */
  G.splitColours = (f, showDivs = true) => {
    const jobs = Object.values(f.parts).map((p) => (p.own && p.own !== 'dark' ? G.Beat.tint(p, p.own, 0.5) : Promise.resolve()));
    if (showDivs) f.divs.forEach((l) => { gsap.set(l, { opacity: 1 }); jobs.push(G.Beat.draw(l, 0.5)); });
    return Promise.all(jobs);
  };

  /* Bright sweep around the outline (the "fusion" glow). */
  G.outlineGlow = (f, color = '#00E5FF') => {
    const el = f.outlineEl;
    const ghost = el.cloneNode();
    ghost.removeAttribute('class');
    S('g', null, f.gTop).appendChild(ghost);
    gsap.set(ghost, { attr: { fill: 'none', stroke: color, 'stroke-width': 7, 'stroke-linejoin': 'round' }, filter: 'url(#glow)', opacity: 0.95 });
    return G.Beat.draw(ghost, 0.8).then(() => G.to(ghost, { opacity: 0, duration: 0.6 })).then(() => ghost.remove());
  };

  /* Where an answer box sits for a dimension whose label is blank. */
  G.boxAt = (dim, w = 112) => {
    if (dim.kind === 'v') return { x: dim.ax + dim.side * (16 + w / 2), y: dim.ay };
    const below = dim.ly > dim.ay;
    return { x: dim.ax, y: dim.ay + (below ? 30 : -30) };
  };

  /* A translucent highlight band (e.g. a strip of the path). */
  G.band = (f, x, y, w, h, color = '#FFBE45') => {
    const r = S('path', { d: f.rect(x, y, w, h), fill: color, 'fill-opacity': 0.42, stroke: color, 'stroke-width': 2, opacity: 0 }, f.gMarks);
    return r;
  };

  /* simple equation markup helper: numbers in gold, result in green */
  G.eqHTML = (s) => s;
})();
