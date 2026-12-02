/* CyberArena · Arena Competitiva: ranking global/regional/por personagem (Top 1000), missões, Estrada de Troféus,
   maestria, histórico de partidas e prêmios. Todo o progresso vem do servidor (rank/*). */
const REG = { BR: 'Brasil', LA: 'América Latina', NA: 'América do Norte', EU: 'Europa', AS: 'Ásia', AF: 'África', OC: 'Oceania' };
const CH = { cyber: ['CYBER', '#38f2ff'], nexus: ['NEXUS', '#b46bff'], atlas: ['ATLAS', '#ff9d3d'] };
const SLOT = { title: 'Título', frame: 'Moldura', banner: 'Banner', color: 'Cor do nome' };
const ROM = ['', 'I', 'II', 'III'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const css = v => String(v ?? '').replace(/[;{}<>"']/g, '');   // valores de cor/gradiente vêm do servidor: tira o que não é CSS de cor
const left = ms => { ms = Math.max(0, ms); const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return d ? `${d}d ${h}h` : h ? `${h}h ${m}min` : `${m}min`; };
const ago = t => { const s = (Date.now() - t) / 1000; return s < 3600 ? Math.max(1, Math.floor(s / 60)) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' d'; };

let root, ctx, st = {};
const $ = q => root.querySelector(q);

const badge = (t, big) => `<div class="ar-badge" style="--tc:${css(t.color)}"><svg viewBox="0 0 64 72"><defs><linearGradient id="bg${big ? 1 : 0}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${css(t.color)}"/></linearGradient></defs><path d="M32 2 60 18v36L32 70 4 54V18Z" fill="url(#bg${big ? 1 : 0})" stroke="${css(t.color)}" stroke-width="3"/></svg><i>${t.div ? ROM[t.div] : (t.id === 'soberano' ? '★' : '◆')}</i></div>`;
const avatar = (name, frame, s = 38) => `<span class="ar-av" style="--s:${s}px;${frame ? 'background:' + css(frame.c) : ''}"><span>${esc(String(name || '?').slice(0, 2).toUpperCase())}</span></span>`;
const rw = r => r.t === 'item' ? `<span class="ar-it" title="${esc(r.d)}">${r.ic} ${esc(r.n)}${r.q > 1 ? ' ×' + r.q : ''}${r.dup ? ' (repetido)' : ''}</span>` : `<span class="ar-it r-${esc(r.r)}">${r.k === 'title' ? '🏷️' : r.k === 'frame' ? '🖼️' : r.k === 'banner' ? '🏳️' : '🎨'} ${esc(r.n)}${r.ltd ? ' ⏳' : ''}</span>`;
function toast(t) { document.querySelectorAll('.ar-toast').forEach(x => x.remove()); const e = document.createElement('div'); e.className = 'ar-toast'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); }
async function call(path, body) { try { return await ctx.net.rk(path, body); } catch (e) { toast(e.message || 'Erro'); return null; } }
const gotText = got => (got || []).map(g => (g.ic || '🎁') + ' ' + g.n + (g.q > 1 ? ' ×' + g.q : '')).join(' · ');
const nameStyle = c => c ? `style="color:${css(c.c)}"` : '';

/* ---------- moldura geral ---------- */
export async function openArena(c, tab = 'rank') {
  ctx = c; if (!root) { root = document.createElement('div'); root.id = 'arena'; document.body.appendChild(root); root.addEventListener('click', onClick); }
  root.classList.remove('hidden'); st = { tab, scope: 'global', key: '', entries: [], off: 0, board: null };
  root.innerHTML = '<div class="ar-note">Carregando arena…</div>';
  const me = await call('me'); if (!me) { root.innerHTML = '<div class="ar-top"><button class="ar-back" data-a="close">←</button></div><div class="ar-note"><b>Arena indisponível</b><br>Sem conexão com o servidor. Seus troféus continuam salvos.<br><br><button class="ar-btn" data-a="retry">TENTAR DE NOVO</button></div>'; return; }
  st.me = me; st.key = me.region; shell(); show(tab);
}
function shell() {
  const m = st.me, t = m.tier, nx = t.next;
  root.innerHTML = `<div class="ar-top"><button class="ar-back" data-a="close" aria-label="Voltar">←</button><div class="ar-season"><b>TEMPORADA ${m.season.n}</b><small>termina em ${left(m.season.end - Date.now())} · reset parcial: ${m.trophies} → ${m.season.resetTo} 🏆</small></div><button class="ar-reg" data-a="tab" data-t="prize">🌎 ${esc(m.regionName)}</button></div>
  <div class="ar-body" id="arScroll"><div class="ar-hero" style="--tc:${css(t.color)}">${badge(t, 1)}<div><div class="ar-tier" style="color:${css(t.color)}">${esc(t.label)}</div><div class="ar-tr">🏆 <b>${m.trophies}</b> <span style="opacity:.6">· recorde da temporada ${m.peakSeason}</span></div>
    <div class="ar-bar"><i style="width:${Math.round(t.progress * 100)}%"></i></div><div class="ar-nx">${nx ? `faltam ${nx - m.trophies} 🏆 para o próximo rank` : t.id === 'soberano' ? 'Você está no topo da sua região' : 'Rank máximo · fique no Top 100 da região para virar Cyber Soberano'}</div>
    <div class="ar-chips"><span class="ar-chip">🌍 Global ${m.pos.global ? '#' + m.pos.global : '—'}</span><span class="ar-chip">📍 ${m.region} ${m.pos.region ? '#' + m.pos.region : '—'}</span>${m.char ? `<span class="ar-chip" style="color:${(CH[m.char] || CH.nexus)[1]}">${(CH[m.char] || CH.nexus)[0]} ${m.pos.char ? '#' + m.pos.char : '—'}</span>` : ''}${m.streak >= 2 ? `<span class="ar-chip">🔥 ${m.streak} Top 3 seguidos</span>` : ''}${(m.events || []).map(e => `<span class="ar-chip" title="${esc(e.d)}" style="color:#ffd34d">⏰ ${esc(e.n)} · ${left(e.ends - Date.now())}</span>`).join('')}${!(m.events || []).some(e => e.id === 'golden') && m.nextGolden ? `<span class="ar-chip" style="opacity:.75">⏰ Hora Dourada em ${left(m.nextGolden - Date.now())}</span>` : ''}${m.shield ? '<span class="ar-chip">🛡️ Escudo ativo</span>' : ''}${m.boosts.xp ? `<span class="ar-chip">⚡ XP ${m.boosts.xp}</span>` : ''}${m.boosts.tp ? `<span class="ar-chip">🏆 +25% ${m.boosts.tp}</span>` : ''}</div></div></div><div id="arBody"></div></div>
  <nav class="ar-nav">${[['rank', '🏆', 'RANKING'], ['mis', '🎯', 'MISSÕES', m.missionsReady], ['road', '🛣️', 'ESTRADA', m.road.filter(r => r.reached && !r.claimed).length], ['mas', '🎖️', 'MAESTRIA'], ['hist', '📜', 'HISTÓRICO'], ['prize', '🎁', 'PRÊMIOS', m.mail.length]].map(([id, ic, tx, n]) => `<button data-a="tab" data-t="${id}" class="${st.tab === id ? 'on' : ''}"><span>${ic}</span>${tx}${n ? `<em class="ar-dot">${n}</em>` : ''}</button>`).join('')}</nav>`;
}
async function refreshMe() { const m = await call('me'); if (m) { st.me = m; shell(); } }
function show(tab) { st.tab = tab; root.querySelectorAll('.ar-nav button').forEach(b => b.classList.toggle('on', b.dataset.t === tab)); const f = { rank: tRank, mis: tMis, road: tRoad, mas: tMas, hist: tHist, prize: tPrize }[tab]; const sc = $('#arScroll'); if (sc) sc.scrollTop = 0; f(); }

/* ---------- RANKING ---------- */
async function loadBoard(more) {
  const off = more ? st.off : 0, b = await call('board', { scope: st.scope, key: st.scope === 'global' || st.scope === 'friends' ? '' : st.key, off, lim: 50 }); if (!b) { $('#arBody').innerHTML = '<div class="ar-note">Não foi possível carregar o ranking.</div>'; return; }
  st.board = b; st.entries = more ? st.entries.concat(b.entries) : b.entries; st.off = off + b.entries.length; drawBoard();
}
function tRank() {
  $('#arBody').innerHTML = `<div class="ar-seg">${[['global', '🌍 GLOBAL'], ['region', '📍 REGIÃO'], ['char', '🧬 PERSONAGEM'], ['friends', '👥 AMIGOS']].map(([k, l]) => `<button data-a="scope" data-s="${k}" class="${st.scope === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="arSub"></div><div id="arList"><div class="ar-note">Carregando…</div></div>`;
  const sub = $('#arSub'); if (st.scope === 'region') sub.innerHTML = `<div class="ar-sub">${Object.entries(REG).map(([k, v]) => `<button data-a="key" data-k="${k}" class="${st.key === k ? 'on' : ''}">${v}</button>`).join('')}</div>`;
  else if (st.scope === 'char') sub.innerHTML = `<div class="ar-sub">${Object.entries(CH).map(([k, v]) => `<button data-a="key" data-k="${k}" class="${st.key === k ? 'on' : ''}" style="${st.key === k ? '' : 'color:' + v[1]}">${v[0]}</button>`).join('')}</div>`;
  loadBoard(false);
}
function drawBoard() {
  const b = st.board, me = st.me, list = st.entries, medal = ['🥇', '🥈', '🥉'], mid = me.id;
  if (!list.length) { $('#arList').innerHTML = '<div class="ar-note"><b>Ninguém neste ranking ainda</b><br>Jogue uma partida de Batalha e seja o primeiro!</div>'; return; }
  const top = list[0].pos === 1 && list.length >= 3 ? list.slice(0, 3) : [], rest = top.length ? list.slice(3) : list, order = [1, 0, 2];
  const pod = top.length === 3 ? `<div class="ar-pod">${order.map(i => { const p = top[i]; return `<button class="ar-p p${i + 1}" data-a="player" data-id="${esc(p.id)}"><div class="ar-md">${medal[i]}</div>${avatar(p.name, p.frame, i === 0 ? 52 : 44)}<b ${nameStyle(p.color)}>${esc(p.name)}</b><small>${esc(p.title ? p.title.n : p.tier)}</small><em>🏆 ${p.trophies}</em></button>`; }).join('')}</div>` : '';
  const rows = rest.map(p => `<button class="ar-row ${p.id === mid ? 'me' : ''}" data-a="player" data-id="${esc(p.id)}"><span class="ar-pos">#${p.pos}</span>${avatar(p.name, p.frame)}<span class="ar-nm"><b ${nameStyle(p.color)}>${esc(p.name)}</b><small><span style="color:${css(p.tc)}">${esc(p.tier)}</span>${p.title ? ' · ' + esc(p.title.n) : ''} · ${esc(p.region)}</small></span><span class="ar-tr2">🏆 ${p.trophies}<small>Nv ${p.level}</small></span></button>`).join('');
  const canMore = st.off < Math.min(b.total, b.size), mp = b.me;
  const pin = `<div class="ar-pin"><div class="ar-row me"><span class="ar-pos">${mp.pos ? '#' + mp.pos : '—'}</span>${avatar(me.name, me.equipped.frame ? me.cosmetics.find(c => c.k === 'frame' && c.id === me.equipped.frame) : null)}<span class="ar-nm"><b>${esc(me.name)} (você)</b><small>${mp.pos ? (mp.inTop ? 'Você está no Top ' + b.size : `Fora do Top ${b.size} · Top ${mp.pct}%`) : 'Jogue uma partida para entrar'} · ${b.total} jogadores</small></span><span class="ar-tr2">🏆 ${mp.trophies}</span></div></div>`;
  $('#arList').innerHTML = pod + rows + (canMore ? '<button class="ar-more" data-a="more">CARREGAR MAIS</button>' : `<div class="ar-note">${st.off >= b.size ? `Fim do Top ${b.size}` : 'Fim da lista'}</div>`) + pin;
}
async function openPlayer(id) {
  const p = await ctx.net.publicPlayer(id); if (!p) { toast('Jogador não encontrado'); return; }
  const s = p.stats, sh = document.createElement('div'); sh.className = 'ar-sheet';
  sh.innerHTML = `<div><button class="ar-x" data-a="sheetx">✕</button><div class="ar-ban" style="background:${p.banner ? css(p.banner.c) : 'linear-gradient(120deg,#0a1a38,#14305e)'}">${avatar(p.name, p.frame, 62)}<div style="min-width:0"><div style="font-size:17px;font-weight:900;${p.color ? 'color:' + css(p.color.c) : ''}">${esc(p.name)}</div><div style="font-size:12px;opacity:.9">${p.title ? `<span ${nameStyle(p.title)}>${esc(p.title.n)}</span> · ` : ''}Nv ${p.level} · ${esc(p.regionName)}</div><div style="font-size:12px;color:${css(p.tier.color)};font-weight:900">${esc(p.tier.label)} · 🏆 ${p.trophies}</div></div></div>
  <div class="ar-chips" style="margin:0 0 8px"><span class="ar-chip">🌍 ${p.pos.global ? '#' + p.pos.global : '—'}</span><span class="ar-chip">📍 ${p.pos.region ? '#' + p.pos.region : '—'}</span><span class="ar-chip">Recorde 🏆 ${p.peakAll}</span></div>
  <div class="ar-stats"><div><b>${s.matches}</b><small>PARTIDAS</small></div><div><b>${s.wins}</b><small>VITÓRIAS</small></div><div><b>${Math.round(s.winRate * 100)}%</b><small>TAXA VIT.</small></div><div><b>${s.kpm}</b><small>ABATES/PART.</small></div></div>
  <div class="ar-h"><b>ÚLTIMAS PARTIDAS</b><small>média #${s.avgPlace ?? '—'}</small></div><div class="ar-form">${formDots(p.recent.map(x => x.pl))}</div>${p.id !== st.me.id ? `<button class="ar-btn s" style="margin-top:12px" data-a="report" data-id="${esc(p.id)}" data-n="${esc(p.name)}">🚩 Denunciar jogador</button>` : ''}
  <div class="ar-h"><b>MAESTRIA</b></div><div class="ar-badges">${p.mastery.map(m => `<span class="ar-it" style="color:${CH[m.char][1]}">${CH[m.char][0]} Nv ${m.level} · 🏆 ${m.trophies}</span>`).join('')}</div>
  ${p.badges.length ? `<div class="ar-h"><b>EMBLEMAS DE TEMPORADA</b></div><div class="ar-badges">${p.badges.map(b => `<span class="ar-it r-${esc(b.r)}">${esc(b.n)}</span>`).join('')}</div>` : ''}
  ${p.seasonsLog.length ? `<div class="ar-h"><b>TEMPORADAS ANTERIORES</b></div>${p.seasonsLog.map(l => `<div class="ar-hi" style="grid-template-columns:1fr auto"><span><b>Temporada ${l.s}</b><br><small>${esc(l.tier)}${l.gpos && l.gpos <= 1000 ? ' · Top ' + l.gpos + ' global' : ''}</small></span><span class="ar-d">🏆 ${l.peak}</span></div>`).join('')}` : ''}</div>`;
  sh.addEventListener('click', e => { if (e.target === sh || e.target.dataset.a === 'sheetx') sh.remove(); const r = e.target.closest('[data-a=report]'); if (r) import('./moderation_ui.js').then(m => m.reportDialog(ctx.net, { id: r.dataset.id, name: r.dataset.n })); }); document.body.appendChild(sh);
}
const formDots = f => f.map(p => `<i class="${p === 1 ? 'w' : p <= 3 ? 't' : p > 8 ? 'l' : ''}">${p}</i>`).join('') || '<small style="opacity:.6">Sem partidas</small>';

/* ---------- MISSÕES ---------- */
async function tMis() {
  $('#arBody').innerHTML = '<div class="ar-note">Carregando…</div>'; const m = await call('missions'); if (!m) return; st.mis = m;
  const rr = st.me.items.find(i => i.id === 'reroll');
  const sec = (title, sub, list, scope) => `<div class="ar-h"><b>${title}</b><small>${sub}</small></div>` + list.map((x, i) => `<div class="ar-card"><div class="ar-ms"><span class="t">${esc(x.text)}</span>${x.claimed ? '<button class="ar-btn" disabled>✓ RESGATADO</button>' : x.done ? `<button class="ar-btn g" data-a="claimM" data-id="${x.id}">RESGATAR</button>` : (scope === 'd' && rr ? `<button class="ar-btn s" data-a="reroll" data-i="${i}">🔄 ${rr.q}</button>` : '<span></span>')}<div class="ar-prog"><i style="width:${Math.min(100, x.v / x.n * 100)}%"></i></div><div class="ar-pt">${x.v} / ${x.n}</div><div class="ar-rw">${x.rewards.map(rw).join('')}</div></div></div>`).join('');
  $('#arBody').innerHTML = sec('MISSÕES DIÁRIAS', 'renovam em ' + left(m.resets.daily - Date.now()), m.daily, 'd') + sec('MISSÕES SEMANAIS', 'renovam em ' + left(m.resets.weekly - Date.now()), m.weekly, 'w') + sec('DESAFIOS LENDÁRIOS', 'duram a temporada · ' + left(m.resets.season - Date.now()), m.season, 's') + '<div class="ar-note">Desafios lendários dão itens exclusivos da temporada ⏳ que nunca mais voltam.</div>';
}

/* ---------- ESTRADA DE TROFÉUS ---------- */
function tRoad() {
  const m = st.me;
  $('#arBody').innerHTML = `<div class="ar-card"><h4>Estrada de Troféus</h4><p>Marcos do seu <b>recorde de troféus</b> (🏆 ${m.peakAll}). Cada marco rende prêmios uma única vez e não se perde no reset da temporada.</p></div><div class="ar-road">${m.road.map(r => `<div class="ar-st ${r.claimed ? 'done' : r.reached ? 'ok' : ''}"><div class="ar-card" style="margin:0"><div class="ar-ms"><span class="t">🏆 ${r.at}</span>${r.claimed ? '<button class="ar-btn" disabled>✓</button>' : r.reached ? `<button class="ar-btn g" data-a="claimR" data-at="${r.at}">RESGATAR</button>` : `<span style="font-size:11px;opacity:.7">faltam ${r.at - m.peakAll}</span>`}<div class="ar-rw">${r.rewards.map(rw).join('')}</div></div></div></div>`).join('')}</div>`;
}

/* ---------- MAESTRIA ---------- */
function tMas() {
  const m = st.me, tok = (m.items.find(i => i.id === 'mastery_token') || {}).q || 0;
  $('#arBody').innerHTML = `<div class="ar-card"><h4>Maestria de personagem</h4><p>Cada personagem tem seu próprio nível e ranking. Jogue com ele para liberar <b>itens úteis</b> e cosméticos exclusivos. Você tem 🎖️ ${tok} ficha(s) de maestria.</p></div>` + m.mastery.map(c => `<div class="ar-card ar-mas" style="--c:${css(c.color)}"><h4><span>${esc(c.name)}</span><span class="ar-lv">Nv ${c.level}${c.level >= c.max ? ' MÁX' : ''}</span></h4><div class="ar-prog"><i style="width:${c.next ? c.xp / c.next * 100 : 100}%"></i></div><div class="ar-pt" style="font-size:10.5px;opacity:.75;margin:3px 0 6px">${c.next ? `${c.xp} / ${c.next} XP` : 'Nível máximo'} · 🏆 ${c.trophies} · ${c.matches} partidas · ${c.wins} vitórias · ${c.kills} abates</div>${c.nextReward ? `<div class="ar-rw"><small style="opacity:.7;width:100%">Nv ${c.nextReward.level} libera:</small>${c.nextReward.rewards.map(rw).join('')}</div>` : ''}${tok ? `<button class="ar-btn y" style="margin-top:8px" data-a="token" data-c="${c.char}">USAR FICHA (+250)</button>` : ''}</div>`).join('');
}

/* ---------- HISTÓRICO ---------- */
async function tHist() {
  $('#arBody').innerHTML = '<div class="ar-note">Carregando…</div>'; const h = await call('history', { lim: 50 }); if (!h) return; const s = h.stats;
  $('#arBody').innerHTML = `<div class="ar-stats"><div><b>${s.matches}</b><small>PARTIDAS</small></div><div><b>${s.wins}</b><small>VITÓRIAS</small></div><div><b>${Math.round(s.winRate * 100)}%</b><small>TAXA VIT.</small></div><div><b>${s.kpm}</b><small>ABATES/PART.</small></div></div>
  <div class="ar-card"><div class="ar-ms"><span class="t">Forma recente</span><span style="font-size:11px;opacity:.7">média #${s.avgPlace ?? '—'} · melhor #${s.best ?? '—'} · 🔥 ${st.me.bestStreak} seq.</span></div><div class="ar-form">${formDots(s.form)}</div></div>
  <div class="ar-h"><b>ÚLTIMAS PARTIDAS</b><small>${h.total} salvas</small></div>` + (h.matches.length ? h.matches.map(x => `<div class="ar-hi"><span class="ar-pl ${x.pl === 1 ? 'w' : x.pl <= 3 ? 't' : ''}">#${x.pl}</span><span><b style="font-size:13px">${x.pl === 1 ? 'Vitória' : 'Colocação #' + x.pl}</b> <small style="color:${CH[x.ch] ? CH[x.ch][1] : '#fff'}">${CH[x.ch] ? CH[x.ch][0] : ''}</small><br><small>${x.k} abates · +${x.xp} XP · ${ago(x.t)} atrás${x.h > 1 ? ' · ' + x.h + ' jogadores reais' : ''}${x.b ? ' · ' + [x.b.streak ? '🔥+' + x.b.streak : '', x.b.tpBoost ? '🏆boost +' + x.b.tpBoost : '', x.b.shield ? '🛡️salvou ' + x.b.shield : '', x.b.xpBoost ? '⚡XP' : ''].filter(Boolean).join(' ') : ''}</small></span><span class="ar-d ${x.d >= 0 ? 'up' : 'dn'}">${x.d >= 0 ? '+' : ''}${x.d}<small>🏆 ${x.tr}</small></span></div>`).join('') : '<div class="ar-note">Nenhuma partida registrada ainda. Jogue uma Batalha!</div>');
}

/* ---------- PRÊMIOS ---------- */
function tPrize() {
  const m = st.me, usable = ['xp_boost', 'tp_boost', 'shield', 'mastery_token'];
  const mail = m.mail.length ? `<div class="ar-h"><b>CAIXA DE PRÊMIOS</b><small>${m.mail.length}</small></div>` + m.mail.map(x => `<div class="ar-card" style="border-color:#ffd34d"><h4>${esc(x.ti)}</h4><p>${esc(x.d)}</p><div class="ar-rw" style="margin:7px 0">${x.items.map(rw).join('')}</div><button class="ar-btn y" data-a="claimMail" data-id="${esc(x.id)}">RESGATAR TUDO</button></div>`).join('') : '';
  const items = `<div class="ar-h"><b>ITENS ÚTEIS</b><small>ganhos jogando</small></div>` + (m.items.length ? m.items.map(i => `<div class="ar-card"><div class="ar-ms"><span class="t">${i.ic} ${esc(i.n)} ×${i.q}</span>${usable.includes(i.id) ? `<button class="ar-btn" data-a="use" data-id="${i.id}">USAR</button>` : '<span style="font-size:11px;opacity:.7">use em Missões</span>'}<div class="ar-pt" style="grid-column:1/3;font-size:11px;opacity:.8">${esc(i.d)}</div></div></div>`).join('') : '<div class="ar-note">Você ainda não tem itens. Complete missões e suba na Estrada!</div>');
  const kinds = ['title', 'frame', 'banner', 'color'], cos = `<div class="ar-h"><b>COSMÉTICOS</b><small>aparecem no ranking e no seu perfil</small></div>` + (m.cosmetics.length ? kinds.map(k => { const l = m.cosmetics.filter(c => c.k === k); if (!l.length) return ''; return `<div class="ar-card"><h4>${SLOT[k]}</h4><div class="ar-eq"><button data-a="equip" data-k="${k}" data-id="" class="${!m.equipped[k] ? 'on' : ''}">Nenhum</button>${l.map(c => `<button data-a="equip" data-k="${k}" data-id="${esc(c.id)}" class="r-${esc(c.r)} ${m.equipped[k] === c.id ? 'on' : ''}">${esc(c.n)}${c.ltd ? ' ⏳' : ''}</button>`).join('')}</div></div>`; }).join('') : '<div class="ar-note">Títulos, molduras, banners e cores exclusivos aparecem aqui.</div>');
  const acc = `<div class="ar-h"><b>CONTA</b></div><div class="ar-card"><div class="ar-ms"><span class="t">🛡️ Punições, avisos e apelos</span><button class="ar-btn s" data-a="account">ABRIR</button></div><p style="margin-top:4px">Veja o status da sua conta e as regras de tempo das investigações.</p></div>`;
  const reg = `<div class="ar-h"><b>REGIÃO</b><small>${m.regionLocked ? 'já trocada nesta temporada' : '1 troca por temporada'}</small></div><div class="ar-card"><p>Seu ranking regional: <b>${esc(m.regionName)}</b>. Detectada automaticamente.</p><div class="ar-eq">${Object.entries(REG).map(([k, v]) => `<button data-a="region" data-k="${k}" class="${m.region === k ? 'on' : ''}">${v}</button>`).join('')}</div></div>`;
  const log = m.seasonsLog.length ? `<div class="ar-h"><b>SUAS TEMPORADAS</b></div>` + m.seasonsLog.map(l => `<div class="ar-hi" style="grid-template-columns:1fr auto"><span><b>Temporada ${l.s}</b><br><small>${esc(l.tier)}${l.gpos && l.gpos <= 1000 ? ' · Top ' + l.gpos + ' global' : ''}${l.rpos && l.rpos <= 1000 ? ' · Top ' + l.rpos + ' ' + esc(l.region) : ''}</small></span><span class="ar-d">🏆 ${l.peak}</span></div>`).join('') : '';
  $('#arBody').innerHTML = mail + items + cos + reg + acc + log;
}

/* ---------- eventos ---------- */
async function onClick(e) {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'close') { root.classList.add('hidden'); try { ctx.onClose && ctx.onClose(); } catch (_) { } return; }
  if (a === 'retry') return openArena(ctx, st.tab || 'rank');
  if (a === 'tab') return show(b.dataset.t);
  if (a === 'scope') { st.scope = b.dataset.s; if (st.scope === 'region') st.key = st.me.region; else if (st.scope === 'char') st.key = st.me.char && CH[st.me.char] ? st.me.char : 'nexus'; return tRank(); }
  if (a === 'key') { st.key = b.dataset.k; return tRank(); }
  if (a === 'more') { b.textContent = 'Carregando…'; return loadBoard(true); }
  if (a === 'player') return openPlayer(b.dataset.id);
  if (a === 'account') return import('./moderation_ui.js').then(m => m.accountStatus(ctx.net));
  const act = async (path, body, ok, again) => { b.disabled = true; const r = await call(path, body); b.disabled = false; if (r) { if (r.me) { st.me = r.me; shell(); } const g = gotText(r.got); toast(ok ? ok + (g ? ': ' + g : '') : g || 'Pronto'); if (r.unlocked && r.unlocked.length) toast('Nível de maestria! ' + r.unlocked.map(u => gotText(u.got)).join(' · ')); again && again(); } };
  if (a === 'claimM') return act('claim', { kind: 'mission', id: b.dataset.id }, 'Missão resgatada', tMis);
  if (a === 'claimR') return act('claim', { kind: 'road', id: +b.dataset.at }, 'Marco resgatado', tRoad);
  if (a === 'claimMail') return act('claim', { kind: 'mail', id: b.dataset.id }, 'Recompensas recebidas', tPrize);
  if (a === 'reroll') return act('use', { id: 'reroll', slot: +b.dataset.i }, 'Missão trocada', tMis);
  if (a === 'token') return act('use', { id: 'mastery_token', char: b.dataset.c }, '+250 de maestria', tMas);
  if (a === 'use') { if (b.dataset.id === 'mastery_token') { show('mas'); toast('Escolha o personagem para usar a ficha'); return; } return act('use', { id: b.dataset.id }, 'Item ativado', tPrize); }
  if (a === 'equip') { const r = await call('equip', { k: b.dataset.k, id: b.dataset.id }); if (r) { st.me = r; shell(); tPrize(); } return; }
  if (a === 'region') { if (b.dataset.k === st.me.region) return; if (!confirm('Trocar de região? Você só pode trocar 1 vez por temporada.')) return; const r = await call('region', { region: b.dataset.k }); if (r) { st.me = r; st.key = r.region; shell(); tPrize(); toast('Região alterada'); } return; }
}

/* ---------- extras na tela de resultado da partida ---------- */
export function resultExtras(res) {
  const out = []; if (!res) return null; const b = res.bonus || {};
  if (b.streak) out.push(`🔥 Sequência +${b.streak}`); if (b.tpBoost) out.push(`🏆 Boost +${b.tpBoost}`); if (b.shield) out.push(`🛡️ Escudo salvou ${b.shield} 🏆`); if (b.xpBoost) out.push(`⚡ XP +${b.xpBoost}`);
  if (res.mastery) out.push(`🎖️ ${(CH[res.mastery.char] || [''])[0]} +${res.mastery.gained} maestria`);
  return { tags: out, tier: res.tierUp, mastery: res.mastery, missions: res.missionsReady };
}
