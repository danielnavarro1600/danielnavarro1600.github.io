# Showreel

El vídeo de un minuto que se abre desde el retrato de la portada, en español y
en inglés, en horizontal y en vertical. No se edita a mano: todo sale de esta
carpeta. Ninguna página de la web carga estos archivos.

**La idea**: un solo plano, sin cortes. Miles de cuentas doradas parecen ruido
hasta que la cámara llega al ángulo correcto; entonces forman tu retrato, una
cifra o una escalera. No es un truco de montaje: cada cuenta está colocada en
el espacio para que la figura solo exista desde ese punto. Una cuenta más
brillante, «el dato», va delante de principio a fin y acaba siendo el punto de
la interrogación final.

## Qué hay en cada archivo

| Archivo | Para qué |
| --- | --- |
| `content.js` | **Los textos**, en los dos idiomas |
| `film.js` | La película: tiempos, cámara y qué hace cada cuenta. **Las cifras hechas de cuentas** (−80 %, −90 %, 2, 9, 34) y las 20 estrellas doradas |
| `type.js`, `reel.css` | Cómo entran, salen y se colocan los textos |
| `engine.js` | Motor de imagen: profundidad de campo, desenfoque de movimiento y resplandor |
| `shapes.js` | Utilidades: curvas de movimiento, letras y retrato convertidos en puntos |
| `portrait.py`, `portrait-data.js` | El retrato en puntos, calculado a partir de `img/foto-perfil.jpg` |
| `music.py` | La música y los efectos, sintetizados desde cero |
| `capture-world.js` | Graba el plano del mundo 3D (segundos 51 a 55) |
| `render.js` | Graba los fotogramas y monta el vídeo |
| `reel.html`, `reel.js` | La página que une todo |

## Verlo sin grabar

Abre `reel.html?lang=es&fmt=h&play` en un ordenador con tarjeta gráfica (sin
sonido y sin el plano 3D). Un instante concreto: `reel.html?lang=en&fmt=v&t=31`.

## Volver a generarlo

Hace falta Node con Playwright, ffmpeg y Python 3 con numpy y Pillow. Son
herramientas para grabar; la web no las necesita. Desde la raíz del repositorio:

```bash
S=tools/showreel; T=/tmp/showreel

# 1. Música
python3 $S/music.py $T-musica.wav

# 2. El plano del mundo 3D
node $S/capture-world.js h $T-mundo-h
node $S/capture-world.js v $T-mundo-v --fps 30 --blur 4

# 3. La imagen sin textos (sirve para los dos idiomas)
node $S/render.js imagen h $T-h --world $T-mundo-h
node $S/render.js imagen v $T-v --world $T-mundo-v --fps 30

# 4. Los textos y el vídeo, por idioma (para el inglés: en, y los nombres con -en)
node $S/render.js textos es h $T-h $T-h-es
node $S/render.js textos es v $T-v $T-v-es --fps 30
node $S/render.js video $T-h-es video/showreel.mp4 --audio $T-musica.wav --kbps 2800
node $S/render.js video $T-h-es video/showreel-720.mp4 --audio $T-musica.wav --ancho 1280 --mitad --kbps 900 --ab 128k
node $S/render.js video $T-v-es video/showreel-vertical.mp4 --audio $T-musica.wav --fps 30 --ancho 720 --kbps 1100 --ab 128k

# 5. Los pósteres (el fotograma del segundo 11)
ffmpeg -i $T-h-es/0660.jpg -vf scale=1280:-2 -c:v libwebp -quality 82 img/showreel-poster.webp
ffmpeg -i $T-v-es/0330.jpg -vf scale=720:-2 -c:v libwebp -quality 82 img/showreel-poster-vertical.webp
```

Si solo cambia un texto, basta con repetir los pasos 4 y 5, con `--todo` en los
comandos de textos para que rehagan los fotogramas: la imagen no cambia.
Los pasos 2, 3 y 4 se pueden cortar y repetir; siguen donde estaban.

## Si cambia un dato

- **Un puesto, una nota o un texto**: `content.js`. Un puesto nuevo necesita
  además un peldaño más en `film.js` (`HOPS` y la escena `career`).
- **Una cifra hecha de cuentas** (−80 %, −90 %, 2, 9, 34 o las 20 de IA):
  `film.js`, en su escena.
- **La foto**: `python3 tools/showreel/portrait.py` y revisar el resultado; el
  contorno está dibujado a mano para la foto actual.
- **El mundo 3D**: repetir los pasos 2 y 3 (este último con
  `--from 51 --to 55 --todo`), y después el 4.

Los datos salen siempre de la web: primero se cambian allí.
