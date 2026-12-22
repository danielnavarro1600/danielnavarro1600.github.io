// Motor de imagen del showreel: dibuja miles de cuentas (esferas pequeñas)
// con profundidad de campo, desenfoque de movimiento y resplandor, en WebGL2
// y sin librerías. No sabe nada de la película: film.js le pasa, para cada
// fotograma, dónde está cada cuenta en la pantalla y qué fondo va detrás.
window.createEngine = (canvas, W, H) => {
  'use strict';
  canvas.width = W; canvas.height = H;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('Hace falta WebGL2');
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Hace falta color en coma flotante');
  gl.getExtension('OES_texture_float_linear');

  // ---- Programas ----
  function program(vs, fs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  const QUAD = `
    out vec2 uv;
    void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = q; gl_Position = vec4(q * 2. - 1., 0., 1.); }`;

  // Fondo: degradado por altura de la mirada, un foco de luz y una bruma muy
  // suave. Se dibuja a un cuarto de tamaño: no tiene detalle que perder.
  const bgP = program(QUAD, `
    in vec2 uv; out vec4 o;
    uniform vec3 uFwd, uRight, uUp, uLow, uMid, uTop, uGlow, uGlowDir;
    uniform vec2 uTan, uShift; uniform float uGlowPow, uHaze, uSoft;
    float h3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
      return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
    void main(){
      vec2 s = (uv * 2. - 1. - uShift) * uTan;
      vec3 d = normalize(uFwd + uRight * s.x + uUp * s.y);
      float y = d.y / uSoft;
      vec3 c = mix(uMid, uTop, 1. - exp(-max(y, 0.) * 1.6));
      c = mix(c, uLow, 1. - exp(-max(-y, 0.) * 2.2));
      float g = max(dot(d, uGlowDir), 0.);
      c += uGlow * (pow(g, uGlowPow) + .35 * pow(g, uGlowPow * .22));
      float n = n3(d * 2.6 + 7.) * .6 + n3(d * 6.1) * .4;
      c *= 1. + (n - .5) * uHaze;
      o = vec4(max(c, 0.), 1.);
    }`);

  // Cuentas: cada una es un cuadrado con todo lo necesario ya en píxeles
  const beadP = program(`
    layout(location=0) in vec4 a0; // x, y, radio, desenfoque
    layout(location=1) in vec4 a1; // estela x, y · opacidad · emisión
    layout(location=2) in vec3 a2; // color (lineal, puede pasar de 1)
    uniform vec2 uRes;
    out vec2 p; flat out vec4 A; flat out vec4 B; flat out vec3 C;
    void main(){
      vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
      float R = a0.z + a0.w + 1.;
      float L = length(a1.xy);
      vec2 d = L > .01 ? a1.xy / L : vec2(1., 0.);
      vec2 off = d * q.x * (R + L) + vec2(-d.y, d.x) * q.y * R;
      p = off; A = a0; B = a1; C = a2;
      vec2 s = (a0.xy + off) / uRes * 2. - 1.;
      gl_Position = vec4(s.x, -s.y, 0., 1.);
    }`, `
    in vec2 p; flat in vec4 A; flat in vec4 B; flat in vec3 C; out vec4 o;
    uniform vec3 uLight; uniform float uInk;
    void main(){
      float r = A.z, c = max(A.w, .75);
      vec2 v = B.xy; float L2 = dot(v, v);
      float h = L2 > .0001 ? clamp(dot(p, v) / L2, -1., 1.) : 0.;
      vec2 q = p - v * h; float d = length(q);
      // Un disco de radio r visto a través de un desenfoque de radio c
      float m = max(r, c);
      float cov = (r * r) / (m * m) * (1. - smoothstep(abs(r - c), r + c, d));
      float R = r + c * .5;
      cov *= R / (R + sqrt(L2) * 1.27);
      // El borde del desenfoque brilla un poco más, como en un objetivo real
      float bk = smoothstep(3., 12., c) * step(r, c);
      cov *= 1. + bk * .45 * smoothstep(.45, .95, d / (r + c));
      if (cov < .002) discard;
      // Volumen: solo se nota cuando la cuenta está enfocada y es grande
      vec3 col = C;
      float vol = smoothstep(1.4, 4., r) * (1. - smoothstep(.25, 1., c / r * .7)) * (1. - B.w);
      if (vol > 0.) {
        vec2 e = clamp(q / r, -1., 1.); float z = sqrt(max(0., 1. - dot(e, e)));
        vec3 n = vec3(e.x, -e.y, z);
        float dif = max(0., dot(n, uLight));
        float sp = pow(max(0., dot(n, normalize(uLight + vec3(0., 0., 1.)))), 48.);
        float rim = pow(1. - z, 3.);
        vec3 lit = C * (.16 + 1.35 * dif + .35 * rim) + (vec3(1., .93, .74) * sp * 1.1 * (1. - uInk)) * min(1., C.r * 2.);
        col = mix(col, lit, vol);
      }
      float a = min(1., cov * B.z);
      o = vec4(col * a, a);
    }`);

  const lineP = program(`
    layout(location=0) in vec4 a0; // x0 y0 x1 y1
    layout(location=1) in vec2 a1; // grosor, opacidad
    layout(location=2) in vec3 a2;
    uniform vec2 uRes; out float s; flat out vec2 B; flat out vec3 C;
    void main(){
      vec2 q = vec2(gl_VertexID & 1, (gl_VertexID >> 1) * 2 - 1);
      vec2 d = a0.zw - a0.xy; float L = max(length(d), .001); d /= L;
      float w = a1.x * .5 + 1.;
      vec2 pos = mix(a0.xy, a0.zw, q.x) + vec2(-d.y, d.x) * q.y * w;
      s = q.y * w; B = a1; C = a2;
      vec2 n = pos / uRes * 2. - 1.; gl_Position = vec4(n.x, -n.y, 0., 1.);
    }`, `
    in float s; flat in vec2 B; flat in vec3 C; out vec4 o;
    void main(){ float a = clamp(B.x * .5 + .5 - abs(s), 0., 1.) * B.y; o = vec4(C * a, a); }`);

  const copyP = program(QUAD, 'in vec2 uv; out vec4 o; uniform sampler2D t; void main(){ o = texture(t, uv); }');
  // Plano real del mundo 3D (una imagen), en luz lineal
  const picP = program(QUAD, `
    in vec2 uv; out vec4 o; uniform sampler2D t; uniform float uA;
    void main(){ vec3 c = texture(t, vec2(uv.x, 1. - uv.y)).rgb; c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); o = vec4(c * uA, uA); }`);
  const downP = program(QUAD, `
    in vec2 uv; out vec4 o; uniform sampler2D t; uniform vec2 px;
    vec3 s(float x, float y){ return min(texture(t, uv + vec2(x, y) * px).rgb, vec3(24.)); }
    void main(){
      vec3 c = s(0.,0.) * .125 + (s(-1.,-1.) + s(1.,-1.) + s(-1.,1.) + s(1.,1.)) * .125
        + (s(-2.,0.) + s(2.,0.) + s(0.,-2.) + s(0.,2.)) * .0625 + (s(-2.,-2.) + s(2.,-2.) + s(-2.,2.) + s(2.,2.)) * .03125;
      o = vec4(c, 1.); }`);
  const upP = program(QUAD, `
    in vec2 uv; out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float k;
    vec3 s(float x, float y){ return texture(t, uv + vec2(x, y) * px).rgb; }
    void main(){
      vec3 c = s(0.,0.) * 4. + (s(-1.,0.) + s(1.,0.) + s(0.,-1.) + s(0.,1.)) * 2. + s(-1.,-1.) + s(1.,-1.) + s(-1.,1.) + s(1.,1.);
      o = vec4(c / 16. * k, 1.); }`);
  // Revelado: suma el resplandor, comprime las luces altas y añade un tramado
  // de menos de un nivel para que los degradados oscuros no hagan bandas.
  const postP = program(QUAD, `
    in vec2 uv; out vec4 o; uniform sampler2D t, b; uniform float uBloom, uExp, uVig, uSeed, uWash, uPaper, uPic; uniform vec2 uRes; uniform vec3 uPaperC;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 shoulder(vec3 x){ const float a = .62; return mix(x, a + (1. - a) * (1. - exp(-(x - a) / (1. - a))), step(a, x)); }
    void main(){
      vec3 c = texture(t, uv).rgb;
      vec3 bl = texture(b, uv).rgb;
      c = c + bl * uBloom * (1. - .8 * uPic);
      vec2 q = (uv - .5) * vec2(max(1., uRes.x / uRes.y), max(1., uRes.y / uRes.x));
      vec3 flat_ = clamp(c, 0., 1.);              // el papel y el mundo 3D ya vienen revelados
      c *= 1. - uVig * smoothstep(.25, 1.15, length(q));
      c *= uExp;
      c *= c / (c + .0075);                       // negros limpios
      float l = dot(c, vec3(.3, .59, .11));
      c += max(0., l - .85) * vec3(.10, .16, .30);
      c = mix(shoulder(c), flat_, max(uPaper, uPic));
      c = mix(c, uPaperC, uWash);
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c));
      vec2 f = gl_FragCoord.xy + uSeed * vec2(37.1, 91.7);
      c += (hash(f) + hash(f + 19.19) - 1.) * 1.3 / 255.;
      o = vec4(c, 1.); }`);

  // ---- Destinos intermedios ----
  function target(w, h) {
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }
  const bgT = target(W >> 2, H >> 2), main = target(W, H);
  const mips = [];
  for (let i = 1, w = W >> 1, h = H >> 1; i <= 7 && Math.min(w, h) > 6; i++, w >>= 1, h >>= 1) mips.push(target(w, h));
  function into(T, P) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, T ? T.fb : null);
    gl.viewport(0, 0, T ? T.w : W, T ? T.h : H);
    gl.useProgram(P.p);
  }
  const tex = (unit, T, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, T.tex || T); gl.uniform1i(loc, unit); };
  const empty = gl.createVertexArray();
  const quad = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

  // ---- Datos por cuenta y por línea ----
  function instanced(layout) {
    const vao = gl.createVertexArray(), buf = gl.createBuffer(), stride = layout.reduce((a, b) => a + b, 0);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    let off = 0;
    layout.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(i, 1); off += n; });
    return { vao, buf, stride };
  }
  const beadB = instanced([4, 4, 3]), lineB = instanced([4, 2, 3]);
  function drawInst(B, data, count) {
    if (!count) return;
    gl.bindVertexArray(B.vao); gl.bindBuffer(gl.ARRAY_BUFFER, B.buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * B.stride), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  let picTex = null;
  function setPicture(img) {
    if (!picTex) {
      picTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, picTex);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    }
    gl.bindTexture(gl.TEXTURE_2D, picTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  }

  // f: { cam, bg, beads, nBeads, lines, nLines, picture, post }
  function draw(f) {
    gl.disable(gl.BLEND);
    into(bgT, bgP);
    const b = f.bg, c = f.cam;
    gl.uniform3fv(bgP.u.uFwd, c.fwd); gl.uniform3fv(bgP.u.uRight, c.right); gl.uniform3fv(bgP.u.uUp, c.up);
    gl.uniform2f(bgP.u.uTan, W / 2 / c.F, H / 2 / c.F); gl.uniform2f(bgP.u.uShift, c.sx, c.sy);
    gl.uniform3fv(bgP.u.uLow, b.low); gl.uniform3fv(bgP.u.uMid, b.mid); gl.uniform3fv(bgP.u.uTop, b.top);
    gl.uniform3fv(bgP.u.uGlow, b.glow); gl.uniform3fv(bgP.u.uGlowDir, b.glowDir);
    gl.uniform1f(bgP.u.uGlowPow, b.glowPow); gl.uniform1f(bgP.u.uHaze, b.haze); gl.uniform1f(bgP.u.uSoft, b.soft);
    quad();
    into(main, copyP); tex(0, bgT, copyP.u.t); quad();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (f.picture > 0 && picTex) {
      into(main, picP); tex(0, picTex, picP.u.t); gl.uniform1f(picP.u.uA, f.picture); quad();
    }
    into(main, lineP); gl.uniform2f(lineP.u.uRes, W, H); drawInst(lineB, f.lines, f.nLines);
    into(main, beadP); gl.uniform2f(beadP.u.uRes, W, H); gl.uniform3fv(beadP.u.uLight, f.light); gl.uniform1f(beadP.u.uInk, f.ink || 0);
    drawInst(beadB, f.beads, f.nBeads);
    gl.disable(gl.BLEND);
    // Resplandor: cadena de reducciones y ampliaciones
    let src = main;
    mips.forEach(m => { into(m, downP); tex(0, src, downP.u.t); gl.uniform2f(downP.u.px, 1 / src.w, 1 / src.h); quad(); src = m; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = mips.length - 1; i > 0; i--) { into(mips[i - 1], upP); tex(0, mips[i], upP.u.t); gl.uniform2f(upP.u.px, 1 / mips[i].w, 1 / mips[i].h); gl.uniform1f(upP.u.k, .82); quad(); }
    gl.disable(gl.BLEND);
    into(null, postP); tex(0, main, postP.u.t); tex(1, mips[0], postP.u.b);
    const P = f.post;
    gl.uniform1f(postP.u.uBloom, P.bloom); gl.uniform1f(postP.u.uExp, P.exposure); gl.uniform1f(postP.u.uVig, P.vignette);
    gl.uniform1f(postP.u.uSeed, P.seed); gl.uniform2f(postP.u.uRes, W, H); 
    gl.uniform1f(postP.u.uWash, P.wash); gl.uniform1f(postP.u.uPaper, P.paper); gl.uniform3fv(postP.u.uPaperC, P.paperColor); gl.uniform1f(postP.u.uPic, picTex ? f.picture || 0 : 0);
    quad();
    gl.finish();
  }
  return { draw, setPicture, W, H };
};
