# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Contexto del proyecto

Web profesional de Daniel Navarro Delgado (finanzas, tecnología empresarial e IA aplicada), desplegada en GitHub Pages: https://danielnavarro1600.github.io.

**Sobre el propietario**: tiene conocimientos básicos de programación (HTML, Git, GitHub Pages, Firebase a nivel de fundamentos, no experiencia avanzada). Todas las explicaciones deben ser claras, breves y paso a paso, en lenguaje sencillo — sin dar por hecho experiencia avanzada.

**Objetivo del trabajo actual**: mejorar visualmente la web manteniendo su funcionamiento actual.

## Comandos

No hay build, gestor de paquetes ni tests automatizados. La web son dos páginas, `index.html` (español) y `en/index.html` (inglés), que comparten `assets/site.css` y `assets/site.js`. Aparte está el mundo 3D, otras dos páginas: `explora/index.html` (español) y `en/explore/index.html` (inglés). El repositorio también incluye documentación y configuración de GitHub Pages.

- **Ejecutar en local**: abrir `index.html` o `en/index.html` directamente en el navegador (en PowerShell: `Start-Process .\index.html`), o servir la carpeta con cualquier servidor estático. El mundo 3D también funciona con doble clic (`Start-Process .\explora\index.html`).
- **Despliegue**: automático vía `.github/workflows/static.yml` — cualquier push a `main` sube el repositorio completo como artefacto de Pages. No hay paso de build en CI.
- No existen comandos de lint, formateo o test en este repo.

## Arquitectura

- **Archivos**: dos páginas con el mismo HTML en estructura, `index.html` (español, en `/`) y `en/index.html` (inglés, en `/en/`). Comparten el diseño (`assets/site.css`) y tres scripts sin dependencias: `assets/site.js` (barra, tema, menú, ventanas, buscador, certificaciones), `assets/journey.js` (el valle en movimiento de la portada) y `assets/demos.js` (las tres demostraciones). Se enlazan con rutas relativas: `assets/…` desde la raíz, `../assets/…` desde `en/`. Cada página solo lleva dentro el mini-script del tema en `<head>`, el JSON-LD y los estilos de `<noscript>`. No hay pipeline: se edita directamente en `assets/` y llega a las dos páginas.
- **Bilingüe**: las dos páginas tienen las mismas clases, IDs, anclas e iconos; solo cambia el texto. **Cualquier cambio de contenido (textos, puestos, cifras, certificaciones…) se hace en las dos páginas.** El inglés es británico, como el CV en inglés. Ambas enlazan entre sí con `hreflang` (`es`, `en` y `x-default` → la española) y con el selector `.lang-switch` (EN / ES) de la barra. El JS no contiene textos visibles: los que cambian con el idioma están en atributos `data-` del HTML (`data-label-dark` / `data-label-light` del botón de tema, `data-one` / `data-many` de los recuentos…) y los del simulador, en el `<script type="application/json" id="simText">` de cada página. El selector de idioma lleva a la misma sección en la otra página. Cada página tiene su imagen para redes: `img/og-image.jpg` y `img/og-image-en.jpg`. El mundo 3D resume la web en su propio JSON (ver **Mundo 3D**): si cambia un dato que aparece allí, se actualiza también en sus dos páginas.
- **Sistema de diseño**: tokens CSS en `:root` de `assets/site.css` (color, tipografía, espaciado, forma). Tipografías: `Instrument Serif` (títulos), `Manrope` (interfaz y texto), `JetBrains Mono` (cifras alineadas del simulador y los mapas). Acento dorado sobre papel cálido y tinta; `--gold` es el dorado pleno (rellenos) y `--accent`, el que llega a AA como texto en cada tema. Reglas de estilo de la casa: sin rótulos en mayúsculas encima de los títulos, sin numerar lo que no es una secuencia, sin tarjetas repetidas; jerarquía con tamaño, línea y espacio.
- **Tema claro/oscuro**: `:root` define el tema claro y `[data-theme="dark"]` solo redefine lo que cambia. `toggleTheme()` cambia el atributo `data-theme` de `<html>` y guarda la elección en `localStorage`. Si el visitante nunca ha elegido manualmente, se sigue `prefers-color-scheme` del sistema (incluso en vivo si cambia con la página abierta). Un script diminuto al principio del `<head>` aplica el tema antes de pintar la página, para evitar un destello del tema incorrecto al recargar.
- **Portada y recorrido** (`#journey`): la portada (`#hero`) y los cuatro pasos (`#skills`, con `#step-1`…`#step-4`: origen, integración, modelo, decisión) comparten un lienzo WebGL fijo (`assets/journey.js`). Pinta un valle al atardecer (tema claro) o de noche con luna (tema oscuro) y un río de partículas que, al bajar, se reorganiza en tablas, carriles, un cubo y un gráfico. Es decorativo (`aria-hidden`): el contenido está en el HTML. Debajo hay una imagen del mismo valle (`img/valle-atardecer.webp`, `img/valle-noche.webp` y sus versiones `-movil`), que es lo primero que se ve y lo que queda sin WebGL, sin tarjeta gráfica o sin JavaScript. La clase `has-canvas` reserva el sitio de los pasos y `is-live` muestra el lienzo. Con movimiento reducido pinta fotogramas quietos. Se para fuera de pantalla y baja de resolución si el equipo va justo. Con `?capture` expone `window.__journey.renderAt(t, {stage, night})` para capturas deterministas. Si se cambia el encuadre (`layout` en `journey.js`), hay que volver a generar las cuatro imágenes del valle para que el paso de la imagen al lienzo no salte.
- **Retrato**: `img/retrato-320.webp` y `img/retrato-472.webp`, recortado sobre fondo transparente a partir de `img/foto-perfil.jpg` (que sigue en el JSON-LD). Si cambia la foto, hay que rehacer el recorte. Las antiguas `img/foto-perfil-300/400/528.webp` ya no las usa ninguna página.
- **«Tengo 30 segundos»** (`#brief`): resumen en una ventana, con dirección propia (`/#30s`) y botón para copiarlo. **Sus cifras son texto**: si cambia un puesto, una cifra de un caso, una titulación o un idioma, se actualiza también ahí (las certificaciones salen solas del índice).
- **Portada personalizada**: `/?para=Empresa` (o `/en/?for=Company`) cambia «Abierto a conversaciones» por «Preparado para Empresa». Solo texto, máximo 40 caracteres.
- **Buscador** (`#finder`; botón de la barra, tecla `/` o Ctrl/Cmd+K): busca en el texto de la propia página, sin enviar nada. Es buscable cada bloque con `data-find="Tipo"` (pasos, proyectos, puestos, formación) y cada certificación. La sección **Herramientas** (`#tools`) lo usa: cada `<li data-q="término|alternativa">` se convierte en botón si el término aparece en algún bloque; si no aparece, se queda en texto.
- **Bloques oscuros**: la portada con sus pasos, las demostraciones de los casos (`.exhibit`), el rastreo del simulador (`.sim-trace`), el contacto y la página 404 son oscuros en los dos temas, con los tokens `--ink` y `--on-ink`.
- **Secciones** (anclas): `#hero`, `#skills` (Capacidades), `#model` (el simulador), `#projects` (Trabajo, con `#case-epm` y `#case-maturity`), `#experience` (Trayectoria), `#tools` (Herramientas), `#certifications`, `#education` (Formación), `#approach` (Método) y `#contact`. La barra `<nav class="nav" id="navbar">` enlaza cinco; el resto se alcanzan al desplazarse.
- **Simulador** (`#model`, `assets/demos.js`): un modelo de planificación en miniatura con una empresa inventada (la página lo dice). Las cifras de partida están en `BASE`. Cuatro palancas recalculan la cuenta de resultados y un puente que suma exactamente la diferencia; pulsar una cifra del forecast enseña de dónde sale, y «Provocar un descuadre» deja una cuenta sin destino para que el visitante la encuentre. Sin JavaScript la sección no aparece. **Nunca poner aquí datos que parezcan de un cliente.**
- **Interactividad** (JS nativo, sin dependencias): barra con progreso y sección activa (`aria-current`), menú móvil con trampa de foco y Escape, ventanas `<dialog>` (resumen, buscador, vídeo), botones de copiar (`#copyMail`, `#briefCopy`, ocultos sin JS), enlace «Guardar contacto» a `cv/daniel-navarro-delgado.vcf` (vCard 3.0: si cambian puesto, correo o enlaces, se actualiza también ahí) y apertura de los `<details>` al imprimir. Lo que solo tiene sentido con JavaScript lleva la clase `needs-js`.
- **Casos de estudio**: cada caso (`.case`) lleva titular, resumen, una demostración (`.exhibit`), los hechos (`.case-facts`) y un `<details class="more">` con el detalle. En `#case-epm`, tres barras a escala real (`#race`: 10, 2 y 1 segundos, por las reducciones del 80 % y del 90 %) y una fila de cifras (`.case-figures`); en `#case-maturity`, un mapa de 9 dominios × 3 palancas con radar (`#heat`, niveles inventados y dicho en la página). **Si cambia una cifra del caso, se cambia también en su demostración, en la fila de cifras y en `#brief`.**
- **Trayectoria** (`#roles`): cada puesto lleva una barrita con su lugar en el tiempo: `--from` y `--len` son meses desde julio de 2024; la del puesto actual crece sola hasta el mes en curso.
- **Índice de certificaciones** (en cada página, con un gráfico mes a mes que dibuja el JS a partir de las fechas): cada certificación aparece una sola vez en `#certIndex`, etiquetada con `data-track` (`ia`, `oracle`, `gestion`; admite varios itinerarios). Los recuentos de los filtros, el total por emisor, el título de la sección, el gráfico y las cifras del resumen (total y cuántas son de IA) se calculan desde el DOM, así que añadir o quitar una entrada en el HTML actualiza todas las cifras sin tocar ningún número a mano. La barra de filtros nace con `hidden` y solo la muestra el JS.
- **Showreel**: los enlaces con `data-reel` (en la portada y en el contacto) llevan al vídeo de su idioma: `video/showreel.mp4` (español) y `video/showreel-en.mp4` (inglés), de 1 minuto, 1080p a 60 fps, con música original. Con JS se reproduce en el `<dialog id="reel">`, y el vídeo y su póster no se descargan hasta abrirlo; sin JS, el enlace abre el MP4. Hay tres versiones por idioma: la grande (`data-src`, con el póster `img/showreel-poster.webp` / `img/showreel-poster-en.webp` en `data-poster`), la ligera para pantallas de hasta 900 px o con ahorro de datos (`data-src-small`: `video/showreel-720.mp4` y `video/showreel-en-720.mp4`, 720p a 30 fps) y la vertical para móviles en vertical (`data-src-portrait`: `video/showreel-vertical.mp4` y `video/showreel-vertical-en.mp4`, 720×1280 a 30 fps, con el póster `img/showreel-poster-vertical.webp` / `img/showreel-poster-vertical-en.webp` en `data-poster-portrait`). El vídeo no se edita a mano: lo genera `tools/showreel/` (un solo plano de miles de cuentas doradas, con un motor propio en WebGL2, que forman el retrato y las cifras solo desde el ángulo correcto; música sintetizada y un plano grabado del mundo 3D) con los mismos datos de la web; su `README.md` explica cómo regenerarlo. **Si cambia un dato que sale en el vídeo, se actualiza en `tools/showreel/content.js` (textos, puestos y notas) o en `film.js` (las cifras hechas de cuentas: −80 %, −90 %, 2, 9, 34 y las 20 de IA) y se regeneran los seis vídeos y los cuatro pósteres.** Si cambia mucho el mundo 3D, se vuelve a grabar su plano. La carpeta `tools/` no la carga ninguna página. Cada página describe además su vídeo para los buscadores en un segundo JSON-LD (`VideoObject`: póster, duración, dirección del MP4 y fecha de publicación): si cambia la duración o el nombre de un vídeo o de un póster, se actualiza allí.
- **Mundo 3D** («El valle del dato»): `explora/` (español) y `en/explore/` (inglés), enlazado desde la portada y desde el contacto. Cómo está hecho y cómo se carga: en su propia sección, **Mundo 3D: «El valle del dato»**, más abajo.
- **SEO y 404**: `robots.txt` permite indexar todo y apunta a `sitemap.xml`, que lista las cuatro páginas públicas (las dos de la web y las dos del mundo 3D) con sus alternativas `hreflang`; si se añade o quita una página, se actualiza allí. `404.html` es la página de «no encontrada» que GitHub Pages sirve para cualquier dirección inexistente: está en los dos idiomas a la vez, lleva `noindex` y usa rutas absolutas (`/assets/…`) porque puede mostrarse a cualquier profundidad. Sus estilos están en la sección «PÁGINA 404» de `assets/site.css`.
- **Tipografías**: alojadas en el propio repositorio, sin Google Fonts. `assets/fonts.css` declara los `@font-face` y lo enlazan las cinco páginas (web, mundo 3D y 404) antes de su hoja de estilos; los archivos `woff2` están en `assets/fonts/` (juegos «latin» y «latin-ext», Manrope y JetBrains Mono variables) junto a sus licencias OFL. Para cambiar una fuente se sustituye el `woff2` y su `@font-face`.
- **Dependencias externas**: ninguna en tiempo de carga. El mundo 3D usa Three.js r149, guardado en el propio repositorio (`assets/vendor/three.min.js`, con su licencia MIT en `assets/vendor/three-LICENSE.txt`) y cargado solo por las páginas 3D; no se actualiza sin revisar el mundo entero. Todas las imágenes (retrato, favicon, og:image y póster del showreel) se sirven desde `img/` en el propio repositorio.
- **Iconos**: SVG propios, sin librería. Se definen como `<symbol id="i-…">` en el sprite `.icon-sprite` del principio de `<body>` (el mismo en las dos páginas) y se usan con `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-…"/></svg>`. `.icon` pone tamaño (1.2em), color (el del texto) y trazo; LinkedIn y GitHub traen su relleno en el sprite. Para añadir un icono, se añade un `<symbol>` con `viewBox="0 0 24 24"`.
- Idioma del contenido: español en `index.html` (`<html lang="es">`, con `lang="en"` en los términos y títulos que están en inglés) e inglés en `en/index.html` (`<html lang="en">`, con `lang="es"` en los títulos que se mantienen en español).

## Mundo 3D: «El valle del dato»

`explora/index.html` (español) y `en/explore/index.html` (inglés). El valle de la portada de la web es otro distinto y más sencillo (`assets/journey.js`).

- **La idea**: el valle se ha quedado dormido (hora azul) y el visitante lo despierta. Pilota un pájaro de papel, plegado con una hoja de cálculo, y en cada uno de los diez lugares hace algo con las manos. Al despertar un lugar, una ola le devuelve el color, tres pájaros se suman a la bandada, la música gana una voz y el amanecer se acerca. Con los diez despiertos sale el sol junto al faro y aparece el contacto.
- **Dos formas de empezar**: «Despertar el valle» (`#startStory`) y «Recorrido guiado» (`#startTour`), que hace lo mismo solo. «Lugares» lleva a cualquier sitio, abre la carrera y explica los controles.
- **Despertarlo todo del tirón** (`wakeEverything()`, modo `rouse`): el botón «Despertar todo» (`#wakeAll`), junto al contador, está a la vista mientras quede algo dormido, y en la entrada hay un enlace que hace lo mismo (`#startAll`). La cámara sube, los lugares que faltan despiertan uno tras otro y amanece. Se esconde durante la carrera.
- **Qué se hace en cada lugar** (`KIND` en `world-play.js`): encender el mirador; abrir el río en cuatro pasos; levantar cuatro torres; poner un nivel de 1 a 5 a cada dominio del caso 01 (es un ejemplo del visitante, no datos de nadie); ejecutar bloques de reglas en el caso 02; subir la escalera desde el primer puesto; abrir tres puertas o cruzarlas volando; hacer sonar los cristales por itinerario o uno a uno; encender las piedras del método en su orden; y encender el faro.
- **Archivos**, en el orden en que se cargan:
  - `assets/world.js`: el paisaje, las diez construcciones, la luz y la imagen final. No sabe nada del visitante: deja en `window.VALLE` las piezas que se mueven (`PARTS`), los encuadres (`SHOTS`) y las paletas de luz (`PAL`: `day`, `night`, `sleep` y `dawn`).
  - `assets/world-sound.js`: el ambiente y la música, generados con Web Audio, sin archivos.
  - `assets/world-bird.js`: el pájaro, la bandada, las chispas, las ráfagas de hojas y los aros.
  - `assets/world-play.js`: lo que hace el visitante. Modos (`intro`, `travel`, `place`, `fly`, `rouse`, `finale`), cámaras, vuelo, panel, minimapa, teclado y bucle.
  - `assets/world.css`: la interfaz.
- **Textos y datos**: el JS no contiene textos visibles. Todo sale del JSON `#worldData` de cada página, con los mismos `id` en los dos idiomas y solo con datos que ya están en la web. **Las 34 certificaciones están también aquí** (`certs`: `t` itinerarios, `i` emisor, `n` nombre, `d` fecha, `l` idioma): al añadir o quitar una en `#certIndex`, se cambia en las dos páginas 3D, junto con el «34» escrito en `title`, `facts` y `done`. El número de cristales y los recuentos por itinerario salen de esa lista.
- **Controles**: clic o toque en una construcción vuela hasta ella; al volar, ratón o dedo mantenido, WASD o flechas y Mayús para ir más rápido; Intro para posarse, Escape para salir, N noche y M sonido. Todo lo que se toca en el mundo tiene su botón en el panel, para teclado y lector de pantalla.
- **La carrera** («Volar la ruta del dato»): 17 aros siguiendo el río, con el tiempo en pantalla. Los tiempos solo viven mientras la página está abierta: no se guarda nada en el navegador.
- **Hora y sonido**: empieza al atardecer, o de noche entre las 21:00 y las 7:00 según el reloj del visitante; `?noche` / `?night` y `?atardecer` / `?sunset` lo fuerzan. El sonido está apagado hasta pulsar su botón y se calla con la pestaña oculta.
- **Enlaces directos**: `explora/#caso2` abre ese lugar sin pasar por la entrada. Valen los diez `id` del JSON, iguales en inglés.
- **Rendimiento**: con pantalla táctil o pequeña (`LITE`) no hay sombras, reflejo en el agua ni rayos de sol. Si el equipo va lento, `adapt()` baja la calidad por pasos. En los shaders, acotar siempre con `clamp` antes de un `pow()`: un valor negativo da manchas negras en tarjetas gráficas reales y aquí no se ve.
- **Accesibilidad**: con `prefers-reduced-motion` los viajes son cortes con fundido y no hay animaciones largas. Sin WebGL o sin JavaScript se muestra un aviso con enlace a la web.
- **Carga**: las páginas enlazan `assets/world-boot.js` con `data-three`, `data-three-size` y `data-world` (los cuatro archivos, separados por espacios). Descarga el motor midiendo los bytes, escribe la etapa en `#loader` (textos en `data-label-*`) y llena `#loadBar` y el botón principal (variable `--load`). Deduce el final de las clases de `<body>` (`loading`, `ready`, `no-webgl`). Con doble clic (`file://`) no puede medir y carga los archivos sin más. Si cambia `three.min.js`, actualizar `data-three-size` en las dos páginas.
- **Grabar o probar**: con `?capture` la página no se mueve sola y expone `window.__world`: `await __world.ready`, `renderAt(t, { cam, look, night, dawn, wake, bird })` para una imagen exacta y `step(dt, n)` para avanzar el mundo con todo lo que hace el visitante (`state()` dice cómo va). Como se crea después de la descarga, hay que esperar a que exista `window.__world`.

## Reglas de trabajo

- Trabajar únicamente con los archivos locales del repositorio actual.
- No utilizar herramientas MCP, con una excepción: el navegador integrado de la app (herramientas `mcp__Claude_Browser__*`), solo para previsualizar y comprobar la web, tanto la copia local como la publicada en GitHub Pages.
- No acceder a Canva, Gmail, Google Calendar ni Google Drive.
- Todo cambio va en una rama propia (`claude/…`) creada desde `main`, con un pull request hacia `main`. Nunca hacer push directo a `main`.
- Una tarea por pull request. No hacer cambios adicionales no solicitados.
- Explicar cada cambio con lenguaje sencillo e indicar siempre cómo comprobarlo y cómo deshacerlo.

### Dos tipos de cambio

- **Mejoras técnicas** (SEO, rendimiento, accesibilidad, metadatos, erratas, enlaces rotos y documentación del repositorio): no necesitan aprobación previa. Claude puede hacer el merge de su pull request después de pasar las comprobaciones manuales de `AGENTS.md`, y debe confirmar después que el despliegue de Pages sale en verde. Hacer merge es publicar.
- **Cambios de diseño o de contenido** (secciones nuevas, textos sobre Daniel, estructura, colores o tipografías): antes de tocar nada, presentar un plan breve (archivos afectados, resultado esperado y riesgos) y esperar la aprobación expresa. Esos pull requests los mergea Daniel.

## Protecciones

- No modificar persistencia, autenticación, repositorio remoto ni configuración de GitHub Pages (incluido `.github/workflows/static.yml`) sin autorización expresa.
- No hacer rebase, reset, force push ni merge de cambios de diseño o de contenido sin autorización expresa. El único merge permitido sin pedirlo es el de las mejoras técnicas descritas arriba.
- No cambiar a ramas ajenas: trabajar solo en la rama propia de la tarea.
- No instalar paquetes, dependencias, plugins ni herramientas sin autorización.
- No borrar ni renombrar archivos de contenido sin autorización.
- No incluir ni solicitar claves, tokens, contraseñas o credenciales.
- No usar información corporativa ni de clientes que no esté ya publicada en la web.
- No inventar datos personales, cifras, puestos, logros ni certificaciones: si falta un dato, preguntar.
- No añadir frameworks si la web actual no los necesita.
- No reescribir por completo `index.html` salvo autorización expresa.

## Prioridades de diseño

- Imagen profesional, limpia y moderna.
- Claridad, legibilidad y navegación sencilla.
- Buena visualización en móvil y escritorio.
- Mantener la identidad y el contenido profesional existente.
- Mejorar accesibilidad, contraste y consistencia visual.
- Evitar animaciones excesivas, ruido visual y elementos innecesarios.
- Mantener el rendimiento y evitar dependencias innecesarias.

## Flujo de trabajo

1. Analizar el estado actual y explicar los hallazgos.
2. Si es un cambio de diseño o de contenido, proponer un plan pequeño y esperar la aprobación expresa.
3. Crear la rama, aplicar solo lo necesario para la tarea y abrir el pull request con un resumen exacto de los cambios, las comprobaciones de `AGENTS.md` y capturas del antes y el después si el cambio es visual.
4. Indicar cómo probar el cambio y cómo deshacerlo.
5. Mejoras técnicas: hacer el merge y comprobar que el despliegue de Pages sale en verde. Cambios de diseño o de contenido: dejar el merge a Daniel.
