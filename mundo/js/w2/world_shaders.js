/* CyberArena 3D · shaders compartilhados (vento, interação com personagens, ruído). */
export const NOISE_GLSL = `
#ifndef CA_NOISE_DEF
#define CA_NOISE_DEF
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm2(vec2 p){ float a=.5,r=0.; for(int i=0;i<4;i++){ r+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return r; }
#endif
`;
export const WIND_GLSL = `
uniform float uTime; uniform vec3 uWind; uniform vec4 uInter[8]; uniform vec4 uBlast[8]; uniform vec4 uBlastD[8]; uniform vec4 uTreeB[8]; uniform sampler2D uBurnMap; uniform vec4 uBurnDom;
/* v259: mapa PERMANENTE de queimado (0 = intacto, 1 = carbonizado/cinzas) — árvore, arbusto, grama e chão leem o mesmo mapa */
float burnMapAt(vec2 xz){ vec2 uv = (xz - uBurnDom.xy) / uBurnDom.zw; if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 0.; return texture2D(uBurnMap, uv).r; }
vec3 windDisp(vec3 wp, float hgt, float stiff, float flutter){
  float ph = uTime*1.6 + wp.x*0.07 + wp.z*0.05;
  float gust = 0.55 + 0.45*sin(uTime*0.31 + wp.x*0.013 + wp.z*0.007);
  float s = (sin(ph)*0.5 + sin(ph*2.13+1.3)*0.22 + 0.45) * uWind.z * gust;
  vec3 d = vec3(uWind.x, 0., uWind.y) * s * hgt * hgt * stiff;
  d += vec3(sin(uTime*7.1+wp.y*3.+wp.x*2.), sin(uTime*6.3+wp.z*3.1)*.5, cos(uTime*7.7+wp.x*2.5+wp.z)) * flutter * (0.4 + uWind.z);
  return d;
}
/* v255: impactos em plantas (laser / velocidade / explosão): empurra pra frente e volta balançando; D = (dirX, dirZ, amplitude com sinal, queimado) */
vec3 blastDisp(vec3 wp, float hgt){
  vec3 d = vec3(0.);
  for(int i=0;i<8;i++){ vec4 B=uBlast[i]; if(B.w<=0.) continue; vec4 D=uBlastD[i]; vec3 dv = wp - B.xyz; float k = 1.-smoothstep(0., B.w, length(dv));
    if(k<=0.) continue; vec2 dir = (abs(D.x)+abs(D.y) > .001) ? D.xy : normalize(dv.xz + vec2(1e-4));
    float hh = clamp(hgt, 0., 4.); d.xz += dir * D.z * k * hh * .24; d.y += abs(D.z) * k * hh * .05 * sin(uTime*28. + wp.x*3. + wp.z*2.); }
  return d;
}
float blastBurn(vec3 wp){
  float b = 0.;
  for(int i=0;i<8;i++){ vec4 B=uBlast[i]; if(B.w<=0.) continue; float k = 1.-smoothstep(B.w*.25, B.w*1.15, length(wp - B.xyz)); b += uBlastD[i].w * k; }
  return clamp(b, 0., 1.);
}
/* v257: árvore empurrada por quem passa (mola amortecida calculada na CPU): a base fica presa ao chão e o tronco/copa dobram em parábola (altura²).
   uTreeB[i] = (x da árvore, z da árvore, dobra em X, dobra em Z); x < -9000 = slot livre */
vec3 treeBend(vec3 base, float hgt){
  vec3 d = vec3(0.);
  for(int i=0;i<8;i++){ vec4 T=uTreeB[i]; if(T.x < -9000.) continue;
    if(abs(base.x-T.x)+abs(base.z-T.y) > .7) continue;
    float h = min(hgt, 13.); d.xz += T.zw * h * h; }
  return d;
}
vec3 interDisp(vec3 wp, float hgt, float amount){
  vec3 d = blastDisp(wp, hgt);
  for(int i=0;i<8;i++){ vec4 I=uInter[i]; if(I.w<=0.) continue; vec2 dv = wp.xz - I.xz; float dist=length(dv);
    float k = (1.-smoothstep(0., I.w, dist)) * (1.-smoothstep(1.5, 3.5, abs(wp.y - I.y - .6)));
    d.xz += normalize(dv+vec2(1e-4)) * k * amount * hgt; d.y -= k*amount*hgt*0.45; }
  return d;
}
`;
/* aplica deslocamento em espaço de mundo num MeshStandardMaterial (instanciado ou não).
   body: GLSL que modifica 'wpos' (vec4) usando 'base' (origem da instância em mundo) e 'hgt' (altura acima da base). */
class Vector2Ctor { constructor(x, y) { this.x = x; this.y = y; this.isVector2 = true; } }
/* v258 · POLUIÇÃO: até 8 "manchas" (x, z, raio, força) calculadas na CPU a partir da grade de calor das lutas; uSmog = neblina global */
export const HOT_GLSL = `uniform vec4 uHot[8]; uniform float uSmog;
float hotPoll(vec2 p){ float s = 0.; for (int i = 0; i < 8; i++) { vec4 h = uHot[i]; if (h.w > .002) s = max(s, h.w * (1. - smoothstep(h.z * .3, h.z, length(p - h.xy)))); } return max(s, uSmog * .5); }`;
export function patchWorldVertex(mat, U, body, extra = {}) {
  if (mat.alphaTest > 0 && globalThis.__MSAA) { mat.alphaToCoverage = true; mat.transparent = false; }   // v256: borda das folhas suave (sem serrilhado/ruído) quando há MSAA
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uInter = U.uInter; sh.uniforms.uBlast = U.uBlast; sh.uniforms.uBlastD = U.uBlastD; sh.uniforms.uTimeB = U.uTime; if (U.uTreeB) sh.uniforms.uTreeB = U.uTreeB; if (U.uHot) { sh.uniforms.uHot = U.uHot; sh.uniforms.uSmog = U.uSmog; } sh.uniforms.uBurnMap = U.uBurnMap; sh.uniforms.uBurnDom = U.uBurnDom;
    Object.assign(sh.uniforms, extra.uniforms || {});
    if (extra.band) sh.uniforms.uBand = { value: new Vector2Ctor(extra.band[0], extra.band[1]) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + NOISE_GLSL + WIND_GLSL + 'varying float vBurnG; varying float vPoll; varying float vBurnP; varying vec3 vWq;' + HOT_GLSL + (extra.vertexHead || '') + (extra.band ? 'uniform vec2 uBand;' : ''))
      .replace('#include <project_vertex>', `
        vec4 wpos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpos = instanceMatrix * wpos; vec3 base = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
        #else
          vec3 base = (modelMatrix * vec4(0.,0.,0.,1.)).xyz;
        #endif
        wpos = modelMatrix * wpos; float hgt = max(0., wpos.y - base.y);
        ${body}
        vPoll = hotPoll(wpos.xz); vBurnP = burnMapAt(base.xz); vWq = wpos.xyz;
        vBurnG = clamp(blastBurn(wpos.xyz) * (.45 + 1.1 * vnoise(wpos.xz * 2.3 + wpos.y * 1.7)), 0., 1.);   // queima irregular (manchas)
        vec4 mvPosition = viewMatrix * wpos; gl_Position = projectionMatrix * mvPosition;
        ${extra.band ? 'float dBand = distance(base.xz, cameraPosition.xz); if (dBand < uBand.x || dBand >= uBand.y) gl_Position = vec4(2., 2., 2., 1.);' : ''}`);
    const cut = mat.alphaTest > 0;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBurnG; varying float vPoll; varying float vBurnP; varying vec3 vWq; uniform float uTimeB;' + NOISE_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 gp = vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))) * vec3(.62, .56, .5); diffuseColor.rgb = mix(diffuseColor.rgb, gp, vPoll * .7) * (1. - .28 * vPoll); }
 { float bpn = vnoise(vWq.xz * 2.7 + vWq.y * 1.9) * .6 + vnoise(vWq.xy * 8.3 + vWq.z * 1.3) * .4;
   ${cut ? 'if (vBurnP > .01 && bpn < vBurnP * 1.08 - .05) discard;   /* folhas viram cinza e somem; sobra o esqueleto preto */' : ''}
   float bg = smoothstep(.12, .7, max(vBurnG, vBurnP * 1.5)); vec3 ch = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))) * .16, vec3(.06, .055, .05) * (.55 + 1.1 * bpn), smoothstep(.2, .9, vBurnP)); diffuseColor.rgb = mix(diffuseColor.rgb, ch, bg * .95); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 { float pt = vnoise(vWq.xz * 5.3 + vWq.y * 3.7 + uTimeB * .5) * .65 + vnoise(vWq.xy * 13. + vWq.z * 9. - uTimeB * .8) * .35;
   float front = smoothstep(.03, .22, vBurnP) * (1. - smoothstep(.4, .85, vBurnP));   /* brasa só na frente da queima: miolo já virou carvão */
   float em = front * smoothstep(.42, .72, pt) * (.55 + .45 * sin(uTimeB * 13. + pt * 25.)) + smoothstep(.82, 1., vBurnG) * smoothstep(.5, .8, pt) * .35;
   totalEmissiveRadiance += mix(vec3(1., .16, .015), vec3(1., .55, .12), pt) * em * 1.6; }`);
    if (extra.mapBias) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor *= texture2D( map, vMapUv, ' + extra.mapBias.toFixed(2) + ' );\n#endif');   // v256: levemente suavizado nos mips = sem granulado/pixels nas folhas
    if (extra.fragment) extra.fragment(sh);
  };
  mat.customProgramCacheKey = () => 'b259c' + body + (extra.key || '') + (extra.band ? '-band' : '');
  return mat;
}
