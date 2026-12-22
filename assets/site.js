// Comportamiento compartido por las dos versiones de la web (index.html y
// en/index.html). Aquí no hay textos visibles: los que cambian con el idioma
// se leen del HTML de cada página (atributos data-).
//
// El valle de la portada está en assets/journey.js, y las demostraciones (el
// modelo, la comparación de tiempos y el mapa de madurez), en assets/demos.js.

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// ---- AÑO DEL PIE ----
// El año escrito en el HTML es el respaldo por si no hay JS.
const footerYear = $('#footerYear');
if (footerYear) footerYear.textContent = new Date().getFullYear();

// ---- ENLACES A CARPETAS EN LOCAL ----
// En la web publicada, "en/" o "explora/" llevan a la página de esa carpeta.
// Al abrir el archivo con doble clic (file://) no hay servidor que añada el
// index.html, y el navegador mostraría una carpeta: se completa la ruta.
if (location.protocol === 'file:') {
  $$('a.lang-switch, a[data-folder]').forEach(a => {
    a.setAttribute('href', a.getAttribute('href').replace(/\/(#.*)?$/, '/index.html$1'));
  });
}

// ---- BARRA DE NAVEGACIÓN ----
const navbar = $('#navbar');
const navProgress = $('#navProgress');
const journey = $('#journey');
const contact = $('#contact');

const navLinksEl = $('#navLinks');
const navSections = $$('a[href^="#"]', navLinksEl)
  .map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }))
  .filter(s => s.section);
const stepLinks = $$('.skills-steps a')
  .map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }));

// Marca, de una lista de enlaces, el de la última sección que ya ha pasado
// por la línea dada (en píxeles desde arriba).
function markCurrent(list, line, value) {
  let current = null;
  list.forEach(item => { if (item.section.getBoundingClientRect().top <= line) current = item; });
  list.forEach(item => {
    if (item === current) item.link.setAttribute('aria-current', value);
    else item.link.removeAttribute('aria-current');
  });
}

// Un solo listener de scroll para todo lo que depende de él, con el trabajo
// aplazado a un fotograma.
let scrollQueued = false;
function onScrollFrame() {
  scrollQueued = false;
  const y = window.scrollY, h = navbar.offsetHeight;
  navbar.classList.toggle('at-top', y < 24);
  // La portada, los pasos y el contacto son oscuros en los dos temas: sobre
  // ellos la barra va en tinta.
  const onJourney = journey && journey.getBoundingClientRect().bottom > h / 2;
  const onContact = contact && contact.getBoundingClientRect().top < h / 2;
  navbar.classList.toggle('over-dark', Boolean(onJourney || onContact));

  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  navProgress.style.transform = `scaleX(${scrollable > 0 ? Math.min(y / scrollable, 1) : 0})`;

  markCurrent(navSections, y >= scrollable - 2 ? window.innerHeight : window.innerHeight * 0.35, 'true');
  markCurrent(stepLinks, window.innerHeight * 0.55, 'step');
}
function queueScroll() {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(onScrollFrame);
}
window.addEventListener('scroll', queueScroll, { passive: true });
window.addEventListener('resize', queueScroll, { passive: true });
window.addEventListener('load', queueScroll);
onScrollFrame();

// ---- CAMBIO DE IDIOMA ----
// Lleva a la misma sección en la otra versión, no al principio.
$('.lang-switch').addEventListener('click', (e) => {
  const passed = $$('main section[id], main article[id]')
    .filter(el => el.id !== 'hero' && el.getBoundingClientRect().top <= window.innerHeight * 0.35);
  e.currentTarget.hash = passed.length ? passed[passed.length - 1].id : '';
});

// ---- TEMA ----
// El estado real (claro u oscuro) ya lo decidió, sin destello, el script del
// <head>. Aquí se sincronizan la etiqueta y aria-pressed, y se guarda la
// elección del visitante. El valle de la portada pasa solo de tarde a noche.
const THEME_KEY = 'theme';
const themeLabel = $('#themeLabel');
const themeToggle = $('#themeToggle');
const isDarkTheme = () => document.documentElement.getAttribute('data-theme') === 'dark';

function applyTheme(isDark) {
  if (isDark) document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  themeLabel.textContent = isDark ? themeToggle.dataset.labelLight : themeToggle.dataset.labelDark;
  themeToggle.setAttribute('aria-pressed', String(isDark));
}
applyTheme(isDarkTheme());

function toggleTheme() {
  const isDark = !isDarkTheme();
  // Fundido corto entre un tema y otro, salvo sobre la portada: allí el
  // cambio lo cuenta el propio valle, con el sol que pasa a luna.
  const onHero = journey && journey.classList.contains('is-live') && window.scrollY < window.innerHeight * 0.6;
  if (document.startViewTransition && !reduceMotion.matches && !onHero) {
    document.startViewTransition(() => applyTheme(isDark));
  } else {
    applyTheme(isDark);
  }
  try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (e) {}
}
themeToggle.addEventListener('click', toggleTheme);

// Si el visitante nunca ha elegido, se siguen los cambios del sistema.
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  let stored = null;
  try { stored = localStorage.getItem(THEME_KEY); } catch (err) {}
  if (!stored) applyTheme(e.matches);
});

// ---- MENÚ MÓVIL ----
const hamburger = $('#hamburger');

function setMenuOpen(isOpen) {
  if (isOpen === navLinksEl.classList.contains('open')) return;
  navLinksEl.classList.toggle('open', isOpen);
  hamburger.setAttribute('aria-expanded', String(isOpen));
  hamburger.setAttribute('aria-label', isOpen ? hamburger.dataset.labelClose : hamburger.dataset.labelOpen);
  // Con el panel abierto, la página no se desplaza por detrás.
  document.body.style.overflow = isOpen ? 'hidden' : '';
  if (isOpen) $('a', navLinksEl).focus();
}
hamburger.addEventListener('click', () => setMenuOpen(!navLinksEl.classList.contains('open')));
$$('a', navLinksEl).forEach(a => a.addEventListener('click', () => setMenuOpen(false)));
$('.nav-logo').addEventListener('click', () => setMenuOpen(false));
window.matchMedia('(min-width: 1021px)').addEventListener('change', () => setMenuOpen(false));

// Escape cierra el menú y devuelve el foco al botón; el tabulador recorre
// los enlaces y el propio botón, sin salir detrás del panel.
document.addEventListener('keydown', (e) => {
  if (!navLinksEl.classList.contains('open')) return;
  if (e.key === 'Escape') {
    setMenuOpen(false);
    hamburger.focus();
  } else if (e.key === 'Tab') {
    const stops = [...$$('a', navLinksEl), hamburger];
    const i = stops.indexOf(document.activeElement);
    e.preventDefault();
    stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
  }
});

// ---- VENTANAS ----
// Las tres (resumen, buscador y vídeo) son <dialog>: el navegador atrapa el
// foco, cierra con Escape y devuelve el foco a quien la abrió. Aquí se añade
// cerrar al pulsar fuera y no desplazar la página por detrás.
const canDialog = typeof HTMLDialogElement === 'function' && 'showModal' in HTMLDialogElement.prototype;

function openDialog(dialog) {
  dialog.showModal();
  document.body.style.overflow = 'hidden';
}
$$('dialog').forEach(dialog => {
  dialog.addEventListener('close', () => { document.body.style.overflow = ''; });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
});

// ---- COPIAR AL PORTAPAPELES ----
// El correo y el resumen comparten botón: nace oculto y solo aparece si el
// navegador deja copiar. Los textos vienen de sus atributos data-.
function setupCopy(btn, getText) {
  if (!btn || !navigator.clipboard || !window.isSecureContext) return;
  const label = $('span', btn);
  let timer = 0;
  btn.hidden = false;
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(getText());
      label.textContent = btn.dataset.labelDone;
    } catch (e) {
      label.textContent = btn.dataset.labelFail;
    }
    clearTimeout(timer);
    timer = setTimeout(() => { label.textContent = btn.dataset.label; }, 2400);
  });
}
const copyMail = $('#copyMail');
setupCopy(copyMail, () => copyMail.dataset.copy);

// ---- EN 30 SEGUNDOS ----
// Sin JS, el botón descarga el CV. Con JS abre el resumen, que también tiene
// dirección propia (…/#30s) para poder enviarlo.
(function initBrief() {
  const dialog = $('#brief');
  if (!dialog || !canDialog) return;
  $$('[data-brief]').forEach(link => link.addEventListener('click', (e) => {
    e.preventDefault();
    openDialog(dialog);
  }));
  if (location.hash === '#30s') openDialog(dialog);
  window.addEventListener('hashchange', () => { if (location.hash === '#30s' && !dialog.open) openDialog(dialog); });

  // El resumen copiado lleva cada punto en su línea y la dirección de la web.
  setupCopy($('#briefCopy'), () => {
    const clean = (el) => el.textContent.replace(/\s+/g, ' ').trim();
    return [clean($('h2', dialog)), clean($('.brief-role', dialog)), '']
      .concat($$('.brief-points li', dialog).map(li => '• ' + clean(li)))
      .concat('', $('link[rel="canonical"]').href, copyMail.dataset.copy)
      .join('\n');
  });
})();

// ---- PORTADA PERSONALIZADA ----
// Con ?para=Empresa (o ?for=Company) en la dirección, la portada saluda a
// quien recibe el enlace. Solo texto, corto y sin símbolos.
(function initFor() {
  const params = new URLSearchParams(location.search);
  const name = (params.get('para') || params.get('for') || '').replace(/[^\p{L}\p{N} &.,'’-]/gu, '').trim().slice(0, 40);
  const status = $('#heroStatus');
  if (name && status) status.textContent = status.dataset.for.replace('{x}', name);
})();

// ---- BUSCADOR ----
// Busca en el texto que ya está en la página. Cada bloque con data-find
// (pasos, proyectos, puestos y formación) es un resultado posible, y cada
// certificación también. No se envía nada a ningún sitio.
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const squeeze = (s) => s.replace(/\s+/g, ' ').trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Las palabras se buscan por su principio: «ia» encuentra «IA», no «financiera».
const wordRe = (term) => new RegExp('(^|[^a-z0-9])(' + escapeRe(plain(term)) + ')');

const finder = (function initFinder() {
  const dialog = $('#finder');
  if (!dialog || !canDialog) return null;
  const input = $('#finderInput'), list = $('#finderList'), count = $('#finderCount'), tries = $('#finderTry');
  let index = null;

  function buildIndex() {
    index = $$('[data-find]').map(el => {
      const title = $('h3', el);
      const parts = $$('p, dd, li, small', el)
        .filter(p => !p.closest('figure') && !(p.matches('li, dd') && $('p, li', p)))
        .map(p => ({ el: p, text: squeeze(p.textContent) }));
      return { el, kind: el.dataset.find, title: squeeze(title.textContent), parts };
    }).concat($$('.cert-item').map(el => {
      const issuer = $('h3', el.closest('.cert-group')).textContent;
      return { el, kind: dialog.dataset.certs, title: squeeze($('.cert-name', el).textContent), parts: [{ el, text: issuer + ', ' + squeeze($('.cert-meta', el).textContent) }] };
    }));
    index.forEach(item => {
      item.flat = plain(item.title);
      item.parts.forEach(p => { p.flat = plain(p.text); });
      item.all = item.flat + ' ' + item.parts.map(p => p.flat).join(' ');
    });
  }

  // query admite alternativas separadas por «|» (las usan las herramientas).
  function search(query) {
    if (!index) buildIndex();
    const options = query.split('|').map(o => squeeze(o)).filter(Boolean)
      .map(o => query.includes('|') ? [wordRe(o)] : o.split(' ').map(wordRe));
    return index.map(item => {
      const words = options.find(ws => ws.every(w => w.test(item.all)));
      if (!words) return null;
      const inTitle = words.every(w => w.test(item.flat));
      const part = item.parts.find(p => words.every(w => w.test(p.flat))) || item.parts.find(p => words.some(w => w.test(p.flat))) || item.parts[0];
      return { item, part, words, score: inTitle ? 0 : 1 };
    }).filter(Boolean).sort((a, b) => a.score - b.score);
  }

  // Trozo de texto alrededor de la primera coincidencia, con ella marcada.
  // plain() conserva la longitud (quita solo las tildes ya separadas), así
  // que las posiciones valen para el texto original.
  function snippet(target, text, words) {
    const src = text.normalize('NFC'), flat = plain(src);
    const same = flat.length === src.length;
    const m = same ? words.map(w => w.exec(flat)).find(Boolean) : null;
    if (!m) { target.textContent = src.length > 170 ? src.slice(0, 170).trim() + '…' : src; return; }
    const at = m.index + m[1].length, end = at + m[2].length;
    const from = at < 80 ? 0 : src.indexOf(' ', at - 70) + 1;
    const to = Math.min(src.length, from + 190);
    target.append((from ? '…' : '') + src.slice(from, at));
    const mark = document.createElement('mark');
    mark.textContent = src.slice(at, end);
    target.append(mark, src.slice(end, to) + (to < src.length ? '…' : ''));
  }

  function render() {
    const q = squeeze(input.value);
    const query = input.dataset.query && input.dataset.shown === q ? input.dataset.query : q;
    list.textContent = '';
    tries.hidden = q.length > 0;
    if (q.length < 2) { count.textContent = ''; return; }
    const found = search(query);
    count.textContent = found.length === 0 ? dialog.dataset.none.replace('{q}', q)
      : found.length === 1 ? dialog.dataset.one : dialog.dataset.many.replace('{n}', found.length);
    found.slice(0, 30).forEach(({ item, part, words }) => {
      const li = document.createElement('li'), a = document.createElement('a');
      const kind = document.createElement('small'), title = document.createElement('b'), text = document.createElement('span');
      kind.textContent = item.kind;
      snippet(title, item.title, words.filter(w => w.test(item.flat)).length ? words : []);
      if (part) snippet(text, part.text, words);
      a.href = '#' + ((item.el.id || (item.el.closest('section') || {}).id) || '');
      a.append(kind, title, text);
      a.addEventListener('click', (e) => { e.preventDefault(); goTo(part ? part.el : item.el, item.el); });
      li.append(a);
      list.append(li);
    });
  }

  function goTo(el, box) {
    dialog.close();
    if (el.matches('.cert-item') && el.hidden) { const all = $('.filter[data-filter="all"]'); if (all) all.click(); }
    const fold = el.closest('details');
    if (fold) fold.open = true;
    const block = el.offsetHeight ? el : box;
    block.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    block.classList.remove('is-found');
    void block.offsetWidth;
    block.classList.add('is-found');
    block.setAttribute('tabindex', '-1');
    block.focus({ preventScroll: true });
    setTimeout(() => block.classList.remove('is-found'), 2600);
  }

  function open(shown = '', query = '') {
    input.value = shown;
    input.dataset.shown = shown;
    input.dataset.query = query;
    setMenuOpen(false);
    if (!dialog.open) openDialog(dialog);
    render();
    input.focus();
    if (shown) input.select();
  }

  input.addEventListener('input', render);
  // Intro abre el primer resultado; las flechas recorren la lista.
  dialog.addEventListener('keydown', (e) => {
    const links = $$('a', list);
    if (e.key === 'Escape' && e.target === input) {
      e.preventDefault();                                     // si no, el primer Escape solo borra el texto
      dialog.close();
    } else if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      if (links[0]) links[0].click();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && links.length) {
      e.preventDefault();
      const i = links.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
      (i < 0 ? input : links[Math.min(i, links.length - 1)]).focus();
    }
  });
  $$('button', tries).forEach(b => b.addEventListener('click', () => { input.value = b.textContent; render(); input.focus(); }));

  const opener = $('#finderOpen');
  opener.hidden = false;
  opener.addEventListener('click', () => open());
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
    const shortcut = (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k');
    if (!shortcut || $('dialog[open]')) return;
    e.preventDefault();
    open();
  });
  return { open, search };
})();

// ---- HERRAMIENTAS ----
// Solo se pueden pulsar las que tienen al menos una prueba en la página.
if (finder) {
  $$('#toolList li').forEach(li => {
    const hits = finder.search(li.dataset.q + '|').filter(h => !h.item.el.closest('.journey'));
    if (!hits.length) return;
    const name = squeeze($('span', li).textContent);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.append(...li.childNodes);
    btn.addEventListener('click', () => finder.open(name, li.dataset.q + '|'));
    li.append(btn);
  });
}

// ---- PUESTO ACTUAL ----
// La barra del puesto actual llega hasta el mes en curso.
(function initRoles() {
  const roles = $('#roles');
  if (!roles) return;
  const now = new Date();
  const months = Math.max(30, (now.getFullYear() - 2024) * 12 + now.getMonth() - 6 + 1);
  roles.style.setProperty('--total', months);
  const current = $('.role--now', roles);
  current.style.setProperty('--len', months - Number(current.style.getPropertyValue('--from')));
})();

// ---- BLOQUES PLEGABLES AL IMPRIMIR ----
// Un <details> cerrado no se imprime: se abren antes y se devuelven después.
window.addEventListener('beforeprint', () => $$('details').forEach(d => { d.dataset.wasOpen = String(d.open); d.open = true; }));
window.addEventListener('afterprint', () => $$('details').forEach(d => { d.open = d.dataset.wasOpen === 'true'; }));

// ---- CERTIFICACIONES ----
// Todo sale del índice del HTML: añadir o quitar una entrada actualiza los
// filtros, el gráfico, el título y el resumen sin tocar ningún número.
(function initCerts() {
  const index = $('#certIndex'), toolbar = $('#certToolbar'), chart = $('#certChart');
  if (!index || !toolbar) return;
  const items = $$('.cert-item', index), groups = $$('.cert-group', index), filters = $$('.filter', toolbar);
  const counter = $('#certCount');
  const matches = (el, filter) => filter === 'all' || (el.dataset.track || '').split(/\s+/).includes(filter);
  const set = (sel, value) => { const el = $(sel); if (el) el.textContent = value; };

  filters.forEach(btn => { $('i', btn).textContent = items.filter(i => matches(i, btn.dataset.filter)).length; });
  set('#certBig', items.length);
  set('#certTotalHero', items.length);
  set('#certAiHero', items.filter(i => matches(i, 'ia')).length);
  set('#certIssuers', groups.length);

  // El gráfico: una columna por mes, una cuenta por certificación.
  const monthOf = (el) => { const [y, m] = $('time', el).getAttribute('datetime').split('-').map(Number); return y * 12 + m - 1; };
  const first = Math.min(...items.map(monthOf)), last = Math.max(...items.map(monthOf));
  const dots = new Map();
  const tip = document.createElement('p');
  tip.className = 'cert-tip';
  for (let m = first; m <= last; m++) {
    const col = document.createElement('div');
    col.className = 'cert-month';
    items.filter(i => monthOf(i) === m).forEach(item => {
      const dot = document.createElement('i');
      dot.className = 'cert-dot';
      dot.dataset.track = item.dataset.track;
      dot.style.setProperty('--m', m - first);
      dot.addEventListener('pointerenter', () => {
        tip.textContent = squeeze($('.cert-name', item).textContent);
        const small = document.createElement('small');
        small.textContent = squeeze($('h3', item.closest('.cert-group')).textContent) + ', ' + $('time', item).textContent;
        tip.append(small);
        const box = chart.getBoundingClientRect(), r = dot.getBoundingClientRect();
        const x = Math.min(Math.max(r.left - box.left + r.width / 2 - tip.offsetWidth / 2, 0), box.width - tip.offsetWidth);
        tip.style.transform = `translate(${x}px, ${r.top - box.top - tip.offsetHeight - 10}px)`;
        tip.classList.add('on');
      });
      dot.addEventListener('pointerleave', () => tip.classList.remove('on'));
      dots.set(item, dot);
      col.append(dot);
    });
    if (m === first || m % 12 === 0) {
      const year = document.createElement('span');
      year.className = 'cert-year';
      year.textContent = Math.floor(m / 12);
      col.append(year);
    }
    chart.append(col);
  }
  chart.append(tip);
  chart.hidden = false;
  new IntersectionObserver((entries, obs) => {
    if (!entries[0].isIntersecting) return;
    chart.classList.add('is-in');
    obs.disconnect();
  }, { threshold: 0.35 }).observe(chart);

  function apply(filter) {
    filters.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.filter === filter)));
    items.forEach(item => {
      item.hidden = !matches(item, filter);
      dots.get(item).classList.toggle('is-off', item.hidden);
    });
    // Un emisor sin entradas visibles se oculta entero, y su recuento
    // cuenta solo lo que se ve.
    groups.forEach(group => {
      const shown = $$('.cert-item', group).filter(i => !i.hidden).length;
      group.hidden = shown === 0;
      $('[data-group-count]', group).textContent = shown;
    });
    const n = items.filter(i => !i.hidden).length;
    counter.textContent = n + ' ' + (n === 1 ? counter.dataset.one : counter.dataset.many);
  }
  filters.forEach(btn => btn.addEventListener('click', () => apply(btn.dataset.filter)));
  toolbar.hidden = false;
  apply('all');
})();

// ---- VÍDEO ----
// Los enlaces llevan al MP4: sin JS, o sin <dialog>, el vídeo se abre tal
// cual. Nada se descarga hasta que alguien lo abre: la dirección y el póster
// se copian de los atributos data- en ese momento.
//   data-src / data-poster                    versión de 1080p
//   data-src-small                            720p, para pantallas pequeñas o ahorro de datos
//   data-src-portrait / data-poster-portrait  vertical, opcional: móvil en vertical
(function initReel() {
  const dialog = $('#reel'), video = $('#reelVideo');
  if (!dialog || !video || !canDialog) return;
  const portrait = window.matchMedia('(max-width: 600px) and (orientation: portrait)');

  $$('[data-reel]').forEach(link => link.addEventListener('click', (e) => {
    e.preventDefault();
    if (!video.getAttribute('src')) {
      const d = video.dataset;
      const tall = d.srcPortrait && portrait.matches;
      const light = d.srcSmall && (window.matchMedia('(max-width: 900px)').matches || (navigator.connection && navigator.connection.saveData));
      dialog.classList.toggle('is-portrait', Boolean(tall));
      video.poster = tall && d.posterPortrait ? d.posterPortrait : d.poster;
      video.src = tall ? d.srcPortrait : light ? d.srcSmall : d.src;
    }
    setMenuOpen(false);
    openDialog(dialog);
    // Quien pide menos movimiento decide cuándo empieza el vídeo.
    if (!reduceMotion.matches) video.play().catch(() => {});
  }));
  dialog.addEventListener('close', () => video.pause());
})();
