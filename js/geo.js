/* Geometry rendering: one Fig = one mathematical figure drawn from unit data
   (cm / m) at a fixed px-per-unit scale, y pointing up. Parts are filled
   components; the outline is the composite boundary; dims are measurement
   arrows with extension lines. Nothing here is hand-placed art. */
(function () {
  'use strict';
  const { S } = G;
  const COL = (G.COL = {
    blue: '#218DE8', purple: '#7952E8', gold: '#FFBE45', cyan: '#46DCFF', cyanH: '#00E5FF',
    text: '#F2F8FF', text2: '#A9C4E4', ok: '#42DDA4', bad: '#FF6978', off: '#354969', dark: '#081633',
  });
  /* each component colour: fill + its own brighter ink for highlight strokes */
  const INK = (G.INK = {
    blue: { fill: '#218DE8', ink: '#7FC8FF', op: 0.58 },
    purple: { fill: '#7952E8', ink: '#B9A2FF', op: 0.72 },
    gold: { fill: '#FFBE45', ink: '#FFD98A', op: 0.8 },
    dark: { fill: '#081633', ink: '#46DCFF' },
    off: { fill: '#354969', ink: '#6F86AD' },
  });
  const r2 = (n) => Math.round(n * 100) / 100;

  /* ---------- shared defs ---------- */
  G.initDefs = function (svg) {
    const d = S('defs', null, svg);
    // world-space sheen so joined parts read as one continuous surface (no seam)
    const sheen = S('linearGradient', { id: 'sheen', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 150, x2: 0, y2: 600 }, d);
    S('stop', { offset: '0', 'stop-color': '#FFFFFF', 'stop-opacity': '0.22' }, sheen);
    S('stop', { offset: '0.55', 'stop-color': '#FFFFFF', 'stop-opacity': '0.04' }, sheen);
    S('stop', { offset: '1', 'stop-color': '#000814', 'stop-opacity': '0.18' }, sheen);
    const mk = (id, color) => {
      const m = S('marker', { id, viewBox: '0 0 10 10', refX: 9.2, refY: 5, markerWidth: 11, markerHeight: 11, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, d);
      S('path', { d: 'M0,1 L10,5 L0,9 z', fill: color }, m);
    };
    mk('ah', COL.text2); mk('ahGold', COL.gold); mk('ahOk', COL.ok); mk('ahCyan', COL.cyanH);
    let f = S('filter', { id: 'glow', x: '-30%', y: '-30%', width: '160%', height: '160%' }, d);
    S('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 4, result: 'b' }, f);
    let m = S('feMerge', null, f); S('feMergeNode', { in: 'b' }, m); S('feMergeNode', { in: 'SourceGraphic' }, m);
    f = S('filter', { id: 'laserGlow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, d);
    S('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 3, result: 'b' }, f);
    S('feColorMatrix', { in: 'b', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0.9  0 0 0 0 1  0 0 0 1.6 0', result: 'c' }, f);
    m = S('feMerge', null, f); S('feMergeNode', { in: 'c' }, m); S('feMergeNode', { in: 'SourceGraphic' }, m);
    // labels written inside a shape: a soft shadow under the letters instead of a dark rim
    f = S('filter', { id: 'txtShadow', x: '-20%', y: '-40%', width: '140%', height: '180%' }, d);
    S('feDropShadow', { dx: 0, dy: 1.2, stdDeviation: 1.6, 'flood-color': '#030B22', 'flood-opacity': 0.85 }, f);
    f = S('filter', { id: 'soft', x: '-40%', y: '-40%', width: '180%', height: '180%' }, d);
    S('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 10 }, f);
    const pf = S('radialGradient', { id: 'platGrad', cx: '50%', cy: '50%', r: '50%' }, d);
    S('stop', { offset: '0', 'stop-color': '#46DCFF', 'stop-opacity': '0.35' }, pf);
    S('stop', { offset: '0.7', 'stop-color': '#173C76', 'stop-opacity': '0.25' }, pf);
    S('stop', { offset: '1', 'stop-color': '#173C76', 'stop-opacity': '0' }, pf);
  };

  /* ---------- Fig ---------- */
  class Fig {
    constructor(parent, { u = 20, ox = 640, oy = 400 } = {}) {
      this.u = u; this.ox = ox; this.oy = oy;
      this.g = S('g', { class: 'fig' }, parent);
      this.gShadow = S('g', { class: 'shadow' }, this.g);
      this.gParts = S('g', { class: 'parts' }, this.g);
      this.gLines = S('g', { class: 'lines' }, this.g);
      this.gOutline = S('g', { class: 'outline' }, this.g);
      this.gMarks = S('g', { class: 'marks' }, this.g);
      this.gDims = S('g', { class: 'dims' }, this.g);
      this.gTop = S('g', { class: 'top' }, this.g);
      this.parts = {}; this.dims = {}; this.marks = {};
    }
    X(x) { return r2(this.ox + x * this.u); }
    Y(y) { return r2(this.oy - y * this.u); }
    P(x, y) { return [this.X(x), this.Y(y)]; }
    /* --- path builders (unit coords) --- */
    poly(pts) { return 'M' + pts.map(([x, y]) => `${this.X(x)} ${this.Y(y)}`).join(' L') + ' Z'; }
    open(pts) { return 'M' + pts.map(([x, y]) => `${this.X(x)} ${this.Y(y)}`).join(' L'); }
    rect(x, y, w, h) { return this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); }
    semi(cx, cy, rad) { // upper semicircle on a horizontal diameter
      const R = r2(rad * this.u);
      return `M${this.X(cx - rad)} ${this.Y(cy)} A${R} ${R} 0 0 1 ${this.X(cx + rad)} ${this.Y(cy)} Z`;
    }
    arcTop(cx, cy, rad) { const R = r2(rad * this.u); return `M${this.X(cx - rad)} ${this.Y(cy)} A${R} ${R} 0 0 1 ${this.X(cx + rad)} ${this.Y(cy)}`; }
    circle(cx, cy, rad) {
      const x = this.X(cx), y = this.Y(cy), R = r2(rad * this.u);
      return `M${x - R} ${y} A${R} ${R} 0 1 1 ${x + R} ${y} A${R} ${R} 0 1 1 ${x - R} ${y} Z`;
    }
    /* --- filled components --- */
    part(id, d, color = 'blue', o = {}) {
      const g = S('g', { class: 'part', 'data-id': id }, o.parent || this.gParts);
      const fill = S('path', { d, class: 'part-fill', fill: INK[color].fill, 'fill-opacity': o.opacity == null ? (INK[color].op || 0.55) : o.opacity, 'fill-rule': 'evenodd' }, g);
      const sheen = S('path', { d, fill: 'url(#sheen)', 'fill-rule': 'evenodd', 'pointer-events': 'none' }, g);
      const stroke = S('path', { d, class: 'part-stroke', stroke: INK[color].ink, 'fill-rule': 'evenodd' }, g);
      const p = { id, g, fill, sheen, stroke, d, color };
      this.parts[id] = p;
      return p;
    }
    outline(d, parent) { this.outlineEl = S('path', { d, class: 'fig-outline' }, parent || this.gOutline); return this.outlineEl; }
    line(a, b, cls = 'div-line', parent) {
      return S('line', { x1: this.X(a[0]), y1: this.Y(a[1]), x2: this.X(b[0]), y2: this.Y(b[1]), class: cls }, parent || this.gLines);
    }
    /* a highlight stroke along edges */
    edge(id, pts, color = COL.gold, w = 6, closed = false) {
      const d = closed ? this.poly(pts) : this.open(pts);
      const e = S('path', { d, class: 'hl-edge', stroke: color, 'stroke-width': w, opacity: 0 }, this.gMarks);
      this.marks[id] = e;
      return e;
    }
    /* free label */
    label(id, x, y, text, cls = '', anchor = 'middle') {
      const t = S('text', { x: this.X(x), y: this.Y(y), class: 'fig-label ' + cls, 'text-anchor': anchor }, this.gTop);
      t.textContent = text;
      this.marks[id] = t;
      return t;
    }
    /* A label written inside a part. It is kept fully inside the part (G.fitInside) and, with
       o.into, drawn in the part's own group, so it moves and dims with the part. */
    inLabel(id, part, x, y, text, cls = '', o = {}) {
      const t = S('text', { x: this.X(x), y: this.Y(y), class: 'fig-label in ' + cls, 'text-anchor': o.anchor || 'middle' }, o.into ? part.g : this.gTop);
      t.textContent = text;
      this.marks[id] = t;
      G.fitInside(t, part, o);
      return t;
    }
    /* --- dimension lines --- */
    // horizontal: x1..x2 at unit y; off px (neg = above). opts: label, gold, extFrom (unit y for ext start), labelOff
    dimH(id, x1, x2, y, off, label, o = {}) {
      const X1 = this.X(x1), X2 = this.X(x2), Y0 = this.Y(o.extFrom == null ? y : o.extFrom), Y = this.Y(y) + off;
      const sg = off < 0 ? -1 : 1;
      const g = S('g', { class: 'dim' + (o.gold ? ' gold' : '') }, o.parent || this.gDims);
      if (o.ext !== false) {
        const e1 = o.ext1 == null ? Y0 : this.Y(o.ext1), e2 = o.ext2 == null ? Y0 : this.Y(o.ext2);
        S('line', { x1: X1, y1: e1 + sg * 6, x2: X1, y2: Y + sg * 10, class: 'ext' }, g);
        S('line', { x1: X2, y1: e2 + sg * 6, x2: X2, y2: Y + sg * 10, class: 'ext' }, g);
      }
      const mk = o.gold ? 'ahGold' : 'ah';
      const ln = S('line', { x1: X1 + 2, y1: Y, x2: X2 - 2, y2: Y, class: 'arrow', 'marker-start': `url(#${mk})`, 'marker-end': `url(#${mk})` }, g);
      const lo = o.labelOff == null ? sg * 22 : o.labelOff;
      const lx = (X1 + X2) / 2 + (o.labelDx || 0), ly = Y + lo;
      const t = S('text', { x: lx, y: ly, class: 'dim-label', 'text-anchor': 'middle' }, g);
      t.textContent = label == null ? '' : label;
      const dim = { id, g, line: ln, label: t, lx, ly, ax: (X1 + X2) / 2, ay: Y, kind: 'h' };
      this.dims[id] = dim;
      return dim;
    }
    // vertical: y1..y2 at unit x; off px (neg = left). label sits beyond the arrow.
    dimV(id, y1, y2, x, off, label, o = {}) {
      const Y1 = this.Y(y1), Y2 = this.Y(y2), X0 = this.X(o.extFrom == null ? x : o.extFrom), X = this.X(x) + off;
      const sg = off < 0 ? -1 : 1;
      const g = S('g', { class: 'dim' + (o.gold ? ' gold' : '') }, o.parent || this.gDims);
      if (o.ext !== false) {
        const e1 = o.ext1 == null ? X0 : this.X(o.ext1), e2 = o.ext2 == null ? X0 : this.X(o.ext2);
        S('line', { x1: e1 + sg * 6, y1: Y1, x2: X + sg * 10, y2: Y1, class: 'ext' }, g);
        S('line', { x1: e2 + sg * 6, y1: Y2, x2: X + sg * 10, y2: Y2, class: 'ext' }, g);
      }
      const mk = o.gold ? 'ahGold' : 'ah';
      const ln = S('line', { x1: X, y1: Y1 - 2, x2: X, y2: Y2 + 2, class: 'arrow', 'marker-start': `url(#${mk})`, 'marker-end': `url(#${mk})` }, g);
      const side = o.labelSide || sg; // -1 left, 1 right
      const lo = o.labelOff == null ? 14 : o.labelOff;
      const lx = X + side * lo, ly = (Y1 + Y2) / 2 + (o.labelDy || 0);
      const t = S('text', { x: lx, y: ly, class: 'dim-label', 'text-anchor': side < 0 ? 'end' : 'start' }, g);
      t.textContent = label == null ? '' : label;
      const dim = { id, g, line: ln, label: t, lx, ly, ax: X, ay: (Y1 + Y2) / 2, kind: 'v', side };
      this.dims[id] = dim;
      return dim;
    }
    /* dotted radius from centre at angle (deg, 0 = right, counter-clockwise) */
    radius(id, cx, cy, rad, ang, color = COL.gold, o = {}) {
      const a = (ang * Math.PI) / 180;
      const g = S('g', { class: 'radius' }, o.parent || this.gMarks);
      const x1 = this.X(cx), y1 = this.Y(cy), x2 = this.X(cx + rad * Math.cos(a)), y2 = this.Y(cy + rad * Math.sin(a));
      const ln = S('line', { x1, y1, x2, y2, class: 'dot-line', stroke: color }, g);
      const dot = S('circle', { cx: x1, cy: y1, r: 5.5, fill: o.dot || '#7FC8FF', stroke: '#07132F', 'stroke-width': 1.5 }, g);
      const m = { id, g, line: ln, dot, x1, y1, x2, y2 };
      this.marks[id] = m;
      return m;
    }
    /* dotted perpendicular height with right-angle mark at the foot */
    height(id, x, yTop, yFoot, color = COL.gold, raDir = 1) {
      const g = S('g', { class: 'height' }, this.gMarks);
      const X = this.X(x), Y1 = this.Y(yTop), Y2 = this.Y(yFoot);
      const ln = S('line', { x1: X, y1: Y1, x2: X, y2: Y2, class: 'dot-line', stroke: color }, g);
      const s = 12;
      const ra = S('path', { d: `M${X + raDir * s} ${Y2} L${X + raDir * s} ${Y2 - s} L${X} ${Y2 - s}`, class: 'ra', stroke: color }, g);
      const m = { id, g, line: ln, ra };
      this.marks[id] = m;
      return m;
    }
    /* equal-side tick marks across an edge midpoint */
    ticks(id, a, b, n = 1) {
      const g = S('g', { class: 'ticks' }, this.gMarks);
      const [x1, y1] = this.P(...a), [x2, y2] = this.P(...b);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, len = Math.hypot(x2 - x1, y2 - y1);
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len, nx = -uy, ny = ux;
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * 7;
        const cx = mx + ux * o, cy = my + uy * o;
        S('line', { x1: cx - nx * 9, y1: cy - ny * 9, x2: cx + nx * 9, y2: cy + ny * 9, class: 'tick' }, g);
      }
      this.marks[id] = g;
      return g;
    }
  }
  G.Fig = Fig;

  /* Keep a label fully inside a filled shape: if any edge of its box (plus `pad`) falls outside
     the shape's fill, the text is made a step smaller, down to `min` px. The label and the shape
     must share one coordinate space. Returns true if it fits. */
  G.fitInside = (label, part, { pad = 6, min = 14 } = {}) => {
    const shape = part.fill || part;
    if (!shape.isPointInFill || !label.getBBox) return true;
    const hit = (x, y) => { try { return shape.isPointInFill(new DOMPoint(x, y)); } catch (e) { return true; } };
    const fits = () => {
      const b = label.getBBox();
      const L = b.x - pad, R = b.x + b.width + pad, T = b.y - pad + b.height * 0.12, Bt = b.y + b.height + pad - b.height * 0.12;
      const mx = (L + R) / 2, my = (T + Bt) / 2;
      return [[L, T], [mx, T], [R, T], [L, my], [R, my], [L, Bt], [mx, Bt], [R, Bt]].every(([x, y]) => hit(x, y));
    };
    let size = parseFloat(getComputedStyle(label).fontSize) || 22;
    while (!fits() && size > min) { size -= 1; label.style.fontSize = size + 'px'; }
    return fits();
  };

  /* ---------- animation beats for figures ---------- */
  const B = (G.Beat = {
    /* pen-draw a stroked path / line */
    draw(el, dur = 0.7, ease = 'power2.inOut') {
      const len = el.getTotalLength ? el.getTotalLength() : 400;
      gsap.set(el, { strokeDasharray: `${len} ${len}`, strokeDashoffset: len, opacity: 1 });
      return G.to(el, { strokeDashoffset: 0, duration: dur, ease }).then(() => { gsap.set(el, { clearProps: 'strokeDasharray,strokeDashoffset' }); });
    },
    /* pour the colour into a part */
    pour(p, dur = 0.45, to) {
      if (to == null) to = (INK[p.color] && INK[p.color].op) || 0.55;
      gsap.set(p.g, { opacity: 1 });
      return Promise.all([
        G.fromTo(p.fill, { attr: { 'fill-opacity': 0 } }, { attr: { 'fill-opacity': to }, duration: dur, ease: 'power2.out' }),
        G.fromTo(p.sheen, { opacity: 0 }, { opacity: 1, duration: dur, ease: 'power2.out' }),
      ]);
    },
    /* label / dimension landing pop */
    pop(el, d = 0.35) {
      G.Audio.sfx('pop');
      return G.fromTo(el, { opacity: 0, scale: 0.8, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: d, ease: 'back.out(1.6)' });
    },
    fadeIn(el, d = 0.35) { return G.fromTo(el, { opacity: 0 }, { opacity: 1, duration: d, ease: 'power2.out' }); },
    fadeOut(el, d = 0.3) { return G.to(el, { opacity: 0, duration: d, ease: 'power2.in' }); },
    /* recolour a part (tweenable solid fill) */
    tint(p, color, d = 0.4, op) {
      p.color = color;
      const v = { attr: { fill: INK[color].fill, 'fill-opacity': op != null ? op : (INK[color].op || 0.55) }, duration: d, ease: 'power2.inOut' };
      gsap.to(p.stroke, { attr: { stroke: INK[color].ink }, duration: d });
      return G.to(p.fill, v);
    },
    /* active component: full opacity + own ink outline; others dimmed */
    focus(fig, ids, dimTo = 0.24) {
      const ps = Object.values(fig.parts);
      return Promise.all(ps.map((p) => {
        const on = ids.includes(p.id);
        gsap.to(p.stroke, { opacity: on ? 1 : 0, duration: 0.35 });
        return G.to(p.g, { opacity: on ? 1 : dimTo, duration: 0.35, ease: 'power2.out' });
      }));
    },
    unfocus(fig) {
      return Promise.all(Object.values(fig.parts).map((p) => {
        gsap.to(p.stroke, { opacity: 0, duration: 0.35 });
        return G.to(p.g, { opacity: 1, duration: 0.35 });
      }));
    },
    /* swell a dimension / mark to draw the eye (one at a time) */
    pulse(el, times = 2) {
      return G.fromTo(el, { scale: 1, transformOrigin: '50% 50%' }, { scale: 1.18, duration: 0.22, ease: 'power2.out', yoyo: true, repeat: times * 2 - 1 });
    },
    /* make a dimension label glow gold while it is "in use" */
    lit(dim, on = true, color = COL.gold) {
      const base = dim.g.classList.contains('gold') ? COL.gold : null;
      gsap.to(dim.label, { fill: on ? color : (base || COL.text), duration: 0.25 });
      gsap.to(dim.line, { stroke: on ? color : (base || COL.text2), duration: 0.25 });
    },
    showEdge(e, dur = 0.5) { gsap.set(e, { opacity: 1 }); return B.draw(e, dur); },
  });
})();
