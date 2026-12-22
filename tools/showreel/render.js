// Graba el showreel. Va en tres pasos, para no repetir trabajo:
//
//   1) imagen   las cuentas y el mundo 3D, sin textos (vale para los dos idiomas)
//   2) textos   pone encima la tipografía de un idioma
//   3) vídeo    junta los fotogramas con la música
//
//   node tools/showreel/render.js imagen h|v carpeta [--world carpeta]
//   node tools/showreel/render.js textos es|en h|v carpetaImagen carpeta
//   node tools/showreel/render.js video carpeta salida.mp4 --audio musica.wav [--ancho 1280] [--mitad] [--kbps 2600]
//
// Opciones de los dos primeros pasos: --fps 60 · --jobs 3 (navegadores a la
// vez) · --from 0 --to 60 (solo un tramo, en segundos). Los fotogramas que ya
// existen se saltan: si se corta, se repite el mismo comando y sigue donde
// estaba. --todo los vuelve a hacer.
// Necesita Node con Playwright y ffmpeg instalados (no son parte de la web).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const args = process.argv.slice(2), flags = {}, pos = [];
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) pos.push(args[i]);
  else flags[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const fps = +(flags.fps || 60), name = i => String(i).padStart(4, '0') + '.jpg', step = pos.shift();
const die = m => { console.error(m); process.exit(1); };

// Tramos con más movimiento, o que se miran más rato: [desde, hasta, cuánto peso de más] al comprimir
const RICH = [[13.6, 18.8, 1.25], [51, 55.2, 1.8], [57, 60, 1.8]];

async function open(lang, fmt) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: fmt === 'v' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 } });
  p.on('pageerror', e => die('Error en la página: ' + e.message));
  await p.goto('file://' + path.join(__dirname, 'reel.html') + `?lang=${lang}&fmt=${fmt}`);
  return { b, p, R: await p.evaluate(() => window.reelReady) };
}

// Reparte los fotogramas entre varios navegadores
async function frames(lang, fmt, out, shoot) {
  fs.mkdirSync(out, { recursive: true });
  const jobs = +(flags.jobs || 3), t0 = Date.now();
  let list = null, next = 0, done = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    const w = await open(lang, fmt);
    if (!list) {
      const a = Math.round(+(flags.from || 0) * fps), z = Math.round(+(flags.to || w.R.duration) * fps);
      list = Array.from({ length: z - a }, (_, k) => a + k).filter(i => flags.todo || !fs.existsSync(path.join(out, name(i))));
      console.log(list.length, 'fotogramas por hacer');
    }
    w.cdp = await w.p.context().newCDPSession(w.p);
    while (next < list.length) {
      const i = list[next++], f = path.join(out, name(i)), data = await shoot(w, i / fps, i);
      fs.writeFileSync(f + '.tmp', Buffer.from(data, 'base64')); fs.renameSync(f + '.tmp', f);
      if (++done % (fps * 5) === 0) console.log(`${out}: ${done}/${list.length} · ${Math.round((Date.now() - t0) / 1000)} s`);
    }
    await w.b.close();
  }));
  console.log('listo:', out, Math.round((Date.now() - t0) / 1000), 's');
}

const steps = {
  imagen: ([fmt, out]) => {
    const world = flags.world && fs.readdirSync(flags.world).filter(f => f.endsWith('.jpg')).length;
    return frames('es', fmt, out, async (w, t, i) => {
      const k = i - Math.round(w.R.world[0] * fps);
      if (world && k >= 0 && k < world) await w.p.evaluate(s => window.setWorld(s), 'file://' + path.resolve(flags.world, name(k)));
      return (await w.p.evaluate(([t, s]) => window.drawPicture(t, s, .97), [t, .9 / fps])).split(',')[1];
    });
  },
  textos: ([lang, fmt, plates, out]) => frames(lang, fmt, out, async (w, t, i) => {
    await w.p.evaluate(([t, s]) => window.drawType(t, s), [t, 'file://' + path.resolve(plates, name(i))]);
    return (await w.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 97 })).data;
  }),
  // --mitad: de 60 a 30 fotogramas por segundo, mezclando cada pareja para que el movimiento siga siendo suave.
  // --kbps: peso fijo. Una primera pasada mide dónde hace falta más detalle y la segunda lo reparte.
  video: async ([dir, out]) => {
    const vf = [], r = flags.mitad ? fps / 2 : fps, log = path.join(os.tmpdir(), 'showreel-' + process.pid);
    if (flags.mitad) vf.push('tmix=frames=2', `select='mod(n\\,2)'`, `setpts=N/${fps / 2}/TB`);
    // Pasa por RGB: el cambio directo de color de JPEG a vídeo quita verde al dorado
    vf.push('format=gbrp', `scale=${flags.ancho || 'iw'}:-2:flags=lanczos+accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv`, 'format=yuv420p');
    const zones = RICH.map(([a, b, x]) => `${Math.round(a * r)},${Math.round(b * r)},b=${x}`).join('/');
    const ff = (quality, tail) => new Promise((ok, ko) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', fps, '-i', path.join(dir, '%04d.jpg'), ...tail.audio || [],
      '-vf', vf.join(','), '-r', r, '-c:v', 'libx264', '-preset', flags.preset || 'slow', ...quality, '-profile:v', 'high', '-x264-params', `keyint=${r * 4}:aq-mode=3:aq-strength=0.8:zones=${zones}`,
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', ...tail.out].map(String), { stdio: 'inherit' })
      .on('close', c => c ? ko(new Error('ffmpeg ha fallado')) : ok()));
    const end = { audio: flags.audio && ['-i', flags.audio, '-c:a', 'aac', '-b:a', flags.ab || '160k'], out: ['-movflags', '+faststart', '-shortest', out] };
    if (flags.kbps) {
      const pass = n => ['-b:v', flags.kbps + 'k', '-pass', n, '-passlogfile', log];
      await ff(pass(1), { out: ['-an', '-f', 'null', '-'] });
      await ff(pass(2), end);
      for (const f of fs.readdirSync(os.tmpdir())) if (f.startsWith(path.basename(log))) fs.unlinkSync(path.join(os.tmpdir(), f));
    } else await ff(['-crf', flags.crf || 21], end);
    console.log('listo:', out, (fs.statSync(out).size / 1e6).toFixed(1), 'MB');
  },
};
(steps[step] || (() => die('Uso: node render.js imagen|textos|video … (ver el principio del archivo)')))(pos).catch(e => die(e.message));
