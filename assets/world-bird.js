// Mundo 3D: el pájaro de papel y todo lo que vuela con él. El pájaro es una
// hoja de cálculo plegada (la cuadrícula se ve en sus alas). Aquí están su
// forma, su aleteo, las estelas, la bandada, las chispas que se recogen, los
// aros de la carrera y los destellos. Quién lo mueve es world-play.js.
(function () {
  'use strict';
  const W = window.VALLE;
  if (!W) return;
  const { T, V, scene, clamp, lerp, sstep, rrange, onNight, HDR, LITE, height, glowTex, beamMat, MAT, withEnv, WATER_Y } = W;

  // ---- LA HOJA DE CÁLCULO ----
  const sheetTex = (function () {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#fbf6e9'; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#f2d98f'; g.fillRect(0, 0, 512, 32); g.fillStyle = '#f5e7bd'; g.fillRect(0, 0, 44, 512);
    // Celdas con «cifras» (trazos, no números de verdad) y alguna en oro
    for (let y = 1; y < 16; y++) for (let x = 0; x < 7; x++) {
      const px = 44 + x * 67, py = y * 32, r = W.rnd();
      if (r > 0.93) { g.fillStyle = '#eab83a'; g.fillRect(px, py, 67, 32); }
      if (r > 0.2) { g.fillStyle = 'rgba(70,58,40,0.55)'; const w = 16 + W.rnd() * 30; g.fillRect(px + 60 - w, py + 13, w, 6); }
    }
    g.strokeStyle = 'rgba(150,126,84,0.75)'; g.lineWidth = 2;
    for (let y = 0; y <= 16; y++) { g.beginPath(); g.moveTo(0, y * 32); g.lineTo(512, y * 32); g.stroke(); }
    for (let x = 0; x <= 7; x++) { g.beginPath(); g.moveTo(44 + x * 67, 0); g.lineTo(44 + x * 67, 512); g.stroke(); }
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  })();

  // ---- LA FORMA DEL PÁJARO ----
  // Pliegues de papiroflexia: cabeza, quilla, cola y dos alas de dos paños.
  // El frente es −z; las alas abiertas miden 7.
  const birdGeo = (function () {
    const pos = [], uv = [];
    const tri = (a, b, c, body) => [a, b, c].forEach((p) => { pos.push(...p); uv.push(body ? 0.5 + p[1] * 0.2 : 0.5 + p[0] * 0.125, 0.52 + p[2] * 0.125); });
    [1, -1].forEach((s) => {
      const f = (a, b, c, body) => (s > 0 ? tri(a, b, c, body) : tri(a, c, b, body));
      const N = [0, 0.5, -3.05], H = [0, 0.95, -2.15], F = [0.16 * s, 0.12, -1.35], K = [0, -0.7, 0.05], T1 = [0, 0.5, 2.7], TL = [0.85 * s, 0.22, 2.95];
      const RF = [0.12 * s, 0.34, -1.15], RB = [0.12 * s, 0.34, 1.0], MF = [1.75 * s, 0.4, -0.95], MB = [1.62 * s, 0.4, 0.85], TP = [3.55 * s, 0.4, 0.75];
      f(N, F, H, true); f(H, F, RF, true); f(F, K, RF, true); f(RF, K, RB, true); f(K, T1, RB, true);
      f(RF, MB, MF); f(RF, RB, MB); f(MF, MB, TP); f(RB, TL, T1);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
    g.computeVertexNormals();
    return g;
  })();
  // El aleteo: gira el paño interior desde el hombro y el exterior desde el
  // codo, con un poco de retraso. aFlap (fase, amplitud) va por instancia.
  const FLAP = `
    float ax = abs(transformed.x), sg = sign(transformed.x);
    if (ax > 0.14) {
      float a1 = sin(fp) * fa + 0.16, a2 = sin(fp - 1.0) * fa * 0.9 - 0.12, wi = min(ax, 1.7) - 0.12, wo = max(ax - 1.7, 0.0);
      float y0 = transformed.y;
      transformed.x = sg * (0.12 + wi * cos(a1) + wo * cos(a1 + a2));
      transformed.y = y0 + wi * sin(a1) + wo * sin(a1 + a2);
    }`;
  function paper(o, inst, uni) {
    const m = new T.MeshStandardMaterial(Object.assign({ map: sheetTex, emissiveMap: sheetTex, emissive: 0xffffff, emissiveIntensity: 0.2, side: T.DoubleSide, flatShading: true, roughness: 0.85, metalness: 0, envMapIntensity: 0.9 }, o));
    m.defines = Object.assign(m.defines || {}, { NO_SLEEP: '' });
    m.onBeforeCompile = (sh) => {
      withEnv(sh); if (uni) Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + (inst ? 'attribute vec2 aFlap;' : 'uniform float uPh, uAm;'))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fp = ' + (inst ? 'aFlap.x' : 'uPh') + ', fa = ' + (inst ? 'aFlap.y' : 'uAm') + ';' + FLAP);
    };
    return m;
  }

  // ---- EL PÁJARO ----
  const FL = { uPh: { value: 0 }, uAm: { value: 0.5 } };
  const birdMat = paper({ fog: false }, false, FL);
  const bird = new T.Group();
  const body = new T.Mesh(birdGeo, birdMat); body.frustumCulled = false;
  bird.add(body);
  const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffcf7a, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  halo.scale.setScalar(13); bird.add(halo);
  bird.visible = false; scene.add(bird);
  let darkness = 0;
  onNight((n) => { darkness = n; birdMat.emissiveIntensity = lerp(0.22, 0.62, n); flockMat.emissiveIntensity = lerp(0.2, 0.5, n); halo.material.opacity = lerp(0.16, 0.42, n); });

  // La hoja lisa del principio, antes de plegarse: dos mitades que se cierran.
  const sheet = new T.Group(), half = [];
  [-1, 1].forEach((s) => {
    const geo = new T.PlaneGeometry(3.4, 9); geo.rotateX(-Math.PI / 2); geo.translate(1.7 * s, 0, 0);
    const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 0.5 + (s > 0 ? 0.5 : 0));
    const m = new T.MeshStandardMaterial({ map: sheetTex, emissiveMap: sheetTex, emissive: 0xffffff, emissiveIntensity: 0.45, side: T.DoubleSide, roughness: 0.85, fog: false });
    const w = new T.Mesh(geo, m); half.push(w); sheet.add(w);
  });
  sheet.visible = false; scene.add(sheet);

  // Sombra redonda en el suelo: dice a qué altura se vuela.
  const shadow = new T.Mesh(new T.CircleGeometry(1, 24), new T.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.visible = false; scene.add(shadow);

  // ---- LAS ESTELAS ----
  // Dos cintas de luz que salen de las puntas de las alas.
  const TN = LITE ? 34 : 52, trail = { left: [], right: [] };
  const tGeo = new T.BufferGeometry(), tPos = new Float32Array(TN * 4 * 3), tA = new Float32Array(TN * 4), tIdx = [];
  for (let r = 0; r < 2; r++) for (let i = 0; i < TN - 1; i++) { const a = (r * TN + i) * 2; tIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  tGeo.setAttribute('position', new T.BufferAttribute(tPos, 3)); tGeo.setAttribute('aA', new T.BufferAttribute(tA, 1)); tGeo.setIndex(tIdx);
  const tMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
    uniforms: { uCol: { value: new T.Color(0xffc45a) }, uK: { value: 1 } },
    vertexShader: 'attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uK; varying float vA; void main() { gl_FragColor = vec4(uCol * clamp(vA, 0.0, 1.0) * uK, 1.0); }',
  });
  const trailMesh = new T.Mesh(tGeo, tMat); trailMesh.frustumCulled = false; trailMesh.visible = false; scene.add(trailMesh);
  const v1 = V(0, 0, 0), v2 = V(0, 0, 0), v3 = V(0, 0, 0);
  function updateTrail(cam, speed) {
    ['left', 'right'].forEach((side, r) => {
      const h = trail[side];
      v1.set(r ? 3.4 : -3.4, 0.5 + Math.sin(FL.uPh.value - 0.7) * FL.uAm.value * 2.2, 0.6).applyMatrix4(bird.matrixWorld);
      if (!h.length || h[0].distanceTo(v1) > 0.9) { h.unshift(v1.clone()); if (h.length > TN - 1) h.pop(); }
      for (let i = 0; i < TN; i++) {
        const p = i === 0 ? v1 : h[Math.min(i - 1, h.length - 1)], q = h[Math.min(i, h.length - 1)];
        v2.subVectors(p, q); if (v2.lengthSq() < 0.0001) v2.set(0, 0, 1);
        v3.subVectors(cam, p).cross(v2).normalize().multiplyScalar(0.1 * (1 - i / TN) + 0.03);
        // Se apagan al pasar junto a la cámara, que vuela justo detrás
        const k = (r * TN + i) * 6, f = 0.6 * Math.pow(1 - i / (TN - 1), 1.6) * clamp(speed / 40, 0, 1) * sstep(8, 19, cam.distanceTo(p));
        tPos[k] = p.x + v3.x; tPos[k + 1] = p.y + v3.y; tPos[k + 2] = p.z + v3.z; tPos[k + 3] = p.x - v3.x; tPos[k + 4] = p.y - v3.y; tPos[k + 5] = p.z - v3.z;
        tA[(r * TN + i) * 2] = tA[(r * TN + i) * 2 + 1] = f;
      }
    });
    tGeo.attributes.position.needsUpdate = true; tGeo.attributes.aA.needsUpdate = true;
  }
  const clearTrail = () => { trail.left.length = trail.right.length = 0; };

  // ---- LA BANDADA ----
  // Cada lugar despierto suelta tres pájaros que siguen al tuyo. Con el valle
  // entero despierto, además, salen cientos del bosque (los «wild»).
  const NF = 30, NW = LITE ? 90 : 220, flap = new Float32Array((NF + NW) * 2);
  const flockGeo = birdGeo.clone(), aFlap = new T.InstancedBufferAttribute(flap, 2);
  flockGeo.setAttribute('aFlap', aFlap);
  const flockMat = paper({}, true);
  const flock = new T.InstancedMesh(flockGeo, flockMat, NF + NW); flock.frustumCulled = false; flock.visible = false; scene.add(flock);
  const mates = [], wild = [], o3 = new T.Object3D();
  let wildK = 0, wildT = 0;
  const slot = (i) => { const r = Math.floor(i / 2) + 1, s = i % 2 ? 1 : -1; return [s * (4.5 + r * 2.5 + rrange(-0.8, 0.8)), rrange(-2.2, 2.6), -3 + r * 1.9 + rrange(-1.5, 1.5)]; };
  for (let i = 0; i < NW; i++) wild.push({ r: rrange(40, 330), h: rrange(55, 170), a: rrange(0, 6.28), w: rrange(0.05, 0.13) * (i % 3 ? 1 : -1), ph: rrange(0, 6.28), s: rrange(0.8, 1.35), d: rrange(0, 5), b: rrange(0.2, 0.6) });
  const FLOCK = {
    get size() { return mates.length; },
    add(from, n) { for (let i = 0; i < n && mates.length < NF; i++) mates.push({ p: from.clone().add(V(rrange(-6, 6), rrange(-2, 8), rrange(-6, 6))), v: V(rrange(-14, 14), rrange(14, 30), rrange(-14, 14)), off: slot(mates.length), ph: rrange(0, 6.28), s: rrange(0.5, 0.68), yaw: rrange(0, 6), r: rrange(16, 34), q: rrange(0, 6.28) }); },
    clear() { mates.length = 0; wildK = 0; },
    wild(on) { wildK = on ? 1 : 0; wildT = 0; },
    // Siguen al pájaro en el aire; si está parado en un lugar, lo rodean.
    update(t, dt, pose, idleAt) {
      const n = mates.length + (wildK ? NW : 0);
      flock.visible = n > 0; if (!n) return;
      const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), e = Math.min(dt, 0.05);
      mates.forEach((m, i) => {
        if (idleAt) { const a = t * 0.32 + m.q; v1.set(idleAt.x + Math.cos(a) * m.r, idleAt.y + Math.sin(t * 0.6 + m.ph) * 5 + (i % 5) * 3 - 6, idleAt.z + Math.sin(a) * m.r); } else {
          const [x, y, z] = m.off; v1.set(pose.pos.x + c * x + s * z, pose.pos.y + y + Math.sin(t * 0.9 + m.ph) * 1.1, pose.pos.z - s * x + c * z);
        }
        v2.subVectors(v1, m.p); const far = v2.length(), sp = Math.min(far * 2.1, 150);
        v2.multiplyScalar(sp / Math.max(far, 0.001)); m.v.lerp(v2, 1 - Math.exp(-e * 3.2)); m.p.addScaledVector(m.v, e);
        const sv = m.v.length(), wantYaw = sv > 3 ? Math.atan2(-m.v.x, -m.v.z) : pose.yaw;
        let dy = wantYaw - m.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); m.yaw += dy * (1 - Math.exp(-e * 5));
        o3.position.copy(m.p); o3.rotation.set(clamp(m.v.y * 0.012, -0.5, 0.6), m.yaw, clamp(dy * 1.1, -0.8, 0.8), 'YXZ'); o3.scale.setScalar(m.s); o3.updateMatrix(); flock.setMatrixAt(i, o3.matrix);
        m.ph += e * (7 + 5 * clamp(1 - sv / 60, 0, 1)); flap[i * 2] = m.ph; flap[i * 2 + 1] = 0.55;
      });
      if (wildK) {
        wildT += e;
        wild.forEach((q, j) => {
          const i = mates.length + j, k = sstep(q.d, q.d + 6, wildT), a = q.a + t * q.w, cx = 10, cz = 60, x = cx + Math.cos(a) * q.r, z = cz + Math.sin(a) * q.r;
          o3.position.set(x, lerp(-30, q.h + Math.sin(t * q.b + q.ph) * 9, k), z);
          o3.rotation.set(k < 1 ? 0.5 * (1 - k) : 0, -a + (q.w > 0 ? Math.PI : 0), 0.22 * Math.sign(q.w), 'YXZ'); o3.scale.setScalar(q.s); o3.updateMatrix(); flock.setMatrixAt(i, o3.matrix);
          flap[i * 2] = t * 7 + q.ph; flap[i * 2 + 1] = 0.5;
        });
      }
      flock.count = n; flock.instanceMatrix.needsUpdate = true; aFlap.needsUpdate = true;
    },
  };

  // ---- LAS CHISPAS ----
  // Migas de luz que marcan el camino de un lugar al siguiente. Al acercarse,
  // vuelan hacia el pájaro.
  const SPARKS = (function () {
    const list = [], geo = new T.BufferGeometry();
    let arr = null, mat = null, size = 6.2;
    return {
      list, taken: 0,
      build(points) {
        points.forEach((p) => list.push({ home: p, p: p.clone(), on: true, ph: rrange(0, 6.28) }));
        arr = new Float32Array(list.length * 3);
        geo.setAttribute('position', new T.BufferAttribute(arr, 3));
        mat = new T.PointsMaterial({ size: 6.5, map: glowTex, color: 0xffd060, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
        mat.defines = { NO_SLEEP: '' };
        const c = new T.Color(0xffc24a); onNight((n) => { mat.color.copy(c).multiplyScalar(HDR ? lerp(2.2, 3.4, n) : 1); });
        const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.visible = false; scene.add(pts); this.mesh = pts;
      },
      update(t, dt, pos, active, got) {
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (s.on && active) {
            const d = s.p.distanceTo(pos);
            if (d < 26) s.p.lerp(pos, 1 - Math.exp(-dt * (d < 14 ? 9 : 3)));
            if (d < 5) { s.on = false; this.taken++; got(this.taken); }
          }
          const y = s.on ? s.p.y + Math.sin(t * 1.4 + s.ph) * 0.8 : -900;
          arr[i * 3] = s.p.x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = s.p.z;
        }
        geo.attributes.position.needsUpdate = true;
        // En vuelo se ven de lejos; en un lugar se achican para no taparlo
        size += ((active ? 6.2 : 2.8) - size) * (1 - Math.exp(-dt * 2)); mat.size = size + Math.sin(t * 3) * 0.6;
      },
    };
  })();

  // ---- DESTELLOS ----
  // La columna de luz de un lugar que despierta y una lluvia de papelitos.
  const FX = (function () {
    const col = new T.Mesh(new T.CylinderGeometry(5, 9, 420, 28, 1, true), beamMat(0xffc45a, 0, false));
    col.visible = false; col.frustumCulled = false; scene.add(col);
    const N = LITE ? 140 : 320, geo = new T.PlaneGeometry(1.1, 0.75), im = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, toneMapped: false }), N);
    im.material.defines = { NO_SLEEP: '' };
    im.frustumCulled = false; im.visible = false; scene.add(im);
    const bits = Array.from({ length: N }, () => ({ v: V(0, 0, 0), p: V(0, 0, 0), r: V(0, 0, 0), w: V(rrange(-4, 4), rrange(-4, 4), rrange(-4, 4)) })), c = new T.Color();
    for (let i = 0; i < N; i++) im.setColorAt(i, c.set([0xffe6ae, 0xf2c94c, 0xfffaf0, 0xffb84a][i % 4]).multiplyScalar(HDR ? 1.7 : 1));
    let life = 0, colK = 0;
    return {
      // power: con qué fuerza; share: qué parte de los papelitos (1 = todos)
      burst(at, power, share) {
        life = 4.5; im.visible = true; im.count = Math.round(N * (share || 1));
        bits.forEach((b) => { const a = rrange(0, 6.28), r = rrange(0, 1); b.p.copy(at).add(V(Math.cos(a) * r * 4, rrange(-2, 2), Math.sin(a) * r * 4)); b.v.set(Math.cos(a) * r * 22 * power, rrange(10, 44) * power, Math.sin(a) * r * 22 * power); });
      },
      column(at) { col.position.set(at.x, height(at.x, at.z) + 205, at.z); colK = 1; col.visible = true; },
      update(dt) {
        const e = Math.min(dt, 0.05);
        if (colK > 0) { colK = Math.max(0, colK - e * 0.3); col.material.userData.u.uOpacity.value = sstep(0, 0.35, colK) * sstep(1, 0.9, colK) * 0.5; const w = 0.8 + (1 - colK) * 1.4; col.scale.set(w, 1, w); col.visible = colK > 0; }
        if (life > 0) {
          life -= e; const s = sstep(0, 1.2, life);
          bits.forEach((b, i) => { b.v.multiplyScalar(Math.exp(-e * 1.3)); b.v.y -= e * 7; b.p.addScaledVector(b.v, e); b.r.addScaledVector(b.w, e); o3.position.copy(b.p); o3.rotation.set(b.r.x, b.r.y, b.r.z, 'XYZ'); o3.scale.setScalar(s); o3.updateMatrix(); im.setMatrixAt(i, o3.matrix); });
          im.instanceMatrix.needsUpdate = true; im.visible = life > 0;
        }
      },
    };
  })();

  // ---- LOS AROS DE LA CARRERA ----
  const RINGS = (function () {
    const geo = new T.TorusGeometry(11, 0.55, 8, 48), mats = [0xffc24a, 0x8a7440].map((c) => new T.MeshBasicMaterial({ color: c, toneMapped: false }));
    mats[0].color.multiplyScalar(HDR ? 3 : 1); mats.forEach((m) => { m.defines = { NO_SLEEP: '' }; });
    const g = new T.Group(), list = []; g.visible = false; scene.add(g);
    return {
      g, list,
      build(pts) { pts.forEach((p, i) => { const m = new T.Mesh(geo, mats[1]), q = pts[Math.min(i + 1, pts.length - 1)], b = pts[Math.max(i - 1, 0)]; m.position.copy(p); m.lookAt(q.clone().sub(b).add(p)); g.add(m); list.push({ m, p, n: q.clone().sub(b).normalize() }); }); },
      show(next, t) { list.forEach((r, i) => { r.m.visible = i >= next && i < next + 4; r.m.material = mats[i === next ? 0 : 1]; r.m.scale.setScalar(i === next ? 1 + Math.sin(t * 5) * 0.03 : 0.94); }); },
    };
  })();

  // ---- LO QUE USA world-play.js ----
  let phase = 0, amp = 0.5;
  W.BIRD = {
    group: bird, sheet, shadow, trailMesh, clearTrail,
    pose: { pos: V(0, 0, 0), yaw: 0, pitch: 0, roll: 0, speed: 0 },
    show(v) { bird.visible = shadow.visible = trailMesh.visible = v; if (!v) clearTrail(); },
    // La hoja se dobla (k de 0 a 1) y, al final, aparece el pájaro.
    fold(k, at, yaw) {
      sheet.visible = k > 0 && k < 1; if (!sheet.visible) return;
      const a = sstep(0.35, 0.85, k) * 1.25, s = lerp(1, 0.62, sstep(0.6, 1, k));
      sheet.position.copy(at); sheet.position.y += Math.sin(k * Math.PI) * 1.5; sheet.rotation.set(0, yaw + (1 - k) * 2.2, 0); sheet.scale.setScalar(sstep(0, 0.2, k) * s);
      half[0].rotation.z = -a; half[1].rotation.z = a;
    },
    update(dt, cam) {
      const p = this.pose, slow = 1 - clamp(p.speed / 50, 0, 1), climb = clamp(p.pitch * 2, 0, 1);
      phase += dt * lerp(5.2, 10.5, Math.max(slow, climb)); amp += (lerp(0.2, 0.62, Math.max(slow, climb)) - amp) * (1 - Math.exp(-dt * 4));
      FL.uPh.value = phase; FL.uAm.value = amp;
      bird.position.copy(p.pos); bird.position.y += Math.sin(phase) * -0.22 * slow; bird.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); bird.updateMatrixWorld();
      if (trailMesh.visible) updateTrail(cam, p.speed);
      const g = Math.max(height(p.pos.x, p.pos.z), WATER_Y), alt = p.pos.y - g;
      shadow.position.set(p.pos.x, g + 0.45, p.pos.z); shadow.scale.setScalar(4 + alt * 0.05); shadow.material.opacity = 0.62 * (1 - sstep(10, 90, alt)) * (1 - darkness * 0.5);
    },
  };
  W.FLOCK = FLOCK; W.SPARKS = SPARKS; W.FX = FX; W.RINGS = RINGS;
})();
