/* CyberArena v217 · Física da tela de entrada.
   Cada toque lança estilhaços de luz (cacos facetados nas cores da marca) que sobem, giram, caem com gravidade e somem antes de chegar à
   borda — nada fica no chão. O logo leva um coice de mola (massa-mola-amortecedor) para o lado oposto ao toque.
   Sem brilho/glow. Pausa sozinho quando a tela some. */
const COLS = ['#ffffff', '#7fe9ff', '#1be5ff', '#ff3b5c', '#b65bff', '#dff6ff'];
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);

export function createGateFx(gate, canvas, logo) {
  const ctx = canvas.getContext('2d'); if (!ctx) return { stop() { }, burst() { } };
  let W = 0, H = 0, S = 1, dpr = 1, raf = 0, last = 0, alive = true;
  const ps = [];
  const lg = { s: 0, v: 0, r: 0, rv: 0, y: 0, yv: 0 };   // mola do logo: escala, rotação, deslocamento
  const lowEnd = (navigator.hardwareConcurrency || 4) <= 4;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; S = Math.max(.6, Math.min(W, H * 2.2) / 800);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function burst(x, y) {
    const k = lowEnd ? 14 : 22;
    for (let i = 0; i < k; i++) {
      const ang = -Math.PI / 2 + rnd(-1.2, 1.2), sp = rnd(220, 640) * S, n = 3 + ((Math.random() * 3) | 0), r = rnd(4, 10) * S;
      ps.push({ x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r, n, a: rnd(0, TAU), va: rnd(-12, 12), f: rnd(0, TAU), vf: rnd(-10, 10), age: 0, life: rnd(.9, 1.5), c: COLS[(Math.random() * COLS.length) | 0], sq: rnd(.45, 1) });
    }
    if (ps.length > 80) ps.splice(0, ps.length - 80);
    lg.v -= 7; lg.rv += (x - W / 2) / W * -14; lg.yv += 90;   // coice no logo
  }
  function step(dt) {
    const G = 1500 * S;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.age += dt; if (p.age > p.life) { ps.splice(i, 1); continue; }
      p.vy += G * dt; p.vx *= Math.pow(.55, dt); p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; p.f += p.vf * dt;
    }
    lg.v += (-190 * lg.s - 13 * lg.v) * dt; lg.s += lg.v * dt; lg.rv += (-150 * lg.r - 10 * lg.rv) * dt; lg.r += lg.rv * dt; lg.yv += (-170 * lg.y - 12 * lg.yv) * dt; lg.y += lg.yv * dt;
    if (logo) logo.style.transform = 'translate3d(0,' + lg.y.toFixed(2) + 'px,0) scale(' + (1 + lg.s * .035).toFixed(4) + ',' + (1 - lg.s * .05).toFixed(4) + ') rotate(' + (lg.r * 1.6).toFixed(3) + 'deg)';
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (const p of ps) {
      const k = 1 - p.age / p.life; ctx.globalAlpha = Math.min(1, k * 1.6); ctx.fillStyle = p.c;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.scale(.35 + .65 * Math.abs(Math.cos(p.f)), p.sq);   // giro 3D: o caco "vira" no ar
      ctx.beginPath(); for (let j = 0; j < p.n; j++) { const t = j / p.n * TAU, rr = p.r * (j % 2 ? .62 : 1); ctx.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); } ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function frame(t) {
    if (!alive) return;
    if (!gate.isConnected || gate.classList.contains('hidden') || gate.dataset.started === '1') { raf = 0; return; }
    const dt = Math.min(.033, (t - (last || t)) / 1000); last = t; step(dt); draw();
    raf = (ps.length || Math.abs(lg.s) > .002 || Math.abs(lg.r) > .002 || Math.abs(lg.y) > .02 || Math.abs(lg.v) > .01) ? requestAnimationFrame(frame) : 0;   // sem nada animando, para de gastar bateria
  }
  function wake() { if (!raf && alive) { last = 0; raf = requestAnimationFrame(frame); } }
  const onDown = e => {
    if (e.target && e.target.closest && e.target.closest('button')) return;
    const r = canvas.getBoundingClientRect(); burst(e.clientX - r.left, e.clientY - r.top); wake();
  };
  gate.addEventListener('pointerdown', onDown, true);
  const ro = () => resize(); addEventListener('resize', ro);
  resize();
  return { burst, wake, stop() { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', ro); gate.removeEventListener('pointerdown', onDown, true); } };
}
