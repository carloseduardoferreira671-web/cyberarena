/* CyberArena · PLAYER DE REPLAY: minimapa animado (posição interpolada), vida, linha de abates, velocidade 1x/2x/4x,
   barra de tempo e salto para o próximo abate. Os dados vêm de GET /api/replay (gravados pelo servidor). */
import { esc, toast, ensureCss } from './arena_kit.js';

let raf = 0, host = null;
const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const hue = str => { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

export async function openReplay(net, id) {
  ensureCss(); closeReplay();
  host = document.createElement('div'); host.id = 'rpRoot'; host.style.cssText = 'position:fixed;inset:0;z-index:99996;background:radial-gradient(120% 90% at 50% 0%,#12295a,#060b18 70%);color:#eaf6ff;font-family:Outfit,system-ui,sans-serif;display:flex;align-items:center;justify-content:center';
  host.innerHTML = '<div style="font-weight:800">Carregando replay…</div>'; document.body.appendChild(host);
  const d = await net.replay(id); if (!d || d.error) { closeReplay(); toast((d && d.error) || 'Replay indisponível'); return; }
  play(d, net);
}
export function closeReplay() { cancelAnimationFrame(raf); raf = 0; if (host) { host.remove(); host = null; } }

function play(d, net) {
  const me = String((net.id && net.id.name) || ''), frames = d.frames, T = frames[frames.length - 1].t, ents = d.ents;
  // limites do mapa a partir de todos os quadros
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const f of frames) for (const a of f.a) { x0 = Math.min(x0, a[1]); x1 = Math.max(x1, a[1]); z0 = Math.min(z0, a[2]); z1 = Math.max(z1, a[2]); }
  const span = Math.max(40, x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const deaths = d.deaths.slice().sort((a, b) => a.t - b.t); const placeOf = new Map(deaths.map(x => [x.v, x.p]));
  host.style.cssText += ';padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))';
  host.innerHTML = `<div style="width:100%;height:100%;display:grid;grid-template-rows:34px 1fr 44px;gap:6px">
    <div style="display:flex;align-items:center;gap:10px"><b style="font:900 22px BigShoulders,Outfit;letter-spacing:.06em">REPLAY</b><span style="font-size:11px;opacity:.75">${d.ranked ? '⚔️ Ranqueada' : 'Batalha'} · ${new Date(d.t).toLocaleString('pt-BR')}</span><span style="flex:1"></span><button class="ax-back" id="rpX" style="height:30px">FECHAR</button></div>
    <div style="display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:8px;min-height:0"><div style="position:relative;min-height:0;border-radius:14px;border:1px solid rgba(0,200,255,.35);overflow:hidden;background:#07101f"><canvas id="rpC" style="width:100%;height:100%;display:block"></canvas></div>
    <div style="display:flex;flex-direction:column;gap:6px;min-height:0"><div class="ax-panel" style="padding:7px 9px"><div style="font:900 14px BigShoulders,Outfit;letter-spacing:.07em;color:#38f2ff">VIVOS <span id="rpAlive" style="color:#ffd34d"></span></div><div id="rpHum" style="max-height:104px;overflow-y:auto;margin-top:4px"></div></div>
    <div class="ax-panel" style="flex:1;min-height:0;padding:7px 9px;overflow:hidden"><div style="font:900 14px BigShoulders,Outfit;letter-spacing:.07em;color:#ff8aa0">ABATES</div><div id="rpFeed" style="margin-top:4px;font-size:11px;line-height:1.5"></div></div></div></div>
    <div style="display:flex;align-items:center;gap:8px"><button class="ax-btn" id="rpPlay" style="width:46px;font-size:18px">⏸</button><button class="ax-btn s" id="rpSpd" style="width:44px">1x</button><span id="rpT" style="font:900 15px BigShoulders,Outfit;width:96px;text-align:center">00:00</span><input id="rpBar" type="range" min="0" max="${Math.round(T * 10)}" value="0" style="flex:1;accent-color:#38f2ff"><button class="ax-btn s" id="rpNext">PRÓX. ABATE ⏭</button></div></div>`;
  const cv = host.querySelector('#rpC'), g = cv.getContext('2d'); let t = 0, playing = true, speed = 1, last = performance.now(), W = 0, H = 0;
  const resize = () => { const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.width = Math.max(100, r.width * dpr); H = cv.height = Math.max(100, r.height * dpr); }; resize(); new ResizeObserver(resize).observe(cv);
  const pos = {};   // última posição conhecida por entidade (interpolada)
  function stateAt(time) {
    let lo = 0, hi = frames.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (frames[m].t <= time) lo = m; else hi = m - 1; }
    const A = frames[lo], B = frames[Math.min(lo + 1, frames.length - 1)], k = B.t > A.t ? Math.min(1, Math.max(0, (time - A.t) / (B.t - A.t))) : 0, nb = new Map(B.a.map(a => [a[0], a]));
    for (const a of A.a) { const b = nb.get(a[0]) || a; pos[a[0]] = { x: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k, hp: a[3] + (b[3] - a[3]) * k, k: Math.max(a[5], b[5] * (k > .5 ? 1 : 0)) }; }
  }
  const sx = x => W / 2 + (x - cx) / span * Math.min(W, H) * 0.88, sy = z => H / 2 + (z - cz) / span * Math.min(W, H) * 0.88;
  function draw() {
    g.clearRect(0, 0, W, H); const s = Math.min(W, H), gs = s * 0.88 / 8;
    g.strokeStyle = 'rgba(80,140,220,.12)'; g.lineWidth = 1; for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(W / 2 + i * gs, H / 2 - s * .44); g.lineTo(W / 2 + i * gs, H / 2 + s * .44); g.stroke(); g.beginPath(); g.moveTo(W / 2 - s * .44, H / 2 + i * gs); g.lineTo(W / 2 + s * .44, H / 2 + i * gs); g.stroke(); }
    const dead = new Set(deaths.filter(x => x.t <= t).map(x => x.v)), dpr = s / 380;
    for (const [i, p] of Object.entries(pos)) { const e = ents[i]; if (!e) continue; const isDead = dead.has(+i), X = sx(p.x), Y = sy(p.z), mine = e.h && e.n === me;
      if (isDead) { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2 * dpr; const q = 4 * dpr; g.beginPath(); g.moveTo(X - q, Y - q); g.lineTo(X + q, Y + q); g.moveTo(X + q, Y - q); g.lineTo(X - q, Y + q); g.stroke(); continue; }
      g.fillStyle = e.h ? (mine ? '#ffd34d' : `hsl(${hue(e.n)},85%,62%)`) : 'rgba(170,190,220,.7)'; g.beginPath(); g.arc(X, Y, (e.h ? 6 : 3.6) * dpr, 0, 7); g.fill();
      if (e.h) { g.strokeStyle = mine ? '#fff' : 'rgba(255,255,255,.6)'; g.lineWidth = 1.6 * dpr; g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${10 * dpr}px Outfit,sans-serif`; g.textAlign = 'center'; g.fillText(e.n, X, Y - 9 * dpr); }
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(X - 7 * dpr, Y + 8 * dpr, 14 * dpr, 2.4 * dpr); g.fillStyle = p.hp > 50 ? '#7cff9a' : p.hp > 25 ? '#ffd34d' : '#ff6b81'; g.fillRect(X - 7 * dpr, Y + 8 * dpr, 14 * dpr * Math.max(0, p.hp) / 100, 2.4 * dpr); }
    for (const x of deaths) { const age = t - x.t; if (age < 0 || age > 1.6) continue; const v = pos[x.v], k = x.k >= 0 ? pos[x.k] : null; if (!v) continue; const al = 1 - age / 1.6;
      if (k) { g.strokeStyle = `rgba(255,90,120,${al})`; g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(sx(k.x), sy(k.z)); g.lineTo(sx(v.x), sy(v.z)); g.stroke(); }
      g.strokeStyle = `rgba(255,211,77,${al})`; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(sx(v.x), sy(v.z), (6 + age * 14) * dpr, 0, 7); g.stroke(); }
  }
  function panel() {
    const dead = new Set(deaths.filter(x => x.t <= t).map(x => x.v)), alive = Object.keys(pos).filter(i => !dead.has(+i)).length; host.querySelector('#rpAlive').textContent = `· ${alive}`;
    host.querySelector('#rpHum').innerHTML = ents.map((e, i) => ({ e, i })).filter(o => o.e.h).map(({ e, i }) => { const isD = dead.has(i), p = pos[i]; return `<div style="display:flex;justify-content:space-between;gap:6px;font-size:11px;padding:2px 0;${isD ? 'opacity:.5' : ''}"><span style="color:${e.n === me ? '#ffd34d' : '#fff'};font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(e.n)}</span><span>${isD ? '#' + (placeOf.get(i) || '?') : '❤ ' + Math.round(p ? p.hp : 100) + '% · ' + (p ? p.k : 0) + '⚔'}</span></div>`; }).join('') || '<small style="opacity:.6">sem jogadores</small>';
    host.querySelector('#rpFeed').innerHTML = deaths.filter(x => x.t <= t).slice(-7).reverse().map(x => `<div><span style="opacity:.55">${fmt(x.t)}</span> <b style="color:${x.k >= 0 && ents[x.k] && ents[x.k].h ? '#ffd34d' : '#cfe0ff'}">${x.k >= 0 && ents[x.k] ? esc(ents[x.k].n) : 'Zona'}</b> ➜ ${esc((ents[x.v] || {}).n || '?')} <small style="opacity:.6">#${x.p}</small></div>`).join('') || '<small style="opacity:.6">nenhum abate ainda</small>';
  }
  const bar = host.querySelector('#rpBar'), tl = host.querySelector('#rpT'), pb = host.querySelector('#rpPlay'); let pn = 0;
  const seek = v => { t = Math.max(0, Math.min(T, v)); stateAt(t); };
  bar.oninput = () => seek(bar.value / 10);
  pb.onclick = () => { playing = !playing; if (playing && t >= T - 0.05) seek(0); pb.textContent = playing ? '⏸' : '▶'; };
  host.querySelector('#rpSpd').onclick = e => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; e.target.textContent = speed + 'x'; };
  host.querySelector('#rpNext').onclick = () => { const n = deaths.find(x => x.t > t + 0.3); if (n) seek(Math.max(0, n.t - 2)); else toast('Sem mais abates'); };
  host.querySelector('#rpX').onclick = closeReplay; seek(0);
  const tick = now => { if (!host) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; if (playing) { t += dt * speed; if (t >= T) { t = T; playing = false; pb.textContent = '▶'; } stateAt(t); }
    bar.value = Math.round(t * 10); tl.textContent = `${fmt(t)} / ${fmt(T)}`; draw(); if ((pn = (pn + 1) % 6) === 0) panel(); raf = requestAnimationFrame(tick); };
  panel(); raf = requestAnimationFrame(tick);
}
