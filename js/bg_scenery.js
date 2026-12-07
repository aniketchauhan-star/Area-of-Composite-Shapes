/* The wind in the lesson background: the clouds drift, the two trees sway and the grass tufts bend.

   tools/make_bg_layers.py cut the clouds, the tops of the trees and the bright grass out of the
   artwork. assets/bg/scenery.png holds the cut-outs, js/bg_layout.js says where each one sits, and
   assets/bg/plate.jpg is the artwork with them taken out (the sky, the whole moon and the ground
   filled in behind). Once these have loaded, the plate takes the artwork's place behind #bg .art and
   a WebGL canvas draws the cut-outs over it. The trees and grass are drawn on a fine mesh that bends,
   so a tree flexes from the foot of its trunk and its branch tips dip and flutter, rather than tilting
   as one stiff piece. At rest the plate and cut-outs together match the artwork.

   Back to front: plate; clouds; trees; then bg_life.js's bats, zombies, hedge and mist. The grass is
   on this canvas too, low on the screen where nothing of bg_life.js is drawn.

   It redraws on bg_life.js's clock (30 fps, paused while the start screen is up), so the frosted
   panel isn't re-blurred more often than it already is. With reduced motion, or without WebGL, the
   artwork stays as it was. */
(function () {
  'use strict';
  const LAY = window.BG_LAYOUT;
  if (!LAY || G.reduced) return;

  /* ---------- how it moves (artwork px; the artwork is 1672 px wide) ---------- */
  const WIND = 1;                 // overall strength: 0 = still air, 1 = a light breeze
  const CLOUDS = {
    // the one whole cloud sails slowly across the sky, in front of the moon, and comes round again
    cloud:        { drift: 9, gap: 260 },      // px per second; empty sky before it comes round
    // the other two run off the picture's edge, so they drift back and forth a little instead
    'cloud-moon': { sway: 24, period: 46 },    // px each way; seconds per sway
    'cloud-left': { sway: 18, period: 38 },
  };
  const CLOUD_ORDER = ['cloud', 'cloud-moon', 'cloud-left'];   // back to front
  const TREE = {
    bend: 5.5,                    // how far the treetop sways (px)
    dip: 0.55,                    // how much the branches dip and rise as the trunk bends
    flutter: 1.3,                 // the twig tips' own quick flutter (px)
  };
  const GRASS = { bend: 3.4 };    // how far the tip of a 100 px tuft bends (px)
  const GUST_SPEED = 260;         // gusts cross the scene from left to right (px per second)
  const RISE = 4;                 // the breeze picks up over this many seconds, from the still artwork
  const CELL = { tree: 14, grass: 6 };   // mesh size (px): fine enough for smooth bends

  /* ---------- the wind ---------- */
  // gust strength, 0..1, rising and falling over half a minute or so
  const gust = (t) => 0.5 + 0.5 * Math.sin(t * 0.21 + 0.6) * Math.sin(t * 0.083 + 2.1);
  // 0 -> 1 as the breeze picks up after the lesson starts
  const rise = (t) => { const x = Math.min(1, Math.max(0, t / RISE)); return x * x * (3 - 2 * x); };
  // a tree leans with the gust and rocks slowly about that, more as the gust grows
  function treeSway(t) {
    const g = gust(t);
    return 0.35 * g + (0.25 + 0.75 * g) * (0.7 * Math.sin(t * 1.05) + 0.3 * Math.sin(t * 1.83 + 1.2));
  }

  /* ---------- layers ---------- */
  const art = G.$('#bg .art');
  const [AW, AH] = LAY.art;
  const box = G.H('div', { class: 'scenery', 'aria-hidden': 'true' });
  art.insertBefore(box, G.$('#bg .art .life'));   // under the bats and zombies
  const cv = G.H('canvas', null, box);
  // place the layer exactly where CSS draws the artwork (background-size: cover, centred)
  const ab = G.rectOf(art);
  const k = Math.max(ab.w / AW, ab.h / AH);
  box.style.transform = `translate(${(ab.w - AW * k) / 2}px, ${(ab.h - AH * k) / 2}px) scale(${k})`;

  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) { box.remove(); return; }

  const VS = `
    attribute vec2 a_pos;     // where the point sits at rest (artwork px)
    attribute vec2 a_uv;      // its texel in the atlas
    uniform vec2 u_art;       // artwork size
    uniform vec2 u_atlas;     // atlas size
    uniform float u_kind;     // 0 cloud, 1 tree, 2 grass
    uniform vec2 u_off;       // cloud: how far it has drifted
    uniform vec4 u_a;         // foot x, foot y, height, reach
    uniform vec4 u_m;         // tree: bend, dip, flutter, clock | grass: bend, gust, clock
    varying vec2 v_uv;
    void main() {
      vec2 p = a_pos;
      if (u_kind > 1.5) {
        // grass: each blade bends from the tuft's foot, more towards its tip; the gust runs across it
        float h = clamp((u_a.y - p.y) / u_a.z, 0.0, 1.0);
        float t = u_m.z - p.x / ${GUST_SPEED.toFixed(1)};
        float g = u_m.y;
        float w = 0.3 * g + (0.3 + 0.7 * g) * (0.65 * sin(t * 2.6) + 0.35 * sin(t * 4.1 + 1.7))
                + 0.12 * sin(u_m.z * 6.3 + p.x * 0.23);
        p.x += u_m.x * h * h * w;
      } else if (u_kind > 0.5) {
        // tree: the trunk bends from its foot, the branches dip or rise with it, the twig tips flutter
        float h = clamp((u_a.y - p.y) / u_a.z, 0.0, 1.0);
        float rx = p.x - u_a.x;
        float r = clamp(abs(rx) / u_a.w, 0.0, 1.0);
        vec2 d = vec2(u_m.x * h * h, u_m.y * h * rx);
        float f = u_m.z * h * r * sqrt(r);
        d += f * vec2(sin(u_m.w * 1.9 + p.x * 0.031 + p.y * 0.047),
                      0.8 * sin(u_m.w * 2.3 + p.x * 0.043 - p.y * 0.029 + 1.3));
        p += d;
      } else {
        p += u_off;
      }
      v_uv = a_uv / u_atlas;
      gl_Position = vec4(p.x / u_art.x * 2.0 - 1.0, 1.0 - p.y / u_art.y * 2.0, 0.0, 1.0);
    }`;
  const FS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D u_tex;
    varying vec2 v_uv;
    void main() { gl_FragColor = texture2D(u_tex, v_uv); }`;

  /* ---------- meshes: one grid per cut-out ---------- */
  const sprites = LAY.sprites.map((s) => Object.assign({}, s, CLOUDS[s.name] || {}));
  const byName = Object.fromEntries(sprites.map((s) => [s.name, s]));
  const pos = [], uvs = [], idx = [];
  sprites.forEach((s) => {
    const cell = CELL[s.kind];
    const nx = cell ? Math.max(1, Math.ceil(s.w / cell)) : 1, ny = cell ? Math.max(1, Math.ceil(s.h / cell)) : 1;
    const base = pos.length / 2;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const fx = s.w * i / nx, fy = s.h * j / ny;
        pos.push(s.x + fx, s.y + fy);
        uvs.push(s.u + fx, s.v + fy);
      }
    }
    s.first = idx.length;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    s.count = idx.length - s.first;
  });
  const order = [...CLOUD_ORDER.map((n) => byName[n]).filter(Boolean),
    ...sprites.filter((s) => s.kind === 'tree'), ...sprites.filter((s) => s.kind === 'grass')];
  const maxGrass = Math.max(1, ...sprites.filter((s) => s.kind === 'grass').map((s) => s.tall));

  /* ---------- GL ---------- */
  let prog, loc, tex, atlasImg, ready = false, swapped = false;
  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('scenery shader: ' + gl.getShaderInfoLog(sh));
    return sh;
  }
  function setup() {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('scenery program: ' + gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    loc = {};
    ['u_art', 'u_atlas', 'u_kind', 'u_off', 'u_a', 'u_m', 'u_tex'].forEach((n) => { loc[n] = gl.getUniformLocation(prog, n); });
    const buf = (data, attr) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const l = gl.getAttribLocation(prog, attr);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    };
    buf(pos, 'a_pos');
    buf(uvs, 'a_uv');
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasImg);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform2f(loc.u_art, AW, AH);
    gl.uniform2f(loc.u_atlas, LAY.atlas[0], LAY.atlas[1]);
    gl.uniform1i(loc.u_tex, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // premultiplied
    gl.clearColor(0, 0, 0, 0);
  }

  // canvas pixels follow the screen, like bg_life.js's canvas
  let res = 0;
  function size() {
    const r = Math.round(Math.min(1.5, Math.max(0.6, k * G.scale * (devicePixelRatio || 1))) * 20) / 20;
    if (r === res) return;
    res = r;
    cv.width = Math.round(AW * r);
    cv.height = Math.round(AH * r);
    if (ready) { gl.viewport(0, 0, cv.width, cv.height); draw(); }
  }

  /* ---------- drawing ---------- */
  let t = 0;
  function cloudOffset(s) {
    if (s.drift) {
      // sail right; once wholly off the right edge, come back in from the left (behind the tree)
      const lo = -s.w - s.gap / 2, span = AW + s.w + s.gap;
      const x = s.x + s.drift * WIND * t;
      return ((((x - lo) % span) + span) % span) + lo - s.x;
    }
    if (s.sway) return s.sway * WIND * Math.sin(t * 2 * Math.PI / s.period);
    return 0;
  }
  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT);
    order.forEach((s) => {
      if (s.kind === 'cloud') {
        gl.uniform1f(loc.u_kind, 0);
        gl.uniform2f(loc.u_off, cloudOffset(s), 0);
      } else if (s.kind === 'tree') {
        // the gust reaches the right-hand tree a moment after the left-hand one
        const tt = t - s.ax / GUST_SPEED;
        const w = WIND * rise(t);
        const bend = TREE.bend * w * treeSway(tt);
        gl.uniform1f(loc.u_kind, 1);
        gl.uniform4f(loc.u_a, s.ax, s.ay, s.tall, s.reach);
        gl.uniform4f(loc.u_m, bend, 2 * bend * TREE.dip / s.tall, TREE.flutter * w * (0.5 + 0.5 * gust(tt)), t);
      } else {
        gl.uniform1f(loc.u_kind, 2);
        gl.uniform4f(loc.u_a, s.ax, s.ay, s.tall, 0);
        gl.uniform4f(loc.u_m, GRASS.bend * WIND * rise(t) * Math.sqrt(s.tall / 100), gust(t - s.ax / GUST_SPEED), t, 0);
      }
      gl.drawElements(gl.TRIANGLES, s.count, gl.UNSIGNED_SHORT, s.first * 2);
    });
  }
  // the plate replaces the artwork only once the cut-outs are drawn over it, in the same frame
  function swap(on) {
    if (on === swapped) return;
    swapped = on;
    art.style.backgroundImage = on ? 'url("assets/bg/plate.jpg")' : '';
    cv.style.visibility = on ? '' : 'hidden';
  }

  /* ---------- load ---------- */
  const load = (src) => new Promise((ok, fail) => {
    const im = new Image();
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => ok(im));
    im.onerror = fail;
    im.src = src;
  });
  cv.style.visibility = 'hidden';
  Promise.all([load('assets/bg/scenery.png'), load('assets/bg/plate.jpg')]).then(([a]) => {
    atlasImg = a;
    setup();
    ready = true;
    res = 0;
    size();
    requestAnimationFrame(() => { draw(); swap(true); });
  }).catch((e) => {
    // anything missing: keep the artwork as it was
    G.errors && G.errors.push('scenery: ' + (e && e.message || 'images did not load'));
    box.remove();
  });
  addEventListener('resize', size);
  size();

  // if the GPU drops the context, show the artwork until it comes back
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; swap(false); });
  cv.addEventListener('webglcontextrestored', () => {
    try { setup(); ready = true; gl.viewport(0, 0, cv.width, cv.height); draw(); swap(true); } catch (err) { /* stays as the artwork */ }
  });

  G.Scenery = {
    // called by bg_life.js's clock, so both canvases change in the same frames
    frame(dt) {
      if (!ready) return;
      t += dt;
      draw();
    },
    // for checking: jump the wind to a moment (seconds); TREE and GRASS can be tuned live
    get time() { return t; },
    set time(v) { t = v; if (ready) draw(); },
    get ready() { return ready && swapped; },
    TREE, GRASS,
  };
})();
