// Mundo 3D: lo que hace el visitante. El valle se ha quedado dormido y un
// pájaro de papel lo despierta, lugar a lugar, hasta que amanece.
//
// El visitante está siempre en uno de estos modos (mode):
//   intro   pantalla de entrada, con el valle despierto de fondo
//   travel  viaje automático hacia un lugar
//   place   en un lugar: el panel abierto y sus piezas para tocar
//   fly     pilotando el pájaro
//   rouse   despertar del tirón: el valle desde el aire, encendiéndose
//   finale  el valle entero despierto
// El recorrido guiado (tour) es lo mismo, pero cada lugar se despierta solo.
//
// Todo lo que se puede hacer tocando el mundo se puede hacer también con los
// botones del panel, con teclado y con lector de pantalla. Aquí no hay textos
// visibles: salen del JSON #worldData de cada página.
(function () {
  'use strict';
  const W = window.VALLE;
  if (!W) return;
  const { T, DATA, UI, params, CAPTURE, coarse, reduceMotion, $, localHref, clamp, lerp, sstep, easeInOut, V, camera, canvas, ENV, PARTS, SHOTS, height, riverX, CUBE, BIRD, FLOCK, SPARKS, FX, RINGS } = W;
  const pose = BIRD.pose, still = () => reduceMotion.matches;
  const SND = () => W.SOUND || null;

  const PLACES = DATA.places.map((p) => Object.assign({}, p, { shot: SHOTS[p.id], camV: V(...SHOTS[p.id].cam), lookV: V(...SHOTS[p.id].look), anchorV: V(...SHOTS[p.id].anchor), r: SHOTS[p.id].r }));
  const N = PLACES.length, IDX = {};
  PLACES.forEach((p, i) => { IDX[p.id] = i; });
  const KIND = { caso1: 'levels', caso2: 'rules', certificaciones: 'crystals' };
  const kind = (i) => KIND[PLACES[i].id] || 'steps';
  const part = (i) => PARTS[PLACES[i].id];
  const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));

  let mode = 'intro', tour = false, place = -1, now = 0, storyT0 = 0, fallEnd = 0;

  // =========================================================
  //  EL TIEMPO DEL MUNDO
  // =========================================================
  // Esperas y animaciones van con el reloj del mundo (no con setTimeout): se
  // detienen con la pestaña oculta y las pruebas pueden avanzarlas a mano.
  let jobs = [];
  function after(s, fn) { const j = { t: now + s, fn }; jobs.push(j); return j; }
  const cancel = (j) => { if (j) j.dead = true; };
  function tween(dur, fn, done) { const j = { t0: now, dur: still() ? 0.001 : dur, tw: fn, fn: done }; jobs.push(j); return j; }
  function runJobs() {
    const list = jobs; jobs = [];
    list.forEach((j) => {
      if (j.dead) return;
      if (j.tw) { const k = clamp((now - j.t0) / j.dur, 0, 1); j.tw(k); if (k < 1) jobs.push(j); else if (j.fn) j.fn(); } else if (now >= j.t) j.fn(); else jobs.push(j);
    });
  }

  // =========================================================
  //  LA LUZ
  // =========================================================
  // Empieza a la hora del visitante (atardecer, o noche entre las 21:00 y las
  // 7:00). ?noche / ?night y ?atardecer / ?sunset fuerzan una u otra.
  const hour = new Date().getHours();
  const startNight = !CAPTURE && (params.has('noche') || params.has('night') ? true : params.has('atardecer') || params.has('sunset') ? false : (hour >= 21 || hour < 7));
  let nightOn = startNight, asleep = false;
  const light = { from: {}, to: {}, k: 1, dur: 1 }, MODES = ['day', 'night', 'sleep', 'dawn'];
  const awakeCount = () => st.filter((s) => s.awake).length;
  function baseLight() {
    const n = awakeCount();
    if (asleep) return nightOn ? { night: 0.42, sleep: 0.58 } : { sleep: 1 - 0.045 * n, dawn: 0.045 * n };
    if (nightOn) return { night: 1 };
    return n === N ? { dawn: 1 } : { day: 1 };
  }
  function setLight(w, dur) {
    MODES.forEach((m) => { light.from[m] = W.TOD[m]; light.to[m] = w[m] || 0; });
    light.k = dur ? 0 : 1; light.dur = still() ? Math.min(dur, 0.9) : dur;
    if (!dur) W.applyTod(light.to);
  }
  function updateLight(dt) {
    if (light.k >= 1) return;
    light.k = Math.min(1, light.k + dt / light.dur);
    const e = easeInOut(light.k), w = {};
    MODES.forEach((m) => { w[m] = lerp(light.from[m], light.to[m], e); });
    W.applyTod(w);
  }
  const nightBtn = $('nightBtn');
  function setNight(on, instant) {
    nightOn = on;
    nightBtn.setAttribute('aria-pressed', String(on));
    setLight(baseLight(), instant ? 0 : 3.2);
  }
  nightBtn.addEventListener('click', () => setNight(!nightOn));

  // =========================================================
  //  DORMIR Y DESPERTAR
  // =========================================================
  // st[i]: qué se ha hecho en cada lugar. done: pasos hechos; en los lugares
  // con pieza propia, level (agujas), rule (celdas) y lit (cristales).
  const st = PLACES.map(() => ({ awake: false, done: [], k: [] }));
  const lv = { cur: Array(9).fill(1), to: Array(9).fill(1), set: Array(9).fill(false) };
  const ru = { cur: new Float32Array(100), to: new Float32Array(100) };
  let cr = { to: [], n: 0 };
  const wk = ENV.uWake.value, LOCAL = 10, NLOC = 7, BIRDW = 17;

  const stepK = (i, j, k) => { st[i].k[j] = k; part(i).steps[j].set(k); };
  // Pone todo el valle, de golpe, en un punto entre dormido (0) y despierto (1)
  function poseAll(k) {
    PLACES.forEach((p, i) => {
      const P = part(i);
      if (P.steps) P.steps.forEach((s, j) => stepK(i, j, k));
      if (P.level) P.sample.forEach((l, j) => { lv.cur[j] = lv.to[j] = lerp(1, l, k); P.level(j, lv.cur[j]); });
      if (P.rule) { for (let j = 0; j < 100; j++) { ru.cur[j] = ru.to[j] = k; P.rule(j, k); } P.door(k); }
      if (P.crystals) P.crystals.forEach((c) => { c.k = k; });
      PARTS.inicio.pip(i, k);
    });
    cr.to = PARTS.certificaciones.crystals.map(() => k);
  }

  // El valle se duerme: la luz se retira hacia el mirador y las piezas caen.
  function fallAsleep(dur) {
    asleep = true; storyT0 = now; fallEnd = now + dur;
    wk.forEach((w) => w.set(0, 0, 0, 0)); refresh();
    const c = PARTS.inicio.wake;
    ENV.uSleep.value = still() ? 1 : 0.001;
    nightOn = false; nightBtn.setAttribute('aria-pressed', 'false');
    setLight(baseLight(), dur);
    tween(dur * 0.35, (k) => { ENV.uSleep.value = Math.max(0.001, k); });
    tween(dur, (k) => { const e = easeInOut(k); wk[0].set(c.x, c.z, lerp(1150, 0, e), 0.7 * (1 - k)); poseAll(1 - sstep(0.1, 1, k)); }, () => { wk[0].set(0, 0, 0, 0); });
  }

  const progress = (i) => {
    const k = kind(i);
    if (k === 'levels') return lv.set.filter(Boolean).length / 9;
    if (k === 'rules') return ru.to.reduce((a, b) => a + b, 0) / 100;
    if (k === 'crystals') return cr.to.length ? cr.to.reduce((a, b) => a + b, 0) / cr.to.length : 0;
    return st[i].done.filter(Boolean).length / part(i).steps.length;
  };
  // Un círculo pequeño de color alrededor de lo que se acaba de tocar
  function localWake(slot, x, z, r, dur) { const w = wk[LOCAL + slot], r0 = Math.hypot(w.x - x, w.y - z) < 1 ? w.z : 0; tween(dur, (k) => { if (place < 0 || !st[place].awake) w.set(x, z, lerp(r0, r, easeInOut(k)), 0.8 * (1 - k)); }); }
  // Al volver a un lugar a medias, el color de lo que ya estaba hecho
  function restoreLocal(i) {
    if (st[i].awake || !progress(i)) return;
    const P = part(i), w = P.wake;
    if (P.steps) P.steps.forEach((s, j) => { if (st[i].done[j] && P.steps.length > 1) localWake(j, s.at.x, s.at.z, 24, 0.8); });
    else localWake(0, w.x, w.z, 14 + 38 * progress(i), 0.8);
  }
  const clearLocal = () => { for (let j = 0; j < NLOC; j++) wk[LOCAL + j].set(0, 0, 0, 0); };

  function awaken(i) {
    if (st[i].awake) return;
    st[i].awake = true;
    const P = part(i), w = P.wake, n = awakeCount(), slot = wk[i], c = V(w.x, height(w.x, w.z) + 24, w.z);
    if (P.door) tween(1.6, (k) => P.door(easeInOut(k)));
    tween(3.6, (k) => slot.set(w.x, w.z, w.r * (1 - Math.pow(1 - k, 2.4)), 1.1 * (1 - k * k)), () => { slot.w = 0; if (place === i || place < 0) clearLocal(); });
    if (!still()) { FX.column(w); FX.burst(c, 1); }
    FLOCK.add(c, 3);
    tween(1.2, (k) => PARTS.inicio.pip(i, easeInOut(k)));
    const S = SND(); if (S) { S.wave(i); S.layer(i, 1); }
    if (n < N) setLight(baseLight(), 3.4);
    toast(fmt(UI.woke, { p: PLACES[i].woke, n, t: N }));
    refresh();
    if (n === N) after(rousing ? 2.8 : tour ? 4.2 : 5, finale);
  }
  function check(i, delay) { if (!st[i].awake && progress(i) >= 0.999) { if (st[i].due) return; st[i].due = true; after(still() ? 0.15 : delay, () => awaken(i)); } }

  // ---- Pasos ----
  const STEP_DUR = { inicio: [2.2], flujo: [1.6, 2.2, 2.4, 2.6], capacidades: [2.4, 2.4, 2.4, 2.4], trayectoria: [1.5, 1.5, 1.5, 1.7], formacion: [1.4, 1.4, 1.4], metodo: [1.1, 1.1, 1.1, 1.1], contacto: [2] };
  function trigger(i, j, quick) {
    const s = st[i], id = PLACES[i].id, P = part(i), next = P.steps.findIndex((x, k) => !s.done[k]);
    if (s.done[j]) return false;
    if (id === 'metodo' && j !== next) { // el método tiene un orden
      P.nudge(j); const S = SND(); if (S) S.thud();
      toast(fmt(UI.order, { p: PLACES[i].items[next].tag }));
      return false;
    }
    if (id === 'flujo' && j !== next) { for (let k = next; k <= j; k++) after((k - next) * 0.9, () => trigger(i, k)); return true; }
    s.done[j] = true;
    const dur = (STEP_DUR[id] || [])[j] || 1.5, at = P.steps[j].at;
    tween(quick ? 0.6 : dur, (k) => stepK(i, j, k));
    if (P.steps.length > 1) localWake(j, at.x, at.z, 24, 1.4);
    const S = SND(); if (S) S.ping(4 + j * 2 + i % 3, 1);
    onStep(i, j);
    check(i, quick ? 0.3 : dur * 0.75);
    return true;
  }
  // ---- Caso 01: niveles ----
  function setLevel(j, l) {
    const i = IDX.caso1; l = clamp(Math.round(l), 1, 5);
    if (lv.to[j] === l && lv.set[j]) return;
    lv.to[j] = l; lv.set[j] = true;
    const S = SND(); if (S) S.ping(l * 2 + 2, 0.8, (j - 4) / 5);
    const w = PARTS.caso1.wake; if (!st[i].awake) localWake(0, w.x, w.z, 14 + 34 * progress(i), 0.6);
    refresh(); check(i, 1.1);
  }
  // ---- Caso 02: reglas ----
  function runRules(list) {
    const i = IDX.caso2; let n = 0;
    list.forEach((c) => { if (c >= 0 && c < 100 && !ru.to[c]) { ru.to[c] = 0.001; after(n++ * 0.035, () => { ru.to[c] = 1; const S = SND(); if (S && (c + n) % 2) S.ping(5 + Math.floor(c / 10), 0.45, (c % 10 - 4.5) / 6); refresh(true); check(i, 0.9); }); } });
    if (n) { const w = PARTS.caso2.wake; if (!st[i].awake) localWake(0, w.x, w.z, 14 + 42 * Math.min(1, progress(i) + n / 100), 0.8); }
    return n;
  }
  const around = (c) => { const x = c % 10, y = Math.floor(c / 10), out = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const u = x + a, v = y + b; if (u >= 0 && u < 10 && v >= 0 && v < 10) out.push(v * 10 + u); } return out; };
  function runBatch() { const free = []; for (let c = 0; c < 100; c++) if (!ru.to[c]) free.push(c); return runRules(free.slice(0, 20)); }
  // ---- Certificaciones: cristales ----
  function ring(c, quiet) {
    const i = IDX.certificaciones, q = PARTS.certificaciones.crystals[c];
    q.hit = 1; if (!cr.to[c]) { cr.to[c] = 1; }
    const S = SND(); if (S) S.ping({ ia: 8, both: 10, oracle: 5, gestion: 13 }[PARTS.certificaciones.kindOf(c)] + (c % 5), 0.8, q.x / 50);
    const w = PARTS.certificaciones.wake; if (!st[i].awake) localWake(0, w.x, w.z, 12 + 40 * progress(i), 0.7);
    if (!quiet) tip(c);
    refresh(true); check(i, 1);
  }
  function ringTrack(track) {
    PLACES[IDX.certificaciones].certs.map((c, k) => (c.t.includes(track) ? k : -1)).filter((k) => k >= 0).forEach((k, n) => after(n * 0.07, () => ring(k, true)));
  }
  // Lo que falta de un lugar, de una vez (el recorrido y «despertar todo»)
  function complete(i, quick) {
    const k = kind(i);
    if (st[i].awake) return;
    if (k === 'steps') part(i).steps.forEach((s, j) => { if (!st[i].done[j]) { st[i].done[j] = true; const from = st[i].k[j] || 0; tween(quick ? 0.8 : 1.6, (e) => stepK(i, j, lerp(from, 1, e))); } });
    if (k === 'levels') { lv.to = PARTS.caso1.sample.slice(); lv.set.fill(true); }
    if (k === 'rules') ru.to.fill(1);
    if (k === 'crystals') cr.to = cr.to.map(() => 1);
    st[i].due = true; awaken(i);
  }
  // Agujas, celdas y cristales van hacia su valor poco a poco
  function easeParts(dt) {
    const e = still() ? 1 : 1 - Math.exp(-dt * 7);
    for (let j = 0; j < 9; j++) if (Math.abs(lv.cur[j] - lv.to[j]) > 0.002) { lv.cur[j] += (lv.to[j] - lv.cur[j]) * e; PARTS.caso1.level(j, lv.cur[j]); }
    for (let c = 0; c < 100; c++) { const to = ru.to[c] >= 1 ? 1 : 0; if (ru.cur[c] !== to) { ru.cur[c] += (to - ru.cur[c]) * e; if (Math.abs(ru.cur[c] - to) < 0.004) ru.cur[c] = to; PARTS.caso2.rule(c, ru.cur[c]); } }
    PARTS.certificaciones.crystals.forEach((q, c) => { if (cr.to[c] !== undefined && q.k !== cr.to[c]) { q.k += (cr.to[c] - q.k) * (still() ? 1 : 1 - Math.exp(-dt * 3.2)); if (Math.abs(q.k - cr.to[c]) < 0.004) q.k = cr.to[c]; } });
  }

  // =========================================================
  //  VOLAR
  // =========================================================
  const keys = new Set(), hold = { on: false, x: 0, y: 0 };
  let yawVel = 0, push = 0, race = null;
  const inp = { turn: 0, climb: 0, thrust: 0, boost: false, lift: 0 }, dir = V(0, 0, 0), vPrev = V(0, 0, 0);
  function readInput() {
    const k = (...a) => (a.some((x) => keys.has(x)) ? 1 : 0);
    inp.turn = k('d', 'arrowright') - k('a', 'arrowleft');
    inp.thrust = k('w', 'arrowup') - k('s', 'arrowdown') * 0.35;
    inp.climb = k('e', ' ') - k('q', 'c'); inp.lift = inp.climb; inp.boost = keys.has('shift') && inp.thrust > 0;
    if (hold.on) {
      const w = window.innerWidth, h = window.innerHeight, u = Math.min(w, h) * 0.46, c = (n) => { const a = Math.max(Math.abs(n) - 0.07, 0); return Math.sign(n) * Math.min(1, Math.pow(a, 1.25) * 1.25); };
      inp.turn = clamp(inp.turn + c((hold.x - w / 2) / u), -1, 1); inp.climb = clamp(inp.climb - c((hold.y - h * 0.52) / u), -1, 1);
      inp.thrust = 1; inp.lift = 0; inp.boost = inp.boost || pointers.size > 1 || keys.has('shift');
    }
    if (race && race.go) inp.thrust = 1;
  }
  // Lo macizo empuja al pájaro hacia fuera: x, z, radio, hasta qué altura
  let SOLID = null;
  function solids() {
    const b = (id, r, h) => { const p = W.pad(id); return [p.x, p.z, r, p.h + h]; };
    SOLID = [b('t1', 9, 90), b('t2', 9, 70), b('t3', 11, 74), b('t4', 7, 74), b('obs', 9, 60), b('faro', 7, 62), b('inicio', 5, 34), b('caso2', 33, 56), [0, -312, 30, 70]];
  }
  function updateFly(dt) {
    readInput();
    const e = (r) => 1 - Math.exp(-dt * r), fwd = pose.speed;
    yawVel += (-inp.turn * (still() ? 1.2 : 1.55) - yawVel) * e(5); pose.yaw += yawVel * dt;
    const pitchTo = inp.thrust > 0 ? inp.climb * 0.8 : 0;
    pose.pitch += (pitchTo - pose.pitch) * e(3.4); pose.roll += (yawVel * 0.48 - pose.roll) * e(5);
    push *= Math.exp(-dt * 2.2);
    const max = race ? (inp.boost ? 84 : 62) : inp.boost ? 108 : 50;
    pose.speed += (inp.thrust * max + push - fwd) * e(inp.thrust > 0 ? 2.2 : 1.7);
    dir.set(-Math.sin(pose.yaw) * Math.cos(pose.pitch), Math.sin(pose.pitch), -Math.cos(pose.yaw) * Math.cos(pose.pitch));
    const p = pose.pos;
    p.addScaledVector(dir, pose.speed * dt);
    if (inp.thrust <= 0) p.y += inp.lift * 26 * dt;
    // Nunca bajo tierra: se mira también un poco por delante para subir a tiempo
    const g = Math.max(height(p.x, p.z), 0) + 5, ga = Math.max(height(p.x + dir.x * 18, p.z + dir.z * 18), 0) + 5;
    const min = Math.max(g, lerp(g, ga, clamp(pose.speed / 60, 0, 0.9)));
    if (p.y < min) p.y += (min - p.y) * e(9); p.y = clamp(p.y, g - 1.5, 330);
    SOLID.forEach(([x, z, r, top]) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r + 3 && p.y < top + 2) { const k = (r + 3 - d) / Math.max(d, 0.1); p.x += dx * k; p.z += dz * k; } });
    const rr = Math.hypot(p.x, p.z - 20); if (rr > 690) { p.x *= 690 / rr; p.z = 20 + (p.z - 20) * 690 / rr; }
    if (!race) flyTriggers();
  }
  // Volar cerca de una pieza dormida también la activa.
  let lastRule = 0;
  function flyTriggers() {
    const p = pose.pos;
    if (now < fallEnd) return;
    PLACES.forEach((q, i) => {
      if (st[i].awake || !asleep) return;
      const P = part(i), k = kind(i);
      if (k === 'steps') {
        if (Math.hypot(p.x - P.wake.x, p.z - P.wake.z) > P.wake.r + 40) return;
        const next = P.steps.findIndex((x, j) => !st[i].done[j]);
        P.steps.forEach((s, j) => {
          if (st[i].done[j] || ((q.id === 'flujo' || q.id === 'metodo') && j !== next)) return;
          const hit = s.gate ? Math.abs(p.z - s.gate.z) < 5 && Math.abs(p.x - s.gate.x) < s.gate.w && p.y < s.gate.h : Math.hypot(p.x - s.at.x, p.z - s.at.z) < s.r * 0.85 && p.y < s.at.y + 16;
          if (hit) { trigger(i, j); caption(i, j); }
        });
      } else if (k === 'levels') {
        for (let j = 0; j < 9; j++) if (!lv.set[j]) { const f = P.foot(j); if (Math.hypot(p.x - f.x, p.z - f.z) < 13 && p.y < f.y + 100) setLevel(j, P.sample[j]); }
      } else if (k === 'rules') {
        if (now - lastRule > 0.12 && Math.hypot(p.x - 122, p.z - 58) < 46 && p.x < 134) { let b = -1, bd = 1e9; for (let c = 0; c < 100; c++) if (!ru.to[c]) { const d = P.cellAt(c).distanceTo(p); if (d < bd) { bd = d; b = c; } } if (b >= 0) { lastRule = now; runRules(around(b)); } }
      } else if (Math.hypot(p.x - P.wake.x, p.z - P.wake.z) < 60) P.crystals.forEach((c, j) => { if (!cr.to[j] && Math.hypot(p.x - P.wake.x - c.x, p.z - P.wake.z - c.z) < 11 && p.y < height(P.wake.x, P.wake.z) + 60) ring(j); });
    });
  }

  // En un lugar, el pájaro espera cerca de la cámara y va hasta lo que se toca.
  let errand = null;
  const perch = V(0, 0, 0), vel = V(0, 0, 0), want = V(0, 0, 0), tmpV = V(0, 0, 0);
  function setPerch(p) {
    const f = p.lookV.clone().sub(p.camV).normalize(), r = V(-f.z, 0, f.x).normalize();
    perch.copy(p.camV).addScaledVector(f, 34).addScaledVector(r, -7); perch.y -= 4; perch.y = Math.max(perch.y, height(perch.x, perch.z) + 7);
  }
  function steerTo(target, dt, max, face) {
    want.subVectors(target, pose.pos); const d = want.length(), sp = Math.min(d * 2.4, max);
    want.multiplyScalar(sp / Math.max(d, 0.001)); vel.lerp(want, 1 - Math.exp(-dt * 4)); pose.pos.addScaledVector(vel, dt);
    const g = Math.max(height(pose.pos.x, pose.pos.z), 0) + 4; if (pose.pos.y < g) pose.pos.y = g;
    const s = vel.length(), yaw = s > 7 ? Math.atan2(-vel.x, -vel.z) : face; let dy = yaw - pose.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    pose.yaw += dy * (1 - Math.exp(-dt * 4)); pose.roll += (clamp(dy * 0.8, -0.8, 0.8) - pose.roll) * (1 - Math.exp(-dt * 5));
    pose.pitch += ((s > 7 ? clamp(Math.asin(clamp(vel.y / Math.max(s, 1), -1, 1)), -0.7, 0.7) : 0) - pose.pitch) * (1 - Math.exp(-dt * 4)); pose.speed = s;
  }
  function visit(at) { if (mode === 'place' && !still()) errand = { at: at.clone(), t: now + 1.5 }; }

  // =========================================================
  //  LA CÁMARA
  // =========================================================
  // Cada modo dice dónde quiere la cámara (rig); al cambiar de modo se funde
  // desde donde estaba.
  const rig = { p: V(0, 0, 0), q: new T.Quaternion() }, cam = { p: V(0, 0, 0), q: new T.Quaternion() }, blend = { k: 1, dur: 1, p: V(0, 0, 0), q: new T.Quaternion() };
  const chase = { yaw: 0, pitch: 0, d: 19 }, user = { yaw: 0, pitch: 0, zoom: 1 }, m4 = new T.Matrix4(), UP = V(0, 1, 0), eul = new T.Euler(0, 0, 0, 'YXZ');
  const lookQ = (p, at, out) => out.setFromRotationMatrix(m4.lookAt(p, at, UP));
  function startBlend(dur) { blend.p.copy(cam.p); blend.q.copy(cam.q); blend.k = still() ? 1 : 0; blend.dur = dur; if (still()) flash(); }
  const fadeEl = $('fade');
  function flash() { fadeEl.classList.add('on'); after(0.2, () => fadeEl.classList.remove('on')); }
  function introRig(t) { const a = -0.9 + t * 0.03; rig.p.set(Math.sin(a) * 430, 205, -60 + Math.cos(a) * 430); lookQ(rig.p, tmpV.set(0, 30, 20), rig.q); }
  function chaseRig(dt) {
    const e = still() ? 1 - Math.exp(-dt * 12) : 1 - Math.exp(-dt * 3.4); let dy = pose.yaw - chase.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    chase.yaw += dy * e; chase.pitch += (pose.pitch * 0.6 - chase.pitch) * e; chase.d += (18.5 + pose.speed * (still() ? 0 : 0.045) - chase.d) * e;
    const cp = Math.cos(chase.pitch), f = tmpV.set(-Math.sin(chase.yaw) * cp, Math.sin(chase.pitch), -Math.cos(chase.yaw) * cp);
    rig.p.copy(pose.pos).addScaledVector(f, -chase.d); rig.p.y += 5.4;
    rig.p.y = Math.max(rig.p.y, Math.max(height(rig.p.x, rig.p.z), 0) + 3);
    lookQ(rig.p, want.copy(pose.pos).addScaledVector(f, 24).add(vPrev.set(0, 2.6, 0)), rig.q);
  }
  const sph = new T.Spherical();
  function placeRig(t) {
    const p = PLACES[place], drift = still() ? 0 : Math.sin(t * 0.11) * 0.05;
    sph.setFromVector3(tmpV.subVectors(p.camV, p.lookV)); sph.theta += user.yaw + drift; sph.phi = clamp(sph.phi + user.pitch, 0.35, 1.62); sph.radius *= user.zoom;
    rig.p.setFromSpherical(sph).add(p.lookV); rig.p.y = Math.max(rig.p.y, Math.max(height(rig.p.x, rig.p.z), 0) + 5);
    lookQ(rig.p, p.lookV, rig.q);
  }
  function finaleRig(t) { const a = 0.52 + (still() ? 0 : Math.sin((t - finT) * 0.05) * 0.5); rig.p.set(10 - Math.sin(a) * 340, 138, 70 - Math.cos(a) * 340); lookQ(rig.p, tmpV.set(10, 74, 90), rig.q); }
  // Viaje a un lugar: una curva que se eleva sobre el terreno.
  let trip = null;
  const bez = (a, b, c, d, t, out) => { const u = 1 - t; return out.copy(a).multiplyScalar(u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t); };
  function tripRig(dt) {
    trip.t = Math.min(1, trip.t + dt / trip.dur);
    const k = easeInOut(trip.t); bez(trip.p0, trip.c1, trip.c2, trip.p1, k, rig.p); rig.p.y = Math.max(rig.p.y, height(rig.p.x, rig.p.z) + 8);
    rig.q.copy(trip.q0).slerp(trip.q1, easeInOut(clamp(trip.t * 1.15 - 0.05, 0, 1)));
    if (BIRD.group.visible) { const a = sstep(0.62, 1, trip.t); tmpV.set(-2, -4.5, -27).applyQuaternion(rig.q).add(rig.p).lerp(perch, a); steerTo(tmpV, dt, 190, Math.atan2(rig.p.x - perch.x, rig.p.z - perch.z)); }
    if (trip.t >= 1) { const f = trip.done; trip = null; f(); }
  }
  function updateCamera(t, dt) {
    if (mode === 'intro' || mode === 'rouse') introRig((t - skyT0) * (still() ? 0.15 : 1));
    else if (mode === 'travel' && trip) tripRig(dt);
    else if (mode === 'place') placeRig(t);
    else if (mode === 'fly') chaseRig(dt);
    else if (mode === 'finale') finaleRig(t);
    if (blend.k < 1) { blend.k = Math.min(1, blend.k + dt / blend.dur); const e = easeInOut(blend.k); cam.p.lerpVectors(blend.p, rig.p, e); cam.q.copy(blend.q).slerp(rig.q, e); } else { cam.p.copy(rig.p); cam.q.copy(rig.q); }
    camera.position.copy(cam.p); camera.quaternion.copy(cam.q); camera.updateMatrixWorld();
  }

  // Parte de la pantalla que no tapa el panel: a su izquierda en escritorio,
  // por encima de la hoja en móvil y en tabletas en vertical (la misma
  // condición que en world.css).
  const SHEET = window.matchMedia('(orientation: portrait) and (max-width: 1100px), (max-width: 720px) and (min-height: 501px)');
  function freeArea() {
    const w = window.innerWidth, h = window.innerHeight, wide = !SHEET.matches, open = document.body.classList.contains('panel-open') && !panel.hidden;
    return { w, h, wide, open, pw: open && wide ? panel.offsetWidth + 24 : 0, ph: open && !wide ? panel.offsetHeight : 0 };
  }
  // Con el panel abierto la imagen se desplaza (como el objetivo descentrable
  // de una cámara de arquitectura) para que el lugar quede centrado en la parte
  // visible, y el campo de visión se ajusta para encuadrar siempre lo mismo.
  let lens = 0, fovT = Math.tan(27.5 * Math.PI / 180);
  function updateLens(dt) {
    const { w, h, wide, open, pw, ph } = freeArea(), fast = mode === 'fly' && !still() ? sstep(40, 105, pose.speed) * 0.13 : 0;
    const tWant = mode === 'fly' ? clamp(0.6 * Math.max(1, 0.62 * h / w), 0.6, 0.86) + fast : clamp(Math.max(0.52, 0.58 * h / Math.max(w - pw, 1), 0.45 * h / Math.max(h - ph, 1)), 0.52, open ? 1.3 : 1);
    const k = still() || dt === 0 ? 1 : 1 - Math.exp(-dt * 4);
    lens = lerp(lens, wide ? pw / 2 : ph / 2, k); fovT = lerp(fovT, tWant, k);
    camera.fov = 2 * Math.atan(fovT) * 180 / Math.PI;
    if (lens < 0.5) camera.clearViewOffset(); else camera.setViewOffset(w, h, wide ? lens : 0, wide ? 0 : lens, w, h);
  }

  // =========================================================
  //  IR DE UN SITIO A OTRO
  // =========================================================
  const seen = new Set();
  // Quien entra directo a la carrera encuentra el valle despierto: se duerme
  // en cuanto va a un lugar, para que haya algo que despertar.
  const storyOn = () => { if (!asleep && !finaleDone) fallAsleep(started && mode !== 'intro' ? 2 : 4.4); };
  function goTo(i, opts) {
    const o = opts || {};
    if (race) endRace(true);
    hideFinale(); raceHud.hidden = true; storyOn();
    if (o.tour !== undefined) tour = o.tour;
    // En el recorrido, lo que quede por despertar se termina al salir
    if (place >= 0 && tour && !st[place].awake && place !== i) complete(place, true);
    const p = PLACES[i], keep = tour && document.body.classList.contains('panel-open');
    cancel(autoJob); errand = null; clearLocal(); keys.clear(); hold.on = false;
    place = i; user.yaw = user.pitch = 0; user.zoom = 1; setPerch(p);
    if (keep) showPanel(i, o.focus); else hidePanel(true);
    setHots(-1); setMode('travel');
    const arrive = () => {
      setMode('place'); setHots(i); restoreLocal(i); if (!keep) showPanel(i, o.focus);
      const S = SND(); if (S) S.ping(i + 5, 0.9);
      if (!hatched) hatch(i); else if (tour) autoplay(i);
      if (!seen.has('place') && !tour) { seen.add('place'); hint(coarse ? UI.hintPlaceTouch : UI.hintPlaceMouse, 9); }
    };
    const p0 = cam.p.clone(), d = p0.distanceTo(p.camV);
    if (still()) { flash(); trip = null; pose.pos.copy(perch); after(0.2, () => { if (place === i) arrive(); }); return; }
    const top = Math.max(p0.y, p.camV.y) + Math.max(14, d * 0.18), v = p.camV.clone().sub(p0);
    trip = { t: 0, dur: o.dur || clamp(1.9 + d / 175, 2.2, 5), p0, p1: p.camV, c1: p0.clone().addScaledVector(v, 0.3).setY(top), c2: p.camV.clone().addScaledVector(v, -0.3).setY(top), q0: cam.q.clone(), q1: lookQ(p.camV, p.lookV, new T.Quaternion()), done: arrive };
  }
  function setMode(m) {
    mode = m; document.body.dataset.mode = m;
    canvas.classList.remove('can-pick');
    if (m !== 'fly') landBtn.hidden = true;
  }
  function takeOff(keepFocus) {
    if (mode === 'fly' || mode === 'intro') return;
    hideFinale(); cancel(autoJob); tour = false; trip = null; errand = null;
    hidePanel(true); setHots(-1); place = -1;
    // El pájaro sale hacia donde mira la cámara
    if (!BIRD.group.visible) { pose.pos.set(0, -5, -26).applyQuaternion(cam.q).add(cam.p); showBird(); }
    eul.setFromQuaternion(cam.q); pose.yaw = chase.yaw = eul.y; chase.pitch = 0; yawVel = 0; vel.set(0, 0, 0); push = 26;
    startBlend(1.5); setMode('fly');
    if (!keepFocus) stage.focus({ preventScroll: true });
    if (!seen.has('fly')) { seen.add('fly'); hint(coarse ? UI.hintFlyTouch : UI.hintFlyMouse, 14); }
  }
  const nextAsleep = (from) => { for (let k = 1; k <= N; k++) { const i = (from + k + N) % N; if (!st[i].awake) return i; } return -1; };

  // El recorrido despierta cada lugar solo, paso a paso.
  let autoJob = null;
  function autoplay(i) {
    if (st[i].awake) return;
    const k = kind(i), acts = [];
    if (k === 'steps') part(i).steps.forEach((s, j) => acts.push([PLACES[i].id === 'flujo' ? 1.9 : 1.35, () => { if (!st[i].done[j]) { trigger(i, j); visit(s.at); } }]));
    if (k === 'levels') for (let j = 0; j < 9; j++) acts.push([0.3, () => setLevel(j, PARTS.caso1.sample[j])]);
    if (k === 'rules') for (let j = 0; j < 5; j++) acts.push([0.75, runBatch]);
    if (k === 'crystals') PLACES[i].tracks.forEach((t) => acts.push([1.5, () => ringTrack(t.id)]));
    let n = 0;
    const run = () => { if (place !== i || !tour || n >= acts.length) return; const [gap, fn] = acts[n++]; fn(); autoJob = after(gap, run); };
    autoJob = after(1.1, run);
  }

  // ---- Empezar ----
  const intro = $('intro'), stage = $('stage');
  let started = false;
  function begin(i, asTour, focus) {
    if (started) { goTo(i, { tour: asTour, focus }); return; }
    started = true;
    intro.classList.add('gone'); after(0.7, () => { intro.hidden = true; });
    document.body.classList.add('started');
    goTo(i, { tour: asTour, focus, dur: 5 });
  }
  // La primera vez que se llega a un lugar, la hoja de cálculo se pliega y
  // nace el pájaro.
  let hatched = false;
  function hatch(i) {
    hatched = true;
    const yaw = Math.atan2(cam.p.x - perch.x, cam.p.z - perch.z);
    const fly = () => { if (mode === 'place') { pose.pos.copy(perch); pose.yaw = yaw + 0.5; } showBird(); if (!still()) FX.burst(perch, 0.3, 0.12); const S = SND(); if (S) S.ping(9, 1); if (tour && place === i) autoplay(i); };
    if (still()) fly(); else tween(2.1, (k) => BIRD.fold(k, perch, yaw), fly);
  }
  function showBird() { hatched = true; BIRD.show(true); SPARKS.mesh.visible = true; }
  $('startStory').addEventListener('click', () => begin(0, false, true));
  $('startTour').addEventListener('click', () => begin(0, true, true));

  // ---- El amanecer ----
  const finaleEl = $('finale');
  let finT = 0, finaleDone = false;
  function finale() {
    if (finaleDone) return; finaleDone = true; asleep = false;
    cancel(autoJob); trip = null; hidePanel(true); setHots(-1); clearLocal(); if (race) endRace(true);
    finT = now; startBlend(5); setMode('finale'); tour = false; place = -1;
    if (!nightOn) setLight({ dawn: 1 }, 7);
    const r0 = wk.slice(0, N).map((w) => w.z);
    tween(6, (k) => { for (let i = 0; i < N; i++) { const w = PARTS[PLACES[i].id].wake; wk[i].set(w.x, w.z, lerp(r0[i], 1500, k * k), 0.45 * (1 - k)); } }, () => { ENV.uSleep.value = 0; wk.forEach((w) => w.set(0, 0, 0, 0)); });
    if (!still()) FLOCK.wild(true);
    const S = SND(); if (S) { S.wave(0); after(1.2, () => S.wave(1)); after(2.4, () => S.wave(2)); }
    const m = Math.round(now - storyT0);
    $('finaleStats').textContent = fmt(UI.finaleStats, { m: Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'), s: SPARKS.taken, b: FLOCK.size });
    after(still() ? 0.3 : 4.6, () => { if (mode !== 'finale') return; finaleEl.hidden = false; after(0.05, () => finaleEl.classList.add('open')); $('finaleTitle').focus({ preventScroll: true }); });
  }
  function hideFinale() { if (finaleEl.hidden) return; finaleEl.classList.remove('open'); after(0.5, () => { finaleEl.hidden = true; }); }
  $('finaleFly').addEventListener('click', () => takeOff());
  $('finaleRace').addEventListener('click', () => startRace());
  // Para quien no quiere hacer todo el recorrido: el valle se ve desde el aire,
  // los lugares que falten despiertan uno tras otro y amanece. Desde la entrada
  // la cámara ya está arriba y no se mueve.
  let rousing = false, skyT0 = 0;
  function wakeEverything() {
    if (rousing || awakeCount() === N) return;
    rousing = true;
    const cold = !started;
    if (cold) startAwake();
    if (race) endRace(true);
    togglePlaces(false); storyOn();
    cancel(autoJob); tour = false; trip = null; errand = null; keys.clear(); hold.on = false;
    hidePanel(true); setHots(-1); clearLocal(); place = -1; raceHud.hidden = true; hintEl.classList.remove('on');
    if (!cold) { skyT0 = now; startBlend(2.6); }
    setMode('rouse'); stage.focus({ preventScroll: true });
    const t0 = Math.max(fallEnd - now, cold ? 0 : 1.8) + 0.4;
    if (!BIRD.group.visible) after(t0, () => { const c = PARTS.inicio.wake; if (!BIRD.group.visible) pose.pos.set(c.x, height(c.x, c.z) + 40, c.z); showBird(); });
    let n = 0; PLACES.forEach((p, i) => { if (!st[i].awake) after(t0 + n++ * 0.5, () => complete(i, true)); });
    refresh();
  }

  // =========================================================
  //  LA RUTA DEL DATO: una carrera por los aros del río
  // =========================================================
  const raceHud = $('raceHud'), raceTime = $('raceTime'), raceInfo = $('raceInfo'), raceEnd = $('raceEnd');
  let best = 0;
  const secs = (s) => s.toLocaleString(document.documentElement.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function buildRace() {
    const y = (x, z, h) => Math.max(height(x, z), 0) + h;
    const pts = [[0, -262, 26], [8, -226, 20], [4, -188, 24], [-16, -146, 62], [-58, -92, 48], [-78, -36, 38], [-46, 12, 30], [-14, 42, 18], [14, 88, 18], [16, 138, 26]].map(([x, z, h]) => V(x, y(x, z, h), z));
    [196, 222, 248].forEach((z, i) => pts.push(V(riverX(z), 20 + i * 2, z)));
    pts.push(V(-14, 24, 296), V(20, 44, 338), V(46, 78, 366), V(78, 112, 384));
    RINGS.build(pts);
  }
  function startRace() {
    hideFinale(); togglePlaces(false); cancel(autoJob); trip = null; hidePanel(true); setHots(-1); clearLocal(); place = -1; tour = false;
    showBird(); flash();
    const a = RINGS.list[0], b = RINGS.list[1];
    pose.pos.copy(a.p).add(V(10, 8, -34)); pose.pos.x = clamp(pose.pos.x, -14, 14); pose.pos.z = -291; pose.yaw = chase.yaw = Math.atan2(-(b.p.x - pose.pos.x), -(b.p.z - pose.pos.z)); pose.pitch = chase.pitch = pose.speed = yawVel = push = 0; BIRD.clearTrail();
    setMode('fly'); blend.k = 1;
    race = { i: 0, got: 0, t: 0, go: false }; RINGS.g.visible = true; refresh(true);
    raceHud.hidden = false; raceEnd.hidden = true; raceInfo.textContent = UI.raceReady; raceTime.textContent = '3';
    const S = SND(), me = race; stage.focus({ preventScroll: true });
    [3, 2, 1].forEach((n, k) => after(0.6 + k * 0.8, () => { if (race !== me) return; raceTime.textContent = String(n); if (S) S.ping(5, 0.8); }));
    after(3, () => { if (race !== me) return; race.go = true; pose.speed = 40; if (S) S.ping(12, 1.2); });
  }
  function updateRace(dt) {
    if (!race) return;
    RINGS.show(race.i, now);
    if (!race.go) return;
    race.t += dt; raceTime.textContent = secs(race.t);
    const r = RINGS.list[race.i], S = SND(); tmpV.subVectors(pose.pos, r.p); const side = tmpV.dot(r.n);
    if (side > 0) {
      const off = tmpV.addScaledVector(r.n, -side).length();
      if (off < 13) { race.got++; push += 10; if (S) S.ping(5 + race.i, 1); if (!still()) FX.burst(r.p, 0.4, 0.25); } else { race.t += 1; if (S) S.thud(); }
      race.i++;
    }
    raceInfo.textContent = fmt(UI.raceRings, { n: race.got, t: RINGS.list.length });
    if (race.i >= RINGS.list.length) endRace(false);
  }
  function endRace(quit) {
    const t = race.t, got = race.got; race = null; RINGS.g.visible = false; refresh(true);
    if (quit) { raceHud.hidden = true; return; }
    if (!best || t < best) best = t;
    raceTime.textContent = secs(t) + ' s'; raceInfo.textContent = fmt(UI.raceEnd, { n: got, t: RINGS.list.length, b: secs(best) });
    raceEnd.hidden = false; $('raceAgain').focus({ preventScroll: true });
    const S = SND(); if (S) S.wave(1); if (!still()) FX.burst(tmpV.copy(pose.pos).addScaledVector(dir, 42), 1, 0.6);
  }
  $('raceAgain').addEventListener('click', startRace);
  $('raceClose').addEventListener('click', () => { raceHud.hidden = true; storyOn(); stage.focus({ preventScroll: true }); });

  // =========================================================
  //  INTERFAZ
  // =========================================================
  const panel = $('panel'), panelBody = $('panelBody'), tourNav = $('tourNav'), freeNav = $('freeNav'), tourCount = $('tourCount'), nextBtn = $('nextBtn');
  const placesMenu = $('placesMenu'), placesList = $('placesList'), placesBtn = $('placesBtn');
  const markersEl = $('markers'), hintEl = $('hint'), toastEl = $('toast'), capEl = $('caption'), tipEl = $('tip'), landBtn = $('landBtn');
  function h(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; kids.forEach((k) => { if (k !== undefined && k !== null) e.append(k); }); return e; }
  const btn = (cls, ...kids) => { const b = h('button', cls, ...kids); b.type = 'button'; return b; };
  const say = (e, item, key) => { if (item[key || 'lang']) e.lang = item[key || 'lang']; return e; };

  let hintJob = null, toastJob = null, capJob = null, tipJob = null, tipAt = -1;
  function hint(text, s) { hintEl.textContent = text; hintEl.classList.add('on'); cancel(hintJob); hintJob = after(s, () => hintEl.classList.remove('on')); }
  function toast(text) { toastEl.textContent = text; toastEl.classList.add('on'); cancel(toastJob); toastJob = after(4.2, () => toastEl.classList.remove('on')); }
  // En vuelo, lo que cuenta cada pieza sale abajo, sin parar el viaje
  function caption(i, j) {
    const it = (PLACES[i].items || [])[j]; capEl.textContent = '';
    if (it) capEl.append(say(h('b', null, it.title), it), h('span', null, [it.meta, it.text].filter(Boolean).join('. ')));
    else capEl.append(h('b', null, PLACES[i].title), h('span', null, PLACES[i].done));
    capEl.classList.add('on'); hintEl.classList.remove('on'); cancel(capJob); capJob = after(8, () => capEl.classList.remove('on'));
  }
  function tip(c) {
    const q = PLACES[IDX.certificaciones].certs[c]; tipAt = c; tipEl.textContent = '';
    tipEl.append(say(h('b', null, q.n), q, 'l'), h('span', null, q.i + ' · ' + q.d)); tipEl.classList.add('on');
    cancel(tipJob); tipJob = after(3.2, () => { tipEl.classList.remove('on'); tipAt = -1; });
  }

  // ---- El panel de un lugar ----
  let ui = {}, shown = -1; // piezas del panel abierto que cambian con el estado
  function renderPanel(i) {
    const p = PLACES[i], k = kind(i); ui = { steps: [] }; panelBody.textContent = '';
    ui.state = h('span', 'p-state'); panelBody.append(h('p', 'p-kicker', h('span', null, p.kicker), ui.state));
    const title = say(h('h2', 'p-title', p.title), { lang: p.titleLang }); title.id = 'panelTitle'; panelBody.append(title);
    if (p.subtitle) panelBody.append(say(h('p', 'p-sub', p.subtitle), { lang: p.subtitleLang }));
    ui.goal = h('p', 'p-goal'); ui.goal.setAttribute('role', 'status'); panelBody.append(ui.goal);
    if (p.links) { const ul = h('ul', 'p-links'); p.links.forEach((l) => { const a = h('a', null, l.label); a.href = localHref(l.href); if (/^https?:/.test(l.href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } ul.append(h('li', null, a)); }); panelBody.append(ul); }
    if (k === 'steps' && part(i).steps.length === 1) { ui.act = btn('w-btn w-btn--solid p-act', p.action); ui.act.addEventListener('click', () => { if (trigger(i, 0)) visit(part(i).steps[0].at); }); panelBody.append(ui.act); }
    if (k === 'steps' && part(i).steps.length > 1) panelBody.append(stepList(i));
    if (k === 'levels') panelBody.append(levelControl(p));
    if (k === 'rules') panelBody.append(ruleControl(p));
    if (k === 'crystals') panelBody.append(crystalControl(p));
    (p.body || []).forEach((t) => panelBody.append(h('p', 'p-text', t)));
    if (p.facts) { const dl = h('dl', 'p-facts'); p.facts.forEach((f) => dl.append(h('div', null, h('dt', null, f.value), h('dd', null, f.label)))); panelBody.append(dl); }
    if (p.body2) panelBody.append(h('p', 'p-text', p.body2));
    if (p.id === 'flujo') { const b = btn('w-btn p-race', UI.race); b.addEventListener('click', startRace); panelBody.append(b); }
    if (p.link) { const a = h('a', 'p-more', UI.more); a.href = localHref(p.link); panelBody.append(a); }
    panelBody.scrollTop = 0;
  }
  // Pasos: cada uno es un botón que mueve su pieza y abre su texto. Solo
  // llevan número los que tienen un orden de verdad.
  const ORDERED = ['flujo', 'trayectoria', 'metodo'];
  function stepList(i) {
    const num = ORDERED.includes(PLACES[i].id), ol = h(num ? 'ol' : 'ul', 'p-steps');
    PLACES[i].items.forEach((it, j) => {
      const x = h('div', 'p-step-x', it.meta ? h('p', 'p-step-m', it.meta) : null, h('p', null, it.text)), b = btn('p-step', h('span', 'p-step-n', num ? String(j + 1) : ''), say(h('span', 'p-step-t', it.title), it));
      x.id = 'step' + j; x.hidden = true; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', x.id);
      b.addEventListener('click', () => { if (st[i].done[j]) openStep(j, !ui.steps[j].open); else if (trigger(i, j)) visit(part(i).steps[j].at); });
      ol.append(h('li', null, b, x)); ui.steps.push({ b, x, open: false });
    });
    return ol;
  }
  function openStep(j, open, only) { ui.steps.forEach((s, k) => { const o = k === j ? open : only ? false : s.open; s.open = o; s.x.hidden = !o; s.b.setAttribute('aria-expanded', String(o)); }); }
  function onStep(i, j) {
    if (shown === i && ui.steps[j]) { openStep(j, true, !tour); ui.steps[j].b.parentNode.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' }); }
    refresh();
  }
  // Caso 01: nueve barras. Se arrastra por encima como en un ecualizador; con
  // teclado, cada barra es un control deslizante (flechas arriba y abajo).
  function levelControl(p) {
    const box = h('div', 'p-levels'), wrap = h('div', 'p-ctl', box);
    ui.bars = lv.to.map((l, j) => {
      const b = h('div', 'p-bar', h('i')); b.tabIndex = 0; b.setAttribute('role', 'slider'); b.setAttribute('aria-orientation', 'vertical'); b.setAttribute('aria-valuemin', '1'); b.setAttribute('aria-valuemax', '5');
      b.setAttribute('aria-label', fmt(p.domain, { n: j + 1 }));
      b.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, Home: -9, End: 9 }[e.key]; if (d) { setLevel(j, lv.to[j] + d); e.preventDefault(); e.stopPropagation(); } });
      box.append(b); return b;
    });
    const drag = (e) => { const r = box.getBoundingClientRect(), j = clamp(Math.floor((e.clientX - r.left) / r.width * 9), 0, 8); setLevel(j, Math.ceil(clamp(1 - (e.clientY - r.top) / r.height, 0.01, 1) * 5)); };
    box.addEventListener('pointerdown', (e) => { box.setPointerCapture(e.pointerId); drag(e); });
    box.addEventListener('pointermove', (e) => { if (box.hasPointerCapture(e.pointerId)) drag(e); });
    ui.mean = h('p', 'p-read'); wrap.append(ui.mean); return wrap;
  }
  // Caso 02: el tiempo de proceso baja según se ejecutan las reglas
  function ruleControl(p) {
    const wrap = h('div', 'p-ctl'); ui.act = btn('w-btn w-btn--solid p-act', p.action); ui.act.addEventListener('click', () => { if (runBatch()) visit(PARTS.caso2.cellAt(55)); });
    ui.times = p.cubes.map((c) => { const i = h('i'), v = h('b'); wrap.append(h('div', 'p-time', h('span', null, c.label), v, h('div', 'p-time-bar', i))); return { i, v, end: c.end }; });
    ui.mean = h('p', 'p-read'); wrap.append(ui.mean, ui.act); return wrap;
  }
  // Certificaciones: tres itinerarios y la lista del que esté encendido
  function crystalControl(p) {
    const row = h('div', 'p-tracks'), list = h('ul', 'p-certs'), wrap = h('div', 'p-ctl', row, list); list.tabIndex = 0; list.hidden = true; ui.mean = h('p', 'p-read'); row.after(ui.mean);
    const bs = p.tracks.map((t) => {
      const n = p.certs.filter((c) => c.t.includes(t.id)).length, b = btn('p-track p-track--' + t.id, h('span', null, t.label), h('b', null, String(n))); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        bs.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); list.hidden = false; list.textContent = ''; list.setAttribute('aria-label', t.label);
        p.certs.forEach((c, k) => { if (c.t.includes(t.id)) { const q = btn('p-cert', say(h('span', null, c.n), c, 'l'), h('small', null, c.i + ' · ' + c.d)); q.addEventListener('click', () => ring(k)); list.append(h('li', null, q)); } });
        ringTrack(t.id);
      });
      row.append(b); return b;
    });
    return wrap;
  }

  // Pone al día todo lo que depende del estado. light: solo contadores.
  function refresh(quick) {
    const n = awakeCount();
    $('hudN').textContent = n; $('hudSparks').textContent = SPARKS.taken; $('hudText').textContent = fmt(UI.count, { n, t: N });
    if (!quick) { pips.forEach((e, i) => e.classList.toggle('on', st[i].awake)); menuItems.forEach((m, i) => { m.b.classList.toggle('on', started && st[i].awake); m.s.textContent = !started ? '' : st[i].awake ? UI.awake : UI.asleep; }); markers.forEach((m, i) => m.el.classList.toggle('awake', st[i].awake)); }
    $('wakeAll').hidden = !asleep || rousing || !!race || n === N;
    hots.forEach((q, j) => { if (kind(q.i) === 'levels') { q.el.textContent = Math.round(lv.to[j]); q.el.classList.toggle('done', lv.set[j]); } });
    if (shown < 0) return;
    const p = PLACES[shown], s = st[shown], k = kind(shown);
    ui.state.textContent = s.awake ? UI.awake : UI.asleep; ui.state.classList.toggle('on', s.awake);
    const goal = s.awake ? p.done : p.goal; if (ui.goal.textContent !== goal) ui.goal.textContent = goal; ui.goal.classList.toggle('on', s.awake);
    ui.steps.forEach((q, j) => { q.b.classList.toggle('done', !!s.done[j]); });
    if (ui.act) {
      const hide = k === 'rules' ? progress(shown) >= 1 : !!s.done[0];
      if (hide && document.activeElement === ui.act) panel.focus({ preventScroll: true }); // que el foco no se pierda con el botón
      ui.act.hidden = hide;
    }
    if (k === 'levels') {
      ui.bars.forEach((b, j) => { const l = lv.to[j], on = lv.set[j]; b.style.setProperty('--l', on ? l : 0.35); b.classList.toggle('on', on); b.setAttribute('aria-valuenow', Math.round(l)); b.setAttribute('aria-valuetext', fmt(p.level, { l: Math.round(l) })); });
      const set = lv.set.filter(Boolean).length, mean = lv.to.reduce((a, b, j) => a + (lv.set[j] ? b : 0), 0) / Math.max(set, 1); ui.mean.textContent = set ? fmt(p.mean, { n: set, m: secs(mean) }) : p.empty;
    }
    if (k === 'rules') { const q = progress(shown), c = Math.round(q * 100); ui.times.forEach((t) => { const v = Math.round(100 - t.end * q); t.i.style.transform = 'scaleX(' + v / 100 + ')'; t.v.textContent = q >= 0.999 ? '−' + t.end + ' %' : v + ' %'; }); ui.mean.textContent = fmt(p.count, { n: c }); }
    if (k === 'crystals') ui.mean.textContent = fmt(p.count, { n: cr.to.filter((x) => x > 0.5).length, t: cr.to.length });
    tourNav.hidden = !tour; freeNav.hidden = tour; tourCount.textContent = fmt(UI.tourCount, { n: shown + 1, t: N });
    const nx = nextAsleep(shown); nextBtn.dataset.to = nx < 0 ? (shown + 1) % N : nx;
    $('nextName').textContent = PLACES[+nextBtn.dataset.to].marker; nextBtn.classList.toggle('w-btn--solid', s.awake); 
  }
  // Cada apertura o cierre anula lo que quedara pendiente del anterior.
  let panelTok = 0;
  function showPanel(i, focus) {
    const tok = ++panelTok; if (shown !== i) { shown = i; renderPanel(i); }
    if (st[i].awake) ui.steps.forEach((s, j) => openStep(j, true));
    const fresh = panel.hidden || !panel.classList.contains('open');
    refresh(); panel.hidden = false; document.body.classList.add('panel-open');
    if (fresh) panelBody.scrollTop = 0; // oculto no se puede desplazar: se hace al mostrarlo
    if (CAPTURE || still()) panel.classList.add('open'); else requestAnimationFrame(() => { if (tok === panelTok) panel.classList.add('open'); });
    if (focus) panel.focus({ preventScroll: true });
  }
  function hidePanel(soft) {
    if (panel.hidden && shown < 0) return;
    if (panel.contains(document.activeElement)) (soft ? stage : placesBtn).focus({ preventScroll: true });
    panel.classList.remove('open'); document.body.classList.remove('panel-open'); shown = -1; ui = { steps: [] };
    const tok = ++panelTok; after(0.32, () => { if (tok === panelTok) panel.hidden = true; });
  }
  panel.tabIndex = -1;
  $('panelClose').addEventListener('click', () => takeOff());
  $('flyBtn').addEventListener('click', () => takeOff());
  nextBtn.addEventListener('click', () => goTo(+nextBtn.dataset.to, { focus: true }));
  $('tourPrev').addEventListener('click', () => goTo((place - 1 + N) % N, { tour: true }));
  $('tourNext').addEventListener('click', () => { if (place === N - 1) { complete(place, true); PLACES.forEach((p, i) => { if (!st[i].awake) complete(i, true); }); } else goTo(place + 1, { tour: true }); });
  $('tourBtn').addEventListener('click', () => { const i = tour && place >= 0 ? place : Math.max(nextAsleep(-1), 0); begin(i, true, true); });

  // ---- Lista de lugares ----
  const menuItems = PLACES.map((p, i) => {
    const s = h('span', 'pl-state'), b = btn(null, h('i', 'pl-dot'), h('span', 'pl-name', p.marker), s);
    b.addEventListener('click', () => { togglePlaces(false); if (started) goTo(i, { focus: true }); else begin(i, false, true); });
    placesList.append(h('li', null, b)); return { b, s };
  });
  ['wakeAll', 'startAll'].forEach((id) => $(id).addEventListener('click', wakeEverything));
  $('raceBtn').addEventListener('click', () => { if (!started) { startAwake(); } startRace(); });
  // Entrar con el valle tal como está en la portada (para ir directo a la carrera)
  function startAwake() { started = true; intro.classList.add('gone'); after(0.7, () => { intro.hidden = true; }); document.body.classList.add('started'); }
  function togglePlaces(open) {
    if (!open && placesMenu.contains(document.activeElement)) placesBtn.focus();
    placesMenu.hidden = !open; placesBtn.setAttribute('aria-expanded', String(open));
    if (open) placesList.querySelector('button').focus();
  }
  placesBtn.addEventListener('click', () => togglePlaces(placesMenu.hidden));
  document.addEventListener('pointerdown', (e) => { if (!placesMenu.hidden && !placesMenu.contains(e.target) && !placesBtn.contains(e.target)) togglePlaces(false); });

  // ---- Contador de lugares ----
  const pips = PLACES.map(() => { const i = h('i'); $('hudPips').append(i); return i; });

  // ---- Etiquetas sobre los lugares, en vuelo ----
  const markers = PLACES.map((p, i) => {
    const b = btn('w-marker', h('span', 'm-dot'), h('span', 'm-label', p.marker));
    b.addEventListener('click', () => goTo(i, { focus: true })); markersEl.append(b);
    return { el: b, w: 40 + p.marker.length * 7.6 };
  });
  // Etiquetas sobre las piezas del lugar abierto. Son un atajo para ratón y
  // dedo: el panel tiene los mismos controles, así que no entran en el orden
  // de tabulación ni las leen los lectores de pantalla.
  let hots = [];
  function setHots(i) {
    hots.forEach((q) => q.el.remove()); hots = []; if (i < 0) return;
    const k = kind(i), P = part(i);
    if (k === 'rules' || k === 'crystals') return;
    const n = k === 'levels' ? 9 : P.steps.length;
    for (let j = 0; j < n; j++) {
      const b = btn('w-hot' + (k === 'levels' ? ' w-hot--n' : ''), k === 'levels' ? '' : n === 1 ? PLACES[i].action : PLACES[i].items[j].tag); b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
      if (k === 'steps' && n > 1) say(b, { lang: PLACES[i].items[j].tagLang });
      b.addEventListener('click', () => act(i, j)); markersEl.append(b); hots.push({ el: b, i, j });
    }
    refresh();
  }
  function act(i, j) {
    if (kind(i) === 'levels') { setLevel(j, lv.set[j] ? lv.to[j] % 5 + 1 : 2); return; }
    if (st[i].done[j]) { if (ui.steps[j]) openStep(j, true, true); return; }
    if (trigger(i, j)) visit(part(i).steps[j].at);
  }
  // Dónde va la etiqueta de una pieza: sobre ella, que dormida es más baja
  const hotV = V(0, 0, 0);
  function hotAt(q) {
    if (kind(q.i) === 'levels') return PARTS.caso1.top(q.j);
    const a = part(q.i).steps[q.j].at, g = Math.max(height(a.x, a.z), 0);
    return hotV.clone().set(a.x, lerp(g + 8, a.y, lerp(0.5, 1, st[q.i].k[q.j] || 0)), a.z);
  }
  const proj = V(0, 0, 0);
  function put(el, v, w, hh) { proj.copy(v).project(camera); const x = (proj.x + 1) / 2 * w, y = (1 - proj.y) / 2 * hh; el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; return { x, y, ok: proj.z < 1 }; }
  function updateLabels() {
    const { w, h: hh, pw, ph } = freeArea(), boxes = [];
    const inside = (x, y, bw) => x - bw > 4 && x + bw < w - pw - 4 && y > 96 && y < hh - ph - 6;
    // En vuelo: como mucho cinco lugares, los más cercanos, sin pisarse
    markers.map((m, i) => ({ m, i, d: cam.p.distanceTo(PLACES[i].anchorV) })).sort((a, b) => a.d - b.d).forEach(({ m, i, d }) => {
      let ok = mode === 'rouse' ? st[i].awake : mode === 'fly' && !race && boxes.length < 5 && d < 620 && d > 30;
      if (ok) { proj.copy(PLACES[i].anchorV).project(camera); const x = (proj.x + 1) / 2 * w, y = (1 - proj.y) / 2 * hh, bw = m.w / 2 + 6; ok = proj.z < 1 && inside(x, y, bw) && !boxes.some((b) => Math.abs(b.x - x) < b.bw + bw && Math.abs(b.y - y) < 36); if (ok) { boxes.push({ x, y, bw }); put(m.el, PLACES[i].anchorV, w, hh); m.el.style.opacity = String(clamp(1.35 - d / 560, 0.45, 1)); } }
      m.el.classList.toggle('show', ok); m.el.tabIndex = ok ? 0 : -1;
    });
    // En un lugar: sus piezas. Si dos etiquetas se pisan, la más lejana sube.
    const used = [];
    hots.map((q) => ({ q, v: hotAt(q) })).map((o) => Object.assign(o, { d: cam.p.distanceTo(o.v) })).sort((a, b) => a.d - b.d).forEach(({ q, v }) => {
      proj.copy(v).project(camera); let x = (proj.x + 1) / 2 * w, y = (1 - proj.y) / 2 * hh; const bw = ((q.bw = q.bw || q.el.offsetWidth) || 100) / 2;
      const ok = mode === 'place' && proj.z < 1 && x > -60 && x < w - pw + 60 && !(st[q.i].done[q.j] && kind(q.i) === 'steps'); x = clamp(x, bw + 8, w - pw - bw - 8); y = clamp(y, 104, hh - ph - 10);
      for (let n = 0; n < 5; n++) { const c = used.find((b) => Math.abs(b.x - x) < b.bw + bw + 4 && Math.abs(b.y - y) < 32); if (!c) break; y = c.y - 34; }
      if (y < 60) y = 104; if (ok) used.push({ x, y, bw }); q.el.classList.toggle('show', ok); q.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    });
    if (tipAt >= 0) { const v = PARTS.certificaciones.crystalAt(tipAt, V(0, 0, 0)); v.y += 10; proj.copy(v).project(camera); tipEl.classList.toggle('off', proj.z > 1 || Math.abs(proj.x) > 1.05); const bw = tipEl.offsetWidth / 2 + 8; tipEl.style.transform = `translate(${clamp((proj.x + 1) / 2 * w, bw, w - pw - bw).toFixed(1)}px, ${clamp((1 - proj.y) / 2 * hh, 130, hh - ph - 8).toFixed(1)}px) translate(-50%, -100%)`; }
    // ¿Se puede uno posar aquí?
    if (mode === 'fly' && !race) {
      let b = -1, bd = 1e9; PLACES.forEach((p, i) => { const c = part(i).wake, d = Math.hypot(pose.pos.x - (i ? c.x : 150), pose.pos.z - c.z); if (d < p.r + 14 && d < bd) { bd = d; b = i; } });
      landBtn.hidden = b < 0; if (b >= 0 && +landBtn.dataset.to !== b) { landBtn.dataset.to = b; $('landName').textContent = PLACES[b].marker; }
    }
  }
  landBtn.addEventListener('click', () => goTo(+landBtn.dataset.to, { focus: true }));

  // ---- El plano ----
  const map = $('map'), mg = map.getContext('2d'), MS = 168;
  let mapBase = null, mapT = 0;
  const mx = (x) => (x + 330) / 660 * MS, mz = (z) => (z + 345) / 800 * MS * 1.12 - 6;
  function buildMap() {
    map.width = map.height = MS * 2; mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = MS * 2;
    const g = mapBase.getContext('2d'), n = 56, s = MS * 2 / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 660 - 330, z = ((j + 0.5) / n * MS + 6) / (MS * 1.12) * 800 - 345, y = height(x, z); g.fillStyle = y < 0.2 ? 'rgba(120,160,190,0.34)' : `rgba(240,237,232,${(0.05 + clamp(y / 160, 0, 1) * 0.26).toFixed(3)})`; g.fillRect(i * s, j * s, s + 0.5, s + 0.5); }
  }
  function drawMap() {
    if (now - mapT < 0.09 || map.offsetParent === null) return; mapT = now;
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, MS * 2, MS * 2); mg.drawImage(mapBase, 0, 0); mg.setTransform(2, 0, 0, 2, 0, 0);
    PLACES.forEach((p, i) => { const c = part(i).wake, x = mx(c.x), y = mz(c.z), on = st[i].awake || !asleep; mg.beginPath(); mg.arc(x, y, on ? 4 : 3.4, 0, 7); if (on) { mg.fillStyle = '#f2c94c'; mg.fill(); } else { mg.strokeStyle = '#f2c94c'; mg.lineWidth = 1.4; mg.stroke(); } if (i === place) { mg.beginPath(); mg.arc(x, y, 7.5, 0, 7); mg.strokeStyle = 'rgba(255,255,255,0.7)'; mg.lineWidth = 1; mg.stroke(); } });
    mg.save(); mg.translate(clamp(mx(pose.pos.x), 6, MS - 6), clamp(mz(pose.pos.z), 6, MS - 6)); mg.rotate(-pose.yaw); mg.fillStyle = '#fff'; mg.beginPath(); mg.moveTo(0, -7); mg.lineTo(5, 5); mg.lineTo(0, 2); mg.lineTo(-5, 5); mg.closePath(); mg.fill(); mg.restore();
  }
  // Clic en el plano: volar al lugar más cercano a ese punto
  map.addEventListener('click', (e) => { const r = map.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * MS, y = (e.clientY - r.top) / r.height * MS; let b = -1, bd = 26; PLACES.forEach((p, i) => { const c = part(i).wake, d = Math.hypot(mx(c.x) - x, mz(c.z) - y); if (d < bd) { bd = d; b = i; } }); if (b >= 0 && b !== place) goTo(b, { focus: true }); });

  // =========================================================
  //  RATÓN, DEDO Y TECLADO
  // =========================================================
  const pointers = new Map();
  let tap = null, pinch = 0, paint = -1, hoverQ = false;
  const setHold = (e) => { hold.x = e.clientX; hold.y = e.clientY; };
  // Lo que hay bajo el puntero en el lugar abierto: celda, cristal o nada
  function pieceAt(x, y) {
    if (mode !== 'place') return -1;
    const k = kind(place); return k === 'rules' ? W.pickInstance(PARTS.caso2.mesh, x, y) : k === 'crystals' ? W.pickInstance(PARTS.certificaciones.mesh, x, y) : -1;
  }
  const touchPiece = (c) => { if (kind(place) === 'rules') runRules(around(c)); else ring(c); };
  const watching = () => mode === 'intro' || mode === 'travel' || mode === 'rouse'; // solo se mira
  canvas.addEventListener('pointerdown', (e) => {
    if (watching()) return;
    canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tap = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; paint = -1;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    if (mode === 'fly') { setHold(e); const me = tap; after(0.16, () => { if (me && pointers.size && mode === 'fly') hold.on = true; }); }
    if (mode === 'place' && pointers.size === 1) { paint = pieceAt(e.clientX, e.clientY); if (paint >= 0) { touchPiece(paint); tap = null; } }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId), first = p && [...pointers.keys()][0] === e.pointerId;
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null;
    if (!p) { hoverMouse(e); return; }
    if (mode === 'fly' && first) { setHold(e); if (!tap) hold.on = true; }
    if (mode === 'place' && paint >= 0) { const c = pieceAt(e.clientX, e.clientY); if (c >= 0 && c !== paint) { paint = c; touchPiece(c); } } else if (mode === 'place' && pointers.size === 1 && !tap) { user.yaw = clamp(user.yaw - (e.clientX - p.x) * 0.0042, -0.95, 0.95); user.pitch = clamp(user.pitch - (e.clientY - p.y) * 0.003, -0.55, 0.5); }
    p.x = e.clientX; p.y = e.clientY;
    if (mode === 'place' && pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); user.zoom = clamp(user.zoom * pinch / Math.max(d, 1), 0.55, 1.35); pinch = d; }
  });
  const endPointer = (e) => { pointers.delete(e.pointerId); if (!pointers.size) { hold.on = false; paint = -1; } };
  canvas.addEventListener('pointerup', (e) => {
    const quick = tap && pointers.size === 1 && performance.now() - tap.t < 420, x = e.clientX, y = e.clientY; endPointer(e); tap = null;
    if (!quick || watching() || race) return;
    const q = W.pickAt(x, y); if (!q) return; const i = IDX[q.place];
    if (mode === 'place' && i === place) { if (q.step >= 0 && kind(i) !== 'rules' && kind(i) !== 'crystals') act(i, q.step); } else goTo(i, { focus: false });
  });
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { if (mode === 'fly') push = clamp(push - e.deltaY * 0.16, -30, 90); else if (mode === 'place') user.zoom = clamp(user.zoom * (1 + e.deltaY * 0.0006), 0.55, 1.35); else return; e.preventDefault(); }, { passive: false });
  // Con ratón, la mano dice qué se puede tocar
  let hoverP = -1;
  function hoverMouse(e) {
    if (e.pointerType !== 'mouse' || hoverQ || watching()) return; hoverQ = true; const x = e.clientX, y = e.clientY;
    requestAnimationFrame(() => {
      hoverQ = false; const c = pieceAt(x, y);
      if (c >= 0) { canvas.classList.add('can-pick'); if (kind(place) === 'crystals' && c !== tipAt) tip(c); return; }
      const q = W.pickAt(x, y), i = q ? IDX[q.place] : -1; canvas.classList.toggle('can-pick', !!q && (i !== place || q.step >= 0));
      if (i !== hoverP) { if (hoverP >= 0) markers[hoverP].el.classList.remove('hover'); if (i >= 0) markers[i].el.classList.add('hover'); hoverP = i; }
    });
  }
  const MOVE = ['w', 'a', 's', 'd', 'q', 'e', 'c', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), t = e.target, inUi = t.closest && t.closest('#panel, #placesMenu, #finale'), ctl = t.closest && t.closest('button, a, [role="slider"]');
    if (e.key === 'Escape') { if (!placesMenu.hidden) togglePlaces(false); else if (race) endRace(true); else if (mode === 'place' || mode === 'finale' || mode === 'rouse') takeOff(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'n') { setNight(!nightOn); return; }
    if (k === 'm') { toggleSound(); return; }
    if (k === 'enter' && !ctl && mode === 'fly' && !landBtn.hidden) { landBtn.click(); return; }
    if (!MOVE.includes(k) || watching()) return;
    if (k === ' ' && ctl) return;                          // espacio sobre un botón: lo pulsa
    if (inUi && (k.startsWith('arrow') || k === ' ')) return; // en el panel, las flechas desplazan el texto
    if (k === 'shift' && mode !== 'fly') return;
    if (mode !== 'fly') takeOff(); keys.add(k); if (k.startsWith('arrow') || k === ' ') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); hold.on = false; pointers.clear(); });

  // ---- Sonido ----
  const soundBtn = $('soundBtn');
  if (!SND()) soundBtn.hidden = true;
  function toggleSound() { const S = SND(); if (S) soundBtn.setAttribute('aria-pressed', String(S.toggle())); }
  soundBtn.addEventListener('click', toggleSound);
  document.addEventListener('visibilitychange', () => { const S = SND(); if (S) S.pause(document.hidden); });

  // =========================================================
  //  EL BUCLE
  // =========================================================
  let flapBeat = 0;
  function tick(t, dt) {
    now = t; runJobs();
    const slow = still() ? 0.15 : 1; // con movimiento reducido, el paisaje casi quieto
    W.animated.forEach((f) => f(t * slow, dt * slow));
    easeParts(dt); updateLight(dt);
    if (mode === 'fly') updateFly(dt);
    if (mode === 'place' && BIRD.group.visible) {
      if (errand && now > errand.t) errand = null;
      const f = PLACES[place]; if (errand) steerTo(errand.at, dt, 120, pose.yaw); else { tmpV.copy(perch); tmpV.y += Math.sin(t * 0.8) * 0.8; tmpV.x += Math.sin(t * 0.5) * 1.2; steerTo(tmpV, dt, 95, Math.atan2(f.camV.x - f.lookV.x, f.camV.z - f.lookV.z) + 0.55); }
    }
    if (mode === 'finale') { const a = t * 0.16; tmpV.set(10 + Math.sin(a) * 120, 105 + Math.sin(t * 0.3) * 10, 40 - Math.cos(a) * 120); steerTo(tmpV, dt, 60, pose.yaw); }
    updateRace(dt);
    updateCamera(t, dt); updateLens(dt);
    if (BIRD.group.visible) {
      BIRD.update(dt, cam.p); wk[BIRDW].set(pose.pos.x, pose.pos.z, asleep ? 17 : 0, 0);
      SPARKS.update(t, dt, pose.pos, mode === 'fly' || mode === 'travel', (n) => { const S = SND(); if (S) S.ping(7 + n % 8, 0.6); refresh(true); });
      const S = SND(); if (S && S.on && pose.speed < 30 && t - flapBeat > 0.62) { flapBeat = t; S.flap(1); }
    }
    const c = place >= 0 && mode === 'place' ? part(place).wake : null;
    FLOCK.update(t, dt, pose, c ? tmpV.set(c.x, PLACES[place].lookV.y + 22, c.z) : null); FX.update(dt);
    W.shaderTime(t * slow, !still()); W.updateDust(t, cam.p);
    updateLabels(); drawMap();
    const S = SND(); if (S) S.update(cam.p, W.TOD.night + W.TOD.sleep * 0.6, mode === 'fly' || mode === 'travel' ? pose.speed : 0, dt, t);
    W.renderFrame(t);
  }

  // Si va lento de forma sostenida, se baja la calidad por pasos.
  let ema = 0.016, slowT = 0, coolT = 1.5;
  function adapt(raw) { if (raw > 0.25) return; ema += (raw - ema) * 0.06; coolT -= raw; if (ema > 1 / 40) slowT += raw; else slowT = 0; if (slowT > 1 && coolT < 0) { if (!W.lowerQuality()) slowT = -1e9; else slowT = 0; coolT = 2.5; } }

  // Un enlace como explora/#caso1 lleva directamente a ese lugar.
  const fromHash = () => { const i = IDX[decodeURIComponent(location.hash.slice(1))]; return i === undefined ? -1 : i; };
  window.addEventListener('hashchange', () => { const i = fromHash(); if (i >= 0) begin(i, false, true); });

  function build() {
    W.buildValley(); solids(); buildRace(); buildMap();
    // Las chispas: un camino de luz de cada lugar al siguiente, y dos coronas
    const pts = [], c = (i) => { const w = part(i).wake; return V(i ? w.x : 150, height(w.x, w.z) + 30, w.z); };
    for (let i = 0; i < N - 1; i++) { const a = c(i), b = c(i + 1); for (let k = 0; k < 10; k++) { const u = 0.16 + k * 0.075, p = a.clone().lerp(b, u); p.x += Math.sin(u * 9 + i) * 9; p.z += Math.cos(u * 7 + i) * 9; p.y = Math.max(p.y + Math.sin(u * Math.PI) * 10, Math.max(height(p.x, p.z), 0) + 15); pts.push(p); } }
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; pts.push(V(CUBE.x + Math.cos(a) * 32, CUBE.y, CUBE.z + Math.sin(a) * 32), V(78 + Math.cos(a) * 17, 88, 382 + Math.sin(a) * 17)); }
    SPARKS.build(pts);
    poseAll(1); nightBtn.setAttribute('aria-pressed', String(nightOn)); setLight(baseLight(), 0);
    introRig(0); cam.p.copy(rig.p); cam.q.copy(rig.q); setMode('intro'); refresh();
    $('loadBar').style.transform = 'scaleX(1)'; document.body.classList.add('ready');
    ['startStory', 'startTour', 'startAll'].forEach((id) => { $(id).disabled = false; });
  }
  const fontsReady = document.fonts ? Promise.race([document.fonts.load('400 132px "Instrument Serif"').then(() => document.fonts.load('500 25px "JetBrains Mono"')), new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();

  if (CAPTURE) {
    // Modo de grabación: un script externo pide cada fotograma.
    //   renderAt(t, { cam, look, night, dawn, wake, bird, panel, intro })
    //     una imagen exacta. night y dawn: 0 a 1; wake: qué parte del valle ha
    //     recuperado el color (1 si no se dice); bird: { pos, yaw, pitch, roll }.
    //   step(dt): avanza el mundo de verdad, con todo lo que hace el visitante.
    let t = 0;
    window.__world = {
      ready: fontsReady.then(() => { build(); return true; }),
      places: PLACES.map((p) => ({ id: p.id, cam: p.shot.cam, look: p.shot.look })),
      heightAt: (x, z) => height(x, z), info: W.info,
      pick: (x, y) => W.pickAt(x, y),
      project: (x, y, z) => { const v = V(x, y, z).project(camera); return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight, v.z]; },
      state: () => ({ mode, tour, place, awake: st.map((s) => s.awake), pos: pose.pos.toArray(), yaw: pose.yaw, speed: pose.speed, sparks: SPARKS.taken, flock: FLOCK.size, race: race ? race.i : -1, rings: RINGS.list.map((r) => r.p.toArray()) }),
      steer(p) { pose.pos.set(...p.pos); if (p.yaw !== undefined) pose.yaw = chase.yaw = p.yaw; if (p.speed !== undefined) pose.speed = p.speed; },
      step(dt, n) { for (let i = 0; i < (n || 1); i++) { t += dt; const r = W.renderFrame; if (n && i < n - 1) W.renderFrame = () => {}; tick(t, dt); W.renderFrame = r; } },
      renderAt(at, s) {
        s = s || {};
        if (s.intro === false && !started) { started = true; intro.hidden = true; document.body.classList.add('started'); }
        if (s.panel !== undefined) { if (s.panel === null) { panel.classList.remove('open'); panel.hidden = true; document.body.classList.remove('panel-open'); shown = -1; } else showPanel(s.panel); }
        if (s.dawn !== undefined) W.applyTod({ sleep: 1 - s.dawn, dawn: s.dawn }); else if (s.night !== undefined) W.applyTod({ day: 1 - s.night, night: s.night });
        if (s.wake !== undefined) {
          const R = 760 * s.wake, on = s.wake < 1; ENV.uSleep.value = on ? 1 : 0; wk[0].set(0, -300, on ? R : 0, 1);
          PLACES.forEach((p, i) => { const w = part(i).wake, k = on ? sstep(0, 70, R - Math.hypot(w.x, w.z + 300)) : 1, P = part(i); if (P.steps) P.steps.forEach((q, j) => { q.set(on ? sstep(0, 70, R - Math.hypot(q.at.x, q.at.z + 300)) : 1); }); if (P.level) P.sample.forEach((l, j) => P.level(j, lerp(1, l, k))); if (P.rule) { for (let j = 0; j < 100; j++) P.rule(j, k); P.door(k); } if (P.crystals) P.crystals.forEach((c) => { c.k = k; }); });
        }
        if (s.bird) { pose.pos.set(...s.bird.pos); pose.yaw = s.bird.yaw || 0; pose.pitch = s.bird.pitch || 0; pose.roll = s.bird.roll || 0; pose.speed = s.bird.speed === undefined ? 45 : s.bird.speed; BIRD.show(true); }
        if (s.cam) { cam.p.set(...s.cam); lookQ(cam.p, V(...s.look), cam.q); camera.position.copy(cam.p); camera.quaternion.copy(cam.q); camera.updateMatrixWorld(); }
        now = at; W.animated.forEach((f) => f(at, 1 / 30)); updateLens(0); if (BIRD.group.visible) BIRD.update(1 / 30, cam.p);
        W.shaderTime(at, true); W.updateDust(at, cam.p); updateLabels(); W.renderFrame(at);
      },
    };
    return;
  }

  fontsReady.then(() => setTimeout(() => {
    build();
    const i = fromHash(); if (i >= 0) begin(i, false, false);
    let last = performance.now(), t = 0;
    (function loop(ts) {
      const raw = Math.max(0, (ts - last) / 1000), dt = Math.min(0.05, raw); last = ts;
      if (!document.hidden) { t += dt; adapt(raw); tick(t, dt); }
      requestAnimationFrame(loop);
    })(last);
  }, 30));
})();
