/* CyberArena · PLAYER DE REPLAY v2. Reproduz a partida como o servidor gravou: posição, direção e vida de todos (interpolando só ENTRE amostras reais),
   golpes (com dano), mortes (quem matou quem) e o resultado oficial. Controles: play/pause, 0,5x/1x/2x/4x, ±5 s, barra de tempo com marcadores de abate.
   Abre também replays antigos (v1). */
import { esc, toast, ensureCss } from './arena_kit.js';

let raf = 0, host = null;
const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const hue = str => { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

/* v1: quadros absolutos [ei,x,z,hp%,dead,k]; v2: diferenças [ei,dx2,dz2,yaw*10,hp/50,dead,k] -> tudo vira [ei,x,z,yaw,hp01,dead,k] */
export function decode(d) {
  const frames = [], cur = new Map();
  if (d.v === 1) { for (const f of d.frames) frames.push({ t: f.t, a: f.a.map(a => [a[0], a[1], a[2], 0, a[3] / 100, a[4], a[5]]) }); }
  else for (const f of d.frames) frames.push({ t: f.t, a: f.a.map(a => { const c = cur.get(a[0]) || [0, 0]; c[0] += a[1]; c[1] += a[2]; cur.set(a[0], c); return [a[0], c[0] / d.q, c[1] / d.q, a[3] / 10, a[4] / 50, a[5], a[6]]; }) });
  const hits = (d.hits || []).map(h => ({ t: h[0], a: h[1], v: h[2], dmg: h[3], kind: (d.kinds || [])[h[4]] || '', x: h[5] / (d.q || 2), z: h[6] / (d.q || 2) }));
  return { ...d, frames, hits };
}

export async function openReplay(net, id) {
  ensureCss(); closeReplay();
  host = document.createElement('div'); host.id = 'rpRoot'; host.style.cssText = 'position:fixed;inset:0;z-index:99996;background:radial-gradient(120% 90% at 50% 0%,#12295a,#060b18 70%);color:#eaf6ff;font-family:Outfit,system-ui,sans-serif;display:flex;align-items:center;justify-content:center';
  host.innerHTML = '<div style="font-weight:800">Carregando replay…</div>'; document.body.appendChild(host);
  const d = await net.replay(id); if (!d || d.error) { closeReplay(); toast((d && d.error) || 'Replay indisponível'); return; }
  play(decode(d), net);
}
export function closeReplay() { cancelAnimationFrame(raf); raf = 0; if (host) { host.remove(); host = null; } }

function play(d, net) {
  const myPid = String((net.id && net.id.playerId) || '').slice(0, 8), frames = d.frames, T = frames[frames.length - 1].t, ents = d.ents;
  const isMe = e => !!(e && e.h && ((e.p && e.p === myPid) || (!e.p && e.n === (net.id && net.id.name))));
  let x0, z0, x1, z1;
  if (d.bounds && d.bounds[2] > d.bounds[0]) [x0, z0, x1, z1] = d.bounds; else { x0 = z0 = 1e9; x1 = z1 = -1e9; for (const f of frames) for (const a of f.a) { x0 = Math.min(x0, a[1]); x1 = Math.max(x1, a[1]); z0 = Math.min(z0, a[2]); z1 = Math.max(z1, a[2]); } }
  const span = Math.max(40, x1 - x0, z1 - z0) * 1.06, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const deaths = d.deaths.slice().sort((a, b) => a.t - b.t), placeOf = new Map(deaths.map(x => [x.v, x.p]));
  const res = (d.res || []).map(r => ({ e: r[0], p: r[1] || 99, k: r[2] })).sort((a, b) => a.p - b.p || b.k - a.k);
  host.style.cssText += ';padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))';
  host.innerHTML = `<div style="width:100%;height:100%;display:grid;grid-template-rows:34px 1fr 42px;gap:6px">
    <div style="display:flex;align-items:center;gap:10px"><b style="font:900 22px BigShoulders,Outfit;letter-spacing:.06em">REPLAY</b><span style="font-size:11px;opacity:.75">${d.ranked ? '⚔️ Ranqueada' : 'Batalha'} · ${new Date(d.t).toLocaleString('pt-BR')} · ${fmt(d.dur)}</span>${d.partial ? '<span style="font-size:10px;padding:2px 8px;border-radius:99px;background:#5a3b00;border:1px solid #ffd34d;color:#ffe9a8" title="A partida foi interrompida ou passou do limite de gravação">REPLAY PARCIAL</span>' : ''}<span style="flex:1"></span><button class="ax-back" id="rpX" style="height:30px">FECHAR</button></div>
    <div style="display:grid;grid-template-columns:minmax(0,1fr) 236px;gap:8px;min-height:0"><div style="position:relative;min-height:0;border-radius:14px;border:1px solid rgba(0,200,255,.35);overflow:hidden;background:#07101f"><canvas id="rpC" style="width:100%;height:100%;display:block"></canvas><div id="rpEnd" style="display:none;position:absolute;inset:0;background:rgba(3,8,18,.78);align-items:center;justify-content:center"></div></div>
    <div style="display:flex;flex-direction:column;gap:6px;min-height:0"><div class="ax-panel" style="padding:7px 9px"><div style="font:900 14px BigShoulders,Outfit;letter-spacing:.07em;color:#38f2ff">VIVOS <span id="rpAlive" style="color:#ffd34d"></span></div><div id="rpHum" style="max-height:96px;overflow-y:auto;margin-top:4px"></div></div>
    <div class="ax-panel" style="flex:1;min-height:0;padding:7px 9px;overflow:hidden"><div style="font:900 14px BigShoulders,Outfit;letter-spacing:.07em;color:#ff8aa0">ABATES</div><div id="rpFeed" style="margin-top:4px;font-size:11px;line-height:1.5"></div></div></div></div>
    <div style="display:flex;align-items:center;gap:7px"><button class="ax-btn" id="rpPlay" style="width:44px;font-size:17px">⏸</button><button class="ax-btn s" id="rpB">-5s</button><button class="ax-btn s" id="rpF">+5s</button><button class="ax-btn s" id="rpSpd" style="width:46px">1x</button><span id="rpT" style="font:900 15px BigShoulders,Outfit;width:92px;text-align:center">00:00</span><div style="flex:1;position:relative"><input id="rpBar" type="range" min="0" max="${Math.round(T * 10)}" value="0" style="width:100%;accent-color:#38f2ff"><div id="rpMk" style="position:absolute;left:8px;right:8px;top:-3px;height:8px;pointer-events:none"></div></div><button class="ax-btn s" id="rpNext">PRÓX. ABATE ⏭</button></div></div>`;
  const cv = host.querySelector('#rpC'), g = cv.getContext('2d'); let t = 0, playing = true, speed = 1, last = performance.now(), W = 0, H = 0, ended = false;
  const resize = () => { const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.width = Math.max(100, r.width * dpr); H = cv.height = Math.max(100, r.height * dpr); }; resize(); new ResizeObserver(resize).observe(cv);
  host.querySelector('#rpMk').innerHTML = deaths.map(x => `<i title="${fmt(x.t)} · #${x.p}" style="position:absolute;left:${x.t / T * 100}%;top:0;width:3px;height:8px;margin-left:-1px;border-radius:2px;background:${x.k >= 0 && ents[x.k] && ents[x.k].h ? '#ffd34d' : '#ff6b81'}"></i>`).join('');
  const pos = {};
  function stateAt(time) {
    let lo = 0, hi = frames.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (frames[m].t <= time) lo = m; else hi = m - 1; }
    const A = frames[lo], B = frames[Math.min(lo + 1, frames.length - 1)], k = B.t > A.t ? Math.min(1, Math.max(0, (time - A.t) / (B.t - A.t))) : 0, nb = new Map(B.a.map(a => [a[0], a]));
    for (const a of A.a) { const b = nb.get(a[0]) || a; let dy = b[3] - a[3]; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; pos[a[0]] = { x: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k, yaw: a[3] + dy * k, hp: (a[4] + (b[4] - a[4]) * k) * 100, k: k > .5 ? b[6] : a[6], d: k > .5 ? b[5] : a[5] }; }
  }
  const sx = x => W / 2 + (x - cx) / span * Math.min(W, H), sy = z => H / 2 + (z - cz) / span * Math.min(W, H);
  const kindColor = k => `hsl(${(hue(k) + 20) % 360},90%,62%)`;
  function draw() {
    g.clearRect(0, 0, W, H); const s = Math.min(W, H), gs = s / 8, dpr = s / 380;
    g.strokeStyle = 'rgba(80,140,220,.12)'; g.lineWidth = 1; for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(W / 2 + i * gs, H / 2 - s / 2); g.lineTo(W / 2 + i * gs, H / 2 + s / 2); g.stroke(); g.beginPath(); g.moveTo(W / 2 - s / 2, H / 2 + i * gs); g.lineTo(W / 2 + s / 2, H / 2 + i * gs); g.stroke(); }
    const dead = new Set(deaths.filter(x => x.t <= t).map(x => x.v));
    for (const [i, p] of Object.entries(pos)) { const e = ents[i]; if (!e) continue; const isD = dead.has(+i) || (p.d && p.hp <= 0), X = sx(p.x), Y = sy(p.z), mine = isMe(e);
      if (isD) { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2 * dpr; const q = 4 * dpr; g.beginPath(); g.moveTo(X - q, Y - q); g.lineTo(X + q, Y + q); g.moveTo(X + q, Y - q); g.lineTo(X - q, Y + q); g.stroke(); continue; }
      const col = e.h ? (mine ? '#ffd34d' : `hsl(${hue(e.n)},85%,62%)`) : 'rgba(170,190,220,.72)', r0 = (e.h ? 6 : 3.6) * dpr;
      g.fillStyle = col; g.beginPath(); g.arc(X, Y, r0, 0, 7); g.fill();
      g.strokeStyle = col; g.lineWidth = 1.6 * dpr; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.sin(p.yaw) * r0 * 2.3, Y + Math.cos(p.yaw) * r0 * 2.3); g.stroke();   // direção do olhar
      if (e.h) { g.strokeStyle = mine ? '#fff' : 'rgba(255,255,255,.6)'; g.lineWidth = 1.6 * dpr; g.beginPath(); g.arc(X, Y, r0, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${10 * dpr}px Outfit,sans-serif`; g.textAlign = 'center'; g.fillText(e.n, X, Y - 10 * dpr); }
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(X - 7 * dpr, Y + 8 * dpr, 14 * dpr, 2.4 * dpr); g.fillStyle = p.hp > 50 ? '#7cff9a' : p.hp > 25 ? '#ffd34d' : '#ff6b81'; g.fillRect(X - 7 * dpr, Y + 8 * dpr, 14 * dpr * Math.max(0, p.hp) / 100, 2.4 * dpr); }
    for (const h of d.hits) { const age = t - h.t; if (age < 0 || age > 0.9) continue; const a = pos[h.a], v = pos[h.v]; if (!v) continue; const al = 1 - age / 0.9, vx = sx(h.x || v.x), vy = sy(h.z || v.z);
      if (a) { g.strokeStyle = kindColor(h.kind).replace(')', `,${al * 0.9})`).replace('hsl', 'hsla'); g.lineWidth = 1.6 * dpr; g.beginPath(); g.moveTo(sx(a.x), sy(a.z)); g.lineTo(vx, vy); g.stroke(); }
      g.fillStyle = `rgba(255,255,255,${al})`; g.font = `800 ${9.5 * dpr}px Outfit,sans-serif`; g.textAlign = 'center'; g.fillText('-' + h.dmg, vx, vy - (8 + age * 14) * dpr); }
    for (const x of deaths) { const age = t - x.t; if (age < 0 || age > 1.6) continue; const v = pos[x.v], k = x.k >= 0 ? pos[x.k] : null; if (!v) continue; const al = 1 - age / 1.6;
      if (k) { g.strokeStyle = `rgba(255,90,120,${al})`; g.lineWidth = 2.2 * dpr; g.beginPath(); g.moveTo(sx(k.x), sy(k.z)); g.lineTo(sx(v.x), sy(v.z)); g.stroke(); }
      g.strokeStyle = `rgba(255,211,77,${al})`; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(sx(v.x), sy(v.z), (6 + age * 14) * dpr, 0, 7); g.stroke(); }
  }
  function panel() {
    const dead = new Set(deaths.filter(x => x.t <= t).map(x => x.v)), alive = Object.keys(pos).filter(i => !dead.has(+i)).length; host.querySelector('#rpAlive').textContent = `· ${alive}`;
    host.querySelector('#rpHum').innerHTML = ents.map((e, i) => ({ e, i })).filter(o => o.e.h).map(({ e, i }) => { const isD = dead.has(i), p = pos[i]; return `<div style="display:flex;justify-content:space-between;gap:6px;font-size:11px;padding:2px 0;${isD ? 'opacity:.5' : ''}"><span style="color:${isMe(e) ? '#ffd34d' : '#fff'};font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(e.n)}</span><span>${isD ? '#' + (placeOf.get(i) || '?') : '❤ ' + Math.round(p ? p.hp : 100) + '% · ' + (p ? p.k : 0) + '⚔'}</span></div>`; }).join('') || '<small style="opacity:.6">sem jogadores</small>';
    host.querySelector('#rpFeed').innerHTML = deaths.filter(x => x.t <= t).slice(-7).reverse().map(x => `<div><span style="opacity:.55">${fmt(x.t)}</span> <b style="color:${x.k >= 0 && ents[x.k] && ents[x.k].h ? '#ffd34d' : '#cfe0ff'}">${x.k >= 0 && ents[x.k] ? esc(ents[x.k].n) : 'Zona'}</b> ➜ ${esc((ents[x.v] || {}).n || '?')} <small style="opacity:.6">#${x.p}</small></div>`).join('') || '<small style="opacity:.6">nenhum abate ainda</small>';
  }
  function showEnd() {
    const box = host.querySelector('#rpEnd'), top = res.slice(0, 8);
    box.style.display = 'flex'; box.innerHTML = `<div style="min-width:260px;max-width:90%;padding:12px 16px;border-radius:14px;background:#0c1a34;border:1px solid rgba(255,211,77,.5)"><div style="font:900 20px BigShoulders,Outfit;letter-spacing:.08em;color:#ffe36a;text-align:center">RESULTADO OFICIAL</div>${d.partial ? '<div style="font-size:10px;opacity:.7;text-align:center">replay parcial: o servidor não viu o fim da partida</div>' : ''}<div style="margin-top:6px">${top.map(r => `<div style="display:flex;gap:8px;font-size:12px;padding:2px 0;${isMe(ents[r.e]) ? 'color:#ffd34d;font-weight:900' : ''}"><b style="width:30px">${r.p === 99 ? '—' : '#' + r.p}</b><span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc((ents[r.e] || {}).n || '?')}${(ents[r.e] || {}).h ? '' : ' <small style="opacity:.5">bot</small>'}</span><span>${r.k} ⚔</span></div>`).join('')}</div><div style="text-align:center;margin-top:8px"><button class="ax-btn y" id="rpAgain">ASSISTIR DE NOVO</button></div></div>`;
    box.querySelector('#rpAgain').onclick = () => { box.style.display = 'none'; seek(0); playing = true; pb.textContent = '⏸'; ended = false; };
  }
  const bar = host.querySelector('#rpBar'), tl = host.querySelector('#rpT'), pb = host.querySelector('#rpPlay'); let pn = 0;
  const seek = v => { t = Math.max(0, Math.min(T, v)); stateAt(t); if (t < T - 0.05) { host.querySelector('#rpEnd').style.display = 'none'; ended = false; } };
  bar.oninput = () => seek(bar.value / 10);
  pb.onclick = () => { playing = !playing; if (playing && t >= T - 0.05) seek(0); pb.textContent = playing ? '⏸' : '▶'; };
  host.querySelector('#rpSpd').onclick = e => { const L = [0.5, 1, 2, 4]; speed = L[(L.indexOf(speed) + 1) % L.length]; e.target.textContent = speed + 'x'; };
  host.querySelector('#rpB').onclick = () => seek(t - 5); host.querySelector('#rpF').onclick = () => seek(t + 5);
  host.querySelector('#rpNext').onclick = () => { const n = deaths.find(x => x.t > t + 0.3); if (n) seek(Math.max(0, n.t - 2)); else toast('Sem mais abates'); };
  host.querySelector('#rpX').onclick = closeReplay; seek(0);
  const tick = now => { if (!host) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; if (playing) { t += dt * speed; if (t >= T) { t = T; playing = false; pb.textContent = '▶'; } stateAt(t); }
    if (t >= T - 0.05 && !ended) { ended = true; showEnd(); }
    bar.value = Math.round(t * 10); tl.textContent = `${fmt(t)} / ${fmt(T)}`; draw(); if ((pn = (pn + 1) % 6) === 0) panel(); raf = requestAnimationFrame(tick); };
  panel(); raf = requestAnimationFrame(tick);
}
