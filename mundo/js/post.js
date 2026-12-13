/*
 * CyberArena · pós-processamento cinematográfico (sem depender de examples/jsm).
 *   cena → RT HDR (half float, MSAA opcional, com textura de profundidade)
 *   SSAO em meia resolução + borrão que respeita profundidade          (nível ≥ 2)
 *   bloom por filtro duplo (pirâmide de 4–5 níveis) sobre o HDR
 *   motion blur de câmera por reprojeção de profundidade               (nível ≥ 3)
 *   composição: aberração cromática de impacto, AO, bloom, grading, vinheta, grão → tone mapping + sRGB do three.
 * Níveis: 0 desligado · 1 bloom+grading · 2 + SSAO · 3 + motion blur e bloom máximo · 4 MÁXIMO (SSAO + bloom máximo + cores vivas + nitidez, SEM motion blur).
 */
import * as THREE from '../lib/three.module.min.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mk = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial(Object.assign({
  vertexShader: VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
}, extra));

const F_AO = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uProj; uniform mat4 uProjInv; uniform vec2 uTexel; uniform float uRadius; uniform float uStr;
varying vec2 vUv;
vec3 vp(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = uProjInv * vec4(uv * 2. - 1., d * 2. - 1., 1.); return p.xyz / p.w; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 >= .99999) { gl_FragColor = vec4(1.); return; }
  vec3 P = vp(vUv);
  float fade = 1. - smoothstep(30., 80., -P.z);
  if (fade <= 0.) { gl_FragColor = vec4(1.); return; }
  vec3 px = vp(vUv + vec2(uTexel.x, 0.)), nx = vp(vUv - vec2(uTexel.x, 0.));
  vec3 py = vp(vUv + vec2(0., uTexel.y)), ny = vp(vUv - vec2(0., uTexel.y));
  vec3 dx = abs(px.z - P.z) < abs(P.z - nx.z) ? px - P : P - nx;
  vec3 dy = abs(py.z - P.z) < abs(P.z - ny.z) ? py - P : P - ny;
  vec3 N = normalize(cross(dx, dy));
  if (dot(N, P) > 0.) N = -N;
  float rnd = ign(gl_FragCoord.xy);
  vec3 T = normalize(abs(N.y) < .9 ? cross(N, vec3(0., 1., 0.)) : cross(N, vec3(1., 0., 0.)));
  vec3 B = cross(N, T);
  float occ = 0.;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float a = (fi + rnd) * 2.3999632;
    float h = mix(.18, .95, fract(fi * .381966 + rnd));
    float s = sqrt(1. - h * h);
    vec3 dir = T * cos(a) * s + B * sin(a) * s + N * h;
    float r = uRadius * mix(.15, 1., (fi + 1.) / 12.);
    vec3 S = P + dir * r;
    vec4 pr = uProj * vec4(S, 1.);
    vec2 suv = pr.xy / pr.w * .5 + .5;
    if (suv.x < 0. || suv.x > 1. || suv.y < 0. || suv.y > 1.) continue;
    float sz = vp(suv).z;
    float rc = smoothstep(0., 1., uRadius / max(abs(P.z - sz), 1e-3));
    occ += (sz >= S.z + .03 * (1. + -P.z * .02) ? 1. : 0.) * rc;
  }
  float ao = 1. - occ / 12. * uStr * fade;
  gl_FragColor = vec4(vec3(clamp(ao, 0., 1.)), 1.);
}`;

const F_AOBLUR = /* glsl */`
uniform sampler2D tAO; uniform sampler2D tDepth; uniform mat4 uProjInv; uniform vec2 uTexel;
varying vec2 vUv;
float vz(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = uProjInv * vec4(uv * 2. - 1., d * 2. - 1., 1.); return p.z / p.w; }
void main(){
  float z0 = vz(vUv), tol = .08 + .02 * max(-z0, 0.);
  float sum = texture2D(tAO, vUv).x, w = 1.;
  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      if (x == 0 && y == 0) continue;
      vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;
      float wt = exp(-abs(vz(uv) - z0) / tol);
      sum += texture2D(tAO, uv).x * wt; w += wt;
    }
  }
  gl_FragColor = vec4(vec3(sum / w), 1.);
}`;

const F_BRIGHT = /* glsl */`
uniform sampler2D tScene; uniform vec2 uTexel; uniform float uThr; uniform float uKnee;
varying vec2 vUv;
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
void main(){
  vec3 a = texture2D(tScene, vUv + vec2(-1., -1.) * uTexel).rgb, b = texture2D(tScene, vUv + vec2(1., -1.) * uTexel).rgb;
  vec3 c = texture2D(tScene, vUv + vec2(-1., 1.) * uTexel).rgb, d = texture2D(tScene, vUv + vec2(1., 1.) * uTexel).rgb;
  float wa = 1. / (1. + lum(a)), wb = 1. / (1. + lum(b)), wc = 1. / (1. + lum(c)), wd = 1. / (1. + lum(d));
  vec3 col = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
  col = min(col, vec3(60.));
  float br = max(col.r, max(col.g, col.b));
  float soft = clamp(br - uThr + uKnee, 0., 2. * uKnee); soft = soft * soft / (4. * uKnee + 1e-4);
  float k = max(soft, br - uThr) / max(br, 1e-4);
  gl_FragColor = vec4(col * k, 1.);
}`;

const F_DOWN = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 col = texture2D(tSrc, vUv).rgb * 4.
    + texture2D(tSrc, vUv + vec2(-1., -1.) * uTexel).rgb + texture2D(tSrc, vUv + vec2(1., -1.) * uTexel).rgb
    + texture2D(tSrc, vUv + vec2(-1., 1.) * uTexel).rgb + texture2D(tSrc, vUv + vec2(1., 1.) * uTexel).rgb;
  gl_FragColor = vec4(col / 8., 1.);
}`;

const F_UP = /* glsl */`
uniform sampler2D tLow; uniform sampler2D tCur; uniform vec2 uTexel; uniform float uScatter; varying vec2 vUv;
void main(){
  vec3 u = texture2D(tLow, vUv + vec2(-1., -1.) * uTexel).rgb + 2. * texture2D(tLow, vUv + vec2(0., -1.) * uTexel).rgb + texture2D(tLow, vUv + vec2(1., -1.) * uTexel).rgb
    + 2. * texture2D(tLow, vUv + vec2(-1., 0.) * uTexel).rgb + 4. * texture2D(tLow, vUv).rgb + 2. * texture2D(tLow, vUv + vec2(1., 0.) * uTexel).rgb
    + texture2D(tLow, vUv + vec2(-1., 1.) * uTexel).rgb + 2. * texture2D(tLow, vUv + vec2(0., 1.) * uTexel).rgb + texture2D(tLow, vUv + vec2(1., 1.) * uTexel).rgb;
  gl_FragColor = vec4(texture2D(tCur, vUv).rgb + u / 16. * uScatter, 1.);
}`;

const F_COMP = /* glsl */`
uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tAO; uniform sampler2D tDepth;
uniform mat4 uInvVP; uniform mat4 uPrevVP;
uniform float uBloom; uniform float uAO; uniform float uMB; uniform float uVig; uniform float uGrain; uniform float uAb; uniform float uTime;
uniform float uVib; uniform float uSharp; uniform vec2 uTexel; uniform float uDim; uniform float uInv; uniform float uPinch; uniform float uBoost; uniform float uBlow; uniform float uWarp; uniform vec2 uWarpC;
uniform float uSat; uniform float uCon; uniform vec3 uTintS; uniform vec3 uTintH; uniform vec3 uGain;
varying vec2 vUv;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 scn(vec2 uv){ return texture2D(tScene, uv).rgb; }
void main(){
  vec2 uv = vUv, dc = uv - .5;
  if (abs(uPinch) > 1e-4) { dc *= 1. - uPinch * (.42 - length(dc) * .5); uv = .5 + dc; }   // distorção radial (lente sofrendo com a gravidade/radiação)
  float wk = uWarp;
  vec3 c;
  vec2 vel = vec2(0.);
  if (uMB > 0.) {
    float d = texture2D(tDepth, uv).x;
    if (d < .99999) {
      vec4 w = uInvVP * vec4(uv * 2. - 1., d * 2. - 1., 1.); w /= w.w;
      vec4 pc = uPrevVP * w; vec2 puv = pc.xy / pc.w * .5 + .5;
      vel = (uv - puv) * uMB;
    }
    vel += dc * wk * .13;   // v260: golpe grande = "travada proposital": zoom radial em TODA a tela (inclusive céu), como o quadro que repete nas travadas
    float l = length(vel), cap = .035 + .05 * wk; if (l > cap) vel *= cap / l;
  }
  if (dot(vel, vel) > 1e-8) {
    float j = ign(gl_FragCoord.xy) - .5; c = vec3(0.); vec2 ab = dc * length(dc) * (uAb + wk * .03);   // aberração (franjas vermelho/azul) junto com o borrão de movimento
    for (int i = 0; i < 8; i++) { float t = (float(i) + j) / 8. - .5; vec2 q = uv + vel * t; c += vec3(scn(q + ab).r, scn(q).g, scn(q - ab).b); }
    c /= 8.;
  } else if (uAb > 1e-5) {
    vec2 ab = dc * length(dc) * uAb; c = vec3(scn(uv + ab).r, scn(uv).g, scn(uv - ab).b);   // aberração radial: puxa vermelho/azul só nas bordas
  } else c = scn(uv);
  if (uSharp > 0.) { vec3 nb = (scn(uv + vec2(uTexel.x, 0.)) + scn(uv - vec2(uTexel.x, 0.)) + scn(uv + vec2(0., uTexel.y)) + scn(uv - vec2(0., uTexel.y))) * .25; c += clamp(c - nb, vec3(-.6), vec3(.6)) * uSharp; }
  float l0 = dot(c, vec3(.2126, .7152, .0722));
  if (uAO > 0.) { float ao = texture2D(tAO, uv).x; c *= mix(1., ao, uAO * (1. - smoothstep(1.2, 4., l0))); }
  c += texture2D(tBloom, uv).rgb * (uBloom + uBoost);
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, uSat);
  if (uVib > 0.) { float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), st = (mx - mn) / (mx + 1e-4); c = mix(vec3(l), c, 1. + uVib * (1. - st)); }
  c = max((c - .18) * uCon + .18, 0.) * uGain;
  c = mix(c, c * uTintS, (1. - smoothstep(0., .4, l)) * .5);
  c = mix(c, c * uTintH, smoothstep(.5, 2., l) * .45);
  c *= 1. - uVig * smoothstep(.25, .95, length(dc) * 1.45);
  c += (ign(gl_FragCoord.xy + uTime * 61.) - .5) * uGrain * (.4 + .6 * (1. - smoothstep(0., 1., l)));
  c *= uDim;
  if (uBlow > .001) { c = mix(c, vec3(1.04, .88, .93) * (1. + uBlow * .5), clamp(uBlow, 0., .92)); }   // v262: estouro branco/rosa do "quadro travado"
  if (uInv > .001) { vec3 iv = smoothstep(.15, .85, vec3(1.) - clamp(c, 0., 1.)); c = mix(c, iv, uInv); }   // negativo de alto contraste   // inversão de alto contraste por 2-3 quadros
  gl_FragColor = vec4(max(c, 0.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* estilos de cor (lerp suave entre eles) */
let _active = null;
/** Disparo de impacto no estilo anime: inverte as cores por ~45 ms (2–3 quadros), separa RGB nas bordas e estoura o bloom, voltando em ~350 ms. */
export function triggerImpactFlash(durationMs = 45, chromaticAmount = 0.035) {
  const P = _active; if (!P) return;
  P.invert(durationMs); P.fl = { t0: performance.now(), ch: chromaticAmount }; P.flB = .6; P.flAb = chromaticAmount;   // bloom 1.25 (= 0.65 + 0.6) e aberração no pico
}
/** Distorção cinemática (golpes grandes). cx/cy: centro na tela (0..1). */
export function triggerWarp(a = 1, dur = .9, cx = .5, cy = .5) { const P = _active; if (P) P.warp(a, dur, cx, cy); }
export const GRADES = {
  arena: { sat: 1.1, con: 1.1, vig: .32, tintS: [.90, 1., 1.08], tintH: [1.08, 1., .92], gain: [1, 1, 1] },
  realm: { sat: 1.18, con: 1.14, vig: .42, tintS: [.95, .88, 1.18], tintH: [1.05, .94, 1.12], gain: [1, .98, 1.04] },
  nova: { sat: 1.0, con: 1.18, vig: .5, tintS: [1., .9, .85], tintH: [1.12, 1., .85], gain: [1.04, 1, .96] },
};

export class PostFX {
  constructor(renderer, opts = {}) {
    this.r = renderer;
    const ext = renderer.extensions;
    /* v268: aparelhos SEM render em ponto flutuante (alguns Mali/WebView) antes ficavam com o pós-processamento INTEIRO desligado (sem bloom, sem cor, sem distorção).
       Agora usam alvos de 8 bits (LDR): mesmo pipeline (bloom, cores vivas, distorção); só perde o brilho acima de 1.0. */
    this.ldr = !(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
    this.hdr = true;
    this.msaaOk = !!ext.has('EXT_color_buffer_float') || this.ldr;
    this.samples = this.msaaOk ? (opts.samples | 0) : 0;
    this.baseTier = this.hdr ? (opts.tier ?? 1) : 0; this.tier = this.baseTier; this.vivid = !!opts.vivid;
    this.w = 0; this.h = 0; this.rt = null; this.down = []; this.up = []; this.ao = null; this.ao2 = null;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    const t = { value: null }, v2 = () => ({ value: new THREE.Vector2() });
    this.mAO = mk(F_AO, { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uTexel: v2(), uRadius: { value: .6 }, uStr: { value: 1.15 } });
    this.mAOB = mk(F_AOBLUR, { tAO: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uTexel: v2() });
    this.mBright = mk(F_BRIGHT, { tScene: { value: null }, uTexel: v2(), uThr: { value: .82 }, uKnee: { value: .04 } });
    this.mDown = mk(F_DOWN, { tSrc: { value: null }, uTexel: v2() });
    this.mUp = mk(F_UP, { tLow: { value: null }, tCur: { value: null }, uTexel: v2(), uScatter: { value: .55 } });
    this.mComp = mk(F_COMP, {
      tScene: { value: null }, tBloom: { value: null }, tAO: { value: this.white }, tDepth: { value: null },
      uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() },
      uBloom: { value: .32 }, uAO: { value: 0 }, uMB: { value: 0 }, uVig: { value: .32 }, uGrain: { value: .014 }, uAb: { value: 0 }, uTime: { value: 0 }, uDim: { value: 1 }, uInv: { value: 0 }, uPinch: { value: 0 }, uBoost: { value: 0 }, uBlow: { value: 0 }, uWarp: { value: 0 }, uWarpC: { value: new THREE.Vector2(.5, .5) },
      uVib: { value: 0 }, uSharp: { value: 0 }, uTexel: { value: new THREE.Vector2() }, uSat: { value: 1.1 }, uCon: { value: 1.1 }, uTintS: { value: new THREE.Vector3(.9, 1, 1.08) }, uTintH: { value: new THREE.Vector3(1.08, 1, .92) }, uGain: { value: new THREE.Vector3(1, 1, 1) },
    }, { toneMapped: true });
    this.grade = Object.assign({}, GRADES.arena); this.gradeT = GRADES.arena;
    _active = this; this.kickAb = 0; this.boost = 0; this.pinch = 0; this.pinchT = 0; this.wp = null; this.dim = 1; this.dimT = 1; this.inv = 0; this.t = 0; this.vp = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.vh = [];
    this._v = new THREE.Vector2();
    renderer.info.autoReset = false;
    this.resize();
  }
  setTier(n) { n = this.hdr ? Math.max(0, Math.min(4, n | 0)) : 0; if (n === this.tier) return; const needAO = n >= 2 && !this.ao; this.tier = n; if (needAO || (n < 2 && this.ao)) this._alloc(); }
  /** qualidade adaptativa: k = 0 (folgado) … 1 (no limite) */
  adapt(k) { const b = this.baseTier; this.setTier(k > .85 ? 0 : k > .6 ? Math.min(b, 1) : k > .35 ? Math.min(b, 2) : b); }
  setGrade(name) { this.gradeT = GRADES[name] || GRADES.arena; }
  /** pico de aberração cromática (golpes pesados) */
  kick(a = .02) { this.kickAb = Math.max(this.kickAb, a * 2); }   // (×2 mantém a força dos tremores de antes com a fórmula radial dir·dist·uChromatic)
  /** estouro de bloom + distorção radial (disparo / explosão) */
  /** distorção cinemática: sobe rápido (~15%) e relaxa; centro em coordenadas de tela 0..1 */
  warp(a = 1, dur = .9, cx = .5, cy = .5) { if (this.tier <= 0) return; const w = this.wp; if (w && (performance.now() - w.t0) < .7 * w.dur * 1000) return; this.wp = { a, dur, t0: performance.now(), cx, cy }; }
  punch(b = 1.4, p = .5) { this.boost = Math.max(this.boost, b); this.pinch = Math.max(this.pinch, p); }
  /** inversão de cores por alguns ms (choque visual de anime) */
  invert(ms = 45) { this.inv = 1; clearTimeout(this._it); this._it = setTimeout(() => { this.inv = 0; }, ms); }
  /** implosão: a cena escurece e a lente se contrai (on) / volta ao normal (off) */
  implode(on) { this.dimT = on ? .1 : 1; this.pinchT = on ? -.5 : 0; }
  resize() {
    this.r.getDrawingBufferSize(this._v); const w = Math.max(2, this._v.x | 0), h = Math.max(2, this._v.y | 0);
    if (w === this.w && h === this.h && this.rt) return;
    this.w = w; this.h = h; this._alloc();
  }
  _dispose() { for (const t of [this.rt, this.ao, this.ao2, ...this.down, ...this.up]) if (t) t.dispose(); this.rt = this.ao = this.ao2 = null; this.down = []; this.up = []; }
  _alloc() {
    this._dispose(); if (!this.hdr) return;
    const { w, h } = this, T = this.ldr ? THREE.UnsignedByteType : THREE.HalfFloatType, lin = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, type: T, format: THREE.RGBAFormat };
    const dt = new THREE.DepthTexture(w, h); dt.minFilter = THREE.NearestFilter; dt.magFilter = THREE.NearestFilter;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: T, format: THREE.RGBAFormat, colorSpace: this.ldr ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, depthTexture: dt, samples: this.samples });
    const L = this.tier >= 3 ? 5 : 4;
    for (let i = 0; i < L; i++) { const bw = Math.max(2, w >> (i + 1)), bh = Math.max(2, h >> (i + 1)); this.down.push(new THREE.WebGLRenderTarget(bw, bh, lin)); if (i < L - 1) this.up.push(new THREE.WebGLRenderTarget(bw, bh, lin)); }
    if (this.tier >= 2) {
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat };
      this.ao = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), o); this.ao2 = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), o);
    }
  }
  _pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  /** substitui renderer.render(scene, camera) */
  render(scene, camera, dt = 1 / 60) {
    const r = this.r; r.info.reset();
    // Caminho direto: evita HDR, SSAO e a pirâmide de bloom em aparelhos/modos leves.
    if (this.direct) {
      r.setRenderTarget(null);
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.25;
      r.render(scene, camera);
      return;
    }
    r.toneMappingExposure = 1.05;
    if (!this.hdr || this.tier <= 0 || !this.rt) { r.setRenderTarget(null); r.render(scene, camera); return; }
    this.t += dt;
    // cena em HDR
    r.setRenderTarget(this.rt); r.render(scene, camera);
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const C = this.mComp.uniforms, tier = this.tier;
    // SSAO
    let aoOn = 0;
    if (tier >= 2 && this.ao) {
      const u = this.mAO.uniforms; u.tDepth.value = this.rt.depthTexture; u.uProj.value.copy(camera.projectionMatrix); u.uProjInv.value.copy(camera.projectionMatrixInverse);
      u.uTexel.value.set(1 / this.ao.width, 1 / this.ao.height); this._pass(this.mAO, this.ao);
      const b = this.mAOB.uniforms; b.tAO.value = this.ao.texture; b.tDepth.value = this.rt.depthTexture; b.uProjInv.value.copy(camera.projectionMatrixInverse); b.uTexel.value.set(1 / this.ao.width, 1 / this.ao.height);
      this._pass(this.mAOB, this.ao2); C.tAO.value = this.ao2.texture; aoOn = .95;
    } else C.tAO.value = this.white;
    // bloom (filtro duplo)
    const L = this.down.length, bu = this.mBright.uniforms; bu.tScene.value = this.rt.texture; bu.uTexel.value.set(1 / this.w, 1 / this.h); this._pass(this.mBright, this.down[0]);
    for (let i = 1; i < L; i++) { const s = this.down[i - 1], u = this.mDown.uniforms; u.tSrc.value = s.texture; u.uTexel.value.set(1 / s.width, 1 / s.height); this._pass(this.mDown, this.down[i]); }
    for (let i = L - 2; i >= 0; i--) {
      const low = i === L - 2 ? this.down[L - 1] : this.up[i + 1], u = this.mUp.uniforms;
      u.tLow.value = low.texture; u.tCur.value = this.down[i].texture; u.uTexel.value.set(1 / low.width, 1 / low.height); this._pass(this.mUp, this.up[i]);
    }
    // grading suave
    const g = this.grade, T = this.gradeT, k = 1 - Math.exp(-dt * 2.2);
    g.sat += (T.sat - g.sat) * k; g.con += (T.con - g.con) * k; g.vig += (T.vig - g.vig) * k;
    const vv = this.vivid;   // MÁXIMO: cores vivas, nitidez e vibrance, sem desfoque
    C.uSat.value = g.sat * (vv ? 1.22 : 1); C.uCon.value = g.con * (vv ? 1.08 : 1); C.uVig.value = g.vig * (vv ? .7 : 1); C.uVib.value = vv ? .85 : 0; C.uSharp.value = vv ? .5 : 0; C.uTexel.value.set(1 / this.w, 1 / this.h);
    C.uTintS.value.set(...T.tintS); C.uTintH.value.set(...T.tintH); C.uGain.value.set(...T.gain);
    this.kickAb *= Math.exp(-dt * 6.5);
    if (this.fl) { const t = Math.min((performance.now() - this.fl.t0) / 350, 1); this.flB = .6 * (1 - t); this.flAb = this.fl.ch * (1 - t); if (t >= 1) { this.fl = null; this.flB = this.flAb = 0; } }   // volta de 1.25 para 0.65 e a aberração a 0 em 350 ms if (this.kickAb < 1e-4) this.kickAb = 0;
    this.boost *= Math.exp(-dt * 6.5); this.pinch *= Math.exp(-dt * 4.5); this.dim += (this.dimT - this.dim) * (1 - Math.exp(-dt * (this.dimT < this.dim ? 7 : 18))); this.pinchT !== 0 && (this.pinch += (this.pinchT - this.pinch) * (1 - Math.exp(-dt * 6)));
    { let wv = 0; const w = this.wp; if (w) { const k = (performance.now() - w.t0) / (w.dur * 1000); if (k >= 1) this.wp = null; else { wv = w.a * (k < .15 ? k / .15 : Math.pow(1 - (k - .15) / .85, 1.6)); C.uWarpC.value.set(w.cx, w.cy); } } C.uWarp.value = wv < .01 ? 0 : wv; }
    /* v262 · TRAVADA PROPOSITAL: nos prints do celular travando o que aparecia era o "flash de impacto" (inversão de cores + bloom estourado + aberração + lente) ficando 3–6 quadros parado.
       Aqui o jogo continua liso, mas o ESTADO do efeito é amostrado a ~8 Hz e segurado (como quadros repetidos de uma travada): 1) estouro branco/rosa, 2) negativo (preto/vermelho/branco) com 1 "quadro" normal no meio, 3) rosa desvanecendo. */
    let lgB = 0, lgI = 0, lgP = 0, lgA = 0, lgW = 0;
    { const w = this.wp; if (w) { const el = performance.now() - w.t0, p = el / (w.dur * 1000), tk = Math.floor(el / 125), a = w.a;
        if (p < .42) { lgB = 2.1 * a * (1 - .3 * p / .42); lgP = .85 * a; lgA = .03 * a; lgI = (p > .3 && tk % 3 === 2) ? 1 : 0; lgW = lgI ? .12 : .8 * a * (1 - .25 * p / .42); }
        else if (p < .86) { lgI = (tk % 4 === 3) ? 0 : 1; lgB = (lgI ? 1.2 : 1.7) * a; lgP = (lgI ? .45 : .8) * a; lgA = .055 * a; lgW = lgI ? 0 : .55 * a; }
        else { const q = (p - .86) / .14; lgB = .9 * a * (1 - q); lgP = .3 * a * (1 - q); lgA = .02 * a * (1 - q); lgI = 0; lgW = .5 * a * (1 - q); } } }
    C.uBoost.value = (this.boost < .01 ? 0 : this.boost) + (this.flB || 0) + lgB; C.uPinch.value = this.pinch + lgP; C.uDim.value = this.dim; C.uInv.value = Math.max(this.inv, lgI); C.uBlow.value = lgW;
    C.uAb.value = this.kickAb + (this.flAb || 0) + lgA; C.uTime.value = this.t; C.uAO.value = aoOn; C.uBloom.value = .65;   // bloom.strength base = 0.65 (calibrado)
    C.tScene.value = this.rt.texture; C.tBloom.value = this.up[0].texture; C.tDepth.value = this.rt.depthTexture;
    const wv2 = C.uWarp.value, nowT = performance.now();
    if (tier >= 3 && this.hasPrev && (tier === 3 || wv2 > 0)) {
      C.uMB.value = .55; C.uInvVP.value.copy(this.vp).invert();
      let pv = this.prevVP;   // durante o golpe: compara com a câmera de ~0,05–0,2 s atrás (= a mesma diferença que uma travada de 5–15 fps gera)
      if (wv2 > 0) { const want = nowT - (40 + 160 * wv2); for (let q = this.vh.length - 1; q >= 0; q--) if (this.vh[q].t <= want) { pv = this.vh[q].m; break; } if (pv === this.prevVP && this.vh.length) pv = this.vh[0].m; }
      C.uPrevVP.value.copy(pv);
    } else C.uMB.value = 0;
    this.prevVP.copy(this.vp); this.hasPrev = true;
    if (tier >= 3) { const h = this.vh; h.push({ t: nowT, m: this.vp.clone() }); while (h.length > 40 || (h.length > 2 && nowT - h[0].t > 500)) h.shift(); }
    this._pass(this.mComp, null);
  }
}
