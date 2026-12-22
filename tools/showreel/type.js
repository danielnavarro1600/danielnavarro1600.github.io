// Capa de texto: todo lo que se lee y no está escrito con cuentas.
// Type.render(t) la deja como debe verse en el segundo t.
window.createType = (root, film, C, V) => {
  'use strict';
  const { clamp, seg, lerp, smooth, smoother, eOut, eOut5, eIn, eInOut } = window.Shapes;
  const { W, H, CLICK, HOPS, RINGS } = film, fmt = V ? 'v' : 'h';
  const pick = x => Array.isArray(x) ? x : x[fmt];
  const rich = s => s.replace(/&/g, '&amp;').replace(/\*(.+?)\*/g, '<em>$1</em>');
  function el(tag, cls, html, parent) {
    const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
    (parent || root).appendChild(e); return e;
  }
  // ---- Piezas ----
  // Un velo muy suave que oscurece solo detrás del texto
  const shades = [];
  function shade(a, b, x, y, rx, ry, k) { const e = el('div', 'shade'); e.style.background = `radial-gradient(ellipse ${rx}px ${ry}px at ${x}px ${y}px, rgba(6,5,5,${k}) 0, rgba(6,5,5,${k * .78}) 38%, rgba(6,5,5,0) 100%)`; shades.push({ e, a, b }); }
  const blocks = [];
  // Cada línea sube desde detrás de su borde; al salir, todo el bloque se va
  function block(cls, out, items) {
    const e = el('div', cls), parts = items.map(([kind, txt, at]) => {
      if (kind === 'big' || kind.startsWith('big ')) {
        const h = el('div', kind, null, e), l = el('span', 'l', null, h), s = el('span', '', rich(txt), l);
        return { at, set: p => { s.style.transform = `translateY(${(1 - eOut5(p)) * 112}%) rotate(${(1 - eOut5(p)) * 2.5}deg)`; } };
      }
      const s = el('div', kind, rich(txt), e);
      return { at, set: p => { const q = eOut(p); s.style.opacity = q; s.style.transform = `translateY(${(1 - q) * 26}px)`; } };
    });
    const b = { e, out, parts, t0: Math.min(...items.map(i => i[2])) };
    blocks.push(b); return b;
  }
  const c = V ? 540 : 960;

  // ---- 1 · Introducción ----
  const wrap2 = s => { // en vertical, la frase va en dos líneas
    if (!V) return [s];
    const w = s.split(' '), n = s.replace(/\*/g, '').length; let k = 1, best = 1e9;
    for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' ').replace(/\*/g, '').length, d = Math.abs(a - (n - a)); if (d < best) { best = d; k = i; } }
    const a = w.slice(0, k).join(' '), b = w.slice(k).join(' '), odd = x => (x.match(/\*/g) || []).length % 2;
    return odd(a) ? [a + '*', '*' + b] : [a, b];
  };
  shade(2.5, 7.75, c, V ? 1380 : 815, V ? 760 : 1080, V ? 420 : 300, .82);
  [[.75, 2.5], [2.85, 4.95], [5.25, 7.55]].forEach(([a, b], i) => block('c intro', b, wrap2(C.intro[i]).map((l, k) => ['big', l, a + k * .12])));

  // ---- 2 · Nombre ----
  block('name', 13.0, [['big a', C.name.lines[0], 8.35], ['big b', C.name.lines[1], 8.55]]);
  const U = film.UNDER, rule = el('div', 'rule');
  Object.assign(rule.style, { left: U.x0 * W + 'px', top: U.y * H - 1.5 + 'px', width: (U.x1 - U.x0) * W + 'px' });
  block('name-sub', 13.0, [['sub', C.name.role, 9.7], ['sub mute', C.name.meta, 9.95]]);

  // ---- 3 · Del dato de origen a la decisión ----
  shade(13.9, 17.9, c, V ? 1120 : 720, V ? 800 : 1150, V ? 420 : 330, .84);
  [[14.0, 15.85], [16.05, 17.75], [18.7, 21.1], [22.1, 23.95]].forEach(([a, b], i) => block(`${i === 2 && !V ? '' : 'c '}flow w${i}`, b, [['big', C.flow[i][0], a], ['sub', C.flow[i][1], a + .28]]));

  // ---- 4 · Caso de cliente ----
  block('c02', 26.0, [...pick(C.c02.title).map((l, i) => ['big', l, 24.15 + i * .11]), ...pick(C.c02.sub).map((l, i) => [i ? 'sub' : 'sub', l, 24.85 + i * .1])]);
  block('pct', 28.25, [['big', C.c02.time, 27.1], ['sub mute', C.c02.cubes[0], 27.3]]);
  block('pct', 31.75, [['big', C.c02.time, 31.05], ['sub mute', C.c02.cubes[1], 31.2]].map(x => x));
  const levels = [[0, 25.35, 26.1, 100, [0, 0]], [0, 26.55, 28.3, 20, [0, 0]], [1, 29.15, 30.1, 100, film.TB], [1, 30.6, 31.8, 10, film.TB]].map(([k, a, b, n, P]) => ({ e: el('div', 'lvl mono', String(n)), a, b, n, P: k ? [P[0], P[2]] : [0, 0] }));
  block('fte', 33.95, [...pick(C.c02.fte).map((l, i) => ['big', l, 32.5 + i * .1]), ['sub mute', C.c02.fteSub, 32.8]]);

  // ---- 5 · Caso interno ----
  block('c01', 38.65, [...pick(C.c01.title).map((l, i) => ['big', l, i === 2 ? 37 : 35.1 + i * .12]), ...C.c01.sub.map((l, i) => ['sub mute', l, 37.25 + i * .1])]);

  // ---- 6 · Formación ----
  const edu = C.edu.map(([g, of, n, s], j) => {
    const a = el('div', 'edu', `<div class="big g">${g}</div><div class="of">${of}</div>`), b = el('div', 'edu-n', `<div class="sub">${n}</div><div class="sub mute">${s}</div>`);
    return { a, b, j };
  });

  // ---- 7 · Trayectoria ----
  const leaves = k => k < 3 ? HOPS[k + 1] - .26 : 47.0;
  C.career.forEach(([a, b, org, when], k) => {
    // Si el puesto siguiente empieza igual, la primera línea se queda quieta
    if (!k || C.career[k - 1][0] !== a) { let z = k; while (z < 3 && C.career[z + 1][0] === a) z++; block('career', leaves(z), [['big', a, HOPS[k] - .06]]); }
    block('career', leaves(k), [['big gap', a, HOPS[k]], ['big', b, HOPS[k]], ['sub', `${org}<i>${when}</i>`, HOPS[k] + .1]]);
  });

  // ---- 8 · Certificaciones ----
  block('certs', 50.5, [['big', C.certs.unit, 49.05]]).cert = true;
  const ai = el('div', '', `<span class="dot"></span>${C.certs.ai}`, blocks[blocks.length - 1].e); ai.className = 'sub';
  blocks[blocks.length - 1].parts.push({ at: 49.55, set: p => { const q = eOut(p); ai.style.opacity = q; ai.style.transform = `translateY(${(1 - q) * 26}px)`; } });

  // ---- 9 · El mundo 3D ----
  shade(51.3, 54.1, V ? 500 : 640, V ? 1560 : 960, V ? 900 : 1300, V ? 520 : 420, .7);
  block('world', 54.2, [...C.world.title.map((l, i) => ['big', l, 51.6 + i * .1]), ['sub', C.world.sub, 51.95]]);

  // ---- 10 · Cierre ----
  const close = block('close', 99, C.close.ask.map((l, i) => ['big', l.replace(/\?$/, '<b id="q">?</b>'), 57.0 + i * .13]));
  block('close-id', 99, [['sub', C.close.who, 58.0], ['mono', C.close.url, 58.2]]);
  const shadow = el('div', ''); shadow.id = 'shadow';
  const datum = el('div', ''); datum.id = 'datum';
  document.getElementById('q').style.fontWeight = 400;
  // Dónde está el punto del signo de interrogación, medido en la propia letra
  let Q = null;
  function measure() {
    const c2 = document.createElement('canvas'), g = c2.getContext('2d', { willReadFrequently: true }); c2.width = c2.height = 400;
    g.font = '300px "Instrument Serif"'; g.fillText('?', 60, 320);
    const d = g.getImageData(0, 0, 400, 400).data; let y1 = 399, x0 = 400, x1 = 0;
    const row = y => { for (let x = 0; x < 400; x++) if (d[(y * 400 + x) * 4 + 3] > 127) return true; return false; };
    while (!row(y1)) y1--; let y0 = y1; while (row(y0 - 1)) y0--;
    for (let y = y0; y <= y1; y++) for (let x = 0; x < 400; x++) if (d[(y * 400 + x) * 4 + 3] > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    // Posición final del bloque, con las líneas ya colocadas
    close.e.style.display = 'block'; close.parts.forEach(p => p.set(1));
    const q = document.getElementById('q'), r = document.createRange(); r.selectNodeContents(q);
    const b = r.getBoundingClientRect(), fs = parseFloat(getComputedStyle(q).fontSize), k = fs / 300;
    const m = g.measureText('?'), asc = m.fontBoundingBoxAscent * k, desc = m.fontBoundingBoxDescent * k, base = b.top + (b.height - asc - desc) / 2 + asc;
    const o = root.getBoundingClientRect();
    Q = { x: b.left - o.left + ((x0 + x1 + 1) / 2 - 60) * k, y: base - o.top + ((y0 + y1 + 1) / 2 - 320) * k, r: (x1 - x0 + 1) / 2 * k };
  }

  function render(t) {
    shades.forEach(s => { const o = smooth(seg(t, s.a, s.a + .5)) * (1 - smooth(seg(t, s.b, s.b + .4))); s.e.style.display = o > 0 ? 'block' : 'none'; s.e.style.opacity = o; });
    blocks.forEach(b => {
      const on = t >= b.t0 - .02 && t < b.out + .3; b.e.style.display = on ? 'block' : 'none'; if (!on) return;
      const q = eIn(seg(t, b.out, b.out + .28));
      b.e.style.opacity = 1 - q; b.e.style.filter = q ? `blur(${q * 12}px)` : 'none';
      b.parts.forEach(p => p.set(seg(t, p.at, p.at + .75)));
    });
    // La raya que deja el dato bajo el nombre
    const p = eInOut(seg(t, 9.0, 10.3)), ro = 1 - smooth(seg(t, 12.9, 13.25));
    rule.style.display = p > 0 && ro > 0 ? 'block' : 'none'; rule.style.transform = `scaleX(${p})`; rule.style.opacity = ro;
    // Nivel de cada torre: 100, y después 20 o 10
    const cam = film.camera(t);
    levels.forEach(l => {
      const o = smooth(seg(t, l.a, l.a + .3)) * (1 - smooth(seg(t, l.b, l.b + .25))); l.e.style.display = o > 0 ? 'block' : 'none'; if (!o) return;
      const s = film.project(cam, l.P[0] + cam.right[0] * 1.32, -2.5 + l.n * .05, l.P[1] + cam.right[2] * 1.32);
      l.e.style.opacity = o; l.e.style.left = s[0] + 'px'; l.e.style.top = s[1] - 34 + 'px';
    });
    // Notas, dentro de sus anillos
    edu.forEach(({ a, b, j }) => {
      const on = t > RINGS[j] - .1 && t < 42; a.style.display = b.style.display = on ? 'block' : 'none'; if (!on) return;
      const P = film.eduC(j), s = film.project(cam, ...P), i = seg(t, RINGS[j] - .02, RINGS[j] + .5), o = eOut(i) * (1 - smooth(seg(t, 41.55, 41.85))), z = lerp(.7, 1, eOut5(i));
      a.style.opacity = b.style.opacity = o;
      a.style.transform = `translate(${s[0] - (V ? 280 : 310)}px, ${s[1] - (V ? 88 : 104)}px) scale(${z})`;
      b.style.transform = V ? `translate(${s[0] + 288}px, ${s[1] - 72 + (1 - eOut(i)) * 20}px)` : `translate(${s[0] - 310}px, ${s[1] + 292 + (1 - eOut(i)) * 24}px)`;
    });
    // El dato cae sobre el papel y se convierte en el punto de la pregunta
    const T0 = 56, T1 = 58; const vis = t > T0 && Q; datum.style.display = shadow.style.display = vis ? 'block' : 'none';
    if (vis) {
      const u = seg(t, T0, T1), R = Q.r * 1.34, sx = V ? W * .82 : W * .74, x = lerp(sx, Q.x, smoother(clamp(u * 1.02)));
      // Cae, bota dos veces y se posa a tiempo con la última nota
      const hits = [0, .5, .75, 1], hgt = [1, .3, .12]; let k = 0; while (k < 2 && u > hits[k + 1]) k++;
      const v = seg(u, hits[k], hits[k + 1]), top = V ? 1500 : 640, h = k === 0 ? 1 - v * v : hgt[k] * 4 * v * (1 - v), y = Q.y - h * top;
      const sc = lerp(1.5, 1, u) * (t > T1 ? 1 + .35 * Math.exp(-(t - T1) * 9) * Math.sin((t - T1) * 26) : 1);
      datum.style.transform = `translate(${x - R * sc}px, ${y - R * sc}px) scale(${R * sc / 50})`;
      const sh = clamp(1 - h * 1.25);
      shadow.style.opacity = sh * .8 * (1 - seg(t, T1, T1 + .2) * .55);
      shadow.style.transform = `translate(${x - R * 1.7}px, ${Q.y + R * .55}px) scale(${R * 3.4 / 100}, ${R * .9 / 100})`;
    }
  }
  return { render, measure };
};
