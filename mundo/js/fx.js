/* CyberArena · efeitos visuais: laser animado, faíscas, poeira, respingos, ondas de choque, números de dano. */
import * as THREE from '../lib/three.module.min.js';
import { Nature } from './fx_nature.js';
const TAU = Math.PI * 2;

export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera; this.beams = []; this.rings = []; this.flashes = [];
    // partículas (pool único de pontos)
    this.N = 2400; this.p = new Float32Array(this.N * 3); this.v = new Float32Array(this.N * 3); this.c = new Float32Array(this.N * 3); this.life = new Float32Array(this.N); this.max = new Float32Array(this.N); this.size = new Float32Array(this.N); this.grav = new Float32Array(this.N); this.drag = new Float32Array(this.N); this.k = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.c, 3)); this.aLife = new Float32Array(this.N); g.setAttribute('aLife', new THREE.BufferAttribute(this.aLife, 1)); this.aSize = new Float32Array(this.N); g.setAttribute('aSize', new THREE.BufferAttribute(this.aSize, 1));
    this.pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 500 } },
      vertexShader: 'attribute vec3 aCol;attribute float aLife;attribute float aSize;uniform float uScale;varying vec3 vC;varying float vL;void main(){vC=aCol;vL=aLife;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=aSize*uScale/max(.1,-mv.z)*(.4+.6*aLife);gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'varying vec3 vC;varying float vL;void main(){if(vL<=0.)discard;vec2 d=gl_PointCoord-.5;float a=exp(-dot(d,d)*12.)*vL;gl_FragColor=vec4(vC*a*1.6,a);}' });
    this.points = new THREE.Points(g, this.pm); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
    // poeira (normal, não aditiva)
    this.dm = this.pm.clone(); this.dm.blending = THREE.NormalBlending; this.dm.vertexShader = this.dm.vertexShader.replace('varying float vL;', 'varying float vL;varying float vS;').replace('vL=aLife;', 'vL=aLife;vS=aSize*91.7;');
    this.dm.fragmentShader = 'varying vec3 vC;varying float vL;varying float vS;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}void main(){if(vL<=0.)discard;vec2 d=gl_PointCoord-.5;float c=cos(vS),s=sin(vS);vec2 q=mat2(c,-s,s,c)*d;float n=vn(q*5.+vS)*.6+vn(q*11.-vS)*.4;float r=length(d)*2.;float a=smoothstep(1.,.15,r+(n-.5)*.7)*min(1.,(1.-vL)*7.+.1)*vL*.42;gl_FragColor=vec4(vC*(.78+.4*n),a);}';
    this.D = 600; this.dp = new Float32Array(this.D * 3); this.dv = new Float32Array(this.D * 3); this.dc = new Float32Array(this.D * 3); this.dl = new Float32Array(this.D); this.dmx = new Float32Array(this.D); this.ds = new Float32Array(this.D); this.dk = 0; this.dal = new Float32Array(this.D); this.das = new Float32Array(this.D);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(this.dp, 3)); dg.setAttribute('aCol', new THREE.BufferAttribute(this.dc, 3)); dg.setAttribute('aLife', new THREE.BufferAttribute(this.dal, 1)); dg.setAttribute('aSize', new THREE.BufferAttribute(this.das, 1));
    this.dust = new THREE.Points(dg, this.dm); this.dust.frustumCulled = false; this.dust.renderOrder = 4; scene.add(this.dust);
    // geometria do feixe: núcleo + brilho
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); this.beamGeo.translate(0, .5, 0); this.beamGeo.rotateX(Math.PI / 2);
    this.ringGeo = new THREE.RingGeometry(.85, 1, 64); this.ringGeo.rotateX(-Math.PI / 2);
    this.sphGeo = new THREE.SphereGeometry(1, 20, 14);
    this.dmgLayer = document.getElementById('dmg');
    this.nat = new Nature(this);   // v258: água, fogo e calor de combate simulados
  }
  emit(x, y, z, n, o = {}) {
    n = Math.max(1, Math.floor(n * (window.FX_SCALE ?? 1)));
    const col = o.color || [1, .8, .4], sp = o.speed ?? 6, up = o.up ?? 2, life = o.life ?? .5, size = o.size ?? .18;
    for (let i = 0; i < n; i++) {
      const k = this.k = (this.k + 1) % this.N, a = Math.random() * TAU, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), m = sp * (.3 + Math.random() * .7);
      let dx = Math.cos(a) * s, dy = u, dz = Math.sin(a) * s; if (o.dir) { dx = dx * (o.spread ?? .5) + o.dir[0]; dy = dy * (o.spread ?? .5) + o.dir[1]; dz = dz * (o.spread ?? .5) + o.dir[2]; }
      this.p[k * 3] = x; this.p[k * 3 + 1] = y; this.p[k * 3 + 2] = z; this.v[k * 3] = dx * m; this.v[k * 3 + 1] = dy * m + up; this.v[k * 3 + 2] = dz * m;
      this.c[k * 3] = col[0]; this.c[k * 3 + 1] = col[1]; this.c[k * 3 + 2] = col[2]; this.life[k] = this.max[k] = life * (.6 + Math.random() * .6); this.size[k] = size * (.6 + Math.random() * .8); this.grav[k] = o.grav ?? 12; this.drag[k] = o.drag ?? 2;
    }
  }
  puff(x, y, z, n, o = {}) {
    n = Math.max(1, Math.floor(n * (window.FX_SCALE ?? 1)));
    const col = o.color || [.62, .55, .45];
    for (let i = 0; i < n; i++) { const k = this.dk = (this.dk + 1) % this.D, a = Math.random() * TAU, m = (o.speed ?? 2.5) * (.4 + Math.random() * .6);
      this.dp[k * 3] = x + Math.cos(a) * (o.r || .2); this.dp[k * 3 + 1] = y + Math.random() * .2; this.dp[k * 3 + 2] = z + Math.sin(a) * (o.r || .2);
      this.dv[k * 3] = Math.cos(a) * m + (o.vx || 0); this.dv[k * 3 + 1] = (o.up ?? .8) * (.5 + Math.random()); this.dv[k * 3 + 2] = Math.sin(a) * m + (o.vz || 0);
      this.dc[k * 3] = col[0]; this.dc[k * 3 + 1] = col[1]; this.dc[k * 3 + 2] = col[2]; this.dl[k] = this.dmx[k] = (o.life ?? .9) * (.7 + Math.random() * .6); this.ds[k] = (o.size ?? .8) * (.6 + Math.random() * .8); }
  }
  /* laser: projétil com núcleo branco, brilho colorido e rastro */
  laser(from, dir, color, speed = 70, range = 28) {
    this.nat.pulse(from.x, from.z, .45);
    const c = new THREE.Color(color), core = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    const glow = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
    const head = new THREE.Mesh(this.sphGeo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }));
    for (const m of [core, glow, head]) { m.renderOrder = 6; this.scene.add(m); }
    const b = { pos: from.clone(), start: from.clone(), dir: dir.clone().normalize(), speed, range, t: 0, core, glow, head, color: c, dead: false, hitAt: null };
    this.beams.push(b); this.flash(from, color, .5, .12); this.emit(from.x, from.y, from.z, 10, { color: [c.r * .5 + .5, c.g * .5 + .5, c.b * .5 + .5], speed: 4, up: 0, life: .2, size: .12, dir: [b.dir.x, b.dir.y, b.dir.z], spread: .6, grav: 0 });
    return b;
  }
  starTex() {
    if (this._star) return this._star; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 70); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const spike = (ang, len, w) => { x.save(); x.translate(128, 128); x.rotate(ang); const l = x.createLinearGradient(-len, 0, len, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(.5, 'rgba(255,255,255,.95)'); l.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = l; x.beginPath(); x.moveTo(-len, 0); x.lineTo(0, -w); x.lineTo(len, 0); x.lineTo(0, w); x.closePath(); x.fill(); x.restore(); };
    spike(0, 126, 5); spike(Math.PI / 2, 126, 5); spike(Math.PI / 4, 78, 3); spike(-Math.PI / 4, 78, 3);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (this._star = t);
  }
  flash(p, color, size = 1, life = .15) {
    this.nat.pulse(p.x, p.z, .08 + Math.min(.5, size * .03));
    if (size >= 3 && (this.nStar || 0) < 6) { this.nStar = (this.nStar || 0) + 1;   // brilho em estrela (lens flare de anime)
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex(), color, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); sp.position.copy(p); const cap = Math.min(size * 2.2, Math.max(1.2, this.camera.position.distanceTo(p) * .55)); sp.scale.setScalar(cap); sp.renderOrder = 9; sp.material.rotation = Math.random() * 3; this.scene.add(sp); this.flashes.push({ m: sp, t: 0, life: Math.max(life, .18), size: cap / 2.2, star: true }); } const m = new THREE.Mesh(this.sphGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(p); m.scale.setScalar(size * .3); m.renderOrder = 7; this.scene.add(m); this.flashes.push({ m, t: 0, life, size }); }
  ring(x, y, z, color, r1 = 6, life = .5, w = .2) { this.nat.pulse(x, z, .12 + Math.min(.6, r1 * .02)); const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.set(x, y + .08, z); m.renderOrder = 6; this.scene.add(m); this.rings.push({ m, t: 0, life, r1 }); }
  impact(p, color, big) {
    this.nat.pulse(p.x, p.z, big ? 1 : .55);
    if (this.hook && this.hook.impact) this.hook.impact(p, big);
    if (this.waterY != null && p.y < this.waterY + .5) { this.splash(p.x, this.waterY, p.z, big ? 1.8 : 1.2); this.puff(p.x, this.waterY + .1, p.z, 5, { color: [.9, .95, 1], r: .4, speed: 1.1, up: 1.4, size: 1.1, life: 1.2 }); if (this.hook && this.hook.water) this.hook.water(p.x, p.z, big ? 2.2 : 1.5); }
    const c = new THREE.Color(color); this.flash(p, color, big ? 2.2 : 1.2, .16);
    this.emit(p.x, p.y, p.z, big ? 40 : 22, { color: [c.r * .6 + .4, c.g * .6 + .4, c.b * .6 + .4], speed: big ? 10 : 7, up: 1.5, life: .45, size: .14 });
    this.emit(p.x, p.y, p.z, 8, { color: [1, 1, 1], speed: 3, up: .5, life: .2, size: .3, grav: 0 });
    this.emit(p.x, p.y, p.z, big ? 18 : 9, { color: [1, 1, 1], speed: big ? 18 : 13, up: 0, life: .16, size: .07, grav: 0 });   // riscos de luz radiais
    this.emit(p.x, p.y, p.z, big ? 14 : 7, { color: [1, .6, .22], speed: 4, up: 3.5, life: 1, size: .1, grav: 11 });   // brasas que caem
    this.ring(p.x, p.y, p.z, color, big ? 4.2 : 2.6, .32, .1); this.puff(p.x, p.y, p.z, big ? 7 : 3, { r: .25, speed: 1.4, up: .7, size: 1, life: 1.1, color: [.3, .3, .34] });
  }
  hitSpark(p) { this.emit(p.x, p.y, p.z, 14, { color: [1, .85, .5], speed: 6, up: 1, life: .3, size: .12 }); this.flash(p, 0xffe0a0, .9, .1); }
  shock(x, y, z, color) { this.nat.pulse(x, z, 1.4); if (this.hook && this.hook.shock) this.hook.shock(x, y, z); this.ring(x, y, z, color, 7, .6); this.ring(x, y, z, 0xffffff, 4.5, .35); this.puff(x, y, z, 40, { r: 1.2, speed: 6, up: .6, size: 1.3, life: 1.1 }); this.emit(x, y + .3, z, 60, { color: [.7, .5, 1], speed: 12, up: 4, life: .7, size: .18 });
    const hc = new THREE.Color(color), hh = {}; hc.getHSL(hh); hc.setHSL((hh.h + .17) % 1, 1, .6); this.emit(x, y + .5, z, 30, { color: [hc.r, hc.g, hc.b], speed: 9, up: 5, life: .8, size: .2, grav: 5 });
    setTimeout(() => this.ring(x, y, z, hc, 12, .8, .12), 110); setTimeout(() => this.ring(x, y, z, 0xffffff, 16, .95, .06), 240);   // ondas em cascata
    this.flash(new THREE.Vector3(x, y + 1, z), color, 5.5, .24); this.emit(x, y + .25, z, 44, { color: [1, 1, 1], speed: 20, up: .6, life: .22, size: .07, grav: 0 });
    this.emit(x, y + .4, z, 26, { color: [1, .55, .2], speed: 5, up: 8, life: 1.4, size: .12, grav: 12 }); }
  fire(x, y, z, w = 1.6, life = 2.2) { return this.nat.flame(x, y, z, w, { ttl: life }); }
  splash(x, y, z, k = 1, o) { this.nat.splash(x, y, z, k, o); this.puff(x, y + .1, z, Math.max(1, (3 * k) | 0), { color: [.88, .95, 1], r: .3 * k, speed: 1.1, up: .5, size: .5 * Math.min(1.6, k), life: .6 }); }
  dustStep(x, y, z, k = 1) { if (this.hook && this.hook.dust) this.hook.dust(x, y, z, k); this.puff(x, y + .05, z, (3 * k) | 0, { r: .15, speed: .9 * k, up: .35, size: .45 * k, life: .7 }); }
  number(worldPos, text, color, big) {
    if (!this.dmgLayer) return; const v = worldPos.clone().project(this.camera); if (v.z > 1) return;
    // número de dano: tamanho cresce com o dano, cor e brilho por tipo, golpes grandes viram CRÍTICO com estouro de luz
    const n = (+text || 0) / ((window.CYBER_STATS && window.CYBER_STATS.NORM) || 1), el = document.createElement('div');   // limiares de CRÍTICO/DEVASTADOR na escala base el.className = 'dnum ' + (color || 'other') + (n >= 25 ? ' crit' : '') + (n >= 50 ? ' mega' : '');
    el.innerHTML = '<b>' + text + '</b>' + (n >= 25 ? '<i>' + (n >= 50 ? 'DEVASTADOR!' : 'CRÍTICO!') + '</i>' : '');
    el.style.setProperty('--s', Math.round(17 + Math.min(n, 80) * .55) + 'px'); el.style.setProperty('--dx', ((Math.random() - .5) * 70).toFixed(0) + 'px'); el.style.setProperty('--r', ((Math.random() - .5) * 16).toFixed(1) + 'deg');
    el.style.left = ((v.x * .5 + .5) * innerWidth + (Math.random() - .5) * 36) + 'px'; el.style.top = ((-v.y * .5 + .5) * innerHeight) + 'px'; this.dmgLayer.appendChild(el); setTimeout(() => el.remove(), n >= 25 ? 1300 : 1000);
  }
  update(dt, collide) {
    // projéteis
    for (const b of this.beams) {
      if (!b.dead) {
        const step = b.speed * dt, prev = b.pos.clone(); b.pos.addScaledVector(b.dir, step); b.t += dt;
        if (this.hook && this.hook.beam) this.hook.beam(prev, b.pos, b);   // v255: folhagem reage ao laser
        if (this.waterY != null && prev.y > this.waterY && b.pos.y <= this.waterY) { this.splash(b.pos.x, this.waterY, b.pos.z, .9); if (this.hook && this.hook.water) this.hook.water(b.pos.x, b.pos.z, 1.5); }
        const hit = collide ? collide(prev, b.pos, b) : null;
        if (hit) { b.pos.copy(hit.point); b.dead = true; b.fade = 0; this.impact(hit.point, b.color, hit.actor); }
        else if (b.pos.distanceTo(b.start) > b.range) { b.dead = true; b.fade = 0; this.emit(b.pos.x, b.pos.y, b.pos.z, 6, { color: [b.color.r, b.color.g, b.color.b], speed: 2, life: .25, grav: 0 }); }
      } else b.fade += dt;
      const tail = Math.min(b.pos.distanceTo(b.start), b.dead ? Math.max(0, 3.2 - b.fade * 30) : 3.2), back = b.pos.clone().addScaledVector(b.dir, -tail);
      for (const [m, w] of [[b.core, .055], [b.glow, .2]]) { m.position.copy(back); m.lookAt(b.pos); m.scale.set(w * (1 + Math.sin(b.t * 60) * .15), w * (1 + Math.cos(b.t * 50) * .15), Math.max(.01, tail)); }
      b.head.position.copy(b.pos); b.head.scale.setScalar(b.dead ? .001 : .22 + Math.sin(b.t * 40) * .04);
      const a = b.dead ? Math.max(0, 1 - b.fade * 8) : 1; b.core.material.opacity = a; b.glow.material.opacity = .55 * a;
      if (!b.dead && Math.random() < .6) this.emit(b.pos.x, b.pos.y, b.pos.z, 1, { color: [b.color.r, b.color.g, b.color.b], speed: .6, up: 0, life: .25, size: .1, grav: 0 });
      if (!b.dead) {   // hélice dupla de energia em volta do feixe + faíscas estalando na cauda
        if (!b.u) { const up = Math.abs(b.dir.y) > .95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); b.u = new THREE.Vector3().crossVectors(b.dir, up).normalize(); b.w = new THREE.Vector3().crossVectors(b.dir, b.u).normalize(); }
        for (let h = 0; h < 2; h++) for (let s = 0; s < 3; s++) { const ph = b.t * 38 + h * Math.PI + s * .9, back = s * .45, r = .3 - s * .06, cx = Math.cos(ph) * r, cy = Math.sin(ph) * r;
          this.emit(b.pos.x - b.dir.x * back + b.u.x * cx + b.w.x * cy, b.pos.y - b.dir.y * back + b.u.y * cx + b.w.y * cy, b.pos.z - b.dir.z * back + b.u.z * cx + b.w.z * cy, 1, { color: h ? [1, 1, 1] : [b.color.r * .6 + .4, b.color.g * .6 + .4, b.color.b * .6 + .4], speed: 0, up: 0, life: .16, size: .085, grav: 0 }); }
        if (Math.random() < .35) this.emit(b.pos.x - b.dir.x * Math.random() * 2.5, b.pos.y - b.dir.y * Math.random() * 2.5, b.pos.z - b.dir.z * Math.random() * 2.5, 2, { color: [1, 1, 1], speed: 3.5, up: 0, life: .14, size: .06, grav: 0 });
      }
    }
    this.beams = this.beams.filter(b => { if (b.dead && b.fade > .2) { for (const m of [b.core, b.glow, b.head]) { m.removeFromParent(); m.material.dispose(); } return false; } return true; });
    for (const f of this.flashes) { f.t += dt; const k = f.t / f.life; if (f.star) { f.m.scale.setScalar(f.size * 2.2 * (.5 + k * .7)); f.m.material.rotation += dt * 1.6; } else f.m.scale.setScalar(f.size * (.3 + k * .9)); f.m.material.opacity = Math.max(0, 1 - k) * (f.star ? .8 : 1); }
    this.flashes = this.flashes.filter(f => { if (f.t > f.life) { if (f.star) this.nStar--; f.m.removeFromParent(); f.m.material.dispose(); return false; } return true; });
    for (const r of this.rings) { r.t += dt; const k = r.t / r.life, e = 1 - (1 - k) ** 3; r.m.scale.setScalar(.3 + e * r.r1); r.m.material.opacity = Math.max(0, 1 - k) * .9; }
    this.rings = this.rings.filter(r => { if (r.t > r.life) { r.m.removeFromParent(); r.m.material.dispose(); return false; } return true; });
    this.nat.update(dt);
    // partículas
    const P = this.p, V = this.v;
    for (let i = 0; i < this.N; i++) { if (this.life[i] <= 0) { this.aLife[i] = 0; continue; } this.life[i] -= dt; const dr = Math.exp(-this.drag[i] * dt); V[i * 3] *= dr; V[i * 3 + 1] = V[i * 3 + 1] * dr - this.grav[i] * dt; V[i * 3 + 2] *= dr; P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt; this.aLife[i] = Math.max(0, this.life[i] / this.max[i]); this.aSize[i] = this.size[i]; }
    const g = this.points.geometry.attributes; g.position.needsUpdate = g.aLife.needsUpdate = g.aSize.needsUpdate = g.aCol.needsUpdate = true;
    for (let i = 0; i < this.D; i++) { if (this.dl[i] <= 0) { this.dal[i] = 0; continue; } this.dl[i] -= dt; const dr = Math.exp(-2.5 * dt); this.dv[i * 3] *= dr; this.dv[i * 3 + 1] *= dr; this.dv[i * 3 + 2] *= dr; this.dp[i * 3] += this.dv[i * 3] * dt; this.dp[i * 3 + 1] += this.dv[i * 3 + 1] * dt; this.dp[i * 3 + 2] += this.dv[i * 3 + 2] * dt; const k = this.dl[i] / this.dmx[i]; this.dal[i] = k; this.das[i] = this.ds[i] * (1.8 - k); }
    const d = this.dust.geometry.attributes; d.position.needsUpdate = d.aLife.needsUpdate = d.aSize.needsUpdate = d.aCol.needsUpdate = true;
  }
  setScale(s) { this.pm.uniforms.uScale.value = s; this.dm.uniforms.uScale.value = s; }
}
