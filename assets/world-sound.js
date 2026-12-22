// Mundo 3D: el sonido. Todo se genera en el navegador (Web Audio), sin
// archivos: viento, agua, grillos, las notas de cada acción y una música que
// crece con el valle. Cada lugar despierto añade su voz: con uno se oye un
// bajo suelto; con los diez, la pieza entera. Apagado por defecto: no se crea
// nada hasta pulsar «Sonido» (o la tecla M).
// Lo usa world-play.js a través de window.VALLE.SOUND.
(function () {
  'use strict';
  const W = window.VALLE;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!W || !AC) return;
  const { clamp, sstep, height, riverDist } = W;

  let ctx = null, master, windF, windG, waterG, crickG, musicG, bellIn, on = false, nextChirp = 0, offTimer = 0;
  let nextStep = 0, stepN = 0;
  const layers = new Array(10).fill(0); // volumen al que tiende cada voz (0 o 1)
  const level = new Array(10).fill(0);

  // Ruido en bucle; con «brown», más grave (viento). El final se funde con el
  // principio para que el bucle no haga clic.
  function noise(seconds, brown) {
    const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    const f = Math.floor(ctx.sampleRate * 0.25);
    for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; }
    return b;
  }
  const loop = (buf) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; if (to) b.connect(to); return b; };
  let whiteBuf = null;

  function init(context) {
    ctx = context || new AC();
    master = gain(0);
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    // Viento
    windG = gain(0, master); windF = filter('lowpass', 420, 0.8, windG);
    loop(noise(7, true)).connect(windF);
    // Agua
    whiteBuf = noise(5, false);
    waterG = gain(0, master);
    loop(whiteBuf).connect(filter('bandpass', 1500, 0.5, filter('lowpass', 3200, 0, waterG)));
    crickG = gain(0, master);
    // Campanas y música, con un eco suave y ancho
    bellIn = gain(1, master); musicG = gain(0.9, master);
    const dl = ctx.createDelay(1), fb = gain(0.36), dlf = filter('lowpass', 2100);
    dl.delayTime.value = 0.395;
    bellIn.connect(dl); musicG.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(gain(0.5, master));
  }
  const ramp = (param, v, tc) => param.setTargetAtTime(v, ctx.currentTime, tc);
  function pan(node, x) {
    if (!ctx.createStereoPanner) return node;
    const p = ctx.createStereoPanner(); p.pan.value = clamp(x, -1, 1); node.connect(p); return p;
  }
  // Una nota: ataque corto y caída exponencial.
  function note(f, t, dur, vol, type, to, x, attack) {
    if (vol < 0.0005) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), a = attack || 0.008;
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    o.connect(g); (x ? pan(g, x) : g).connect(to || bellIn);
    o.start(t); o.stop(t + a + dur + 0.05);
  }
  function hiss(t, dur, vol, freq, to) {
    if (vol < 0.0005) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = whiteBuf;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(filter('bandpass', freq, 1.2, g)); g.connect(to || musicG); s.start(t, Math.random() * 4); s.stop(t + dur + 0.02);
  }
  function chirp(at, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 4300 + Math.random() * 600; g.gain.value = 0;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) { const t0 = at + k * 0.045; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.006); g.gain.linearRampToValueAtTime(0, t0 + 0.022); }
    o.connect(g); pan(g, Math.random() * 1.6 - 0.8).connect(crickG);
    o.start(at); o.stop(at + n * 0.045 + 0.05);
  }

  // ---- LA MÚSICA ----
  // Pentatónica de re mayor sobre cuatro acordes (re, si menor, sol, la).
  const hz = (semi) => 146.83 * Math.pow(2, semi / 12); // desde re3
  const PENTA = [0, 2, 4, 7, 9];
  const deg = (d) => hz(PENTA[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5));
  const ROOT = [0, -3, -7, -5], CHORD = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
  const BEAT = 60 / 76 / 2; // una corchea
  function playStep(n, t) {
    const bar = Math.floor(n / 8) % 4, s = n % 8, ch = CHORD[bar], r = ROOT[bar], v = level, to = musicG;
    // 1 · el mirador: un bajo redondo
    if (s === 0) note(hz(r - 12), t, 2.6, 0.085 * v[0], 'sine', to, 0, 0.03);
    // 2 · el río: corcheas que fluyen
    note(hz(ch[[0, 1, 2, 1, 0, 2, 1, 2][s]] + 12), t, 0.5, 0.016 * v[1] * (s % 2 ? 0.7 : 1), 'triangle', to, Math.sin(n * 0.4) * 0.5);
    // 3 · las torres: una marimba a contratiempo
    if (s === 1 || s === 4 || s === 6) note(hz(ch[(s + bar) % 3] + 24), t, 0.38, 0.022 * v[2], 'sine', to, 0.35);
    // 4 · las nueve agujas: un motivo que se repite cada nueve corcheas
    if ([0, 2, 5, 7].includes(n % 9)) note(deg(10 + (n % 9)), t, 0.6, 0.012 * v[3], 'sine', to, -0.45);
    // 5 · la bóveda: el tictac del proceso
    if (s % 2 === 0) hiss(t, 0.05, 0.03 * v[4] * (s ? 0.6 : 1), 6200);
    // 6 · la escalinata: cuatro notas que suben
    if (s === 2) note(deg(5 + bar * 2), t, 1.5, 0.03 * v[5], 'triangle', to, 0.2, 0.04);
    // 7 · las puertas: el acorde abierto
    if (s === 0) ch.forEach((c, i) => note(hz(c), t, 2.9, 0.021 * v[6], 'sine', to, (i - 1) * 0.6, 0.6));
    // 8 · los cristales: destellos al azar
    if (Math.random() < 0.3) note(deg(15 + Math.floor(Math.random() * 6)), t + Math.random() * 0.1, 1.4, 0.009 * v[7], 'sine', to, Math.random() * 1.6 - 0.8);
    // 9 · el círculo: un pulso de cuatro tiempos
    if (s % 2 === 0) note(s === 0 ? 62 : 55, t, 0.22, 0.075 * v[8] * (s === 0 ? 1 : 0.55), 'sine', to);
    // 10 · el faro: una voz larga que lo cierra
    if (s === 0 && bar % 2 === 0) note(deg(bar === 0 ? 7 : 8), t, 4.6, 0.032 * v[9], 'triangle', to, -0.15, 0.9);
  }

  W.SOUND = {
    get on() { return on; },
    // Para pruebas: genera el sonido en un contexto propio (fuera de línea).
    test(context, seconds, vals) { init(context); master.gain.value = 1; vals.forEach((v, i) => { level[i] = v; }); for (let i = 0; i * BEAT < seconds; i++) playStep(i, i * BEAT); },
    toggle(want) {
      on = want === undefined ? !on : !!want;
      if (on) {
        clearTimeout(offTimer);
        if (!ctx) init();
        if (ctx.state !== 'running') ctx.resume();
        ramp(master.gain, 1.05, 0.6);
        nextChirp = ctx.currentTime + 0.5; nextStep = ctx.currentTime + 0.3;
      } else if (ctx) {
        ramp(master.gain, 0, 0.2);
        offTimer = setTimeout(() => { if (!on) ctx.suspend(); }, 1200);
      }
      return on;
    },
    // Pestaña oculta: silencio sin perder el estado
    pause(hidden) { if (ctx && on) { if (hidden) ctx.suspend(); else ctx.resume(); } },
    layer(i, v) { layers[i] = v; },
    // Una nota de la escala, para todo lo que se toca (d: grado de la escala)
    ping(d, vol, x) { if (on && ctx) { const t = ctx.currentTime + 0.01, f = deg(d); note(f, t, 1.3, 0.07 * (vol || 1), 'sine', bellIn, x); note(f * 2.76, t, 0.5, 0.018 * (vol || 1), 'sine', bellIn, x); } },
    thud() { if (on && ctx) { const t = ctx.currentTime + 0.01; note(82, t, 0.25, 0.2, 'sine', master); note(61, t + 0.05, 0.3, 0.14, 'sine', master); } },
    flap(v) { if (on && ctx) hiss(ctx.currentTime, 0.12, 0.012 * v, 700, master); },
    // La ola de luz: un acorde que se abre hacia arriba
    wave(i) {
      if (!on || !ctx) return;
      const t = ctx.currentTime + 0.02;
      [0, 2, 4, 5, 7, 9, 10].forEach((d, k) => note(deg(d + 5 + (i % 3)), t + k * 0.075, 3 - k * 0.2, 0.05, k % 2 ? 'triangle' : 'sine', bellIn, (k - 3) * 0.2, 0.02));
      note(hz(-12), t, 3.5, 0.16, 'sine', bellIn, 0, 0.05);
      const s = ctx.createBufferSource(), g = gain(0, bellIn), f = filter('bandpass', 300, 0.7, g); s.buffer = whiteBuf; s.connect(f);
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(4200, t + 2.2);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 0.7); g.gain.linearRampToValueAtTime(0, t + 2.6);
      s.start(t); s.stop(t + 2.8);
    },
    update(pos, dark, speed, dt, elapsed) {
      if (!on || !ctx || ctx.state !== 'running') return;
      const ground = Math.max(height(pos.x, pos.z), 0), alt = pos.y - ground, fast = clamp(speed / 110, 0, 1);
      ramp(windG.gain, 0.035 + 0.1 * sstep(40, 260, pos.y) + 0.13 * fast, 0.25);
      ramp(windF.frequency, 240 + 420 * sstep(40, 260, pos.y) + 700 * fast + Math.sin(elapsed * 0.17) * 110, 0.3);
      const nearWater = Math.max(1 - sstep(8, 70, riverDist(pos.x, pos.z)), sstep(300, 370, pos.z), 1 - sstep(40, 110, Math.hypot(pos.x + 40, pos.z + 30)));
      ramp(waterG.gain, 0.045 * nearWater * (1 - sstep(25, 140, alt)), 0.6);
      ramp(crickG.gain, sstep(0.4, 0.9, dark) * (1 - sstep(30, 160, alt)), 1);
      while (dark > 0.4 && nextChirp < ctx.currentTime + 0.3) { chirp(nextChirp, 0.04); nextChirp += 0.25 + Math.random() * 1.2; }
      if (nextChirp < ctx.currentTime) nextChirp = ctx.currentTime + 0.3;
      for (let i = 0; i < 10; i++) level[i] += (layers[i] - level[i]) * (1 - Math.exp(-dt * 0.6));
      if (nextStep < ctx.currentTime - 0.2) nextStep = ctx.currentTime + 0.05;
      while (nextStep < ctx.currentTime + 0.25) { playStep(stepN++, nextStep); nextStep += BEAT; }
    },
  };
})();
