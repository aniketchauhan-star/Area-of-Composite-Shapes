/* Synth: builds every sound in the game as sample data, so the game ships no
   sound files and works offline. Natural timbres come from simple physical
   models: struck bars and bells (decaying modes), plucked strings
   (Karplus–Strong) and shaped noise for paper, air and sizzle.
   G.Synth(sampleRate) returns the builders. Everything here is plain math on
   Float32Array; the Web Audio side is in audio.js and music.js. */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const LN1000 = Math.log(1000); // decay to -60 dB
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* seeded noise: every load sounds the same */
  function rng(seed) {
    let a = (seed * 2654435761) >>> 0 || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
    };
  }

  window.G = window.G || {};
  G.mtof = mtof;

  G.Synth = function (sr) {
    const len = (s) => Math.max(1, Math.ceil(s * sr));
    const buf = (s) => new Float32Array(len(s));

    function noise(n, seed) { const R = rng(seed); const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = R(); return x; }

    /* RBJ biquad, in place. f is Hz, or u(0..1) => Hz for a sweep. */
    function filt(x, type, f, q = 0.707) {
      const n = x.length, fn = typeof f === 'function' ? f : null;
      let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      const set = (fc) => {
        fc = Math.max(20, Math.min(fc, sr * 0.45));
        const w = TAU * fc / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
        if (type === 'lp') { b0 = (1 - cs) / 2 / a0; b1 = (1 - cs) / a0; b2 = b0; }
        else if (type === 'hp') { b0 = (1 + cs) / 2 / a0; b1 = -(1 + cs) / a0; b2 = b0; }
        else { b0 = al / a0; b1 = 0; b2 = -al / a0; } // band-pass, 0 dB peak
        a1 = -2 * cs / a0; a2 = (1 - al) / a0;
      };
      set(fn ? fn(0) : f);
      for (let i = 0; i < n; i++) {
        if (fn && (i & 31) === 0) set(fn(i / n));
        const xi = x[i], y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = xi; y2 = y1; y1 = y; x[i] = y;
      }
      return x;
    }
    /* multiply by an envelope fn(t seconds) */
    function env(x, fn) { for (let i = 0; i < x.length; i++) x[i] *= fn(i / sr); return x; }
    function mix(out, x, at = 0, g = 1) {
      const s0 = Math.round(at * sr), n = Math.min(x.length, out.length - s0);
      for (let i = 0; i < n; i++) out[s0 + i] += x[i] * g;
      return out;
    }
    function norm(x, peak = 0.9) {
      let m = 0;
      for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; }
      if (m > 0) { const k = peak / m; for (let i = 0; i < x.length; i++) x[i] *= k; }
      return x;
    }
    /* soft edges: no clicks at start or end */
    function edges(x, a = 0.001, r = 0.008) {
      const na = Math.min(x.length, len(a)), nr = Math.min(x.length, len(r));
      for (let i = 0; i < na; i++) x[i] *= i / na;
      for (let i = 0; i < nr; i++) x[x.length - 1 - i] *= i / nr;
      return x;
    }
    /* rise for `a` s, then fall to zero by the end (curve > 1 = faster fall) */
    const swell = (a, d, curve = 2) => (t) => (t < a ? t / a : Math.pow(Math.max(0, 1 - (t - a) / (d - a)), curve));

    /* Struck modes: parts = [[ratio, amp, t60]] added into out at time `at`. */
    function modes(out, at, f0, parts, attack = 0) {
      const s0 = Math.round(at * sr);
      for (const [r, a, t60] of parts) {
        const f = f0 * r;
        if (f > sr * 0.45 || !a) continue;
        const c = Math.cos(TAU * f / sr), s = Math.sin(TAU * f / sr), k = Math.exp(-LN1000 / (t60 * sr));
        const n = Math.min(out.length - s0, len(t60));
        const an = attack ? 1 / (attack * sr) : 0;
        let re = 1, im = 0, e = a;
        for (let i = 0; i < n; i++) {
          out[s0 + i] += e * im * (an && i * an < 1 ? i * an : 1);
          const t = re * c - im * s; im = re * s + im * c; re = t;
          e *= k;
        }
      }
      return out;
    }
    /* a short burst of filtered noise: mallet, hammer, finger, impact */
    function click(dur, type, f, q, seed) {
      const x = filt(noise(len(dur), seed), type, f, q);
      return env(x, (t) => Math.pow(Math.max(0, 1 - t / dur), 2));
    }
    /* sine with a pitch curve f(t) and amplitude curve a(t) */
    function sweep(dur, f, a) {
      const x = buf(dur);
      let ph = 0;
      for (let i = 0; i < x.length; i++) { const t = i / sr; ph += TAU * f(t) / sr; x[i] = Math.sin(ph) * a(t); }
      return x;
    }

    /* ---------- instruments ---------- */

    /* celesta / music box: bright, bell-like, rings */
    function celesta(m) {
      const f = mtof(m), k = Math.sqrt(523 / f);
      const out = buf(2.1 * k + 0.2);
      modes(out, 0, f, [[1, 1, 2.0 * k], [2, 0.16, 0.9 * k], [3, 0.05, 0.45 * k], [4.07, 0.1, 0.22 * k], [5.43, 0.045, 0.12 * k], [8.2, 0.02, 0.05]], 0.0012);
      mix(out, click(0.005, 'hp', 2600, 0.7, m), 0, 0.05);
      return norm(edges(out), 0.9);
    }
    /* marimba: warm wooden bar, tuned overtone at ~4x; damp < 1 mutes it */
    function marimba(m, damp = 1) {
      const f = mtof(m), k = Math.pow(440 / f, 0.6);
      const out = buf(1.0 * k * damp + 0.1);
      modes(out, 0, f, [[1, 1, 0.85 * k * damp], [3.93, 0.3, 0.16 * k * damp], [9.2, 0.07, 0.05 * damp]], 0.0008);
      mix(out, click(0.008, 'lp', 1400, 0.8, m + 3), 0, 0.12);
      return norm(edges(out), 0.9);
    }
    /* glockenspiel: free steel bar (ratios 1, 2.76, 5.40, 8.93) */
    function glock(m) {
      const f = mtof(m);
      const out = buf(1.7);
      modes(out, 0, f, [[1, 1, 1.6], [2.76, 0.3, 0.4], [5.4, 0.12, 0.13], [8.93, 0.05, 0.05]], 0.0006);
      mix(out, click(0.003, 'hp', 4000, 0.7, m + 5), 0, 0.04);
      return norm(edges(out), 0.9);
    }
    /* plucked string (Karplus–Strong), exactly tuned with an all-pass */
    function pluck(f, dur, t60, bright, seed) {
      const D = sr / f - 0.5, N = Math.max(2, Math.floor(D - 0.1)), fr = D - N, C = (1 - fr) / (1 + fr);
      const line = new Float32Array(N), R = rng(seed);
      let lp = 0, mean = 0;
      for (let i = 0; i < N; i++) { lp += bright * (R() - lp); line[i] = lp; mean += lp; }
      mean /= N;
      for (let i = 0; i < N; i++) line[i] -= mean;
      const rho = Math.pow(0.001, 1 / (f * t60));
      const out = buf(dur);
      let p = 0, prev = 0, ax = 0, ay = 0;
      for (let n = 0; n < out.length; n++) {
        const r = line[p];
        const u = rho * 0.5 * (r + prev);
        prev = r;
        const v = C * u + ax - C * ay; ax = u; ay = v;
        line[p] = v; out[n] = v;
        if (++p === N) p = 0;
      }
      return out;
    }
    /* pizzicato string: pluck + finger thump, softened */
    function pizz(m, t60, bright) {
      const f = mtof(m);
      const out = pluck(f, Math.min(2.2, t60 + 0.3), t60, bright, m * 7 + 1);
      mix(out, click(0.006, 'lp', 900, 0.7, m + 11), 0, 0.15);
      filt(out, 'lp', Math.min(7000, f * 14), 0.6);
      return norm(edges(out, 0.0005, 0.05), 0.9);
    }
    /* church bell: hum, prime, minor-third tierce, quint, nominal... */
    function bell(m) {
      const f = mtof(m);
      const out = buf(5.5);
      modes(out, 0, f, [[0.5, 0.45, 5.5], [1, 0.7, 4], [1.19, 0.45, 3], [1.5, 0.25, 2.4], [2, 0.8, 2.6], [2.52, 0.22, 1.5], [3.01, 0.18, 1.1], [4.17, 0.09, 0.6]], 0.002);
      mix(out, click(0.01, 'bp', 1800, 1, m), 0, 0.08);
      filt(out, 'lp', 2400, 0.7); // far away
      return norm(edges(out, 0.002, 0.3), 0.9);
    }
    /* owl: "hoo... hoo-hoo", breathy and far */
    function owl() {
      const out = buf(2.0), f0 = 405;
      const hoot = (at, d, bend, seed) => {
        const a = (t) => Math.min(1, t / 0.06) * Math.min(1, Math.max(0, d - t) / 0.13);
        const x = sweep(d, (t) => f0 * (0.9 + 0.1 * Math.min(1, t / 0.07)) * (1 - bend * Math.max(0, (t / d - 0.55) / 0.45)), a);
        for (let i = 0; i < x.length; i++) x[i] += 0.1 * x[i] * x[i]; // a little 2nd harmonic
        mix(out, x, at, 1);
        const b = filt(noise(len(d), seed), 'bp', f0, 5);
        mix(out, env(b, a), at, 2.6);
      };
      hoot(0, 0.42, 0.04, 71); hoot(0.64, 0.2, 0.02, 72); hoot(0.92, 0.6, 0.09, 73);
      filt(out, 'lp', 1500, 0.7);
      return norm(edges(out), 0.9);
    }
    /* a cricket: chirps of 3–4 pulses near fc, looped seamlessly */
    function cricket(seed, fc, dur, every) {
      const out = buf(dur), R = rng(seed);
      let t = 0.15 + Math.abs(R()) * 0.4;
      while (t < dur - 0.25) {
        const pulses = 3 + (R() > 0.2 ? 1 : 0), f = fc * (1 + 0.006 * R());
        for (let p = 0; p < pulses; p++) {
          const s0 = Math.round((t + p * 0.033) * sr), n = len(0.024), amp = 0.8 + 0.2 * R();
          for (let i = 0; i < n; i++) { const tt = i / sr; out[s0 + i] += amp * Math.sin(TAU * f * tt) * Math.min(1, tt / 0.004) * Math.exp(-tt / 0.0075); }
        }
        t += every * (0.85 + 0.35 * Math.abs(R()));
      }
      return norm(out, 0.9);
    }

    /* Reverb impulse: early reflections + a darkening, decaying noise tail. */
    function impulse(t60, seed, pre = 0.012, dark = 1) {
      const n = len(t60 + pre), p0 = len(pre), out = [];
      for (let c = 0; c < 2; c++) {
        const x = new Float32Array(n), R = rng(seed + c * 101);
        let lp = 0;
        for (let i = p0; i < n; i++) {
          const t = (i - p0) / sr, k = 0.08 + 0.85 * Math.exp(-t * 2.6 * dark);
          lp += k * (R() - lp);
          x[i] = lp * Math.exp(-LN1000 * t / t60);
        }
        for (let j = 0; j < 7; j++) { // early reflections
          const at = p0 + len(0.004 + Math.abs(R()) * 0.045);
          if (at < n) x[at] += R() * 0.5 * (1 - j / 8);
        }
        out.push(x);
      }
      return out;
    }

    /* ---------- sound effects: each returns mono sample data ---------- */
    const fx = {
      /* every tap: a soft wooden "tock" (3 variants) */
      tap(v) {
        const out = buf(0.08), f = [1650, 1520, 1780][v % 3];
        modes(out, 0.001, f, [[1, 0.55, 0.045], [1.73, 0.28, 0.025], [0.52, 0.32, 0.055]]);
        mix(out, click(0.004, 'bp', 3200, 1.1, 10 + v), 0, 0.7);
        return norm(edges(out), 0.9);
      },
      /* answer box opens: a card "fwip" */
      open() {
        const d = 0.15, out = buf(d + 0.02);
        const n = filt(noise(len(d), 21), 'bp', (u) => 1200 + 2800 * u, 1.1);
        mix(out, env(n, swell(0.035, d, 2)), 0, 1);
        modes(out, 0, 2400, [[1, 0.1, 0.03]]);
        return norm(edges(out), 0.9);
      },
      /* pick up a card: a quick rising swish and a light tick */
      pick() {
        const d = 0.17, out = buf(d + 0.02);
        const n = filt(noise(len(d), 31), 'bp', (u) => 900 * Math.pow(3.2, u), 1.4);
        mix(out, env(n, (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t / d)), 2)), 0, 1);
        modes(out, 0, 2900, [[1, 0.14, 0.018], [1.5, 0.06, 0.012]]);
        return norm(edges(out), 0.9);
      },
      /* card slides back to its place */
      drop() {
        const d = 0.24, out = buf(d + 0.02);
        const n = filt(noise(len(d), 37), 'bp', (u) => 1900 * Math.pow(0.42, u), 0.9);
        mix(out, env(n, swell(0.03, d, 1.6)), 0, 1);
        modes(out, d - 0.04, 900, [[1, 0.05, 0.04]]);
        return norm(edges(out), 0.9);
      },
      /* card clicks into its slot: wooden clack + a little chime (3 notes) */
      snap(v) {
        const out = buf(1.2);
        mix(out, click(0.005, 'hp', 1800, 0.8, 41 + v), 0, 0.5);
        modes(out, 0, 520, [[1, 0.6, 0.09], [2.52, 0.35, 0.05], [4.77, 0.16, 0.025], [0.36, 0.45, 0.12]]);
        mix(out, celesta([86, 89, 93][v % 3]), 0.045, 0.32);
        return norm(edges(out), 0.9);
      },
      /* right answer: marimba D5 -> A5, glockenspiel sparkle */
      correct() {
        const out = buf(1.8);
        mix(out, marimba(74), 0, 0.75);
        mix(out, marimba(81), 0.09, 0.9);
        mix(out, glock(93), 0.16, 0.22);
        mix(out, glock(98), 0.2, 0.1);
        return norm(out, 0.9);
      },
      /* wrong answer: gentle "uh-uh", two muted wooden notes going down */
      wrong() {
        const out = buf(0.7);
        mix(out, marimba(57, 0.3), 0, 0.9);
        mix(out, marimba(53, 0.3), 0.14, 0.85);
        mix(out, click(0.012, 'lp', 600, 0.7, 51), 0, 0.25);
        return norm(edges(out), 0.9);
      },
      /* label lands: a soft bubble pop (pitch rises as it closes) */
      pop(v) {
        const f0 = [640, 720, 800][v % 3];
        const x = sweep(0.07, (t) => f0 * (1 + 1.1 * Math.min(1, t / 0.03)), (t) => Math.min(1, t / 0.0015) * Math.exp(-t / 0.013));
        mix(x, click(0.002, 'hp', 3000, 0.7, 61 + v), 0, 0.15);
        return norm(edges(x), 0.9);
      },
      /* outline being drawn: pencil on paper (stretched or cut to the stroke) */
      draw(v) {
        const d = 1.2, n = len(d), R = rng(81 + v);
        const x = filt(filt(noise(n, 82 + v), 'hp', 1500, 0.7), 'bp', 3600, 0.75);
        let g = 0.5, tgt = 0.5;
        const step = len(0.011);
        for (let i = 0; i < n; i++) {
          if (i % step === 0) tgt = 0.3 + 0.7 * Math.pow(Math.abs(R()), 1.5);
          g += (tgt - g) * 0.006;
          const t = i / sr;
          x[i] *= g * Math.min(1, t / 0.05) * (0.75 + 0.25 * Math.sin(TAU * 2.7 * t + v));
        }
        modes(x, 0, 3100, [[1, 0.05, 0.02]]);
        return norm(edges(x, 0.002, 0.15), 0.9);
      },
      /* scene change: an air swoosh (panned left to right on playback) */
      whoosh() {
        const d = 0.7, x = noise(len(d), 91);
        filt(x, 'bp', (u) => 320 + 1500 * Math.pow(Math.sin(Math.PI * u), 1.4), 0.8);
        filt(x, 'lp', 4200, 0.7);
        env(x, (t) => { const u = t / d, p = 0.45; return u < p ? Math.pow(u / p, 2) : Math.pow(Math.max(0, (1 - u) / (1 - p)), 1.6); });
        return norm(edges(x), 0.9);
      },
      /* a number flies into the sum: short airy zip */
      fly() {
        const d = 0.3, x = noise(len(d), 95);
        filt(x, 'bp', (u) => 1400 * Math.pow(2.2, u), 2.2);
        env(x, (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t / d)), 2));
        return norm(edges(x), 0.9);
      },
      /* Play: harp sweep up a D-minor chord, soft boom, shimmer, chime */
      activate() {
        const out = buf(2.8);
        [50, 53, 57, 62, 65, 69, 74, 77, 81].forEach((m, i) =>
          mix(out, norm(pluck(mtof(m), 2.0, 1.7, 0.6, 100 + i)), i * 0.048, 0.5 - i * 0.02));
        mix(out, sweep(0.8, (t) => 78 - 34 * Math.min(1, t / 0.5), (t) => Math.min(1, t / 0.01) * Math.exp(-t / 0.18)), 0, 0.55);
        const sh = filt(noise(len(1.6), 101), 'bp', 7200, 1.4);
        mix(out, env(sh, swell(0.35, 1.6, 2)), 0.25, 0.35);
        mix(out, celesta(86), 0.44, 0.42);
        mix(out, glock(93), 0.5, 0.2);
        return norm(edges(out, 0.001, 0.2), 0.9);
      },
      /* shapes join: magnetic thunk + sparkles */
      fuse() {
        const out = buf(1.7), R = rng(111);
        mix(out, sweep(0.35, (t) => 150 - 90 * Math.min(1, t / 0.18), (t) => Math.min(1, t / 0.003) * Math.exp(-t / 0.07)), 0, 0.9);
        mix(out, click(0.004, 'hp', 2200, 0.8, 112), 0, 0.3);
        mix(out, celesta(81), 0.04, 0.32);
        mix(out, celesta(86), 0.05, 0.3);
        const pent = [86, 89, 91, 93, 96, 98];
        for (let i = 0; i < 8; i++) mix(out, glock(pent[Math.floor(Math.abs(R()) * pent.length)]), 0.08 + i * 0.07 + Math.abs(R()) * 0.03, 0.12 - i * 0.008);
        return norm(edges(out, 0.001, 0.2), 0.9);
      },
      /* a shape lifts: rising air + three rising notes */
      lift() {
        const out = buf(1.5);
        const n = filt(noise(len(0.45), 121), 'bp', (u) => 500 * Math.pow(6, u), 1.0);
        mix(out, env(n, (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t / 0.45)), 2)), 0, 0.7);
        mix(out, celesta(81), 0.05, 0.35); mix(out, celesta(86), 0.13, 0.3); mix(out, celesta(89), 0.21, 0.28);
        return norm(edges(out, 0.001, 0.2), 0.9);
      },
      /* laser cut: sizzle and crackle over an electric hum */
      laser() {
        const d = 0.95, n = len(d), R = rng(131), out = buf(d);
        const hiss = filt(filt(noise(n, 132), 'hp', 3500, 0.7), 'bp', 6200, 0.6);
        let spark = 0;
        for (let i = 0; i < n; i++) {
          if (R() > 0.9965) spark = 1 + 2 * Math.abs(R());
          spark *= 0.9985;
          hiss[i] *= 0.45 + spark;
        }
        mix(out, hiss, 0, 1);
        const hum = buf(d);
        for (let i = 0; i < n; i++) {
          const t = i / sr; let s = 0;
          for (let h = 1; h <= 12; h++) s += Math.sin(TAU * 110 * h * t) / h;
          hum[i] = s * (0.8 + 0.2 * Math.sin(TAU * 9 * t));
        }
        mix(out, filt(hum, 'lp', 1700, 0.8), 0, 0.12);
        mix(out, sweep(d, (t) => 3150 + 25 * Math.sin(TAU * 7 * t), () => 1), 0, 0.05);
        env(out, (t) => Math.min(1, t / 0.02) * Math.min(1, Math.max(0, d - t) / 0.14));
        return norm(out, 0.9);
      },
      /* pieces part: a crack, then a short slide apart */
      split() {
        const out = buf(0.42);
        mix(out, click(0.012, 'bp', 2500, 1, 141), 0, 0.7);
        modes(out, 0, 760, [[1, 0.5, 0.05], [2.3, 0.3, 0.03]]);
        const n = filt(noise(len(0.3), 142), 'bp', (u) => 1400 * Math.pow(0.4, u), 1.2);
        mix(out, env(n, swell(0.02, 0.3, 1.8)), 0.01, 0.6);
        return norm(edges(out), 0.9);
      },
      /* activity complete: marimba arpeggio up, then a wind-chime cascade */
      success() {
        const out = buf(2.6);
        [74, 78, 81, 86].forEach((m, i) => mix(out, marimba(m), i * 0.085, 0.7 + i * 0.07));
        mix(out, glock(98), 0.34, 0.25); mix(out, glock(93), 0.34, 0.2);
        [98, 96, 93, 91, 89, 86, 84, 81].forEach((m, i) => mix(out, glock(m), 0.44 + i * 0.05, 0.09 - i * 0.006));
        return norm(edges(out, 0.001, 0.2), 0.9);
      },
      /* the whole lesson is done: a party popper (2 variants, one per side).
         A sharp crack of air, the tube's thump, paper rustling as it spreads,
         and a few high bell glints falling like the pieces (D major, as in success). */
      confetti(v) {
        const out = buf(1.7);
        mix(out, click(0.022, 'bp', 2300 + 350 * v, 0.55, 161 + v), 0, 1);
        mix(out, click(0.006, 'hp', 5200, 0.7, 163 + v), 0, 0.5);
        mix(out, sweep(0.14, (t) => 190 * Math.pow(0.45, t / 0.14), (t) => Math.min(1, t / 0.002) * Math.exp(-t / 0.04)), 0, 0.5);
        const d = 1.35, n = len(d), R = rng(165 + v), stp = len(0.017);
        const x = filt(filt(noise(n, 167 + v), 'hp', 2600, 0.7), 'bp', 5600, 0.55);
        let g = 0.6, tgt = 0.6;
        for (let i = 0; i < n; i++) {
          if (i % stp === 0) tgt = 0.25 + 0.75 * Math.abs(R());
          g += (tgt - g) * 0.01;
          const t = i / sr;
          x[i] *= g * Math.min(1, t / 0.03) * Math.pow(Math.max(0, 1 - t / d), 2.4);
        }
        mix(out, x, 0.012, 0.6);
        (v ? [102, 98, 105, 93, 97] : [98, 105, 102, 97, 93]).forEach((m, i) => mix(out, glock(m), 0.06 + i * 0.075, 0.16 - i * 0.02));
        return norm(edges(out, 0.0005, 0.12), 0.9);
      },
      /* both ways give the same area: two soft bells */
      equal() {
        const out = buf(2.0);
        mix(out, glock(81), 0, 0.5); mix(out, celesta(81), 0, 0.4);
        mix(out, glock(86), 0.15, 0.5); mix(out, celesta(86), 0.15, 0.4);
        return norm(edges(out, 0.001, 0.2), 0.9);
      },
    };

    return { sr, fx, celesta, pizz, bell, owl, cricket, impulse, mtof };
  };
})();
