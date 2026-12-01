/* CyberArena · DIRETOR DE CINEMA v2
   Peças reutilizadas pelas cenas: LASER do Cyber (impacto + replay), ABISMO ETERNO do Atlas (várias câmeras, rosto, replay) e SUPERNOVA (voo pelos mundos reais).
   Este arquivo só calcula câmeras/caminhos e desenha camadas de tela (legenda, faixa REPLAY, cortes brancos). Quem chama (game.js) é quem posiciona atores e efeitos. */
import * as THREE from '../lib/three.module.min.js';
import { triggerImpactFlash } from './post.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export { sm as smooth };
const UP = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/* ---------- caminho suave (Catmull-Rom) parametrizado por distância: s = 0..1 anda com velocidade constante ---------- */
export class Path {
  constructor(pts) {
    this.p = pts.map(v => v.clone()); this.n = this.p.length; this.tab = [0]; const S = 240, prev = this.p[0].clone(), tmp = new THREE.Vector3();
    for (let i = 1; i <= S; i++) { this._raw(i / S, tmp); this.tab.push(this.tab[i - 1] + tmp.distanceTo(prev)); prev.copy(tmp); }
    this.S = S; this.len = this.tab[S] || 1;
  }
  _raw(u, out) {
    const n = this.n - 1; if (n < 1) return out.copy(this.p[0]);
    const f = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, p0 = this.p[Math.max(0, i - 1)], p1 = this.p[i], p2 = this.p[i + 1], p3 = this.p[Math.min(n, i + 2)], t2 = t * t, t3 = t2 * t;
    const c = (a, b, cc, d) => .5 * ((2 * b) + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
    return out.set(c(p0.x, p1.x, p2.x, p3.x), c(p0.y, p1.y, p2.y, p3.y), c(p0.z, p1.z, p2.z, p3.z));
  }
  at(s, out) {
    const want = clamp(s, 0, 1) * this.len; let lo = 0, hi = this.S;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.tab[mid] < want) lo = mid; else hi = mid; }
    const seg = this.tab[hi] - this.tab[lo] || 1, f = (want - this.tab[lo]) / seg; return this._raw((lo + f) / this.S, out);
  }
  tan(s, out) { this.at(clamp(s - .012, 0, 1), _a); this.at(clamp(s + .012, 0, 1), _b); return out.subVectors(_b, _a).normalize(); }
}

/* ---------- câmera de perseguição: segue o "núcleo" que corre pelo caminho (voo de mundo em mundo) ----------
   o: { back, lat, h, ahead, fov0, fov1, swing }  ·  groundAt(x,z) mantém a câmera acima do chão do mundo mostrado */
export function chaseCam(path, s, o, camPos, camLook, groundAt) {
  const core = _c; path.at(s, core); const T = path.tan(s, new THREE.Vector3()), side = new THREE.Vector3().crossVectors(UP, T).normalize();
  const sw = Math.sin(s * (o.swing || 5.5) * Math.PI * 2) * (o.lat || 0);
  camPos.copy(core).addScaledVector(T, -(o.back || 10)).addScaledVector(side, sw).addScaledVector(UP, o.h || 2);
  if (groundAt) camPos.y = Math.max(camPos.y, groundAt(camPos.x, camPos.z) + (o.min || 1.6));
  camLook.copy(core).addScaledVector(T, o.ahead || 8); return lerp(o.fov0 || 60, o.fov1 || 76, sm(s));
}

/* ---------- planos de personagens (Abismo Eterno): tudo calculado a partir dos corpos vivos ----------
   P = { A:{h,c,f,r}, V:{h,c,f,r}, C } — h cabeça, c peito, f frente (unitário no plano), r direita; C centro da cena. Retorna o FOV. */
export function charShot(sh, u, P, camPos, camLook) {
  const e = sm(u), X = sh.of === 'V' ? P.V : P.A, Y = sh.of === 'V' ? P.A : P.V, sd = sh.side || 1;
  switch (sh.k) {
    case 'face': { // rosto em primeiro plano, em 3/4 (ang = ângulo em relação à frente do rosto): assim o corpo do outro lutador não tampa a câmera
      const g = (sh.ang == null ? .95 : sh.ang) * sd, dd = lerp(sh.d0, sh.d1 == null ? sh.d0 : sh.d1, e);
      camPos.copy(X.h).addScaledVector(X.f, Math.cos(g) * dd).addScaledVector(X.r, Math.sin(g) * dd); camPos.y += sh.h || 0; camLook.copy(X.h); camLook.y += sh.ly || 0; break; }
    case 'over':   // por cima do ombro de X, olhando para Y
      _a.subVectors(Y.c, X.c); _a.y = 0; _a.normalize(); camPos.copy(X.h).addScaledVector(_a, -lerp(sh.d0, sh.d1 == null ? sh.d0 : sh.d1, e)).addScaledVector(X.r, sd * (sh.off == null ? .55 : sh.off)); camPos.y += sh.h == null ? .35 : sh.h; camLook.copy(Y.c); break;
    case 'side': { // perfil dos dois (travelling lento)
      _a.subVectors(P.V.c, P.A.c); _a.y = 0; _a.normalize(); _b.crossVectors(UP, _a).multiplyScalar(sd); const m = _c.addVectors(P.A.c, P.V.c).multiplyScalar(.5);
      camPos.copy(m).addScaledVector(_b, lerp(sh.d0, sh.d1 == null ? sh.d0 : sh.d1, e)).addScaledVector(_a, lerp(sh.s0 || 0, sh.s1 == null ? (sh.s0 || 0) : sh.s1, e)); camPos.y += sh.h || 0; camLook.copy(m); break; }
    case 'orbit': { // órbita em volta do casal
      const m = _c.addVectors(P.A.c, P.V.c).multiplyScalar(.5), g = lerp(sh.a0, sh.a1, e); camPos.set(m.x + Math.sin(g) * sh.r, m.y + (sh.h || 0), m.z + Math.cos(g) * sh.r); camLook.copy(m); break; }
    case 'low':    // rente ao chão olhando para cima, na frente de X
      camPos.copy(X.c).addScaledVector(X.f, lerp(sh.d0, sh.d1 == null ? sh.d0 : sh.d1, e)).addScaledVector(X.r, sd * (sh.off || 0)); camPos.y = X.c.y - (sh.down == null ? 1.6 : sh.down); camLook.copy(X.c); camLook.y += sh.ly || .2; break;
    case 'top': { const m = _c.addVectors(P.A.c, P.V.c).multiplyScalar(.5); camPos.copy(m); camPos.y += lerp(sh.h0, sh.h1 == null ? sh.h0 : sh.h1, e); camPos.x += sd * (sh.off || .01); camLook.copy(m); break; }
    case 'fall':   // acompanha X caindo, de lado e um pouco acima, com o buraco/escuridão atrás
      camPos.copy(X.c); camPos.x += P.D.x * sh.d + P.R.x * sd * (sh.off || 0); camPos.z += P.D.z * sh.d + P.R.z * sd * (sh.off || 0); camPos.y += lerp(sh.h0, sh.h1 == null ? sh.h0 : sh.h1, e); camLook.copy(X.c); camLook.y += sh.ly || 0; break;
    case 'wide':   // plano geral fixo longe do casal
      camPos.copy(P.C); camPos.x += P.R.x * sh.r * sd + P.D.x * (sh.back || 0); camPos.z += P.R.z * sh.r * sd + P.D.z * (sh.back || 0); camPos.y += lerp(sh.h0, sh.h1 == null ? sh.h0 : sh.h1, e); camLook.copy(P.C); camLook.y += sh.ly || 0; break;
    default: camPos.copy(P.C).add(_a.set(0, 6, 14)); camLook.copy(P.C);
  }
  return sh.fov != null ? sh.fov : lerp(sh.fov0 == null ? 55 : sh.fov0, sh.fov1 == null ? (sh.fov0 == null ? 55 : sh.fov0) : sh.fov1, e);
}
/* escolhe o plano da lista pelo tempo (cada plano: t0 inclusive, t1 exclusivo) */
export function pickShot(list, t) { for (const s of list) if (t >= s.t0 && t < s.t1) return s; return null; }

/* ---------- o "núcleo" da supernova que atravessa os mundos: esfera incandescente + halos (sem luzes novas, para não recompilar shaders) ---------- */
export function makeCore(scene, color = 0xffa044) {
  const g = new THREE.Group(), geos = [], mats = [];
  const mk = (r, c, op, add) => { const geo = new THREE.SphereGeometry(r, 24, 16), mat = new THREE.MeshBasicMaterial({ color: c, transparent: op < 1, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, fog: false }); geos.push(geo); mats.push(mat); const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m); return m; };
  const core = mk(.2, 0xfff3d6, .35, false), h1 = mk(1.3, color, .22, true), h2 = mk(2.1, color, .12, true), h3 = mk(3.4, 0xff6a1c, .08, true);   // v201: raio -60%, opacidade .35 — o personagem fica nítido dentro da aura laranja/dourada
  const shellW = mk(.9, 0xff2200, .3, true), shellS = mk(.95, 0xff2200, .1, true); shellW.material.wireframe = true;   // esfera externa distorcida/wireframe laranja-avermelhada
  g.visible = false; scene.add(g);
  return { group: g, show(v) { g.visible = v; }, setPos(p) { g.position.copy(p); }, setScale(k) { g.scale.setScalar(k); },
    pulse(t) { const k = 1 + Math.sin(t * 41) * .06 + Math.sin(t * 17) * .05; shellW.scale.set(1 + Math.sin(t * 13) * .13, 1 + Math.sin(t * 17 + 1) * .15, 1 + Math.sin(t * 11 + 2) * .12); shellW.rotation.y = t * 1.7; shellW.rotation.x = t * .9; shellS.scale.set(1 + Math.sin(t * 9 + 3) * .08, 1 + Math.sin(t * 15) * .1, 1 + Math.sin(t * 12 + 1) * .08); h1.scale.setScalar(k); h2.scale.setScalar(k * 1.08); h3.scale.setScalar(k * 1.2); core.scale.setScalar(1 + Math.sin(t * 29) * .03); },
    dispose() { g.removeFromParent(); geos.forEach(x => x.dispose()); mats.forEach(x => x.dispose()); } };
}

/* ---------- camadas de tela ---------- */
let cssDone = false;
function css() {
  if (cssDone || typeof document === 'undefined') return; cssDone = true; const st = document.createElement('style');
  st.textContent = '@keyframes cdBlink{0%,49%{opacity:1}50%,100%{opacity:.25}}@keyframes cdIn{0%{opacity:0;transform:translateX(-26px)}100%{opacity:1;transform:none}}';
  document.head.appendChild(st);
}
export function replayTag(on) {
  if (typeof document === 'undefined') return; css(); let el = document.getElementById('cineReplay');
  if (!on) { if (el) { el.style.transition = 'opacity .35s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 380); } return; }
  if (el) return; el = document.createElement('div'); el.id = 'cineReplay';
  el.style.cssText = 'position:fixed;inset:0;z-index:7;pointer-events:none;box-shadow:inset 0 0 140px rgba(0,0,0,.72);background:repeating-linear-gradient(0deg,rgba(255,255,255,.04) 0 1px,transparent 1px 3px);mix-blend-mode:normal';
  const t = document.createElement('div'); t.textContent = '● REPLAY'; t.style.cssText = 'position:absolute;right:6vw;top:12vh;color:#ff3b4a;font:900 clamp(18px,4.2vw,30px) system-ui,sans-serif;letter-spacing:.22em;text-shadow:0 0 16px rgba(255,60,80,.85),0 2px 8px #000;animation:cdBlink 1s steps(1) infinite';
  const s = document.createElement('div'); s.textContent = 'CÂMERA LENTA'; s.style.cssText = 'position:absolute;right:6vw;top:calc(12vh + 44px);color:#fff;opacity:.8;font:700 clamp(10px,2vw,14px) system-ui,sans-serif;letter-spacing:.4em';
  el.append(t, s); document.body.appendChild(el);
}
export function caption(title, sub, ms = 3600, color = '#ffb35a') {
  if (typeof document === 'undefined') return; css(); const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:6vw;bottom:15vh;z-index:8;pointer-events:none;color:#fff;animation:cdIn .7s cubic-bezier(.2,.8,.2,1) both;transition:opacity .6s';
  const a = document.createElement('div'); a.textContent = title; a.style.cssText = 'font:900 clamp(20px,5.4vw,40px) system-ui,sans-serif;letter-spacing:.2em;text-shadow:0 2px 14px #000,0 0 30px ' + color;
  const b = document.createElement('div'); b.textContent = sub || ''; b.style.cssText = 'margin-top:6px;font:600 clamp(11px,2.3vw,16px) system-ui,sans-serif;letter-spacing:.32em;opacity:.85;text-shadow:0 2px 10px #000';
  const ln = document.createElement('div'); ln.style.cssText = 'margin-top:10px;height:3px;width:min(42vw,260px);background:linear-gradient(90deg,' + color + ',transparent)';
  d.append(a, b, ln); document.body.appendChild(d); setTimeout(() => { d.style.opacity = '0'; }, Math.max(600, ms - 600)); setTimeout(() => d.remove(), ms);
}
/** FOV dinâmico: abre/fecha o campo de visão suavemente (efeito túnel de hipervelocidade). */
export function setDynamicFOV(camera, targetFov, lerpSpeed = 0.12) {
  if (Math.abs(camera.fov - targetFov) > 0.05) { camera.fov += (targetFov - camera.fov) * lerpSpeed; camera.updateProjectionMatrix(); }
}
export function whiteCut(ms = 380, color = '#fff') {
  if (typeof document === 'undefined') return; const d = document.createElement('div');
  const wh = /^(#fff(fff)?|white)$/i.test(color); if (wh) { ms = Math.min(ms, 60); try { triggerImpactFlash(45, .04); } catch (_) { } }   // corte branco: no máx. 0.35 de opacidade por 60 ms + flash de impacto
  d.style.cssText = 'position:fixed;inset:0;z-index:9;pointer-events:none;background:' + color + ';opacity:' + (wh ? .35 : 1) + ';transition:opacity ' + ms + 'ms ease-out'; document.body.appendChild(d);
  requestAnimationFrame(() => requestAnimationFrame(() => { d.style.opacity = '0'; })); setTimeout(() => d.remove(), ms + 80);
}

/** Modo cinema: esmaece o HUD de toque enquanto a câmera controla um especial. */
export function cinemaMode(on) {
  if (typeof document === 'undefined') return;
  if (on) document.body.classList.add('cinematic-mode'); else document.body.classList.remove('cinematic-mode');
}
