/* CyberArena 3D · vegetação viva: pinheiros e árvores de copa em 3D (malha suave, sem cartões PNG) que balançam com o vento,
   arbustos que se abrem quando alguém passa, grama na GPU em volta do jogador, flores, trigo, pedras e folhas caindo/voando. */
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { NOISE_GLSL, WIND_GLSL, patchWorldVertex, HOT_GLSL } from './world_shaders.js';

export async function buildVegetation(ctx) {
  const { renderer, THREE, scene, CW, S, U, phys, heightAt, tex, Q, DOM, heightTex, maskTex, uDomain, WATER_Y, inPlatform, yieldUI } = ctx;
  const LT = ctx.lite || null;   // v157: Mundo Aberto em perfil leve (opt-in; null = comportamento de sempre). Declarado aqui no topo: registerProp() usa antes da seção da grama
  const TH = ctx.TH || 'classic', FIRE = TH === 'fire', FOREST = TH === 'forest', ULTRA = !!ctx.ultra; let KIND = '';
  /* cores por tema: Vale em Chamas = madeira carbonizada e mato seco; Floresta Ancestral = verde profundo com musgo */
  const themed = (p, leaf) => {
    if (FIRE) { if (!leaf) return [p[0] * 0.42, p[1] * 0.36, p[2] * 0.34]; if (KIND === 'bush' || KIND === 'wheat') return [0.16 * (0.7 + p[1] * 2), 0.09 * (0.7 + p[1] * 2), 0.035]; return [0.05 + p[1] * 0.15, 0.04 + p[1] * 0.1, 0.035]; }
    if (FOREST) { if (!leaf) return [p[0] * 0.85, p[1] * 1.12, p[2] * 0.8]; return [p[0] * 0.7, p[1] * 1.18, p[2] * 0.85]; }
    return p;
  };
  const W = CW.W, sx = new SimplexNoise({ random: CW.mulberry32(77) });

  /* ---------- geometrias ---------- */
  const finish = (g, col, leaf) => {
    g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); g.computeVertexNormals();
    const n = g.attributes.position.count, c = new Float32Array(n * 3), l = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = themed(typeof col === 'function' ? col(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : col, leaf); c[i * 3] = p[0]; c[i * 3 + 1] = p[1]; c[i * 3 + 2] = p[2]; l[i] = leaf; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(l, 1)); return g;
  };
  const displace = (g, amp, freq, seed = 0, yScale = 1) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = sx.noise3d(x * freq + seed, y * freq, z * freq) * amp + sx.noise3d(x * freq * 2.7, y * freq * 2.7 + seed, z * freq * 2.7) * amp * 0.35, L = Math.hypot(x, y * yScale, z) || 1; p.setXYZ(i, x + x / L * n, y + y / L * n * yScale, z + z / L * n); } return g; };
  const trunkCol = (x, y, z) => { const v = 0.5 + 0.2 * sx.noise3d(x * 3, y * 2, z * 3); return [0.11 * v * 2, 0.07 * v * 2, 0.045 * v * 2]; };
  function pineGeo(detail) {
    const parts = [], seg = detail ? 14 : 8, h = 10;
    let t = new THREE.CylinderGeometry(0.13, 0.32, h * 0.75, detail ? 10 : 6, 4); t.translate(0, h * 0.375, 0); displace(t, 0.03, 4); parts.push(finish(t, trunkCol, 0));
    const layers = detail ? 6 : 4;
    for (let i = 0; i < layers; i++) {
      const k = i / (layers - 1), r = (2.9 * (1 - k * 0.78) + 0.25) * (FIRE ? 0.22 : 1), ch = 3.0 - k * 1.1, y = 2.4 + k * (h - 3.6);
      let c = new THREE.ConeGeometry(r, ch, seg, detail ? 3 : 1); const p = c.attributes.position;
      for (let j = 0; j < p.count; j++) { const yy = p.getY(j), x = p.getX(j), z = p.getZ(j), a = Math.atan2(z, x), rr = Math.hypot(x, z) / r; const droop = rr * rr * 0.55, wav = 1 + 0.16 * Math.sin(a * (5 + i) + i * 2.1) + 0.08 * sx.noise3d(x, yy + i, z);
        p.setXYZ(j, x * wav, yy - droop + (yy < -ch / 2 + 0.01 ? 0.25 : 0), z * wav); }
      c.translate(0, y + ch / 2, 0); displace(c, 0.12, 1.4, i * 3);
      parts.push(finish(c, (x, yy, z) => { const shade = 0.55 + 0.45 * Math.min(1, Math.hypot(x, z) / r) * (0.6 + 0.4 * k), n = 0.85 + 0.25 * sx.noise3d(x * 2, yy * 2, z * 2); return [0.035 * shade * n, 0.105 * shade * n, 0.045 * shade * n]; }, 1));
    }
    return mergeGeometries(parts);
  }
  function oakGeo(detail) {
    const parts = [];
    let t = new THREE.CylinderGeometry(0.22, 0.42, 4.2, detail ? 10 : 6, 4); t.translate(0, 2.1, 0); displace(t, 0.05, 3); parts.push(finish(t, trunkCol, 0));
    for (const [ax, az, len] of [[0.6, 0.2, 2.2], [-0.5, 0.45, 2.0], [0.1, -0.7, 1.9]]) { const b = new THREE.CylinderGeometry(0.07, 0.16, len, 6, 2); b.translate(0, len / 2, 0); b.rotateZ(-ax); b.rotateX(az); b.translate(0, 3.4, 0); parts.push(finish(b, trunkCol, 0)); }
    const blobs = [[0, 6.0, 0, 2.6], [1.6, 5.2, 0.6, 1.9], [-1.5, 5.4, 0.8, 1.9], [0.4, 5.0, -1.6, 1.8], [-0.6, 7.2, -0.3, 1.8], [0.9, 6.6, 1.4, 1.6], [-1.2, 6.4, -1.2, 1.5]];
    if (FIRE) for (const [ax, az, len] of [[1.0, 0.9, 1.6], [-0.9, -0.6, 1.5], [0.3, 1.2, 1.3], [-0.4, -1.1, 1.2]]) { const b = new THREE.CylinderGeometry(0.03, 0.09, len, 5, 2); b.translate(0, len / 2, 0); b.rotateZ(-ax); b.rotateX(az); b.translate(0, 4.4, 0); parts.push(finish(b, trunkCol, 0)); }
    blobs.forEach(([x, y, z, r], i) => { if (i > 4 || FIRE) return; r *= 1.12; let s = new THREE.IcosahedronGeometry(r, detail ? 3 : 1); displace(s, r * 0.22, 0.9, i * 5.3, 0.9); s.translate(x, y, z);
      parts.push(finish(s, (px, py, pz) => { const up = Math.max(0, Math.min(1, (py - 4) / 4)), n = 0.8 + 0.35 * (sx.noise3d(px * 1.3, py * 1.3, pz * 1.3) * 0.5 + 0.5); return [(0.05 + up * 0.05) * n, (0.13 + up * 0.08) * n, (0.035 + up * 0.01) * n]; }, 1)); });
    return mergeGeometries(parts);
  }
  function bushGeo() {
    const parts = []; [[0, 0.55, 0, 0.75], [0.5, 0.45, 0.2, 0.55], [-0.45, 0.4, 0.25, 0.55], [0.1, 0.4, -0.5, 0.5]].forEach(([x, y, z, r], i) => {
      let s = new THREE.IcosahedronGeometry(r, 2); displace(s, r * 0.25, 2.2, i * 7, 0.85); s.translate(x, y, z);
      parts.push(finish(s, (px, py, pz) => { const n = 0.75 + 0.4 * (sx.noise3d(px * 3, py * 3, pz * 3) * 0.5 + 0.5), up = Math.min(1, py / 1.1); return [(0.05 + up * 0.05) * n, (0.12 + up * 0.09) * n, 0.04 * n]; }, 1)); });
    return mergeGeometries(parts);
  }
  function rockGeo(seed) { let g = new THREE.IcosahedronGeometry(1, 2); displace(g, 0.26, 0.9, seed); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.78 + 0.1); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); g.computeVertexNormals();
    const uv = new Float32Array(p.count * 2); for (let i = 0; i < g.attributes.position.count; i++) { uv[i * 2] = g.attributes.position.getX(i) * 0.5 + g.attributes.position.getZ(i) * 0.3; uv[i * 2 + 1] = g.attributes.position.getY(i) * 0.5; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }
  function flowerGeo() {
    const stem = new THREE.CylinderGeometry(0.012, 0.018, 0.45, 5, 2); stem.translate(0, 0.225, 0);
    const head = new THREE.SphereGeometry(0.06, 8, 6); head.scale(1, 0.45, 1); head.translate(0, 0.46, 0);
    const parts = [finish(stem, [0.05, 0.16, 0.04], 0)];
    for (let i = 0; i < 5; i++) { const pt = new THREE.SphereGeometry(0.055, 8, 5); pt.scale(1.3, 0.25, 0.7); pt.translate(0.07, 0.46, 0); pt.rotateY(i / 5 * Math.PI * 2); parts.push(finish(pt, [1, 1, 1], 1)); }
    parts.push(finish(head, [0.9, 0.7, 0.1], 1)); return mergeGeometries(parts);
  }
  function wheatGeo() {
    const parts = []; const r = CW.mulberry32(3);
    for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 0.45, z = (r() - 0.5) * 0.45, h = 0.85 + r() * 0.35, lean = (r() - 0.5) * 0.3;
      const st = new THREE.CylinderGeometry(0.008, 0.014, h, 4, 3); st.translate(0, h / 2, 0); st.rotateZ(lean); st.translate(x, 0, z); parts.push(finish(st, [0.32, 0.26, 0.07], 1));
      const ear = new THREE.SphereGeometry(0.035, 4, 3); ear.scale(1, 3.2, 1); ear.translate(0, h + 0.08, 0); ear.rotateZ(lean); ear.translate(x, 0, z); parts.push(finish(ear, [0.5, 0.38, 0.1], 1)); }
    return mergeGeometries(parts);
  }

  /* ---------- materiais com vento ---------- */
  const BEND_KEYS = new Set(['pine', 'oak', 'treeBark', 'treeCard']), BENDON = true;   // v268: a árvore dobra ao ser empurrada em TODAS as qualidades (antes só Médio+)
  const SSS = !ULTRA && Q >= 2;                                                            // v257: translucidez falsa da folha (contra a luz), só Alto+
  const foliage = (stiff, flutter, inter, key, base = {}, band = null) => patchWorldVertex(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, ...base }), U, `
      vWp = wpos.xyz; vLeaf = aLeaf;
      wpos.xyz += windDisp(base, hgt, ${stiff.toFixed(5)}, 0.) ;
      wpos.xyz += vec3(sin(uTime*5.7 + wpos.x*1.7 + wpos.y), cos(uTime*4.9 + wpos.z*1.9) * .5, sin(uTime*6.6 + wpos.y*2.1)) * ${flutter.toFixed(3)} * aLeaf * (.35 + uWind.z);
      ${inter ? 'wpos.xyz += interDisp(wpos.xyz, min(hgt, 1.6), ' + inter.toFixed(2) + ');' : ''}
      ${BENDON && BEND_KEYS.has(key) ? 'wpos.xyz += treeBend(base, hgt);' : ''}`,
    { band, mapBias: key === 'treeCard' ? 0.8 : 0, key: key + ((key === 'pine' || key === 'oak') && tex.bark && tex.leaf ? '-tri' : '') + (SSS && key === 'treeCard' ? '-sss' : ''), vertexHead: 'attribute float aLeaf; varying vec3 vWp; varying float vLeaf;',
      fragment: (sh) => { const TRI = (key === 'pine' || key === 'oak') && tex.bark && tex.leaf; if (TRI) { sh.uniforms.uBarkT = { value: tex.bark.map }; sh.uniforms.uLeafT = { value: tex.leaf.map }; }
        sh.uniforms.uPlayer = U.uPlayer; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPlayer; varying vec3 vWp; varying float vLeaf;' + (TRI ? 'uniform sampler2D uBarkT, uLeafT;' : '') + NOISE_GLSL)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          {
            /* folhagem entre a câmera e o personagem fica "vazada" (pontilhado), como em jogos de tiro em 3ª pessoa */
            vec3 cp = cameraPosition, pp = uPlayer; vec3 seg = pp - cp; float L = length(seg); vec3 sd = seg / max(L, 1e-3);
            float t = clamp(dot(vWp - cp, sd), 0., L); float dl = length(vWp - (cp + sd * t));
            float near = 1. - smoothstep(.9, 2.2, distance(vWp, cp));
            float occ = (1. - smoothstep(.7, 1.7, dl)) * step(t, L - .6);
            float k = 0. * max(near, occ);   /* v256: sem vazado pontilhado (os "furos"): a câmera é afastada da copa pelo jogo */
            float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
            if (k > 0. && n < k) discard;
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float lf = vnoise(vWp.xz * 5.1 + vWp.y * 3.7) * .6 + vnoise(vWp.xy * 11.) * .4;
          diffuseColor.rgb *= mix(1., .7 + .6 * lf, vLeaf);
          ${TRI ? `vec3 wnT = abs(normalize(cross(dFdx(vWp), dFdy(vWp)))); wnT = pow(wnT, vec3(3.)); wnT /= (wnT.x + wnT.y + wnT.z);
          vec3 bkT = texture2D(uBarkT, vWp.zy * .42).rgb * wnT.x + texture2D(uBarkT, vWp.xz * .42).rgb * wnT.y + texture2D(uBarkT, vWp.xy * .42).rgb * wnT.z;
          vec3 lfT = texture2D(uLeafT, vWp.zy * .8).rgb * wnT.x + texture2D(uLeafT, vWp.xz * .8).rgb * wnT.y + texture2D(uLeafT, vWp.xy * .8).rgb * wnT.z;
          diffuseColor.rgb *= mix(bkT * 3.4, lfT * 3.0, vLeaf);` : ''}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vLeaf * .18;
          ${SSS && key === 'treeCard' ? `#if NUM_DIR_LIGHTS > 0
          { /* v257 · luz atravessando a folha: com o sol atrás da copa, as bordas ganham brilho verde-amarelado */
            vec3 Lv = normalize(directionalLights[0].direction), Vv = normalize(vViewPosition);
            float bl = pow(clamp(-dot(Vv, Lv), 0., 1.), 3.);
            reflectedLight.directDiffuse += vec3(.62, .84, .2) * diffuseColor.rgb * directionalLights[0].color * bl * (.3 + .7 * vLeaf) * .85; }
          #endif` : ''}`); } });
  const pineMat = foliage(0.0042, 0.025, 0, 'pine'), oakMat = foliage(0.0065, 0.05, 0, 'oak'), bushMat = foliage(0.03, 0.03, 0.55, 'bush'), flowerMat = foliage(0.35, 0.02, 0.4, 'flower'), wheatMat = foliage(0.22, 0.03, 0.5, 'wheat');
  const rockMat = new THREE.MeshStandardMaterial({ ...tex.rock, color: 0xc8c0b4, roughness: 1 });

  /* ---------- distribuição ---------- */
  /* v259: pedra em encosta afunda até o ponto mais baixo da base (antes ficava pairando no lado de baixo) */
  const lowG = (x, z, s) => { let m = heightAt(x, z); const c = m; for (let k = 0; k < 8; k++) { const a = k * .785; m = Math.min(m, heightAt(x + Math.cos(a) * s * .85, z + Math.sin(a) * s * .85)); } return Math.max(m, c - 1.4 * s); };
  const trees = [], pines = [], oaks = [], bushes = [], rocks = [], flowers = [], canopies = [];
  const ix0 = Math.floor(-(W.HX + W.EXT + 4) / CW.CS), ix1 = Math.ceil((W.HX + W.EXT + 4) / CW.CS), iz0 = Math.floor(-(W.HZ + W.EXT + 4) / CW.CS), iz1 = Math.ceil((W.HZ + W.EXT + 4) / CW.CS);
  const bush3 = Q === 0 ? 0.6 : 1, TREE_SC = .66;   // v252: árvores menores (proporção com o personagem)
  for (let ix = ix0; ix <= ix1; ix++) {
    for (let iz = iz0; iz <= iz1; iz++) for (const o of CW.cellObjects(ix, iz)) {
      const x = o.x * S, z = o.z * S; if (inPlatform(x, z, 6)) continue; const y = heightAt(x, z);
      if (o.t === 'pine' || o.t === 'oak') {
        const s = o.s * TREE_SC * (o.t === 'pine' ? 1.05 : 1.0), r = (o.t === 'pine' ? 0.4 : 0.55) * s, ry = (o.seed % 628) / 100;
        const tit = { x, y: y - 0.1, z, s, ry, kind: 'tree' }; (o.t === 'pine' ? pines : oaks).push(tit);
        trees.push({ x, z, r: (o.t === 'pine' ? 2.6 : 3) * s });
        canopies.push({ x, y: y + (o.t === 'pine' ? 6 : 5.8) * s, z, r: (o.t === 'pine' ? 2 : 2.8) * s, oak: o.t === 'oak' });
        tit.sol = phys.add({ type: 'circle', x, z, r, y0: y - 1, y1: y + 9 * s });
        tit.canopy = phys.add({ type: 'circle', x, z, r: (o.t === 'pine' ? 1.7 : 2.5) * s, y0: y + (o.t === 'pine' ? 1.3 : 3.1) * s, y1: y + 9 * s, noRay: true });   // v248: a copa também é sólida (folhas não atravessam); tiros passam
      } else if (o.t === 'bush') { if ((o.seed % 100) / 100 < bush3) bushes.push({ x, y: y - 0.05, z, s: o.s * 1.15, ry: (o.seed % 628) / 100 }); }
      else if (o.t === 'rock') { const s = o.s * 0.9 * S; const rit = { x, y: lowG(x, z, s) - 0.25 * s, z, s, ry: (o.seed % 628) / 100, sy: 0.8 + (o.seed % 50) / 100, kind: 'rock' }; rocks.push(rit); const top = y + s * 0.6; rit.sol = phys.add({ type: 'circle', x, z, r: s * 0.85, y0: y - 1, y1: top, vault: top - y < 1.3, floor: true }); }
      else if (o.t === 'flowers') { const r = CW.mulberry32(o.seed); const pal = [[0.9, 0.2, 0.25], [0.95, 0.85, 0.2], [0.85, 0.85, 0.95], [0.6, 0.3, 0.9], [1, 0.5, 0.15]], col = pal[(r() * pal.length) | 0];
        for (let i = 0; i < o.n; i++) { const fx = x + (r() - 0.5) * 3, fz = z + (r() - 0.5) * 3; flowers.push({ x: fx, y: heightAt(fx, fz) - 0.02, z: fz, s: 0.8 + r() * 0.6, ry: r() * 6.28, col }); } }
    }
    if (ix % 12 === 0) { ctx.prog(0.6 + 0.2 * (ix - ix0) / (ix1 - ix0), 'Plantando a floresta'); await yieldUI(); }
  }
  for (const c of CW.crags) { const x = c.x * S, z = c.z * S, y = heightAt(x, z), s = c.s * S * 0.75; if ((c.seed % 3) === 0) continue; rocks.push({ x, y: lowG(x, z, s * 0.8) - 0.45 * s, z, s: s * 0.8, ry: (c.seed % 628) / 100, sy: 1.1 }); phys.add({ type: 'circle', x, z, r: s * 0.8, y0: y - 1, y1: y + s * 0.6, floor: true }); }
  const wheat = [];
  for (const f of CW.LAYOUT.fields) { const r = CW.mulberry32(f.x0 * 31 + f.z0); for (let z = f.z0 * S + 0.6; z < f.z1 * S - 0.3; z += 0.95) for (let x = f.x0 * S + 0.4; x < f.x1 * S - 0.3; x += 0.7) { const jx = x + (r() - 0.5) * 0.2, jz = z + (r() - 0.5) * 0.2; wheat.push({ x: jx, y: heightAt(jx, jz) - 0.05, z: jz, s: 0.9 + r() * 0.3, ry: r() * 6.28 }); } }

  /* ---------- instâncias em blocos (para descartar o que está fora da câmera) com 2 níveis de detalhe ---------- */
  /* v157 · props pequenos (pedras, arbustos, flores, trigo, tocos): só no modo leve. A cada chamada de cullProps, as instâncias a mais de
     LT.propDist da câmera saem do desenho (compactação das matrizes + mesh.count); objetos grandes (raio > 3 m) nunca são ocultados. */
  const PROPS = [];
  function registerProp(m) {
    if (!LT || !m || !m.isInstancedMesh) return m;
    const n = m.count, mats = m.instanceMatrix.array, geoR = (m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).radius, rad = new Float32Array(n);
    for (let i = 0; i < n; i++) { const o = i * 16, a = Math.hypot(mats[o], mats[o + 1], mats[o + 2]), b = Math.hypot(mats[o + 4], mats[o + 5], mats[o + 6]), c = Math.hypot(mats[o + 8], mats[o + 9], mats[o + 10]); rad[i] = geoR * Math.max(a, b, c); }
    const at = [m.instanceMatrix, ...(m.instanceColor ? [m.instanceColor] : []), ...Object.values(m.geometry.attributes).filter(a => a.isInstancedBufferAttribute)];
    if (!m.boundingSphere) m.computeBoundingSphere();      // esfera de TODAS as instâncias, fixada antes de compactar (continua valendo como limite)
    PROPS.push({ m, n, big: rad.some(r => r > 3), mats: mats.slice(), rad, idx: new Uint32Array(n), sig: -1, attrs: at.map(a => ({ a, src: a.array.slice(), sz: a.itemSize })) });
    return m;
  }
  function cullProps(cam) {
    if (!PROPS.length) return;
    const H = LT.propDist;
    for (const p of PROPS) {
      if (!cam) { if (p.sig !== -1) { for (const t of p.attrs) { t.a.array.set(t.src); t.a.needsUpdate = true; } p.m.count = p.n; p.sig = -1; } continue; }
      const bs = p.m.boundingSphere, d = Math.hypot(bs.center.x - cam.x, bs.center.y - cam.y, bs.center.z - cam.z) - bs.radius;
      if (!p.big && d > H + 3) { if (p.sig !== -2) { p.m.count = 0; p.sig = -2; } continue; }   // bloco inteiro além do limite: nem testa instância por instância
      const mt = p.mats, rd = p.rad, idx = p.idx; let j = 0, sig = 7;
      for (let i = 0; i < p.n; i++) {
        const o = i * 16, dx = mt[o + 12] - cam.x, dy = mt[o + 13] - cam.y, dz = mt[o + 14] - cam.z, r = rd[i], lim = H + r;
        if (r > 3 || dx * dx + dy * dy + dz * dz <= lim * lim) { idx[j++] = i; sig = (sig * 31 + i) | 0; }
      }
      sig = (sig * 31 + j) | 0; if (sig === p.sig) continue; p.sig = sig;
      for (const t of p.attrs) { const sz = t.sz, dst = t.a.array, src = t.src; for (let k = 0; k < j; k++) { const so = idx[k] * sz, d0 = k * sz; for (let c = 0; c < sz; c++) dst[d0 + c] = src[so + c]; } t.a.needsUpdate = true; }
      p.m.count = j;
    }
  }
  /* v217 · cenário destrutível: árvores e pedras grandes caem quando um poder passa por cima.
     REG liga cada item às suas instâncias (todas as faixas de LOD); ao destruir, a matriz vira escala 0, o colisor some e o item entra em "caídos". */
  const REG = new Map(), ZERO = new Float32Array(16), DEAD = new Set();
  const CH = 72, lodGroups = [];
  if (globalThis.__DBGLOD !== undefined) globalThis.__lod = lodGroups;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function instanced(items, geoHi, geoLo, mat, { shadow = true, color = false, lodDist = 70, ch = CH, band = null, prop = false, recv = true } = {}) {
    { const gc = globalThis.__GPUCLASS; if (gc === 'low') { shadow = false; lodDist *= .55; } else if (gc === 'mid') { lodDist *= .75; if (items.length > 40) shadow = false; } }   // v204: sombra das árvores é o que mais pesa no celular fraco
    const callNo = globalThis.__DBGLOD !== undefined ? (globalThis.__icall = (globalThis.__icall || 0) + 1) : 0;
    const buckets = new Map();
    for (const it of items) { const k = Math.floor(it.x / ch) + ',' + Math.floor(it.z / ch); let b = buckets.get(k); if (!b) buckets.set(k, b = []); b.push(it); }
    for (const list of buckets.values()) {
      const m = new THREE.InstancedMesh(geoHi, mat, list.length); m.castShadow = shadow; m.receiveShadow = recv;
      list.forEach((it, i) => { if (it.kind) { let r = REG.get(it); if (!r) REG.set(it, r = []); r.push({ m, i }); } _e.set(0, it.ry || 0, 0); _q.setFromEuler(_e); _p.set(it.x, it.y, it.z); _s.set(it.s, it.s * (it.sy || 1), it.s); _m.compose(_p, _q, _s); m.setMatrixAt(i, _m); if (color) m.setColorAt(i, new THREE.Color(...it.col)); });
      m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); scene.add(m);
      if (prop) registerProp(m);
      m.userData.callId = callNo;
      if (band) { let cx = 0, cz = 0; for (const it of list) { cx += it.x; cz += it.z; } cx /= list.length; cz /= list.length; let rr = 0; for (const it of list) rr = Math.max(rr, Math.hypot(it.x - cx, it.z - cz)); m.visible = band[0] === 0; lodGroups.push({ m, band, c: { x: cx, z: cz }, rr }); }
      else if (geoLo) lodGroups.push({ m, hi: geoHi, lo: geoLo, c: m.boundingSphere.center.clone(), d: lodDist + m.boundingSphere.radius });
    }
  }
  if (FOREST) { const r2 = CW.mulberry32(404); for (const t of trees) if (r2() < 0.7) { const a = r2() * 6.28, d = t.r * (0.8 + r2() * 0.6), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (!inPlatform(x, z, 6) && heightAt(x, z) > WATER_Y + 0.2) bushes.push({ x, y: heightAt(x, z) - 0.05, z, s: 0.9 + r2() * 0.6, ry: r2() * 6.28 }); } }
  if (ULTRA) { bushes.splice(0, bushes.length, ...bushes.filter((_, i) => i % 2 === 0)); flowers.length = 0; }
  /* v255: arbustos também são sólidos (colisão baixa e estreita: dá pra contornar, não atravessa) */
  for (const b of bushes) if (b.s >= 0.85) b.sol = phys.add({ type: 'circle', x: b.x, z: b.z, r: 0.34 * b.s, y0: b.y - 0.6, y1: b.y + 0.8 * b.s, noRay: true });
  if (FIRE) flowers.length = 0;
  KIND = 'tree';
  /* ---------- v144 · ÁRVORES DE VERDADE: tronco e galhos com casca PBR (UV real + normal), folhagem feita de cartões de folhas/agulhas ---------- */
  const REALTREES = !FIRE && tex.bark && tex.bark.map && tex.bushes && tex.bushes.map && tex.conifer && tex.conifer.map; globalThis.__REALTREES = !!REALTREES;
  if (REALTREES) {
    const V3 = THREE.Vector3;
    const tubeGeo = (pts, radii, radial, vTile) => {
      const n = pts.length, P = [], UV = [], I = [], T = new V3(), Nn = new V3(), B = new V3(), ref = new V3(); let len = 0, prevN = null;
      const uRep = Math.max(1, Math.round(Math.PI * 2 * radii[0] / 0.85));
      for (let i = 0; i < n; i++) {
        if (i === 0) T.subVectors(pts[1], pts[0]); else if (i === n - 1) T.subVectors(pts[i], pts[i - 1]); else T.subVectors(pts[i + 1], pts[i - 1]); T.normalize();
        if (!prevN) { ref.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0); Nn.crossVectors(ref, T).normalize(); } else Nn.copy(prevN).addScaledVector(T, -prevN.dot(T)).normalize();
        prevN = Nn.clone(); B.crossVectors(T, Nn); if (i > 0) len += pts[i].distanceTo(pts[i - 1]);
        for (let j = 0; j <= radial; j++) { const a = j / radial * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); P.push(pts[i].x + (Nn.x * c + B.x * sn) * radii[i], pts[i].y + (Nn.y * c + B.y * sn) * radii[i], pts[i].z + (Nn.z * c + B.z * sn) * radii[i]); UV.push(j / radial * uRep, len / vTile); }
      }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + 1, c = a + radial + 1, d = c + 1; I.push(a, b, c, b, d, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
      const cnt = P.length / 3, col = new Float32Array(cnt * 3).fill(0.9); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(cnt), 1)); return g;
    };
    const newAcc = () => ({ P: [], N: [], UV: [], C: [], I: [] });
    const addCard = (acc, ctr, right, up, w, h, cx, cy, cols, rows, cc, shade) => {   // cartão de folhas com frente e verso, normais "de copa"
      const hw = w / 2, hh = h / 2, tmp = new V3();
      for (const side of [0, 1]) {
        const b = acc.P.length / 3;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          tmp.copy(ctr).addScaledVector(right, sx * hw).addScaledVector(up, sy * hh); acc.P.push(tmp.x, tmp.y, tmp.z);
          const nx = tmp.x - cc.x, ny = tmp.y - cc.y, nz = tmp.z - cc.z, l = Math.hypot(nx, ny, nz) || 1; let ux = nx / l, uy = ny / l * 0.7 + 0.45, uz = nz / l; const ll = Math.hypot(ux, uy, uz); acc.N.push(ux / ll, uy / ll, uz / ll);
          acc.UV.push((cx + (sx > 0 ? 1 : 0)) / cols, ((rows - 1 - cy) + (sy > 0 ? 1 : 0)) / rows); acc.C.push(shade * 0.95, shade, shade * 0.9);
        }
        if (side === 0) acc.I.push(b, b + 1, b + 2, b, b + 2, b + 3); else acc.I.push(b, b + 2, b + 1, b, b + 3, b + 2);
      }
    };
    const accGeo = (acc) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(acc.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(acc.C, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(acc.P.length / 3).fill(1), 1)); g.setIndex(acc.I); return g; };
    const trunkLean = (seed, t) => [Math.sin(t * 2.1 + seed) * 0.14 * t, Math.cos(t * 1.7 + seed * 1.3) * 0.11 * t];
    const realPine = (seed, lod = 0) => {
      const r = CW.mulberry32(seed * 977 + 5), h = 10.5, tp = [], tr = [], parts = [], acc = newAcc(), cc = new V3(0, 6, 0), step = (Q >= 2 ? 0.62 : Q >= 1 ? 0.72 : 0.85) * (lod === 2 ? 2.3 : lod ? 1.7 : 1);
      for (let i = 0; i <= 8; i++) { const t = i / 8, [lx, lz] = trunkLean(seed, t); tp.push(new V3(lx, t * h, lz)); tr.push(0.3 * Math.pow(1 - t, 0.85) * (1 + (t < 0.1 ? 0.7 * (1 - t / 0.1) : 0)) + 0.04); }
      parts.push(tubeGeo(tp, tr, lod === 2 ? 4 : lod ? 5 : (Q >= 2 ? 10 : 8), 0.9));
      for (let y = 1.6; y < h - 0.3; y += step) {
        const k = (y - 1.6) / (h - 1.9), L = 2.9 * Math.pow(1 - k, 0.85) + 0.5, nb = lod === 2 ? 4 : (k < 0.5 ? 6 : 5), [lx, lz] = trunkLean(seed, y / h);
        for (let j = 0; j < nb; j++) {
          const a = j / nb * 6.2832 + y * 2.3 + r() * 0.6, dx = Math.cos(a), dz = Math.sin(a), up = k > 0.88 ? 0.55 : 0, drop = 0.3 + 0.12 * r(), p0 = new V3(lx, y, lz);
          const p1 = new V3(lx + dx * L * 0.5, y + up * L * 0.3 - drop * L * 0.2 + 0.05, lz + dz * L * 0.5), p2 = new V3(lx + dx * L, y + up * L * 0.7 - drop * L * 0.55, lz + dz * L);
          if (lod !== 2) parts.push(tubeGeo([p0, p1, p2], [0.05 * (1 - k * 0.5) + 0.02, 0.032 * (1 - k * 0.5) + 0.012, 0.01], 4, 0.5));
          const dir = new V3(dx, (p2.y - p0.y) / L, dz).normalize(), side = new V3(-dz, 0, dx), mid = p0.clone().lerp(p2, 0.52), shade = 0.62 + 0.38 * (0.35 + 0.65 * Math.min(1, L / 3));
          for (const tilt of (lod ? [0] : [-0.5, 0.5])) { const upv = side.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(new V3(0, 1, 0), Math.sin(tilt)); addCard(acc, mid, dir, upv, L * (lod === 2 ? 2.0 : lod ? 1.4 : 0.98), L * (lod === 2 ? 1.4 : lod ? 1.0 : 0.72), (r() * 4) | 0, (r() * 2) | 0, 4, 2, cc, shade); }
        }
      }
      return { trunk: mergeGeometries(parts), cards: accGeo(acc) };
    };
    const realOak = (seed, lod = 0) => {
      const r = CW.mulberry32(seed * 733 + 11), parts = [], acc = newAcc(), cc = new V3(0, 6.1, 0), tp = [], tr = [], tips = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6, [lx, lz] = trunkLean(seed, t * 0.5); tp.push(new V3(lx, t * 4.4, lz)); tr.push(0.4 * Math.pow(1 - t, 0.55) * (1 + (t < 0.12 ? 0.8 * (1 - t / 0.12) : 0)) + 0.13); }
      parts.push(tubeGeo(tp, tr, lod === 2 ? 4 : lod ? 6 : (Q >= 2 ? 12 : 8), 0.9));
      const limbs = lod === 2 ? 2 : lod ? 3 : (Q >= 2 ? 7 : Q >= 1 ? 5 : 4);
      for (let i = 0; i < limbs; i++) {
        const a = i / limbs * 6.2832 + r() * 0.7, dx = Math.cos(a), dz = Math.sin(a), y0 = 2.9 + r() * 1.0, D = 2.4 + r() * 1.0, H = 1.9 + r() * 1.2, pts = [];
        for (let k = 0; k <= (lod === 2 ? 2 : 4); k++) { const t = k / (lod === 2 ? 2 : 4); pts.push(new V3(dx * D * Math.pow(t, 0.9) + Math.sin(t * 5 + i) * 0.18, y0 + H * Math.pow(t, 1.25), dz * D * Math.pow(t, 0.9) + Math.cos(t * 4 + i) * 0.18)); }
        parts.push(tubeGeo(pts, [0.2, 0.17, 0.13, 0.095, 0.055].slice(0, pts.length), lod === 2 ? 4 : 6, 0.8)); tips.push(pts[pts.length - 1].clone());
        for (let b = 0; b < (lod === 2 ? 0 : 2); b++) { const t0 = pts[2 + b], a2 = a + (b ? 0.9 : -0.9), L2 = 1.5 + r() * 0.7, e = new V3(t0.x + Math.cos(a2) * L2, t0.y + 0.9 + r() * 0.5, t0.z + Math.sin(a2) * L2);
          parts.push(tubeGeo([t0, t0.clone().lerp(e, 0.55).add(new V3(0, 0.15, 0)), e], [0.085, 0.06, 0.03], 5, 0.6)); tips.push(e.clone()); }
      }
      const AT = tex.foliage && tex.foliage.map ? { cols: 4, rows: 2, cells: [0, 1, 4, 5, 6, 1, 5], k: 0.9 } : { cols: 3, rows: 3, cells: [2, 4, 5, 6, 7, 8, 2, 5, 8], k: 1.0 };
      const n = (Q >= 2 ? 105 : Q >= 1 ? 82 : 58) * (lod === 2 ? 0.16 : lod ? 0.45 : 1) | 0, cells = AT.cells;          // só as células de folhas soltas (as de "bola" densa parecem blobs lisos)
      for (let i = 0; i < n; i++) {
        let c; if (i < tips.length * 3) c = tips[i % tips.length].clone().add(new V3((r() - 0.5) * 1.3, (r() - 0.25) * 1.0, (r() - 0.5) * 1.3));   // v256: folhas em tufos nas pontas dos galhos (copa com vãos e galhos visíveis)
        else { const u = r() * 6.2832, v = Math.acos(2 * r() - 1), rad = 0.72 + 0.28 * Math.cbrt(r()); c = new V3(cc.x + Math.sin(v) * Math.cos(u) * 3.0 * rad, cc.y + Math.cos(v) * 2.1 * rad, cc.z + Math.sin(v) * Math.sin(u) * 3.0 * rad); }
        const dist = Math.min(1, c.distanceTo(cc) / 3.2), shade = 0.64 + 0.36 * dist, sz = (1.7 + r() * 0.9) * AT.k * (lod === 2 ? 2.1 : lod ? 1.3 : 1), cell = cells[(r() * cells.length) | 0];
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.0, r() * 6.2832, (r() - 0.5) * 1.0));
        for (let k = 0; k < (lod === 2 ? 1 : 2); k++) { const rt = new V3(1, 0, 0).applyQuaternion(q), upv = new V3(0, 1, 0).applyQuaternion(q); if (k) { rt.set(0, 0, 1).applyQuaternion(q); } addCard(acc, c, rt, upv, sz, sz * 0.93, cell % AT.cols, (cell / AT.cols) | 0, AT.cols, AT.rows, cc, shade); }
      }
      return { trunk: mergeGeometries(parts), cards: accGeo(acc) };
    };
    const barkBase = { map: tex.bark.map, normalMap: tex.bark.normalMap, roughnessMap: tex.bark.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) };
    const sc = ULTRA ? 0.7 : 1;
    /* v252: Alto/Supremo/Máx — árvores completas bem mais longe (sem aparecer aos poucos); Leve/Ultra mantêm as faixas curtas */
    const BANDS = (!ULTRA && Q >= 2) ? { near: [0, 110], mid: [110, 170], far2: [170, 270], old: [270, 1e9] }
      : (!ULTRA && Q >= 1) ? { near: [0, 80], mid: [80, 140], far2: [140, 240], old: [240, 1e9] }
      : { near: [0, (ULTRA ? 24 : 26)], mid: [(ULTRA ? 24 : 26), 68 * sc], far2: [68 * sc, 170 * sc], old: [170 * sc, 1e9] };
    /* cada faixa de distância tem seu próprio material que recorta por ÁRVORE (não por bloco): nunca aparece a árvore nova e a antiga juntas */
    const barkB = {}, pineCardB = {}, oakCardB = {};
    for (const nm of ['near', 'mid', 'far2']) {
      barkB[nm] = foliage(0.0042, 0.0, 0, 'treeBark', barkBase, BANDS[nm]);
      pineCardB[nm] = foliage(0.0042, 0.035, 0.3, 'treeCard', { map: tex.conifer.map, alphaTest: 0.4, roughness: 0.85 }, BANDS[nm]);
      oakCardB[nm] = foliage(0.0065, 0.06, 0.3, 'treeCard', { map: (tex.foliage && tex.foliage.map) || tex.bushes.map, alphaTest: tex.foliage ? 0.5 : 0.42, roughness: 0.85 }, BANDS[nm]);
    }
    /* v257 · árvores distantes = FOTOS reais (carvalho e pinheiro das referências) em planos cruzados, com vento; troca por distância sem aparecer de repente.
       Ultra leve: árvore 3D só bem perto, o resto vira foto (bem mais leve). Alto/Supremo/Máx: árvore 3D até 270 m, foto depois. */
    const phTex = (n) => { const t = new THREE.TextureLoader().load(new URL('../../assets/photo/' + n, import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = ULTRA ? 2 : 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
    const boardGeo = (w, h, planes, bias) => {
      const parts = [];
      for (let k = 0; k < planes; k++) for (let side = 0; side < 2; side++) {
        const g = new THREE.PlaneGeometry(w, h, 1, 4); g.translate(0, h / 2, 0); if (side) g.rotateY(Math.PI); g.rotateY(k * Math.PI / planes + bias);
        const n = g.attributes.normal, ps = g.attributes.position, cnt = ps.count, col = new Float32Array(cnt * 3), lf = new Float32Array(cnt);
        for (let v = 0; v < cnt; v++) { const x = ps.getX(v) * 0.22, z = ps.getZ(v) * 0.22, y = 1.0, l = Math.hypot(x, y, z); n.setXYZ(v, x / l, y / l, z / l); const t = ps.getY(v) / h, sh = 0.78 + 0.26 * t; col[v * 3] = sh; col[v * 3 + 1] = sh; col[v * 3 + 2] = sh * 0.96; lf[v] = Math.pow(t, 1.6) * 0.8; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(lf, 1)); parts.push(g);
      }
      return mergeGeometries(parts);
    };
    const BP = ULTRA ? 2 : 3, bFrom = ULTRA ? BANDS.near[1] : Q >= 2 ? BANDS.far2[1] : Q >= 1 ? BANDS.far2[0] : BANDS.far2[0], bBand = [bFrom, 1e9];
    /* v267 · a "foto" agora é tirada das árvores DO PRÓPRIO JOGO (mesmo tronco e mesmas folhas dos pacotes), não de uma foto de referência.
       Renderiza a árvore (tronco + cartões, sem luz: só cor) num alvo transparente; o jogo ilumina o painel depois. Se algo falhar, volta à foto antiga. */
    const snap = (mk, cardMap, cardAlpha) => {
      try {
        if (!renderer || !cardMap || !tex.bark || !tex.bark.map) return null;
        const T = mk(), bb = new THREE.Box3(); for (const g of [T.trunk, T.cards]) { g.computeBoundingBox(); bb.union(g.boundingBox); }
        const hw = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z)) * 1.03, y0 = Math.min(0, bb.min.y), y1 = bb.max.y * 1.01, ar = (y1 - y0) / (2 * hw);
        const W = Math.round(Math.min(ULTRA ? 384 : 640, ar > 1 ? (ULTRA ? 384 : 640) / ar : (ULTRA ? 384 : 640))), H = Math.round(W * ar);
        const rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
        rt.texture.anisotropy = ULTRA ? 2 : 8;
        const vc = (g) => !!g.attributes.color;
        const mTr = new THREE.MeshBasicMaterial({ map: tex.bark.map, vertexColors: vc(T.trunk), color: 0xd8c8b8 });
        const mCd = new THREE.MeshBasicMaterial({ map: cardMap, vertexColors: vc(T.cards), alphaTest: cardAlpha, side: THREE.DoubleSide });
        const sc = new THREE.Scene(); sc.add(new THREE.Mesh(T.trunk, mTr), new THREE.Mesh(T.cards, mCd));
        const cam = new THREE.OrthographicCamera(-hw, hw, y1, y0, 0.1, 300); cam.position.set(0, 0, 100); cam.lookAt(0, 0, 0);
        const pRT = renderer.getRenderTarget(), pC = renderer.getClearColor(new THREE.Color()), pA = renderer.getClearAlpha();
        renderer.setRenderTarget(rt); renderer.setClearColor(0x34551f, 0); renderer.clear(); renderer.render(sc, cam);
        renderer.setRenderTarget(pRT); renderer.setClearColor(pC, pA);
        mTr.dispose(); mCd.dispose(); T.trunk.dispose(); T.cards.dispose();
        return { map: rt.texture, rt, w: hw * 2, h: y1 - y0 };
      } catch (e) { console.warn('foto da árvore', e); globalThis.__TREESNAP_ERR = String(e && e.message || e).slice(0, 40); return null; }
    };
    const pSnap = snap(() => realPine(1), tex.conifer.map, 0.4), oSnap = snap(() => realOak(1), (tex.foliage && tex.foliage.map) || tex.bushes.map, tex.foliage ? 0.5 : 0.42);
    globalThis.__TREESNAP = { pRT: pSnap && pSnap.rt, oRT: oSnap && oSnap.rt, pine: !!pSnap, oak: !!oSnap, ps: pSnap && [pSnap.w, pSnap.h], os: oSnap && [oSnap.w, oSnap.h] };
    const pineBoardMat = foliage(0.0042, 0.03, 0, 'treeBoard', { map: pSnap ? pSnap.map : phTex('pine_card.webp'), alphaTest: 0.45, roughness: 0.88 }, bBand);
    const oakBoardMat = foliage(0.0065, 0.05, 0, 'treeBoard', { map: oSnap ? oSnap.map : phTex('oak_card.webp'), alphaTest: 0.45, roughness: 0.88 }, bBand);
    const pineBoard = pSnap ? boardGeo(pSnap.w, pSnap.h, BP, 0.3) : boardGeo(8.4, 11.4, BP, 0.3), oakBoard = oSnap ? boardGeo(oSnap.w, oSnap.h, BP, 0.7) : boardGeo(9.2, 8.8, BP, 0.7);
    const NV = 2;
    for (let v = 0; v < NV; v++) {
      const pl = pines.filter((_, i) => i % NV === v), ol = oaks.filter((_, i) => i % NV === v), P = [realPine(v + 1), realPine(v + 1, 1), realPine(v + 1, 2)], O = [realOak(v + 1), realOak(v + 1, 1), realOak(v + 1, 2)];
      const sets = [['near', 36, true], ['mid', 36, false], ['far2', 90, false]].slice(0, ULTRA ? 1 : Q >= 2 ? 3 : 2);
      sets.forEach(([name, ch, sh], k) => {
        const o = { ch, band: BANDS[name], shadow: sh };
        instanced(pl, P[k].trunk, null, barkB[name], o); instanced(pl, P[k].cards, null, pineCardB[name], { ...o, shadow: name === 'near' && Q >= 1, recv: false });   // v257: cartões de agulhas NÃO recebem sombra (a sombra de cartão recortado no mapa de sombra vira quadrados de ~3–5 cm = o "quadriculado"); o escurecimento já vem da cor por cartão
        instanced(ol, O[k].trunk, null, barkB[name], o); instanced(ol, O[k].cards, null, oakCardB[name], { ...o, shadow: name === 'near' && Q >= 1, recv: false });
      });
      instanced(pl, pineBoard, null, pineBoardMat, { ch: 140, band: bBand, shadow: false }); instanced(ol, oakBoard, null, oakBoardMat, { ch: 140, band: bBand, shadow: false });
    }
  } else {
    instanced(pines, pineGeo(true), pineGeo(false), pineMat, { lodDist: ULTRA ? 35 : 60 });
    instanced(oaks, oakGeo(true), oakGeo(false), oakMat, { lodDist: ULTRA ? 32 : 55 });
  }
  KIND = 'bush';
  if (tex.bushes && tex.bushes.map && !FIRE) {
    /* v143 · arbustos fotográficos: 3 planos cruzados (cada um com frente e verso próprios, normais "de copa"), um atlas 3×3 escolhido por instância,
       vento + empurrão de quem passa; a sombra vem de um proxy invisível (esfera achatada) para não ficar com "cara de papelão". */
    const baseGeo = (() => {
      const parts = [];
      for (let k = 0; k < 3; k++) for (let side = 0; side < 2; side++) {
        const g = new THREE.PlaneGeometry(2.0, 1.85); g.translate(0, 0.92, 0); if (side) g.rotateY(Math.PI); g.rotateY(k * Math.PI / 3);
        const n = g.attributes.normal, p = g.attributes.position;
        for (let v = 0; v < n.count; v++) { const x = p.getX(v) * 0.4, z = p.getZ(v) * 0.4, y = 1.0, l = Math.hypot(x, y, z) || 1; n.setXYZ(v, x / l, y / l, z / l); }
        parts.push(g);
      }
      return mergeGeometries(parts);
    })();
    /* v257 · atlas de arbustos refeito com a FOTO do arbusto de referência (9 variações: espelho, escala e posição) */
    const bushAtlas = (() => {
      try {
        const CS = ULTRA ? 256 : 512, cv = document.createElement('canvas'); cv.width = cv.height = CS * 3; const cx = cv.getContext('2d');
        const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = ULTRA ? 2 : 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
        const im = new Image(); im.onload = () => {
          for (let c = 0; c < 9; c++) {
            const gx = (c % 3) * CS, gy = Math.floor(c / 3) * CS, k = 0.82 + ((c * 37) % 17) / 17 * 0.18, w = CS * k, h = w * im.height / im.width;
            cx.save(); cx.beginPath(); cx.rect(gx, gy, CS, CS); cx.clip(); cx.translate(gx + CS / 2, gy + CS); if (c % 2) cx.scale(-1, 1); cx.drawImage(im, -w / 2, -h - CS * 0.01, w, h); cx.restore();
          }
          t.needsUpdate = true;
        };
        im.src = new URL('../../assets/photo/bush_card.webp', import.meta.url).href; return t;
      } catch (e) { return tex.bushes.map; }
    })();
    const spriteMat = patchWorldVertex(new THREE.MeshStandardMaterial({ map: bushAtlas, alphaTest: 0.42, side: THREE.FrontSide, roughness: 0.9, metalness: 0, color: 0xffffff }), U,
      'wpos.xyz += windDisp(base, hgt, 0.03, 0.); wpos.xyz += vec3(sin(uTime*4.1 + wpos.x*1.3 + wpos.z), 0., cos(uTime*3.7 + wpos.z*1.1)) * .045 * (.35 + uWind.z) * hgt; wpos.xyz += interDisp(wpos.xyz, hgt * .9, .8);', { key: 'bushSprite', mapBias: 1.3 });
    const prevOBC = spriteMat.onBeforeCompile;
    spriteMat.onBeforeCompile = (sh, r) => { prevOBC(sh, r); sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = (vMapUv + vec2(mod(aCell, 3.), 2. - floor(aCell / 3.))) / 3.;\n#endif'); };
    spriteMat.customProgramCacheKey = () => 'bushSpriteAtlas';
    const blobGeo = new THREE.SphereGeometry(0.78, 8, 6); blobGeo.scale(1, 0.75, 1); blobGeo.translate(0, 0.7, 0);
    const blobMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    /* arbustos decorativos extras: sub-bosque, margens de rio, prados e clareiras (só visual: a lista "bushes" de esconderijo não muda) */
    const deco = [], rq = CW.mulberry32(4242), stepD = [6.5, 5.0, 4.0][Q], HXs = CW.W.HX * S, HZs = CW.W.HZ * S;
    for (let x = -HXs + 8; x < HXs - 8; x += stepD) for (let z = -HZs + 8; z < HZs - 8; z += stepD) {
      const jx = x + (rq() - 0.5) * stepD, jz = z + (rq() - 0.5) * stepD; if (inPlatform(jx, jz, 6)) continue; if (CW.RANKED && CW.tentSpots().some(q => Math.hypot(jx - q.x, jz - q.z) < q.R + 6)) continue;   // v251: clareira das tendas
      const bx = jx / S, bz = jz / S; if (CW.freeness(bx, bz) < 0.7) continue;
      const h = heightAt(jx, jz); if (h < WATER_Y + 0.35 || CW.slopeAt(bx, bz) > 0.45) continue;
      const ri = CW.riverInfo(bx, bz), pr = 0.2 + 0.75 * CW.forestDensity(bx, bz) + 0.35 * CW.meadow(bx, bz) + (ri && ri.t < 9 ? 0.3 : 0);
      if (rq() > pr) continue;
      const n = 1 + ((rq() * 3) | 0); for (let k = 0; k < n; k++) { const fx = jx + (rq() - 0.5) * 2.6, fz = jz + (rq() - 0.5) * 2.6; deco.push({ x: fx, y: heightAt(fx, fz) - 0.05, z: fz, s: 0.75 + rq() * 1.3, ry: rq() * 6.28, cell: (rq() * 9) | 0 }); }
    }
    const all = bushes.map(b => ({ ...b, cell: (b.ry * 100 | 0) % 9 })).concat(deco);
    const bk = new Map(); for (const it of all) { const k = Math.floor(it.x / 72) + ',' + Math.floor(it.z / 72); let l = bk.get(k); if (!l) bk.set(k, l = []); l.push(it); }
    for (const list of bk.values()) {
      const g = baseGeo.clone(), cells = new Float32Array(list.length); list.forEach((it, i) => { cells[i] = it.cell; });
      g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 1));
      const m = new THREE.InstancedMesh(g, spriteMat, list.length), pb = new THREE.InstancedMesh(blobGeo, blobMat, list.length);
      list.forEach((it, i) => { _e.set(0, it.ry || 0, 0); _q.setFromEuler(_e); _p.set(it.x, it.y, it.z); _s.set(it.s, it.s * 0.9, it.s); _m.compose(_p, _q, _s); m.setMatrixAt(i, _m); pb.setMatrixAt(i, _m); });
      m.castShadow = false; m.receiveShadow = false; m.computeBoundingSphere(); scene.add(m); registerProp(m);
      if (Q >= 1) { pb.castShadow = true; pb.receiveShadow = false; pb.computeBoundingSphere(); scene.add(pb); registerProp(pb); }
    }
    ctx.decoBushes = deco.length;
  } else instanced(bushes, bushGeo(), null, bushMat, { shadow: Q >= 1, prop: true });
  { const rg = [rockGeo(1), rockGeo(7), rockGeo(13)]; rg.forEach((g, i) => instanced(rocks.filter((_, k) => k % 3 === i), g, null, rockMat, { prop: true })); }
  instanced(flowers, flowerGeo(), null, flowerMat, { shadow: false, color: true, prop: true });
  KIND = 'wheat';
  instanced(wheat, wheatGeo(), null, wheatMat, { shadow: false, prop: true });
  KIND = '';
  await yieldUI();

  /* ---------- grama na GPU: lâminas que acompanham o jogador, dobram com vento e com quem passa ---------- */
  const GR0 = [15, 20, 26][Q], GN0 = [9000, 20000, 36000][Q], GR = LT ? Math.min(GR0, LT.grassR) : GR0, GN = LT ? Math.min(GN0, LT.grass) : GN0;
  {
    const blade = new THREE.PlaneGeometry(0.09, 1, 1, 4); blade.translate(0, 0.5, 0);
    const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * 0.85)); }
    const g = new THREE.InstancedBufferGeometry(); g.index = blade.index; g.attributes.position = blade.attributes.position; g.attributes.uv = blade.attributes.uv;
    const off = new Float32Array(GN * 3), r = CW.mulberry32(55);
    for (let i = 0; i < GN; i++) { off[i * 3] = r() * GR * 2; off[i * 3 + 1] = r() * GR * 2; off[i * 3 + 2] = r(); }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3)); g.instanceCount = GN;
    const GSH = !!globalThis.__SHADOWS && Q >= 1;   // v259: a grama também RECEBE a sombra real (árvore, personagem, pedra) — usa os mesmos trechos de sombra do three
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: true, lights: GSH,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, ...(GSH ? [THREE.UniformsLib.lights] : []), { uFocus: { value: new THREE.Vector2() }, uR: { value: GR }, uWK: { value: 1 } }]),
      vertexShader: '#include <common>\n#include <fog_pars_vertex>\n' + (GSH ? '#include <shadowmap_pars_vertex>\n' : '') + NOISE_GLSL + WIND_GLSL + `
        attribute vec3 aOff; uniform vec2 uFocus; uniform float uR, uWK; uniform sampler2D uH, uM; uniform vec4 uDom; uniform vec3 uSun; uniform vec4 uWet[24]; ${HOT_GLSL}
        varying vec3 vC; varying float vT; varying float vL; varying float vR; varying float vB; varying float vTr; varying float vWt; varying float vBp;
        void main(){
          vec2 wp = uFocus - uR + mod(aOff.xy - (uFocus - uR), 2. * uR);
          vec2 uv = (wp - uDom.xy) / uDom.zw; float gh = texture2D(uH, uv).r; vec4 mk = texture2D(uM, uv);
          float r = aOff.z, dist = length(wp - uFocus);
          float keep = step(r, mk.r * 1.05 - .05) * (1. - smoothstep(uR * .65, uR, dist));
          float hgt = (.32 + .45 * fract(r * 7.31) + mk.b * .25) * keep; float bpg = burnMapAt(wp); hgt *= 1. - smoothstep(.12, .75, bpg) * .93; vBp = bpg;
          float ang = r * 81.7, t = position.y;
          vec3 local = vec3(position.x * cos(ang), 0., position.x * sin(ang));
          vec3 base = vec3(wp.x, gh - .03, wp.y);
          vec3 w = base + local + vec3(0., t * hgt, 0.);
          vec2 lean = vec2(cos(ang * 1.3), sin(ang * 1.3)) * .18 * t * t * hgt;
          w.xz += lean;
          w += (windDisp(base + vec3(r * 43., 0., r * 19.), t * hgt, 1.5, 0.) * 2.3 + windDisp(base * 2.3, t * hgt, .9, .22) * .45) * uWK;
          w += interDisp(w, t * hgt, 1.9);
          float n = vnoise(wp * .08) * .6 + vnoise(wp * .5) * .4;
          ${FIRE ? 'vec3 c0 = mix(vec3(.07,.045,.02), vec3(.1,.06,.03), n), c1 = mix(vec3(.28,.17,.06), vec3(.36,.24,.09), n);' : FOREST ? 'vec3 c0 = mix(vec3(.025,.09,.02), vec3(.05,.13,.03), n), c1 = mix(vec3(.09,.24,.05), vec3(.16,.3,.07), n);' : 'vec3 c0 = mix(vec3(.05,.12,.025), vec3(.09,.18,.035), n), c1 = mix(vec3(.16,.3,.06), vec3(.27,.34,.08), n);'}
          vC = mix(c0, c1, t) * mix(1., .7, mk.g);
          { float hp = hotPoll(wp); vC = mix(vC, vec3(dot(vC, vec3(.3, .5, .2))) * vec3(.62, .56, .5), hp * .7) * (1. - .28 * hp); }   /* v258: grama suja de fumaça onde há luta */
          vTr = pow(max(dot(-normalize(cameraPosition - w), uSun), 0.), 4.);   /* luz que atravessa a lâmina (contra-luz) */
          vB = blastBurn(base); vWt = 0.; ${Q >= 1 ? 'for (int i = 0; i < 24; i++) { vec4 wq = uWet[i]; if (wq.w > .002) vWt = max(vWt, wq.w * smoothstep(wq.z, wq.z * .5, length(base.xz - wq.xy))); }' : ''} vR = r; vT = t; vL = .55 + .45 * max(dot(normalize(vec3(-lean.x, 1., -lean.y)), uSun), 0.);
          vec4 mvPosition = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mvPosition;
          ${GSH ? 'vec4 worldPosition = vec4(w, 1.); vec3 transformedNormal = normalMatrix * vec3(0., 1., 0.);\n#include <shadowmap_vertex>' : ''}
          #include <fog_vertex>
        }`,
      fragmentShader: '#include <common>\n#include <fog_pars_fragment>\n' + (GSH ? '#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\n' : '') + `varying vec3 vC; varying float vT; varying float vL; varying float vR; varying float vB; varying float vTr; varying float vWt; varying float vBp;
        void main(){ float bv = fract(vR * 13.7), dry = smoothstep(.72, 1., fract(vR * 5.3));   /* v253: variação por folha, base sombreada e pontas secas = grama menos "de desenho" */
          vec3 c = vC * (vL * 1.25 + .25) * (.8 + .4 * bv) * mix(.5, 1., smoothstep(0., .45, vT)); c += vec3(.06,.08,.02) * vT * vT; c = mix(c, c * vec3(1.35,1.15,.6) + vec3(.03,.025,0.), dry * vT * .8); c += vec3(.32, .46, .06) * vTr * vT * .75; c = mix(c, vec3(.05, .045, .04) * (.7 + bv * .8), smoothstep(.08, .6, vBp)); c *= 1. - .85 * vB; c *= 1. - .3 * vWt; c += vec3(.05,.07,.08) * vWt * vT * vL; c = mix(c, vec3(dot(c, vec3(.3,.5,.2))) * .15, smoothstep(.25, .7, vB)); c += vec3(.5,.12,.01) * max(0., vB - .6) * vT; ${GSH ? 'float shw = getShadowMask(); c *= mix(vec3(.4, .45, .55), vec3(1.), shw);' : ''} gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`
    });
    Object.assign(mat.uniforms, { uTime: U.uTime, uWind: U.uWind, uInter: U.uInter, uWet: U.uWet, uHot: U.uHot, uSmog: U.uSmog, uBlast: U.uBlast, uBlastD: U.uBlastD, uBurnMap: U.uBurnMap, uBurnDom: U.uBurnDom, uH: { value: heightTex }, uM: { value: maskTex }, uDom: uDomain, uSun: { value: new THREE.Vector3(-0.45, 0.72, 0.35).normalize() } });
    const grass = new THREE.Mesh(g, mat); grass.frustumCulled = false; grass.receiveShadow = GSH; scene.add(grass);
    ctx.grass = { mat, geo: g, base: GN };
  }

  /* ---------- v143 · flores 3D na GPU: haste + pétalas (não é imagem no chão), balançam com o vento e dobram quando alguém passa ---------- */
  {
    const GRF0 = [15, 20, 26][Q], FN0 = [2600, 6000, 10500][Q], GRF = LT ? Math.min(GRF0, LT.grassR) : GRF0, FN = LT ? Math.max(1, Math.round(FN0 * (GRF / GRF0) ** 2)) : FN0, pos = [], part = [], idx = [];   // leve: mesmo raio da grama, mesma densidade
    
    const addV = (x, y, z, pt) => { pos.push(x, y, z); part.push(pt); return pos.length / 3 - 1; };
    for (let k = 0; k < 4; k++) { const y0 = k / 4, y1 = (k + 1) / 4, w0 = 0.014 * (1 - y0 * 0.4), w1 = 0.014 * (1 - y1 * 0.4); const a = addV(-w0, y0, 0, 0), b = addV(w0, y0, 0, 0), c = addV(-w1, y1, 0, 0), d = addV(w1, y1, 0, 0); idx.push(a, b, c, b, d, c); }
    const cH = addV(0, 1.0, 0, 2), PET = 7;
    for (let k = 0; k < PET; k++) {                                       // pétalas arredondadas (losango largo no meio), levemente em concha
      const am = k / PET * 6.2832, pt = (rad, da, y) => addV(Math.cos(am + da) * rad, y, Math.sin(am + da) * rad, 1);
      const Lm = pt(0.052, -0.42, 1.012), Tp = pt(0.082, 0, 1.03), Rm = pt(0.052, 0.42, 1.012);
      idx.push(cH, Lm, Tp, cH, Tp, Rm);
    }
    const fg = new THREE.InstancedBufferGeometry(); fg.setIndex(idx); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    const off = new Float32Array(FN * 3), rf = CW.mulberry32(909); for (let i = 0; i < FN; i++) { off[i * 3] = rf() * GRF * 2; off[i * 3 + 1] = rf() * GRF * 2; off[i * 3 + 2] = rf(); }
    fg.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3)); fg.instanceCount = FN;
    const fmat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uFocus: { value: new THREE.Vector2() }, uR: { value: GRF }, uWK: { value: 1 } }]),
      vertexShader: '#include <common>\n#include <fog_pars_vertex>\n' + NOISE_GLSL + WIND_GLSL + `
        attribute vec3 aOff; attribute float aPart; uniform vec2 uFocus; uniform float uR, uWK; uniform sampler2D uH, uM; uniform vec4 uDom; uniform vec3 uSun;
        varying vec3 vC; varying float vL;
        void main(){
          vec2 wp = uFocus - uR + mod(aOff.xy - (uFocus - uR), 2. * uR);
          vec2 uv = (wp - uDom.xy) / uDom.zw; float gh = texture2D(uH, uv).r; vec4 mk = texture2D(uM, uv);
          float r = aOff.z, dist = length(wp - uFocus);
          float keep = step(r, mk.r * .55 + mk.b * .7 - .1) * (1. - smoothstep(uR * .6, uR, dist));
          float hgt = (.62 + .55 * fract(r * 5.7)) * keep;
          float ang = r * 81.7, t = position.y, tt = min(t, 1.);
          vec3 lp = vec3(position.x * cos(ang) - position.z * sin(ang), 0., position.x * sin(ang) + position.z * cos(ang));
          vec3 base = vec3(wp.x, gh - .03, wp.y);
          vec3 w = base + lp + vec3(0., t * hgt, 0.);
          vec2 lean = vec2(cos(ang * 1.7), sin(ang * 1.7)) * .12 * tt * tt * hgt; w.xz += lean;
          w += (windDisp(base + vec3(r * 31., 0., r * 11.), tt * hgt, 1.6, 0.) * 2.0 + windDisp(base * 2.1, tt * hgt, .9, .2) * .4) * uWK;
          w += interDisp(w, tt * hgt, 1.8);
          float pick = fract(r * 13.7); vec3 pc = pick < .2 ? vec3(.9,.62,.03) : pick < .38 ? vec3(.9,.25,.02) : pick < .6 ? vec3(.85,.82,.75) : pick < .78 ? vec3(.8,.2,.35) : pick < .92 ? vec3(.35,.15,.8) : vec3(.7,.04,.06);
          vec3 stem = mix(vec3(.05,.14,.03), vec3(.11,.24,.05), tt);
          vC = aPart < .5 ? stem : (aPart < 1.5 ? mix(pc * 1.15, pc * .75, smoothstep(.02, .085, length(position.xz))) : vec3(.55,.32,.03));
          vL = .6 + .4 * max(dot(normalize(vec3(-lean.x, 1., -lean.y)), uSun), 0.);
          vec4 mvPosition = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: '#include <common>\n#include <fog_pars_fragment>\n' + `varying vec3 vC; varying float vL;
        void main(){ gl_FragColor = vec4(vC * (vL * 1.3 + .25), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`
    });
    Object.assign(fmat.uniforms, { uTime: U.uTime, uWind: U.uWind, uInter: U.uInter, uBlast: U.uBlast, uBlastD: U.uBlastD, uBurnMap: U.uBurnMap, uBurnDom: U.uBurnDom, uH: { value: heightTex }, uM: { value: maskTex }, uDom: uDomain, uSun: { value: new THREE.Vector3(-0.45, 0.72, 0.35).normalize() } });
    const fl = new THREE.Mesh(fg, fmat); fl.frustumCulled = false; scene.add(fl); ctx.flowersGPU = { mat: fmat, geo: fg, base: FN };
  }

  /* ---------- v143 · toras caídas e tocos (casca + corte do tronco reais) com física ---------- */
  if (tex.bark && tex.cut) {
    const logs = [], stumps = [], rl = CW.mulberry32(31337), nL = [50, 110, 170][Q];
    for (let tries = 0; tries < 4000 && (logs.length + stumps.length) < nL * 1.6; tries++) {
      const x = (rl() * 2 - 1) * (CW.W.HX - 8) * S, z = (rl() * 2 - 1) * (CW.W.HZ - 8) * S, bx = x / S, bz = z / S;
      if (inPlatform(x, z, 6) || CW.freeness(bx, bz) < 0.8 || CW.forestDensity(bx, bz) < 0.45) continue;
      if (CW.RANKED && CW.tentSpots().some(q => Math.hypot(x - q.x, z - q.z) < q.R + 6)) continue;
      const y = heightAt(x, z); if (y < WATER_Y + 0.6 || CW.slopeAt(bx, bz) > 0.3) continue;
      if (rl() < 0.62) { const len = 2.6 + rl() * 3.2, r = 0.26 + rl() * 0.2, ry = rl() * 3.14; logs.push({ x, y, z, len, r, ry }); phys.add({ type: 'box', x, z, hx: len / 2, hz: r, rot: ry, y0: y - 0.3, y1: y + r * 1.8, vault: true, floor: true }); }
      else { const r = 0.4 + rl() * 0.3, h = 0.35 + rl() * 0.35; stumps.push({ x, y, z, r, h, ry: rl() * 6.28 }); phys.add({ type: 'circle', x, z, r: r * 1.05, y0: y - 0.3, y1: y + h, vault: true, floor: true }); }
    }
    const barkM = new THREE.MeshStandardMaterial({ ...tex.bark, roughness: 1, color: 0xd8c8b8 }), cutM = new THREE.MeshStandardMaterial({ ...tex.cut, roughness: 1, color: 0xf0e4d4 });
    const side = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), cap = new THREE.CircleGeometry(1, 14);
    const su = side.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) * 2, su.getY(i) * 2);
    const ma = new THREE.Matrix4(), qa = new THREE.Quaternion(), ea = new THREE.Euler(), pa = new THREE.Vector3(), sa = new THREE.Vector3();
    const nS = logs.length + stumps.length, nC = logs.length * 2 + stumps.length;
    if (nS) {
      const im = new THREE.InstancedMesh(side, barkM, nS), ic = new THREE.InstancedMesh(cap, cutM, nC); let a = 0, c = 0;
      for (const L1 of logs) {                                          // tora deitada: eixo ao longo de X
        ea.set(0, L1.ry, Math.PI / 2); qa.setFromEuler(ea); pa.set(L1.x, L1.y + L1.r * 0.85, L1.z); sa.set(L1.r, L1.len, L1.r); ma.compose(pa, qa, sa); im.setMatrixAt(a++, ma);
        for (const sg of [-1, 1]) { const d = new THREE.Vector3(Math.cos(L1.ry) * sg * L1.len / 2, 0, -Math.sin(L1.ry) * sg * L1.len / 2); ea.set(0, L1.ry + (sg > 0 ? Math.PI / 2 : -Math.PI / 2), 0); qa.setFromEuler(ea); pa.set(L1.x + d.x, L1.y + L1.r * 0.85, L1.z + d.z); sa.set(L1.r, L1.r, L1.r); ma.compose(pa, qa, sa); ic.setMatrixAt(c++, ma); }
      }
      for (const S1 of stumps) {                                        // toco em pé
        ea.set(0, S1.ry, 0); qa.setFromEuler(ea); pa.set(S1.x, S1.y + S1.h / 2 - 0.05, S1.z); sa.set(S1.r, S1.h, S1.r); ma.compose(pa, qa, sa); im.setMatrixAt(a++, ma);
        ea.set(-Math.PI / 2, S1.ry, 0); qa.setFromEuler(ea); pa.set(S1.x, S1.y + S1.h - 0.04, S1.z); sa.set(S1.r, S1.r, S1.r); ma.compose(pa, qa, sa); ic.setMatrixAt(c++, ma);
      }
      for (const m of [im, ic]) { m.castShadow = globalThis.__GPUCLASS !== 'low'; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); registerProp(m); }
    }
    ctx.logs = { logs: logs.length, stumps: stumps.length };
  }

  /* ---------- folhas caindo e voando com o vento (folhas 3D curvadas, não PNG) ---------- */
  const LN = LT ? Math.min(LT.leaves, ULTRA ? 70 : [90, 170, 260][Q]) : ULTRA ? 70 : [90, 170, 260][Q];
  const leafGeo = (() => { const g = new THREE.BufferGeometry(); const v = [0, 0, 0, 0.05, 0.015, 0.06, 0, 0.0, 0.14, -0.05, 0.015, 0.06, 0, 0.012, 0.07]; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]); g.computeVertexNormals(); g.scale(2.1, 2.1, 2.1); return g; })();
  const leafMesh = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), LN); leafMesh.frustumCulled = false; leafMesh.castShadow = false; scene.add(leafMesh);
  const leaves = Array.from({ length: LN }, (_, i) => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), life: -Math.random() * 6, ground: 0, rest: 0 }));
  const lc = FIRE ? [[0.3, 0.29, 0.28], [0.18, 0.17, 0.16], [0.42, 0.4, 0.37], [0.9, 0.35, 0.08], [0.24, 0.22, 0.2]] : [[0.16, 0.32, 0.05], [0.3, 0.36, 0.06], [0.55, 0.32, 0.05], [0.48, 0.16, 0.04], [0.12, 0.26, 0.05]];
  leaves.forEach((l, i) => leafMesh.setColorAt(i, new THREE.Color(...lc[i % lc.length])));
  let near = [], nearT = 0;
  const spawnLeaf = (l, x, y, z, burst) => {
    l.p.set(x, y, z); l.v.set((Math.random() - 0.5) * (burst ? 3 : 0.4), burst ? 1 + Math.random() * 2 : -0.2, (Math.random() - 0.5) * (burst ? 3 : 0.4));
    l.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); l.spin.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 8);
    l.life = 1; l.rest = 0; l.ground = heightAt(x, z);
  };
  /* ---------- v257 · ÁRVORES REAGEM A QUEM PASSA: mola amortecida (CPU) + dobra parabólica no vertex shader (uTreeB) ----------
     No máx. 8 árvores ativas por vez; cada uma é uma mola (X,Z) com amortecimento fraco: dobra ao ser empurrada, volta oscilando e assenta sozinha.
     A base fica presa ao chão (dobra ∝ altura²). Tudo é conta simples: não usa motor de física. Ao ser atingida com velocidade, solta folhas e chia. */
  const TSP = { grid: new Map(), act: [], prev: [] };
  for (const it of pines.concat(oaks)) { const k = Math.floor(it.x / 8) + ',' + Math.floor(it.z / 8); let a = TSP.grid.get(k); if (!a) TSP.grid.set(k, a = []); a.push(it); }
  const TB = U.uTreeB ? U.uTreeB.value : null, TK = 55, TC = 2.6, TAMP = 0.006, TMAX = 0.02;
  function treeHit(st, k) {
    const it = st.it, cy = it.y + 5.2 * it.s;
    if (veg.onTreeHit) { try { veg.onTreeHit(k, it.x, cy, it.z); } catch (_) { } }
    if (k > 0.3) veg.burst(it.x, cy, it.z, (Q >= 2 ? 12 : Q >= 1 ? 8 : 6) + ((k * 8) | 0));   // v268: cai folha em TODAS as qualidades (Ultra leve incluído)
  }
  function treeSpring(dt) {
    if (!TB) return; dt = Math.min(dt, 0.05); if (dt <= 0) return;
    const A = U.uInter.value, act = TSP.act;
    for (let i = 0; i < 8; i++) {
      const I = A[i]; if (I.w <= 0) { TSP.prev[i] = null; continue; }
      const pv = TSP.prev[i] || (TSP.prev[i] = [I.x, I.z]); const sp = Math.hypot(I.x - pv[0], I.z - pv[1]) / dt; pv[0] = I.x; pv[1] = I.z;
      if (sp > 40) continue;                       // teleporte (renascer, troca de mapa): não conta como empurrão
      const cx = Math.floor(I.x / 8), cz = Math.floor(I.z / 8), v = Math.min(sp, 14);
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const l = TSP.grid.get(gx + ',' + gz); if (!l) continue;
        for (const it of l) {
          if (it.dead) continue;
          const dx = it.x - I.x, dz = it.z - I.z, R = 0.4 * it.s + I.w + 0.9, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue;
          const d = Math.sqrt(d2) || 1e-3, prox = 1 - d / R;
          let st = it.spr; if (!st) { if (act.length >= 8) continue; st = it.spr = { it, x: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: 0, cd: 0 }; act.push(st); }
          const g = prox * (1 + 0.12 * v); st.fx += dx / d * g; st.fz += dz / d * g;
          if (st.cd <= 0 && prox > 0.3 && v > 1.2) { st.cd = 0.9 + Math.random() * 0.5; treeHit(st, Math.min(1.2, 0.25 + v / 9)); }
        }
      }
    }
    for (let n = act.length - 1; n >= 0; n--) {
      const st = act[n], f = Math.min(1.6, Math.hypot(st.fx, st.fz)), fs = f > 1e-4 ? Math.min(1.6, f) / f : 0; st.cd -= dt;
      st.vx += (-TK * st.x - TC * st.vx + TK * TAMP * st.fx * fs) * dt; st.vz += (-TK * st.z - TC * st.vz + TK * TAMP * st.fz * fs) * dt;
      st.x = Math.max(-TMAX, Math.min(TMAX, st.x + st.vx * dt)); st.z = Math.max(-TMAX, Math.min(TMAX, st.z + st.vz * dt)); st.fx = st.fz = 0;
      if (st.it.dead || (Math.abs(st.x) + Math.abs(st.z) < 2e-5 && Math.abs(st.vx) + Math.abs(st.vz) < 2e-4)) { st.it.spr = null; act.splice(n, 1); }
    }
    for (let s = 0; s < 8; s++) { const st = act[s]; if (st) TB[s].set(st.it.x, st.it.z, st.x, st.z); else TB[s].set(-99999, -99999, 0, 0); }
  }

  /* ---------- v257 · POEIRA / PÓLEN flutuando no ar: pontinhos minúsculos e semitransparentes (opacidade .4) que oscilam devagar (sin/cos)
     e acompanham a câmera dentro de uma caixa invisível. O brilho redondo (gradiente radial) é calculado no shader: sem textura e sem memória extra. ---------- */
  let dustMat = null;
  const DN = (ULTRA || FIRE) ? 0 : (Q >= 2 ? 150 : Q >= 1 ? 90 : 45);
  if (DN > 0) {
    const pos = new Float32Array(DN * 3), sd = new Float32Array(DN * 3), rr = CW.mulberry32(5757);
    for (let i = 0; i < DN * 3; i++) { pos[i] = rr(); sd[i] = rr(); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('aSeed', new THREE.BufferAttribute(sd, 3));
    dustMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uWind: U.uWind, uCam: { value: new THREE.Vector3() }, uScale: { value: 400 }, uOn: { value: 1 } },
      vertexShader: `uniform float uTime, uScale, uOn; uniform vec3 uCam, uWind; attribute vec3 aSeed; varying float vA;
        void main(){
          vec3 box = vec3(30., 10., 30.);
          vec3 p = position * box + vec3(uWind.x, .35, uWind.y) * uTime * (.06 + .1 * aSeed.z);
          vec3 rel = mod(p - uCam + .5 * box, box) - .5 * box; float ry = rel.y; rel.y -= 1.5;
          vec3 w = uCam + rel + vec3(sin(uTime * .5 + aSeed.x * 40.), sin(uTime * .37 + aSeed.y * 33.) * .5, cos(uTime * .43 + aSeed.z * 29.)) * .45;
          vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv;
          vA = (1. - smoothstep(.55, 1., length(rel.xz) / 15.)) * (1. - smoothstep(.55, 1., abs(ry) / 5.)) * (.6 + .4 * sin(uTime * 1.3 + aSeed.x * 60.)) * uOn;
          gl_PointSize = clamp(.06 * uScale / max(-mv.z, .5), 1.5, 8.);
        }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = 1. - smoothstep(0., 1., d); a *= a; gl_FragColor = vec4(1., .93, .72, a * vA * .4); }`
    });
    const dust = new THREE.Points(dg, dustMat); dust.frustumCulled = false; dust.renderOrder = 4; scene.add(dust);
  }

  const _lm = new THREE.Matrix4(), _lq = new THREE.Quaternion(), _ls = new THREE.Vector3(1, 1, 1);
  const veg = {
    trees, canopies, bushes,
    onTreeHit: null,   // v257: game.js liga o chiado de folhas aqui: (força 0..1.2, x, y, z)
    setDustOn(on) { if (dustMat) dustMat.uniforms.uOn.value = typeof on === 'number' ? on : (on ? 1 : 0); },
    nearBush(x, z) { let b = 1e9; for (const o of bushes) { const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); },
    cullProps,
    destroyAlong(ax, az, bx, bz, R) {
      const gone = [], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-6;
      for (const it of REG.keys()) {
        if (it.dead) continue; const rr = R + (it.kind === 'tree' ? 1.2 * it.s : 0.6 * it.s);
        let t = ((it.x - ax) * dx + (it.z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + dx * t - it.x, ez = az + dz * t - it.z;
        if (ex * ex + ez * ez > rr * rr) continue;
        if (it.kind === 'rock' && it.s < 1.2) continue;            // pedrinhas ficam; só as grandes quebram
        it.dead = true; if (it.sol) it.sol.dead = true; if (it.canopy) it.canopy.dead = true;
        for (const { m, i } of REG.get(it)) {
          m.setMatrixAt(i, _m.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true;
          const pr = PROPS.find(p => p.m === m); if (pr) { for (const t2 of pr.attrs) if (t2.a === m.instanceMatrix) t2.src.set(m.instanceMatrix.array.subarray(i * 16, i * 16 + 16), i * 16); pr.mats.set(m.instanceMatrix.array.subarray(i * 16, i * 16 + 16), i * 16); pr.sig = -1; }
        }
        gone.push({ x: it.x, z: it.z, kind: it.kind, s: it.s }); if (gone.length >= 24) break;
      }
      return gone;
    },
    setGrassWind(on) { for (const o of [ctx.grass, ctx.flowersGPU]) if (o && o.mat.uniforms.uWK) o.mat.uniforms.uWK.value = on ? 1 : 0; },   // Auto-FPS: só a grama/flores param de balançar (árvores continuam)
    setGrassScale(k) { for (const o of [ctx.grass, ctx.flowersGPU]) if (o) o.geo.instanceCount = Math.max(0, Math.floor(o.base * k)); },
    burst(x, y, z, n = 8) { let k = 0; for (const l of leaves) { if (k >= n) break; if (l.life <= 0 || l.rest > 0) { spawnLeaf(l, x + (Math.random() - 0.5), y + Math.random(), z + (Math.random() - 0.5), true); k++; } } },
    update(dt, time, fx, fz, camera, wind) {
      ctx.grass.mat.uniforms.uFocus.value.set(fx, fz);
      treeSpring(dt);
      if (dustMat && camera && camera.position) { dustMat.uniforms.uCam.value.copy(camera.position); dustMat.uniforms.uScale.value = innerHeight / 2; }
      if (ctx.flowersGPU) ctx.flowersGPU.mat.uniforms.uFocus.value.set(fx, fz);
      /* LOD por bloco */
      if (camera) for (const gq of lodGroups) { const d = Math.hypot(gq.c.x - camera.position.x, gq.c.z - camera.position.z); if (gq.band) { gq.m.visible = (d + gq.rr >= gq.band[0]) && (d - gq.rr < gq.band[1]); continue; } const want = d < gq.d ? gq.hi : gq.lo; if (gq.m.geometry !== want) gq.m.geometry = want; }
      nearT -= dt; if (nearT <= 0) { nearT = 1; near = canopies.filter(c => (c.x - fx) ** 2 + (c.z - fz) ** 2 < 38 * 38); }
      const gust = wind.strength;
      for (let i = 0; i < LN; i++) {
        const l = leaves[i];
        if (l.life <= 0) { l.life += dt; if (l.life > 0 && near.length) { const c = near[(Math.random() * near.length) | 0], a = Math.random() * 6.28, rr = Math.random() * c.r; spawnLeaf(l, c.x + Math.cos(a) * rr, c.y + (Math.random() - 0.3) * c.r, c.z + Math.sin(a) * rr, false); } else if (l.life > 0) l.life = -1; if (l.life <= 0) { l.p.y = -999; } }
        else if (l.rest > 0) { l.rest -= dt; if (l.rest <= 0) l.life = -(1 + Math.random() * 5); }
        else {
          /* queda com balanço (folha "planando"), arrasto e vento */
          const sway = Math.sin(time * 2.6 + i) * 0.9;
          l.v.x += (wind.x * gust * 2.6 - l.v.x) * dt * 1.5 + Math.cos(time * 1.7 + i) * sway * dt * 2;
          l.v.z += (wind.z * gust * 2.6 - l.v.z) * dt * 1.5 + Math.sin(time * 1.9 + i * 1.3) * sway * dt * 2;
          l.v.y += (-0.9 - l.v.y) * dt * 2.2 + (gust > 0.85 ? 1.6 * dt : 0);
          l.p.addScaledVector(l.v, dt); l.rot.x += l.spin.x * dt; l.rot.y += l.spin.y * dt; l.rot.z += l.spin.z * dt;
          l.ground = heightAt(l.p.x, l.p.z);
          if (l.p.y < Math.max(l.ground, l.ground < WATER_Y ? WATER_Y : -99) + 0.02) { l.p.y = Math.max(l.ground, WATER_Y) + 0.02; l.rot.x = -Math.PI / 2 * 0; l.rest = 3 + Math.random() * 3; }
          if ((l.p.x - fx) ** 2 + (l.p.z - fz) ** 2 > 60 * 60) l.life = -1;
        }
        _lq.setFromEuler(l.rot); _ls.setScalar(l.rest > 0 ? Math.min(1, l.rest) : 1); _lm.compose(l.p, _lq, _ls); leafMesh.setMatrixAt(i, _lm);
      }
      leafMesh.instanceMatrix.needsUpdate = true;
    }
  };
  return veg;
}
