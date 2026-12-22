// El recorrido de la portada: un valle dibujado en tiempo real (WebGL, sin
// librerías) y un río de partículas que, al bajar, se reorganiza en los
// cuatro pasos del trabajo: origen, integración, modelo y decisión.
//
// Es decorativo: el texto de los cuatro pasos está en el HTML. Sin WebGL o
// sin JavaScript se ve la imagen fija del valle (CSS). Con movimiento
// reducido se pinta un único fotograma por paso, sin animación.
//
// Cómo está montado:
//  - VALLEY_FS pinta el cielo, el sol o la luna, las laderas y el río en un
//    solo rectángulo. uNight pasa de atardecer (0) a noche (1) con el tema.
//  - POINTS_VS coloca cada partícula en cinco sitios (río, tablas, carriles,
//    cubo y gráfico) y mezcla los dos que toquen según el scroll (uStage).
(function initJourney() {
  const root = document.getElementById('journey');
  const canvas = document.getElementById('journeyCanvas');
  if (!root || !canvas) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const small = window.matchMedia('(max-width: 860px)');
  // ?capture: fotogramas deterministas para hacer capturas (como en el 3D).
  const capture = /[?&]capture\b/.test(location.search);

  // Si el navegador tendría que dibujar con el procesador (sin tarjeta
  // gráfica), se queda la imagen: se ve igual de bien y no gasta batería.
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !capture });
  if (!gl) return;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  if (!capture && /swiftshader|llvmpipe|software|basic render/i.test(renderer)) return;
  root.classList.add('has-canvas');            // los pasos reservan ya su sitio

  // El curso del río, igual en los dos programas: d va de 0 (horizonte) a 1
  // (borde inferior de la pantalla).
  const RIVER = `
    uniform float uHor, uSun, uEnd;
    float riverX(float d) {
      return mix(uSun, uEnd, d) + 0.34 * d * sin(1.55 / (d + 0.13) + 0.35);
    }
    float riverW(float d) { return 0.0016 + 0.115 * pow(d, 1.35); }
  `;

  const VALLEY_FS = `
    precision highp float;
    uniform vec2 uRes, uPtr;
    uniform float uT, uNight, uDrop, uFade;
    ${RIVER}
    float hash(float n) { return fract(sin(n) * 43758.5453); }
    float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash(i), hash(i + 1.), f); }
    float n2(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm1(float x) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n1(x); x = x * 2.07 + 17.1; a *= .48; } return s; }
    float fbm2(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 9.7; a *= .5; } return s; }

    void main() {
      vec2 p = gl_FragCoord.xy / uRes.y;
      p.x -= .5 * uRes.x / uRes.y;
      vec2 par = uPtr * vec2(.012, .006);
      float hor = uHor + uDrop * .10;
      vec2 sun = vec2(uSun, hor + .030) - par * .4;
      float up = max(p.y - hor, 0.);
      float r = length((p - sun) * vec2(1., 1.12));

      // Cielo
      vec3 dTop = vec3(.034, .030, .046), dMid = vec3(.130, .066, .052), dLow = vec3(.56, .285, .085), dHot = vec3(1., .72, .32);
      vec3 nTop = vec3(.010, .014, .034), nMid = vec3(.028, .042, .098), nLow = vec3(.118, .165, .305), nHot = vec3(.62, .70, .92);
      vec3 top = mix(dTop, nTop, uNight), mid = mix(dMid, nMid, uNight), low = mix(dLow, nLow, uNight), hot = mix(dHot, nHot, uNight);
      float h = up / (1. - hor);
      vec3 col = mix(low, mid, smoothstep(0., .34, h));
      col = mix(col, top, smoothstep(.2, .85, h));
      float side = exp(-abs(p.x - sun.x) * 1.5);
      col *= mix(.50, 1., mix(side, 1., smoothstep(.1, .5, h)));

      // Nubes altas, alargadas, encendidas por debajo
      float cl = fbm2(vec2(p.x * 1.7 + uT * .004, p.y * 9.) + 3.);
      cl = smoothstep(.5, .86, cl) * smoothstep(.02, .1, up) * (1. - smoothstep(.22, .46, up));
      col += cl * hot * mix(.24, .07, uNight) * (.25 + side);

      // Estrellas: pocas al atardecer, el cielo entero de noche
      vec2 g = p * 70.; vec2 id = floor(g); float s = hash2(id);
      vec2 o = vec2(hash2(id + 3.1), hash2(id + 7.7)) * .8 + .1;
      float st = smoothstep(.075, .0, length(fract(g) - o)) * step(mix(.965, .86, uNight), s);
      st *= .55 + .45 * sin(uT * (.6 + s * 2.) + s * 60.);
      col += st * smoothstep(.12, .5, up) * mix(vec3(.75, .68, .55), vec3(.85, .9, 1.), uNight) * (.35 + .65 * hash2(id + 1.7));

      // Sol (o luna), resplandor y rayos
      float disc = smoothstep(.0625, .0600, r);
      col += hot * (.55 * exp(-r * 5.2) + .5 * exp(-r * 15.)) * mix(1., .52, uNight);
      float ang = atan(p.y - sun.y, p.x - sun.x);
      float rays = smoothstep(.34, 1.05, fbm1(ang * 3.6 + uT * .02) + .16 * n1(ang * 13. - uT * .03));
      col += hot * rays * exp(-r * 2.7) * .17 * (1. - .75 * uNight);
      vec3 face = mix(vec3(1., .66, .26), vec3(1., .93, .72), smoothstep(-.045, .05, p.y - sun.y));
      col = mix(col, mix(face, vec3(.93, .95, 1.) * (.84 + .18 * fbm2(p * 44.)), uNight), disc);
      col += hot * exp(-up * 26.) * side * mix(.30, .10, uNight);

      // Suelo del valle
      float d = clamp((hor - p.y) / hor, 0., 1.);
      vec3 ink = mix(vec3(.040, .036, .044), vec3(.022, .026, .046), uNight);
      vec3 haze = mix(vec3(.47, .29, .10), vec3(.13, .175, .32), uNight);
      if (p.y < hor) {
        float gl0 = exp(-abs(p.x - riverX(d)) * mix(16., 3.2, d));
        col = mix(haze * (.45 + .75 * side), ink * 1.1, smoothstep(0., .42, d)) + hot * gl0 * mix(.30, .055, sqrt(d)) * mix(1., .5, uNight);
      }

      // Río
      if (p.y < hor) {
        float x = p.x - riverX(d), w = riverW(d);
        float m = smoothstep(w, w * .72, abs(x));
        float sh = n2(vec2(x / (w + .002) * 2.6, 9. / (d + .06) - uT * 1.1));
        float sp = pow(n2(vec2(x / (w + .002) * 7., 34. / (d + .07) - uT * 2.6)), 4.);
        vec3 wat = mix(mix(vec3(1., .86, .52), vec3(.80, .53, .10), sqrt(d)), mix(vec3(.84, .89, 1.), vec3(.30, .35, .52), sqrt(d)), uNight);
        wat *= mix(1.1, .38, smoothstep(.0, .95, d)) * (.62 + .55 * sh) ;
        wat += hot * sp * .9;
        col = mix(col, wat, m);
        col += hot * smoothstep(w * 3.2, w, abs(x)) * (1. - m) * .10;
      }

      // Laderas: del horizonte hacia quien mira. Cada una deja un hueco por
      // donde pasa el río, y las de un lado tapan a las del otro.
      for (int i = 0; i < 9; i++) {
        float f = float(i) / 8.;
        float di = i == 0 ? .0 : pow(f, 1.9) * .97 + .012;
        float base = hor * (1. - di) + uDrop * di * .55;
        float sc = mix(.10, 1., pow(f, 1.25));
        float cx = riverX(di);
        float xx = p.x - par.x * sc * 3.;
        float side1 = mod(float(i), 2.) < .5 ? 1. : -1.;
        float lx = (xx - cx) * side1;                      // >0: la ladera de este lado
        float gap = riverW(di) * 1.15 + .012;
        float rise = smoothstep(gap, gap + mix(.42, .86, f), lx) + .55 * smoothstep(gap + .06, gap + mix(.55, 1.25, f), -lx);
        float nse = fbm1(xx * mix(6.5, 1.9, f) + float(i) * 7.31);
        float hh = base + rise * mix(.105, .30, f) * (.35 + 1.05 * nse) - (1. - smoothstep(0., .05, rise)) * .03;
        float q = hh - p.y;
        float px = 1.2 / uRes.y;
        // La ladera acaba en el suelo: por debajo de su pie se ve el fondo
        // del valle, con el río.
        float foot = base - .012 - rise * mix(.05, .42, f);
        float a = smoothstep(-px, px, q) * smoothstep(foot - .004 - .05 * f, foot + .05 * f, p.y) * smoothstep(.0, .05, rise);
        if (a > 0.) {
          float near = exp(-abs(p.x - sun.x) * mix(3.2, 1.5, f));
          vec3 body = mix(haze * mix(.8, .55, uNight), ink, pow(f, .42));
          body *= mix(1., .62, smoothstep(0., .22, q));
          // Curvas de nivel: el terreno se lee como una serie de datos
          float lv = q / mix(.0105, .034, f);
          float iso = smoothstep(.93, 1., abs(fract(lv + .5) * 2. - 1.));
          body += hot * iso * mix(.20, .085, f) * exp(-q * mix(16., 5.5, f)) * (.25 + near) * mix(1., .6, uNight);
          // Filo encendido por el sol
          float rim = exp(-q * mix(900., 420., f));
          body += hot * rim * (.06 + .95 * near * near) * mix(1., .4, f) * mix(1., .75, uNight);
          // Bruma al pie de cada ladera
          float mist = smoothstep(base + .05, base - .02, p.y) * (1. - f) * (1. - f);
          body += haze * mist * .42 * (.5 + near);
          col = mix(col, body, a);
        }
      }

      // Oscurecer al bajar hacia el recorrido, viñeta y grano
      col = mix(col, vec3(.039, .039, .059), uFade);
      vec2 v = gl_FragCoord.xy / uRes;
      col *= mix(1., .80 + .20 * smoothstep(0., .5, v.x * (1. - v.x) * 4.), 1. - uFade);
      col += (hash2(gl_FragCoord.xy + fract(uT) * 91.) - .5) * .018 * (1. - uFade);
      gl_FragColor = vec4(col, 1.);
    }
  `;

  const POINTS_VS = `
    precision highp float;
    attribute vec4 aRnd;
    attribute vec3 aSheet, aLane, aCube, aBar;
    uniform vec2 uRes, uOff, uPtr;
    uniform float uT, uStage, uScale, uDpr, uNight, uDrop;
    ${RIVER}
    varying vec4 vCol;

    vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
    vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
    // De coordenadas de la figura a (x, y) de pantalla con el alto = 1; z = tamaño
    vec3 proj(vec3 p) { float k = 3.4 / (3.4 - p.z); return vec3(uOff + p.xy * k * uScale, k); }

    void main() {
      vec3 A = vec3(0.), B = vec3(0.);     // x, y, tamaño
      vec4 ca = vec4(0.), cb = vec4(0.);
      float k0 = floor(uStage), f = uStage - k0;
      float f1 = clamp(f * 1.7 - aRnd.w * .7, 0., 1.); f1 = f1 * f1 * (3. - 2. * f1);
      vec3 gold = vec3(.95, .74, .24), pale = vec3(1., .93, .74), deep = vec3(.62, .43, .09);

      for (int i = 0; i < 2; i++) {
        float k = k0 + float(i);
        vec3 q; vec4 c;
        if (k < .5) {                                      // 0 · el río
          float t = fract(aRnd.x + uT * (.016 + .02 * aRnd.y));
          float d = pow(t, 1.75);
          float hor = uHor + uDrop * .10;
          float off = (aRnd.z + aRnd.y + aRnd.w - 1.5) * .95;
          q = vec3(riverX(d) + off * riverW(d), hor * (1. - d) , .30 + 1.5 * d);
          q.y += .004 * sin(uT * 1.3 + aRnd.w * 40.) * d + uDrop * d * .25;
          float a = smoothstep(0., .08, t) * (.35 + .65 * aRnd.w);
          if (aRnd.y > .955) {                             // motas que flotan sobre el valle
            q = vec3((aRnd.x - .5) * uRes.x / uRes.y, uHor * (.25 + 1.5 * aRnd.z) + .02 * sin(uT * .4 + aRnd.w * 30.), .7);
            q.x += .03 * sin(uT * .16 + aRnd.w * 20.);
            a = .55 * (.5 + .5 * sin(uT * .8 + aRnd.x * 90.));
          }
          c = vec4(mix(gold, pale, aRnd.z), a * .8);
        } else if (k < 1.5) {                              // 1 · tablas sueltas, cada una a su aire
          vec3 p = aSheet;
          float id = floor(aRnd.x * 5.);
          p.y += .035 * sin(uT * .5 + id * 1.9);
          p = rotX(rotY(p, .10 * sin(uT * .22) + uPtr.x * .22), uPtr.y * -.14);
          q = proj(p); q.z *= 1.45;
          c = vec4(mix(deep, pale, .25 + .65 * aRnd.z), .55 + .45 * step(.35, aRnd.y));
        } else if (k < 2.5) {                              // 2 · carriles: entra desorden, sale orden
          float t = fract(aLane.x + uT * .045);
          float x = mix(-1.35, 1.35, t);
          float g = smoothstep(-.62, .02, x);
          float ys = aLane.y + .10 * sin(x * 5. + aRnd.x * 40. + uT * .4);
          float y = mix(ys, aLane.z, g);
          float rej = step(.955, aRnd.y) * smoothstep(.0, .1, x);
          y -= rej * pow(max(x, 0.), 2.) * 2.6;
          vec3 p = vec3(x, y, mix((aRnd.z - .5) * 1.1, 0., g));
          p = rotX(rotY(p, -.30 + uPtr.x * .16), .10 - uPtr.y * .10);
          q = proj(p); q.z *= mix(1.35, 1.6, g);
          float a = smoothstep(0., .07, t) * smoothstep(1., .9, t);
          c = vec4(mix(mix(deep, gold, aRnd.z), pale, g * .55), a * mix(.7, 1., g));
          c = mix(c, vec4(.86, .36, .20, a * (1. - smoothstep(.2, .85, x))), rej);
        } else if (k < 3.5) {                              // 3 · el cubo, con un corte que se adelanta
          float ph = uT * .16, ax = mod(floor(ph), 3.), sl = fract(ph);
          float n = floor(sl * 10.) / 9. * 2. - 1.;
          float co = ax < .5 ? aCube.x : (ax < 1.5 ? aCube.y : aCube.z);
          float on = 1. - smoothstep(.09, .13, abs(co / .74 - n));
          vec3 p = aCube;
          p = rotX(rotY(p, .62 + .16 * sin(uT * .13) + uPtr.x * .5), .44 - uPtr.y * .3);
          q = proj(p); q.z *= mix(1.15, 2.1, on);
          float edge = step(.72, max(max(min(abs(aCube.x), abs(aCube.y)), min(abs(aCube.y), abs(aCube.z))), min(abs(aCube.x), abs(aCube.z))));
          c = vec4(mix(mix(deep, gold, .35 + .3 * p.z), pale, max(on, edge * .6)), mix(.40, 1., max(on, edge * .7)));
        } else {                                           // 4 · real, forecast y presupuesto
          vec3 p = vec3(aBar.xy, 0.);
          p = rotX(rotY(p, -.16 + uPtr.x * .16), .06 - uPtr.y * .08);
          q = proj(p);
          float fc = step(.5, aBar.z) * step(aBar.z, 1.5), bg = step(1.5, aBar.z);
          c = vec4(mix(gold, pale, bg), mix(mix(1., .42, fc), 1., bg));
          q.z *= mix(1.65, 1.9, bg);
          c.a *= mix(1., .8 + .2 * sin(uT * 1.6 - aBar.x * 7.), fc);
        }
        if (i == 0) { A = q; ca = c; } else { B = q; cb = c; }
      }

      vec3 q = mix(A, B, f1);
      float arc = sin(f1 * 3.14159);
      float an = aRnd.x * 6.283 + aRnd.z * 9.;
      q.xy += arc * vec2(cos(an), sin(an)) * (.03 + .13 * aRnd.y);
      vCol = mix(ca, cb, f1);
      vCol.a *= 1. - .35 * arc;
      vec2 ndc = vec2(q.x * uRes.y / uRes.x * 2., q.y * 2. - 1.);
      gl_Position = vec4(ndc, 0., 1.);
      gl_PointSize = max(1.2, q.z * (1.25 + 1.5 * aRnd.w * aRnd.w) * uRes.y / 760.);
    }
  `;

  const POINTS_FS = `
    precision mediump float;
    varying vec4 vCol;
    void main() {
      float r = length(gl_PointCoord - .5) * 2.;
      float a = smoothstep(1., .35, r) * vCol.a;
      gl_FragColor = vec4(vCol.rgb * a, a);
    }
  `;

  function program(vs, fs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program');
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  // ---- LAS FIGURAS ----
  // Números al azar con semilla: la figura es siempre la misma.
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  function buildPoints(count) {
    const a = { rnd: new Float32Array(count * 4), sheet: new Float32Array(count * 3), lane: new Float32Array(count * 3), cube: new Float32Array(count * 3), bar: new Float32Array(count * 3) };

    // Tablas: cinco hojas inclinadas; cada una, filas con cinco celdas de
    // longitud desigual, como una exportación sin tratar.
    const sheets = [
      { c: [-0.66, 0.60, -0.35], ry: 0.55, rx: -0.10, w: 1.00, h: 0.78 },
      { c: [0.52, 0.74, -0.80], ry: -0.40, rx: 0.12, w: 1.10, h: 0.70 },
      { c: [0.72, -0.08, 0.15], ry: -0.62, rx: -0.08, w: 0.98, h: 0.80 },
      { c: [-0.44, -0.34, 0.35], ry: 0.34, rx: 0.16, w: 1.06, h: 0.72 },
      { c: [0.36, -0.86, -0.45], ry: -0.12, rx: 0.30, w: 1.00, h: 0.52 }
    ];
    const cellLen = [];
    for (let i = 0; i < 5 * 18 * 5; i++) cellLen.push(rnd() < 0.12 ? 0.06 : 0.3 + 0.55 * rnd());

    // Presupuesto y forecast de ejemplo: solo dibujan la silueta de un gráfico.
    const bars = [0.50, 0.46, 0.58, 0.55, 0.66, 0.62, 0.70, 0.66, 0.78, 0.84, 0.88, 0.98];
    const plan = [0.46, 0.50, 0.53, 0.58, 0.61, 0.65, 0.69, 0.73, 0.76, 0.80, 0.83, 0.87];
    const total = bars.reduce((s, v) => s + v, 0);
    const budgetFrom = Math.floor(count * 0.92);

    const side = Math.floor(Math.cbrt(count));
    for (let i = 0; i < count; i++) {
      const r = [rnd(), rnd(), rnd(), rnd()];
      a.rnd.set(r, i * 4);

      const si = Math.floor(r[0] * 5), s = sheets[si];
      const row = Math.floor(rnd() * 18), cell = Math.floor(rnd() * 5);
      const len = cellLen[(si * 18 + row) * 5 + cell];
      let x = ((cell + 0.06 + len * rnd() * 0.92) / 5 - 0.5) * s.w;
      let y = (0.5 - (row + 0.5) / 18) * s.h + (rnd() - 0.5) * 0.006;
      let z = 0;
      const cy = Math.cos(s.ry), sy = Math.sin(s.ry), cx = Math.cos(s.rx), sx = Math.sin(s.rx);
      const y1 = cx * y - sx * z, z1 = sx * y + cx * z;
      a.sheet.set([cy * x + sy * z1 + s.c[0], y1 + s.c[1], cy * z1 - sy * x + s.c[2]], i * 3);

      // Carriles: nueve salidas ordenadas, en registros alineados.
      const lane = Math.floor(rnd() * 9);
      const slot = (Math.floor(rnd() * 26) + 0.62 * rnd()) / 26;
      a.lane.set([slot, (rnd() - 0.5) * 1.9, (lane - 4) * 0.155 + (rnd() - 0.5) * 0.028], i * 3);

      const ix = i % side, iy = Math.floor(i / side) % side, iz = Math.floor(i / side / side) % side;
      a.cube.set([(ix / (side - 1) - 0.5) * 1.48, (iy / (side - 1) - 0.5) * 1.48, (iz / (side - 1) - 0.5) * 1.48], i * 3);

      if (i < budgetFrom) {
        let v = rnd() * total, m = 0;
        while (v > bars[m]) { v -= bars[m]; m++; }
        const col = Math.floor(rnd() * 9), h = Math.floor(rnd() * bars[m] * 58) / 58;
        a.bar.set([(m - 5.5) * 0.196 + (col - 4) * 0.0165, -0.72 + h * 1.5, m < 7 ? 0 : 1], i * 3);
      } else {
        const t = rnd() * 11, m = Math.min(10, Math.floor(t)), v = plan[m] + (plan[m + 1] - plan[m]) * (t - m);
        a.bar.set([(t - 5.5) * 0.196, -0.72 + (v + 0.05) * 1.5 + (rnd() - 0.5) * 0.008, 2], i * 3);
      }
    }
    return a;
  }

  function start() {
    let valley, points, quad, COUNT;
    const buffers = {};
    try {
      valley = program('attribute vec2 aP; void main() { gl_Position = vec4(aP, 0., 1.); }', VALLEY_FS);
      points = program(POINTS_VS, POINTS_FS);
    } catch (e) {
      root.classList.remove('has-canvas');      // se queda la imagen fija
      return;
    }
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    COUNT = small.matches ? 5832 : 10648;       // cubos exactos: 18³ y 22³
    const data = buildPoints(COUNT);
    [['aRnd', data.rnd, 4], ['aSheet', data.sheet, 3], ['aLane', data.lane, 3], ['aCube', data.cube, 3], ['aBar', data.bar, 3]].forEach(([name, arr, size]) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      buffers[name] = { b, size };
    });
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE);

    // ---- MEDIDAS ----
    const steps = [...root.querySelectorAll('.journey-step')];
    const labels = [...root.querySelectorAll('.journey-label')].map(el => ({ el, stage: +el.dataset.stage, p: el.dataset.at.split(',').map(Number) }));
    let W = 1, H = 1, dpr = 1, quality = 1, marks = [], layout = {};

    function measure() {
      W = canvas.clientWidth; H = canvas.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, small.matches ? 1.5 : 1.6) * quality;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      const top = root.getBoundingClientRect().top + window.scrollY;
      marks = [top].concat(steps.map(s => {
        const r = s.getBoundingClientRect();
        return r.top + window.scrollY + r.height / 2 - window.innerHeight / 2;
      }));
      labels.forEach(l => { l.w = l.el.offsetWidth; });
      const asp = W / H, phone = asp < 0.95;
      layout = phone
        ? { hor: 0.555, sun: 0.27 * asp, end: 0.12 * asp, off: [0, 0.605], scale: Math.min(0.2, asp * 0.35) }
        : { hor: asp > 1.85 ? 0.25 : 0.285, sun: 0.355 * asp, end: 0.20 * asp, off: [0.235 * asp, 0.455], scale: Math.min(0.345, asp * 0.195) };
    }

    // ---- ESTADO ----
    // Etapa según el scroll: 0 en la portada y 1–4 con cada paso centrado. Se
    // mantiene quieta un rato alrededor de cada paso para que se pueda leer.
    function stageAt(y) {
      if (y <= marks[0]) return 0;
      for (let i = 1; i < marks.length; i++) {
        if (y < marks[i]) {
          const t = (y - marks[i - 1]) / (marks[i] - marks[i - 1]);
          const k = Math.min(Math.max((t - 0.16) / 0.66, 0), 1);
          return i - 1 + (reduce.matches ? Math.round(t) : k);
        }
      }
      return marks.length - 1;
    }

    const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';
    let night = isDark() ? 1 : 0, ptr = [0, 0], ptrTo = [0, 0], time = 0, last = 0, raf = 0, visible = true;
    let stage = 0, slow = 0, frames = 0;

    function draw(t, st, nt) {
      const drop = Math.min(Math.max((window.scrollY - marks[0]) / Math.max(1, H), 0), 1);
      const dropE = drop * drop * (3 - 2 * drop);
      const fade = Math.min(1, Math.max(0, (drop - 0.25) / 0.6));
      gl.viewport(0, 0, canvas.width, canvas.height);

      if (fade >= 1) {
        gl.clearColor(0.039, 0.039, 0.059, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      } else {
        gl.useProgram(valley.p);
        gl.disable(gl.BLEND);
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.enableVertexAttribArray(0);
        const loc = gl.getAttribLocation(valley.p, 'aP');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const u = valley.u;
        gl.uniform2f(u.uRes, canvas.width, canvas.height);
        gl.uniform2f(u.uPtr, ptr[0], ptr[1]);
        gl.uniform1f(u.uT, t);
        gl.uniform1f(u.uNight, nt);
        gl.uniform1f(u.uDrop, dropE);
        gl.uniform1f(u.uFade, fade);
        gl.uniform1f(u.uHor, layout.hor);
        gl.uniform1f(u.uSun, layout.sun);
        gl.uniform1f(u.uEnd, layout.end);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.useProgram(points.p);
      gl.enable(gl.BLEND);
      Object.keys(buffers).forEach(name => {
        const loc = gl.getAttribLocation(points.p, name);
        if (loc < 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[name].b);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, buffers[name].size, gl.FLOAT, false, 0, 0);
      });
      const u = points.u;
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      gl.uniform2f(u.uOff, layout.off[0], layout.off[1]);
      gl.uniform2f(u.uPtr, ptr[0], ptr[1]);
      gl.uniform1f(u.uT, t);
      gl.uniform1f(u.uStage, Math.min(st, 3.9999));
      gl.uniform1f(u.uScale, layout.scale);
      gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uDrop, dropE);
      gl.uniform1f(u.uHor, layout.hor);
      gl.uniform1f(u.uSun, layout.sun);
      gl.uniform1f(u.uEnd, layout.end);
      gl.drawArrays(gl.POINTS, 0, COUNT);

      placeLabels(t, st);
    }

    // Rótulos del cubo y del gráfico: texto del HTML colocado sobre la figura
    // con la misma proyección que las partículas.
    function placeLabels(t, st) {
      labels.forEach(l => {
        const a = Math.max(0, 1 - Math.abs(st - l.stage) * 5);
        l.el.style.opacity = a;
        if (a === 0) return;
        const [ry, rx] = l.stage === 3
          ? [0.62 + 0.16 * Math.sin(t * 0.13) + ptr[0] * 0.5, 0.44 - ptr[1] * 0.3]
          : [-0.16 + ptr[0] * 0.16, 0.06 - ptr[1] * 0.08];
        let [x, y, z] = l.p;
        const x1 = Math.cos(ry) * x + Math.sin(ry) * z, z1 = Math.cos(ry) * z - Math.sin(ry) * x;
        const y1 = Math.cos(rx) * y - Math.sin(rx) * z1, z2 = Math.sin(rx) * y + Math.cos(rx) * z1;
        const k = 3.4 / (3.4 - z2);
        const half = l.w / 2 + 12;                              // el rótulo no se sale de la pantalla
        const sx = Math.min(Math.max((layout.off[0] + x1 * k * layout.scale) * H + W / 2, half), W - half);
        const sy = H - (layout.off[1] + y1 * k * layout.scale) * H;
        l.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
      });
    }

    function frame(now) {
      raf = 0;
      if (!visible || document.hidden) return;
      const dt = Math.min((now - last) / 1000 || 0, 0.05);
      // Si el equipo va justo, se bajan píxeles antes que fluidez.
      if (last && now - last > 34) slow++; else slow = Math.max(0, slow - 0.5);
      if (slow > 24 && quality > 0.5) { quality *= 0.75; slow = 0; measure(); }
      last = now;
      time += dt;
      const k = 1 - Math.pow(0.0015, dt);
      stage += (stageAt(window.scrollY) - stage) * (1 - Math.pow(0.0002, dt));
      night += ((isDark() ? 1 : 0) - night) * (1 - Math.pow(0.08, dt));
      ptr[0] += (ptrTo[0] - ptr[0]) * k * 0.6;
      ptr[1] += (ptrTo[1] - ptr[1]) * k * 0.6;
      draw(time, stage, night);
      if (++frames === 2) root.classList.add('is-live');
      raf = requestAnimationFrame(frame);
    }

    function still() {                             // un fotograma, sin bucle
      stage = stageAt(window.scrollY);
      night = isDark() ? 1 : 0;
      draw(12, stage, night);
      root.classList.add('is-live');
    }

    function wake() {
      if (capture) return;
      if (reduce.matches) { still(); return; }
      last = 0;
      if (!raf) raf = requestAnimationFrame(frame);
    }

    measure();
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(root);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('resize', () => { measure(); wake(); }, { passive: true });
    if (document.fonts) document.fonts.ready.then(() => { measure(); wake(); });
    window.addEventListener('scroll', () => { if (reduce.matches && visible) still(); }, { passive: true });
    reduce.addEventListener('change', wake);
    new MutationObserver(() => { if (reduce.matches) still(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (window.matchMedia('(pointer: fine)').matches) {
      window.addEventListener('pointermove', (e) => {
        ptrTo = [e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2];
      }, { passive: true });
    }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); root.classList.remove('is-live', 'has-canvas'); visible = false; });

    if (capture) {
      window.__journey = {
        renderAt(t, opts = {}) {
          measure();
          draw(t, opts.stage === undefined ? stageAt(window.scrollY) : opts.stage, opts.night === undefined ? (isDark() ? 1 : 0) : opts.night);
          gl.finish();
          root.classList.add('is-live');
        }
      };
    }
  }

  // Lo pesado (compilar los programas y colocar las partículas) espera a que
  // la página esté cargada: mientras tanto se ve la imagen del valle.
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  if (capture) start();
  else if (document.readyState === 'complete') idle(start, { timeout: 1500 });
  else window.addEventListener('load', () => idle(start, { timeout: 1500 }), { once: true });
})();
