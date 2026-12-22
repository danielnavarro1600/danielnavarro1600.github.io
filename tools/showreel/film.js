// La película: qué hace cada cuenta, la cámara y la luz en cada instante.
//
// La idea es una sola: miles de cuentas flotan en el espacio y parecen
// ruido hasta que la cámara llega al punto desde el que encajan. El truco
// es real, no un efecto: cada cuenta está colocada sobre la recta que va de
// ese punto de vista a su sitio en la figura (una anamorfosis), y en cuanto
// la figura encaja la cuenta se desliza por esa recta hasta quedar en su
// plano, un movimiento que desde ahí no se ve.
//
// Todo depende solo del segundo t: Film.frame(t) da siempre el mismo
// fotograma. La música va a 120 pulsaciones por minuto (compás de 2 s) y los
// momentos en que algo encaja están en CLICK.
window.createFilm = (V, W, H) => {
  'use strict';
  const { clamp, seg, lerp, smooth, smoother, eOut, eOut5, eIn, eInOut, rng, shuffle, track, portrait, glyphs } = window.Shapes;
  const DURATION = 60;
  const T = { intro: [0, 8], face: [8, 13.6], flow: [13.6, 24], c02: [24, 32], fte: [32, 34], c01: [34, 39], edu: [39, 42], career: [42, 47], certs: [47, 51], world: [51, 55], close: [55, 60] };
  const CLICK = { face: 8, cube: 20, one: 22, n80: 27, n90: 31, fte: 32.5, nine: 37, certs: 49, ink: 57 };
  const HOPS = [43, 44, 45, 46];
  const RINGS = [39.5, 40, 40.5];
  const NODE = k => 34.5 + k * .25;          // cuándo se enciende cada dominio
  const F = Math.min(W, H) / 2 / Math.tan(17.5 * Math.PI / 180);
  const N = 20000, S = 6;                       // cuentas · datos por cuenta: x y z radio brillo tono
  const DEG = Math.PI / 180;

  // ===================================================================
  // CÁMARA: órbita alrededor de un punto (lx, ly, lz)
  // ===================================================================
  const A1 = 200 * DEG, SEP = 6.5;             // las dos torres del caso 02
  const TB = [Math.cos(A1) * SEP, 0, -Math.sin(A1) * SEP];
  // t, giro°, altura°, distancia, mira xyz, encuadre [x, y], balanceo°, apertura · v: encuadre y distancia en vertical
  const KEYS = [
    { t: 0, az: -98, el: 5, d: 3.0, s: [0, 0], ap: 1.1 },
    { t: 2.4, az: -94, el: 6, d: 3.5, s: [0, 0], ap: 1.1 },
    { t: 5, az: -72, el: 15, d: 9.2, s: [-.05, 0], ap: .6, v: { s: [0, .05] } },
    { t: 7.2, az: -14, el: 3, d: 10, s: [-.44, 0], ap: .3, v: { s: [0, .31] } },
    { t: 8, az: 0, el: 0, d: 10, s: [-.5, 0], ap: .03, v: { s: [0, .34] } },
    { t: 9.2, az: 1.5, el: .4, d: 9.9, s: [-.5, 0], ap: .12, v: { s: [0, .34] } },
    { t: 13, az: 7, el: 2, d: 9.3, s: [-.5, 0], ap: .3, v: { s: [0, .34] } },
    { t: 14.2, az: 3, el: 0, d: 5.4, s: [0, .2], ap: .16, roll: 0 },
    { t: 16, az: 0, el: 0, d: 5.4, s: [0, .2], ap: .1, roll: 9 },
    { t: 17.6, az: 4, el: 3, d: 6.2, s: [0, .2], ap: .1, roll: 4 },
    { t: 20, az: 90, el: 0, d: 10.5, s: [.38, 0], ap: .35, v: { s: [0, .2], d: 10.5 } },
    { t: 21, az: 118, el: 14, d: 9.4, s: [.39, 0], ap: .5, v: { s: [0, .2] } },
    { t: 22, az: 142, el: 10, d: 7, s: [0, .24], ap: .8, v: { s: [0, .16] } },
    { t: 24, az: 160, el: 6, d: 6.4, s: [0, .24], ap: .9, v: { s: [0, .16] } },
    { t: 25.6, az: 176, el: 13, d: 9.6, s: [.42, 0], ap: .3, v: { s: [0, -.37], d: 11 } },
    { t: 27, az: 200, el: 4, d: 10, s: [.45, -.02], ap: .05, v: { s: [0, -.3], d: 10.6 } },
    { t: 28.2, az: 206, el: 4, d: 9.8, s: [.45, -.02], ap: .2, v: { s: [0, -.3], d: 10.4 } },
    { t: 29.5, az: 258, el: 6, d: 11.2, l: [TB[0] * .82, .2, TB[2] * .82], s: [.36, -.02], ap: .25, v: { s: [0, -.26], d: 12 } },
    { t: 31, az: 290, el: 4, d: 10, l: TB, s: [.45, -.02], ap: .05, v: { s: [0, -.3], d: 10.6 } },
    { t: 31.7, az: 293, el: 4, d: 9.8, l: TB, s: [.4, -.02], ap: .2, v: { s: [0, -.25], d: 10.4 } },
    { t: 32.5, az: 330, el: 2, d: 9.6, l: TB, s: [-.44, 0], ap: .08, v: { s: [0, .3], d: 9.8 } },
    { t: 33.7, az: 336, el: 3, d: 9.2, l: TB, s: [-.44, 0], ap: .25, v: { s: [0, .3], d: 9.4 } },
    { t: 34.8, az: 376, el: 12, d: 9, l: [0, 0, 0], s: [.4, 0], ap: .4, v: { s: [0, .34], d: 10.5 } },
    { t: 37, az: 470, el: 87.5, d: 10.4, l: [0, 0, 0], s: [.46, 0], ap: .05, v: { s: [0, .34], d: 11.6 } },
    { t: 38.6, az: 478, el: 84, d: 10, l: [0, 0, 0], s: [.46, 0], ap: .12, v: { s: [0, .34], d: 11.2 } },
    { t: 40.3, az: 535, el: 4, d: 11.4, l: [0, 0, 0], s: [0, .1], ap: .5, v: { s: [0, .02], d: 12.2 } },
    { t: 41.6, az: 545, el: 4, d: 11, l: [0, 0, 0], s: [0, .1], ap: .5, v: { s: [0, .02], d: 11.9 } },
    { t: 43, az: 598, el: 9, d: 11.6, l: [0, 0, 0], s: [0, -.08], ap: .07, v: { s: [0, -.3], d: 11.6 } },
    { t: 46, az: 620, el: 5, d: 11.2, l: [0, .1, 0], s: [0, -.08], ap: .07, v: { s: [0, -.3], d: 11.2 } },
    { t: 47, az: 632, el: 0, d: 10.6, l: [0, .5, 0], s: [0, 0], ap: .11, v: { s: [0, .1] } },
    { t: 49, az: 700, el: -16, d: 10, l: [0, 1, 0], s: [-.46, 0], ap: .05, v: { s: [0, .26], d: 10.8 } },
    { t: 50.6, az: 707, el: -15, d: 9.6, l: [0, 1, 0], s: [-.46, 0], ap: .2, v: { s: [0, .26], d: 10.4 } },
    { t: 51.6, az: 714, el: -12, d: 8.4, l: [0, 1, 0], s: [0, 0], ap: .8 },
    { t: 54.6, az: 654, el: 10, d: 8.6, l: [0, 0, 0], s: [-.2, 0], ap: 1, v: { s: [0, .2] } },
    { t: 57, az: 720, el: 0, d: 10, l: [0, 0, 0], s: [-.54, 0], ap: .04, v: { s: [0, .33], d: 10 } },
    { t: 60, az: 723, el: .5, d: 9.75, l: [0, 0, 0], s: [-.54, 0], ap: .04, v: { s: [0, .33], d: 9.8 } },
  ];
  const cam$ = track(KEYS.map(k => {
    const v = (V && k.v) || {}, s = v.s || (V ? [0, k.s[1]] : k.s), l = k.l || [0, 0, 0];
    return [k.t, k.az, k.el, v.d || k.d, l[0], l[1], l[2], s[0], s[1], k.roll || 0, k.ap];
  }));
  function camera(t) {
    const [az0, el0, d, lx, ly, lz, sx, sy, ro, ap] = cam$(t);
    const az = az0 * DEG, el = el0 * DEG, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    const back = [sa * ce, se, ca * ce];
    let right = [ca, 0, -sa], up = [-sa * se, ce, -ca * se];
    if (ro) { const c = Math.cos(ro * DEG), s = Math.sin(ro * DEG), r = right; right = r.map((x, i) => x * c + up[i] * s); up = up.map((x, i) => x * c - r[i] * s); }
    return { pos: [lx + back[0] * d, ly + back[1] * d, lz + back[2] * d], look: [lx, ly, lz], fwd: back.map(x => -x), right, up, sx, sy, d, ap, F };
  }
  // Dónde cae un punto del mundo en la pantalla: [x, y, escala, profundidad]
  function project(c, x, y, z) {
    const dx = x - c.pos[0], dy = y - c.pos[1], dz = z - c.pos[2];
    const zc = dx * c.fwd[0] + dy * c.fwd[1] + dz * c.fwd[2], k = F / zc;
    return [W / 2 * (1 + c.sx) + (dx * c.right[0] + dy * c.right[1] + dz * c.right[2]) * k, H / 2 * (1 - c.sy) - (dx * c.up[0] + dy * c.up[1] + dz * c.up[2]) * k, k, zc];
  }

  // ===================================================================
  // FIGURAS que solo encajan desde la cámara del instante «t»
  // ===================================================================
  function figure(pts, stride, n, { t, size, dx = 0, dy = 0, near = .4, far = 2, seed = 1 }) {
    const c = camera(t), r = rng(seed), P = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = pts[i * stride] * size + dx, y = pts[i * stride + 1] * size + dy;
      for (let a = 0; a < 3; a++) P[i * 3 + a] = c.look[a] + c.right[a] * x + c.up[a] * y - c.pos[a];
      s[i] = near * Math.pow(far / near, r());
    }
    return { P, s, C: c.pos, c, n };
  }

  // ---- Azar fijo de cada cuenta ----
  const R = rng(1600), rnd = new Float32Array(N * 4), sph = new Float32Array(N * 3), wob = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < 4; k++) { rnd[i * 4 + k] = R(); wob[i * 4 + k] = R() * 6.283; }
    const u = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u);
    sph[i * 3] = q * Math.cos(a); sph[i * 3 + 1] = u; sph[i * 3 + 2] = q * Math.sin(a);
  }
  const put = (A, i, x, y, z, r, b, h) => { const o = i * S; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = r; A[o + 4] = b; A[o + 5] = h; };

  // ===================================================================
  // LA CUENTA PROTAGONISTA: el dato que seguimos de principio a fin
  // ===================================================================
  const boxW = V ? [1.15, 1.15, 2.1, 1.15] : [2.05, 2.05, 3.7, 2.05], boxH = [.95, 1.85, 2.85, 4.0], FLOOR = -2.3;
  const stairCam = camera(45), stairAz = Math.atan2(stairCam.pos[0] - stairCam.look[0], stairCam.pos[2] - stairCam.look[2]) - (V ? 12 : 14) * DEG;
  const stR = [Math.cos(stairAz), 0, -Math.sin(stairAz)], stF = [Math.sin(stairAz), 0, Math.cos(stairAz)];
  const totW = boxW.reduce((a, b) => a + b, 0), boxX = boxW.map((w, k) => boxW.slice(0, k).reduce((a, b) => a + b, 0) - totW / 2);
  const onStair = (k, y) => { const x = boxX[k] + boxW[k] / 2; return [stR[0] * x, FLOOR + boxH[k] + y, stR[2] * x]; };
  const nineCam = camera(CLICK.nine), nineAz = Math.atan2(nineCam.up[0], nineCam.up[2]);
  const NR = 2.75, nodeAt = (k, r = NR) => { const a = nineAz - k * 2 * Math.PI / 9; return [Math.sin(a) * r, Math.cos(a) * r]; };
  const eduCam = camera(40.3), eduC = j => { const k = V ? [-1.62, 3.5 * (1 - j)] : [3.75 * (j - 1), 0]; return [0, 1, 2].map(a => eduCam.look[a] + eduCam.right[a] * k[0] + eduCam.up[a] * k[1]); };
  const cerCam = camera(CLICK.certs), cerAt = (k, r) => { const a = Math.PI / 2 - k * 2 * Math.PI / 34, x = Math.cos(a) * r, y = Math.sin(a) * r; return [0, 1, 2].map(i => cerCam.look[i] + cerCam.right[i] * x + cerCam.up[i] * y); };
  const cerOpen = t => Math.exp(2.7 * eIn(seg(t, 50.45, 51.7))); // el aro se abre y la cámara pasa por dentro
  const RC = 2.72;
  const topA = t => 2.5 - 4 * smooth(seg(t, 25.95, 26.6)), topB = t => 2.5 - 4.5 * smooth(seg(t, 29.95, 30.6));
  const mix3 = (a, b, p) => [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)];

  // Un punto fijo respecto a la pantalla (x, y de 0 a 1) a cierta profundidad
  function onScreen(t, x, y, z) {
    const c = camera(t), u = (x * 2 - 1 - c.sx) * W / 2 / F * z, v = (1 - y * 2 - c.sy) * H / 2 / F * z;
    return [0, 1, 2].map(a => c.pos[a] + c.fwd[a] * z + c.right[a] * u + c.up[a] * v);
  }
  // Con el retrato en pantalla, el dato subraya el nombre
  const UNDER = V ? { x0: .083, x1: .60, y: .797 } : { x0: .463, x1: .74, y: .608 };
  function datumRaw(t) {
    if (t > 7.2 && t < 13.6) {
      const p = eInOut(seg(t, 9.0, 10.3)), w = smoother(seg(t, 11.8, 13.4));
      const a = onScreen(t, lerp(UNDER.x0, UNDER.x1, p) + w * (V ? .1 : -.1), UNDER.y - w * .12, 9);
      return mix3(orbit(t), a, smoother(seg(t, 7.2, 9.0)));
    }
    if (t < 13.6) return orbit(t);
    if (t < 18) return mix3(datumRaw(13.59), [Math.sin(t * 1.1) * .5, Math.cos(t * 1.4) * .35, -9 - 3 * Math.sin(t * .8)], smoother(seg(t, 13.6, 14.6)));
    return datumLate(t);
  }
  function orbit(t) {
    // Aparece en el centro y, cuando la nube despierta, la rodea e ilumina
    const o = smoother(seg(t, 4, 6.5)), a = (t - 5) * 1.05 - 1.2;
    const orb = [Math.sin(a) * 3.1, -.9 + Math.sin(a * .7 + 1) * 1.6, Math.cos(a) * 2.6];
    return mix3([0, Math.sin(t * 1.3) * .05, 0], orb, o);
  }
  function datumLate(t) {
    if (t < 24.2) return mix3(datumRaw(17.99), [0, 0, 0], smoother(seg(t, 18, 19)));
    if (t < 28) return mix3([0, 0, 0], [0, topA(t) + .18, 0], smoother(seg(t, 24.2, 25.4)));
    if (t < 32) return mix3([0, topA(28) + .18, 0], [TB[0], topB(t) + .18, TB[2]], smoother(seg(t, 28, 29.5))).map((v, i) => i === 1 ? v + Math.sin(Math.PI * smoother(seg(t, 28, 29.5))) * 1.5 : v);
    if (t < 34.5) return mix3([TB[0], topB(32) + .18, TB[2]], [nodeAt(0)[0], 1.6, nodeAt(0)[1]], smoother(seg(t, 32.4, 34.5))).map((v, i) => i === 1 ? v + Math.sin(Math.PI * smoother(seg(t, 32.4, 34.5))) * 2.4 : v);
    if (t < 36.8) {
      const k = clamp((t - 34.5) / .25, 0, 8), i = Math.floor(k), p = nodeAt(i + smoother(k - i));
      return [p[0], 1.6 + Math.abs(Math.sin(Math.PI * k)) * .35, p[1]];
    }
    if (t < 39.2) return mix3([nodeAt(8)[0], 1.6, nodeAt(8)[1]], [0, 2.4, 0], smoother(seg(t, 36.8, 37.6)));
    if (t < 41.6) {
      const p = seg(t, 39.2, 40.9) * 3 - .5, a = eduC(clamp(p, -.6, 2.6));
      return mix3([0, 2.4, 0], [a[0] + eduCam.fwd[0] * -.9, a[1] + Math.sin(t * 5) * .5, a[2] + eduCam.fwd[2] * -.9], smoother(seg(t, 39.2, 39.6)));
    }
    if (t < HOPS[0]) return mix3(datumRaw(41.59), onStair(0, .16), eIn(seg(t, 41.6, HOPS[0]))).map((v, i) => i === 1 ? v + Math.sin(Math.PI * seg(t, 41.6, HOPS[0])) * 1.8 : v);
    if (t < 47.2) {
      let k = 0; while (k < 3 && t >= HOPS[k + 1]) k++;
      const a = onStair(k, .16);
      if (k === 3) return a.map((v, i) => i === 1 ? v + Math.abs(Math.sin((t - 46) * Math.PI / .5)) * .4 * Math.exp(-(t - 46) * 3) : v);
      const p = seg(t, HOPS[k] + .3, HOPS[k + 1]), b = onStair(k + 1, .16);
      return mix3(a, b, p).map((v, i) => i === 1 ? v + Math.sin(Math.PI * p) * 1.1 : v);
    }
    if (t < 49.3) { const k = clamp((t - 47.4) / 1.6) * 34; return mix3(onStair(3, .16), cerAt(k, RC), smoother(seg(t, 47.2, 47.7))); }
    return mix3(cerAt(34, RC), [cerCam.look[0], cerCam.look[1] + 9, cerCam.look[2]], eIn(seg(t, 49.3, 51.2)));
  }
  const datumPower = t => {
    if (t >= 51.2) return 0;
    let p = smooth(seg(t, .35, .9)) * (1 + .12 * Math.sin(t * 5));
    p *= 1 + 1.6 * Math.exp(-Math.abs(t - 22) * 5) * (t > 21.9 ? 1 : .2);
    return p * (1 - seg(t, 50.6, 51.2));
  };

  // ===================================================================
  // ESCENAS: cada una escribe dónde están las N cuentas en el instante t
  // ===================================================================
  const drift = (i, t, k) => Math.sin(t * (.35 + rnd[i * 4 + 3] * .5) + wob[i * 4 + k]);
  const scenes = {};

  // ---- 1 · Ruido que se convierte en retrato ----
  {
    const P = portrait('gold'), n = P.length / 3, fig = figure(P, 3, n, { t: CLICK.face, size: 6.35, near: .4, far: 1.95, seed: 3 });
    const rel = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = P[i * 3] / .36, y = (P[i * 3 + 1] - .06) / .46; rel[i] = (.075 * Math.sqrt(Math.max(0, 1 - x * x - y * y)) + .012 * P[i * 3 + 2]); }
    scenes.face = (t, A) => {
      const f = smoother(seg(t, 7.95, 8.9)), g = smooth(seg(t, 6.2, 8.1)), C = fig.C;
      const sweep = lerp(-1.2, 1.6, seg(t, 8, 9.5));
      for (let i = 0; i < n; i++) {
        const s = 1 + (fig.s[i] - 1) * (1 - f) - rel[i] * f, dr = .07 * (1 - g);
        const x = C[0] + fig.P[i * 3] * s, y = C[1] + fig.P[i * 3 + 1] * s, z = C[2] + fig.P[i * 3 + 2] * s, v = P[i * 3 + 2];
        const on = smooth(seg(t, 2.45 + Math.hypot(x, y, z) * .2 + rnd[i * 4] * .25, 2.95 + Math.hypot(x, y, z) * .2 + rnd[i * 4] * .25));
        const sw = Math.exp(-Math.pow((P[i * 3] + P[i * 3 + 1] * .5 - sweep) * 3.4, 2));
        put(A, i, x + drift(i, t, 0) * dr, y + drift(i, t, 1) * dr, z + drift(i, t, 2) * dr, (.0068 + .0058 * v) * s * (1 + .9 * (1 - g)) * on, lerp(.1 + 1.5 * Math.pow(rnd[i * 4 + 1], 4), .1 + .95 * Math.pow(v, 1.25), g) + sw * .8 * v, 0);
      }
      for (let i = n; i < N; i++) {
        const q = 4.6 + 7 * rnd[i * 4], on = smooth(seg(t, 2.6 + q * .16, 3.3 + q * .16));
        put(A, i, sph[i * 3] * q, sph[i * 3 + 1] * q, sph[i * 3 + 2] * q, (.010 + .014 * rnd[i * 4 + 1]) * on, lerp(.1 + 1.2 * Math.pow(rnd[i * 4 + 2], 5), .07, g), 0);
      }
    };
  }

  // ---- 2 · Del dato de origen a la decisión ----
  {
    const cube = camera(CLICK.cube), G = 24, nC = G * G * G, sp = .158, RAILS = 14;
    const speed = track([[13, 11], [15.7, 11], [16.5, -8], [24, -8]]);
    // Recorrido acumulado: la corriente frena y cambia de sentido, sin saltos
    const travel = new Float32Array(1200); for (let k = 1; k < 1200; k++) travel[k] = travel[k - 1] + speed(13 + (k - .5) * .01)[0] * .01;
    const wrap = (z, L) => z - Math.floor(z / L) * L;
    scenes.flow = (t, A) => {
      const q = clamp((t - 13) * 100, 0, 1198), kq = Math.floor(q), z0 = lerp(travel[kq], travel[kq + 1], q - kq);
      for (let i = 0; i < N; i++) {
        const z = -38 + wrap(rnd[i * 4] * 46 + z0, 46);
        const u = smoother(seg(t, 15.75 + rnd[i * 4 + 1] * .45, 16.35 + rnd[i * 4 + 1] * .45));
        const a0 = wob[i * 4], rail = Math.round(a0 / 6.2832 * RAILS) / RAILS * 6.2832;
        const swirl = t * .5 + z * .07, a = lerp(a0 + swirl, rail + swirl * .55 + 1.2, u), rr = 1.55 + 4.6 * Math.pow(rnd[i * 4 + 2], .8);
        const ro = lerp(rr + .25 * Math.sin(z * .5 + wob[i * 4 + 1]), 2.15 + .05 * drift(i, t, 1), u);
        const end = smooth(seg(z, -38, -31)) * (1 - smooth(seg(z, 5.5, 8)));
        const pulse = Math.pow(.5 + .5 * Math.sin(z * .55 + t * 5 + rail * 3), 6);
        put(A, i, Math.cos(a) * ro, Math.sin(a) * ro, z, (.017 + .026 * rnd[i * 4 + 3]) * end * lerp(1, .85, u), lerp(.3 + .7 * rnd[i * 4 + 1], .45 + 1.6 * pulse, u), 0);
      }
    };
    scenes.cube = (t, A) => {
      const c = cube, plane = lerp(-2.4, 2.4, (t * .9) % 1), out = 1 - eIn(seg(t, 21.05, 21.98));
      for (let i = 0; i < N; i++) {
        if (i < nC) {
          const gx = (i % G - (G - 1) / 2) * sp, gy = (Math.floor(i / G) % G - (G - 1) / 2) * sp, gz = (Math.floor(i / G / G) - (G - 1) / 2) * sp;
          const late = clamp(out * 1.0 + 0), k = Math.pow(late, 1 + rnd[i * 4] * .8);
          const calc = Math.exp(-Math.pow((gx * .5 + gy * .7 + gz * .5 - plane) * 4, 2)), face = Math.max(Math.abs(gx), Math.abs(gy), Math.abs(gz)) > sp * (G / 2 - .7) ? 1 : 0;
          put(A, i, (c.right[0] * gx + c.up[0] * gy + c.fwd[0] * gz) * k, (c.right[1] * gx + c.up[1] * gy + c.fwd[1] * gz) * k, (c.right[2] * gx + c.up[2] * gy + c.fwd[2] * gz) * k,
            (.021 + .007 * calc) * (.35 + .65 * k) * (t > 21.97 ? 0 : 1), .26 + .3 * face + .95 * calc + (1 - out) * .8, 0);
        } else {
          // Nueve corrientes que entran en el cubo por un lado y salen por el otro
          const w = i - nC, ry = (w % 3 - 1) * 1.264 + .03 * drift(i, t, 0), rz = (Math.floor(w / 3) % 3 - 1) * 1.264 + .03 * drift(i, t, 1);
          const u = wrap(rnd[i * 4] * 30 + t * 4.5, 30) - 15, k = Math.pow(out, 1.5), pulse = Math.pow(.5 + .5 * Math.sin(u * 1.1 - t * 5 + (w % 9) * 2), 8);
          put(A, i, (c.right[0] * u + c.up[0] * ry + c.fwd[0] * rz) * k, (c.right[1] * u + c.up[1] * ry + c.fwd[1] * rz) * k, (c.right[2] * u + c.up[2] * ry + c.fwd[2] * rz) * k,
            (.012 + .008 * rnd[i * 4 + 3]) * (t > 21.97 ? 0 : 1) * (1 - smooth(seg(Math.abs(u), 11, 15))), .3 + 1.3 * pulse, 0);
        }
      }
    };
    scenes.one = (t, A) => { const d = datumRaw(t); for (let i = 0; i < N; i++) put(A, i, d[0], d[1], d[2], 0, 0, 0); };
  }

  // ---- 3 · Caso de cliente: dos torres de 100 capas ----
  // Cada capa es un 1 % del tiempo de proceso. Las capas que sobran (80 en
  // la primera, 90 en la segunda) son exactamente las que escriben la cifra.
  {
    const mk = (txt, n, click, seed) => { const g = glyphs(txt, n, seed); return Object.assign(figure(g.p, 2, n, { t: click, size: V ? 1.75 : 1.7, dx: V ? 0 : -3.55, dy: V ? 3.95 : .15, near: .62, far: 1.5, seed }), { click }); };
    const f80 = mk('−80 %', 8000, CLICK.n80, 11), f90 = mk('−90 %', 9000, CLICK.n90, 12);
    const m80 = shuffle(8000, 21), m90 = shuffle(9000, 22);
    const tower = (A, t, base, cx, cz, keep, cut, fig, map, az, gone) => {
      const click = fig.click, f = smoother(seg(t, click, click + .8)), sa = Math.sin(az), ca = Math.cos(az), C = fig.C;
      for (let k = 0; k < 10000; k++) {
        const j = Math.floor(k / 100), gx = (k % 10 - 4.5) * .165, gz = (Math.floor(k / 10) % 10 - 4.5) * .165, y = -2.5 + (j + .5) * .05;
        const x0 = cx + gx * ca + gz * sa, z0 = cz - gx * sa + gz * ca;
        const tr = cut + (99 - j) / (100 - keep) * .5 + rnd[k * 4] * .08;
        if (j < keep || t < tr) {
          const hot = j >= keep ? Math.exp(-Math.pow((t - tr) * 9, 2)) : 0, kept = smooth(seg(t, cut + .4, cut + .8));
          put(A, base + k, x0, y, z0, .0225 * gone, .34 + (j < keep ? kept * .5 : 0) + hot * .9, 0);
        } else {
          const q = map[k - keep * 100], s = 1 + (fig.s[q] - 1) * (1 - f) + (rnd[k * 4 + 1] - .5) * .02 * f, u = smoother(seg(t, tr, Math.min(click - .12, tr + .75))), up = Math.sin(Math.PI * u);
          put(A, base + k, lerp(x0, C[0] + fig.P[q * 3] * s, u) + up * sph[k * 3] * .9, lerp(y, C[1] + fig.P[q * 3 + 1] * s, u) + up * (.8 + sph[k * 3 + 1] * .7), lerp(z0, C[2] + fig.P[q * 3 + 2] * s, u) + up * sph[k * 3 + 2] * .9,
            lerp(.0225, .0145 * s, u) * gone, lerp(1.1, .64 + .3 * rnd[k * 4 + 2], u) + .55 * Math.exp(-Math.max(0, t - click) * 3) * (t > click ? 1 : 0), 0);
        }
      }
    };
    const az80 = A1, az90 = 290 * DEG;
    scenes.c02 = (t, A) => { tower(A, t, 0, 0, 0, 20, 25.95, f80, m80, az80 + .5, 1 - smooth(seg(t, 28.3, 29.5))); tower(A, t, 10000, TB[0], TB[2], 10, 29.95, f90, m90, az90 + .5, 1); };

    const g2 = glyphs('2', 10000, 13), f2 = figure(g2.p, 2, 10000, { t: CLICK.fte, size: V ? 4.3 : 4.6, near: .7, far: 1.4, seed: 13 });
    scenes.fte = (t, A) => {
      const f = smoother(seg(t, CLICK.fte, 33.1)), C = f2.C;
      for (let i = 0; i < N; i++) {
        if (i >= 10000) {
          const k = i - 10000, s = 1 + (f2.s[k] - 1) * (1 - f) - .06 * f * rnd[i * 4];
          put(A, i, C[0] + f2.P[k * 3] * s, C[1] + f2.P[k * 3 + 1] * s, C[2] + f2.P[k * 3 + 2] * s, .0195 * s, .5 + .35 * rnd[i * 4] + .55 * Math.exp(-Math.max(0, t - CLICK.fte) * 3) * (t > CLICK.fte ? 1 : 0), 0);
        } else { const q = 7 + 7 * rnd[i * 4]; put(A, i, TB[0] + sph[i * 3] * q, sph[i * 3 + 1] * q * .7, TB[2] + sph[i * 3 + 2] * q, .012 + .012 * rnd[i * 4 + 1], .22, 0); }
      }
    };
  }

  // ---- 4 · Caso interno: nueve dominios, vistos desde arriba ----
  {
    const n9 = 3600, g9 = glyphs('9', n9, 14), f9 = figure(g9.p, 2, n9, { t: CLICK.nine, size: 2.0, near: .52, far: .98, seed: 14 });
    const PIL = 480, i1 = PIL * 9, i2 = i1 + 9 * 5 * 60, i3 = i2 + 9 * 70, i4 = i3 + n9, HK = [2.1, 1.5, 2.6, 1.8, 2.9, 1.4, 2.3, 1.7, 2.5], Y0 = -1.1;
    scenes.c01 = (t, A) => {
      const f = smoother(seg(t, CLICK.nine, 38)), C = f9.C;
      const lit = []; for (let k = 0; k < 9; k++) lit.push([eOut5(seg(t, NODE(k) - .06, NODE(k) + .7)), Math.exp(-Math.max(0, t - NODE(k)) * 3) * (t > NODE(k) - .05 ? 1 : 0)]);
      for (let i = 0; i < N; i++) {
        if (i < i1) {
          const k = Math.floor(i / PIL), j = i % PIL, p = nodeAt(k), a = j * 2.39996, q = .30 * Math.sqrt((j % 24 + .5) / 24), u = Math.floor(j / 24) / 19, h = HK[k] * (.06 + .94 * lit[k][0]);
          put(A, i, p[0] + Math.cos(a) * q, Y0 + u * h, p[1] + Math.sin(a) * q, .03, .16 + .55 * lit[k][0] * (.35 + .65 * u) + 1.8 * lit[k][1] * u + (u > .97 ? .5 * lit[k][0] : 0), 0);
        } else if (i < i2) {
          const w = i - i1, ring = Math.floor(w / 540), e = w % 540, k = Math.floor(e / 60), v = (e % 60) / 60, r = NR * (ring + 1) / 5, a = nodeAt(k, r), b = nodeAt(k + 1, r);
          const l = Math.min(lit[k][0], lit[(k + 1) % 9][0]);
          put(A, i, lerp(a[0], b[0], v), Y0, lerp(a[1], b[1], v), ring === 4 ? .02 : .012, .14 + (ring === 4 ? .95 : .4) * l, 0);
        } else if (i < i3) {
          const w = i - i2, k = Math.floor(w / 70), p = nodeAt(k, NR * (w % 70) / 70);
          put(A, i, p[0], Y0, p[1], .011, .12 + .35 * lit[k][0], 0);
        } else if (i < i4) {
          const k = i - i3, on = smooth(seg(t, 34.6 + rnd[i * 4] * 1.6, 35.2 + rnd[i * 4] * 1.6)), s = 1 + (f9.s[k] - 1) * (1 - f);
          put(A, i, C[0] + f9.P[k * 3] * s, C[1] + f9.P[k * 3 + 1] * s, C[2] + f9.P[k * 3 + 2] * s, .0165 * s * on, .6 + .35 * rnd[i * 4 + 1] + .55 * Math.exp(-Math.max(0, t - 37) * 3) * (t > 37 ? 1 : 0), 0);
        } else {
          const w = i - i4, a = w * 2.39996, q = 3.7 * Math.sqrt((w + .5) / (N - i4)), x = Math.cos(a) * q, z = Math.sin(a) * q;
          const wave = Math.exp(-Math.pow((q - (t - 37) * 4.5) * 2.2, 2)) * (t > 37 ? 1 : 0), inner = smooth(seg(q, 1.0, 1.7));
          put(A, i, x, Y0 - .1, z, .0085, .10 + .10 * inner + .8 * wave, 0);
        }
      }
    };
  }

  // ---- 5 · Formación: tres anillos ----
  {
    const c = eduCam, PER = 6000, RR = V ? 1.3 : 1.5;
    const cen = [0, 1, 2].map(eduC);
    scenes.edu = (t, A) => {
      for (let i = 0; i < N; i++) {
        const j = Math.floor(i / PER);
        if (j < 3) {
          const lit = eOut(seg(t, RINGS[j] - .1, RINGS[j] + .5)), fl = Math.exp(-Math.max(0, t - RINGS[j]) * 3.2) * (t > RINGS[j] - .05 ? 1 : 0);
          const a = wob[i * 4] + t * (.25 + .3 * rnd[i * 4 + 1]) * (j % 2 ? -1 : 1), g = (rnd[i * 4] + rnd[i * 4 + 2] + rnd[i * 4 + 3] - 1.5) * .62;
          const tight = Math.sign(g) * Math.pow(Math.abs(g), 1.7) * 1.1, q = RR + tight * lerp(1.8, 1, lit), dz = (rnd[i * 4 + 3] - .5) * .7 * (1 + fl);
          const x = Math.cos(a) * q, y = Math.sin(a) * q;
          put(A, i, cen[j][0] + c.right[0] * x + c.up[0] * y + c.fwd[0] * dz, cen[j][1] + c.right[1] * x + c.up[1] * y + c.fwd[1] * dz, cen[j][2] + c.right[2] * x + c.up[2] * y + c.fwd[2] * dz,
            .009 + .013 * rnd[i * 4 + 1], .14 + lit * (.35 + .55 * Math.exp(-Math.abs(tight) * 9)) + fl * 1.3, 0);
        } else { const q = 6 + 8 * rnd[i * 4]; put(A, i, sph[i * 3] * q, sph[i * 3 + 1] * q, sph[i * 3 + 2] * q, .013, .25, 0); }
      }
    };
  }

  // ---- 6 · Trayectoria: cuatro peldaños ----
  {
    const D = 1.5, faces = [];
    boxW.forEach((w, k) => { const h = boxH[k], hp = k ? boxH[k - 1] : 0; faces.push([k, 0, w, h], [k, 1, w, D], [k, 2, D, h], [k, 3, D, h - hp]); });
    const area = faces.reduce((a, f) => a + f[2] * f[3], 0), step = Math.sqrt(area / (N * .97)), B = new Float32Array(N * 5);
    let n = 0;
    faces.forEach(([k, kind, u, v]) => {
      const nu = Math.max(2, Math.round(u / step)), nv = Math.max(2, Math.round(v / step));
      for (let a = 0; a < nu; a++) for (let b = 0; b < nv && n < N; b++) {
        const p = (a + .5) / nu, q = (b + .5) / nv, x0 = boxX[k], w = boxW[k], h = boxH[k];
        let x, y, z;
        if (kind === 0) { x = x0 + p * w; y = q * h; z = D / 2; } else if (kind === 1) { x = x0 + p * w; y = h; z = (q - .5) * D; }
        else if (kind === 2) { x = x0 + w; y = q * h; z = (p - .5) * D; } else { x = x0; y = h - q * v; z = (p - .5) * D; }
        z += (rnd[n * 4 + 1] - .5) * step; // un poco de desorden: sin él, las caras hacen muaré
        if (kind > 1) y += (rnd[n * 4] - .5) * step;
        const edge = Math.max(1 - Math.min(p, 1 - p) * nu / 1.1, 1 - Math.min(q, 1 - q) * nv / 1.1, 0);
        B.set([x, y, z, k, (kind === 1 ? .62 : kind === 0 ? .3 : .16) + edge * .45], n * 5); n++;
      }
    });
    scenes.career = (t, A) => {
      const G = [], fl = [];
      for (let k = 0; k < 4; k++) { G.push(eOut5(seg(t, 42.2 + k * .14, 43.2 + k * .14))); fl.push(Math.exp(-Math.max(0, t - HOPS[k]) * 2.6) * (t >= HOPS[k] ? 1 : 0)); }
      for (let i = 0; i < N; i++) {
        if (i >= n) { put(A, i, 0, 0, 0, 0, 0, 0); continue; }
        const x = B[i * 5], y = B[i * 5 + 1], z = B[i * 5 + 2], k = B[i * 5 + 3], b = B[i * 5 + 4], on = t >= HOPS[k] ? 1 : 0;
        const yy = FLOOR + y * G[k] - Math.sin(Math.min(1, Math.max(0, (t - HOPS[k]) / .35)) * Math.PI) * .07 * on;
        const cx = x - (boxX[k] + boxW[k] / 2), wave = Math.exp(-Math.pow((Math.hypot(cx, y - boxH[k], z) - (t - HOPS[k]) * 5) * 1.6, 2)) * on;
        const now = k === 3 ? smooth(seg(t, HOPS[3], HOPS[3] + .5)) : 0;
        put(A, i, stR[0] * x + stF[0] * z, yy, stR[2] * x + stF[2] * z, step * .36, b * (.5 + .55 * on * seg(t, HOPS[k], HOPS[k] + .3) + now * .9) + fl[k] * .35 + wave * .9, 0);
      }
    };
  }

  // ---- 7 · Certificaciones: 34 estrellas, 20 de ellas doradas ----
  {
    const n34 = 8600, g = glyphs('34', n34, 15), fig = figure(g.p, 2, n34, { t: CLICK.certs, size: 2.35, near: .5, far: 1.8, seed: 15 }), at = Array.from({ length: 34 }, (_, k) => cerAt(k, RC));
    scenes.certs = (t, A) => {
      const f = smoother(seg(t, CLICK.certs, 49.45)), C = fig.C, open = cerOpen(t), L = cerCam.look, far = smoother(seg(t, 50.9, 51.7)), small = 1 - smooth(seg(t, 51.35, 51.75));
      for (let i = 0; i < N; i++) {
        if (i < 34) {
          const tk = 47.4 + i * 1.6 / 34, on = eOut5(seg(t, tk, tk + .35)), fl = Math.exp(-Math.max(0, t - tk) * 4) * (t > tk ? 1 : 0), p = at[i], tw = 1 + .12 * Math.sin(t * 4 + i * 1.7);
          const ai = smooth(seg(t, 49.55 + i * .01, 49.8 + i * .01)) * (i < 20 ? 1 : 0);
          put(A, i, L[0] + (p[0] - L[0]) * open, L[1] + (p[1] - L[1]) * open, L[2] + (p[2] - L[2]) * open, (.035 + .035 * on + .03 * fl + .035 * ai) * tw * small, (.1 + .62 * on + 2.6 * fl + (i < 20 ? .22 : -.38) * smooth(seg(t, 49.5, 49.9))) * (1 - far), i < 20 ? 0 : 1);
        } else if (i < n34 + 34) {
          const k = i - 34, s = 1 + (fig.s[k] - 1) * (1 - f) - .03 * f * rnd[i * 4];
          const x = C[0] + fig.P[k * 3] * s, y = C[1] + fig.P[k * 3 + 1] * s, z = C[2] + fig.P[k * 3 + 2] * s;
          put(A, i, L[0] + (x - L[0]) * open, L[1] + (y - L[1]) * open, L[2] + (z - L[2]) * open, .0145 * s * small, (.6 + .35 * rnd[i * 4] + .55 * Math.exp(-Math.max(0, t - 49) * 3) * (t > 49 ? 1 : 0)) * (1 - far), 0);
        } else {
          const q = (7 + 11 * rnd[i * 4]) * open, tw = .6 + .4 * Math.sin(t * (1 + 2 * rnd[i * 4 + 1]) + wob[i * 4]);
          put(A, i, L[0] + sph[i * 3] * q, L[1] + sph[i * 3 + 1] * q, L[2] + sph[i * 3 + 2] * q, (.008 + .016 * Math.pow(rnd[i * 4 + 2], 5)) * small, (.25 + .5 * rnd[i * 4 + 3]) * tw * (1 - far), rnd[i * 4 + 1] > .5 ? 1 : 0);
        }
      }
    };
  }

  // ---- 8 · Cierre: tinta sobre papel ----
  {
    const P = portrait('ink'), n = P.length / 3, fig = figure(P, 3, n, { t: CLICK.ink, size: 6.35, near: .34, far: 1.9, seed: 16 }), rel = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = P[i * 3] / .36, y = (P[i * 3 + 1] - .06) / .46; rel[i] = .07 * Math.sqrt(Math.max(0, 1 - x * x - y * y)); }
    scenes.close = (t, A) => {
      const f = smoother(seg(t, CLICK.ink, 58)), g = smooth(seg(t, 55.6, 57.05)), C = fig.C, on = smooth(seg(t, 55, 55.7));
      for (let i = 0; i < N; i++) {
        if (i < n) {
          const s = 1 + (fig.s[i] - 1) * (1 - f) - rel[i] * f, v = P[i * 3 + 2];
          put(A, i, C[0] + fig.P[i * 3] * s, C[1] + fig.P[i * 3 + 1] * s, C[2] + fig.P[i * 3 + 2] * s, (.0082 + .0068 * v) * s * (1 + 1.1 * (1 - g)) * on, 1, 2);
        } else put(A, i, 0, 0, 0, 0, 0, 2);
      }
    };
  }

  // ===================================================================
  // CAMBIOS entre escenas: qué cuentas salen antes y cuánto se arremolinan
  // ===================================================================
  const by = f => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = clamp(f(i)); return o; };
  const any = by(i => rnd[i * 4 + 3]);
  const CHAIN = [
    { id: 'face' },
    { id: 'flow', a: 13.0, b: 14.6, key: any, swirl: .0 },
    { id: 'cube', a: 17.5, b: 19.3, key: by(i => i < 13824 ? Math.floor(i / 576) / 24 * .8 + rnd[i * 4] * .2 : rnd[i * 4]), swirl: .25 },
    { id: 'one', a: 21.98, b: 21.99, key: any, swirl: 0 },
    { id: 'c02', a: 23.95, b: 25.7, key: by(i => Math.floor(i % 10000 / 100) / 100 * .8 + rnd[i * 4] * .2), swirl: .45 },
    { id: 'fte', a: 31.75, b: 32.5, key: any, swirl: .3 },
    { id: 'c01', a: 33.7, b: 35.0, key: any, swirl: .35 },
    { id: 'edu', a: 38.5, b: 39.6, key: any, swirl: .3 },
    { id: 'career', a: 41.6, b: 42.9, key: any, swirl: .25 },
    { id: 'certs', a: 46.7, b: 48.2, key: any, swirl: .3 },
    { id: 'close', a: 54.5, b: 54.51, key: any, swirl: 0 },
  ];
  const bufA = new Float32Array(N * S), bufB = new Float32Array(N * S);
  function state(t, out) {
    let k = CHAIN.length - 1; while (k > 0 && t < CHAIN[k].a) k--;
    const c = CHAIN[k];
    if (k === 0 || t >= c.b) { scenes[c.id](t, out); return; }
    scenes[CHAIN[k - 1].id](t, bufA); scenes[c.id](t, bufB);
    const p = seg(t, c.a, c.b);
    for (let i = 0; i < N; i++) {
      const u = smoother(clamp((p - c.key[i] * .45) / .55)), o = i * S, j = i * 3;
      const dx = bufB[o] - bufA[o], dy = bufB[o + 1] - bufA[o + 1], dz = bufB[o + 2] - bufA[o + 2];
      const w = Math.sin(Math.PI * u) * c.swirl * Math.min(4, Math.sqrt(dx * dx + dy * dy + dz * dz));
      out[o] = bufA[o] + dx * u + sph[j] * w; out[o + 1] = bufA[o + 1] + dy * u + sph[j + 1] * w; out[o + 2] = bufA[o + 2] + dz * u + sph[j + 2] * w;
      out[o + 3] = lerp(bufA[o + 3], bufB[o + 3], u); out[o + 4] = lerp(bufA[o + 4], bufB[o + 4], u); out[o + 5] = u > .6 ? bufB[o + 5] : bufA[o + 5];
    }
  }

  // ===================================================================
  // POLVO: motas quietas repartidas por el espacio, dan profundidad
  // ===================================================================
  const ND = 2600, dust = new Float32Array(ND * 5);
  { const r = rng(77); for (let i = 0; i < ND; i++) { const a = r() * 6.283, q = 3.5 + 14 * Math.sqrt(r()); dust.set([Math.cos(a) * q, (r() - .5) * 16, Math.sin(a) * q, .008 + .022 * Math.pow(r(), 3), r()], i * 5); } }
  const dustV = track([[0, 0], [2.4, 0], [4.5, .5], [8, .3], [13, .3], [14.5, 0], [18, 0], [20, .4], [22, .7], [24, .5], [34, .4], [47, .35], [50.8, .4], [51.4, 0], [60, 0]]);

  // ===================================================================
  // LUZ Y FONDO (en luz lineal)
  // ===================================================================
  const bg$ = track([
    // t, abajo rgb, horizonte rgb, arriba rgb, foco rgb (en milésimas)
    [0, 1, 1, 1.6, 2, 1.9, 2.6, 1, 1, 1.8, 0, 0, 0],
    [2.4, 1, 1, 1.6, 2.4, 2.1, 2.8, 1, 1, 1.8, 6, 3.4, .8],
    [6, 1.4, 1.3, 1.9, 4, 3, 3, 1.4, 1.3, 2.2, 10, 5.5, 1.4],
    [8, 1.6, 1.4, 2, 6, 4, 3.2, 1.6, 1.5, 2.4, 20, 11, 2.6],
    [13, 1.6, 1.4, 2, 6, 4, 3.2, 1.6, 1.5, 2.4, 18, 10, 2.4],
    [15, 1.2, 1.1, 1.8, 2.4, 2.1, 2.6, 1.2, 1.1, 1.8, 30, 16, 4],
    [18, 1.2, 1.1, 1.8, 2.6, 2.2, 2.7, 1.2, 1.1, 1.8, 40, 22, 6],
    [20, 1.4, 1.3, 2.2, 4, 3.2, 3.8, 1.4, 1.4, 2.6, 12, 7, 2.4],
    [22, 1, 1, 1.6, 2.2, 2, 2.6, 1, 1, 1.8, 4, 2.4, .8],
    [25, 1.6, 1.3, 1.9, 7, 4.5, 3.4, 1.5, 1.4, 2.5, 16, 9, 2.4],
    [33, 1.8, 1.4, 1.9, 10, 6, 3.6, 1.6, 1.5, 2.6, 20, 11, 3],
    [37, 3, 2.6, 3.4, 4.6, 3.8, 4.2, 1.6, 1.6, 3, 5, 3, 1.4],
    [41, 1.6, 1.5, 2.6, 7, 5, 5.4, 1.6, 1.7, 3.4, 14, 9, 5],
    [45, 2.4, 1.8, 2.2, 20, 10.5, 5, 2.2, 1.9, 3.4, 44, 23, 6],
    [48, 2, 2.2, 5, 9, 9, 17, 1.6, 2, 6.4, 8, 8, 14],
    [51, 2, 2.4, 6, 11, 12, 24, 1.8, 2.4, 8, 10, 10, 18],
    [53, 2, 2.4, 6, 11, 12, 24, 1.8, 2.4, 8, 10, 10, 18],
  ]);
  const PAPER = [.930, .913, .871];                       // #f7f5f0
  const AMBER = [.80, .335, .035], GOLD = [.90, .475, .05], CREAM = [1.0, .87, .52], SILVER = [.74, .80, .95], INK = [.0052, .0044, .0030];

  // ===================================================================
  // FOTOGRAMA
  // ===================================================================
  const MAXB = N * 2 + ND + 400, beads = new Float32Array(MAXB * 11), lines = new Float32Array(400 * 9);
  const s0 = new Float32Array(N * S), s1 = new Float32Array(N * S), tmp = new Float32Array(MAXB * 11), depth = new Float32Array(MAXB), order = new Uint32Array(MAXB), slot = new Uint32Array(MAXB), counts = new Uint32Array(4097);
  let nB = 0, nL = 0;

  function frame(t, shutter = .9 / 60) {
    t = clamp(t, 0, DURATION);
    const h = shutter / 2, c0 = camera(t - h), c1 = camera(t + h), c = camera(t), ink = t >= 55 ? 1 : 0;
    state(t - h, s0); state(t + h, s1);
    const D = datumRaw(t), Dp = datumPower(t), focus = c.d, ap = c.ap * 120 * (H > W ? 1 : 1), fade = clamp((t - 51) / .8);
    nB = 0; nL = 0;
    const px = [c0.pos[0], c0.pos[1], c0.pos[2]], qx = [c1.pos[0], c1.pos[1], c1.pos[2]];
    const X0 = W / 2 * (1 + c0.sx), Y0 = H / 2 * (1 - c0.sy), X1 = W / 2 * (1 + c1.sx), Y1 = H / 2 * (1 - c1.sy);

    function add(ax, ay, az, bx, by, bz, r, b, hue, em, id) {
      let dx = ax - px[0], dy = ay - px[1], dz = az - px[2];
      const za = dx * c0.fwd[0] + dy * c0.fwd[1] + dz * c0.fwd[2];
      if (za < .25) return;
      const ka = F / za, xa = X0 + (dx * c0.right[0] + dy * c0.right[1] + dz * c0.right[2]) * ka, ya = Y0 - (dx * c0.up[0] + dy * c0.up[1] + dz * c0.up[2]) * ka;
      dx = bx - qx[0]; dy = by - qx[1]; dz = bz - qx[2];
      const zb = dx * c1.fwd[0] + dy * c1.fwd[1] + dz * c1.fwd[2];
      if (zb < .25) return;
      const kb = F / zb, xb = X1 + (dx * c1.right[0] + dy * c1.right[1] + dz * c1.right[2]) * kb, yb = Y1 - (dx * c1.up[0] + dy * c1.up[1] + dz * c1.up[2]) * kb;
      const z = (za + zb) / 2, rp = r * (ka + kb) / 2, coc = Math.min(H * .05, ap * Math.abs(z - focus) / z * 10 / focus);
      const x = (xa + xb) / 2, y = (ya + yb) / 2;
      let vx = (xb - xa) / 2, vy = (yb - ya) / 2; const vl = Math.sqrt(vx * vx + vy * vy);
      if (vl > 260) { vx *= 260 / vl; vy *= 260 / vl; }
      const m = rp + coc + vl;
      if (x < -m || x > W + m || y < -m || y > H + m) return;
      let al = 1;
      // Muy desenfocadas: menos discos pero más visibles, como luces lejanas
      if (coc > 5 && rp < coc) { const w = smooth(clamp((coc - 5) / 7)); if (Math.imul(id, 2654435761) >>> 30) { al = 1 - w; if (al < .02) return; } else al = 1 + 2.4 * w; }
      al *= smooth(clamp((z - .3) / 1.2));
      const o = nB * 11;
      let cr, cg, cb;
      if (hue === 2) { cr = INK[0]; cg = INK[1]; cb = INK[2]; }
      else {
        if (b > 0 && z > 11) b *= Math.exp(-(z - 11) * .07);
        const g = clamp((b - .75) / 1.6), G = hue === 1 ? SILVER : GOLD, C = hue === 1 ? SILVER : CREAM, q = b * 1.25;
        const w = hue === 1 ? 1 : smooth(clamp(b / .8));
        cr = lerp(lerp(AMBER[0], G[0], w), C[0], g) * q; cg = lerp(lerp(AMBER[1], G[1], w), C[1], g) * q; cb = lerp(lerp(AMBER[2], G[2], w), C[2], g) * q;
      }
      tmp[o] = x; tmp[o + 1] = y; tmp[o + 2] = rp; tmp[o + 3] = coc; tmp[o + 4] = vx; tmp[o + 5] = vy; tmp[o + 6] = al; tmp[o + 7] = em; tmp[o + 8] = cr; tmp[o + 9] = cg; tmp[o + 10] = cb;
      depth[nB++] = z;
    }

    // El suelo refleja la escalera; el resto de escenas flota en el vacío
    const mirror = smooth(seg(t, 42.3, 43)) * (1 - smooth(seg(t, 46.6, 47.2)));
    for (let i = 0; i < N; i++) {
      const o = i * S, r = (s0[o + 3] + s1[o + 3]) / 2;
      if (r < .0004) continue;
      const x = s1[o], y = s1[o + 1], z = s1[o + 2];
      if (Math.abs(x - s0[o]) + Math.abs(y - s0[o + 1]) + Math.abs(z - s0[o + 2]) > 3) continue; // vuelve al principio de su corriente
      let b = s1[o + 4];
      if (Dp > 0 && !ink) { const d2 = (x - D[0]) ** 2 + (y - D[1]) ** 2 + (z - D[2]) ** 2; b += Dp * .4 / (.35 + d2 * 1.8); }
      add(s0[o], s0[o + 1], s0[o + 2], x, y, z, r, b, s1[o + 5], 0, i);
      if (mirror > 0 && y > FLOOR - .02) { const y2 = 2 * FLOOR - y - .04, k = Math.exp(-(y - FLOOR) * .9) * .3 * mirror; if (k > .02) add(s0[o], 2 * FLOOR - s0[o + 1] - .04, s0[o + 2], x, y2, z, r, b * k, 0, 0, i); }
    }
    const dv = dustV(t)[0];
    if (dv > .01) for (let i = 0; i < ND; i++) {
      const o = i * 5, x = dust[o] + Math.sin(t * .2 + dust[o + 4] * 40) * .2, y = dust[o + 1] + Math.sin(t * .17 + dust[o + 4] * 90) * .2, z = dust[o + 2];
      let b = dv * (.25 + .7 * dust[o + 4]);
      const w = Math.hypot(x, y, z) - (t - 22) * 9; if (t > 21.98 && t < 24.5) b += 1.6 * Math.exp(-w * w * .8);
      if (Dp > 0) b += Dp * .5 / (.4 + (x - D[0]) ** 2 + (y - D[1]) ** 2 + (z - D[2]) ** 2);
      add(x, y, z, x, y, z, dust[o + 3], b, 0, 0, i);
    }
    // El dato y su estela
    if (Dp > .001) {
      for (let k = 26; k >= 0; k--) {
        const p0 = datumRaw(Math.max(0, t - h - k * .013)), p1 = datumRaw(Math.max(0, t + h - k * .013)), q = 1 - k / 27;
        add(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], (k ? .042 * q * q : .062) * Math.sqrt(Dp), (k ? 2.2 * q * q : 11) * Dp, 0, 1, 0);
      }
    }
    // Orden de lejos a cerca (por cubetas: basta y es rápido)
    counts.fill(0);
    const key = i => 4095 - Math.min(4095, (Math.log2(1 + depth[i]) * 720) | 0);
    for (let i = 0; i < nB; i++) counts[(slot[i] = key(i)) + 1]++;
    for (let k = 0; k < 4096; k++) counts[k + 1] += counts[k];
    for (let i = 0; i < nB; i++) order[counts[slot[i]]++] = i;
    for (let k = 0; k < nB; k++) { const a = order[k] * 11, b = k * 11; for (let j = 0; j < 11; j++) beads[b + j] = tmp[a + j]; }

    if (t > 47.6 && t < 51.4) {
      // Las 34 certificaciones, unidas por un hilo
      const n = clamp((t - 47.4) / 1.6) * 34, op = cerOpen(t), L = cerCam.look;
      for (let k = 0; k < Math.min(34, n); k++) {
        const e = Math.min(k + 1, n), a = cerAt(k, RC).map((v, i) => L[i] + (v - L[i]) * op), b = cerAt(e, RC).map((v, i) => L[i] + (v - L[i]) * op), p = project(c, ...a), q = project(c, ...b), g = k < 20 ? GOLD : SILVER;
        lines.set([p[0], p[1], q[0], q[1], 1.6, .5 * (1 - seg(t, 50.4, 51)), g[0], g[1], g[2]], nL++ * 9);
      }
    }

    const b = ink ? null : bg$(Math.min(t, 53)).map(v => v / 1000);
    const wash = smoother(seg(t, 54.1, 55)) * (1 - smooth(seg(t, 55, 55.05)));
    const g = c.fwd, gy = .02, gl = Math.hypot(g[0], g[2]) || 1;
    return {
      cam: c, beads, nBeads: nB, lines, nLines: nL, ink,
      light: [-.45, .62, .64],
      picture: t > 51 && t < 55 ? smooth(seg(t, 51.05, 51.9)) : 0,
      bg: ink ? { low: PAPER, mid: PAPER, top: PAPER, glow: [0, 0, 0], glowDir: [0, 1, 0], glowPow: 1, haze: 0, soft: 1 }
        : { low: b.slice(0, 3), mid: b.slice(3, 6), top: b.slice(6, 9), glow: b.slice(9, 12), glowDir: [g[0], g[1] * .6 + gy, g[2]].map((v, _, a) => v / Math.hypot(...a)), glowPow: 9, haze: .9, soft: .42 },
      post: { bloom: ink ? 0 : .055, exposure: ink ? 1 : 1.12, vignette: ink ? 0 : .5, wash: t < 55 ? wash : 0, paper: ink, paperColor: PAPER, seed: Math.round(t * 60) % 997 / 997 },
      fade, t,
    };
  }
  return { DURATION, T, CLICK, HOPS, RINGS, NODE, UNDER, N, frame, state, datumRaw, camera, project, eduC, onStair, TB, W, H, V };
};
