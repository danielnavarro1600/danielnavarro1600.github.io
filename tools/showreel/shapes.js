// Utilidades matemáticas y formas que las cuentas del showreel pueden
// adoptar (el retrato, las cifras…). Todo es determinista: la misma semilla
// da siempre el mismo resultado, así que cada render sale idéntico.
window.Shapes = (() => {
  'use strict';
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;
  const smooth = p => p * p * (3 - 2 * p);
  const smoother = p => p * p * p * (p * (p * 6 - 15) + 10);
  const eOut = p => 1 - Math.pow(1 - p, 3);
  const eOut5 = p => 1 - Math.pow(1 - p, 5);
  const eIn = p => p * p * p;
  const eInOut = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const eBack = p => 1 + 2.5 * Math.pow(p - 1, 3) + 1.5 * Math.pow(p - 1, 2);
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(n, seed) {
    const a = new Uint32Array(n), r = rng(seed);
    for (let i = 0; i < n; i++) a[i] = i;
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // Interpolación cúbica monótona por claves [t, v1, v2…]: pasa por todas,
  // sin rebotes, y se detiene con suavidad en los máximos y mínimos
  function track(K) {
    const n = K.length, m = K[0].length - 1, tan = K.map(() => new Float64Array(m));
    for (let j = 0; j < m; j++) {
      const d = [];
      for (let i = 0; i < n - 1; i++) d.push((K[i + 1][j + 1] - K[i][j + 1]) / (K[i + 1][0] - K[i][0]));
      for (let i = 1; i < n - 1; i++) {
        if (d[i - 1] * d[i] <= 0) continue;
        const h0 = K[i][0] - K[i - 1][0], h1 = K[i + 1][0] - K[i][0], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
        tan[i][j] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }
    return t => {
      if (t <= K[0][0]) return K[0].slice(1);
      if (t >= K[n - 1][0]) return K[n - 1].slice(1);
      let i = 0; while (t > K[i + 1][0]) i++;
      const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, u2 = u * u, u3 = u2 * u, o = [];
      for (let j = 0; j < m; j++) o.push((2 * u3 - 3 * u2 + 1) * K[i][j + 1] + (u3 - 2 * u2 + u) * h * tan[i][j] + (3 * u2 - 2 * u3) * K[i + 1][j + 1] + (u3 - u2) * h * tan[i + 1][j]);
      return o;
    };
  }

  // El retrato: puntos guardados por portrait.py → [x, y, luz] con y hacia
  // arriba y alto 1, centrado
  function portrait(name) {
    const P = window.PORTRAIT, S = P[name], raw = Uint8Array.from(atob(S.d), c => c.charCodeAt(0));
    const xy = new Uint16Array(raw.buffer, 0, S.n * 2), out = new Float32Array(S.n * 3), asp = P.w / P.h;
    for (let i = 0; i < S.n; i++) {
      out[i * 3] = (xy[i * 2] / 65535 - .5) * asp;
      out[i * 3 + 1] = .5 - xy[i * 2 + 1] / 65535;
      out[i * 3 + 2] = raw[S.n * 4 + i] / 255;
    }
    return out;
  }

  // Un texto relleno de n puntos bien repartidos (centroides de Voronoi).
  // Devuelve { p: [x, y…], w } con alto de mayúscula ≈ 1 y centrado
  function glyphs(text, n, seed, font = 'Instrument Serif') {
    const S = 300, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    const f = `${S}px "${font}"`; g.font = f;
    const m = g.measureText(text), pad = 8;
    const w = c.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2;
    const h = c.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2;
    g.font = f; g.fillStyle = '#fff'; g.fillText(text, pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
    const im = g.getImageData(0, 0, w, h).data, on = [];
    for (let i = 0; i < w * h; i++) if (im[i * 4 + 3] > 127) on.push(i);
    const r = rng(seed), px = new Float32Array(n), py = new Float32Array(n);
    for (let i = 0; i < n; i++) { const k = on[Math.floor(r() * on.length)]; px[i] = k % w + r(); py[i] = Math.floor(k / w) + r(); }
    // Rejilla de vecinos: cada píxel busca su punto más cercano
    const cell = Math.max(2, Math.sqrt(on.length / n) * 1.6), gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
    for (let it = 0; it < 14; it++) {
      const head = new Int32Array(gw * gh).fill(-1), next = new Int32Array(n);
      for (let i = 0; i < n; i++) { const k = Math.min(gh - 1, py[i] / cell | 0) * gw + Math.min(gw - 1, px[i] / cell | 0); next[i] = head[k]; head[k] = i; }
      const sx = new Float32Array(n), sy = new Float32Array(n), sc = new Float32Array(n);
      for (const k of on) {
        const x = k % w + .5, y = (k / w | 0) + .5, cx = x / cell | 0, cy = y / cell | 0;
        let best = 1e9, bi = -1;
        for (let R = 1; R < 5 && bi < 0; R++) for (let v = Math.max(0, cy - R); v <= Math.min(gh - 1, cy + R); v++) for (let u = Math.max(0, cx - R); u <= Math.min(gw - 1, cx + R); u++)
          for (let i = head[v * gw + u]; i >= 0; i = next[i]) { const d = (px[i] - x) ** 2 + (py[i] - y) ** 2; if (d < best) { best = d; bi = i; } }
        if (bi >= 0) { sx[bi] += x; sy[bi] += y; sc[bi]++; }
      }
      for (let i = 0; i < n; i++) if (sc[i]) { px[i] = sx[i] / sc[i]; py[i] = sy[i] / sc[i]; }
    }
    const k = 1 / (h - pad * 2), p = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { p[i * 2] = (px[i] - w / 2) * k; p[i * 2 + 1] = (h / 2 - py[i]) * k; }
    return { p, w: (w - pad * 2) * k };
  }
  return { clamp, seg, lerp, smooth, smoother, eOut, eOut5, eIn, eInOut, eBack, rng, shuffle, track, portrait, glyphs };
})();
