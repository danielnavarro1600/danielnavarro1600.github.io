// Graba el tramo del mundo 3D que sale en el showreel: un vuelo lento
// sobre «El valle del dato» (explora/index.html?capture), un JPEG por
// fotograma. Durante el vuelo cae la noche: el valle pasa del atardecer
// a la noche y se encienden el río, las agujas y el faro. Uso: node tools/showreel/capture-world.js h|v carpeta [fps] [segundos]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const [fmt = 'h', out = '/tmp/reel-world-h', fps = '60', secs = '5.6'] = process.argv.slice(2);
  const W = fmt === 'v' ? 1080 : 1920, H = fmt === 'v' ? 1920 : 1080;
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => console.log('pageerror:', e.message));
  await p.goto('file://' + path.resolve(__dirname, '../../explora/index.html') + '?capture');
  await p.waitForFunction(() => window.__world, null, { timeout: 30000 });
  await p.evaluate(() => window.__world.ready);
  await p.addStyleTag({ content: 'body > *:not(#world){visibility:hidden!important} #world{visibility:visible!important}' });
  // Vuelo: de una vista alta del valle a la altura del río y el acueducto
  const K = fmt === 'v'
    ? [[0, [-150, 230, -420], [10, 20, -80]], [1, [-40, 120, -250], [40, 25, -40]]]
    : [[0, [-300, 215, -380], [20, 20, -60]], [1, [-150, 120, -235], [60, 25, -20]]];
  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const n = Math.round(parseFloat(secs) * parseInt(fps));
  for (let i = 0; i < n; i++) {
    const u = ease(i / (n - 1));
    const lerp3 = (a, c) => a.map((v, j) => v + (c[j] - v) * u);
    const cam = lerp3(K[0][1], K[1][1]), look = lerp3(K[0][2], K[1][2]);
    const lin = i / (n - 1), sm = x => x * x * (3 - 2 * x);
    const night = sm(Math.min(1, Math.max(0, (lin - 0.2) / 0.6)));
    await p.evaluate(([t, cam, look, night]) => window.__world.renderAt(t, { intro: false, panel: null, cam, look, night }), [20 + i / parseInt(fps), cam, look, night]);
    await p.screenshot({ path: path.join(out, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    if (i % 60 === 0) console.log('world frame', i, '/', n);
  }
  await b.close();
})();
