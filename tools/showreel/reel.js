// Une las tres piezas (la película, el motor de imagen y los textos) y
// ofrece a render.js lo que necesita para grabar fotograma a fotograma.
(() => {
  'use strict';
  const q = new URLSearchParams(location.search), V = q.get('fmt') === 'v', lang = q.get('lang') === 'en' ? 'en' : 'es';
  const W = V ? 1080 : 1920, H = V ? 1920 : 1080, $ = id => document.getElementById(id);
  document.documentElement.lang = lang;
  document.body.classList.toggle('v', V);
  $('stage').style.width = $('plate').style.width = W + 'px'; $('stage').style.height = $('plate').style.height = H + 'px';
  $('plate').hidden = true;
  let film, engine, type;
  const load = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('No se puede leer ' + src)); i.src = src; });

  window.reelReady = (async () => {
    await Promise.all(['400 100px "Instrument Serif"', 'italic 400 100px "Instrument Serif"', '500 40px Manrope', '600 40px Manrope', '700 40px Manrope', '500 40px "JetBrains Mono"'].map(f => document.fonts.load(f, 'Aá0?')));
    film = window.createFilm(V, W, H);
    type = window.createType($('type'), film, window.CONTENT[lang], V);
    type.measure(); type.render(0);
    if (q.has('t')) await drawAll(parseFloat(q.get('t')));
    if (q.has('play')) { const t0 = performance.now(); const loop = n => { drawAll((n - t0) / 1000 % film.DURATION); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
    return { duration: film.DURATION, world: film.T.world, W, H };
  })();

  const eng = () => engine || (engine = window.createEngine($('picture'), W, H));
  // Plano del mundo 3D para el tramo correspondiente (una imagen por fotograma)
  window.setWorld = async src => eng().setPicture(await load(src));
  // 1) La imagen sin textos, igual para los dos idiomas → JPEG
  window.drawPicture = (t, shutter, quality) => { eng().draw(film.frame(t, shutter)); return $('picture').toDataURL('image/jpeg', quality); };
  // 2) Esa imagen con los textos de un idioma encima
  window.drawType = async (t, src) => { const p = $('plate'); p.hidden = false; $('picture').style.display = 'none'; p.src = src; await p.decode(); type.render(t); };
  async function drawAll(t) { eng().draw(film.frame(t)); type.render(t); }
  window.drawAll = drawAll;
})();
