/* CyberArena · kit comum das telas de Arena/Clube/Replay (paisagem, estilo das outras telas do jogo) */
export const REG = { BR: 'Brasil', LA: 'América Latina', NA: 'América do Norte', EU: 'Europa', AS: 'Ásia', AF: 'África', OC: 'Oceania' };
export const CH = { cyber: ['CYBER', '#38f2ff'], nexus: ['NEXUS', '#b46bff'], atlas: ['ATLAS', '#ff9d3d'] };
export const ROM = ['', 'I', 'II', 'III'];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const css = v => String(v ?? '').replace(/[;{}<>"']/g, '');   // cores/gradientes vêm do servidor
export const left = ms => { ms = Math.max(0, ms); const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return d ? `${d}d ${h}h` : h ? `${h}h ${m}min` : `${Math.max(1, m)}min`; };
export const ago = t => { const s = (Date.now() - t) / 1000; return s < 3600 ? Math.max(1, Math.floor(s / 60)) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' d'; };
export const nameStyle = c => c ? `style="color:${css(c.c)}"` : '';
export const gotText = got => (got || []).map(g => (g.ic || '🎁') + ' ' + g.n + (g.q > 1 ? ' ×' + g.q : '')).join(' · ');

let cssDone = false;
export function ensureCss() { if (cssDone || document.querySelector('link[href*="ranking_ui.css"]')) { cssDone = true; return; } cssDone = true; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./ranking_ui.css', import.meta.url).href; document.head.appendChild(l); }

export function toast(t) { document.querySelectorAll('.ax-toast').forEach(x => x.remove()); const e = document.createElement('div'); e.className = 'ax-toast'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 3000); }
export function sheet(html) { ensureCss(); const sh = document.createElement('div'); sh.className = 'ax-sheet'; sh.innerHTML = `<div>${html}</div>`; sh.addEventListener('click', e => { if (e.target === sh || e.target.dataset.x) sh.remove(); }); document.body.appendChild(sh); return sh; }

export const badge = (t, id = 'b') => `<div class="ax-badge" style="--tc:${css(t.color)}"><svg viewBox="0 0 64 72"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${css(t.color)}"/></linearGradient></defs><path d="M32 2 60 18v36L32 70 4 54V18Z" fill="url(#${id})" stroke="${css(t.color)}" stroke-width="3"/></svg><i>${t.div ? ROM[t.div] : (t.id === 'soberano' ? '★' : '◆')}</i></div>`;
export const avatar = (name, frame, s = 32) => `<span class="ax-av" style="--s:${s}px;${frame ? 'background:' + css(frame.c) : ''}"><span>${esc(String(name || '?').slice(0, 2).toUpperCase())}</span></span>`;
export const rw = r => r.t === 'item' ? `<span class="ax-it" title="${esc(r.d)}">${r.ic} ${esc(r.n)}${r.q > 1 ? ' ×' + r.q : ''}${r.dup ? ' (repetido)' : ''}</span>` : `<span class="ax-it r-${esc(r.r)}">${r.k === 'title' ? '🏷️' : r.k === 'frame' ? '🖼️' : r.k === 'banner' ? '🏳️' : '🎨'} ${esc(r.n)}${r.ltd ? ' ⏳' : ''}</span>`;
export const formDots = f => (f || []).map(p => `<i class="${p === 1 ? 'w' : p <= 3 ? 't' : p > 8 ? 'l' : ''}">${p}</i>`).join('') || '<small style="opacity:.6">Sem partidas</small>';

export async function call(net, path, body) { try { return await net.rk(path, body); } catch (e) { toast(e.message || 'Erro'); return null; } }

/* Moldura de tela: topo (voltar, título, recursos), abas verticais, lateral e corpo */
export function shell(root, { title, sub = '', tabs, active, back = 'lobby', solo = false }) {
  ensureCss();
  root.innerHTML = `<div class="ax"><div class="ax-top"><button class="ax-back" data-ax="back">VOLTAR</button><div class="ax-title"><h1>${esc(title)}</h1><small id="axSub">${esc(sub)}</small></div><span class="ax-sp"></span>
    <div class="ax-res"><button class="res coin" onclick="infoCurrency('coin')"><img src="assests/ui/coin_logo.svg" alt=""><b class="screenCoins">0</b></button><button class="res token" onclick="infoCurrency('token')"><img src="assests/ui/token_logo.svg" alt=""><b class="screenTokens">0</b></button><button class="res gem" onclick="infoCurrency('gem')"><img src="assests/ui/gem_logo.svg" alt=""><b class="screenGems">0</b></button></div></div>
    <nav class="ax-tabs" id="axTabs"></nav><div class="ax-main ${solo ? 'solo' : ''}" id="axMain">${solo ? '' : '<aside class="ax-side" id="axSide"></aside>'}<section class="ax-body" id="axBody"></section></div></div>`;
  const q = s => root.querySelector(s);
  const api = { side: () => q('#axSide'), body: () => q('#axBody'), sub: t => { const e = q('#axSub'); if (e) e.textContent = t; },
    tabs(list, on) { q('#axTabs').innerHTML = list.map(([id, ic, tx, n]) => `<button class="ax-tab ${on === id ? 'on' : ''}" data-ax="tab" data-t="${id}"><span>${ic}</span>${esc(tx)}${n ? `<em class="ax-dot">${n}</em>` : ''}</button>`).join(''); },
    scroll() { const b = q('#axBody'); if (b) b.scrollTop = 0; } };
  api.tabs(tabs, active); root.dataset.back = back; return api;
}
export const goBack = root => { const t = root.dataset.back || 'lobby'; if (typeof window.openScreen === 'function') window.openScreen(t); };
