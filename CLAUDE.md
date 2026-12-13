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

- **Archivos**: dos páginas con el mismo HTML en estructura, `index.html` (español, en `/`) y `en/index.html` (inglés, en `/en/`). Comparten todo el diseño en `assets/site.css` y todo el comportamiento en `assets/site.js` (enlazados con rutas relativas: `assets/…` desde la raíz, `../assets/…` desde `en/`). Cada página solo lleva dentro el mini-script del tema en `<head>`, el JSON-LD y los estilos de `<noscript>`. No hay pipeline de CSS/JS: los cambios de estilo y comportamiento se editan directamente en `assets/` y llegan a las dos páginas.
- **Bilingüe**: las dos páginas tienen las mismas clases, IDs, anclas e iconos; solo cambia el texto. **Cualquier cambio de contenido (textos, puestos, cifras, certificaciones…) se hace en las dos páginas.** El inglés es británico, como el CV en inglés. Ambas enlazan entre sí con `hreflang` (`es`, `en` y `x-default` → la española) y con el selector `.lang-switch` (EN / ES) de la barra. El JS no contiene textos visibles: los que cambian con el idioma están en atributos `data-` del HTML (`data-label-dark` / `data-label-light` del botón de tema, `data-label-open` / `data-label-close` del menú y `data-one` / `data-many` de `#certCount`). Cada página tiene su imagen para redes: `img/og-image.jpg` y `img/og-image-en.jpg`. El mundo 3D resume la web en su propio JSON (ver **Mundo 3D**): si cambia un dato que aparece allí, se actualiza también en sus dos páginas.
- **Sistema de diseño**: tokens CSS en `:root` de `assets/site.css` (color, tipografía, espaciado `--s1`…`--s10`, forma, movimiento). Tipografías: `Instrument Serif` (display), `Manrope` (interfaz y texto), `JetBrains Mono` (rótulos, fechas y cifras). Acento dorado sobre papel cálido y tinta, heredado de la identidad anterior; el contraste AA está verificado en los dos temas.
- **Tema claro/oscuro**: `:root` define el tema claro y `[data-theme="dark"]` solo redefine lo que cambia. `toggleTheme()` cambia el atributo `data-theme` de `<html>` y guarda la elección en `localStorage`. Si el visitante nunca ha elegido manualmente, se sigue `prefers-color-scheme` del sistema (incluso en vivo si cambia con la página abierta). Un script diminuto al principio del `<head>` aplica el tema antes de pintar la página, para evitar un destello del tema incorrecto al recargar.
- **Hero**: oscuro en los dos temas. Su fondo es un valle al atardecer en SVG (`.hero-scene`, dentro de `.hero-bg`), el mismo paisaje del mundo 3D: un río dorado con cuatro rótulos (origen, integración, modelo, decisión) que va en cada página porque los rótulos cambian con el idioma. El SVG mide siempre 1600×1000, va centrado y apoyado abajo, así que el río queda en el mismo sitio respecto al texto a cualquier ancho; los rótulos se ocultan por debajo de 1180 px de ancho u 820 px de alto, y el río por debajo de 840 px. Las cifras van justo debajo, en su propia cinta oscura (`.ledger-band`), y la barra sigue en tinta hasta dejarla atrás.
- **Bloques oscuros**: `.band` (Método + Contacto + pie), el flujo «Del dato de origen a la decisión» (`.flow-block`) y los paneles de resultados de los casos (`.case-vis`) son oscuros en los dos temas a propósito, con los tokens `--band-*`.
- **Secciones** (anclas de navegación): `#hero`, `#skills` (Capacidades), `#projects` (Trabajo), `#experience` (Trayectoria), `#education` (Formación), `#certifications`, `#approach` (Método) y `#contact`. La barra `<nav class="nav" id="navbar">` enlaza cinco de ellas; el resto se alcanzan al desplazarse.
- **Interactividad** (JS nativo, sin dependencias): estado y barra de progreso del navbar (un solo listener de scroll con `requestAnimationFrame`), medida real de `--nav-h`, menú móvil con trampa de foco, Escape y bloqueo del scroll de fondo, marcado de la sección activa (`aria-current`), aparición al hacer scroll con `IntersectionObserver` (`.reveal`), índice de certificaciones filtrable (que también rellena el total grande `#certBig` y el número de emisores `#certIssuers`), botón «Copiar» del correo (`#copyMail`, oculto sin JS; sus textos en `data-label*`) y apertura de los `<details>` de los casos de estudio al imprimir.
- **Casos de estudio**: las dos fichas destacadas de `#projects` usan `.work-card--feature` (ocupan la fila entera) con `.case-facts` para contexto/reto/aportación y un `<details class="case-more">` para el detalle de construcción. Cada una lleva además un panel visual (`.case-vis`, `aria-hidden`) que resume en gráfico lo que ya dicen sus hechos: si cambia una cifra del caso, se cambia también en su panel. El resto de fichas usan `.work-facts`.
- **Trayectoria**: encima del cronograma, una escalera (`.steps`, `aria-hidden`) con un peldaño por puesto, de ancho proporcional a su duración (clases `.step-1`…`.step-4`). Si cambia un puesto, se actualiza también la escalera.
- **Índice de certificaciones** (en cada página): cada certificación aparece una sola vez en `#certIndex`, etiquetada con `data-track` (`ia`, `oracle`, `gestion`; admite varios itinerarios). Los recuentos de los filtros, el total por emisor y las dos cifras del hero (total y «20 de ellas en IA») se calculan desde el DOM, así que añadir o quitar una entrada en el HTML actualiza todas las cifras sin tocar ningún número a mano. La barra de filtros nace con `hidden` y solo la muestra el JS.
- **Showreel**: el retrato del hero (`.hero-reel`) enlaza a `video/showreel.mp4` (15 s, 1080p a 60 fps, con música original). Con JS se reproduce en el `<dialog id="reel">`, y el vídeo y su póster (`img/showreel-poster.jpg`) no se descargan hasta abrirlo (`data-src` / `data-poster`); sin JS, el enlace abre el MP4. En pantallas de hasta 900 px o con ahorro de datos se sirve `video/showreel-720.mp4` (`data-src-small`, 720p a 30 fps, unos 1,6 MB): si se cambia el vídeo, hay que regenerarla con `ffmpeg -i video/showreel.mp4 -vf "scale=1280:720:flags=lanczos,fps=30" -c:v libx264 -preset slow -crf 23 -c:a aac -b:a 128k -movflags +faststart video/showreel-720.mp4`. Las dos páginas usan el mismo vídeo, en español.
- **Mundo 3D** («El valle del dato»): `explora/` (español) y `en/explore/` (inglés), enlazado desde el hero con el enlace de texto «Explorar en 3D» / «Explore in 3D» (`.hero-cv--go`, junto a «Descargar CV» dentro de `.hero-links`). Un valle al atardecer donde cada construcción es una parte real del trabajo: el mirador con el nombre, el río de luz (del dato de origen a la decisión: manantial, acueducto con tres esclusas, cubo flotante y observatorio), cuatro torres (capacidades), nueve agujas (caso 01), la bóveda de las reglas (caso 02), la escalinata de terrazas (trayectoria), tres puertas (formación), 34 cristales (certificaciones), el círculo de piedra (método) y el faro (contacto). Se recorre en visita guiada o libremente (arrastrar, WASD/flechas, Q/E, Mayús; en táctil, arrastrar y pellizcar); un clic o toque en una construcción vuela hasta ella. **Del atardecer a la noche**: el botón «Noche» / «Night» (`#nightBtn`, con `aria-pressed`; tecla N) pone el sol tras las montañas y enciende la noche (estrellas, Vía Láctea, luna, estrellas fugaces, luciérnagas, farolillos y la luz del río sobre el suelo). Por defecto sigue el reloj del visitante (noche de 21:00 a 7:00); `?noche`/`?night` y `?atardecer`/`?sunset` lo fuerzan. Todo lo que cambia con la hora sale de las dos paletas `PAL` de `world.js`. **Sonido**: el botón «Sonido» / «Sound» (`#soundBtn`, con `aria-pressed`; tecla M) enciende un ambiente generado en el navegador con Web Audio, sin archivos: viento que crece con la altura y la velocidad, agua cerca del río, el lago y el mar, un acorde grave, grillos de noche y una campana al llegar a cada lugar (una nota por lugar). Está apagado por defecto y no se crea nada de audio hasta pulsarlo; se calla con la pestaña oculta. Mientras se ve la entrada, la barra y la lista de lugares quedan por encima de ella. **Imagen**: con WebGL2 y coma flotante la escena se pinta en HDR y se revela (resplandor, rayos de sol, tono ACES, viñeta y grano); en ordenador, el agua refleja el valle con una segunda cámara. Sin esas capacidades se dibuja directo, sin resplandor. Si va lento, primero se quita el reflejo y después se bajan píxeles. Todo el comportamiento está en `assets/world.js` y el diseño en `assets/world.css`, compartidos por las dos páginas. El JS no contiene textos visibles: el contenido de los diez lugares está en el `<script type="application/json" id="worldData">` de cada página, con los mismos `id` en los dos idiomas; solo usa datos reales de la web. Sin WebGL o sin JavaScript se muestra un aviso con enlace a la web; respeta `prefers-reduced-motion` (cortes con fundido en lugar de vuelos) y baja la calidad en pantallas pequeñas o táctiles. Con `?capture` en la URL expone `window.__world` para hacer capturas y vídeos deterministas.
- **Carga del mundo 3D**: las dos páginas 3D no enlazan `three.min.js` ni `world.js` directamente, sino `assets/world-boot.js` (con `data-three`, `data-three-size` y `data-world`). Ese script descarga el motor con `fetch` midiendo los bytes, llena la barra `#loadBar` y el borde inferior del botón «Empezar el recorrido» (variable `--load`), y escribe la etapa y el porcentaje en `#loader` (la línea «10 lugares · unos 3 minutos», que vuelve a su texto al terminar); los textos de las etapas están en sus `data-label-engine` / `data-label-build`. Después carga `world.js`, y deduce el final del montaje de las clases que este pone en `<body>` (`loading`, `ready`, `no-webgl`). Sin WebGL no descarga el motor. Abierto con doble clic (`file://`) no puede medir y carga los dos archivos como siempre. Si se actualiza `three.min.js`, hay que poner su tamaño en bytes en `data-three-size` de las dos páginas. Como `world.js` se ejecuta tras la descarga, en modo `?capture` hay que esperar a que exista `window.__world`.
- **SEO y 404**: `robots.txt` permite indexar todo y apunta a `sitemap.xml`, que lista las cuatro páginas públicas (las dos de la web y las dos del mundo 3D) con sus alternativas `hreflang`; si se añade o quita una página, se actualiza allí. `404.html` es la página de «no encontrada» que GitHub Pages sirve para cualquier dirección inexistente: está en los dos idiomas a la vez, lleva `noindex` y usa rutas absolutas (`/assets/…`) porque puede mostrarse a cualquier profundidad. Sus estilos están en la sección «PÁGINA 404» de `assets/site.css`.
- **Tipografías**: alojadas en el propio repositorio, sin Google Fonts. `assets/fonts.css` declara los `@font-face` y lo enlazan las cinco páginas (web, mundo 3D y 404) antes de su hoja de estilos; los archivos `woff2` están en `assets/fonts/` (juegos «latin» y «latin-ext», Manrope y JetBrains Mono variables) junto a sus licencias OFL. Para cambiar una fuente se sustituye el `woff2` y su `@font-face`.
- **Dependencias externas**: ninguna en tiempo de carga. El mundo 3D usa Three.js r149, guardado en el propio repositorio (`assets/vendor/three.min.js`, con su licencia MIT en `assets/vendor/three-LICENSE.txt`) y cargado solo por las páginas 3D; no se actualiza sin revisar el mundo entero. Todas las imágenes (retrato, favicon, og:image y póster del showreel) se sirven desde `img/` en el propio repositorio. El retrato del hero se sirve con `<picture>`: tres WebP ya recortados a 4:5 (`img/foto-perfil-300/400/528.webp`, elegidos con `srcset`/`sizes`) y el JPEG original (`img/foto-perfil.jpg`) como respaldo y para el JSON-LD. Si se cambia la foto, hay que regenerar los tres WebP con el mismo recorte.
- **Iconos**: SVG propios, sin librería. Se definen como `<symbol id="i-…">` en el sprite `.icon-sprite` del principio de `<body>` (el mismo en las dos páginas) y se usan con `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-…"/></svg>`. `.icon` pone tamaño (1.2em), color (el del texto) y trazo; LinkedIn y GitHub traen su relleno en el sprite. Para añadir un icono, se añade un `<symbol>` con `viewBox="0 0 24 24"`.
- Idioma del contenido: español en `index.html` (`<html lang="es">`, con `lang="en"` en los términos y títulos que están en inglés) e inglés en `en/index.html` (`<html lang="en">`, con `lang="es"` en los títulos que se mantienen en español).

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
