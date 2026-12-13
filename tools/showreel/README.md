# Showreel: cómo se genera

El showreel de la web (`video/showreel*.mp4`) no se edita a mano: lo
genera el código de esta carpeta, a partir de los mismos textos y cifras
que la web. Si cambia un dato (un puesto, una cifra, una certificación),
se cambia aquí y se vuelve a generar el vídeo.

Esta carpeta no la carga ninguna página: es solo la «fuente» del vídeo.

## Qué hay

| Archivo | Para qué sirve |
| --- | --- |
| `content.js` | Todos los textos, en español y en inglés (copiados de la web). |
| `reel.js` | La animación: 11 escenas en 60 s, dibujadas fotograma a fotograma. Las cifras de barras, peldaños y estrellas están al principio (`FIG`). |
| `reel.css` | Tipografía y colores (los de la web) y la versión vertical 9:16. |
| `reel.html` | El escenario que se graba. Se puede abrir en el navegador: `reel.html?lang=en&fmt=v&t=20` muestra el segundo 20 en inglés y vertical. |
| `valley-data.js` | El valle y el río del hero, copiados de `index.html` por `extract-valley.py`. |
| `music.py` | La música original (96 pulsaciones por minuto, sintetizada con numpy). Cada golpe cae en un cambio de escena. |
| `capture-world.js` | Graba el vuelo sobre el mundo 3D que sale en la escena 10: del atardecer a la noche. |
| `render.js` | Junta todo: captura cada fotograma y lo codifica con ffmpeg. |
| `preview.js` | Captura unos instantes sueltos en PNG, para revisar sin generar el vídeo entero. |

## Las escenas (en segundos)

0 intro · 5 nombre · 10 del dato a la decisión · 17,5 caso 02 · 27,5 caso 01 ·
32,5 trayectoria · 37,5 formación · 42,5 certificaciones · 47,5 método ·
50 mundo 3D · 55 cierre · 60 fin.

## Generarlo de nuevo

Hace falta Node con Playwright, Python 3 con numpy y ffmpeg (herramientas
de trabajo, no dependencias de la web). Desde la raíz del repositorio:

```bash
python3 tools/showreel/extract-valley.py          # solo si cambia el hero
python3 tools/showreel/music.py /tmp/music.wav
node tools/showreel/capture-world.js h /tmp/world-h  # 336 fotogramas del 3D
node tools/showreel/render.js es h video/showreel.mp4    --world /tmp/world-h --audio /tmp/music.wav
node tools/showreel/render.js en h video/showreel-en.mp4 --world /tmp/world-h --audio /tmp/music.wav

# Versiones ligeras para móvil (720p a 30 fps)
ffmpeg -i video/showreel.mp4    -vf "scale=1280:720:flags=lanczos,fps=30" -c:v libx264 -preset slow -crf 26 -c:a aac -b:a 128k -movflags +faststart video/showreel-720.mp4
ffmpeg -i video/showreel-en.mp4 -vf "scale=1280:720:flags=lanczos,fps=30" -c:v libx264 -preset slow -crf 26 -c:a aac -b:a 128k -movflags +faststart video/showreel-en-720.mp4

# Pósteres (el fotograma del segundo 8,5)
ffmpeg -ss 8.5 -i video/showreel.mp4    -frames:v 1 -vf scale=1280:-1 -c:v libwebp -quality 80 img/showreel-poster.webp
ffmpeg -ss 8.5 -i video/showreel-en.mp4 -frames:v 1 -vf scale=1280:-1 -c:v libwebp -quality 80 img/showreel-poster-en.webp
```

Cada vídeo de 1080p tarda unos 15 minutos. Para la versión vertical
(LinkedIn, Instagram), lo mismo con `v` en lugar de `h`.

## Teaser de 15 segundos

Seis tramos del mismo vídeo (nombre, caso 02, caso 01, certificaciones,
mundo 3D y cierre). Cada uno empieza en un tiempo de la música (múltiplo
de 0,625 s), así que el ritmo sigue en los cortes. Los dos casos empiezan
un tiempo más tarde para que sus cifras terminen de contar (−80 %, −90 %
y 9 dominios) antes del corte: si cambian los tiempos de esas escenas,
revisa el último fotograma de cada tramo. No va en la web: es para redes.

```bash
CUTS="5:2.5,18.125:2.5,28.125:2.5,42.5:2.5,50:2.5,55:3"
node tools/showreel/render.js es h /tmp/teaser-es.mp4 --fps 30 --cuts "$CUTS" --world /tmp/world-h --audio /tmp/music.wav
node tools/showreel/render.js es v /tmp/teaser-vertical-es.mp4 --fps 30 --cuts "$CUTS" --world /tmp/world-v --audio /tmp/music.wav
```
