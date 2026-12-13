// Showreel de Daniel Navarro Delgado: animación determinista.
// window.renderAt(t) deja la escena exactamente como debe verse en el
// segundo t, sin relojes ni animaciones CSS, para que render.js pueda
// capturar fotograma a fotograma y el resultado sea siempre el mismo.
(() => {
  'use strict';
  const Q = new URLSearchParams(location.search);
  const LANG = Q.get('lang') === 'en' ? 'en' : 'es';
  const V = Q.get('fmt') === 'v';
  const TEASER = Q.has('teaser'); // el teaser salta entre escenas: sin barra de progreso
  const W = V ? 1080 : 1920, H = V ? 1920 : 1080;
  const C = window.CONTENT[LANG];
  document.documentElement.lang = LANG;
  document.body.classList.toggle('v', V);

  // ---- Tiempo: 96 pulsaciones por minuto, compás de 2,5 s ----
  const BEAT = 0.625;
  const S = {
    intro: [0, 5], name: [5, 10], flow: [10, 17.5], c02: [17.5, 27.5], c01: [27.5, 32.5],
    career: [32.5, 37.5], edu: [37.5, 42.5], certs: [42.5, 47.5], method: [47.5, 50],
    world: [50, 55], close: [55, 60],
  };
  const DURATION = 60;

  // ---- Cifras (las mismas que en la web) ----
  const FIG = {
    bars: [{ from: 100, to: 20, pct: 80 }, { from: 100, to: 10, pct: 90 }],
    steps: [6, 6, 12, 6], stepH: [0.36, 0.54, 0.76, 1],
    issuers: [
      { n: 'Oracle', total: 10, ai: 6 }, { n: 'LinkedIn Learning', total: 8, ai: 0 },
      { n: 'Deloitte', total: 5, ai: 4 }, { n: 'Google', total: 4, ai: 4 },
      { n: 'Anthropic', total: 3, ai: 3 }, { n: 'OpenAI', total: 3, ai: 3 }, { n: 'Udemy', total: 1, ai: 0 },
    ],
  };
  const pct = n => LANG === 'es' ? `−${n} %` : `−${n}%`;
  const dec = (x, d) => { const s = x.toFixed(d); return LANG === 'es' ? s.replace('.', ',') : s; };

  // ---- Utilidades ----
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;
  const eOut = p => 1 - Math.pow(1 - p, 3);
  const eOut5 = p => 1 - Math.pow(1 - p, 5);
  const eInOut = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const eExpo = p => p >= 1 ? 1 : 1 - Math.pow(2, -10 * p);
  const eBack = p => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, p) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], p))).join(',')})`; };
  const NS = 'http://www.w3.org/2000/svg';
  function el(tag, cls, html, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }
  function sv(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  const at = (e, x, y) => { e.style.left = x + 'px'; e.style.top = y + 'px'; };
  // Una línea con máscara: el texto sube desde abajo
  function mline(html, parent, cls = '') { const m = el('span', 'm ' + cls, null, parent); el('span', 'mi', html, m); return m; }
  function mask(m, p) { m.firstChild.style.transform = `translateY(${(1 - eOut5(p)) * 108}%)`; }
  function rise(e, p, d = 36, blur = true) {
    const q = eOut(clamp(p));
    e.style.opacity = q;
    e.style.transform = `translateY(${(1 - q) * d}px)`;
    if (blur) e.style.filter = q < 1 ? `blur(${(1 - q) * 10}px)` : 'none';
  }
  // Curva suave que pasa por los puntos (Catmull-Rom)
  function smooth(pts) {
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
    }
    return d;
  }
  // Interpolación por claves [t, valor...] con curva suave
  function keys(K, t) {
    if (t <= K[0][0]) return K[0].slice(1);
    for (let i = 0; i < K.length - 1; i++) {
      const a = K[i], b = K[i + 1];
      if (t <= b[0]) { const p = eInOut(seg(t, a[0], b[0])); return a.slice(1).map((v, j) => lerp(v, b[j + 1], p)); }
    }
    return K[K.length - 1].slice(1);
  }

  const stage = document.getElementById('stage');
  stage.style.width = W + 'px';
  stage.style.height = H + 'px';

  // =====================================================================
  // FONDO: el valle del hero, con cámara, puesta de sol y noche
  // =====================================================================
  const VA = window.VALLEY;
  const valley = sv('svg', { class: 'valley', preserveAspectRatio: 'xMidYMid slice' }, stage);
  const defs = sv('defs', {}, valley);
  const sky = sv('linearGradient', { id: 'sky', x1: 0, y1: -800, x2: 0, y2: 790, gradientUnits: 'userSpaceOnUse' }, defs);
  const SKY_DAY = [[0, '#060609'], [.55, '#08080c'], [.75, '#0d0b0d'], [.9, '#2a1d0e'], [.96, '#5c3f15'], [1, '#8a6019']];
  const SKY_NIGHT = [[0, '#030308'], [.55, '#05060d'], [.75, '#080914'], [.9, '#0e0f20'], [.96, '#16162c'], [1, '#201d36']];
  const skyStops = SKY_DAY.map(([o, c]) => sv('stop', { offset: o, 'stop-color': c }, sky));
  const sunG = sv('radialGradient', { id: 'sunG', cx: 1180, cy: 772, r: 640, gradientUnits: 'userSpaceOnUse' }, defs);
  [[0, '#f6d77a', .55], [.18, '#d4a017', .24], [.5, '#8a5a10', .07], [1, '#000', 0]].forEach(([o, c, a]) => sv('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, sunG));
  const rivG = sv('linearGradient', { id: 'rivG', x1: 0, y1: 760, x2: 0, y2: 1000, gradientUnits: 'userSpaceOnUse' }, defs);
  [[0, '#fff3c8'], [.4, '#f2c94c'], [1, '#b8860b']].forEach(([o, c]) => sv('stop', { offset: o, 'stop-color': c }, rivG));
  const glowF = sv('filter', { id: 'glow', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  sv('feGaussianBlur', { stdDeviation: 6 }, glowF);
  const softF = sv('filter', { id: 'soft', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  sv('feGaussianBlur', { stdDeviation: 2.2 }, softF);

  sv('rect', { x: -1600, y: -1600, width: 4800, height: 3400, fill: 'url(#sky)' }, valley);
  const sunGlow = sv('rect', { x: -1600, y: -1600, width: 4800, height: 3400, fill: 'url(#sunG)' }, valley);
  // Estrellas
  const starG = sv('g', {}, valley);
  const R = rng(7), STARS = [];
  for (let i = 0; i < 420; i++) {
    const s = { x: -900 + R() * 3400, y: -1200 + R() * 1950, r: R() < .1 ? 1.9 : (R() < .4 ? 1.3 : .8), a: .25 + R() * .75, f: .6 + R() * 2.2, ph: R() * 6.28 };
    s.e = sv('circle', { cx: s.x, cy: s.y, r: s.r, fill: '#f0ede8' }, starG);
    STARS.push(s);
  }
  const horizon = VA.horizon.map((d, i) => sv('path', { d, fill: 'none', stroke: '#d4a017', 'stroke-opacity': i ? .22 : .3, 'stroke-width': i ? 1.2 : 1.4, 'stroke-dasharray': i ? '5 8' : '' }, valley));
  const sun = sv('circle', { cx: 1180, cy: 780, r: 74, fill: '#f8dc8a', opacity: .9 }, valley);
  const RIDGE_NIGHT = ['#24213a', '#18172a', '#100f1d', '#0a0a12'];
  const ridges = VA.ridges.map((r, i) => ({ day: r.fill, night: RIDGE_NIGHT[i], so: r.strokeOpacity, e: sv('path', { d: r.d, fill: r.fill, stroke: '#f2c94c', 'stroke-opacity': r.strokeOpacity, 'stroke-width': 1.2 }, valley) }));
  const riverG = sv('g', {}, valley);
  const rivGlow = sv('path', { d: VA.river.body, fill: '#f2c94c', filter: 'url(#glow)', opacity: 0 }, riverG);
  sv('path', { d: VA.river.halo, fill: 'none', stroke: '#f2c94c', 'stroke-opacity': .1, 'stroke-width': 18, 'stroke-linejoin': 'round' }, riverG);
  const rivBody = sv('path', { d: VA.river.body, fill: 'url(#rivG)', opacity: .74 }, riverG);
  const rivFlow = sv('path', { d: VA.river.flow, fill: 'none', stroke: '#fffaf0', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-dasharray': '2 14', opacity: .85 }, riverG);
  sv('path', { d: VA.ground, fill: '#0a0a0f' }, valley);

  // Cámara del valle: [t, centro x, centro y, zoom]
  const CAM_H = [
    [0, 820, -420, 1.0], [3.4, 820, -330, 1.0], [5.7, V ? 1040 : 800, 560, 1.12], [10, V ? 1060 : 830, 600, 1.24],
    [11.5, 990, 700, 1.5], [17.5, 960, 740, 1.75], [18.2, 1000, 560, 1.1], [42, 880, 420, 1.02],
    [43.6, 850, 330, 1.0], [50, 860, 350, 1.04], [55, 1080, 470, 1.04], [60, 1100, 500, 1.1],
  ];
  // En vertical el río va a un lado, para que no cruce los textos
  const CAM_V = [
    [0, 700, -420, 1.0], [3.4, 700, -330, 1.0], [5.7, 680, 600, 1.12], [10, 690, 600, 1.2],
    [11.5, 860, 700, 1.5], [17.5, 880, 720, 1.6], [18.2, 700, 560, 1.1], [42, 650, 450, 1.02],
    [43.6, 560, 300, 1.0], [50, 560, 320, 1.04], [55, 540, 330, 1.0], [60, 540, 350, 1.05],
  ];
  const CAM = V ? CAM_V : CAM_H;
  const BASEW = V ? 820 : 1600;
  // Velo oscuro sobre el valle (0 = valle limpio, 1 = negro)
  const DIM = [[0, 0], [5, 0], [10, 0], [11.2, .7], [17.4, .72], [18, .84], [42, .84], [43.2, .08], [47.4, .1], [47.8, .62], [54.8, .62], [55.4, .05], [60, .05]];
  // Noche (0 = atardecer, 1 = noche cerrada) y visibilidad de estrellas
  const NIGHT = [[0, 0], [17.5, 0.1], [42, .75], [43.6, 1], [60, 1]];
  const STARV = [[0, .85], [4, .7], [6, .25], [17.5, .25], [42, .5], [43.5, 1], [60, 1]];

  const dim = el('div', 'dim', null, stage);

  // =====================================================================
  // ESCENAS
  // =====================================================================
  const scenes = {};
  function scene(id) { const s = el('div', 'scene s-' + id, null, stage); scenes[id] = s; return s; }

  // ---- 1 · Intro ----
  const sIntro = scene('intro');
  const introRule = sv('svg', { class: 'intro-rule', width: W, height: 4, viewBox: `0 0 ${W} 4` }, sIntro);
  const introRuleL = sv('line', { x1: W / 2, y1: 2, x2: W / 2, y2: 2, stroke: '#f2c94c', 'stroke-width': 2 }, introRule);
  const introDot = el('div', null, null, sIntro);
  Object.assign(introDot.style, { width: '14px', height: '14px', borderRadius: '50%', background: '#fff3c8', boxShadow: '0 0 30px 8px rgba(242,201,76,.7)' });
  const introWords = el('div', 'intro-words', null, sIntro);
  const iw = C.intro.words.map((w, i) => mline(w, introWords, 'w' + (i + 1)));
  const introLine = el('div', 'intro-line', C.intro.line, sIntro);

  // ---- 2 · Nombre ----
  const sName = scene('name');
  const nEyebrow = el('div', 'kicker name-eyebrow', C.name.eyebrow, sName);
  const nBig = el('div', 'name-big', null, sName);
  const n1 = mline(C.name.first, nBig);
  const n2wrap = el('span', 'm', null, nBig);
  const n2in = el('span', 'mi', `<span class="n2">${C.name.middle}</span><span class="n3">${C.name.last}</span>`, n2wrap);
  const nSub = el('div', 'name-sub', C.name.sub, sName);
  const nMeta = el('div', 'name-meta', C.name.meta.map((m, i) => `<span class="pill">${i ? '' : '<span class="dot"></span>'}${m}</span>`).join(''), sName);
  const portrait = el('div', 'portrait', '<img src="../../img/foto-perfil.jpg" alt="">', sName);

  // ---- 3 · Del dato a la decisión ----
  const sFlow = scene('flow');
  const fTitle = el('div', 'title flow-title', null, sFlow);
  const fT = C.flow.title.map(l => mline(l, fTitle));
  const fSvg = sv('svg', { class: 'overlay-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}` }, sFlow);
  const FPTS = V
    ? [[150, 520], [190, 640], [250, 790], [190, 930], [130, 1080], [190, 1220], [250, 1370], [190, 1510], [150, 1650]]
    : [[60, 720], [300, 650], [520, 700], [740, 650], [960, 610], [1180, 650], [1400, 700], [1620, 650], [1870, 600]];
  const NODE_I = [1, 3, 5, 7];
  const fd = smooth(FPTS);
  const fGrad = sv('linearGradient', { id: 'fGrad', x1: 0, y1: 0, x2: V ? 0 : 1, y2: V ? 1 : 0 }, defs);
  [[0, '#8a6019'], [.5, '#d4a017'], [1, '#fff3c8']].forEach(([o, c]) => sv('stop', { offset: o, 'stop-color': c }, fGrad));
  const fHalo = sv('path', { d: fd, fill: 'none', stroke: '#f2c94c', 'stroke-opacity': .12, 'stroke-width': 30, 'stroke-linecap': 'round' }, fSvg);
  const fMain = sv('path', { d: fd, fill: 'none', stroke: 'url(#fGrad)', 'stroke-width': 5, 'stroke-linecap': 'round' }, fSvg);
  const fLen = fMain.getTotalLength();
  [fHalo, fMain].forEach(p => p.setAttribute('stroke-dasharray', fLen));
  const PARTS = [];
  const pg = sv('g', {}, fSvg);
  for (let i = 0; i < 46; i++) PARTS.push({ o: i / 46, r: i % 5 === 0 ? 4.2 : 2.6, e: sv('circle', { r: 3, fill: '#fff3c8' }, pg) });
  const nodes = NODE_I.map((pi, i) => {
    const [x, y] = FPTS[pi];
    const g = sv('g', { transform: `translate(${x},${y})` }, fSvg);
    const halo = sv('circle', { r: 46, fill: '#f2c94c', opacity: 0, filter: 'url(#glow)' }, g);
    const ring = sv('circle', { r: 26, fill: '#0a0a0f', stroke: '#f2c94c', 'stroke-width': 2.5 }, g);
    const core = sv('circle', { r: 9, fill: '#fff3c8' }, g);
    const st = C.flow.stations[i];
    const lab = el('div', 'station', `<div class="k">0${i + 1} · ${st.k}</div><div class="t">${st.t}</div><div class="d">${st.d}</div>`, sFlow);
    if (V) at(lab, x + 90, y - 48); else at(lab, x - 180, y + 70);
    return { g, halo, ring, core, lab, x, y };
  });
  const fFoot = el('div', 'flow-foot', `<span class="pill"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f2c94c" stroke-width="2" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>${C.flow.foot}</span>`, sFlow);

  // ---- 4 · Caso 02 ----
  const sC02 = scene('c02');
  const aL = el('div', 'c02-a-left', null, sC02);
  const aK = el('div', 'kicker', C.c02.kicker, aL);
  const aT = el('div', 'title', null, aL);
  const aTl = C.c02.title.map(l => mline(l, aT));
  const aC = el('div', 'body', C.c02.context, aL);
  const bars = el('div', 'c02-bars', null, sC02);
  const bLab = el('div', 'lab', C.c02.barsLabel, bars);
  const brows = C.c02.bars.map((name, i) => {
    const r = el('div', 'brow', null, bars);
    const top = el('div', 'top', `<span class="name">${name}</span>`, r);
    const p = el('span', 'pct', pct(0), top);
    const tr = el('div', 'track', null, r);
    const fill = el('div', 'fill', null, tr);
    el('div', 'before', C.c02.before, tr);
    const now = el('div', 'now', '', tr);
    return { r, p, fill, now };
  });
  const bL = el('div', 'c02-b-left', null, sC02);
  const fte = el('div', 'fte', `<span class="n">2</span><span class="u">${C.c02.fteUnit}</span>`, bL);
  const fteT = el('div', 'fte-text', C.c02.fte, bL);
  const stats = el('div', 'c02-stats', null, sC02);
  const statEls = C.c02.stats.map(s => {
    const r = el('div', 'stat', null, stats);
    const v = el('span', 'v', s.v, r);
    el('span', 'l', s.l, r);
    return { r, v, s };
  });

  // ---- 5 · Caso 01 ----
  const sC01 = scene('c01');
  const c1L = el('div', 'c01-left', null, sC01);
  const c1K = el('div', 'kicker', C.c01.kicker, c1L);
  const c1T = el('div', 'title', null, c1L);
  const c1Tl = C.c01.title.map(l => mline(l, c1T));
  const c1Role = el('div', 'c01-role', C.c01.role, c1L);
  const c1Chips = el('div', 'chips', C.c01.levers.map(l => `<span class="pill">${l}</span>`).join(''), c1L);
  const RC = V ? [540, 1340] : [1370, 540], RR = V ? 300 : 330;
  const c1Svg = sv('svg', { class: 'overlay-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}` }, sC01);
  const grid = sv('g', {}, c1Svg);
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) sv('rect', { x: RC[0] - 315 + c * 70, y: RC[1] - 315 + r * 70, width: 66, height: 66, rx: 4, fill: 'none', stroke: '#f2c94c', 'stroke-opacity': .22 }, grid);
  const radar = sv('g', { transform: `translate(${RC[0]},${RC[1]})` }, c1Svg);
  const ang = i => -Math.PI / 2 + i * 2 * Math.PI / 9;
  const ptsAt = rr => Array.from({ length: 9 }, (_, i) => [Math.cos(ang(i)) * rr, Math.sin(ang(i)) * rr]);
  const rings = [1, 2, 3, 4, 5].map(k => sv('polygon', { points: ptsAt(RR * k / 5).map(p => p.join(',')).join(' '), fill: k === 5 ? 'rgba(212,160,23,.05)' : 'none', stroke: '#f2c94c', 'stroke-opacity': k === 5 ? .5 : .2, 'stroke-width': 1.5 }, radar));
  const spokes = ptsAt(RR).map(p => sv('line', { x1: 0, y1: 0, x2: p[0], y2: p[1], stroke: '#f2c94c', 'stroke-opacity': .16, 'stroke-width': 1.2 }, radar));
  const ringLab = [1, 2, 3, 4, 5].map(k => { const t = sv('text', { x: 12, y: -RR * k / 5 + 6, fill: '#a39b90', 'font-family': 'JetBrains Mono', 'font-size': 16 }, radar); t.textContent = k; return t; });
  const outer = sv('polyline', { points: ptsAt(RR).concat([ptsAt(RR)[0]]).map(p => p.join(',')).join(' '), fill: 'none', stroke: '#f2c94c', 'stroke-width': 3.5, 'stroke-linejoin': 'round' }, radar);
  const outerLen = RR * 2 * Math.sin(Math.PI / 9) * 9;
  outer.setAttribute('stroke-dasharray', outerLen);
  const dnodes = ptsAt(RR).map((p, i) => {
    const g = sv('g', { transform: `translate(${p[0]},${p[1]})` }, radar);
    const h = sv('circle', { r: 34, fill: '#f2c94c', opacity: 0, filter: 'url(#glow)' }, g);
    const c = sv('circle', { r: 25, fill: '#0a0a0f', stroke: '#f2c94c', 'stroke-width': 2 }, g);
    const t = sv('text', { 'text-anchor': 'middle', y: 7, 'font-family': 'JetBrains Mono', 'font-size': 20, 'font-weight': 600, fill: '#f2c94c' }, g);
    t.textContent = i + 1;
    return { g, h, c, t };
  });
  const c1Count = el('div', 'c01-count', `<div class="n">1</div><div class="l">${C.c01.domains}</div>`, sC01);
  at(c1Count, RC[0] - 210, RC[1] - 110);
  const c1N = c1Count.querySelector('.n');
  const c1Sub = el('div', 'c01-sub', C.c01.maturity, sC01);
  at(c1Sub, RC[0] - (V ? 450 : 400), RC[1] + RR + (V ? 70 : 60));

  // ---- 6 · Trayectoria ----
  const sCar = scene('career');
  const carT = el('div', 'title career-title', null, sCar);
  const carTl = C.career.title.map(l => mline(l, carT));
  const steps = C.career.steps.map((s, i) => {
    const e = el('div', 'step' + (i === 3 ? ' now' : ''), `<div class="when">${s.when}</div><div class="role">${s.role}</div><div class="org">${s.org}</div>${s.badge ? `<div class="badge">${s.badge}</div>` : ''}`, sCar);
    return e;
  });
  const carSvg = sv('svg', { class: 'overlay-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}` }, sCar);
  let stairPts;
  if (!V) {
    const X0 = 170, X1 = 1750, GAP = 14, BASE = 960, HMAX = 560;
    const tot = FIG.steps.reduce((a, b) => a + b, 0), avail = X1 - X0 - GAP * 3;
    let x = X0; stairPts = [];
    steps.forEach((e, i) => {
      const w = avail * FIG.steps[i] / tot, h = HMAX * FIG.stepH[i];
      Object.assign(e.style, { left: x + 'px', top: (BASE - h) + 'px', width: w + 'px', height: h + 'px' });
      stairPts.push([x, BASE - h], [x + w, BASE - h]);
      x += w + GAP;
    });
    sv('line', { x1: X0, y1: BASE + 1, x2: X1, y2: BASE + 1, stroke: '#f2c94c', 'stroke-opacity': .35, 'stroke-width': 1.5 }, carSvg);
  } else {
    const Y1 = 1720, GAP = 18, HS = [200, 200, 300, 200], WMAX = 900, X0 = 90;
    let y = Y1; stairPts = [];
    steps.forEach((e, i) => {
      const h = HS[i], w = WMAX * (0.62 + 0.38 * FIG.stepH[i]);
      y -= h;
      Object.assign(e.style, { left: X0 + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      stairPts.push([X0 + w, y + h], [X0 + w, y]);
      y -= GAP;
    });
  }
  const stairLine = sv('polyline', { points: stairPts.map(p => p.join(',')).join(' '), fill: 'none', stroke: '#fff3c8', 'stroke-width': 3, 'stroke-linejoin': 'round', filter: 'url(#soft)' }, carSvg);
  let stairLen = 0; for (let i = 1; i < stairPts.length; i++) stairLen += Math.hypot(stairPts[i][0] - stairPts[i - 1][0], stairPts[i][1] - stairPts[i - 1][1]);
  stairLine.setAttribute('stroke-dasharray', stairLen);

  // ---- 7 · Formación ----
  const sEdu = scene('edu');
  const eduT = el('div', 'title edu-title', null, sEdu);
  const eduTl = C.edu.title.map(l => mline(l, eduT));
  const eduItems = C.edu.items.map((it, i) => {
    const e = el('div', 'edu-item', `<div class="g"><span class="gv"></span><span class="go">${it.of}</span></div><div class="nm">${it.name}</div><div class="sc">${it.school}</div>${it.note ? `<span class="nt">${it.note}</span>` : ''}`, sEdu);
    if (V) at(e, 90, 520 + i * 450); else at(e, 170 + i * 570, 430);
    return { e, gv: e.querySelector('.gv'), it };
  });

  // ---- 8 · Certificaciones ----
  const sCert = scene('certs');
  const cSvg = sv('svg', { class: 'overlay-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}` }, sCert);
  const R2 = rng(34);
  const CSTARS = [];
  const issuerEls = [];
  FIG.issuers.forEach((iss, k) => {
    let cx, cy;
    if (V) { const row = k < 3 ? 0 : 1, col = row ? k - 3 : k, n = row ? 4 : 3; cx = (W / (n + 1)) * (col + 1); cy = 300 + row * 330; }
    else { cx = 200 + k * 253; cy = 300 + Math.sin(k * 1.1) * 40; }
    const g = sv('g', {}, cSvg);
    const pts = [];
    const rad = 34 + Math.sqrt(iss.total) * 22;
    for (let j = 0; j < iss.total; j++) {
      const a = (j / iss.total) * 6.283 + R2() * .9, rr = iss.total === 1 ? 0 : rad * (.45 + R2() * .55);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * .8]);
    }
    const lines = sv('polyline', { points: pts.map(p => p.join(',')).join(' '), fill: 'none', stroke: '#f0ede8', 'stroke-opacity': .22, 'stroke-width': 1.2 }, g);
    let len = 0; for (let j = 1; j < pts.length; j++) len += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
    lines.setAttribute('stroke-dasharray', Math.max(1, len));
    pts.forEach((p, j) => {
      const isAi = j < iss.ai;
      const h = sv('circle', { cx: p[0], cy: p[1], r: 16, fill: isAi ? '#f2c94c' : '#f0ede8', opacity: 0, filter: 'url(#glow)' }, g);
      const c = sv('circle', { cx: p[0], cy: p[1], r: isAi ? 6 : 5, fill: isAi ? '#fff0b8' : '#f0ede8' }, g);
      CSTARS.push({ h, c, isAi, k, j });
    });
    const lab = el('div', 'issuer', `${iss.n} · <b>${iss.total}</b>`, sCert);
    at(lab, cx - 120, cy + rad * .8 + 30);
    issuerEls.push({ lines, len, lab, g });
  });
  // Orden de aparición: estrella a estrella, emisor tras emisor
  const certCount = el('div', 'cert-count', `<span class="n">0</span><span class="u">${C.certs.unit}</span>`, sCert);
  const certN = certCount.querySelector('.n');
  const certAi = el('div', 'cert-ai', C.certs.ai, sCert);
  const certLeg = el('div', 'cert-legend', `<span><i style="background:#f2c94c;box-shadow:0 0 10px #f2c94c"></i>${C.certs.legendAi}</span><span><i style="background:#f0ede8"></i>${C.certs.legendOther}</span>`, sCert);

  // ---- 9 · Método ----
  const sMet = scene('method');
  const mK = el('div', 'method-kicker', `<span class="kicker">${C.method.kicker}</span>`, sMet);
  const mRow = el('div', 'method-row', null, sMet);
  const mWords = C.method.words.map((w, i) => el('div', 'mw', `<div class="num">0${i + 1}</div><div class="word">${w}</div>`, mRow));

  // ---- 10 · Mundo 3D ----
  const sWorld = scene('world');
  const wImg = el('img', 'world-img', null, sWorld);
  wImg.alt = '';
  el('div', 'world-shade', null, sWorld);
  const wCap = el('div', 'world-cap', null, sWorld);
  const wK = el('div', 'kicker', C.world.kicker, wCap);
  const wT = el('div', 'title', null, wCap);
  const wTl = mline(C.world.title, wT);
  const wS = el('div', 'body', C.world.sub, wCap);
  const wU = el('span', 'pill', C.world.url, wCap);

  // ---- 11 · Cierre ----
  const sClose = scene('close');
  const clName = el('div', 'close-name', null, sClose);
  const clN = V
    ? [mline(C.name.first, clName), mline(`<em>${C.name.middle}</em>`, clName), mline(C.name.last, clName)]
    : [mline(`${C.name.first} <em>${C.name.middle}</em> ${C.name.last}`, clName)];
  const clRole = el('div', 'close-role', `${C.close.role} · ${C.close.meta}`, sClose);
  const clRule = el('div', 'close-rule', null, sClose);
  const clAsk = el('div', 'close-ask', C.close.ask, sClose);
  const clUrl = el('div', 'close-url', `<span class="pill">${C.close.url}</span>`, sClose);

  // ---- Marco, viñeta, grano y fundido ----
  const chrome = el('div', 'chrome', null, stage);
  const who = el('div', 'who', C.who, chrome);
  const chap = el('div', 'chap', '', chrome);
  const pbar = el('div', 'bar', null, chrome);
  el('div', 'vignette', null, stage);
  const grain = el('canvas', 'grain', null, stage);
  grain.width = W / 2; grain.height = H / 2;
  grain.style.width = W + 'px'; grain.style.height = H + 'px';
  { const g = grain.getContext('2d'), im = g.createImageData(grain.width, grain.height), r = rng(99);
    for (let i = 0; i < im.data.length; i += 4) { const v = r() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); }
  const black = el('div', 'black', null, stage);

  // =====================================================================
  // RENDER
  // =====================================================================
  function sceneAlpha(id, t) {
    const [s, e] = S[id];
    const pin = s === 0 ? 1 : seg(t, s - .12, s + .38);
    const pout = e >= DURATION ? 0 : seg(t, e - .3, e + .12);
    return { a: eOut(pin) * (1 - eInOut(pout)), pin, pout };
  }
  function show(id, t, opts = {}) {
    const sc = scenes[id];
    const { a, pin, pout } = sceneAlpha(id, t);
    sc.style.display = a <= 0.001 ? 'none' : 'block';
    sc.style.opacity = a;
    const sc1 = (opts.zoomIn ?? 1) ? 1 + (1 - eOut(pin)) * -0.03 : 1;
    const sc2 = 1 + eInOut(pout) * 0.06;
    sc.style.transform = `scale(${sc1 * sc2})`;
    sc.style.filter = pout > 0 ? `blur(${eInOut(pout) * 10}px)` : 'none';
    return a > 0.001;
  }

  function renderAt(t) {
    t = clamp(t, 0, DURATION);

    // ---- Fondo ----
    const [cx, cy0, z] = keys(CAM, t);
    const vw = BASEW / z, vh = vw * H / W;
    const cy = Math.min(cy0, 1000 - vh / 2);
    valley.setAttribute('viewBox', `${cx - vw / 2} ${cy - vh / 2} ${vw} ${vh}`);
    const night = keys(NIGHT, t)[0];
    skyStops.forEach((s, i) => s.setAttribute('stop-color', mix(SKY_DAY[i][1], SKY_NIGHT[i][1], night)));
    sunGlow.setAttribute('opacity', 1 - night);
    sun.setAttribute('cy', 780 + night * 140);
    sun.setAttribute('opacity', .9 * (1 - night * .9));
    ridges.forEach(r => { r.e.setAttribute('fill', mix(r.day, r.night, night)); r.e.setAttribute('stroke-opacity', r.so * (1 - night * .55)); });
    horizon.forEach((h, i) => h.setAttribute('stroke-opacity', (i ? .22 : .3) * (1 - night * .5)));
    const sv_ = keys(STARV, t)[0];
    STARS.forEach(s => s.e.setAttribute('opacity', (s.a * (.65 + .35 * Math.sin(t * s.f + s.ph))) * sv_));
    rivGlow.setAttribute('opacity', .15 + night * .45);
    rivBody.setAttribute('opacity', .74 + night * .2);
    rivFlow.setAttribute('stroke-dashoffset', -t * 12.3);
    dim.style.opacity = keys(DIM, t)[0];

    // ---- 1 · Intro ----
    if (show('intro', t)) {
      const p = eInOut(seg(t, .35, 1.4));
      introRuleL.setAttribute('x1', W / 2 - p * W * .36); introRuleL.setAttribute('x2', W / 2 + p * W * .36);
      introRule.style.opacity = 1 - seg(t, 3.9, 4.6) * .6;
      const dp = seg(t, .1, .5);
      introDot.style.opacity = dp * (1 - seg(t, 1.1, 1.6));
      at(introDot, W / 2 - 7, (V ? 1206 : 761) - 7);
      introDot.style.transform = `scale(${.4 + eBack(dp) * .6 + Math.sin(t * 9) * .05})`;
      const wt = [1.25, 2.5, 3.75];
      iw.forEach((m, i) => mask(m, seg(t, wt[i], wt[i] + .55)));
      rise(introLine, seg(t, 3.95, 4.5), 20);
    }

    // ---- 2 · Nombre ----
    if (show('name', t)) {
      rise(nEyebrow, seg(t, 5.25, 5.8), 20);
      mask(n1, seg(t, 5.4, 6.05));
      n2in.style.transform = `translateY(${(1 - eOut5(seg(t, 5.65, 6.3))) * 108}%)`;
      rise(nSub, seg(t, 6.35, 6.95));
      rise(nMeta, seg(t, 6.7, 7.25), 24);
      const pp = eOut5(seg(t, 5.35, 6.5));
      portrait.style.clipPath = `inset(${(1 - pp) * 100}% 0 0 0 round 30px)`;
      const drift = seg(t, 5, 10);
      portrait.firstChild.style.transform = `scale(${1.14 - pp * .08 - drift * .03})`;
      portrait.style.transform = `translateY(${(1 - pp) * 40 - drift * 14}px)`;
      nBig.style.transform = `translateX(${-drift * 10}px)`;
    }

    // ---- 3 · Flujo ----
    if (show('flow', t)) {
      fT.forEach((m, i) => mask(m, seg(t, 10.2 + i * .15, 10.85 + i * .15)));
      const dp = eInOut(seg(t, 10.45, 15.2));
      [fHalo, fMain].forEach(p => p.setAttribute('stroke-dashoffset', fLen * (1 - dp)));
      const head = dp * fLen;
      PARTS.forEach((pt, i) => {
        const u = ((t - 10) * .085 + pt.o) % 1;
        const L = u * fLen;
        const vis = L < head ? clamp((head - L) / 60) : 0;
        const q = fMain.getPointAtLength(L);
        pt.e.setAttribute('cx', q.x); pt.e.setAttribute('cy', q.y);
        pt.e.setAttribute('r', pt.r);
        pt.e.setAttribute('opacity', vis * (.55 + .45 * Math.sin(u * 40 + i)));
      });
      // Cada estación se enciende cuando llega el río
      nodes.forEach((n, i) => {
        const L = fLen * NODE_I[i] / (FPTS.length - 1);
        const arrive = 10.45 + (15.2 - 10.45) * invEase(L / fLen);
        const p = seg(t, arrive - .05, arrive + .45);
        const pulse = Math.exp(-Math.max(0, t - arrive) * 2.2) * (t > arrive ? 1 : 0);
        n.g.style.opacity = .25 + .75 * eOut(seg(t, arrive - .4, arrive));
        n.ring.setAttribute('r', 22 + eBack(p) * 6);
        n.ring.setAttribute('fill', p > .5 ? '#1a1406' : '#0a0a0f');
        n.core.setAttribute('r', 3 + eBack(p) * 7);
        n.halo.setAttribute('opacity', .15 * p + .7 * pulse);
        rise(n.lab, seg(t, arrive, arrive + .5), 24);
      });
      rise(fFoot, seg(t, 15.6, 16.2), 20);
    }

    // ---- 4 · Caso 02 ----
    if (show('c02', t)) {
      const outA = eInOut(seg(t, 22.15, 22.6));
      const A = [aL, bars];
      rise(aK, seg(t, 17.6, 18.1), 16);
      aTl.forEach((m, i) => mask(m, seg(t, 17.75 + i * .12, 18.4 + i * .12)));
      rise(aC, seg(t, 18.4, 19), 20);
      rise(bLab, seg(t, 18.2, 18.7), 16);
      brows.forEach((b, i) => {
        const t0 = 18.75 + i * .625;
        rise(b.r, seg(t, 18.3 + i * .15, 18.85 + i * .15), 30);
        const sh = eExpo(seg(t, t0, t0 + 1.0));
        const f = FIG.bars[i];
        const v = lerp(f.from, f.to, sh);
        b.fill.style.width = v + '%';
        b.p.textContent = pct(Math.round(f.pct * sh));
        b.now.style.left = v + '%';
        b.now.textContent = Math.round(v);
        b.now.style.opacity = seg(t, t0 + .1, t0 + .4);
        b.p.style.transform = `scale(${1 + Math.exp(-Math.max(0, t - t0 - 1) * 5) * (t > t0 + 1 ? .08 : 0)})`;
      });
      A.forEach(e => { e.style.opacity = 1 - outA; e.style.transform = `translateY(${-outA * 60}px)`; e.style.filter = outA ? `blur(${outA * 8}px)` : 'none'; });
      const inB = seg(t, 22.45, 23.2);
      bL.style.display = stats.style.display = inB > 0 ? 'block' : 'none';
      const fp = eOut5(inB);
      fte.style.opacity = fp; fte.style.transform = `translateY(${(1 - fp) * 80}px) scale(${.92 + fp * .08})`; fte.style.transformOrigin = '0 100%';
      rise(fteT, seg(t, 23.0, 23.6));
      statEls.forEach((s, i) => {
        const t0 = 23.1 + i * .42;
        rise(s.r, seg(t, t0, t0 + .5), 30);
        const c = eOut(seg(t, t0, t0 + 1.1));
        if (i === 0) s.v.textContent = '≈' + Math.round(100 * c);
        else if (i === 1) s.v.textContent = Math.round(10 * c) + '+';
        else s.v.textContent = c < 1 ? Math.round(30 * c) + '' : s.s.v;
        if (i === 2 && c >= .98) s.v.textContent = s.s.v;
      });
    }

    // ---- 5 · Caso 01 ----
    if (show('c01', t)) {
      rise(c1K, seg(t, 27.6, 28.1), 16);
      c1Tl.forEach((m, i) => mask(m, seg(t, 27.7 + i * .1, 28.35 + i * .1)));
      rise(c1Role, seg(t, 28.4, 28.9), 20);
      rise(c1Chips, seg(t, 28.6, 29.1), 20);
      const gp = seg(t, 27.5, 28.4);
      grid.style.opacity = (1 - eInOut(gp)) * .9;
      grid.style.transform = `scale(${1 - eInOut(gp) * .25})`; grid.style.transformOrigin = `${RC[0]}px ${RC[1]}px`;
      const rp = eOut(seg(t, 27.8, 28.7));
      radar.setAttribute('transform', `translate(${RC[0]},${RC[1]}) scale(${.7 + rp * .3}) rotate(${(1 - rp) * -20})`);
      rings.forEach((r, k) => r.style.opacity = seg(t, 27.8 + k * .08, 28.2 + k * .08));
      spokes.forEach(s => s.style.opacity = rp);
      ringLab.forEach((l, k) => l.style.opacity = seg(t, 28.6 + k * .06, 28.9 + k * .06));
      let lit = 0;
      dnodes.forEach((d, i) => {
        const t0 = 28.75 + i * .2;
        const p = seg(t, t0, t0 + .3);
        if (t >= t0) lit = i + 1;
        d.g.style.opacity = .3 + .7 * seg(t, 28.2, 28.6);
        d.c.setAttribute('fill', p > .5 ? '#f2c94c' : '#0a0a0f');
        d.t.setAttribute('fill', p > .5 ? '#1d1503' : '#f2c94c');
        d.c.setAttribute('r', 22 + eBack(p) * 4);
        d.h.setAttribute('opacity', p * .35 + Math.exp(-Math.max(0, t - t0) * 3) * (t > t0 ? .6 : 0));
      });
      outer.setAttribute('stroke-dashoffset', outerLen * (1 - eInOut(seg(t, 28.75, 28.75 + 9 * .2))));
      c1N.textContent = Math.max(1, lit);
      rise(c1Count, seg(t, 28.5, 29), 20, false);
      rise(c1Sub, seg(t, 29.2, 29.7), 14);
    }

    // ---- 6 · Trayectoria ----
    if (show('career', t)) {
      carTl.forEach((m, i) => mask(m, seg(t, 32.6 + i * .14, 33.25 + i * .14)));
      steps.forEach((e, i) => {
        const t0 = 33.0 + i * .5;
        const p = eOut5(seg(t, t0, t0 + .6));
        e.style.transform = V ? `scaleX(${.02 + p * .98})` : `scaleY(${.02 + p * .98})`;
        e.style.opacity = seg(t, t0, t0 + .15);
        [...e.children].forEach((c, j) => rise(c, seg(t, t0 + .3 + j * .07, t0 + .7 + j * .07), 16, false));
      });
      stairLine.setAttribute('stroke-dashoffset', stairLen * (1 - eInOut(seg(t, 33.2, 35.4))));
      stairLine.style.opacity = .9;
    }

    // ---- 7 · Formación ----
    if (show('edu', t)) {
      eduTl.forEach((m, i) => mask(m, seg(t, 37.6 + i * .14, 38.25 + i * .14)));
      eduItems.forEach((o, i) => {
        const t0 = 38.1 + i * .45;
        rise(o.e, seg(t, t0, t0 + .6), 50);
        const c = eOut(seg(t, t0, t0 + 1.2));
        const g = o.it.grade;
        if (i === 0) o.gv.textContent = dec(9.7 * c, 1);
        else if (i === 1) o.gv.textContent = Math.round(29 * c) + '/30';
        else o.gv.textContent = g;
      });
    }

    // ---- 8 · Certificaciones ----
    if (show('certs', t)) {
      const T0 = 43.0, DT = .052;
      let shown = 0;
      let order = 0;
      FIG.issuers.forEach((iss, k) => {
        const first = T0 + order * DT;
        issuerEls[k].lines.setAttribute('stroke-dashoffset', issuerEls[k].len * (1 - eInOut(seg(t, first, first + iss.total * DT + .3))));
        rise(issuerEls[k].lab, seg(t, first + .1, first + .5), 14);
        order += iss.total;
      });
      const aiP = seg(t, 45.1, 45.6);
      CSTARS.forEach((s, i) => {
        const t0 = T0 + i * DT;
        const p = seg(t, t0, t0 + .25);
        if (t >= t0) shown = i + 1;
        const tw = .85 + .15 * Math.sin(t * 3 + i);
        s.c.setAttribute('opacity', eOut(p) * tw * (s.isAi ? 1 : 1 - aiP * .35));
        s.c.setAttribute('r', (s.isAi ? 5.5 : 4.5) * (1 + Math.exp(-Math.max(0, t - t0) * 6) * (t > t0 ? 1.2 : 0)) + (s.isAi ? aiP * 1.5 : 0));
        s.h.setAttribute('opacity', (s.isAi ? .25 + aiP * .55 : .12 * (1 - aiP)) * eOut(p) + Math.exp(-Math.max(0, t - t0) * 5) * (t > t0 ? .5 : 0));
      });
      certN.textContent = shown;
      rise(certCount, seg(t, 42.8, 43.3), 30, false);
      rise(certAi, seg(t, 45.1, 45.6), 16);
      rise(certLeg, seg(t, 45.4, 45.9), 12);
    }

    // ---- 9 · Método ----
    if (show('method', t)) {
      rise(mK, seg(t, 47.5, 47.9), 14);
      mWords.forEach((w, i) => { const t0 = 47.5 + i * BEAT; rise(w, seg(t, t0, t0 + .4), 50); });
    }

    // ---- 10 · Mundo 3D ----
    if (show('world', t)) {
      rise(wK, seg(t, 50.5, 51), 16);
      mask(wTl, seg(t, 50.65, 51.3));
      rise(wS, seg(t, 51.1, 51.6), 20);
      rise(wU, seg(t, 51.4, 51.9), 16);
    }

    // ---- 11 · Cierre ----
    if (show('close', t)) {
      clN.forEach((m, i) => mask(m, seg(t, 55.2 + i * .12, 55.95 + i * .12)));
      rise(clRole, seg(t, 55.9, 56.4), 16);
      const rp = eInOut(seg(t, 56.1, 56.9));
      clRule.style.transform = `scaleX(${rp})`;
      rise(clAsk, seg(t, 56.5, 57.1), 20);
      rise(clUrl, seg(t, 56.9, 57.4), 20);
    }

    // ---- Marco ----
    const chi = [S.intro, S.name, S.flow, S.c02, S.c01, S.career, S.edu, S.certs, S.method, S.world, S.close].findIndex(([s, e]) => t >= s && t < e);
    const ci = chi < 0 ? 10 : chi;
    if (chap.dataset.i !== String(ci)) { chap.textContent = C.chapters[ci]; chap.dataset.i = ci; }
    const into = t - [S.intro, S.name, S.flow, S.c02, S.c01, S.career, S.edu, S.certs, S.method, S.world, S.close][ci][0];
    chap.style.opacity = seg(into, .1, .5);
    chrome.style.opacity = seg(t, 4.6, 5.4) * (1 - seg(t, 58.2, 59));
    pbar.style.transform = `scaleX(${t / DURATION})`;
    pbar.style.display = TEASER ? 'none' : '';
    // El grano no aporta nada sobre el vídeo del mundo 3D y encarece la compresión
    grain.style.opacity = .06 * (1 - sceneAlpha('world', t).a);
    black.style.opacity = (1 - seg(t, 0, .5)) + seg(t, 58.6, 59.85);
  }
  // Posición del río (0–1) a tiempo de dibujo: el dibujo va con eInOut
  function invEase(y) { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (eInOut(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; }

  // API para render.js
  window.REEL = { W, H, DURATION, LANG, V, S, BEAT, world: S.world };
  window.renderAt = renderAt;
  window.setWorldFrame = src => new Promise(res => { if (wImg.getAttribute('src') === src) return res(); wImg.onload = wImg.onerror = () => res(); wImg.src = src; });
  window.reelReady = Promise.all([document.fonts.ready, ...[...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; }))]);
  renderAt(parseFloat(Q.get('t') || '0'));
})();
