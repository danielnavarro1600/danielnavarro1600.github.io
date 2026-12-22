// Mundo 3D, "El valle del dato": la trayectoria de la web convertida en un
// paisaje que se vuela. Este archivo construye el valle: terreno, cielo, luz,
// construcciones y revelado de la imagen. Lo que hace el visitante (pilotar el
// pájaro, despertar los lugares, el recorrido y la interfaz) está en
// world-play.js, que se carga después y usa lo que este deja en window.VALLE.
// Aquí no hay textos visibles: salen del JSON #worldData de cada página.
//
// Three.js r149 (build clásica, en assets/vendor/) se carga antes que este
// archivo: así las páginas también funcionan abiertas con doble clic.
//
// Mapa del valle (x hacia el este, z hacia el sur, y hacia arriba):
// el río nace en un portal del acantilado norte, cruza el valle hasta un lago
// con un cubo flotante y desemboca en el mar del sur, donde está el faro.
//
// Cada lugar puede estar dormido o despierto. Sus piezas se mueven con un solo
// número por paso, k (0 = dormido, 1 = despierto): ver PARTS.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const dataEl = $('worldData');
  if (!dataEl) return;
  const DATA = JSON.parse(dataEl.textContent);
  const UI = DATA.ui;
  const params = new URLSearchParams(location.search);
  // Modo de grabación: el tiempo y la cámara los controla un script externo.
  const CAPTURE = params.has('capture');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  // Móviles y pantallas pequeñas: menos árboles, sin sombras, menos píxeles.
  const LITE = coarse || Math.min(window.innerWidth, window.innerHeight) < 600;

  // ---- ENLACES EN LOCAL ----
  // Abierto con doble clic (file://) no hay servidor que añada index.html a
  // las carpetas: se completa la ruta, igual que hace site.js.
  function localHref(href) {
    if (location.protocol !== 'file:' || /^[a-z]+:/i.test(href)) return href;
    const [path, hash] = href.split('#');
    return (path.endsWith('/') ? path + 'index.html' : path) + (hash ? '#' + hash : '');
  }
  document.querySelectorAll('a[data-folder]').forEach(a => a.setAttribute('href', localHref(a.getAttribute('href'))));

  // ---- SIN 3D ----
  // Además de saber si hay WebGL, mira si la tarjeta puede pintar en coma
  // flotante (WebGL2 + EXT_color_buffer_float): es lo que necesita el
  // revelado de la imagen (resplandor y tono de cine). Si no, se dibuja directo.
  let HDR = false;
  function hasWebGL() {
    try {
      const c = document.createElement('canvas');
      if (!window.WebGLRenderingContext) return false;
      const gl2 = c.getContext('webgl2');
      if (gl2) { HDR = !!gl2.getExtension('EXT_color_buffer_float'); const l = gl2.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return true; }
      return !!c.getContext('webgl');
    } catch (e) { return false; }
  }
  if (!window.THREE || !hasWebGL()) {
    $('fallback').hidden = false;
    $('intro').hidden = true;
    document.body.classList.add('no-webgl');
    return;
  }

  document.body.classList.add('loading');
  const T = window.THREE;
  // Colores en sRGB (los de la web) convertidos a lineal para la luz.
  T.ColorManagement.legacyMode = false;

  // Sol bajo, al suroeste: luz dorada rasante y siluetas a contraluz.
  const SUN_DIR = new T.Vector3(-0.62, 0.2, 0.76).normalize();
  // La luna sale al nordeste, a media altura: se ve desde casi todo el valle.
  const MOON_DIR = new T.Vector3(0.5, 0.36, -0.79).normalize();
  // El amanecer: el sol sale del mar, al sureste, junto al faro.
  const DAWN_DIR = new T.Vector3(0.5, 0, 0.86).normalize();

  // ---- LA LUZ DEL VALLE ----
  // Cuatro paletas que se mezclan entre sí: atardecer (day), noche (night),
  // valle dormido (sleep, la hora azul) y amanecer (dawn). Colores en sRGB.
  const PAL = {
    day: {
      zenith: 0x0b0a1c, upper: 0x32213f, toward: 0xf4a556, away: 0x7d6684, sun: 0xffd08a,
      light: 0xffcf92, lightI: 3.4, hemiSky: 0x97a0d8, hemiGround: 0x54402e, hemiI: 1.05,
      fog: 0.0021, fogK: 0.52, fogGlow: 0.28, exposure: 1.06, bloom: 0.5, stars: 0.12, moon: 0, cloud: 0.55,
    },
    night: {
      zenith: 0x02030a, upper: 0x0b1229, toward: 0x3a2418, away: 0x18233f, sun: 0x4a2c18,
      light: 0xb2bfe4, lightI: 1.35, hemiSky: 0x3a4772, hemiGround: 0x14100e, hemiI: 1.0,
      fog: 0.0019, fogK: 0.6, fogGlow: 0.4, exposure: 1.45, bloom: 0.9, stars: 1, moon: 1, cloud: 0.12,
    },
    sleep: {
      zenith: 0x070b1c, upper: 0x1a2647, toward: 0x84707f, away: 0x33426a, sun: 0x8a4e36,
      light: 0xa9bdf0, lightI: 1.5, hemiSky: 0x5a6da6, hemiGround: 0x23232e, hemiI: 1.1,
      fog: 0.0019, fogK: 0.58, fogGlow: 0.3, exposure: 1.32, bloom: 0.75, stars: 0.5, moon: 0.75, cloud: 0.4,
    },
    dawn: {
      zenith: 0x1f4a8c, upper: 0x4f78b4, toward: 0xf08c50, away: 0x9484ae, sun: 0xff9a4a,
      light: 0xffd3a0, lightI: 3.9, hemiSky: 0x9db4e8, hemiGround: 0x64523c, hemiI: 1.0,
      fog: 0.0014, fogK: 0.6, fogGlow: 0.2, exposure: 0.86, bloom: 0.4, stars: 0, moon: 0, cloud: 1,
    },
  };
  const MODES = Object.keys(PAL);
  // Los mismos valores, ya convertidos (Color lineal o número) para mezclar.
  const PALC = {};
  MODES.forEach((k) => {
    PALC[k] = {};
    Object.entries(PAL[k]).forEach(([n, v]) => { PALC[k][n] = Number.isInteger(v) && v > 255 ? new T.Color(v) : v; });
  });

  // La bruma del horizonte, en GLSL: la usan el cielo y la niebla, así un
  // objeto lejano se funde exactamente con el cielo que tiene detrás y el
  // borde del mundo no se ve nunca. Ámbar hacia el sol, violeta al lado
  // contrario. Sus colores son uniformes compartidos por todos los
  // materiales (ENV), así el ciclo día/noche los cambia a la vez en todo.
  const ENV = {
    uSunDir: { value: SUN_DIR.clone() },
    uHzAway: { value: new T.Color() }, uHzToward: { value: new T.Color() }, uHzSun: { value: new T.Color() },
    // La niebla usa la bruma más oscura (uFogK) y con menos resplandor del sol
    // (uFogGlow), para que a contraluz el valle no se vea lavado.
    uFogK: { value: 0.5 }, uFogGlow: { value: 0.25 },
    // El valle dormido. uSleep: cuánto duerme lo que nadie ha despertado (0 a
    // 1). uWake: círculos despiertos (x, z, radio, brillo del borde): diez
    // lugares y ocho pequeños para los pasos del lugar en el que se está.
    uSleep: { value: 0 }, uCam: { value: new T.Vector3() },
    uWake: { value: Array.from({ length: 18 }, () => new T.Vector4(0, 0, 0, 0)) },
  };
  // Cuánto está despierto un punto del suelo (x) y cuánto brilla en él el
  // borde de la ola de luz (y). Lo usan todos los materiales y la hierba.
  const WAKE_GLSL = `
    uniform vec4 uWake[18];
    vec2 wakeAt(vec2 p) {
      float n = sin(p.x * 0.071 + 1.7 * sin(p.y * 0.043)) + sin(p.y * 0.063 + 1.3 * sin(p.x * 0.051));
      float a = 0.0, f = 0.0;
      for (int i = 0; i < 18; i++) {
        vec4 w = uWake[i];
        if (w.z > 0.5) {
          float d = w.z - distance(p, w.xy) + n * min(w.z * 0.06, 5.0);
          a = max(a, smoothstep(0.0, 6.0 + w.z * 0.16, d));
          f = max(f, w.w * exp(-d * d * 0.02) + w.w * 0.3 * exp(-abs(d) * 0.07) * step(0.0, d));
        }
      }
      return vec2(a, f);
    }`;
  const HAZE_GLSL = `
    uniform vec3 uSunDir, uHzAway, uHzToward, uHzSun;
    uniform float uFogK, uFogGlow;
    vec3 hazeBase(vec3 d) {
      vec2 hd = normalize(d.xz + 0.0001), hs = normalize(uSunDir.xz);
      return mix(uHzAway, uHzToward, pow(max(dot(hd, hs) * 0.5 + 0.5, 0.0), 2.2));
    }
    vec3 hazeGlow(vec3 d) {
      float s = max(dot(d, uSunDir), 0.0);
      return uHzSun * (pow(s, 5.0) * 0.5 + pow(s, 48.0) * 0.8 * smoothstep(-0.2, 0.08, d.y));
    }
    vec3 worldHaze(vec3 d) { return hazeBase(d) + hazeGlow(d); }
    vec3 fogHaze(vec3 d) { return hazeBase(d) * uFogK + hazeGlow(d) * uFogGlow; }`;
  // Todos los materiales reciben esos uniformes (el mismo objeto, así que
  // basta con cambiar su valor una vez).
  const withEnv = (sh) => { Object.assign(sh.uniforms, ENV); };
  T.Material.prototype.onBeforeCompile = withEnv;

  // Niebla atmosférica: más densa en el fondo del valle que en las cumbres, y
  // del color de la bruma en esa dirección. Se mezcla antes del ajuste de tono,
  // en luz lineal, exactamente como el cielo, para que a lo lejos todo acabe
  // siendo "cielo bajo el horizonte". Sustituye a la niebla estándar en todos
  // los materiales.
  // vFogDir: de la cámara al punto, en ejes del mundo (sin traslación).
  T.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogDir;\n#endif';
  T.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDir = vec3(dot(viewMatrix[0].xyz, mvPosition.xyz), dot(viewMatrix[1].xyz, mvPosition.xyz), dot(viewMatrix[2].xyz, mvPosition.xyz));\n#endif';
  T.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform float fogDensity;\n varying vec3 vFogDir;\n uniform float uSleep;\n uniform vec3 uCam;\n' + HAZE_GLSL + WAKE_GLSL + '\n#endif';
  T.ShaderChunk.tonemapping_fragment = [
    '#ifdef USE_FOG',
    // Lo dormido pierde el color y se queda en azules; lo despierto lo
    // recupera, con un punto de luz cálida. (NO_SLEEP: el pájaro y su luz.)
    ' #ifndef NO_SLEEP',
    ' if (uSleep > 0.001) {',
    '  vec2 wk = wakeAt(uCam.xz + vFogDir.xz);',
    '  float lum = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));',
    '  vec3 asleep = lum * vec3(0.34, 0.42, 0.62) / (1.0 + lum * 0.9);',
    '  vec3 lit = gl_FragColor.rgb * mix(vec3(1.0), vec3(1.7, 1.34, 0.94), uSleep);',
    '  gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, asleep, uSleep), lit, wk.x) + vec3(1.0, 0.5, 0.13) * wk.y * 1.5 * uSleep;',
    ' }',
    ' #endif',
    ' float fDist = length(vFogDir);',
    ' float fK = 0.3 + 0.7 * exp(-max(uCam.y + vFogDir.y, 0.0) / 110.0);',
    ' float fogFactor = 1.0 - exp(-fogDensity * fogDensity * fDist * fDist * fK);',
    ' gl_FragColor.rgb = mix(gl_FragColor.rgb, fogHaze(vFogDir / max(fDist, 0.0001)), fogFactor);',
    '#endif',
    T.ShaderChunk.tonemapping_fragment,
  ].join('\n');
  T.ShaderChunk.fog_fragment = '';

  // =========================================================
  //  UTILIDADES
  // =========================================================
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
  const V = (x, y, z) => new T.Vector3(x, y, z);

  // Azar con semilla: el valle es siempre el mismo.
  let seed = 20260927;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const rrange = (a, b) => a + (b - a) * rnd();

  // Ruido simplex 2D (algoritmo de Stefan Gustavson, dominio público).
  const perm = new Uint8Array(512);
  (function () {
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  })();
  const GRAD = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  function corner(h, x, y) {
    let t = 0.5 - x * x - y * y;
    if (t < 0) return 0;
    const g = GRAD[h & 7]; t *= t;
    return t * t * (g[0] * x + g[1] * y);
  }
  function simplex(x, y) {
    const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s);
    const t = (i + j) * G2, x0 = x - i + t, y0 = y - j + t;
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    return 70 * (corner(perm[ii + perm[jj]], x0, y0) + corner(perm[ii + i1 + perm[jj + j1]], x1, y1) + corner(perm[ii + 1 + perm[jj + 1]], x2, y2));
  }
  function fbm(x, y, oct) {
    let a = 0.5, f = 1, s = 0, n = 0;
    for (let o = 0; o < oct; o++) { s += a * simplex(x * f, y * f); n += a; a *= 0.5; f *= 2.03; }
    return s / n;
  }
  function ridged(x, y) {
    let a = 0.5, f = 1, s = 0, n = 0;
    for (let o = 0; o < 4; o++) { const r = 1 - Math.abs(simplex(x * f, y * f)); s += a * r * r; n += a; a *= 0.5; f *= 2.1; }
    return s / n;
  }

  // =========================================================
  //  EL TERRENO
  // =========================================================
  // El cauce del río (de norte a sur). El terreno se hunde bajo el agua a lo
  // largo de esta línea y sube hacia los acantilados.
  const RIVER = [[0, -300], [8, -250], [2, -200], [-12, -150], [-30, -95], [-40, -30], [-18, 35], [12, 95], [14, 160], [2, 225], [-6, 290], [0, 350], [0, 460]];
  function riverDist(x, z) {
    let best = 1e9;
    for (let k = 0; k < RIVER.length - 1; k++) {
      const [ax, az] = RIVER[k], [bx, bz] = RIVER[k + 1];
      const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1);
      const px = ax + dx * t - x, pz = az + dz * t - z;
      best = Math.min(best, px * px + pz * pz);
    }
    return Math.sqrt(best);
  }
  function riverX(z) { // x del cauce a una z dada
    for (let k = 0; k < RIVER.length - 1; k++) {
      const [ax, az] = RIVER[k], [bx, bz] = RIVER[k + 1];
      if (z >= az && z <= bz) return lerp(ax, bx, (z - az) / (bz - az));
    }
    return 0;
  }

  function baseHeight(x, z) {
    const d = riverDist(x, z);
    let h = -8 + 10.5 * sstep(4, 20, d) + 20 * sstep(18, 140, d) + 64 * sstep(160, 420, d);
    // Lago bajo el cubo flotante
    const dl = Math.hypot(x + 40, z + 30);
    h -= 28 * (1 - sstep(38, 92, dl));
    // Relieve: suave en el valle, crestas en las montañas
    h += fbm(x * 0.0065, z * 0.0065, 5) * 13 * sstep(24, 70, d);
    h += ridged(x * 0.0032 + 7.1, z * 0.0032 - 3.3) * 70 * sstep(130, 380, d);
    // Acantilado norte, donde nace el río
    h += 105 * sstep(-285, -345, z) * (1 - 0.35 * sstep(40, 160, Math.abs(x)));
    // El mar del sur
    h = lerp(h, -14, sstep(335, 430, z));
    return h;
  }

  // Explanadas bajo cada construcción (x, z, radio, transición).
  const PADS = [
    { id: 'inicio', x: 150, z: -262, r: 18, b: 26 },
    { id: 'obs', x: 58, z: 128, r: 17, b: 26 },
    { id: 't1', x: -168, z: -128, r: 15, b: 20 },
    { id: 't2', x: -190, z: -62, r: 15, b: 20 },
    { id: 't3', x: -172, z: 4, r: 15, b: 20 },
    { id: 't4', x: -140, z: 62, r: 15, b: 20 },
    { id: 'caso1', x: 168, z: -58, r: 38, b: 30 },
    { id: 'caso2', x: 150, z: 58, r: 42, b: 30 },
    { id: 'certificaciones', x: 108, z: 258, r: 48, b: 30 },
    { id: 'metodo', x: -96, z: 276, r: 28, b: 24 },
    { id: 'faro', x: 78, z: 382, r: 22, b: 30, h: 36 },
  ];
  PADS.forEach(p => { if (p.h === undefined) p.h = Math.max(4, baseHeight(p.x, p.z)); });
  // La escalinata de la trayectoria sube de A a B (sin explanada: sigue la ladera).
  const STAIR_A = [-150, 150], STAIR_B = [-222, 218];
  const pad = (id) => PADS.find(p => p.id === id);

  function height(x, z) {
    let h = baseHeight(x, z);
    for (const p of PADS) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.r + p.b) h = lerp(h, p.h, 1 - sstep(p.r, p.r + p.b, d));
    }
    return h;
  }

  // =========================================================
  //  ESCENA, CÁMARA Y LUZ
  // =========================================================
  const canvas = $('world');
  // Con revelado (HDR) el antialiasing lo hace el búfer intermedio, no el lienzo.
  const renderer = new T.WebGLRenderer({ canvas, antialias: !LITE && !HDR, powerPreference: 'high-performance', preserveDrawingBuffer: CAPTURE });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  const SHADOWS = !LITE;
  renderer.shadowMap.enabled = SHADOWS;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, LITE ? 1.25 : HDR ? 1.5 : 1.75);
  renderer.setPixelRatio(pixelRatio);

  const scene = new T.Scene();
  // Solo cuenta la densidad: el color lo pone worldHaze().
  scene.fog = new T.FogExp2(0x000000, 0.0023);
  const camera = new T.PerspectiveCamera(55, 1, 0.5, 4000);

  // El sol del atardecer y, de noche, la luna: la misma luz, que cambia de
  // dirección, color e intensidad con la hora.
  const sun = new T.DirectionalLight(0xffc98c, 3.1);
  sun.target.position.set(0, 0, 40);
  scene.add(sun, sun.target);
  if (SHADOWS) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -470; sc.right = 470; sc.top = 470; sc.bottom = -470; sc.near = 50; sc.far = 1400;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 1.6;
  }
  const hemi = new T.HemisphereLight(0x9097cc, 0x4a3626, 0.9);
  scene.add(hemi);

  // ---- CIELO ----
  // Atardecer y noche en un solo shader: bruma, sol, estrellas que titilan,
  // la Vía Láctea, la luna y, de vez en cuando, una estrella fugaz.
  const SKYU = {
    uStars: { value: 0 }, uMoon: { value: 0 }, uCloud: { value: 0.5 }, uDisc: { value: 1 }, uTime: { value: 0 }, uMeteor: { value: 1 },
    uZenith: { value: new T.Color() }, uUpper: { value: new T.Color() },
    uMoonDir: { value: MOON_DIR.clone() },
  };
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: Object.assign({}, SKYU, ENV),
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uStars, uMoon, uCloud, uDisc, uTime, uMeteor;
      uniform vec3 uZenith, uUpper, uMoonDir;
      ${HAZE_GLSL}
      float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      float vnoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }
      float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }
      // Una estrella por celda, en un punto al azar de la celda; brillo y
      // color al azar, y un titileo lento.
      vec3 starLayer(vec3 d, float scale, float keep) {
        vec3 p = d * scale, c = floor(p), f = fract(p);
        float h = h13(c);
        if (h > keep) return vec3(0.0);
        vec3 o = h33(c) * 0.7 + 0.15;
        float r = length(f - o);
        float tw = 0.7 + 0.3 * sin(uTime * (0.8 + h * 3.0) + h * 91.0);
        float b = exp(-r * r * 60.0) * (0.25 + pow(h / keep, 3.0) * 2.5) * tw;
        return mix(vec3(1.0, 0.82, 0.62), vec3(0.78, 0.86, 1.0), h33(c + 7.0).x) * b;
      }
      void main() {
        vec3 d = normalize(vDir);
        float e = d.y;
        vec3 haze = worldHaze(d);
        // Bajo el horizonte, la misma bruma que la niebla; hacia arriba, de la
        // bruma al violeta y al azul noche.
        vec3 col = mix(fogHaze(d), haze, smoothstep(-0.06, 0.01, e));
        col = mix(col, uUpper + max(haze - uHzAway, 0.0) * 0.5, smoothstep(-0.02, 0.3, e));
        col = mix(col, uZenith, smoothstep(0.28, 0.9, e));
        // El resplandor alrededor del sol
        float s = max(dot(d, uSunDir), 0.0);
        float sk = uDisc * smoothstep(-0.02, 0.0, e);
        col += vec3(1.0, 0.5, 0.16) * (pow(s, 700.0) * 1.5 + pow(s, 60.0) * 0.28) * sk;
        float up = smoothstep(-0.02, 0.22, e);
        // Nubes altas, en vetas, encendidas por el lado del sol
        if (e > 0.0 && uCloud > 0.01) {
          vec2 q = d.xz / (e + 0.16);
          float c1 = fbm3(vec3(q * vec2(1.1, 2.6) + uTime * 0.004, 1.7));
          float c2 = fbm3(vec3(q * vec2(3.1, 6.5) - uTime * 0.006, 4.2));
          float cl = smoothstep(0.42, 0.78, c1 * 0.72 + c2 * 0.34) * smoothstep(0.015, 0.16, e) * (1.0 - smoothstep(0.4, 0.95, e)) * uCloud;
          vec3 cloudCol = mix(uHzAway * 0.9 + uUpper * 0.4, uHzToward * 1.15 + uHzSun * 0.25, pow(clamp(dot(normalize(d.xz), normalize(uSunDir.xz)) * 0.5 + 0.5, 0.0, 1.0), 1.6));
          col = mix(col, cloudCol, cl * 0.7);
        }
        vec3 mwN = normalize(vec3(0.62, 0.34, 0.7));
        float mw = dot(d, mwN) / 0.2, band = exp(-mw * mw);
        if (uStars > 0.01) {
          // La Vía Láctea: una banda de polvo luminoso, con vetas oscuras
          float dust = fbm3(d * 5.0) * 0.7 + fbm3(d * 13.0) * 0.3;
          float lanes = smoothstep(0.42, 0.62, fbm3(d * 9.0 + 3.0));
          vec3 milky = vec3(0.66, 0.6, 0.7) * band * pow(dust, 1.6) * (1.0 - lanes * 0.8) * 0.2;
          // Estrellas: pocas y altas con luz; de noche, todo el cielo
          float sv = mix(smoothstep(0.35, 0.85, e) * uStars * 2.0, up, smoothstep(0.2, 1.0, uStars));
          vec3 st = starLayer(d, 260.0, 0.11 + band * 0.2) + starLayer(d, 520.0, 0.04 + band * 0.4) * 0.6 + starLayer(d, 900.0, band * 0.5) * 0.45;
          col += st * sv + milky * smoothstep(0.3, 1.0, uStars) * up;
        }
        // La luna, con su halo y sus mares
        if (uMoon > 0.01) {
          float m = dot(d, uMoonDir);
          float disc = smoothstep(0.99935, 0.99952, m);
          vec3 mp = (d - uMoonDir) * 60.0;
          float maria = 0.78 + 0.22 * smoothstep(0.35, 0.65, fbm3(mp * 1.5 + 2.0));
          col += uMoon * (vec3(1.0, 0.96, 0.88) * disc * maria * 4.0 + vec3(0.55, 0.62, 0.85) * (pow(max(m, 0.0), 900.0) * 0.5 + pow(max(m, 0.0), 40.0) * 0.06));
        }
        // Estrella fugaz: una cada 9 s, en un punto alto y al azar del cielo
        float slot = floor(uTime / 9.0), lt = fract(uTime / 9.0) * 9.0;
        if (uStars > 0.4 && lt < 0.7) {
          vec3 rs = h33(vec3(slot, 3.1, 7.7));
          vec3 s0 = normalize(vec3(rs.x * 2.0 - 1.0, 0.45 + rs.y * 0.4, rs.z * 2.0 - 1.0));
          vec3 tv = normalize(cross(s0, vec3(rs.y - 0.5, 1.0, rs.x - 0.5)));
          float along = dot(d - s0, tv), side = dot(d, cross(s0, tv));
          float head = lt * 0.5, tail = 0.16;
          float streak = (1.0 - smoothstep(0.0, 0.0025, abs(side))) * smoothstep(head - tail, head, along) * step(along, head) * step(0.0, along)
                       * (1.0 - lt / 0.7) * step(0.0, dot(d, s0));
          col += vec3(1.0, 0.9, 0.75) * streak * 3.0 * uStars * up * uMeteor;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        // El disco del sol, después del tono y por delante de las nubes finas:
        // así brilla de verdad y el resplandor lo recoge.
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(7.0, 3.6, 0.9), smoothstep(0.99935, 0.9997, s) * sk);
        #include <encodings_fragment>
      }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(3000, 64, 32), skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  // ---- MATERIALES ----
  const std = (o) => new T.MeshStandardMaterial(o);
  const MAT = {
    terrain: std({ vertexColors: true, flatShading: true, roughness: 0.96, envMapIntensity: 0.55 }),
    stone: std({ color: 0xb3a288, roughness: 0.86, envMapIntensity: 0.7 }),
    stoneLight: std({ color: 0xd9ccb3, roughness: 0.8, envMapIntensity: 0.7 }),
    stoneDark: std({ color: 0x2d2824, roughness: 0.9, envMapIntensity: 0.6 }),
    gold: std({ color: 0xd4a017, metalness: 1, roughness: 0.3, envMapIntensity: 1.5 }),
    copper: std({ color: 0xb8683c, metalness: 1, roughness: 0.34, envMapIntensity: 1.3 }),
    // Lo que emite luz va por encima de 1: así el revelado le da resplandor.
    glow: new T.MeshBasicMaterial({ color: 0xffe0a0, toneMapped: false }),
    // Farolillos: apagados al atardecer, encendidos de noche.
    lamp: new T.MeshBasicMaterial({ color: 0xffc070, toneMapped: false }),
  };
  // Los materiales que emiten luz no proyectan sombra.
  const NO_SHADOW = new Set([MAT.glow, MAT.lamp]);
  const GLOW_C = new T.Color(0xffe0a0), LAMP_C = new T.Color(0xffb35c);

  // Lo que cambia con la hora, además del cielo y la luz: funciones (night).
  const nightly = [];
  const onNight = (f) => nightly.push(f);
  onNight((n) => {
    MAT.glow.color.copy(GLOW_C).multiplyScalar(HDR ? lerp(1.6, 3.2, n) : 1);
    const on = sstep(0.3, 0.75, n); // se encienden cuando el sol ya se ha puesto
    MAT.lamp.color.copy(LAMP_C).multiplyScalar(HDR ? lerp(0.25, 4.5, on) : lerp(0.3, 1, on));
  });

  // Haz de luz suave (el del faro y el del cubo): se desvanece hacia su
  // extremo y hacia los bordes, como un haz a través de la bruma.
  function beamMat(color, opacity, toward) {
    const u = { uColor: { value: new T.Color(color) }, uOpacity: { value: opacity }, uToward: { value: toward ? 1 : 0 } };
    const m = new T.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
      vertexShader: `
        varying vec2 vUv; varying vec3 vN, vV;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity, uToward;
        varying vec2 vUv; varying vec3 vN, vV;
        void main() {
          // Acotados a 0..1: con antialiasing, en el borde del haz la GPU puede
          // leer un uv algo fuera de rango, y pow() de un número negativo da
          // NaN (un píxel "roto" que el resplandor convertía en un círculo
          // negro con un halo blanco al final del haz).
          float along = clamp(mix(1.0 - vUv.y, vUv.y, uToward), 0.0, 1.0);
          float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.6);
          gl_FragColor = vec4(uColor * uOpacity * edge * pow(along, 1.8), 1.0);
        }`,
    });
    m.userData.u = u;
    return m;
  }

  // Brillo falso ("bloom") con sprites aditivos: barato y muy eficaz.
  const glowTex = (function () {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  })();
  // De noche, los halos brillan más.
  function glow(parent, x, y, z, size, color, opacity) {
    const base = opacity ?? 0.8;
    const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: base, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    s.position.set(x, y, z); s.scale.setScalar(size);
    parent.add(s);
    onNight((n) => { s.material.opacity = Math.min(1, base * lerp(0.85, 1.35, n)); });
    return s;
  }
  // Farolillos: muchas luces pequeñas en una sola llamada de dibujo.
  const LAMP_GEO = new T.SphereGeometry(0.55, 8, 6);
  function lamps(parent, pts, size) {
    const s = size || 1;
    const im = instanced(parent, LAMP_GEO, MAT.lamp, pts.map((p) => ({ p, s: [s, s, s] })));
    im.castShadow = im.receiveShadow = false;
    return im;
  }

  const UNIT = new T.BoxGeometry(1, 1, 1);
  function block(parent, mat, w, h, d, x, y, z, ry) {
    const m = new T.Mesh(UNIT, mat);
    m.scale.set(w, h, d); m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    m.userData.still = true;
    m.castShadow = m.receiveShadow = SHADOWS && !NO_SHADOW.has(mat);
    parent.add(m);
    return m;
  }
  function mesh(parent, geo, mat, x, y, z) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.userData.still = true;
    m.castShadow = m.receiveShadow = SHADOWS && !NO_SHADOW.has(mat);
    parent.add(m);
    return m;
  }
  // Muchas piezas iguales en una sola llamada de dibujo.
  function instanced(parent, geo, mat, items, withColor) {
    const im = new T.InstancedMesh(geo, mat, items.length);
    const o = new T.Object3D(), col = new T.Color();
    items.forEach((it, i) => {
      o.position.set(it.p[0], it.p[1], it.p[2]);
      o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      o.scale.set(it.s[0], it.s[1], it.s[2]);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      if (withColor) im.setColorAt(i, col.set(it.c));
    });
    im.instanceMatrix.needsUpdate = true;
    if (withColor) im.instanceColor.needsUpdate = true;
    im.castShadow = im.receiveShadow = SHADOWS;
    parent.add(im);
    return im;
  }

  // Lo que se anima cada fotograma: funciones (t, dt).
  const animated = [];

  // Une varias geometrías en una (posición, normal, uv y color): menos
  // llamadas de dibujo. Cada pieza: { geo, m (matriz), c (color) }.
  function mergeGeos(parts) {
    let nv = 0, ni = 0;
    parts.forEach(({ geo }) => { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; });
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), C = new Float32Array(nv * 3);
    const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const v = V(0, 0, 0), nm = new T.Matrix3(), white = new T.Color(1, 1, 1);
    let vo = 0, io = 0;
    parts.forEach(({ geo, m, c }) => {
      const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, col = c || white;
      if (m) nm.getNormalMatrix(m);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); v.toArray(P, (vo + i) * 3);
        v.fromBufferAttribute(n, i); if (m) v.applyMatrix3(nm).normalize(); v.toArray(N, (vo + i) * 3);
        if (uv) { UV[(vo + i) * 2] = uv.getX(i); UV[(vo + i) * 2 + 1] = uv.getY(i); }
        C[(vo + i) * 3] = col.r; C[(vo + i) * 3 + 1] = col.g; C[(vo + i) * 3 + 2] = col.b;
      }
      const cnt = geo.index ? geo.index.count : p.count;
      for (let i = 0; i < cnt; i++) I[io + i] = vo + (geo.index ? geo.index.getX(i) : i);
      vo += p.count; io += cnt;
    });
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3));
    out.setAttribute('uv', new T.BufferAttribute(UV, 2)); out.setAttribute('color', new T.BufferAttribute(C, 3));
    out.setIndex(new T.BufferAttribute(I, 1));
    return out;
  }
  const M4 = (x, y, z, sx, sy, sz, rx, ry, rz) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), V(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));

  // Lo que se mueve se marca con live(); todo lo demás es piedra quieta y al
  // final se une por materiales en unas pocas mallas (mergeStatic).
  const live = (o) => { o.userData.live = true; return o; };
  function mergeStatic(root) {
    root.updateMatrixWorld(true);
    const by = new Map(), many = new Map(), gone = [];
    (function walk(o) {
      if (o.userData.live) return;
      if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.userData.still) {
        if (!by.has(o.material)) by.set(o.material, []);
        by.get(o.material).push({ geo: o.geometry, m: o.matrixWorld.clone() });
        gone.push(o);
      } else if (o.isInstancedMesh && !o.instanceColor) {
        const key = o.geometry.uuid + o.material.uuid;
        if (!many.has(key)) many.set(key, []);
        many.get(key).push(o);
      }
      o.children.slice().forEach(walk);
    })(root);
    gone.forEach((o) => o.parent.remove(o));
    by.forEach((parts, mat) => {
      const m = new T.Mesh(mergeGeos(parts), mat);
      m.castShadow = m.receiveShadow = SHADOWS && !NO_SHADOW.has(mat);
      m.frustumCulled = false;
      root.add(m);
    });
    // Las piezas repetidas (farolillos, sillares), también en un solo grupo
    const a = new T.Matrix4();
    many.forEach((list) => {
      if (list.length < 2) return;
      const im = new T.InstancedMesh(list[0].geometry, list[0].material, list.reduce((s, o) => s + o.count, 0));
      im.castShadow = list[0].castShadow; im.receiveShadow = list[0].receiveShadow;
      let i = 0;
      list.forEach((o) => { for (let j = 0; j < o.count; j++) { o.getMatrixAt(j, a); im.setMatrixAt(i++, a.premultiply(o.matrixWorld)); } o.parent.remove(o); });
      root.add(im);
    });
  }

  // Un conjunto de piezas que pasa del desorden al orden. Cada pieza tiene su
  // sitio (p, s, rx, ry, rz) y dónde yace dormida (p0, r0); con k = 0 están
  // por el suelo y con k = 1, montadas, una detrás de otra.
  function assembly(parent, geo, mat, items) {
    const im = new T.InstancedMesh(geo, mat, items.length);
    const o = new T.Object3D(), q0 = new T.Quaternion(), q1 = new T.Quaternion(), e = new T.Euler();
    im.castShadow = im.receiveShadow = SHADOWS && !NO_SHADOW.has(mat);
    parent.add(live(im));
    let last = -1;
    const set = (k) => {
      if (k === last) return; last = k;
      items.forEach((it, i) => {
        const d = it.d === undefined ? i / items.length : it.d;
        const u = clamp((k - d * 0.6) / 0.4, 0, 1), b = u <= 0 ? 0 : u >= 1 ? 1 : easeOutBack(u), s = sstep(0, 1, u);
        const r0 = it.r0 || [0, 0, 0];
        o.position.set(lerp(it.p0[0], it.p[0], s), lerp(it.p0[1], it.p[1], b) + Math.sin(s * Math.PI) * 5, lerp(it.p0[2], it.p[2], s));
        q0.setFromEuler(e.set(r0[0], r0[1], r0[2])); q1.setFromEuler(e.set(it.rx || 0, it.ry || 0, it.rz || 0));
        o.quaternion.copy(q0).slerp(q1, s);
        o.scale.set(it.s[0], it.s[1], it.s[2]);
        o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    };
    set(1);
    return set;
  }

  // =========================================================
  //  PAISAJE
  // =========================================================
  let terrainGeo = null;
  const WIND = { uWind: { value: 0 } };
  const GROUND = {
    uRiverCol: { value: new T.Color(0xffa63d) }, uPlaceCol: { value: new T.Color(0xffbf6a) },
    uRiverK: { value: 0 }, uPlaceK: { value: 0 }, uFront: { value: 1 },
  };
  (function buildTerrain() {
    const SIZE = 1700, SEG = LITE ? 220 : 300;
    const geo = new T.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    // Más allá de ±700 las celdas crecen hasta ±3000: el borde del mundo queda
    // siempre dentro de la bruma, se mire desde donde se mire.
    const warp = (v) => { const t = Math.max(0, (Math.abs(v) - 700) / 150); return v + Math.sign(v) * 2150 * t * t * t; };
    for (let i = 0; i < pos.count; i++) {
      const x = warp(pos.getX(i)), z = warp(pos.getZ(i));
      pos.setXYZ(i, x, height(x, z), z);
    }
    geo.computeVertexNormals();
    const nor = geo.attributes.normal, colors = new Float32Array(pos.count * 3);
    const cWet = new T.Color(0x3f4230), cGrass = new T.Color(0x56683a), cMoss = new T.Color(0x8a8a48), cGold = new T.Color(0xb39a50);
    const cRock = new T.Color(0x877260), cRockHi = new T.Color(0xc9b291), cSand = new T.Color(0xc2a874), c = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const slope = 1 - nor.getY(i);
      const n = fbm(x * 0.02, z * 0.02, 3), n2 = fbm(x * 0.007 + 9, z * 0.007 - 4, 2);
      c.copy(cGrass).lerp(cMoss, clamp(0.5 + n, 0, 1)).lerp(cGold, sstep(0.05, 0.6, n2) * 0.7);
      c.lerp(cWet, sstep(6, -2, y));
      c.lerp(cSand, sstep(-2, 0.5, y) * sstep(4.5, 2, y));
      c.lerp(cRock, sstep(0.22, 0.42, slope));
      c.lerp(cRockHi, sstep(60, 140, y) * 0.85);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    // Luz que el río y los lugares proyectan sobre el suelo (ver paintGround).
    // x: el río; y: los lugares; z: a qué altura del río está (0 a 1).
    geo.setAttribute('aGlow', new T.BufferAttribute(new Float32Array(pos.count * 3), 3));
    const m = new T.Mesh(geo, MAT.terrain);
    m.receiveShadow = SHADOWS;
    scene.add(m);
    terrainGeo = geo;
  })();
  MAT.terrain.onBeforeCompile = (sh) => {
    withEnv(sh);
    Object.assign(sh.uniforms, GROUND);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;\nuniform vec3 uRiverCol, uPlaceCol;\nuniform float uRiverK, uPlaceK, uFront;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uRiverCol * vGlow.x * uRiverK * (1.0 - smoothstep(uFront - 0.02, uFront + 0.004, vGlow.z)) + uPlaceCol * vGlow.y * uPlaceK;');
  };
  onNight((n) => { GROUND.uRiverK.value = lerp(0.05, 0.8, n); GROUND.uPlaceK.value = lerp(0, 0.22, n); });

  // Pinta en el suelo la luz de cada fuente: el río de luz (puntos de su
  // curva, con su altura) y los lugares (centro, radio).
  function paintGround(riverPts, places) {
    const pos = terrainGeo.attributes.position, g = terrainGeo.attributes.aGlow, last = riverPts.length - 1;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    riverPts.forEach((p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      let r = 0, pl = 0, at = 0;
      if (x > minX - 70 && x < maxX + 70 && z > minZ - 70 && z < maxZ + 70) {
        for (let j = 0; j <= last; j++) {
          const p = riverPts[j], dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
          if (d2 > 4900) continue;
          const dy = Math.max(p.y - y, 0), e = Math.exp(-Math.sqrt(d2) / 9) * Math.exp(-dy / 18);
          if (e > r) { r = e; at = j / last; }
        }
      }
      for (const p of places) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < p.r * 2.2) pl = Math.max(pl, Math.exp(-Math.pow(d / p.r, 2) * 2.2));
      }
      g.setXYZ(i, r, pl, at);
    }
    g.needsUpdate = true;
  }

  // Agua: un solo plano; aparece allí donde el terreno queda por debajo.
  const WATER_Y = -0.3, WATER = { mesh: null, u: null };
  (function buildWater() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), img = g.createImageData(256, 256);
    // Mapa de normales de ondas: ruido periódico (se repite sin costuras),
    // irregular para que no se vean franjas.
    const P = 16, grid = Array.from({ length: P * P }, () => rnd());
    const vn = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const g = (i, j) => grid[((j % P + P) % P) * P + ((i % P + P) % P)];
      const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
      return lerp(lerp(g(xi, yi), g(xi + 1, yi), sx), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), sx), sy);
    };
    const hgt = (u, v) => vn(u * P, v * P) * 0.6 + vn(u * P * 2 + 3.1, v * P * 2 + 1.7) * 0.3 + vn(u * P * 4 + 5.3, v * P * 4 + 2.9) * 0.1;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const u = x / 256, v = y / 256, e = 1 / 256;
      const dx = (hgt(u + e, v) - hgt(u - e, v)) * 9, dy = (hgt(u, v + e) - hgt(u, v - e)) * 9;
      const n = V(-dx, -dy, 1).normalize(), k = (y * 256 + x) * 4;
      img.data[k] = (n.x * 0.5 + 0.5) * 255; img.data[k + 1] = (n.y * 0.5 + 0.5) * 255; img.data[k + 2] = (n.z * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const nt = new T.CanvasTexture(c);
    nt.wrapS = nt.wrapT = T.RepeatWrapping; nt.repeat.set(260, 260);
    const mat = std({ color: 0x0c1922, metalness: 0.6, roughness: 0.2, normalMap: nt, normalScale: new T.Vector2(0.35, 0.35), envMapIntensity: 1.1 });
    const water = new T.Mesh(new T.PlaneGeometry(7000, 7000), mat);
    water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y;
    water.receiveShadow = SHADOWS;
    scene.add(water);
    WATER.mesh = water;
    // Dos capas de ondas que se cruzan (sin franjas que se repitan) y, si hay
    // espejo, el reflejo real del valle, ondulado por esas mismas ondas.
    const u = { uFlow: { value: new T.Vector4() }, tRefl: { value: null }, uReflMat: { value: new T.Matrix4() }, uReflK: { value: 0 } };
    WATER.u = u;
    mat.onBeforeCompile = (sh) => {
      withEnv(sh);
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uReflMat;\nvarying vec4 vRefl;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRefl = uReflMat * modelMatrix * vec4(transformed, 1.0);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uFlow;\nuniform sampler2D tRefl;\nuniform float uReflK;\nvarying vec4 vRefl;')
        .replace('#include <normal_fragment_maps>', `
          vec3 mapN = (texture2D(normalMap, vUv + uFlow.xy).xyz * 2.0 - 1.0) + (texture2D(normalMap, vUv * 0.37 + uFlow.zw).xyz * 2.0 - 1.0);
          mapN.xy *= normalScale;
          mapN = normalize(mapN);
          normal = perturbNormal2Arb(-vViewPosition, normal, mapN, faceDirection);`)
        .replace('#include <output_fragment>', `#include <output_fragment>
          if (uReflK > 0.0) {
            vec3 rv = normalize(vViewPosition);
            float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, rv), 0.0, 1.0), 5.0);
            vec2 ruv = vRefl.xy / vRefl.w + mapN.xy * 0.035;
            vec3 refl = texture2D(tRefl, ruv).rgb * vec3(0.86, 0.9, 0.95);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, refl, clamp(uReflK * (0.18 + 0.82 * fres), 0.0, 1.0));
          }`);
    };
    animated.push((t) => { u.uFlow.value.set(t * 0.004, t * 0.0025, -t * 0.0021, t * 0.0033); });
  })();

  // El viento mueve las copas y la hierba: se calcula en la tarjeta gráfica.
  const swaying = (mat, code) => {
    mat.onBeforeCompile = (sh) => {
      withEnv(sh); Object.assign(sh.uniforms, WIND);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind;\n' + (code.pars || ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec2 org = instanceMatrix[3].xz;\n' + code.body + '\n#endif');
    };
    return mat;
  };

  // Bosques y rocas, repartidos con reglas: ni en el agua, ni en pendientes
  // fuertes, ni encima de ninguna construcción.
  const TREE_PTS = []; // copas de árbol: de noche, las luciérnagas viven allí
  (function buildNature() {
    const pines = [], round = [], trunks = [], rocks = [];
    const greens = [0x24382a, 0x2c4530, 0x3a5233, 0x4a5f35, 0x57683a], golds = [0xd99a2e, 0xc9772a, 0xe0b13f, 0xa9541f];
    const nTrees = LITE ? 900 : 1900;
    // Nada dentro de la escalinata
    const [ax, az] = STAIR_A, [bx, bz] = STAIR_B, ul = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / ul, uz = (bz - az) / ul;
    const onStairs = (x, z, w) => { const t = clamp((x - ax) * ux + (z - az) * uz, -22, ul + 12); return Math.hypot(x - (ax + ux * t), z - (az + uz * t)) < w; };
    let tries = 0;
    while (pines.length + round.length < nTrees && tries++ < 40000) {
      const x = rrange(-640, 640), z = rrange(-560, 420);
      const h = height(x, z);
      if (h < 2.5 || h > 95) continue;
      const rd = riverDist(x, z);
      if (rd < 24 || onStairs(x, z, 28)) continue;
      if (PADS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 14)) continue;
      if (fbm(x * 0.012 + 40, z * 0.012, 3) < -0.05) continue; // claros entre bosques
      const e = 0.8, sl = Math.abs(height(x + e, z) - height(x - e, z)) + Math.abs(height(x, z + e) - height(x, z - e));
      if (sl > 1.6) continue;
      const s = rrange(0.75, 1.45);
      // Cerca del río y en algunos claros, árboles redondos y dorados
      const gold = rnd() < (rd < 60 ? 0.42 : 0.1) + sstep(0.1, 0.5, fbm(x * 0.009 - 20, z * 0.009, 2)) * 0.35;
      if (gold) {
        const cr = 3.1 * s;
        round.push({ p: [x, h + 6.2 * s, z], s: [cr, cr * rrange(1.05, 1.35), cr], ry: rrange(0, 6.28), c: golds[Math.floor(rnd() * golds.length)] });
        trunks.push({ p: [x, h + 2 * s, z], s: [0.42 * s, 4.6 * s, 0.42 * s] });
      } else {
        const ch = 9.6 * s, cr = 2.9 * s * rrange(0.85, 1.15);
        pines.push({ p: [x, h + 2 * s + ch / 2, z], s: [cr, ch, cr], ry: rrange(0, 6.28), c: greens[Math.floor(rnd() * greens.length)] });
        trunks.push({ p: [x, h + 1.1 * s, z], s: [0.5 * s, 2.8 * s, 0.5 * s] });
      }
      if (TREE_PTS.length < 1200) TREE_PTS.push([x, h + 6, z]);
    }
    tries = 0;
    while (rocks.length < (LITE ? 160 : 340) && tries++ < 20000) {
      const x = rrange(-600, 600), z = rrange(-560, 420);
      const h = height(x, z);
      if (h < 0.5 || onStairs(x, z, 26)) continue;
      if (PADS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 6)) continue;
      const s = rrange(1.2, 6.5);
      rocks.push({ p: [x, h + s * 0.25, z], s: [s * rrange(0.8, 1.6), s * rrange(0.5, 1.1), s], ry: rrange(0, 6.28), rx: rrange(-0.3, 0.3) });
    }
    const sway = { body: 'float sw = max(transformed.y + 0.5, 0.0); transformed.x += sin(uWind * 1.1 + org.x * 0.05 + org.y * 0.03) * sw * sw * 0.07; transformed.z += cos(uWind * 0.9 + org.y * 0.05) * sw * sw * 0.05;' };
    const leaf = () => swaying(std({ roughness: 0.92, flatShading: true, envMapIntensity: 0.6 }), sway);
    // El pino: tres faldas, una sobre otra
    const skirt = (r, h, y, o) => ({ geo: new T.ConeGeometry(r, h, 7, 1, o), m: M4(0, y, 0, 1, 1, 1, 0, y * 2.1, 0) });
    instanced(scene, mergeGeos([skirt(1, 0.52, -0.24, false), skirt(0.78, 0.46, 0.04, true), skirt(0.52, 0.42, 0.29, true)]), leaf(), pines, true);
    // El árbol redondo: una bola facetada e irregular
    const ball = new T.IcosahedronGeometry(1, 1), bp = ball.attributes.position, v = V(0, 0, 0);
    for (let i = 0; i < bp.count; i++) { v.fromBufferAttribute(bp, i); const k = 1 + simplex(v.x * 1.7 + 3, v.y * 1.7 + v.z * 1.3) * 0.16; bp.setXYZ(i, v.x * k, v.y * k, v.z * k); }
    instanced(scene, ball, leaf(), round, true);
    instanced(scene, new T.CylinderGeometry(0.5, 0.7, 1, 5), std({ color: 0x4a3626, roughness: 0.95 }), trunks);
    instanced(scene, new T.IcosahedronGeometry(1, 0), std({ color: 0x8a7863, roughness: 0.92, flatShading: true, envMapIntensity: 0.6 }), rocks);
  })();

  // Praderas alrededor de cada lugar y en las orillas del río. Mientras el
  // valle duerme son briznas secas; al pasar la ola de luz crecen y florecen
  // (el crecimiento lo calcula la tarjeta gráfica con el mismo wakeAt).
  const MEADOWS = [];
  (function buildMeadows() {
    const blades = [], tri = (x, z, w, h, a, lean) => {
      const g = new T.BufferGeometry(), c = Math.cos(a), s = Math.sin(a);
      g.setAttribute('position', new T.BufferAttribute(new Float32Array([x - c * w, 0, z - s * w, x + c * w, 0, z + s * w, x + s * lean, h, z - c * lean]), 3));
      g.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
      return g;
    };
    for (let i = 0; i < 8; i++) blades.push({ geo: tri(rrange(-1, 1), rrange(-1, 1), 0.13, rrange(1, 1.9), rnd() * 6.28, rrange(-0.6, 0.6)) });
    const grassGeo = mergeGeos(blades);
    const head = new T.OctahedronGeometry(0.3, 0);
    const flowerGeo = mergeGeos([[0, 0, 1.9], [0.8, 0.5, 1.4], [-0.6, 0.7, 1.6]].flatMap(([x, z, h]) => [
      { geo: tri(x, z, 0.06, h, x * 3, 0), c: new T.Color(0.16, 0.24, 0.1) },
      { geo: head, m: M4(x, h, z, 1, 0.75, 1), c: new T.Color(1, 1, 1) }]));
    const grow = {
      pars: 'uniform float uSleep;\n' + WAKE_GLSL,
      body: 'float gw = mix(1.0, wakeAt(org).x, step(0.001, uSleep)); transformed *= 0.18 + 0.82 * gw; float gh = transformed.y; transformed.x += (sin(uWind * 1.6 + org.x * 0.13 + org.y * 0.07) * 0.16 + 0.05) * gh * gh * 0.5; transformed.z += cos(uWind * 1.3 + org.y * 0.11) * 0.1 * gh * gh * 0.5;',
    };
    const lam = (o) => swaying(new T.MeshLambertMaterial(Object.assign({ vertexColors: true, side: T.DoubleSide }, o)), grow);
    const grassMat = lam({}), flowerMat = lam({ emissive: 0x33260f });
    const spots = [
      ['inicio', 150, -262, 19, 62], ['manantial', 4, -248, 20, 70], ['acueducto', 0, -150, 24, 80], ['lago', -40, -20, 44, 100],
      ['torres', -168, -96, 12, 80], ['torres2', -156, 34, 12, 74], ['caso1', 168, -58, 40, 88], ['caso2', 150, 58, 34, 90],
      ['escalera', -186, 184, 20, 76], ['obs', 50, 122, 14, 80], ['puertas', 6, 222, 20, 70], ['certificaciones', 108, 258, 9, 80],
      ['metodo', -96, 276, 6, 70],
    ];
    const petals = [0xf2c94c, 0xfff1cf, 0xc9a6e8, 0xff9a5c, 0xf2c94c, 0xffffff], tint = [0x7f8f45, 0x9aa04e, 0xb7a552, 0x647c3f];
    const [ax, az] = STAIR_A, [bx, bz] = STAIR_B, ul = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / ul, uz = (bz - az) / ul;
    const NG = LITE ? 420 : 1250, NF = LITE ? 110 : 300;
    spots.forEach(([, cx, cz, r0, r1]) => {
      const grass = [], flowers = [];
      let tries = 0;
      while (grass.length + flowers.length < NG + NF && tries++ < (NG + NF) * 4) {
        const a = rnd() * 6.283, r = Math.sqrt(lerp(r0 * r0, r1 * r1, Math.pow(rnd(), 1.3))), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (riverDist(x, z) < 15) continue;
        const h = height(x, z);
        if (h < 2.2 || h > 90 || Math.abs(height(x + 1, z) - height(x - 1, z)) + Math.abs(height(x, z + 1) - height(x, z - 1)) > 2) continue;
        if (Math.abs(x - 150) < 40 && Math.abs(z - 58) < 34) continue; // la bóveda
        if (Math.hypot(x - 168, z + 58) < 39) continue;                 // las agujas
        const t = clamp((x - ax) * ux + (z - az) * uz, -20, ul + 10);
        if (Math.hypot(x - ax - ux * t, z - az - uz * t) < 22) continue; // la escalinata
        // Las flores, en corros
        const f = flowers.length < NF && fbm(x * 0.05, z * 0.05, 2) > 0.08, s = f ? rrange(0.8, 1.35) : rrange(0.8, 1.7);
        const arr = f ? flowers : grass;
        if (!f && grass.length >= NG) continue;
        arr.push({ p: [x, h - 0.1, z], s: [s, s, s], ry: rnd() * 6.28, c: f ? petals[Math.floor(clamp(simplex(x * 0.03, z * 0.03) * 3 + 3, 0, 5.99))] : tint[Math.floor(rnd() * 4)] });
      }
      const g = new T.Group();
      [[grassGeo, grassMat, grass], [flowerGeo, flowerMat, flowers]].forEach(([geo, mat, items]) => {
        if (items.length) instanced(g, geo, mat, items, true).castShadow = false;
      });
      scene.add(live(g));
      MEADOWS.push({ g, x: cx, z: cz, far: r1 + (LITE ? 190 : 300) });
    });
  })();

  // Polvo dorado suspendido en el aire, siempre alrededor de la cámara.
  const dust = (function () {
    const N = LITE ? 500 : 1100, R = 170;
    const geo = new T.BufferGeometry(), arr = new Float32Array(N * 3), base = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) base[i] = rrange(-R, R);
    geo.setAttribute('position', new T.BufferAttribute(arr, 3));
    const pts = new T.Points(geo, new T.PointsMaterial({ size: 1.1, map: glowTex, color: 0xffd08a, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    pts.frustumCulled = false;
    scene.add(pts);
    // De noche el polvo apenas se ve: su sitio lo ocupan las luciérnagas.
    onNight((n) => { pts.material.opacity = lerp(0.55, 0.12, n); });
    return { N, R, base, geo, arr };
  })();

  // Luciérnagas: de noche, en los bosques y en las orillas. Todo su
  // movimiento (deriva y parpadeo) se calcula en la tarjeta gráfica.
  const FIRE = { uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 300 } };
  (function buildFireflies() {
    const N = Math.min(TREE_PTS.length, LITE ? 700 : 1600);
    const pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const p = TREE_PTS[Math.floor(rnd() * TREE_PTS.length)];
      const a = rnd() * 6.28, r = rrange(3, 14), x = p[0] + Math.cos(a) * r, z = p[2] + Math.sin(a) * r;
      pos.set([x, Math.max(height(x, z), 0) + rrange(1.5, 9), z], i * 3);
      seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
    const mat = new T.ShaderMaterial({
      uniforms: FIRE, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime, uNight, uScale;
        varying float vA;
        void main() {
          float t = uTime * (0.25 + aSeed.x * 0.35);
          vec3 p = position + vec3(sin(t + aSeed.y * 6.28) * 3.5, sin(t * 1.7 + aSeed.z * 6.28) * 1.4, cos(t * 0.8 + aSeed.w * 6.28) * 3.5);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float blink = smoothstep(0.35, 1.0, sin(uTime * (0.7 + aSeed.y * 1.6) + aSeed.x * 50.0) * 0.5 + 0.5);
          vA = blink * uNight * (1.0 - smoothstep(120.0, 520.0, -mv.z));
          gl_PointSize = max(uScale * (0.6 + aSeed.z * 0.8) / -mv.z, 1.5);
        }`,
      fragmentShader: `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = exp(-d * d * 28.0) + exp(-d * d * 6.0) * 0.25;
          gl_FragColor = vec4(vec3(1.0, 0.72, 0.32) * a * vA * 3.5, 1.0);
        }`,
    });
    const pts = new T.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    onNight((n) => { FIRE.uNight.value = sstep(0.4, 0.9, n); pts.visible = n > 0.4; });
  })();

  // =========================================================
  //  LAS PIEZAS DE CADA LUGAR
  // =========================================================
  // PARTS[id] describe un lugar que se puede despertar:
  //   wake:  centro y radio del trozo de valle que recupera el color
  //   steps: sus pasos. at: punto donde va la etiqueta y adonde vuela el
  //          pájaro; r: a qué distancia lo activa al pasar volando; set(k)
  // Algunos lugares añaden su propia función (levels, rules, crystals...).
  const PARTS = {};
  const DATA_BY = {};
  DATA.places.forEach((p) => { DATA_BY[p.id] = p; });

  // =========================================================
  //  EL RÍO DE LUZ: del dato de origen a la decisión
  // =========================================================
  const SPRING = V(0, 12, -300);
  const AQ_A = V(30, 0, -212), AQ_B = V(-26, 0, -86);   // extremos del acueducto
  const AQ_TOP = 36;
  const CUBE = V(-40, 52, -30);
  const OBS = V(pad('obs').x, pad('obs').h, pad('obs').z);
  let riverCurve = null;

  (function buildDataFlow() {
    const g = new T.Group(); scene.add(g);

    // Manantial: un portal monumental en el acantilado norte. Dormido, la
    // cortina de luz está bajada.
    const px = SPRING.x, pz = SPRING.z - 8, ph = Math.max(height(px, pz), 2);
    block(g, MAT.stoneDark, 12, 64, 14, px - 22, ph + 30, pz);
    block(g, MAT.stoneDark, 12, 64, 14, px + 22, ph + 30, pz);
    block(g, MAT.stoneDark, 60, 12, 16, px, ph + 66, pz);
    block(g, MAT.stoneDark, 34, 60, 6, px, ph + 28, pz - 4);
    block(g, MAT.gold, 62, 1.2, 16.4, px, ph + 59.4, pz);
    for (let i = 0; i < 5; i++) block(g, MAT.stone, 44 + i * 5, 1.4, 5, px, ph + 1.6 - i * 1.4, pz + 10 + i * 4.5); // gradas
    const portal = live(block(g, MAT.glow, 32, 56, 1, px, ph + 28, pz + 2));
    const portalGlow = glow(g, px, ph + 26, pz + 8, 90, 0xffc870, 0.55);

    // Acueducto: arcos sobre el valle con un canal de luz encima
    const dir = AQ_B.clone().sub(AQ_A), len = dir.length(), ry = Math.atan2(dir.x, dir.z);
    const n = 12, pillars = [];
    for (let i = 0; i <= n; i++) {
      const p = AQ_A.clone().lerp(AQ_B, i / n), base = Math.min(height(p.x, p.z), 0) - 6, top = AQ_TOP;
      pillars.push({ p: [p.x, (base + top) / 2, p.z], s: [4.5, top - base, 6], ry });
      if (i < n) {
        const q = AQ_A.clone().lerp(AQ_B, (i + 0.5) / n);
        pillars.push({ p: [q.x, top - 3, q.z], s: [4.5, 4, len / n], ry });
        // Arranques del arco, a los dos lados de cada pilar
        [0.14, 0.86].forEach((f) => { const a = AQ_A.clone().lerp(AQ_B, (i + f) / n); pillars.push({ p: [a.x, top - 6.2, a.z], s: [4.3, 3.4, len / n * 0.2], ry }); });
      }
    }
    instanced(g, UNIT, MAT.stone, pillars);
    const mid = AQ_A.clone().lerp(AQ_B, 0.5), side = V(Math.cos(ry), 0, -Math.sin(ry));
    block(g, MAT.stoneLight, 6.5, 1.6, len + 6, mid.x, AQ_TOP + 0.8, mid.z, ry);
    [-1, 1].forEach((s) => block(g, MAT.stoneLight, 0.9, 2.6, len + 6, mid.x + side.x * 3.1 * s, AQ_TOP + 2.2, mid.z + side.z * 3.1 * s, ry));
    // Tres esclusas: ODI, Data Exchange y EPM Automate. Su compuerta corta el
    // canal hasta que alguien la sube.
    const gates = [0.22, 0.5, 0.78].map((f) => {
      const p = AQ_A.clone().lerp(AQ_B, f), b = Math.min(height(p.x, p.z), 0) - 4;
      [-1, 1].forEach((s) => {
        const x = p.x + side.x * 7 * s, z = p.z + side.z * 7 * s, top = s > 0 ? 88 : 66;
        block(g, MAT.stoneDark, 4, top - b, 4, x, (b + top) / 2, z, ry);
        mesh(g, new T.ConeGeometry(3.4, 10, 4), MAT.gold, x, top + 5, z).rotation.y = ry + Math.PI / 4;
      });
      block(g, MAT.stoneDark, 13, 2.4, 3, p.x, 63, p.z, ry);
      const door = live(block(g, MAT.gold, 10, 15, 1.2, p.x, AQ_TOP + 8, p.z, ry));
      const gl = glow(g, p.x + side.x * 7, 100, p.z + side.z * 7, 26, 0xffcf7a, 0.7);
      return { door, gl };
    });
    const aqL = [];
    for (let i = 0; i <= 24; i++) {
      const p = AQ_A.clone().lerp(AQ_B, i / 24);
      [-1, 1].forEach((s) => aqL.push([p.x + side.x * 3.1 * s, AQ_TOP + 4, p.z + side.z * 3.1 * s]));
    }
    lamps(g, aqL, 0.7);

    // El cubo flotante: Oracle EPM Cloud (cubos, dimensiones, jerarquías).
    // Dormido, está ladeado sobre el lago y sus celdas, revueltas.
    const cube = live(new T.Group()); cube.position.copy(CUBE); g.add(cube);
    const S = 34, h = S / 2, edges = [];
    for (const a of [-h, h]) for (const b of [-h, h]) {
      edges.push({ p: [0, a, b], s: [S + 2, 2, 2] }, { p: [a, 0, b], s: [2, S + 2, 2] }, { p: [a, b, 0], s: [2, 2, S + 2] });
    }
    instanced(cube, UNIT, MAT.gold, edges);
    const cells = [], lit = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) {
      const p = [(i - 1.5) * 7.4, (j - 1.5) * 7.4, (k - 1.5) * 7.4];
      (rnd() < 0.3 ? lit : cells).push({ p, s: [4.6, 4.6, 4.6], p0: [rrange(-13, 13), rrange(-14, -6), rrange(-13, 13)], r0: [rrange(-1.4, 1.4), rrange(-1.4, 1.4), rrange(-1.4, 1.4)], d: rnd() });
    }
    const setCells = assembly(cube, UNIT, MAT.stoneDark, cells), setLit = assembly(cube, UNIT, MAT.glow, lit);
    const cubeGlow = glow(cube, 0, 0, 0, 70, 0xffc466, 0.45);
    // Haz de luz entre el lago y el cubo
    const bm = beamMat(0xffc766, 0.95, true);
    const beam = live(new T.Mesh(new T.CylinderGeometry(2.6, 6, CUBE.y - h, 24, 1, true), bm));
    beam.position.set(CUBE.x, (CUBE.y - h) / 2, CUBE.z);
    g.add(beam);
    let cubeK = 1;
    animated.push((t) => {
      cube.rotation.set(lerp(0.32, 0, cubeK), t * 0.06 * cubeK + 0.4, lerp(0.24, 0, cubeK));
      cube.position.y = lerp(17, CUBE.y, cubeK) + Math.sin(t * 0.4) * 1.5 * cubeK;
    });

    // El observatorio: forecast y reporting, donde el dato se convierte en
    // decisión. Dormido, sus anillos están tumbados.
    const obs = new T.Group(); obs.position.copy(OBS); g.add(obs);
    const tiers = [[7.5, 18], [6.2, 16], [5, 14], [4, 10]];
    let y = 0;
    tiers.forEach(([r, hh], i) => { mesh(obs, new T.CylinderGeometry(r * 0.92, r, hh, 20), i % 2 ? MAT.stoneLight : MAT.stone, 0, y + hh / 2, 0); y += hh; mesh(obs, new T.CylinderGeometry(r + 0.4, r + 0.4, 0.8, 20), MAT.gold, 0, y, 0); });
    const ring = live(mesh(obs, new T.TorusGeometry(15, 0.9, 10, 64), MAT.gold, 0, y + 10, 0));
    const ring2 = live(mesh(obs, new T.TorusGeometry(10.5, 0.6, 10, 48), MAT.gold, 0, y + 10, 0));
    const lens = live(mesh(obs, new T.SphereGeometry(3.2, 20, 16), MAT.glow, 0, y + 10, 0));
    const lensGlow = glow(obs, 0, y + 10, 0, 46, 0xffd27a, 0.8);
    const scope = mesh(obs, new T.CylinderGeometry(1.8, 2.6, 22, 12), MAT.stoneDark, -6, y + 4, 4);
    scope.rotation.set(0.9, 0, 0.6);
    const OBS_TOP = y + 10;
    let obsK = 1;
    animated.push((t) => {
      ring.rotation.set(lerp(Math.PI / 2, 1.1 + Math.sin(t * 0.2) * 0.2, obsK), t * 0.3 * obsK, 0);
      ring2.rotation.set(lerp(Math.PI / 2, 0.6 + Math.sin(t * 0.31) * 0.8, obsK), 0.5 * obsK, t * 0.4 * obsK);
      ring.position.y = OBS_TOP - (1 - obsK) * 9; ring2.position.y = OBS_TOP - (1 - obsK) * 9;
    });

    // La corriente de luz que lo une todo
    const lakeIn = V(CUBE.x + 8, 1.2, CUBE.z - 26);
    const pts = [
      V(SPRING.x, ph + 16, pz + 3), V(SPRING.x, 1.2, pz + 30), V(6, 1.2, -252),
      AQ_A.clone().setY(1.2).lerp(V(6, 1.2, -252), 0.35), V(AQ_A.x, AQ_TOP + 3, AQ_A.z),
      AQ_A.clone().lerp(AQ_B, 0.5).setY(AQ_TOP + 3), V(AQ_B.x, AQ_TOP + 3, AQ_B.z),
      V(AQ_B.x - 4, 14, AQ_B.z + 10), lakeIn, V(CUBE.x, CUBE.y - 18, CUBE.z),
      V(CUBE.x, CUBE.y, CUBE.z), V(CUBE.x + 18, CUBE.y - 4, CUBE.z + 22), V(-8, 1.4, 48),
      V(10, 1.4, 90), V(OBS.x - 22, OBS.y + 4, OBS.z - 12),
    ];
    // Espiral alrededor de la torre hasta el anillo del observatorio
    for (let k = 1; k <= 14; k++) {
      const a = -1.2 + k * 0.62, rr = 13 - k * 0.45;
      pts.push(V(OBS.x + Math.cos(a) * rr, OBS.y + 4 + k * (OBS_TOP - 8) / 14, OBS.z + Math.sin(a) * rr));
    }
    pts.push(V(OBS.x, OBS.y + OBS_TOP, OBS.z));
    const curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
    riverCurve = curve;
    const flowTex = (function () {
      const c = document.createElement('canvas'); c.width = 512; c.height = 8;
      const gg = c.getContext('2d'), gr = gg.createLinearGradient(0, 0, 512, 0);
      for (let i = 0; i <= 8; i++) { const o = i / 8; gr.addColorStop(o, i % 2 ? 'rgba(255,236,190,1)' : 'rgba(255,190,90,0.35)'); }
      gg.fillStyle = gr; gg.fillRect(0, 0, 512, 8);
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(18, 1); t.encoding = T.sRGBEncoding; return t;
    })();
    const coreMat = new T.MeshBasicMaterial({ map: flowTex, color: 0xffe2a8, toneMapped: false });
    const haloMat = new T.MeshBasicMaterial({ color: 0xffb54a, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    // La corriente solo llega hasta donde la han dejado pasar (uFront)
    [coreMat, haloMat].forEach((m) => {
      m.defines = { NO_SLEEP: '' };
      m.onBeforeCompile = (sh) => {
        withEnv(sh); sh.uniforms.uFront = GROUND.uFront;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = uv.x;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong;\nuniform float uFront;')
          .replace('#include <map_fragment>', '#include <map_fragment>\nif (vAlong > uFront) discard;\ndiffuseColor.rgb *= 1.0 + 2.5 * smoothstep(uFront - 0.03, uFront, vAlong) * step(uFront, 0.995);');
      };
    });
    g.add(live(new T.Mesh(new T.TubeGeometry(curve, 900, 0.75, 8, false), coreMat)), live(new T.Mesh(new T.TubeGeometry(curve, 450, 2.4, 8, false), haloMat)));
    // Más luz que nada en el valle: con el revelado, el río resplandece.
    const CORE_C = new T.Color(0xffe2a8), HALO_C = new T.Color(0xffb54a);
    onNight((n) => {
      coreMat.color.copy(CORE_C).multiplyScalar(HDR ? lerp(2.6, 5, n) : 1);
      haloMat.color.copy(HALO_C).multiplyScalar(HDR ? lerp(1.6, 2.6, n) : 1);
      haloMat.opacity = lerp(0.24, 0.34, n);
    });
    // La luz del río cae sobre el suelo y las orillas
    const rp = curve.getSpacedPoints(260);
    paintGround(rp, PADS.map((p) => ({ x: p.x, z: p.z, r: p.r + 10 })).concat(
      [196, 222, 248].map((z) => ({ x: riverX(z), z, r: 26 })),
      [0.15, 0.5, 0.85].map((f) => { const a = V(STAIR_A[0], 0, STAIR_A[1]).lerp(V(STAIR_B[0], 0, STAIR_B[1]), f); return { x: a.x, z: a.z, r: 26 }; })));
    // Paquetes de datos que viajan por la corriente
    const NP = LITE ? 60 : 120, pg = new T.BufferGeometry(), parr = new Float32Array(NP * 3), phase = Array.from({ length: NP }, () => rnd());
    pg.setAttribute('position', new T.BufferAttribute(parr, 3));
    const packetMat = new T.PointsMaterial({ size: 5, map: glowTex, color: 0xfff0c8, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    packetMat.defines = { NO_SLEEP: '' };
    const packets = new T.Points(pg, packetMat);
    const PK_C = new T.Color(0xfff0c8);
    onNight((n) => { packetMat.color.copy(PK_C).multiplyScalar(HDR ? lerp(2, 3.5, n) : 1); packetMat.size = lerp(5, 6.5, n); });
    packets.frustumCulled = false; g.add(live(packets));
    const tmp = V(0, 0, 0);
    animated.push((t) => {
      flowTex.offset.x = -t * 0.35;
      const f = GROUND.uFront.value;
      for (let i = 0; i < NP; i++) {
        const u = (phase[i] + t * 0.018) % 1;
        if (u < f) curve.getPointAt(u, tmp); else tmp.set(0, -500, 0);
        parr[i * 3] = tmp.x; parr[i * 3 + 1] = tmp.y; parr[i * 3 + 2] = tmp.z;
      }
      pg.attributes.position.needsUpdate = true;
    });

    // ---- Sus cuatro pasos ----
    const near = (v) => { let b = 0, bd = 1e9; rp.forEach((p, i) => { const d = p.distanceTo(v); if (d < bd) { bd = d; b = i; } }); return b / (rp.length - 1); };
    const U = [near(V(AQ_A.x, AQ_TOP - 10, AQ_A.z)), near(V(AQ_B.x, AQ_TOP + 3, AQ_B.z)), near(CUBE), 1], ks = [1, 1, 1, 1];
    const flow = () => { let f = 0; ks.forEach((k, i) => { f = lerp(f, U[i], k); }); GROUND.uFront.value = f; };
    const at = V(0, 0, 0).lerpVectors(AQ_A, AQ_B, 0.5);
    const dim = (s, k) => { s.visible = k > 0.02; s.scale.setScalar(s.userData.size * k); };
    [portalGlow, cubeGlow, lensGlow, ...gates.map((q) => q.gl)].forEach((s) => { s.userData.size = s.scale.x; });
    PARTS.flujo = {
      wake: { x: -14, z: -120, r: 170 },
      steps: [
        { at: V(px, ph + 46, pz + 10), r: 60, set(k) { ks[0] = k; portal.scale.y = 56 * Math.max(k, 0.02); portal.position.y = ph + 56 - 28 * k; dim(portalGlow, k); flow(); } },
        { at: V(at.x, 78, at.z), r: 48, set(k) { ks[1] = k; gates.forEach((q, i) => { const u = sstep(i * 0.22, i * 0.22 + 0.5, k); q.door.position.y = AQ_TOP + 8 + u * 17; dim(q.gl, u); }); flow(); } },
        { at: V(CUBE.x, CUBE.y + 24, CUBE.z), r: 46, set(k) { ks[2] = k; cubeK = sstep(0, 0.7, k); setCells(k); setLit(k); dim(cubeGlow, k); bm.userData.u.uOpacity.value = 0.95 * k; flow(); } },
        { at: V(OBS.x, OBS.y + OBS_TOP + 18, OBS.z), r: 46, set(k) { ks[3] = k; obsK = sstep(0.4, 1, k); lens.scale.setScalar(0.3 + 0.7 * obsK); dim(lensGlow, obsK); flow(); } },
      ],
    };
  })();

  // El monolito del mirador lleva tu nombre, con las tipografías de la web.
  function nameTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 1900;
    const g = c.getContext('2d');
    g.fillStyle = '#17140f'; g.fillRect(0, 0, 512, 1900);
    for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(255,240,210,${Math.random() * 0.035})`; g.fillRect(Math.random() * 512, Math.random() * 1900, 2, 2); }
    g.strokeStyle = '#d4a017'; g.lineWidth = 4; g.strokeRect(28, 28, 456, 1844);
    g.textAlign = 'center';
    g.fillStyle = '#f0ede8'; g.font = '400 132px "Instrument Serif", Georgia, serif';
    g.fillText('Daniel', 256, 800); g.fillText('Navarro', 256, 930); g.fillText('Delgado', 256, 1060);
    g.fillStyle = '#e8b820'; g.font = '500 25px "JetBrains Mono", monospace';
    g.fillText('FINANCE & TECHNOLOGY', 256, 1170);
    g.fillText('CONSULTANT', 256, 1210);
    g.fillRect(226, 1260, 60, 2);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  // Placa grabada: una o varias líneas sobre piedra oscura con filo de oro.
  function plateTexture(lines, w, h, size) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#1b1814'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d4a017'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#f2c94c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      g.font = '400 ' + size + 'px "Instrument Serif", Georgia, serif';
      g.fillText(l, w / 2, h * 0.5 + (i - (lines.length - 1) / 2) * size * 0.98, w - 60);
    });
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  const plateMat = (lines, w, h, size) => { const tx = plateTexture(lines, w, h, size); return std({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.7 }); };

  let nameMat = null;
  function buildPlaces() {
    // --- Inicio: el mirador ---
    // Alrededor del monolito, diez hitos: se enciende uno por cada lugar
    // despierto, así el mirador cuenta cómo va el valle.
    {
      const p = pad('inicio'), g = new T.Group(); g.position.set(p.x, p.h, p.z); scene.add(g);
      mesh(g, new T.CylinderGeometry(16, 17.5, 3, 40), MAT.stone, 0, 1.5, 0);
      mesh(g, new T.CylinderGeometry(19.5, 20.5, 1.6, 40), MAT.stoneLight, 0, 0.6, 0);
      mesh(g, new T.TorusGeometry(15.2, 0.35, 8, 64), MAT.gold, 0, 3.1, 0).rotation.x = Math.PI / 2;
      const nameTex = nameTexture();
      // El nombre brilla un poco por sí mismo: la cara queda a contraluz del sol.
      nameMat = std({ map: nameTex, emissive: 0xffffff, emissiveMap: nameTex, emissiveIntensity: 0.6, roughness: 0.6, metalness: 0.1 });
      const side = MAT.stoneDark;
      const mono = live(new T.Mesh(UNIT, [side, side, side, side, side, nameMat]));
      // La cara con el nombre (−z) mira hacia la cámara del mirador.
      mono.scale.set(7, 26, 1.6);
      const face = Math.atan2(-(SHOTS.inicio.cam[0] - p.x), -(SHOTS.inicio.cam[2] - p.z));
      mono.castShadow = SHADOWS; g.add(mono);
      const halo = glow(g, 0, 20, -3, 40, 0xffcf7a, 0.25);
      const seam = live(block(g, MAT.glow, 7.6, 0.5, 2.2, 0, 3.3, 0, face));
      const hz = [], sp = Math.PI * 2 / 10;
      for (let i = 0; i < 10; i++) {
        const a = i * sp + 0.3, x = Math.cos(a) * 13.4, z = Math.sin(a) * 13.4;
        block(g, MAT.stoneDark, 1.3, 3.4, 1.3, x, 4.6, z, -a);
        hz.push([x, 7.3, z]);
      }
      const tips = live(new T.InstancedMesh(new T.OctahedronGeometry(1, 0), MAT.glow, 10)); g.add(tips);
      const o = new T.Object3D();
      const pip = (i, k) => { const [x, y, z] = hz[i]; o.position.set(x, y + (1 - k) * -1.4, z); o.scale.setScalar(Math.max(k, 0.001) * 0.95); o.rotation.y = i; o.updateMatrix(); tips.setMatrixAt(i, o.matrix); tips.instanceMatrix.needsUpdate = true; };
      let k0 = 1, nn = 0;
      onNight((n) => { nn = n; });
      animated.push((t) => {
        const s = sstep(0, 1, k0);
        mono.position.y = lerp(11.5, 20, s) + Math.sin(t * 0.6) * 0.6 * s;
        mono.rotation.set(lerp(-0.22, 0, s), face, lerp(0.13, 0, s));
        nameMat.emissiveIntensity = lerp(0.6, 1.1, nn) * (0.25 + 0.75 * s);
        seam.scale.set(7.6 * s + 0.01, 0.5, 2.2);
      });
      for (let i = 0; i < 10; i++) pip(i, 1);
      PARTS.inicio = {
        wake: { x: p.x, z: p.z, r: 130 }, pip,
        steps: [{ at: V(p.x, p.h + 35, p.z), r: 26, set(k) { k0 = k; halo.scale.setScalar(40 * k + 0.01); } }],
      };
    }

    // --- Capacidades: cuatro torres que se montan solas ---
    {
      const steps = [];
      const tower = (id, top, set) => { const p = pad(id); steps.push({ at: V(p.x, p.h + top, p.z), r: 27, set }); };
      const heap = (r) => { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r; return [Math.cos(a) * d, Math.sin(a) * d]; };
      // T1 · Entender: una pila de losas que gira como un libro de cuentas
      const p1 = pad('t1'), g1 = new T.Group(); g1.position.set(p1.x, p1.h, p1.z); scene.add(g1);
      const slabs = [];
      for (let i = 0; i < 38; i++) { const [x, z] = heap(11); slabs.push({ p: [0, 2 + i * 2.3, 0], s: [15 - i * 0.12, 1.7, 7.5 - i * 0.05], ry: i * 0.13, p0: [x, 0.8 + i * 0.3, z], r0: [rrange(-0.25, 0.25), rnd() * 6.28, rrange(-0.25, 0.25)], d: i / 38 }); }
      const s1 = assembly(g1, UNIT, MAT.stoneLight, slabs.filter((_, i) => i % 7)), s1b = assembly(g1, UNIT, MAT.gold, slabs.filter((_, i) => !(i % 7)));
      const l1 = live(lamps(g1, [[0, 2 + 37 * 2.3 + 3, 0]], 2.2));
      tower('t1', 98, (k) => { s1(k); s1b(k); l1.visible = k > 0.95; });
      // T2 · Modelar: cubos dimensionales apilados, cada vez más pequeños
      const p2 = pad('t2'), g2 = new T.Group(); g2.position.set(p2.x, p2.h, p2.z); scene.add(g2);
      const fr = [];
      for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) fr.push({ geo: UNIT, m: M4(0, a, b, 1.08, 0.08, 0.08) }, { geo: UNIT, m: M4(a, 0, b, 0.08, 1.08, 0.08) }, { geo: UNIT, m: M4(a, b, 0, 0.08, 0.08, 1.08) });
      const frame = mergeGeos(fr), lv = [];
      let y = 0;
      for (let i = 0; i < 7; i++) { const s = 13 - i * 1.2, a = i * 0.9, r = i ? 12 : 0; lv.push({ p: [0, y + s / 2, 0], s: [s, s, s], ry: i * 0.35, p0: [Math.cos(a) * r, s / 2 - 1.5, Math.sin(a) * r], r0: [i ? 0.35 : 0, a, i ? -0.3 : 0], d: i / 7 }); y += s + 1.2; }
      const core = lv.filter((_, i) => i % 2 === 0).map((l) => Object.assign({}, l, { s: l.s.map((v) => v * 0.32) }));
      const s2 = assembly(g2, frame, MAT.gold, lv.filter((_, i) => i % 2 === 0)), s2b = assembly(g2, frame, MAT.stone, lv.filter((_, i) => i % 2)), s2c = assembly(g2, UNIT, MAT.glow, core);
      const l2 = live(lamps(g2, [[0, y + 2, 0]], 2.2));
      tower('t2', y + 14, (k) => { s2(k); s2b(k); s2c(k); l2.visible = k > 0.95; });
      // T3 · Construir: bloques en voladizo, audaces
      const p3 = pad('t3'), g3 = new T.Group(); g3.position.set(p3.x, p3.h, p3.z); scene.add(g3);
      const bl = [];
      for (let i = 0; i < 10; i++) {
        const off = (i % 2 ? 1 : -1) * (3 + (i % 3) * 1.6), a = i * 1.1, r = 11 + (i % 3) * 3;
        bl.push({ p: [i % 2 ? off : 0, 3.3 + i * 7, i % 2 ? 0 : off], s: [17, 6.5, 8], ry: i % 2 ? Math.PI / 2 : 0, p0: [Math.cos(a) * r, 1.6 + (i % 2) * 2, Math.sin(a) * r], r0: [rrange(-0.2, 0.2), a, rrange(-0.3, 0.3)], d: i / 10, m: i === 9 ? 2 : i % 3 ? 0 : 1 });
      }
      const s3 = [MAT.stone, MAT.stoneDark, MAT.gold].map((m, i) => assembly(g3, UNIT, m, bl.filter((b) => b.m === i)));
      const spine = live(block(g3, MAT.stoneDark, 5, 70, 5, 0, 35, 0)), l3 = live(lamps(g3, [[0, 76, 0]], 2.2));
      tower('t3', 90, (k) => { s3.forEach((s) => s(k)); const hh = lerp(9, 70, sstep(0, 0.7, k)); spine.scale.y = hh; spine.position.y = hh / 2; l3.visible = k > 0.95; });
      // T4 · Explicar: una torre con rampa en espiral y un libro que se abre
      const p4 = pad('t4'), g4 = new T.Group(); g4.position.set(p4.x, p4.h, p4.z); scene.add(g4);
      const col = live(mesh(g4, new T.CylinderGeometry(2.6, 3.6, 1, 16), MAT.stoneLight, 0, 36, 0)), rampa = [];
      for (let i = 0; i < 64; i++) { const a = i * 0.36, b = rnd() * 6.28, r = rrange(6, 13); rampa.push({ p: [Math.cos(a) * 6.2, 2 + i * 1.05, Math.sin(a) * 6.2], s: [4.2, 0.8, 2.2], ry: -a, p0: [Math.cos(b) * r, 0.5 + rnd() * 1.2, Math.sin(b) * r], r0: [rrange(-0.3, 0.3), rnd() * 6, rrange(-0.3, 0.3)], d: i / 64 }); }
      const s4 = assembly(g4, UNIT, MAT.stone, rampa);
      const book = live(new T.Group()); g4.add(book);
      const leaf = (s) => { const w = new T.Group(); w.position.y = 0.4; book.add(w); block(w, MAT.stoneLight, 12, 0.9, 16, 6.2 * s, 0, 0); [2.2, 4.4, 6.6, 8.8, 11].forEach((z) => block(w, MAT.stoneDark, 8.4, 0.12, 0.35, 6.4 * s, 0.5, z - 6.6)); return w; };
      const wl = leaf(-1), wr = leaf(1);
      block(book, MAT.gold, 0.8, 1.4, 16.6, 0, 0.2, 0);
      const bg = glow(book, 0, 5, 0, 30, 0xffd27a, 0.6);
      tower('t4', 92, (k) => {
        s4(k); const hh = lerp(13, 72, sstep(0, 0.75, k)); col.scale.y = hh; col.position.y = hh / 2; book.position.y = hh + 4;
        const a = lerp(1.45, 0.4, sstep(0.65, 1, k)); wl.rotation.z = -a; wr.rotation.z = a; bg.scale.setScalar(30 * sstep(0.7, 1, k) + 0.01);
      });
      [g1, g2, g3, g4].forEach((gg) => {
        mesh(gg, new T.CylinderGeometry(13.4, 14.4, 1.4, 24), MAT.stone, 0, 0.1, 0);
        lamps(gg, Array.from({ length: 10 }, (_, i) => [Math.cos(i * 0.628) * 12.6, 1.4, Math.sin(i * 0.628) * 12.6]));
      });
      PARTS.capacidades = { wake: { x: -168, z: -34, r: 165 }, steps };
    }

    // --- Caso 01: nueve agujas y un radar ---
    // La altura de cada aguja es un nivel de madurez, del 1 al 5; el radar
    // del suelo se redibuja con ellas.
    {
      const p = pad('caso1'), g = new T.Group(); g.position.set(p.x, p.h, p.z); scene.add(g);
      mesh(g, new T.CylinderGeometry(36, 38, 3, 9), MAT.stone, 0, 1.5, 0);
      mesh(g, new T.CylinderGeometry(24.5, 24.5, 0.5, 9), MAT.stoneDark, 0, 3.1, 0);
      const N = 9, ang = (i) => (i / N) * Math.PI * 2, RAD = (l) => 3.4 + l * 4;
      const cone = new T.ConeGeometry(3.6, 1, 4), tip = new T.ConeGeometry(1.5, 7, 4);
      const needles = [], rings = [];
      for (let l = 1; l <= 5; l++) for (let i = 0; i < N; i++) {
        const a = ang(i + 0.5), r = RAD(l) * Math.cos(Math.PI / N);
        rings.push({ p: [Math.cos(a) * r, 3.42, Math.sin(a) * r], s: [0.16, 0.16, 2 * RAD(l) * Math.sin(Math.PI / N)], ry: -a });
      }
      instanced(g, UNIT, MAT.gold, rings).castShadow = false;
      for (let i = 0; i < N; i++) {
        const a = ang(i), x = Math.cos(a) * 29.5, z = Math.sin(a) * 29.5;
        const sp = live(mesh(g, cone, MAT.stoneLight, x, 3, z)); sp.rotation.y = a;
        const tp = live(mesh(g, tip, MAT.gold, x, 3, z)), hl = glow(g, x, 3, z, 12, 0xffd27a, 0.8);
        mesh(g, new T.CylinderGeometry(4.4, 4.9, 1.4, 4), MAT.stoneDark, x, 3.6, z).rotation.y = a + Math.PI / 4;
        block(g, MAT.gold, 0.3, 0.2, 21, Math.cos(a) * 12.5, 3.42, Math.sin(a) * 12.5, Math.PI / 2 - a);
        needles.push({ sp, tp, hl, x, z });
        lamps(g, [[Math.cos(a) * 34.4, 3.9, Math.sin(a) * 34.4]], 1.1);
      }
      const pos = new Float32Array((N + 1) * 3), idx = [];
      for (let i = 0; i < N; i++) idx.push(N, (i + 1) % N, i);
      const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(pos, 3)); rg.setIndex(idx);
      const rm = live(new T.Mesh(rg, new T.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.5, side: T.DoubleSide, toneMapped: false, depthWrite: false })));
      rm.position.y = 3.6; rm.frustumCulled = false; g.add(rm);
      const edge = live(new T.InstancedMesh(UNIT, MAT.glow, N)); edge.frustumCulled = false; g.add(edge);
      glow(g, 0, 8, 0, 60, 0xffc860, 0.35);
      const lv = Array(N).fill(1), o = new T.Object3D();
      const hOf = (l) => 8 + l * 16.6;
      function level(i, l) {
        lv[i] = l;
        const q = needles[i], hh = hOf(l);
        q.sp.scale.y = hh; q.sp.position.y = 4 + hh / 2; q.tp.position.y = 4 + hh + 1.5; q.hl.position.y = 4 + hh + 5;
        for (let j = 0; j < N; j++) { const a = ang(j), r = RAD(lv[j]); pos[j * 3] = Math.cos(a) * r; pos[j * 3 + 1] = 0; pos[j * 3 + 2] = Math.sin(a) * r; }
        for (let j = 0; j < N; j++) {
          const n = (j + 1) % N, ax = pos[j * 3], az = pos[j * 3 + 2], bx = pos[n * 3], bz = pos[n * 3 + 2];
          o.position.set((ax + bx) / 2, 3.8, (az + bz) / 2); o.rotation.y = Math.atan2(bx - ax, bz - az); o.scale.set(0.55, 0.55, Math.hypot(bx - ax, bz - az)); o.updateMatrix(); edge.setMatrixAt(j, o.matrix);
        }
        edge.instanceMatrix.needsUpdate = true; rg.attributes.position.needsUpdate = true;
      }
      const RADAR_C = new T.Color(0xffc860);
      onNight((n) => { rm.material.color.copy(RADAR_C).multiplyScalar(HDR ? lerp(0.9, 2.2, n) : 1); });
      animated.push((t) => { rm.material.opacity = 0.42 + Math.sin(t * 1.3) * 0.1; });
      PARTS.caso1 = {
        wake: { x: p.x, z: p.z, r: 150 }, level, sample: [3, 4, 2, 5, 3, 2, 5, 4, 3],
        top: (i) => V(p.x + needles[i].x, p.h + 4 + hOf(lv[i]) + 8, p.z + needles[i].z),
        foot: (i) => V(p.x + needles[i].x, p.h + 4, p.z + needles[i].z),
      };
    }

    // --- Caso 02: la bóveda de las reglas ---
    // Cien celdas, una por regla. Al lucir todas, la puerta se abre.
    {
      const p = pad('caso2'), g = new T.Group(); g.position.set(p.x, p.h, p.z); scene.add(g);
      g.rotation.y = Math.PI / 2; // la fachada de las reglas mira al oeste, al sol del atardecer
      block(g, MAT.stoneDark, 52, 52, 52, 0, 26, 8);
      [[56, 3, 56, 0, 1.5, 8], [56, 2, 56, 0, 53, 8]].forEach(([w, h, d, x, y, z]) => block(g, MAT.stone, w, h, d, x, y, z));
      [-14, 0, 14].forEach((z) => [-26.6, 26.6].forEach((x) => block(g, MAT.stone, 2.4, 50, 3.4, x, 26, 8 + z)));
      // Aristas de luz: la bóveda se dibuja contra el cielo
      [[56.4, 0.6, 0.6, 0, 54.2, -20], [56.4, 0.6, 0.6, 0, 54.2, 36], [0.6, 0.6, 56.4, -28, 54.2, 8], [0.6, 0.6, 56.4, 28, 54.2, 8]].forEach(([w, h, d, x, y, z]) => block(g, MAT.lamp, w, h, d, x, y, z));
      const cellMat = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      const cells = live(new T.InstancedMesh(UNIT, cellMat, 100)); cells.receiveShadow = false; g.add(cells);
      const o = new T.Object3D(), c = new T.Color(), OFF = new T.Color(0x2a2115), ON = new T.Color(0xffbe55), ON2 = new T.Color(0xffe6ae);
      const warm = Array.from({ length: 100 }, () => rnd() < 0.32), cur = new Float32Array(100).fill(-1);
      let gain = 1, doorK = 1;
      const place = (i) => {
        const k = clamp(cur[i], 0, 1.4), col = i % 10, row = Math.floor(i / 10), open = sstep(0, 1, doorK);
        o.position.set((-19.8 + col * 4.4) * (1 + open * 0.05), 7.2 + row * 4.4, -18.3 - Math.sin(Math.min(k, 1) * Math.PI) * 2.6 - open * 0.5);
        o.scale.set(3.3, 3.3, 0.9); o.updateMatrix(); cells.setMatrixAt(i, o.matrix);
        c.copy(OFF).lerp(warm[i] ? ON2 : ON, Math.min(k, 1)); c.multiplyScalar(1 + Math.min(k, 1) * gain * (warm[i] ? 1.5 : 0.35)); cells.setColorAt(i, c);
      };
      const rule = (i, k) => { if (cur[i] === k) return; cur[i] = k; place(i); cells.instanceMatrix.needsUpdate = true; cells.instanceColor.needsUpdate = true; };
      onNight((n) => { gain = HDR ? lerp(0.5, 1.6, n) : 0.1; for (let i = 0; i < 100; i++) if (cur[i] >= 0) place(i); cells.instanceMatrix.needsUpdate = true; if (cells.instanceColor) cells.instanceColor.needsUpdate = true; });
      for (let i = 0; i < 100; i++) rule(i, 1);
      lamps(g, [-34, 34].flatMap((x) => [[x, 81, -30], [x, 2, -24]]), 1.6);
      block(g, MAT.stone, 8, 74, 8, -34, 37, -30); block(g, MAT.stone, 8, 74, 8, 34, 37, -30);
      block(g, MAT.stoneLight, 80, 8, 10, 0, 76, -30);
      block(g, MAT.gold, 81, 1, 10.4, 0, 71.5, -30);
      // Los dos cubos de cálculo: dos anillos que giran más deprisa cuanto
      // menos tardan (−80 % y −90 %).
      const r1 = live(mesh(g, new T.TorusGeometry(8, 0.8, 8, 48), MAT.gold, -14, 63, -30)), r2 = live(mesh(g, new T.TorusGeometry(8, 0.8, 8, 48), MAT.gold, 14, 63, -30));
      glow(g, 0, 26, -22, 70, 0xffb84a, 0.3);
      let spin = 0;
      animated.push((t, dt) => { spin += Math.min(dt || 0, 0.1) * (0.12 + doorK * 1.2); r1.rotation.y = spin; r2.rotation.y = -spin * 1.5; });
      g.updateMatrixWorld(true);
      PARTS.caso2 = {
        wake: { x: p.x, z: p.z, r: 150 }, rule, door(k) { doorK = k; for (let i = 0; i < 100; i++) place(i); cells.instanceMatrix.needsUpdate = true; },
        mesh: cells, cellAt: (i) => g.localToWorld(V(-19.8 + (i % 10) * 4.4, 7.2 + Math.floor(i / 10) * 4.4, -18.3)),
      };
    }

    // --- Trayectoria: una escalinata de cuatro terrazas ---
    // Cada terraza es un puesto; la escalera que las une, el paso de uno a otro.
    {
      const g = new T.Group(); scene.add(g);
      const A = V(STAIR_A[0], 0, STAIR_A[1]), B = V(STAIR_B[0], 0, STAIR_B[1]);
      const U = B.clone().sub(A).normalize(), W = V(U.z, 0, -U.x);   // subida y anchura
      const ry = Math.atan2(U.x, U.z), gap = A.distanceTo(B) / 3;
      const at = (u, w) => A.clone().addScaledVector(U, u).addScaledVector(W, w);
      const baseH = Math.max(height(A.x, A.z), 4), S = (i) => baseH + 10 + i * 17;
      const floor = (p, top) => Math.min(height(p.x, p.z), top) - 6;
      const put = (mat, w, h, d, u, wv, y) => { const p = at(u, wv); return block(g, mat, w, h, d, p.x, y, p.z, ry); };
      // Un tramo de escalera maciza (una sola pieza, de y0 a y1 entre u0 y u1)
      const stairs = (u0, u1, y0, y1, n) => {
        const du = (u1 - u0) / n, dy = (y1 - y0) / n;
        const bottom = Math.min(floor(at(u0, 0), y0), floor(at((u0 + u1) / 2, 0), y0), floor(at(u1, 0), y0)) - 4;
        const sh = new T.Shape();
        sh.moveTo(u0, bottom);
        for (let k = 0; k < n; k++) { sh.lineTo(u0 + k * du, y0 + (k + 1) * dy); sh.lineTo(u0 + (k + 1) * du, y0 + (k + 1) * dy); }
        sh.lineTo(u1, bottom);
        const geo = new T.ExtrudeGeometry(sh, { depth: 12, bevelEnabled: false });
        geo.translate(0, 0, -6);
        const m = mesh(g, geo, MAT.stoneLight, A.x, 0, A.z);
        m.rotation.y = Math.atan2(-U.z, U.x); // el eje x de la forma sigue la subida
      };
      stairs(-9 - 5 * 1.9, -9, baseH, S(0), 5);
      const steps = [], jobs = (DATA_BY.trayectoria || {}).items || [];
      for (let i = 0; i < 4; i++) {
        const u = i * gap, top = S(i), gr = floor(at(u, 0), top);
        put(MAT.stone, 30, top - 4 - gr, 12, u, 0, (top - 4 + gr) / 2);                 // pilar
        put(i === 3 ? MAT.stoneLight : MAT.stone, 40, 4, 18, u, 0, top - 2);             // terraza
        put(MAT.gold, 40.5, 0.8, 18.5, u, 0, top - 3.3);                                 // filo dorado
        lamps(g, [-18, -6, 6, 18].map((w) => { const q = at(u, w); return [q.x, top + 0.9, q.z]; }).concat([-18, 18].map((w) => { const q = at(u + 8, w); return [q.x, top + 0.9, q.z]; })), 0.9);
        if (i < 3) stairs(u + 9, u + gap - 9, top, S(i + 1), 8);
        // La estela del puesto: sale de la terraza con su fecha grabada
        const hh = 20 + i * 3, q = at(u, 12), st = live(new T.Group()); g.add(st);
        st.position.set(q.x, top, q.z); st.rotation.y = Math.atan2(-W.x, -W.z);
        const pm = plateMat((jobs[i] && jobs[i].plate) || [''], 384, 640, 150);
        block(st, MAT.stoneDark, 12.6, hh, 2, 0, hh / 2, 0);
        const fc = new T.Mesh(new T.PlaneGeometry(11.6, 11.6 * 640 / 384), pm); fc.position.set(0, hh - 10.4, 1.06); st.add(fc);
        block(st, MAT.gold, 13, 0.8, 2.6, 0, hh + 0.4, 0);
        const star = i === 3 ? mesh(st, new T.SphereGeometry(2.2, 16, 12), MAT.glow, 0, hh + 5, 0) : null, sg = i === 3 ? glow(st, 0, hh + 5, 0, 34, 0xffd27a, 0.8) : null;
        const plinth = floor(at(u, 12), top); // la estela dormida se esconde dentro del pilar
        steps.push({ at: V(q.x, top + hh + 9, q.z), r: 24, set(k) {
          const s = sstep(0, 1, k); st.position.y = lerp(Math.max(top - hh - 1, plinth - 4), top, s); pm.emissiveIntensity = 0.1 + s * 0.75;
          if (star) { star.scale.setScalar(sstep(0.6, 1, k) + 0.001); sg.scale.setScalar(34 * sstep(0.6, 1, k) + 0.001); }
        } });
      }
      PARTS.trayectoria = { wake: { x: -186, z: 184, r: 145 }, steps };
    }

    // --- Formación: tres puertas sobre el río ---
    {
      const g = new T.Group(); scene.add(g);
      const steps = [196, 222, 248].map((z, i) => {
        const x = riverX(z), hh = 44 + i * 5;
        [-19, 19].forEach((dx) => { block(g, MAT.stoneLight, 6, hh + 10, 6, x + dx, hh / 2 - 5, z); block(g, MAT.stone, 9, 4, 9, x + dx, 0.6, z); block(g, MAT.gold, 6.4, 0.8, 6.4, x + dx, hh - 6, z); });
        // El dintel, caído de un lado hasta que alguien cruza la puerta
        const top = live(new T.Group()); g.add(top);
        if (i === 0) { block(top, MAT.stone, 48, 6, 8, 0, 3, 0); block(top, MAT.gold, 48.4, 1, 8.4, 0, -0.2, 0); }
        if (i === 1) { const c = mesh(top, new T.ConeGeometry(26, 14, 4), MAT.stone, 0, 7.4, 0); c.rotation.y = Math.PI / 4; c.scale.z = 0.3; block(top, MAT.gold, 44, 1, 3, 0, 0.5, 0); }
        if (i === 2) { block(top, MAT.stone, 50, 5, 8, 0, 3, 0); mesh(top, new T.TorusGeometry(5, 0.7, 8, 40), MAT.gold, 0, 11, 0); }
        // Un velo de luz entre los pilares
        const veil = beamMat(0xffc766, 0.5, true), vm = live(new T.Mesh(new T.PlaneGeometry(32, hh), veil)); vm.position.set(x, hh / 2, z); g.add(vm);
        lamps(g, [[x - 19, 3.4, z - 5], [x + 19, 3.4, z - 5], [x - 19, 3.4, z + 5], [x + 19, 3.4, z + 5]], 1.2);
        return { at: V(x, hh + 20, z), r: 0, gate: { x, z, w: 17, h: hh }, set(k) {
          const s = sstep(0, 0.8, k), b = s <= 0 ? 0 : s >= 1 ? 1 : easeOutBack(s);
          top.position.set(lerp(x - 8, x, s), lerp(hh - 13, hh, b), lerp(z + 5, z, s)); top.rotation.set(0, lerp(0.16, 0, s), lerp(0.42, i === 2 ? 0.1 : 0, s));
          veil.userData.u.uOpacity.value = 0.55 * sstep(0.5, 1, k);
        } };
      });
      PARTS.formacion = { wake: { x: 4, z: 222, r: 130 }, steps };
    }

    // --- Certificaciones: un bosque de cristales, uno por certificación ---
    // Los colores salen de los itinerarios de cada una (ver "certs" en el
    // JSON). Dormidos están medio enterrados; despiertos flotan y suenan.
    {
      const p = pad('certificaciones'), g = new T.Group(); g.position.set(p.x, p.h, p.z); scene.add(g);
      mesh(g, new T.CylinderGeometry(6, 7, 3, 24), MAT.stone, 0, 1.5, 0);
      glow(g, 0, 5, 0, 30, 0xffd27a, 0.5);
      lamps(g, Array.from({ length: 12 }, (_, i) => [Math.cos(i * 0.5236) * 7.4, 3.2, Math.sin(i * 0.5236) * 7.4]), 0.8);
      const certs = (DATA_BY.certificaciones || {}).certs || [];
      const kind = (c) => c.t.length > 1 ? 'both' : c.t[0];
      const COL = { ia: 0xf0b429, both: 0xe07b3c, oracle: 0xc4532a, gestion: 0xfff0d2 }, ORDER = ['ia', 'both', 'oracle', 'gestion'];
      const order = certs.map((c, i) => i).sort((a, b) => ORDER.indexOf(kind(certs[a])) - ORDER.indexOf(kind(certs[b])) || a - b);
      const mat = std({ metalness: 0.35, roughness: 0.18, envMapIntensity: 1.3, flatShading: true });
      // Un cristal encendido luce su color aunque el suelo siga dormido
      mat.defines = Object.assign({ NO_SLEEP: '' }, mat.defines);
      const N = certs.length, litA = new T.InstancedBufferAttribute(new Float32Array(N).fill(1), 1), geo = new T.OctahedronGeometry(1, 0);
      geo.setAttribute('aLit', litA);
      const gainU = { value: 0.5 };
      onNight((n) => { gainU.value = lerp(0.4, 1.1, n) * (HDR ? 1.3 : 0.8); });
      mat.onBeforeCompile = (sh) => {
        withEnv(sh); sh.uniforms.uGain = gainU;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit;\nvarying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;\nuniform float uGain;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(dot(diffuseColor.rgb, vec3(0.33)) * vec3(0.3, 0.38, 0.6), diffuseColor.rgb, clamp(vLit * 2.0, 0.0, 1.0));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLit * uGain;');
      };
      const im = live(new T.InstancedMesh(geo, mat, N)); im.castShadow = SHADOWS; im.frustumCulled = false; g.add(im);
      const cs = Array(N), o = new T.Object3D(), col = new T.Color();
      order.forEach((ci, i) => {
        const a = i * 2.39996, r = 9 + Math.sqrt(i) * 5.6;
        cs[ci] = { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 10 + (i % 5) * 4.5 + rnd() * 6, h: 6.5 + rnd() * 3, ph: rnd() * 6.28, k: 1, hit: 0 };
        im.setColorAt(ci, col.set(COL[kind(certs[ci])]));
      });
      const crystalAt = (i, out) => { const q = cs[i]; return (out || V(0, 0, 0)).set(p.x + q.x, p.h + q.yy, p.z + q.z); };
      animated.push((t, dt) => {
        for (let i = 0; i < N; i++) {
          const q = cs[i], s = sstep(0, 1, q.k);
          q.hit = Math.max(0, q.hit - Math.min(dt || 0, 0.1) * 1.4); // recién tocado: brilla y tiembla
          q.yy = lerp(-q.h * 0.25, q.y, s) + Math.sin(t * 0.7 + q.ph) * 1.6 * s;
          o.position.set(q.x, q.yy, q.z); o.rotation.set(lerp(0.22, 0, s) * Math.cos(q.ph), t * 0.25 * s + q.ph + q.hit * q.hit * 5, lerp(0.22, 0, s) * Math.sin(q.ph));
          const w = 2.3 * (1 + q.hit * 0.35); o.scale.set(w, q.h * (1 + q.hit * 0.12), w); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
          litA.setX(i, s * (0.55 + q.hit * 2.2));
        }
        im.instanceMatrix.needsUpdate = true; litA.needsUpdate = true;
      });
      PARTS.certificaciones = { wake: { x: p.x, z: p.z, r: 140 }, crystals: cs, crystalAt, mesh: im, kindOf: (i) => kind(certs[i]) };
    }

    // --- Método: un círculo de cuatro piedras ---
    // La esfera visita las piedras en orden y, al cerrar el ciclo, ya no para.
    {
      const p = pad('metodo'), g = new T.Group(); g.position.set(p.x, p.h, p.z); scene.add(g);
      mesh(g, new T.CylinderGeometry(24, 25, 1, 48), MAT.stone, 0, 0.1, 0);
      mesh(g, new T.TorusGeometry(19, 0.5, 8, 80), MAT.gold, 0, 0.8, 0).rotation.x = Math.PI / 2;
      const ks = [1, 1, 1, 1], A4 = (i) => i * Math.PI / 2 + Math.PI / 4;
      const shake = [0, 0, 0, 0];
      const steps = ['1', '2', '3', '4'].map((label, i) => {
        const a = A4(i), x = Math.cos(a) * 19, z = Math.sin(a) * 19, hh = 30 + i * 3;
        const pm = plateMat([label], 256, 400, 250);
        const s = live(new T.Group()); s.position.set(x, 0, z); s.rotation.y = Math.atan2(-x, -z); g.add(s);
        block(s, MAT.stoneDark, 9, hh, 3, 0, hh / 2, 0);
        [1, -1].forEach((f) => { const fc = new T.Mesh(new T.PlaneGeometry(8.2, 8.2 * 400 / 256), pm); fc.position.set(0, hh - 8, 1.56 * f); if (f < 0) fc.rotation.y = Math.PI; s.add(fc); });
        block(s, MAT.gold, 9.4, 0.8, 3.4, 0, hh + 0.4, 0);
        animated.push((t, dt) => { shake[i] = Math.max(0, shake[i] - Math.min(dt || 0, 0.1) * 2); s.rotation.z = Math.sin(shake[i] * 26) * shake[i] * 0.05; });
        return { at: V(p.x + x, p.h + hh + 9, p.z + z), r: 15, set(k) { ks[i] = k; s.position.y = lerp(-hh * 0.42, 0, sstep(0, 1, k)); pm.emissiveIntensity = lerp(0.06, 0.85, k); } };
      });
      lamps(g, Array.from({ length: 24 }, (_, i) => [Math.cos(i * 0.2618) * 19, 1.5, Math.sin(i * 0.2618) * 19]), 0.75);
      const orb = live(mesh(g, new T.SphereGeometry(3, 24, 16), MAT.glow, 0, 12, 0)), og = glow(g, 0, 12, 0, 44, 0xffd27a, 0.85);
      let ang = 0, rad = 12, yy = 12;
      animated.push((t, dt) => {
        const all = ks.every((k) => k > 0.98), lastLit = ks.reduce((m, k, i) => k > 0.3 ? i : m, -1), e = 1 - Math.exp(-Math.min(dt || 0, 0.1) * 3.2);
        if (all) ang += Math.min(dt || 0, 0.1) * 0.9;
        else if (lastLit >= 0) { const w = A4(lastLit); ang += (w - ang) * e; }
        rad += ((lastLit < 0 ? 0 : 12) - rad) * e; yy += ((lastLit < 0 ? 4 : 13) - yy) * e;
        orb.position.set(Math.cos(ang) * rad, yy + Math.sin(t * 0.8) * 1.1, Math.sin(ang) * rad); og.position.copy(orb.position);
        const s = lastLit < 0 ? 0.55 : 1; orb.scale.setScalar(orb.scale.x + (s - orb.scale.x) * e); og.scale.setScalar(44 * orb.scale.x);
      });
      PARTS.metodo = { wake: { x: p.x, z: p.z, r: 130 }, steps, nudge(i) { shake[i] = 1; } };
    }

    // --- Contacto: el faro sobre el mar ---
    {
      const p = pad('faro'), g = new T.Group(); g.position.set(p.x, p.h, p.z); scene.add(g);
      mesh(g, new T.CylinderGeometry(9, 11, 5, 24), MAT.stone, 0, 2.5, 0);
      mesh(g, new T.CylinderGeometry(3.6, 5.2, 44, 24), MAT.stoneLight, 0, 27, 0);
      [16, 30].forEach(y => mesh(g, new T.CylinderGeometry(4.9 - y * 0.03, 5 - y * 0.03, 1.4, 24), MAT.gold, 0, y, 0));
      mesh(g, new T.CylinderGeometry(5.4, 4.6, 1.2, 24), MAT.stoneDark, 0, 49.6, 0);
      mesh(g, new T.TorusGeometry(5.2, 0.16, 6, 32), MAT.gold, 0, 52, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 12; i++) block(g, MAT.gold, 0.22, 2, 0.22, Math.cos(i * 0.5236) * 5.2, 51, Math.sin(i * 0.5236) * 5.2);
      const off = mesh(g, new T.CylinderGeometry(2.9, 2.9, 6, 16), MAT.stoneDark, 0, 53.4, 0); off.visible = true;
      const lantern = live(mesh(g, new T.CylinderGeometry(3, 3, 6, 16), MAT.glow, 0, 53.4, 0));
      mesh(g, new T.ConeGeometry(4.6, 5, 16), MAT.gold, 0, 58.9, 0);
      // La casa del farero, con su ventana encendida
      block(g, MAT.stoneLight, 10, 6, 7, 13, 2.6, -5, 0.4); const roof = mesh(g, new T.CylinderGeometry(0.1, 6.4, 4, 4), MAT.copper, 13, 7.6, -5); roof.rotation.y = 0.4 + Math.PI / 4; roof.scale.set(1.15, 1, 0.85);
      lamps(g, [[8.4, 3.2, -3], [9.6, 3.2, -7.6]], 1);
      const lg = glow(g, 0, 53.4, 0, 60, 0xffe0a0, 0.9);
      // Dos haces que barren el mar: tenues con luz, protagonistas de noche
      const bm = beamMat(0xffdca0, 0.5, true);
      let bn = 0.3, k0 = 1;
      const paint = () => { bm.userData.u.uOpacity.value = bn * k0; };
      onNight((n) => { bn = lerp(0.3, 0.95, n); paint(); });
      const beams = live(new T.Group()); beams.position.y = 53.4; g.add(beams);
      [0, Math.PI].forEach(a => {
        const b = new T.Mesh(new T.ConeGeometry(14, 260, 32, 1, true), bm);
        b.rotation.z = Math.PI / 2; b.position.x = 130; const w = new T.Group(); w.rotation.y = a; w.rotation.z = -0.06; w.add(b); beams.add(w);
      });
      lamps(g, Array.from({ length: 12 }, (_, i) => [Math.cos(i * 0.5236) * 10.2, 5.4, Math.sin(i * 0.5236) * 10.2]), 0.8);
      animated.push((t) => { beams.rotation.y = t * 0.55; });
      PARTS.contacto = { wake: { x: p.x, z: p.z, r: 130 }, steps: [{ at: V(p.x, p.h + 74, p.z), r: 30, set(k) { k0 = sstep(0.2, 1, k); lantern.visible = k > 0.15; lg.scale.setScalar(60 * k0 + 0.01); beams.visible = k > 0.15; paint(); } }] };
    }
  }

  // Dónde está cada lugar (ancla) y desde dónde se mira (cámara). Los textos
  // vienen del JSON, en el mismo orden.
  const H = (id) => pad(id).h;
  const SHOTS = {
    inicio: { anchor: [150, H('inicio') + 34, -262], cam: [196, H('inicio') + 32, -282], look: [146, H('inicio') + 17, -258], r: 60 },
    flujo: { anchor: [0, 70, -150], cam: [-215, 165, -205], look: [6, 26, -84], r: 110 },
    capacidades: { anchor: [-168, 80, -30], cam: [-40, 84, 160], look: [-172, 52, -40], r: 90 },
    caso1: { anchor: [168, H('caso1') + 90, -58], cam: [238, H('caso1') + 100, 48], look: [168, H('caso1') + 34, -56], r: 80 },
    caso2: { anchor: [150, H('caso2') + 80, 58], cam: [40, H('caso2') + 46, 4], look: [150, H('caso2') + 34, 60], r: 80 },
    trayectoria: { anchor: [-186, 80, 184], cam: [-284, 112, 92], look: [-186, 58, 184], r: 85 },
    formacion: { anchor: [0, 66, 222], cam: [84, 44, 146], look: [2, 28, 224], r: 75 },
    certificaciones: { anchor: [108, H('certificaciones') + 46, 258], cam: [42, H('certificaciones') + 34, 190], look: [108, H('certificaciones') + 18, 258], r: 70 },
    metodo: { anchor: [-96, H('metodo') + 44, 276], cam: [-44, H('metodo') + 40, 234], look: [-96, H('metodo') + 13, 276], r: 62 },
    contacto: { anchor: [78, 36 + 70, 382], cam: [14, 60, 316], look: [78, 68, 382], r: 80 },
  };

  // =========================================================
  //  REVELADO: resplandor, rayos de sol, tono de cine y grano
  // =========================================================
  // La escena se pinta en coma flotante (la luz puede pasar de 1) y después
  // se "revela": lo que brilla de verdad suelta un resplandor (bloom en
  // cadena, como el de las cámaras), el sol del atardecer abre rayos entre
  // las siluetas, y el tono ACES, una viñeta suave y un grano finísimo (que
  // además evita las bandas en el cielo nocturno) dan el acabado de cine.
  const FS_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const POST = HDR ? (function () {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    geo.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    const quad = new T.Mesh(geo); quad.frustumCulled = false;
    const fsScene = new T.Scene(); fsScene.add(quad);
    const fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // Antialiasing x4; x2 en pantallas muy grandes (la memoria crece con los píxeles).
    const big = window.screen.width * window.screen.height * Math.pow(Math.min(window.devicePixelRatio || 1, 1.5), 2) > 4.5e6;
    const sceneRT = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: LITE ? 0 : big ? 2 : 4 });
    const LEVELS = LITE ? 5 : 6;
    const mips = Array.from({ length: LEVELS }, () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }));
    const shaftRT = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
    const pass = (o) => new T.ShaderMaterial(Object.assign({ vertexShader: FS_VS, depthTest: false, depthWrite: false, fog: false }, o));
    const down = pass({
      uniforms: { tSrc: { value: null }, uTexel: { value: new T.Vector2() }, uPre: { value: 1 }, uThreshold: { value: 1 } },
      fragmentShader: `
        uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uPre, uThreshold;
        varying vec2 vUv;
        // Un píxel inválido (NaN o infinito) se descarta: si no, el desenfoque
        // lo extendería en una mancha negra con un halo blanco alrededor.
        vec3 s(vec2 o) { vec3 v = texture2D(tSrc, vUv + o * uTexel).rgb; return (v.r + v.g + v.b < 6e4) ? max(v, 0.0) : vec3(0.0); }
        void main() {
          vec3 c = (s(vec2(0.0)) * 4.0 + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) / 8.0;
          if (uPre > 0.5) {
            // Solo pasa lo que brilla por encima del umbral (con rodilla suave)
            float br = max(c.r, max(c.g, c.b)), knee = 0.5;
            float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
            soft = soft * soft / (4.0 * knee + 0.0001);
            c *= max(soft, br - uThreshold) / max(br, 0.0001);
            c = min(c, vec3(40.0));
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const up = pass({
      uniforms: { tSrc: { value: null }, uTexel: { value: new T.Vector2() } },
      blending: T.AdditiveBlending,
      fragmentShader: `
        uniform sampler2D tSrc; uniform vec2 uTexel;
        varying vec2 vUv;
        vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
        void main() {
          vec3 c = s(vec2(-1.0, 0.0)) + s(vec2(1.0, 0.0)) + s(vec2(0.0, -1.0)) + s(vec2(0.0, 1.0))
                 + (s(vec2(-0.5, -0.5)) + s(vec2(0.5, -0.5)) + s(vec2(-0.5, 0.5)) + s(vec2(0.5, 0.5))) * 2.0;
          gl_FragColor = vec4(c / 12.0, 1.0);
        }`,
    });
    // Rayos de sol: desenfoque radial de lo brillante hacia el sol
    const shaft = pass({
      uniforms: { tSrc: { value: null }, uSun: { value: new T.Vector2() }, uAspect: { value: 1 } },
      fragmentShader: `
        uniform sampler2D tSrc; uniform vec2 uSun; uniform float uAspect;
        varying vec2 vUv;
        void main() {
          vec2 dlt = (vUv - uSun) * (0.9 / 40.0), uv = vUv;
          vec3 acc = vec3(0.0); float w = 1.0;
          for (int i = 0; i < 40; i++) {
            uv -= dlt;
            vec2 dd = (uv - uSun) * vec2(uAspect, 1.0);
            acc += texture2D(tSrc, uv).rgb * w * (1.0 - smoothstep(0.0, 0.55, length(dd)));
            w *= 0.955;
          }
          gl_FragColor = vec4(acc / 40.0, 1.0);
        }`,
    });
    const comp = pass({
      uniforms: {
        tScene: { value: sceneRT.texture }, tBloom: { value: mips[0].texture }, tShaft: { value: shaftRT.texture },
        uBloom: { value: 0.5 }, uShaft: { value: 0 }, uExposure: { value: 1.1 }, uNight: { value: 0 }, uTime: { value: 0 },
      },
      fragmentShader: `
        uniform sampler2D tScene, tBloom, tShaft;
        uniform float uBloom, uShaft, uExposure, uNight, uTime;
        varying vec2 vUv;
        vec3 filmFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
        vec3 filmTone(vec3 color) {
          const mat3 IM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
          const mat3 OM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
          color *= uExposure / 0.6;
          return clamp(OM * filmFit(IM * color), 0.0, 1.0);
        }
        vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c)); }
        void main() {
          vec3 sc = texture2D(tScene, vUv).rgb;
          sc = (sc.r + sc.g + sc.b < 6e4) ? max(sc, 0.0) : vec3(0.0);
          vec3 c = sc + texture2D(tBloom, vUv).rgb * uBloom + texture2D(tShaft, vUv).rgb * uShaft * vec3(1.0, 0.82, 0.55);
          c = filmTone(c);
          // De noche, sombras un poco más frías; el oro sigue siendo oro
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(c, c * vec3(0.9, 0.97, 1.12), uNight * 0.6 * (1.0 - smoothstep(0.1, 0.6, l)));
          vec2 q = vUv - 0.5;
          c *= 1.0 - dot(q, q) * mix(0.55, 0.85, uNight);
          c = toSRGB(c);
          float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
          gl_FragColor = vec4(c + (g - 0.5) / 128.0, 1.0);
        }`,
    });
    const run = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); };
    const sunNdc = V(0, 0, 0);
    let W = 1, H = 1;
    return {
      comp,
      setSize(w, h) {
        W = w; H = h;
        sceneRT.setSize(w, h);
        mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
        shaftRT.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
      },
      render(time) {
        renderer.setRenderTarget(sceneRT);
        renderer.render(scene, camera);
        // Cadena de reducción (la primera, con umbral) ...
        let src = sceneRT.texture, sw = W, sh = H;
        for (let i = 0; i < LEVELS; i++) {
          down.uniforms.tSrc.value = src; down.uniforms.uTexel.value.set(1 / sw, 1 / sh); down.uniforms.uPre.value = i === 0 ? 1 : 0;
          run(down, mips[i]);
          src = mips[i].texture; sw = mips[i].width; sh = mips[i].height;
        }
        // ... los rayos de sol, si el sol está a la vista ...
        sunNdc.copy(ENV.uSunDir.value).multiplyScalar(2000).add(camera.position).project(camera);
        const vis = sunNdc.z < 1 ? sstep(1.6, 0.9, Math.max(Math.abs(sunNdc.x), Math.abs(sunNdc.y))) : 0;
        comp.uniforms.uShaft.value = LITE ? 0 : vis * (1 - sstep(0.1, 0.5, SKYU.uStars.value)) * lerp(0.5, 0.3, TOD.dawn);
        if (comp.uniforms.uShaft.value > 0.001) {
          shaft.uniforms.tSrc.value = mips[0].texture; shaft.uniforms.uSun.value.set(sunNdc.x * 0.5 + 0.5, sunNdc.y * 0.5 + 0.5);
          shaft.uniforms.uAspect.value = W / H;
          run(shaft, shaftRT);
        }
        // ... y la de ampliación, que suma cada nivel al de encima.
        renderer.autoClear = false;
        for (let i = LEVELS - 1; i > 0; i--) {
          up.uniforms.tSrc.value = mips[i].texture; up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
          run(up, mips[i - 1]);
        }
        renderer.autoClear = true;
        comp.uniforms.uTime.value = time;
        run(comp, null);
      },
    };
  })() : null;

  // ---- El agua como espejo ----
  // Una segunda cámara, bajo el agua y simétrica a la de verdad, pinta el
  // valle a media resolución; el agua lo muestra ondulado por sus ondas.
  // Solo en ordenadores (en móviles cuesta demasiado).
  let REFL = POST && !LITE ? (function () {
    const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
    const rc = new T.PerspectiveCamera();
    const plane = new T.Plane(), cp = new T.Vector4(), q = new T.Vector4();
    const fwd = V(0, 0, 0), upv = V(0, 0, 0), tgt = V(0, 0, 0);
    const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    WATER.u.tRefl.value = rt.texture;
    return {
      setSize(w, h) { rt.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); },
      render() {
        const c = camera.position;
        rc.position.set(c.x, 2 * WATER_Y - c.y, c.z);
        fwd.set(0, 0, -1).applyQuaternion(camera.quaternion); fwd.y *= -1;
        upv.set(0, 1, 0).applyQuaternion(camera.quaternion); upv.y *= -1;
        rc.up.copy(upv);
        rc.lookAt(tgt.copy(rc.position).add(fwd));
        rc.updateMatrixWorld();
        rc.matrixWorldInverse.copy(rc.matrixWorld).invert();
        const pm = rc.projectionMatrix;
        pm.copy(camera.projectionMatrix);
        pm.elements[8] *= -1; // el objetivo descentrado, también en espejo
        WATER.u.uReflMat.value.copy(bias).multiply(pm).multiply(rc.matrixWorldInverse);
        // Plano de corte oblicuo: nada de lo que hay bajo el agua sale en el reflejo
        plane.setFromNormalAndCoplanarPoint(V(0, 1, 0), V(0, WATER_Y, 0)).applyMatrix4(rc.matrixWorldInverse);
        cp.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        const e = pm.elements;
        q.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
        cp.multiplyScalar(2 / cp.dot(q));
        e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
        rc.projectionMatrixInverse.copy(pm).invert();
        WATER.mesh.visible = false;
        sky.position.copy(rc.position);
        ENV.uCam.value.copy(rc.position);
        renderer.setRenderTarget(rt);
        renderer.render(scene, rc);
        WATER.mesh.visible = true;
      },
    };
  })() : null;

  let frameNo = 0;
  function renderFrame(time) {
    // La hierba lejana no se dibuja (ni en el reflejo); las sombras, una vez
    // cada tres fotogramas: los edificios no van tan deprisa como para notarlo.
    if (SHADOWS) { renderer.shadowMap.autoUpdate = false; if (CAPTURE || frameNo % 3 === 0) renderer.shadowMap.needsUpdate = true; }
    frameNo++;
    if (REFL && WATER.u.uReflK.value > 0) { MEADOWS.forEach((m) => { m.g.visible = false; }); REFL.render(); }
    MEADOWS.forEach((m) => { m.g.visible = Math.hypot(camera.position.x - m.x, camera.position.z - m.z) < m.far; });
    sky.position.copy(camera.position);
    ENV.uCam.value.copy(camera.position);
    if (POST) POST.render(time);
    else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
  }

  // =========================================================
  //  LA LUZ: atardecer, noche, valle dormido y amanecer
  // =========================================================
  // Recibe cuánto hay de cada paleta (los cuatro pesos suman 1) y mueve todo
  // lo que cambia con la hora: cielo, sol o luna, niebla, tono y farolillos.
  const ENVMAPS = {};
  const lightDir = V(0, 0, 0), sunV = V(0, 0, 0), mixCol = new T.Color();
  const TOD = { day: 1, night: 0, sleep: 0, dawn: 0 };
  function applyTod(w) {
    MODES.forEach((m) => { TOD[m] = w[m] || 0; });
    const mixC = (k, out) => { mixCol.setRGB(0, 0, 0); MODES.forEach((m) => { if (TOD[m]) { const c = PALC[m][k]; mixCol.r += c.r * TOD[m]; mixCol.g += c.g * TOD[m]; mixCol.b += c.b * TOD[m]; } }); out.copy(mixCol); };
    const mixN = (k) => MODES.reduce((s, m) => s + PALC[m][k] * TOD[m], 0);
    const dark = TOD.night + TOD.sleep, n = clamp(TOD.night + TOD.sleep * 0.62, 0, 1);
    mixC('zenith', SKYU.uZenith.value); mixC('upper', SKYU.uUpper.value);
    mixC('toward', ENV.uHzToward.value); mixC('away', ENV.uHzAway.value); mixC('sun', ENV.uHzSun.value);
    ENV.uFogK.value = mixN('fogK'); ENV.uFogGlow.value = mixN('fogGlow');
    scene.fog.density = mixN('fog');
    SKYU.uStars.value = mixN('stars'); SKYU.uMoon.value = mixN('moon'); SKYU.uCloud.value = mixN('cloud');
    // De atardecer a noche, el sol se hunde tras las montañas del suroeste.
    // Con el valle dormido espera bajo el mar, al sureste, y sube con el
    // amanecer. La luz pasa a la luna cuando no hay sol.
    const east = TOD.sleep + TOD.dawn, sd = ENV.uSunDir.value;
    const westY = lerp(SUN_DIR.y, -0.14, sstep(0, 0.6, dark)), up = sstep(0.4, 1, TOD.dawn);
    sd.set(SUN_DIR.x, westY, SUN_DIR.z).multiplyScalar(1 - east);
    sd.addScaledVector(sunV.set(DAWN_DIR.x, lerp(-0.1, 0.12, up), DAWN_DIR.z), east).normalize();
    SKYU.uDisc.value = clamp(TOD.day + sstep(0.35, 0.7, TOD.dawn), 0, 1);
    lightDir.copy(sd); lightDir.y = Math.max(lightDir.y, 0.05) + 0.1 * up;
    lightDir.lerp(MOON_DIR, sstep(0.25, 0.8, dark)).normalize();
    sun.position.copy(lightDir).multiplyScalar(600).add(sun.target.position);
    mixC('light', sun.color); sun.intensity = mixN('lightI');
    mixC('hemiSky', hemi.color); mixC('hemiGround', hemi.groundColor); hemi.intensity = mixN('hemiI');
    if (POST) { POST.comp.uniforms.uExposure.value = mixN('exposure'); POST.comp.uniforms.uBloom.value = mixN('bloom'); POST.comp.uniforms.uNight.value = n; }
    else renderer.toneMappingExposure = mixN('exposure') * 1.08;
    if (ENVMAPS.day) {
      let best = 'day'; MODES.forEach((m) => { if (TOD[m] > TOD[best]) best = m; });
      scene.environment = Math.abs(TOD.day - 0.5) < 0.17 && Math.abs(TOD.night - 0.5) < 0.17 ? ENVMAPS.dusk : ENVMAPS[best];
    }
    if (WATER.u) WATER.u.uReflK.value = REFL ? 0.5 + 0.3 * n : 0;
    nightly.forEach((f) => f(n));
  }
  // El cielo ilumina y se refleja en los materiales (sin él, el oro metálico
  // se vería negro): un mapa de entorno por cada luz del valle.
  function buildEnvMaps() {
    const envScene = new T.Scene();
    envScene.add(new T.Mesh(new T.SphereGeometry(100, 48, 24), skyMat));
    const pmrem = new T.PMREMGenerator(renderer), maps = {};
    Object.entries({ day: { day: 1 }, dusk: { day: 0.5, night: 0.5 }, night: { night: 1 }, sleep: { sleep: 0.7, dawn: 0.3 }, dawn: { dawn: 1 } }).forEach(([k, w]) => {
      applyTod(w); maps[k] = pmrem.fromScene(envScene, 0.03, 0.1, 500).texture;
    });
    pmrem.dispose();
    Object.assign(ENVMAPS, maps);
  }

  // ---- LO QUE SE PUEDE TOCAR ----
  // Volúmenes invisibles (cilindros) alrededor de cada construcción.
  const pickGroup = new T.Group();
  const raycaster = new T.Raycaster();
  function buildPicks() {
    const PICK_GEO = new T.CylinderGeometry(1, 1, 1, 12);
    // place: id del lugar; step: el paso que activa, si es que activa uno
    const add = (place, step, x, y0, z, r, h) => {
      const m = new T.Mesh(PICK_GEO);
      m.scale.set(r, h, r); m.position.set(x, y0 + h / 2, z);
      m.userData.place = place; m.userData.step = step;
      pickGroup.add(m);
    };
    const P = (id) => pad(id);
    add('inicio', 0, P('inicio').x, P('inicio').h, P('inicio').z, 18, 38);
    add('flujo', 0, SPRING.x, 0, SPRING.z - 8, 32, 80);
    add('flujo', 2, CUBE.x, 0, CUBE.z, 24, CUBE.y + 22);
    add('flujo', 3, OBS.x, OBS.y, OBS.z, 16, 80);
    for (let i = 0; i <= 6; i++) { const p = AQ_A.clone().lerp(AQ_B, i / 6); add('flujo', 1, p.x, -6, p.z, 13, i % 2 ? 100 : 60); }
    ['t1', 't2', 't3', 't4'].forEach((id, i) => add('capacidades', i, P(id).x, P(id).h, P(id).z, 15, 92));
    for (let i = 0; i < 9; i++) { const f = PARTS.caso1.foot(i); add('caso1', i, f.x, f.y - 2, f.z, 6, 100); }
    add('caso1', -1, P('caso1').x, P('caso1').h, P('caso1').z, 26, 40);
    add('caso2', -1, P('caso2').x + 6, P('caso2').h, P('caso2').z, 40, 82);
    PARTS.trayectoria.steps.forEach((s, i) => add('trayectoria', i, s.at.x - 8, height(s.at.x, s.at.z) - 6, s.at.z - 8, 21, s.at.y - height(s.at.x, s.at.z) + 4));
    [196, 222, 248].forEach((z, i) => add('formacion', i, riverX(z), -4, z, 24, 70));
    add('certificaciones', -1, P('certificaciones').x, P('certificaciones').h, P('certificaciones').z, 46, 40);
    PARTS.metodo.steps.forEach((s, i) => add('metodo', i, s.at.x, P('metodo').h, s.at.z, 6.5, 42));
    add('metodo', -1, P('metodo').x, P('metodo').h, P('metodo').z, 14, 20);
    add('contacto', 0, P('faro').x, P('faro').h, P('faro').z, 13, 64);
    pickGroup.updateMatrixWorld(true);
  }
  const ndc = new T.Vector2();
  // Qué hay bajo un punto de la pantalla: { place, step, distance } o null.
  function pickAt(clientX, clientY, onlyPlace) {
    ndc.set(clientX / window.innerWidth * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const list = onlyPlace ? pickGroup.children.filter((m) => m.userData.place === onlyPlace) : pickGroup.children;
    const hits = raycaster.intersectObjects(list, false);
    const hit = hits.find((h) => h.object.userData.step >= 0) || hits[0];
    return hit && hits[0].distance < 900 ? { place: (onlyPlace ? hit : hits[0]).object.userData.place, step: hit.object.userData.step, distance: hits[0].distance } : null;
  }
  // Una pieza concreta de una malla repetida (una celda, un cristal).
  function pickInstance(mesh, clientX, clientY) {
    ndc.set(clientX / window.innerWidth * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(mesh, false)[0];
    return hit ? hit.instanceId : -1;
  }

  // ---- TAMAÑO Y CALIDAD ----
  const dbSize = new T.Vector2();
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; // el campo de visión lo ajusta world-play.js
    camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(dbSize);
    if (POST) POST.setSize(dbSize.x, dbSize.y);
    if (REFL) REFL.setSize(dbSize.x, dbSize.y);
  }
  // Si va lento, primero se renuncia al espejo del agua; después, a píxeles.
  // Devuelve false cuando ya no queda nada que quitar.
  function lowerQuality() {
    if (REFL) { REFL = null; WATER.u.uReflK.value = 0; return true; }
    if (pixelRatio > 0.7) { pixelRatio = Math.max(0.7, pixelRatio * 0.82); renderer.setPixelRatio(pixelRatio); resize(); return true; }
    return false;
  }
  // Lo que se calcula en la tarjeta gráfica sigue al reloj del mundo.
  function shaderTime(t, meteors) {
    SKYU.uTime.value = t; SKYU.uMeteor.value = meteors ? 1 : 0;
    WIND.uWind.value = t; FIRE.uTime.value = t;
    FIRE.uScale.value = dbSize.y / (2 * Math.tan(camera.fov * Math.PI / 360)) * 0.9;
  }
  function updateDust(t, p) {
    const { N, R, base, arr, geo } = dust;
    for (let i = 0; i < N; i++) {
      for (let a = 0; a < 3; a++) {
        const c = a === 0 ? p.x : a === 1 ? p.y : p.z;
        const drift = a === 1 ? t * 0.6 : t * (a === 0 ? 1.2 : 0.8);
        let v = base[i * 3 + a] + drift - c;
        v = ((v % (2 * R)) + 2 * R) % (2 * R) - R;
        arr[i * 3 + a] = c + v;
      }
    }
    geo.attributes.position.needsUpdate = true;
  }

  function buildValley() {
    buildPlaces();
    scene.updateMatrixWorld(true);
    mergeStatic(scene);
    buildPicks();
    buildEnvMaps();
    resize();
  }
  window.addEventListener('resize', resize);

  // Lo que usa world-play.js
  window.VALLE = {
    T, DATA, UI, params, CAPTURE, LITE, HDR, SHADOWS, coarse, reduceMotion, $, localHref,
    clamp, lerp, sstep, easeInOut, easeOutBack, V, rnd, rrange, simplex,
    scene, camera, renderer, canvas, animated, nightly, onNight, TOD, ENV, MAT, GROUND, WAKE_GLSL, withEnv, mergeGeos, M4, UNIT,
    glow, glowTex, beamMat, instanced, height, riverDist, riverX, PADS, pad, RIVER, WATER_Y, CUBE, OBS,
    PARTS, SHOTS, get riverCurve() { return riverCurve; },
    buildValley, applyTod, renderFrame, pickAt, pickInstance, resize, lowerQuality, shaderTime, updateDust,
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs.length, hdr: !!POST, mirror: !!REFL }),
  };
})();
