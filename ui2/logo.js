/* CyberArena v218 · Logo "CYBER ARENA X" (SVG) em estilo cartum chapado, no clima dos jogos de celular:
   cor sólida (branco / vermelho) com uma faixa de sombra dura embaixo, contorno azul-marinho muito grosso e base extrudada.
   Sem degradê, sem brilho, sem glow. Só entra com um "pop" de impacto.
   Usada na tela de entrada (ui2/boot.js) e nas telas de carregamento dos modos (mundo/index.html). */
export function cyberLogo(p = 'cl') {
  const T = (extra, a, b, c = '') => `<text x="430" y="138" text-anchor="middle" font-family="BigShoulders,'Arial Narrow',Impact,sans-serif" font-weight="900" font-size="150" letter-spacing="3" ${extra}><tspan ${a}>CYBER</tspan><tspan dx="28" ${b}>ARENA</tspan><tspan dx="30" ${c}>X</tspan></text>`;
  const same = (x) => T(x, '', '');
  return `<svg class="lg-svg" viewBox="0 0 860 178" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="CYBER ARENA X" overflow="visible">
<style>
.lg-pop{transform-box:fill-box;transform-origin:50% 60%;animation:lgpop .55s cubic-bezier(.2,1.5,.4,1) both}
@keyframes lgpop{0%{transform:scale(1.45) rotate(-3deg);opacity:0}50%{opacity:1}100%{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.lg-pop{animation:none}}
</style>
<defs><clipPath id="${p}t"><rect x="-40" y="0" width="940" height="113"/></clipPath></defs>
<g class="lg-pop"><g transform="translate(20 0) skewX(-8)">
${same('transform="translate(0 10)" fill="#050a22" stroke="#050a22" stroke-width="28" stroke-linejoin="round"')}
${same('fill="#0a1236" stroke="#0a1236" stroke-width="24" stroke-linejoin="round"')}
${T('', 'fill="#8fb3d9"', 'fill="#b3122e"', 'fill="#b9830a"')}
<g clip-path="url(#${p}t)">${T('', 'fill="#ffffff"', 'fill="#ff2e3f"', 'fill="#ffd23f"')}</g>
</g></g>
</svg>`;
}
