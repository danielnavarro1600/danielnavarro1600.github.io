// Genera el vídeo: abre reel.html en Chromium sin ventana, captura cada
// fotograma con renderAt(t) y se lo pasa a ffmpeg junto con la música.
//
// Uso (desde la raíz del repositorio):
//   node tools/showreel/render.js es h salida.mp4 [--fps 60] [--world carpeta] [--audio musica.wav] [--from s --to s]
// Necesita Node con Playwright y ffmpeg instalados (no son parte de la web).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

(async () => {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const [lang = 'es', fmt = 'h', out = `/tmp/showreel-${lang}-${fmt}.mp4`] = args.filter((a, i) => !a.startsWith('--') && !(i && args[i - 1].startsWith('--')));
  const fps = parseInt(opt('fps', '60'));
  const world = opt('world', null);
  const audio = opt('audio', null);
  const W = fmt === 'v' ? 1080 : 1920, H = fmt === 'v' ? 1920 : 1080;

  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => console.log('pageerror:', e.message));
  await p.goto('file://' + path.join(__dirname, 'reel.html') + `?lang=${lang}&fmt=${fmt}`);
  await p.evaluate(() => window.reelReady);
  const R = await p.evaluate(() => window.REEL);
  const from = parseFloat(opt('from', '0')), to = parseFloat(opt('to', String(R.DURATION)));
  const n = Math.round((to - from) * fps);
  const cdp = await p.context().newCDPSession(p);

  const ff = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
  if (audio) ff.push('-ss', String(from), '-t', String(to - from), '-i', audio);
  ff.push('-map', '0:v');
  if (audio) ff.push('-map', '1:a', '-c:a', 'aac', '-b:a', '160k', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000');
  ff.push('-c:v', 'libx264', '-preset', 'slow', '-crf', opt('crf', '22'), '-pix_fmt', 'yuv420p',
    '-x264-params', 'keyint=' + fps * 2, '-movflags', '+faststart', '-r', String(fps), out);
  const enc = spawn('ffmpeg', ff, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise(res => enc.on('close', res));

  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const t = from + i / fps;
    if (world) {
      const [s, e] = R.world;
      if (t >= s - 0.5 && t <= e + 0.5) {
        const k = Math.round((Math.min(Math.max(t, s - 0.3), e + 0.28) - (s - 0.3)) * 60);
        await p.evaluate(src => window.setWorldFrame(src), 'file://' + path.join(world, String(k).padStart(4, '0') + '.jpg'));
      }
    }
    await p.evaluate(x => window.renderAt(x), t);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    if (!enc.stdin.write(Buffer.from(data, 'base64'))) await new Promise(r => enc.stdin.once('drain', r));
    if (i % (fps * 5) === 0) console.log(`${lang}-${fmt} ${t.toFixed(1)} s · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  enc.stdin.end();
  await done;
  await b.close();
  console.log('listo:', out, ((Date.now() - t0) / 1000).toFixed(0), 's');
})();
