/* Background life for the lesson: a zombie shuffles behind the bushes at the far edge of the
   graveyard, and a bat or two flutter in the sky. They keep to the side corners and leave the
   middle clear for the lesson: one zombie at a time, 1-2 bats at a time.

   They are drawn on a canvas inside #bg .art, so they drift with the artwork. The canvas lies
   under assets/bg/hedge.png: the bushes, fence, gate pillars and grass, cut out of the artwork
   by tools/make_hedge_mask.py. The hedge hides the zombies' legs and a low mist rolls past them.
   The lesson's frosted panel covers most of the scene and would hide dark shapes almost
   completely, so a faint copy of the creatures (GHOST) is laid over the panel, behind the
   lesson: their moonlit outlines and glowing eyes drift past, never the full figure.
   All positions are in artwork pixels (assets/background.jpg is 1672 × 941). */
(function () {
  'use strict';
  const AW = 1672, AH = 941;
  const HORIZON = 727;              // the grass line just behind the hedge: zombies' feet
  const HEDGE_TOP = 560;            // the cut-out's first row (BAND in tools/make_hedge_mask.py)
  const CANVAS_H = 760;             // the canvas covers the sky and the hedge band
  const FPS = 30;                   // everything is soft and behind glass: 30 fps is plenty
  /* One zombie at a time, beside a gate pillar. It shuffles in from the edge of the scene,
     stops short of the middle (somewhere in `inner`), looks about, turns and goes back out.
     While Swifty stands on the grass (bottom left) zombies use the right corner, and one already
     on the left turns back. */
  const ZOMBIE_SIDES = {
    left:  { dir: 1,  edge: -110,     inner: [380, 450] },
    right: { dir: -1, edge: AW + 110, inner: [1200, 1270] },
  };
  const ZOMBIE_GAP = [3, 8];        // seconds before the next zombie comes in
  /* 1-2 bats at a time, fluttering in a top corner: round the moon, or (less often) in the
     branches top left. They fly in over the nearest edge and leave the same way. */
  const BAT_CORNERS = [
    { side: 1,  x: 1420, y: 178, rx: 150, ry: 68 },   // round the moon
    { side: -1, x: 250,  y: 190, rx: 140, ry: 64 },   // among the branches
  ];
  const BAT_MOON = 0.7;             // how often they visit the moon corner
  const BAT_GAP = [3, 7];           // seconds between visits
  const GHOST = 0.5;                // how strongly the creatures show over the lesson panel
  const COL = {
    zombie: '#1C1B50',              // dark navy, like the trees and fence in the artwork
    rim: 'rgba(188,162,255,.92)',   // moonlight on the edges facing the moon (upper right),
                                    // like the purple rims on the trees; it shows through the panel
    eye: '190,255,110',             // the lime glow of their eyes
    batNear: [10, 10, 40], batFar: [40, 28, 100],
    batRim: 'rgba(165,130,255,.85)',
    mist: '176,150,255',
  };
  const TAU = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  /* Zombie builds. L leg, T torso, W shoulders, H head radius, arm length, lean (rad),
     A stride swing (rad), cyc seconds per two steps, arms: angle below horizontal for the
     front and back arm (null = hanging and swinging), limp: uneven steps. */
  const TYPES = {
    classic: { L: 50, T: 40, W: 23, H: 10, arm: 36, lean: 0.2,  A: 0.27, cyc: 2.6, arms: [0.12, 0.02] },
    lanky:   { L: 58, T: 44, W: 20, H: 9,  arm: 40, lean: 0.13, A: 0.24, cyc: 2.9, arms: [0.06, null], limp: 0.5 },
    stocky:  { L: 42, T: 37, W: 29, H: 11, arm: 31, lean: 0.26, A: 0.3,  cyc: 3.2, arms: [0.2, 0.07] },
  };
  // a ragged shirt hem for each build, fixed so it never flickers
  Object.values(TYPES).forEach((t, n) => {
    const w = t.W / 2, teeth = 7;
    t.hem = [];
    for (let i = 0; i <= teeth; i++) t.hem.push([w - 1 - i * (2 * w - 2) / teeth, i % 2 ? 3 : 7.5 + ((i * 7 + n * 3) % 4) * 0.6]);
  });

  /* ---------- layers ---------- */
  const art = G.$('#bg .art'), startEl = G.$('#start');
  const life = G.H('div', { class: 'life', 'aria-hidden': 'true' }, art);
  const cv = G.H('canvas', null, life);
  const hedge = G.H('img', { class: 'hedge', src: 'assets/bg/hedge.png', alt: '', draggable: 'false' }, life);
  const c = cv.getContext('2d');
  // the faint copy over the panel; the panel clips it to its rounded corners
  const panel = G.$('#panel');
  const ghost = panel.insertBefore(G.H('canvas', { class: 'life-ghost', 'aria-hidden': 'true' }), panel.firstChild);
  ghost.style.opacity = GHOST;
  const gc = ghost.getContext('2d');
  // place the layer exactly where CSS draws the artwork (background-size: cover, centred)
  const artX = () => gsap.getProperty(art, 'x') || 0;     // the art drifts sideways between scenes
  const ab = G.rectOf(art);                                 // stage coords
  const k = Math.max(ab.w / AW, ab.h / AH);
  const ox = (ab.w - AW * k) / 2, oy = (ab.h - AH * k) / 2;
  life.style.transform = `translate(${ox}px, ${oy}px) scale(${k})`;
  // where the artwork's origin sits inside the panel, with the art at rest
  const pr = G.rectOf(panel), pb = parseFloat(getComputedStyle(panel).borderLeftWidth) || 0;
  const gx = ab.x - artX() + ox - pr.x - pb, gy = ab.y + oy - pr.y - pb;
  let ghostX = null;
  // canvas pixels follow the screen, so the bats stay crisp where the scene shows clearly
  let res = 0;
  function sizeCanvas() {
    const r = Math.round(Math.min(1.5, Math.max(0.6, k * G.scale * (devicePixelRatio || 1))) * 20) / 20;
    if (r === res) return;
    res = r;
    ghost.width = cv.width = Math.round(AW * r);
    ghost.height = cv.height = Math.round(CANVAS_H * r);
    draw();
  }

  /* ---------- zombies ---------- */
  const zombies = [];
  let zombieIn = 0, lastKind = null;
  // Swifty covers the left corner only while standing on the grass (G.Swifty.spot 'ground':
  // the start and the section breaks); in the heading or on the completion stage it doesn't
  const leftBusy = () => !!G.Swifty && G.Swifty.spot === 'ground';
  function makeZombie(side, x, dir) {
    const kind = pick(Object.keys(TYPES).filter((n) => n !== lastKind));   // a different build each time
    lastKind = kind;
    const t = TYPES[kind], s = R(1.3, 1.55);
    const z = { kind, t, s, side, x, dir, inner: R(side.inner[0], side.inner[1]), back: dir !== side.dir,
      ph: R(0, TAU), w: 1, walkFor: R(6, 16), restFor: 0, turn: false, blink: R(1, 5), shut: 0 };
    z.v = 4 * t.L * Math.sin(t.A) / t.cyc * s;   // matches the stride, so feet don't skate
    zombies.push(z);
    return z;
  }
  function stepZombie(z, dt) {
    // stop short of the middle, look about, then turn round and head back out
    if (!z.back && (z.x - z.inner) * z.side.dir >= 0) { z.back = z.turn = true; z.restFor = R(1.8, 3.4); }
    // Swifty has just landed on the grass in front of this corner: turn back now
    else if (!z.back && z.side === ZOMBIE_SIDES.left && leftBusy()) { z.back = z.turn = true; z.restFor = 0.6; }
    // walk for a while, stop and sway for a moment, carry on
    if (z.restFor > 0) {
      z.restFor -= dt;
      if (z.restFor <= 0) { z.walkFor = R(6, 16); if (z.turn) { z.turn = false; z.dir = -z.dir; } }
    } else { z.walkFor -= dt; if (z.walkFor <= 0) z.restFor = R(1.6, 3.6); }
    z.w += ((z.restFor > 0 ? 0 : 1) - z.w) * Math.min(1, dt * 2.2);
    z.ph += dt * TAU / z.t.cyc * (0.35 + 0.65 * z.w);
    z.x += z.dir * z.v * z.w * dt;
    z.blink -= dt;
    if (z.blink < 0) { z.shut = 0.14; z.blink = R(2, 6); }
    if (z.shut > 0) z.shut -= dt;
  }

  function leg(t, a, hipY) {
    const L = t.L;
    c.save();
    c.translate(0, hipY);
    c.rotate(a);
    c.beginPath();                                // trouser leg with a torn hem
    c.moveTo(-5.5, -2); c.lineTo(5.5, -2); c.lineTo(4.6, L - 8);
    c.lineTo(2.8, L - 5); c.lineTo(1.4, L - 8.5); c.lineTo(-0.4, L - 4.5);
    c.lineTo(-2.2, L - 8); c.lineTo(-4.4, L - 4.8); c.lineTo(-4.9, L - 8);
    c.closePath(); c.fill();
    c.fillRect(-2.3, L - 9, 4.6, 9);              // ankle
    c.translate(0, L);
    c.rotate(-a);                                 // the shoe stays flat on the ground
    c.beginPath(); c.ellipse(3, -2.4, 6.5, 2.8, 0, 0, TAU); c.fill();
    c.restore();
  }
  function arm(t, z, a0, off, hipY, tilt, back) {
    const L = t.arm;
    c.save();
    c.translate(0, hipY);
    c.rotate(tilt);
    c.translate(back ? -1 : 2, -t.T + 5 - (back ? 1.5 : 0));
    const a = a0 == null
      ? 1.25 + 0.2 * Math.sin(z.ph + off)                                   // hanging, swinging
      : a0 + 0.07 * Math.sin(z.ph * 2 + off) + (1 - z.w) * 0.22;           // reaching; droops at rest
    c.rotate(a - tilt);                           // the arm's angle is measured from the horizon
    c.beginPath();                                // sleeve, torn at the elbow
    c.moveTo(-3, -4.2); c.lineTo(L * 0.52, -3.6); c.lineTo(L * 0.52 + 2.5, -1.2);
    c.lineTo(L * 0.5, 0.6); c.lineTo(L * 0.53 + 1.5, 3); c.lineTo(L * 0.46, 4.2); c.lineTo(-3, 4.6);
    c.closePath(); c.fill();
    c.beginPath();                                // forearm and bony fingers
    c.moveTo(L * 0.45, -2.5); c.lineTo(L - 3, -2.3); c.lineTo(L + 3.5, -2.8); c.lineTo(L + 1, -0.9);
    c.lineTo(L + 5, 0); c.lineTo(L + 1, 1); c.lineTo(L + 3.6, 2.6); c.lineTo(L - 3, 2.8); c.lineTo(L * 0.45, 2.7);
    c.closePath(); c.fill();
    c.restore();
  }
  function body(t, z, hipY, tilt, lit) {
    const T = t.T, w = t.W / 2, H = t.H;
    c.save();
    c.translate(0, hipY);
    c.rotate(tilt);
    c.beginPath();                                // shirt: ragged hem, chest, shoulders, a slight hunch
    c.moveTo(-w + 1, 4);
    for (let i = t.hem.length - 1; i >= 0; i--) c.lineTo(t.hem[i][0], t.hem[i][1]);
    c.lineTo(w, -T * 0.45);
    c.quadraticCurveTo(w + 1.5, -T + 2, w - 4, -T);
    c.lineTo(-w + 5, -T - 1);
    c.quadraticCurveTo(-w - 2.5, -T + 2, -w - 0.5, -T + 14);
    c.closePath(); c.fill();
    c.fillRect(-1, -T - 6, 6, 8);                 // neck
    c.translate(4.5, -T - 4);
    c.rotate(0.3 + 0.1 * Math.sin(z.ph * 0.5 + 1));    // the head lolls forward
    const hx = H * 0.3, hy = -H * 0.95;
    c.beginPath(); c.arc(hx, hy, H, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(H * 0.75, -H * 0.2, H * 0.55, H * 0.42, 0.3, 0, TAU); c.fill();   // slack jaw
    c.beginPath(); c.ellipse(hx + H * 0.55, hy - H * 0.32, H * 0.5, H * 0.26, -0.25, 0, TAU); c.fill();   // heavy brow
    c.beginPath(); c.ellipse(hx - H * 0.45, hy + H * 0.05, H * 0.24, H * 0.34, 0.2, 0, TAU); c.fill();     // ear
    c.beginPath(); c.ellipse(hx - H * 0.2, hy - H * 0.92, H * 0.55, H * 0.2, -0.35, 0, TAU); c.fill();     // flat lumpy crown
    if (lit && z.shut <= 0) {                     // one glowing eye (we see them side on)
      const ex = hx + H * 0.55, ey = hy - H * 0.05;
      const g = c.createRadialGradient(ex, ey, 0, ex, ey, 7);
      g.addColorStop(0, `rgba(${COL.eye},.75)`);
      g.addColorStop(1, `rgba(${COL.eye},0)`);
      c.fillStyle = g;
      c.beginPath(); c.arc(ex, ey, 7, 0, TAU); c.fill();
      c.fillStyle = `rgb(${COL.eye})`;
      c.beginPath(); c.arc(ex, ey, 1.7, 0, TAU); c.fill();
    }
    c.restore();
  }
  function drawZombie(z, fill, dx, dy, lit) {
    const t = z.t;
    const swing = t.A * z.w * Math.sin(z.ph + (t.limp ? t.limp * Math.sin(z.ph) : 0));
    const hipY = -t.L * Math.cos(swing);          // stiff legs: the hips rise and fall with each step
    const tilt = t.lean + 0.045 * z.w * Math.sin(z.ph * 2) + 0.07 * (1 - z.w) * Math.sin(z.ph);
    c.save();
    c.translate(z.x + dx, HORIZON + dy);
    c.scale(z.dir * z.s, z.s);
    c.fillStyle = fill;
    leg(t, swing, hipY);
    arm(t, z, t.arms[1], 1.3, hipY, tilt, true);
    c.fillStyle = fill;
    body(t, z, hipY, tilt, lit);
    c.fillStyle = fill;
    leg(t, -swing, hipY);
    arm(t, z, t.arms[0], 0, hipY, tilt, false);
    c.restore();
  }

  /* ---------- mist rolling along the far field, over the zombies' legs ---------- */
  const mist = Array.from({ length: 6 }, (_, i) => ({ x: i * 330 + R(0, 140), y: R(688, 712), rx: R(220, 330), ry: R(20, 32), v: R(5, 11) }));
  let mistFill = null;
  function drawMist() {
    if (!mistFill) {
      mistFill = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      mistFill.addColorStop(0, `rgba(${COL.mist},.2)`);
      mistFill.addColorStop(1, `rgba(${COL.mist},0)`);
    }
    c.fillStyle = mistFill;
    mist.forEach((m) => {
      c.save(); c.translate(m.x, m.y); c.scale(m.rx, m.ry);
      c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill();
      c.restore();
    });
  }

  /* ---------- bats ---------- */
  const bats = [];
  let batIn = 1.2;
  function spawnFlock(corner) {
    corner = corner || BAT_CORNERS[Math.random() < BAT_MOON ? 0 : 1];
    const n = Math.random() < 0.55 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const d = R(0.72, 1);                                          // depth: 1 = nearest
      const col = COL.batNear.map((v, j) => Math.round(v + (COL.batFar[j] - v) * (1 - d) * 1.6));
      const lag = i * R(60, 130);
      bats.push({
        cn: corner, x: corner.side > 0 ? AW + 70 + lag : -70 - lag, y: corner.y + R(-50, 20),
        vx: -corner.side * 100, vy: 0, tx: corner.x, ty: corner.y, retarget: R(0.6, 1.2),
        t: 0, stay: R(9, 15) + i * R(0.6, 2), vmax: R(90, 125) * d, span: R(54, 74) * d,
        hz: R(4.3, 5.6) - 0.6 * d, fp: R(0, TAU), glide: 0, glideIn: R(1, 3), bank: 0, col: `rgb(${col})`,
      });
    }
  }
  function stepBat(b, dt) {
    const cn = b.cn;
    b.t += dt;
    // flit from one point of its corner to the next; when its time is up, back out over the edge
    if (b.t > b.stay) { b.tx = cn.side > 0 ? AW + 220 : -220; b.ty = cn.y - 80; }
    else if ((b.retarget -= dt) <= 0) {
      b.tx = cn.x + R(-cn.rx, cn.rx); b.ty = cn.y + R(-cn.ry, cn.ry); b.retarget = R(0.7, 1.6);
    }
    const dx = b.tx - b.x, dy = b.ty - b.y, dist = Math.hypot(dx, dy) || 1;
    const sp = b.vmax * Math.min(1, 0.45 + dist / 70);              // slows near a point, never hangs still
    const steer = Math.min(1, dt * 2.6);
    b.vx += (dx / dist * sp - b.vx) * steer;
    b.vy += (dy / dist * sp - b.vy) * steer;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.bank += (Math.max(-0.35, Math.min(0.35, b.vx / b.vmax * 0.3)) - b.bank) * Math.min(1, dt * 5);   // lean into the turn
    // flap, and now and then glide for a moment
    if (b.glide > 0) { b.glide -= dt; if (b.glide <= 0) b.glideIn = R(1.5, 4.5); }
    else { b.fp += dt * TAU * b.hz; b.glideIn -= dt; if (b.glideIn <= 0) b.glide = R(0.35, 0.8); }
  }
  function drawBat(b, fill, dy) {
    const f = b.glide > 0 ? 0.3 : Math.sin(b.fp);   // 1 = wings up, -1 = wings down
    const s = b.span / 46;
    c.save();
    c.translate(b.x, b.y + dy);
    c.rotate(b.bank);
    c.scale(s, s);
    c.fillStyle = fill || b.col;
    c.beginPath(); c.ellipse(0, 1, 3.4, 5.6, 0, 0, TAU); c.fill();      // body
    c.beginPath(); c.arc(0, -4.6, 2.9, 0, TAU); c.fill();                // head
    c.beginPath();                                                       // ears
    c.moveTo(-2.6, -5.5); c.lineTo(-2.2, -9.6); c.lineTo(-0.6, -6.8);
    c.lineTo(0.6, -6.8); c.lineTo(2.2, -9.6); c.lineTo(2.6, -5.5);
    c.closePath(); c.fill();
    for (let side = -1; side <= 1; side += 2) {
      c.save();
      c.translate(side * 2.2, -2);
      c.scale(side, 1);
      c.rotate(-f * 0.62);
      const tip = -2.5 + (f < 0 ? -f * 3 : 0);   // the wingtip flexes on the downstroke
      c.beginPath();
      c.moveTo(0, -1.2);
      c.quadraticCurveTo(8, -9, 15, -7.5);
      c.quadraticCurveTo(19, -6.5, 23, tip);
      c.quadraticCurveTo(19.5, -1.8, 18, 1.6);     // scalloped trailing edge
      c.quadraticCurveTo(15.5, -0.6, 12.6, 3);
      c.quadraticCurveTo(9.8, 0.6, 7, 4.2);
      c.quadraticCurveTo(4.5, 1.8, 0, 4.5);
      c.closePath(); c.fill();
      c.restore();
    }
    c.restore();
  }

  /* ---------- the scene ---------- */
  function update(dt) {
    zombies.forEach((z) => stepZombie(z, dt));
    for (let i = zombies.length - 1; i >= 0; i--) {
      const z = zombies[i];
      if (z.back && (z.x - z.side.edge) * z.side.dir <= 0) zombies.splice(i, 1);   // gone back out
    }
    if (!zombies.length && (zombieIn -= dt) <= 0) {
      const side = leftBusy() ? ZOMBIE_SIDES.right : pick([ZOMBIE_SIDES.left, ZOMBIE_SIDES.right]);
      makeZombie(side, side.edge, side.dir);
      zombieIn = R(ZOMBIE_GAP[0], ZOMBIE_GAP[1]);
    }
    mist.forEach((m) => { m.x += m.v * dt; if (m.x - m.rx > AW) m.x = -m.rx; });
    bats.forEach((b) => stepBat(b, dt));
    for (let i = bats.length - 1; i >= 0; i--) {
      const b = bats[i];
      if (b.t > b.stay && (b.cn.side > 0 ? b.x > AW + 90 : b.x < -90)) bats.splice(i, 1);
    }
    if (!bats.length && (batIn -= dt) <= 0) { spawnFlock(); batIn = R(BAT_GAP[0], BAT_GAP[1]); }
  }
  function draw() {
    if (!res) return;
    c.setTransform(res, 0, 0, res, 0, 0);
    c.clearRect(0, 0, AW, CANVAS_H);
    zombies.forEach((z) => {
      drawZombie(z, COL.rim, 2.2, -2.2, false);   // moonlit edge
      drawZombie(z, COL.zombie, 0, 0, true);
    });
    drawMist();
    bats.forEach((b) => { drawBat(b, COL.batRim, -1.4); drawBat(b, null, 0); });   // moonlit top edge, then the bat
    // the copy over the panel: the same picture, less the hedge
    if (!hedge.naturalWidth) return;
    const x = gx + artX();
    if (x !== ghostX) { ghostX = x; ghost.style.transform = `translate(${x}px, ${gy}px) scale(${k})`; }
    gc.globalCompositeOperation = 'copy';
    gc.drawImage(cv, 0, 0);
    gc.globalCompositeOperation = 'destination-out';
    gc.drawImage(hedge, 0, HEDGE_TOP * res, AW * res, hedge.naturalHeight * res);
    gc.globalCompositeOperation = 'source-over';
  }

  // start with one zombie already in the right-hand corner (Swifty opens the lesson on the left)
  makeZombie(ZOMBIE_SIDES.right, R(1290, 1420), -1);

  if (G.reduced) {
    // reduced motion: one still frame, the zombie standing, two bats against the moon
    zombies.forEach((z) => { z.w = 0; z.ph = 0; });
    [[1370, 150, 66], [1505, 212, 52]].forEach(([x, y, span], i) => bats.push({
      x, y, span, fp: i * 2, glide: 0, bank: 0.06, col: `rgb(${COL.batNear})`,
    }));
  } else {
    let last = 0;
    const loop = (now) => {
      requestAnimationFrame(loop);
      if (startEl.style.display !== 'none' || G.Life.hold) { last = 0; return; }   // the start screen covers it
      if (last && now - last < 1000 / FPS - 4) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / FPS;
      last = now;
      update(dt);
      draw();
      if (G.Scenery) G.Scenery.frame(dt);   // the clouds, trees and grass (js/bg_scenery.js), in the same frames
    };
    requestAnimationFrame(loop);
  }
  addEventListener('resize', sizeCanvas);
  hedge.addEventListener('load', draw);
  sizeCanvas();

  G.Life = { zombies, bats, update, draw, spawnFlock, hold: false };
})();
