// Graba el plano del mundo 3D que sale en el showreel (segundos 51 a 55):
// «El valle del dato» dormido en azul, la ola dorada que lo despierta, el
// pájaro de papel que va delante y el sol que sale junto al faro. Usa
// explora/index.html?capture, que dibuja un fotograma exacto cada vez.
//
//   node tools/showreel/capture-world.js h|v carpeta [--fps 60] [--jobs 3] [--blur 3] [--web carpeta]
//
// Deja un JPEG por fotograma (0000.jpg es el segundo 51). Después:
//   node tools/showreel/render.js imagen h|v carpetaImagen --world carpeta --from 51 --to 55 --todo
// --blur es cuántas imágenes se mezclan en cada fotograma (el desenfoque de
// movimiento de una cámara). --web sirve para grabar otra copia de la web.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');

const args = process.argv.slice(2), flags = {}, pos = [];
for (let i = 0; i < args.length; i++) args[i].startsWith('--') ? flags[args[i].slice(2)] = args[++i] : pos.push(args[i]);
const [fmt = 'h', out = '/tmp/showreel-mundo-' + fmt] = pos, V = fmt === 'v', SECS = 4;
const fps = +(flags.fps || 60), jobs = +(flags.jobs || 3), blur = +(flags.blur || 3), web = path.resolve(flags.web || path.join(__dirname, '../..'));

// ---- El plano, con k de 0 a 1 ----
const PATH = V ? { cam: [[-136, 184, -365], [-6, 84, 130]], look: [[10, 10, -40], [104, 62, 390]], ahead: 32, low: -7 }
               : { cam: [[-228, 174, -290], [-32, 102, 148]], look: [[20, 10, 20], [118, 64, 390]], ahead: 27, low: -5 };
const clamp = x => Math.min(1, Math.max(0, x)), smooth = x => x * x * (3 - 2 * x), seg = (x, a, b) => smooth(clamp((x - a) / (b - a)));
const add = (a, b, s) => a.map((v, i) => v + b[i] * s), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
function camera(k) {
  const e = smooth(clamp(k)), mix = ([a, b]) => a.map((v, i) => v + (b[i] - v) * e);
  return { cam: mix(PATH.cam), look: mix(PATH.look) };
}
function birdAt(k) { // entra por detrás de la cámara, vuela delante y al final se va hacia el sol
  const { cam, look } = camera(k), f = norm(add(look, cam, -1)), r = norm([-f[2], 0, f[0]]);
  const far = -8 + (PATH.ahead + 8) * seg(k, .06, .34) + 190 * Math.pow(clamp((k - .66) / .34), 2);
  let p = add(cam, f, far);
  p = add(p, r, (V ? 3.6 : 8) * Math.sin(k * 7.2 + 2.6) * (1 - seg(k, .7, 1)));
  return add(p, [0, 1, 0], PATH.low * (1 - seg(k, .6, 1)) + 2.2 * Math.sin(k * 11));
}
function shot(k) {
  const p = birdAt(k), a = birdAt(k - .012), b = birdAt(k + .012), d = norm(add(b, a, -1)), d2 = norm(add(birdAt(k + .05), p, -1));
  const yaw = Math.atan2(-d[0], -d[2]), turn = Math.atan2(Math.sin(Math.atan2(-d2[0], -d2[2]) - yaw), Math.cos(Math.atan2(-d2[0], -d2[2]) - yaw));
  return { ...camera(k), wake: clamp(k / .7), dawn: seg(k, .2, .9), bird: { pos: p, yaw, pitch: Math.asin(d[1]), roll: Math.max(-.9, Math.min(.9, turn * 2.4)) } };
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const n = Math.round(SECS * fps), t0 = Date.now();
  let done = 0;
  await Promise.all(Array.from({ length: jobs }, async (_, w) => {
    const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
    const p = await b.newPage({ viewport: V ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 } });
    p.on('pageerror', e => { console.error('Error en la página:', e.message); process.exit(1); });
    await p.goto('file://' + path.join(web, 'explora/index.html') + '?capture');
    await p.waitForFunction(() => window.__world, null, { timeout: 60000 });
    await p.evaluate(() => window.__world.ready);
    await p.evaluate(() => {
      const W = window.VALLE, src = document.querySelector('canvas'), mix = document.createElement('canvas'), c = mix.getContext('2d'), draw = W.renderFrame, fly = W.BIRD.update;
      mix.width = src.width; mix.height = src.height;
      let last = null, dt = 0;
      // Las alas, las estelas y los giros avanzan con el tiempo real del plano
      W.animated = W.animated.map(f => t => f(t, dt));
      W.BIRD.update = function (_, cam) { fly.call(this, dt, cam); };
      const at = ([t, s]) => { dt = last === null ? 0 : t - last; last = t; window.__world.renderAt(t, { intro: false, panel: null, ...s }); };
      window.__skip = list => { W.renderFrame = () => {}; list.forEach(at); W.renderFrame = draw; };
      // Mezcla las imágenes de un fotograma: el desenfoque de una cámara
      window.__shoot = list => {
        list.forEach((x, i) => { at(x); c.globalAlpha = 1 / (i + 1); c.drawImage(src, 0, 0); });
        return mix.toDataURL('image/jpeg', .96);
      };
    });
    const list = i => Array.from({ length: blur }, (_, j) => { const s = (i + j / blur * .8) / fps; return [20 + s, shot(s / SECS)]; });
    // Cada navegador graba un trozo seguido. Lo anterior lo pasa sin dibujar,
    // para que el pájaro y su estela lleguen igual que en una sola toma.
    const a = Math.round(n * w / jobs), z = Math.round(n * (w + 1) / jobs);
    await p.evaluate(l => window.__skip(l), Array.from({ length: a }, (_, i) => list(i)).flat());
    for (let i = a; i < z; i++) {
      fs.writeFileSync(path.join(out, String(i).padStart(4, '0') + '.jpg'), Buffer.from((await p.evaluate(l => window.__shoot(l), list(i))).split(',')[1], 'base64'));
      if (++done % 30 === 0) console.log(`${out}: ${done}/${n} · ${Math.round((Date.now() - t0) / 1000)} s`);
    }
    await b.close();
  }));
  console.log('listo:', out, Math.round((Date.now() - t0) / 1000), 's');
})();
