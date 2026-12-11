/* CyberArena · v258 — efeitos naturais SIMULADOS (nada de foto colada): água, fogo e "calor" de combate.
   · Água: gotas com física (gravidade, arrasto, colisão com a água → marolas e micro-respingos), jato central, coroa (parede d'água que sobe, abre e se desfaz em gotas)
           e espuma que se espalha pela superfície.
   · Fogo: chamas procedurais (ruído em shader, rampa de corpo negro, línguas que dançam), com brasas e fumaça; crescem com a intensidade ao redor.
   · Calor de combate: cada poder usado soma "intensidade" perto do ponto; ela decai sozinha. Areia/poeira, vento e fogo leem esse valor. */
import * as THREE from '../lib/three.module.min.js';
const TAU = Math.PI * 2;
const GLSL_N = `
float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, r = 0.; for (int i = 0; i < 4; i++) { r += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return r; }
`;

export class Nature {
  constructor(fx) {
    this.fx = fx; this.scene = fx.scene; this.heat = []; this.t = 0; this.sun = new THREE.Vector3(-.45, .72, .35).normalize(); this._sv = new THREE.Vector3();
    this.waterY = null; this.groundY = null; this.onRipple = null;
    /* ---------- gotas ---------- */
    const N = this.N = 720; this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.sz = new Float32Array(N); this.al = new Float32Array(N); this.life = new Float32Array(N); this.k = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (a, n) => { const b = new THREE.InstancedBufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('aPos', mk(this.p, 3)); g.setAttribute('aVel', mk(this.v, 3)); g.setAttribute('aSz', mk(this.sz, 1)); g.setAttribute('aAl', mk(this.al, 1)); g.instanceCount = N;
    this.dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSunV: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: `attribute vec3 aPos, aVel; attribute float aSz, aAl; varying vec2 vUv; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(aPos, 1.); vec3 vv = (modelViewMatrix * vec4(aVel, 0.)).xyz; float sp = length(aVel), L = length(vv.xy);
          vec2 ax = L > 1e-3 ? vv.xy / L : vec2(0., 1.); float st = 1. + min(sp * .09, 2.4) * (L / max(sp, 1e-3));
          vec2 q = position.xy * 2.; mv.xy += (ax * q.y * st + vec2(-ax.y, ax.x) * q.x) * aSz; gl_Position = projectionMatrix * mv; vUv = q; vA = aAl; }`,
      fragmentShader: `varying vec2 vUv; varying float vA; uniform vec3 uSunV;
        void main(){ float r2 = dot(vUv, vUv); if (r2 > 1. || vA <= 0.) discard; vec3 n = vec3(vUv, sqrt(1. - r2));
          float nl = max(dot(n, uSunV), 0.), spec = pow(max(dot(reflect(-uSunV, n), vec3(0., 0., 1.)), 0.), 38.), fres = pow(1. - n.z, 2.2);
          vec3 col = vec3(.42, .72, .92) * (.5 + .6 * nl) + vec3(.8, .94, 1.) * fres * .55 + vec3(1.) * spec * 1.6;
          gl_FragColor = vec4(col, clamp((.5 + .45 * fres + spec) * vA, 0., .96)); }` });
    this.drops = new THREE.Mesh(g, this.dm); this.drops.frustumCulled = false; this.drops.renderOrder = 5; this.scene.add(this.drops); this.dg = g;
    /* ---------- coroa + espuma (geometria única, animada no shader) ---------- */
    const A = 44, H = 7, FR = 6, pos = [], aA = [], aH = [], aP = [], idx = [];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) { pos.push(0, 0, 0); aA.push(i / A * TAU); aH.push(j / H); aP.push(0); }
    for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const base = pos.length / 3;
    for (let j = 0; j <= FR; j++) for (let i = 0; i <= A; i++) { pos.push(0, 0, 0); aA.push(i / A * TAU); aH.push(j / FR); aP.push(1); }
    for (let j = 0; j < FR; j++) for (let i = 0; i < A; i++) { const a = base + j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute('aA', new THREE.Float32BufferAttribute(aA, 1)); cg.setAttribute('aH', new THREE.Float32BufferAttribute(aH, 1)); cg.setAttribute('aP', new THREE.Float32BufferAttribute(aP, 1)); cg.setIndex(idx);
    this.crowns = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uAge: { value: 0 }, uLife: { value: 1.6 }, uK: { value: 1 }, uSeed: { value: 0 }, uSun: { value: this.sun } },
        vertexShader: GLSL_N + `attribute float aA, aH, aP; uniform float uAge, uK, uSeed; varying float vA, vH, vP; varying vec3 vN, vW;
          void main(){ float rn = vn(vec2(aA * 2.2 + uSeed, uSeed)) * .6 + vn(vec2(aA * 7. + uSeed * 2., 3.)) * .4; vec3 p; vec3 n;
            if (aP < .5) { float e = 1. - exp(-uAge * 4.4), R0 = uK * (.26 + .95 * e), Hh = uK * (.5 + .75 * rn) * (1. - exp(-uAge * 9.)) * exp(-uAge * 1.5) * 1.3;
              float r = R0 * (.72 + .5 * aH * aH); p = vec3(cos(aA) * r, aH * Hh * (1. - .22 * aH), sin(aA) * r); n = normalize(vec3(cos(aA), .55 - aH * .9, sin(aA))); }
            else { float e = 1. - exp(-uAge * 2.7), R = uK * (.3 + 1.6 * e); float r = aH * R * (.85 + .3 * vn(vec2(aA * 3. + uSeed, aH * 2.))); p = vec3(cos(aA) * r, .025, sin(aA) * r); n = vec3(0., 1., 0.); }
            vA = aA; vH = aH; vP = aP; vN = normalize(mat3(modelMatrix) * n); vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: GLSL_N + `uniform float uAge, uLife, uSeed; uniform vec3 uSun; varying float vA, vH, vP; varying vec3 vN, vW;
          void main(){ float life = clamp(uAge / uLife, 0., 1.); vec3 V = normalize(cameraPosition - vW); float fr = pow(1. - abs(dot(normalize(vN), V)), 2.), lit = .45 + .55 * max(dot(normalize(vN), uSun), 0.);
            if (vP < .5) { float st = fbm(vec2(vA * 9. + uSeed, vH * 3.2 - uAge * 2.6)), th = .22 + life * .62 + vH * .3;
              float a = (1. - vH * .5) * smoothstep(0., .07, uAge) * (1. - smoothstep(.5, 1., life)) * smoothstep(th * .55, th * .55 + .28, st);
              float foam = smoothstep(.45, 1., vH + (st - .5) * .6); vec3 col = mix(vec3(.22, .56, .78) * lit, vec3(.93, .98, 1.), clamp(fr * .55 + foam * .85, 0., 1.)) + vec3(1.) * pow(max(dot(reflect(-uSun, normalize(vN)), V), 0.), 50.);
              gl_FragColor = vec4(col, clamp(a * (.5 + .45 * fr + .6 * foam), 0., .95)); }
            else { float f = fbm(vec2(vA * 5. + uSeed, vH * 13. - uAge * .6)), g2 = fbm(vec2(vA * 11. - uSeed, vH * 28. + uAge)); float ring = smoothstep(.15, .95, vH) * (1. - .35 * vH);
              float a = ring * smoothstep(.42, .72, f * .65 + g2 * .5) * (1. - smoothstep(.2, 1., life)) * smoothstep(0., .06, uAge);
              gl_FragColor = vec4(mix(vec3(.74, .88, .96), vec3(1.), g2), clamp(a * .9, 0., .9)); } }` }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 5; m.userData = { age: 0, life: 1.6 }; this.scene.add(m); this.crowns.push(m);
    }
    /* ---------- chamas ---------- */
    this.flames = []; this.fgeo = new THREE.PlaneGeometry(1, 1); this.fgeo.translate(0, .5, 0);
    this.fmat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uI: { value: 1 }, uSeed: { value: Math.random() * 50 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: GLSL_N + `uniform float uT, uI, uSeed; varying vec2 vUv;
        void main(){ float y = vUv.y, x = (vUv.x - .5) * 2.; float sw = fbm(vec2(y * 2.2 - uT * 1.2, uSeed + uT * .5)) - .5; x += sw * .75 * y;
          float w = pow(max(1. - y, 0.), .7) * .8 * (1. + .25 * sin(uT * 9. + uSeed)); float d = abs(x) / max(w, .02);
          float n = fbm(vec2(x * 2.4 + uSeed, y * 2.3 - uT * 2.1)), n2 = fbm(vec2(x * 5. - uSeed, y * 4.6 - uT * 3.6));
          float dens = (1. - d) * 1.15 - y * .38 + (n - .5) * 1.05 + (n2 - .5) * .35; dens = clamp(dens * 1.5, 0., 1.4); dens *= 1. - smoothstep(.62, 1., y + (n - .5) * .35);
          vec3 c = mix(vec3(.55, .04, .0), vec3(1., .38, .04), smoothstep(.12, .5, dens)); c = mix(c, vec3(1., .78, .3), smoothstep(.5, .85, dens)); c = mix(c, vec3(1., .96, .8), smoothstep(.9, 1.3, dens) * .7);
          float a = smoothstep(.04, .4, dens) * uI; gl_FragColor = vec4(c * a * 1.25, a); }` });
  }
  /* ---------- calor de combate ---------- */
  pulse(x, z, w) { const H = this.heat; if (H.length >= 96) H.shift(); H.push({ x, z, w, t: this.t }); }
  heatAt(x, z) { let s = 0; const H = this.heat, T = this.t; for (let i = 0; i < H.length; i++) { const h = H[i], ag = T - h.t; if (ag > 12) continue; const d = Math.hypot(h.x - x, h.z - z); if (d > 60) continue; s += h.w * Math.exp(-ag / 3.2) * (1 - d / 60); } return 1 - Math.exp(-s / 2.6); }
  /* ---------- gotas ---------- */
  drop(x, y, z, vx, vy, vz, size, life) { const n = this.k = (this.k + 1) % this.N; this.p[n * 3] = x; this.p[n * 3 + 1] = y; this.p[n * 3 + 2] = z; this.v[n * 3] = vx; this.v[n * 3 + 1] = vy; this.v[n * 3 + 2] = vz; this.sz[n] = size; this.al[n] = 1; this.life[n] = life; }
  spray(x, y, z, n, o = {}) {
    n = Math.max(1, Math.round(n * (window.FX_SCALE ?? 1))); const sp = o.speed ?? 2.5, up = o.up ?? 3, sz = o.size ?? .045;
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, h = sp * Math.random(); this.drop(x + Math.cos(a) * .12, y, z + Math.sin(a) * .12, Math.cos(a) * h + (o.vx || 0), up * (.5 + Math.random()), Math.sin(a) * h + (o.vz || 0), sz * (.5 + Math.random()), 1.8); }
  }
  splash(x, y, z, k = 1, o = {}) {
    const sc = window.FX_SCALE ?? 1, sk = Math.sqrt(k), dx = o.dx || 0, dz = o.dz || 0;
    const nJet = Math.round((9 * k + 2) * Math.max(.4, sc)), nCr = Math.round((26 * k + 4) * Math.max(.4, sc)), nMist = Math.round(38 * k * sc);
    for (let i = 0; i < nJet; i++) { const a = Math.random() * TAU, h = Math.random() * .7 * sk; this.drop(x, y + .05, z, Math.cos(a) * h + dx, 4.2 + Math.random() * 4.2 * sk, Math.sin(a) * h + dz, .06 + Math.random() * .07, 1.8); }
    for (let i = 0; i < nCr; i++) { const a = (i / nCr) * TAU + Math.random() * .3, h = (2 + Math.random() * 2.2) * sk; this.drop(x + Math.cos(a) * .3 * k, y + .05, z + Math.sin(a) * .3 * k, Math.cos(a) * h + dx * .5, 2.8 + Math.random() * 3 * sk, Math.sin(a) * h + dz * .5, .045 + Math.random() * .06, 1.8); }
    for (let i = 0; i < nMist; i++) { const a = Math.random() * TAU, h = Math.random() * 4.2; this.drop(x, y + .05, z, Math.cos(a) * h, 1 + Math.random() * 4, Math.sin(a) * h, .022 + Math.random() * .03, 1.4); }
    if (sc >= .5) this.crown(x, y, z, k);
    if (this.onWet) this.onWet(x, z, 2.2 + 1.8 * k, .95, 12 + 5 * k);
  }
  crown(x, y, z, k) {
    let m = this.crowns.find(c => !c.visible) || this.crowns.reduce((a, b) => (a.userData.age > b.userData.age ? a : b));
    m.visible = true; m.position.set(x, y, z); m.userData.age = 0; m.userData.life = 1.5 + .5 * Math.min(1.5, k); const u = m.material.uniforms; u.uK.value = Math.max(.5, Math.min(2.6, k * 1.15)); u.uSeed.value = Math.random() * 40; u.uLife.value = m.userData.life; u.uAge.value = 0;
  }
  /* ---------- chamas ---------- */
  flame(x, y, z, size = 1.5, o = {}) {
    if ((window.FX_SCALE ?? 1) < .45) return null; const cap = o.max ?? 12; if (this.flames.length >= cap) { const old = this.flames.shift(); old.m.removeFromParent(); old.m.material.dispose(); }
    const m = new THREE.Mesh(this.fgeo, this.fmat()); m.position.set(x, y, z); m.renderOrder = 6; m.frustumCulled = false; this.scene.add(m);
    const f = { m, size, I: 0, target: 1, ttl: o.ttl ?? 6, age: 0, emb: 0 }; this.flames.push(f); return f;
  }
  update(dt) {
    this.t += dt; const fx = this.fx, cam = fx.camera, wy = this.waterY, P = this.p, V = this.v;
    this._sv.copy(this.sun).transformDirection(cam.matrixWorldInverse); this.dm.uniforms.uSunV.value.copy(this._sv);
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) { this.al[i] = 0; this.sz[i] = 0; continue; }
      this.life[i] -= dt; const dr = Math.exp(-.35 * dt); V[i * 3] *= dr; V[i * 3 + 1] = V[i * 3 + 1] * dr - 11 * dt; V[i * 3 + 2] *= dr; P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (V[i * 3 + 1] < 0) {
        const gy = this.groundY ? this.groundY(x, z) : -1e9, over = wy != null && gy < wy - .05;
        if (over && y <= wy) { if (this.sz[i] > .035 && Math.random() < .45) { const h = 1 + Math.random() * 1.2; this.drop(x, wy + .02, z, (Math.random() - .5) * h, 1.2 + Math.random() * 1.6, (Math.random() - .5) * h, this.sz[i] * .45, .8); }
          if (this.sz[i] > .03 && Math.random() < .09 && this.onRipple) this.onRipple(x, z, .3 + this.sz[i] * 4); this.life[i] = 0; continue; }
        if (y <= gy + .03) { if (this.onWet && this.sz[i] > .028 && Math.random() < .3 && gy > (wy ?? -1e9) + .15) this.onWet(x, z, .45 + this.sz[i] * 7, .85, 7); this.life[i] = 0; continue; }
      }
      this.al[i] = Math.min(1, this.life[i] * 3);
    }
    const g = this.dg.attributes; g.aPos.needsUpdate = g.aVel.needsUpdate = g.aSz.needsUpdate = g.aAl.needsUpdate = true;
    for (const m of this.crowns) { if (!m.visible) continue; m.userData.age += dt; m.material.uniforms.uAge.value = m.userData.age; if (m.userData.age > m.userData.life) m.visible = false; }
    for (let i = this.flames.length - 1; i >= 0; i--) {
      const f = this.flames[i]; f.age += dt; f.I += (Math.min(1, f.age / .35) * f.target - f.I) * Math.min(1, dt * 3); if (f.age > f.ttl) f.target = 0;
      if (f.age > f.ttl && f.I < .03) { f.m.removeFromParent(); f.m.material.dispose(); this.flames.splice(i, 1); continue; }
      const heat = this.heatAt(f.m.position.x, f.m.position.z), s = f.size * (.55 + .5 * f.I + .55 * heat) * (1 + .06 * Math.sin(this.t * 13 + f.m.id));
      f.m.scale.set(s * .8, s * 1.35, 1); f.m.rotation.y = Math.atan2(cam.position.x - f.m.position.x, cam.position.z - f.m.position.z); const u = f.m.material.uniforms; u.uT.value = this.t; u.uI.value = f.I;
      f.emb += dt * (3 + 9 * heat) * f.I * (window.FX_SCALE ?? 1);
      while (f.emb >= 1) { f.emb -= 1; const p = f.m.position, a = Math.random() * TAU;
        fx.emit(p.x + Math.cos(a) * s * .15, p.y + s * .5, p.z + Math.sin(a) * s * .15, 1, { color: [1, .5 + Math.random() * .3, .12], speed: .7, up: 1.6 + Math.random() * 2.2, life: 1.3, size: .05, grav: -.6, drag: .5 });
        if (Math.random() < .4) fx.puff(p.x, p.y + s * 1.1, p.z, 1, { color: [.16, .15, .14], r: .1, speed: .2, up: 1.1 + heat, size: .5 + s * .35, life: 2.2, vx: (this.wind ? this.wind.x : 0) * 1.4, vz: (this.wind ? this.wind.y : 0) * 1.4 }); }
    }
  }
}
