/* =========================================================
   MUNDO 3D: arranque con progreso real
   Descarga el motor (three.min.js, unos 600 KB) midiendo los bytes que
   llegan, y después carga, en orden, los archivos del mundo: los que
   nombra data-world, separados por espacios (el paisaje, el sonido, el
   pájaro y el juego). Mientras tanto, la línea de debajo de
   los botones de entrada dice qué está pasando y la barra de arriba y la
   del botón principal se llenan. No contiene textos visibles: las etapas
   están en los data-label-* de #loader, en el HTML de cada página.
   Si no se puede medir (abierto con doble clic, navegador antiguo...),
   carga todo con etiquetas <script> normales.
   ========================================================= */
(function () {
  'use strict';
  var me = document.currentScript;
  var src = me.dataset;
  var body = document.body;
  var bar = document.getElementById('loadBar');
  var meta = document.getElementById('loader');
  var buttons = [document.getElementById('startStory'), document.getElementById('startTour')];
  var restText = meta.textContent;
  var label = document.createElement('span');
  var pct = document.createElement('span');
  var shown = 0, finished = false;

  pct.className = 'w-loader-pct';
  pct.setAttribute('aria-hidden', 'true');
  meta.textContent = '';
  meta.append(label, ' ', pct);
  body.classList.add('booting');

  function stage(key) {
    var text = meta.getAttribute('data-label-' + key);
    if (text && label.textContent !== text) label.textContent = text;
  }
  // El progreso solo avanza: nunca retrocede aunque cambie la etapa.
  function show(p) {
    if (finished) return;
    shown = Math.max(shown, Math.min(1, p));
    bar.style.transform = 'scaleX(' + Math.max(0.04, shown) + ')';
    buttons.forEach(function (b) { b.style.setProperty('--load', shown.toFixed(3)); });
    pct.textContent = Math.round(shown * 100) + ' %';
  }
  function finish() {
    if (finished) return;
    show(1);
    finished = true;
    meta.textContent = restText;
    body.classList.remove('booting');
    watch.disconnect();
  }

  // El mundo marca sus etapas en <body>: loading (empieza a montar el
  // valle), ready (listo para entrar) y no-webgl (no se puede mostrar).
  var watch = new MutationObserver(function () {
    var c = body.classList;
    if (c.contains('ready') || c.contains('no-webgl')) finish();
    else if (c.contains('loading')) { stage('build'); show(0.92); }
  });
  watch.observe(body, { attributes: true, attributeFilter: ['class'] });

  function load(url, then) {
    var s = document.createElement('script');
    s.src = url;
    s.onload = s.onerror = then || null;
    body.appendChild(s);
  }
  // Uno detrás de otro: cada archivo usa lo que ha preparado el anterior.
  function loadWorld() {
    var files = src.world.split(' ');
    (function next() { if (files.length) load(files.shift(), next); })();
  }
  function startWorld() { stage('build'); show(0.88); loadWorld(); }

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }

  stage('engine');
  show(0);

  // Sin WebGL no hace falta el motor: world.js muestra directamente el aviso.
  if (!hasWebGL()) { loadWorld(); return; }

  var canMeasure = /^https?:$/.test(location.protocol) && window.fetch && window.ReadableStream && window.Blob && window.URL && URL.createObjectURL;
  if (!canMeasure) { show(0.3); load(src.three, startWorld); return; }

  fetch(src.three).then(function (res) {
    if (!res.ok || !res.body) throw new Error('motor');
    // Si el servidor comprime el archivo, content-length mide lo comprimido
    // y no lo que llega ya descomprimido: por eso se usa el mayor de los dos.
    var total = Math.max(+res.headers.get('content-length') || 0, +src.threeSize || 0);
    var reader = res.body.getReader(), parts = [], got = 0;
    function pump() {
      return reader.read().then(function (step) {
        if (step.done) return new Blob(parts, { type: 'text/javascript' });
        parts.push(step.value);
        got += step.value.length;
        if (total) show(0.85 * got / total);
        return pump();
      });
    }
    return pump();
  }).then(function (blob) {
    var url = URL.createObjectURL(blob);
    load(url, function () { URL.revokeObjectURL(url); startWorld(); });
  }).catch(function () {
    // Cualquier fallo al medir: se carga como siempre.
    load(src.three, startWorld);
  });
})();
