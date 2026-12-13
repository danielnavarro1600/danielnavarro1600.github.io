// Vista previa: captura unos instantes sueltos en PNG.
// Uso: node tools/showreel/preview.js es h 1.5 6 12 ... (salida en /tmp/reel-preview)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const [lang = 'es', fmt = 'h', ...ts] = process.argv.slice(2);
  const out = process.env.OUT || '/tmp/reel-preview';
  fs.mkdirSync(out, { recursive: true });
  const W = fmt === 'v' ? 1080 : 1920, H = fmt === 'v' ? 1920 : 1080;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()); });
  p.on('pageerror', e => console.log('pageerror:', e.message));
  await p.goto('file://' + path.join(__dirname, 'reel.html') + `?lang=${lang}&fmt=${fmt}`);
  await p.evaluate(() => window.reelReady);
  const frames = process.env.WORLD_FRAMES;
  for (const t of ts) {
    const tt = parseFloat(t);
    if (frames) {
      const [s, e] = await p.evaluate(() => window.REEL.world);
      if (tt >= s - 0.5 && tt <= e + 0.5) {
        const i = Math.round((Math.min(Math.max(tt, s), e) - s) * 60);
        await p.evaluate(src => window.setWorldFrame(src), 'file://' + path.join(frames, String(i).padStart(4, '0') + '.jpg'));
      }
    }
    await p.evaluate(x => window.renderAt(x), tt);
    await p.screenshot({ path: path.join(out, `${lang}-${fmt}-${String(tt.toFixed(2)).padStart(6, '0')}.png`) });
  }
  await b.close();
})();
