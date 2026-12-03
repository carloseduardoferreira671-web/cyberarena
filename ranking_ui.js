/* CyberArena · ARENA: tela cheia (paisagem) com ranking Top 1000 (global/região/personagem/amigos), ranqueada, missões,
   Estrada de Troféus, maestria, histórico (com replay) e prêmios. Todo o progresso vem do servidor (rank/*). */
import { REG, CH, esc, css, left, ago, nameStyle, gotText, toast, sheet, badge, avatar, rw, formDots, call as kcall, shell, goBack } from './arena_kit.js';

let root, net, ui, st = {};
const $ = q => root.querySelector(q);
const call = (p, b) => kcall(net, p, b);

export async function openArena(tab) {
  root = document.getElementById('arenaRoot'); if (!root) return; net = window.caNet;
  if (!net) { root.innerHTML = '<div class="ax-note">Carregando…</div>'; return; }
  if (!root.dataset.bound) { root.dataset.bound = '1'; root.addEventListener('click', onClick); }
  st = { tab: tab || window.__arenaTab || 'rank', scope: 'global', key: '', entries: [], off: 0, board: null, rscope: 'me' }; window.__arenaTab = '';
  root.innerHTML = '<div class="ax"><div class="ax-note" style="grid-column:1/3;align-self:center">Carregando arena…</div></div>';
  const me = await call('me'); if (!me) { root.innerHTML = '<div class="ax"><div class="ax-top"><button class="ax-back" data-ax="back">VOLTAR</button></div><div class="ax-note" style="grid-column:1/3"><b>Arena indisponível</b><br>Sem conexão com o servidor. Seus troféus continuam salvos.<br><br><button class="ax-btn" data-a="retry">TENTAR DE NOVO</button></div></div>'; return; }
  st.me = me; st.key = me.region; build(); show(st.tab);
}
const tabsOf = m => [['rank', '🏆', 'RANKING'], ['ranked', '⚔️', 'RANQUEADA'], ['mis', '🎯', 'MISSÕES', m.missionsReady], ['road', '🛣️', 'ESTRADA', m.road.filter(r => r.reached && !r.claimed).length], ['mas', '🎖️', 'MAESTRIA'], ['hist', '📜', 'HISTÓRICO'], ['prize', '🎁', 'PRÊMIOS', m.mail.length]];
function build() { ui = shell(root, { title: 'ARENA', sub: '', tabs: tabsOf(st.me), active: st.tab }); drawTop(); }
function drawTop() { const m = st.me; ui.sub(`TEMPORADA ${m.season.n} · termina em ${left(m.season.end - Date.now())} · reset: ${m.trophies} → ${m.season.resetTo} 🏆`); ui.tabs(tabsOf(m), st.tab); }
async function refreshMe() { const m = await call('me'); if (m) { st.me = m; drawTop(); drawSide(); } }
function show(tab) { st.tab = tab; drawTop(); ui.scroll(); drawSide(); const f = { rank: tRank, ranked: tRanked, mis: tMis, road: tRoad, mas: tMas, hist: tHist, prize: tPrize }[tab]; f(); }

/* ---------- lateral: cartão do jogador ---------- */
function drawSide() {
  const m = st.me, t = m.tier, nx = t.next, side = ui.side(); if (!side) return;
  const chips = [`<span class="ax-chip">🌍 Global ${m.pos.global ? '#' + m.pos.global : '—'}</span>`, `<span class="ax-chip">📍 ${m.region} ${m.pos.region ? '#' + m.pos.region : '—'}</span>`];
  if (m.char && CH[m.char]) chips.push(`<span class="ax-chip" style="color:${CH[m.char][1]}">${CH[m.char][0]} ${m.pos.char ? '#' + m.pos.char : '—'}</span>`);
  if (m.streak >= 2) chips.push(`<span class="ax-chip">🔥 ${m.streak} Top 3 seguidos</span>`); if (m.shield) chips.push('<span class="ax-chip">🛡️ Escudo ativo</span>');
  if (m.boosts.xp) chips.push(`<span class="ax-chip">⚡ XP ${m.boosts.xp}</span>`); if (m.boosts.tp) chips.push(`<span class="ax-chip">🏆 +25% ${m.boosts.tp}</span>`);
  const ev = (m.events || []).map(e => `<div class="ax-card" style="border-color:#ffd34d;margin:0"><h4 style="color:#ffd34d">⏰ ${esc(e.n)}</h4><p>${esc(e.d)} · termina em ${left(e.ends - Date.now())}</p></div>`).join('') || (m.nextGolden ? `<div class="ax-card" style="margin:0"><h4>⏰ Hora Dourada</h4><p>+20% de troféus no Top 3 · começa em ${left(m.nextGolden - Date.now())}</p></div>` : '');
  side.innerHTML = `<div class="ax-panel" style="--tc:${css(t.color)}"><div class="ax-hero">${badge(t, 'hb')}<div><div class="ax-tier" style="color:${css(t.color)}">${esc(t.label)}</div><div class="ax-tr">🏆 ${m.trophies} <em>· recorde ${m.peakSeason}</em></div></div></div>
    <div class="ax-bar" style="--tc:${css(t.color)}"><i style="width:${Math.round(t.progress * 100)}%"></i></div><div class="ax-nx">${nx ? `faltam ${nx - m.trophies} 🏆 para o próximo rank` : t.id === 'soberano' ? 'Você está no topo da sua região!' : 'Rank máximo. Fique no Top 100 da região para virar Cyber Soberano'}</div>
    <div class="ax-chips" style="margin-top:7px">${chips.join('')}</div></div>${ev}`;
}

/* ---------- RANKING ---------- */
async function loadBoard(more) {
  const off = more ? st.off : 0, scope = st.scope, b = await call('board', { scope, key: scope === 'global' || scope === 'friends' ? '' : st.key, off, lim: 50 });
  if (!b) { ui.body().innerHTML = '<div class="ax-note">Não foi possível carregar o ranking.</div>'; return; }
  st.board = b; st.entries = more ? st.entries.concat(b.entries) : b.entries; st.off = off + b.entries.length; drawBoard(ui.body().querySelector('#axList'), b, st.entries);
}
function tRank() {
  ui.body().innerHTML = `<div class="ax-seg">${[['global', '🌍 GLOBAL'], ['region', '📍 REGIÃO'], ['char', '🧬 PERSONAGEM'], ['friends', '👥 AMIGOS']].map(([k, l]) => `<button data-a="scope" data-s="${k}" class="${st.scope === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="axSub2"></div><div id="axList"><div class="ax-note">Carregando…</div></div>`;
  const sub = $('#axSub2'); if (st.scope === 'region') sub.innerHTML = `<div class="ax-sub">${Object.entries(REG).map(([k, v]) => `<button data-a="key" data-k="${k}" class="${st.key === k ? 'on' : ''}">${v}</button>`).join('')}</div>`;
  else if (st.scope === 'char') sub.innerHTML = `<div class="ax-sub">${Object.entries(CH).map(([k, v]) => `<button data-a="key" data-k="${k}" class="${st.key === k ? 'on' : ''}" style="${st.key === k ? '' : 'color:' + v[1]}">${v[0]}</button>`).join('')}</div>`;
  loadBoard(false);
}
function drawBoard(host, b, list, more = 'more') {
  const me = st.me, medal = ['🥇', '🥈', '🥉'], unit = b.unit || '🏆'; if (!host) return;
  if (!list.length) { host.innerHTML = '<div class="ax-note"><b>Ninguém neste ranking ainda</b><br>Jogue uma partida e seja o primeiro!</div>'; return; }
  const top = list[0].pos === 1 && list.length >= 3 ? list.slice(0, 3) : [], rest = top.length ? list.slice(3) : list, order = [1, 0, 2];
  const pod = top.length === 3 ? `<div class="ax-pod">${order.map(i => { const p = top[i]; return `<button class="ax-p g${i + 1}" data-a="player" data-id="${esc(p.id)}"><div class="ax-md">${medal[i]}</div>${avatar(p.name, p.frame, i === 0 ? 42 : 36)}<b ${nameStyle(p.color)}>${esc(p.name)}</b><small>${esc(p.title ? p.title.n : p.tier)}</small><em>${unit} ${p.trophies}</em></button>`; }).join('')}</div>` : '';
  const rows = rest.map(p => `<button class="ax-row ${p.id === me.id ? 'me' : ''}" data-a="player" data-id="${esc(p.id)}"><span class="ax-pos">#${p.pos}</span>${avatar(p.name, p.frame)}<span class="ax-nm"><b ${nameStyle(p.color)}>${esc(p.name)}</b><small><span style="color:${css(p.tc)}">${esc(p.tier)}</span>${p.title ? ' · ' + esc(p.title.n) : ''} · ${esc(p.region)}</small></span><span class="ax-tr2">${unit} ${p.trophies}<small>Nv ${p.level}</small></span></button>`).join('');
  const mp = b.me, canMore = st.off < Math.min(b.total, b.size) && b.size > 100;
  const pin = `<div class="ax-pin"><div class="ax-row me"><span class="ax-pos">${mp.pos ? '#' + mp.pos : '—'}</span>${avatar(me.name, me.equipped.frame ? me.cosmetics.find(c => c.k === 'frame' && c.id === me.equipped.frame) : null)}<span class="ax-nm"><b>${esc(me.name)} (você)</b><small>${mp.pos ? (mp.inTop ? 'Dentro do Top ' + b.size : `Fora do Top ${b.size} · Top ${mp.pct}%`) : 'Jogue uma partida para entrar'} · ${b.total} jogadores</small></span><span class="ax-tr2">${unit} ${mp.trophies}</span></div></div>`;
  host.innerHTML = pod + rows + (canMore ? `<button class="ax-more" data-a="${more}">CARREGAR MAIS</button>` : `<div class="ax-note">${st.off >= b.size && b.size > 100 ? `Fim do Top ${b.size}` : 'Fim da lista'}</div>`) + pin;
}
async function openPlayer(id) {
  const p = await net.publicPlayer(id); if (!p) { toast('Jogador não encontrado'); return; }
  const s = p.stats;
  const sh = sheet(`<button class="ax-x" data-x="1">✕</button><div class="ax-ban" style="background:${p.banner ? css(p.banner.c) : 'linear-gradient(120deg,#0a1a38,#14305e)'}">${avatar(p.name, p.frame, 54)}<div style="min-width:0"><div style="font:900 20px BigShoulders,Outfit;${p.color ? 'color:' + css(p.color.c) : ''}">${esc(p.name)}</div><div style="font-size:11px">${p.title ? `<span ${nameStyle(p.title)}>${esc(p.title.n)}</span> · ` : ''}Nv ${p.level} · ${esc(p.regionName)}${p.club ? ' · 🛡️ ' + esc(p.club.name) : ''}</div><div style="font-size:12px;color:${css(p.tier.color)};font-weight:900">${esc(p.tier.label)} · 🏆 ${p.trophies}</div></div></div>
  <div class="ax-chips" style="margin-bottom:7px"><span class="ax-chip">🌍 ${p.pos.global ? '#' + p.pos.global : '—'}</span><span class="ax-chip">📍 ${p.pos.region ? '#' + p.pos.region : '—'}</span><span class="ax-chip">Recorde 🏆 ${p.peakAll}</span>${p.ranked ? `<span class="ax-chip" style="color:${css(p.ranked.color)}">⚔️ ${esc(p.ranked.label)} · ${p.ranked.rp} RP</span>` : ''}</div>
  <div class="ax-stats"><div><b>${s.matches}</b><small>PARTIDAS</small></div><div><b>${s.wins}</b><small>VITÓRIAS</small></div><div><b>${Math.round(s.winRate * 100)}%</b><small>TAXA VIT.</small></div><div><b>${s.kpm}</b><small>ABATES/PART.</small></div></div>
  <div class="ax-2c"><div><div class="ax-h"><b>ÚLTIMAS PARTIDAS</b><small>média #${s.avgPlace ?? '—'}</small></div><div class="ax-form">${formDots(p.recent.map(x => x.pl))}</div>
  <div class="ax-h" style="margin-top:8px"><b>MAESTRIA</b></div><div class="ax-badges">${p.mastery.map(m => `<span class="ax-it" style="color:${CH[m.char][1]}">${CH[m.char][0]} Nv ${m.level} · 🏆 ${m.trophies}</span>`).join('')}</div></div>
  <div>${p.badges.length ? `<div class="ax-h"><b>EMBLEMAS</b></div><div class="ax-badges">${p.badges.map(b => `<span class="ax-it r-${esc(b.r)}">${esc(b.n)}</span>`).join('')}</div>` : ''}${p.seasonsLog.length ? `<div class="ax-h" style="margin-top:8px"><b>TEMPORADAS</b></div>${p.seasonsLog.slice(0, 3).map(l => `<div class="ax-hi" style="grid-template-columns:1fr auto"><span><b>Temporada ${l.s}</b><br><small>${esc(l.tier)}${l.gpos && l.gpos <= 1000 ? ' · Top ' + l.gpos : ''}</small></span><span class="ax-d">🏆 ${l.peak}</span></div>`).join('')}` : ''}</div></div>
  ${p.id !== st.me.id ? `<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="ax-btn r" data-a="report" data-id="${esc(p.id)}" data-n="${esc(p.name)}">🚩 DENUNCIAR</button>${p.club ? `<button class="ax-btn s" data-a="viewclub" data-tag="${esc(p.club.tag)}">VER CLUBE</button>` : ''}</div>` : ''}`);
  sh.addEventListener('click', e => { const r = e.target.closest('[data-a=report]'); if (r) import('./moderation_ui.js').then(m => m.reportDialog(net, { id: r.dataset.id, name: r.dataset.n })); const c = e.target.closest('[data-a=viewclub]'); if (c) { sh.remove(); window.__clubOpen = c.dataset.tag; window.openScreen('club'); } });
}

/* ---------- RANQUEADA ---------- */
async function tRanked() {
  const body = ui.body(); body.innerHTML = '<div class="ax-note">Carregando…</div>'; const r = await call('ranked'); if (!r) return; st.rk = r;
  const seg = `<div class="ax-seg">${[['me', '⚔️ MEU RANK'], ['global', '🌍 TOP 1000'], ['region', '📍 TOP REGIÃO']].map(([k, l]) => `<button data-a="rscope" data-s="${k}" class="${st.rscope === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (st.rscope !== 'me') { body.innerHTML = seg + '<div id="axList"><div class="ax-note">Carregando…</div></div>'; const b = await call('board', { scope: 'ranked', key: st.rscope === 'region' ? st.me.region : '', off: 0, lim: 50 }); if (b) { st.board = b; st.entries = b.entries; st.off = b.entries.length; drawBoard($('#axList'), b, b.entries, 'rmore'); } return; }
  const t = r.tier;
  const hero = `<div class="ax-panel" style="--tc:${css(t.color)};margin-bottom:8px"><div class="ax-hero" style="grid-template-columns:70px 1fr">${badge(t, 'rb')}<div><div class="ax-tier" style="color:${css(t.color)};font-size:26px">${esc(t.label)}</div><div class="ax-tr" style="font-size:15px">${r.rp} RP <em>· recorde ${r.peak}</em></div><div class="ax-bar" style="--tc:${css(t.color)}"><i style="width:${Math.round(t.progress * 100)}%"></i></div><div class="ax-nx">${t.next ? `faltam ${t.next - r.rp} RP para o próximo rank` : 'Rank máximo!'} · reset da temporada: ${r.season.resetTo} RP</div></div></div>
    <div class="ax-chips" style="margin-top:7px"><span class="ax-chip">🌍 ${r.pos.global ? '#' + r.pos.global : '—'}</span><span class="ax-chip">📍 ${st.me.region} ${r.pos.region ? '#' + r.pos.region : '—'}</span><span class="ax-chip">${r.matches} partidas</span><span class="ax-chip">${r.wins} vitórias</span><span class="ax-chip">${r.top3} Top 3</span>${r.streak >= 2 ? `<span class="ax-chip">🔥 ${r.streak}</span>` : ''}</div></div>`;
  const play = r.unlocked ? `<div class="ax-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-color:#ffd34d"><div><h4>Partida Ranqueada</h4><p>Só valem Pontos Ranqueados (RP). Fila separada, adversários do seu nível. Temporada ${r.season.n}.</p></div><button class="ax-btn y" data-a="playranked" style="padding:11px 18px;font-size:16px">JOGAR</button></div>`
    : `<div class="ax-card" style="border-color:#ff6b81"><h4>🔒 Ranqueada bloqueada</h4><p>Alcance <b>${r.need} 🏆</b> na Batalha para desbloquear (você tem ${st.me.trophies}). Jogue a Batalha normal para treinar.</p></div>`;
  const rules = `<div class="ax-card"><h4>Como funciona</h4><p>• Ganha RP pela colocação e abates; perde RP do 9º lugar para baixo.<br>• Quanto mais alto o rank, menos RP você ganha e mais perde.<br>• <b>Escudo de Troféus</b> e boosts <b>não</b> valem na Ranqueada (competição justa).<br>• Fim da temporada: reset parcial e prêmios exclusivos pelo maior rank.</p></div>`;
  const ladder = `<div class="ax-h"><b>RANKS E PRÊMIOS DA TEMPORADA</b></div><div class="ax-track">${r.ladder.map(l => `<div class="ax-step ${r.tier.index === l.index ? 'ok' : r.peakIndex >= l.index ? 'done' : ''}" style="border-color:${css(l.color)}"><div class="n" style="color:${css(l.color)}">${esc(l.name)}</div><small>${l.min} RP</small><div class="ax-rw">${l.rewards.map(rw).join('')}</div></div>`).join('')}</div>`;
  const hist = r.recent.length ? `<div class="ax-h"><b>ÚLTIMAS RANQUEADAS</b></div>${r.recent.map(x => `<div class="ax-hi"><span class="ax-pl ${x.pl === 1 ? 'w' : x.pl <= 3 ? 't' : ''}">#${x.pl}</span><span><b style="font-size:12px">${x.pl === 1 ? 'Vitória' : 'Colocação #' + x.pl}</b><br><small>${x.k} abates · ${ago(x.t)} atrás</small></span><span></span><span class="ax-d ${x.d >= 0 ? 'up' : 'dn'}">${x.d >= 0 ? '+' : ''}${x.d} RP<small>${x.rp} RP</small></span></div>`).join('')}` : '';
  body.innerHTML = seg + hero + play + rules + ladder + hist;
}

/* ---------- MISSÕES ---------- */
async function tMis() {
  ui.body().innerHTML = '<div class="ax-note">Carregando…</div>'; const m = await call('missions'); if (!m) return; st.mis = m;
  const rr = st.me.items.find(i => i.id === 'reroll');
  const col = (title, sub, list, scope) => `<div><div class="ax-h"><b>${title}</b><small>${sub}</small></div>` + list.map((x, i) => `<div class="ax-card"><div class="ax-ms"><span class="t">${esc(x.text)}</span>${x.claimed ? '<button class="ax-btn" disabled>✓</button>' : x.done ? `<button class="ax-btn g" data-a="claimM" data-id="${x.id}">PEGAR</button>` : (scope === 'd' && rr ? `<button class="ax-btn s" data-a="reroll" data-i="${i}" title="Trocar missão">🔄 ${rr.q}</button>` : '<span></span>')}<div class="ax-prog"><i style="width:${Math.min(100, x.v / x.n * 100)}%"></i></div><div class="ax-pt">${x.v} / ${x.n}</div><div class="ax-rw">${x.rewards.map(rw).join('')}</div></div></div>`).join('') + '</div>';
  ui.body().innerHTML = `<div class="ax-cols">${col('DIÁRIAS', 'renovam em ' + left(m.resets.daily - Date.now()), m.daily, 'd')}${col('SEMANAIS', 'renovam em ' + left(m.resets.weekly - Date.now()), m.weekly, 'w')}${col('LENDÁRIOS', 'temporada · ' + left(m.resets.season - Date.now()), m.season, 's')}</div><div class="ax-note">Desafios lendários dão itens exclusivos da temporada ⏳ que nunca mais voltam.</div>`;
}

/* ---------- ESTRADA ---------- */
function tRoad() {
  const m = st.me;
  ui.body().innerHTML = `<div class="ax-card"><h4>Estrada de Troféus</h4><p>Marcos do seu <b>recorde de troféus</b> (🏆 ${m.peakAll}). Cada marco rende prêmios uma única vez e não se perde no reset da temporada.</p></div><div class="ax-track">${m.road.map(r => `<div class="ax-step ${r.claimed ? 'done' : r.reached ? 'ok' : ''}"><div class="n">🏆 ${r.at}</div><div class="ax-rw">${r.rewards.map(rw).join('')}</div>${r.claimed ? '<button class="ax-btn" disabled>✓</button>' : r.reached ? `<button class="ax-btn g" data-a="claimR" data-at="${r.at}">PEGAR</button>` : `<small style="opacity:.7">faltam ${r.at - m.peakAll}</small>`}</div>`).join('')}</div>`;
}

/* ---------- MAESTRIA ---------- */
function tMas() {
  const m = st.me, tok = (m.items.find(i => i.id === 'mastery_token') || {}).q || 0;
  ui.body().innerHTML = `<div class="ax-card"><h4>Maestria de personagem</h4><p>Cada personagem tem nível e ranking próprios. Jogue com ele para liberar <b>itens úteis</b> e cosméticos exclusivos. Você tem 🎖️ ${tok} ficha(s) de maestria.</p></div><div class="ax-cols">` + m.mastery.map(c => `<div class="ax-card ax-mas" style="--c:${css(c.color)}"><h4><span>${esc(c.name)}</span><span class="ax-lv">Nv ${c.level}${c.level >= c.max ? ' MÁX' : ''}</span></h4><div class="ax-prog"><i style="width:${c.next ? c.xp / c.next * 100 : 100}%"></i></div><div class="ax-pt" style="margin:3px 0 6px">${c.next ? `${c.xp} / ${c.next} XP` : 'Nível máximo'} · 🏆 ${c.trophies}<br>${c.matches} partidas · ${c.wins} vitórias · ${c.kills} abates</div>${c.nextReward ? `<div class="ax-rw"><small style="opacity:.7;width:100%">Nv ${c.nextReward.level} libera:</small>${c.nextReward.rewards.map(rw).join('')}</div>` : ''}${tok ? `<button class="ax-btn y" style="margin-top:8px" data-a="token" data-c="${c.char}">USAR FICHA (+250)</button>` : ''}</div>`).join('') + '</div>';
}

/* ---------- HISTÓRICO ---------- */
async function tHist() {
  ui.body().innerHTML = '<div class="ax-note">Carregando…</div>'; const h = await call('history', { lim: 50 }); if (!h) return; const s = h.stats;
  ui.body().innerHTML = `<div class="ax-stats"><div><b>${s.matches}</b><small>PARTIDAS</small></div><div><b>${s.wins}</b><small>VITÓRIAS</small></div><div><b>${Math.round(s.winRate * 100)}%</b><small>TAXA VIT.</small></div><div><b>${s.kpm}</b><small>ABATES/PART.</small></div></div>
  <div class="ax-card"><div class="ax-ms"><span class="t">Forma recente</span><span style="font-size:10px;opacity:.7">média #${s.avgPlace ?? '—'} · melhor #${s.best ?? '—'} · 🔥 ${st.me.bestStreak} seq.</span></div><div class="ax-form">${formDots(s.form)}</div></div>
  <div class="ax-h"><b>ÚLTIMAS PARTIDAS</b><small>${h.total} salvas · replays ficam 7 dias</small></div>` + (h.matches.length ? h.matches.map(x => `<div class="ax-hi"><span class="ax-pl ${x.pl === 1 ? 'w' : x.pl <= 3 ? 't' : ''}">#${x.pl}</span><span><b style="font-size:12px">${x.rk ? '⚔️ ' : ''}${x.pl === 1 ? 'Vitória' : 'Colocação #' + x.pl}</b> <small style="color:${CH[x.ch] ? CH[x.ch][1] : '#fff'}">${CH[x.ch] ? CH[x.ch][0] : ''}</small><br><small>${x.k} abates · +${x.xp} XP · ${ago(x.t)} atrás${x.h > 1 ? ' · ' + x.h + ' jogadores reais' : ''}${x.b ? ' · ' + [x.b.streak ? '🔥+' + x.b.streak : '', x.b.tpBoost ? '🏆boost +' + x.b.tpBoost : '', x.b.shield ? '🛡️' + x.b.shield : '', x.b.xpBoost ? '⚡XP' : '', x.b.golden ? '⏰+' + x.b.golden : ''].filter(Boolean).join(' ') : ''}</small></span>${x.rep ? `<button class="ax-btn s" data-a="replay" data-id="${esc(x.rep)}">▶ REPLAY</button>` : '<span></span>'}<span class="ax-d ${x.d >= 0 ? 'up' : 'dn'}">${x.d >= 0 ? '+' : ''}${x.d}<small>${x.rk ? 'RP ' + x.tr : '🏆 ' + x.tr}</small></span></div>`).join('') : '<div class="ax-note">Nenhuma partida registrada ainda. Jogue uma Batalha!</div>');
}

/* ---------- PRÊMIOS ---------- */
function tPrize() {
  const m = st.me, usable = ['xp_boost', 'tp_boost', 'shield', 'mastery_token'];
  const mail = m.mail.length ? `<div class="ax-h"><b>CAIXA DE PRÊMIOS</b><small>${m.mail.length}</small></div>` + m.mail.map(x => `<div class="ax-card" style="border-color:#ffd34d"><h4>${esc(x.ti)}</h4><p>${esc(x.d)}</p><div class="ax-rw" style="margin:6px 0">${x.items.map(rw).join('')}</div><button class="ax-btn y" data-a="claimMail" data-id="${esc(x.id)}">PEGAR TUDO</button></div>`).join('') : '';
  const items = `<div class="ax-h"><b>ITENS ÚTEIS</b><small>ganhos jogando</small></div>` + (m.items.length ? m.items.map(i => `<div class="ax-card"><div class="ax-ms"><span class="t">${i.ic} ${esc(i.n)} ×${i.q}</span>${usable.includes(i.id) ? `<button class="ax-btn" data-a="use" data-id="${i.id}">USAR</button>` : '<span style="font-size:10px;opacity:.7">use em Missões</span>'}<div class="ax-pt">${esc(i.d)}</div></div></div>`).join('') : '<div class="ax-note">Sem itens ainda. Complete missões e suba na Estrada!</div>');
  const kinds = ['title', 'frame', 'banner', 'color'], SLOT = { title: 'Título', frame: 'Moldura', banner: 'Banner', color: 'Cor do nome' };
  const cos = `<div class="ax-h"><b>COSMÉTICOS</b><small>aparecem no ranking e no perfil</small></div>` + (m.cosmetics.length ? kinds.map(k => { const l = m.cosmetics.filter(c => c.k === k); if (!l.length) return ''; return `<div class="ax-card"><h4>${SLOT[k]}</h4><div class="ax-eq"><button data-a="equip" data-k="${k}" data-id="" class="${!m.equipped[k] ? 'on' : ''}">Nenhum</button>${l.map(c => `<button data-a="equip" data-k="${k}" data-id="${esc(c.id)}" class="r-${esc(c.r)} ${m.equipped[k] === c.id ? 'on' : ''}">${esc(c.n)}${c.ltd ? ' ⏳' : ''}</button>`).join('')}</div></div>`; }).join('') : '<div class="ax-note">Títulos, molduras, banners e cores aparecem aqui.</div>');
  const reg = `<div class="ax-h"><b>REGIÃO</b><small>${m.regionLocked ? 'já trocada nesta temporada' : '1 troca por temporada'}</small></div><div class="ax-card"><p>Seu ranking regional: <b>${esc(m.regionName)}</b>. Detectada automaticamente.</p><div class="ax-eq">${Object.entries(REG).map(([k, v]) => `<button data-a="region" data-k="${k}" class="${m.region === k ? 'on' : ''}">${v}</button>`).join('')}</div></div>`;
  const acc = `<div class="ax-h"><b>CONTA</b></div><div class="ax-card"><div class="ax-ms"><span class="t">🛡️ Punições, avisos e apelos</span><button class="ax-btn s" data-a="account">ABRIR</button></div></div>`;
  const log = m.seasonsLog.length ? `<div class="ax-h"><b>SUAS TEMPORADAS</b></div>` + m.seasonsLog.map(l => `<div class="ax-hi" style="grid-template-columns:1fr auto"><span><b>Temporada ${l.s}</b><br><small>${esc(l.tier)}${l.gpos && l.gpos <= 1000 ? ' · Top ' + l.gpos + ' global' : ''}${l.rpos && l.rpos <= 1000 ? ' · Top ' + l.rpos + ' ' + esc(l.region) : ''}</small></span><span class="ax-d">🏆 ${l.peak}</span></div>`).join('') : '';
  ui.body().innerHTML = `<div class="ax-2c"><div>${mail}${items}</div><div>${cos}${reg}${acc}${log}</div></div>`;
}

/* ---------- eventos ---------- */
async function onClick(e) {
  const nb = e.target.closest('[data-ax]');
  if (nb) { if (nb.dataset.ax === 'back') return goBack(root); if (nb.dataset.ax === 'tab') return show(nb.dataset.t); }
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'retry') return openArena(st.tab || 'rank');
  if (a === 'scope') { st.scope = b.dataset.s; if (st.scope === 'region') st.key = st.me.region; else if (st.scope === 'char') st.key = st.me.char && CH[st.me.char] ? st.me.char : 'nexus'; return tRank(); }
  if (a === 'key') { st.key = b.dataset.k; return tRank(); }
  if (a === 'more') { b.textContent = 'Carregando…'; return loadBoard(true); }
  if (a === 'rscope') { st.rscope = b.dataset.s; return tRanked(); }
  if (a === 'rmore') { b.textContent = 'Carregando…'; const bd = await call('board', { scope: 'ranked', key: st.rscope === 'region' ? st.me.region : '', off: st.off, lim: 50 }); if (bd) { st.entries = st.entries.concat(bd.entries); st.off += bd.entries.length; drawBoard($('#axList'), bd, st.entries, 'rmore'); } return; }
  if (a === 'player') return openPlayer(b.dataset.id);
  if (a === 'playranked') { if (window.startRanked) window.startRanked(); return; }
  if (a === 'replay') { const m = await import('./replay_ui.js'); return m.openReplay(net, b.dataset.id); }
  if (a === 'account') return import('./moderation_ui.js').then(m => m.accountStatus(net));
  const act = async (path, body, ok, again) => { b.disabled = true; const r = await call(path, body); b.disabled = false; if (r) { if (r.me) { st.me = r.me; drawTop(); drawSide(); } const g = gotText(r.got); toast(ok ? ok + (g ? ': ' + g : '') : g || 'Pronto'); if (r.unlocked && r.unlocked.length) toast('Nível de maestria! ' + r.unlocked.map(u => gotText(u.got)).join(' · ')); again && again(); } return r; };
  if (a === 'claimM') { const id = b.dataset.id, xp = id[0] === 'd' ? 40 : id[0] === 'w' ? 150 : 500; return act('claim', { kind: 'mission', id }, `Missão resgatada · +${xp} XP do Passe`, tMis).then(ok => { if (ok && window.cyberAddPassXP) window.cyberAddPassXP(xp); }); }
  if (a === 'claimR') return act('claim', { kind: 'road', id: +b.dataset.at }, 'Marco resgatado', tRoad);
  if (a === 'claimMail') return act('claim', { kind: 'mail', id: b.dataset.id }, 'Recompensas recebidas', tPrize);
  if (a === 'reroll') return act('use', { id: 'reroll', slot: +b.dataset.i }, 'Missão trocada', tMis);
  if (a === 'token') return act('use', { id: 'mastery_token', char: b.dataset.c }, '+250 de maestria', tMas);
  if (a === 'use') { if (b.dataset.id === 'mastery_token') { show('mas'); toast('Escolha o personagem para usar a ficha'); return; } return act('use', { id: b.dataset.id }, 'Item ativado', tPrize); }
  if (a === 'equip') { const r = await call('equip', { k: b.dataset.k, id: b.dataset.id }); if (r) { st.me = r; drawTop(); drawSide(); tPrize(); } return; }
  if (a === 'region') { if (b.dataset.k === st.me.region) return; if (!confirm('Trocar de região? Você só pode trocar 1 vez por temporada.')) return; const r = await call('region', { region: b.dataset.k }); if (r) { st.me = r; st.key = r.region; drawTop(); drawSide(); tPrize(); toast('Região alterada'); } return; }
}

/* ---------- extras na tela de resultado da partida ---------- */
export function resultExtras(res) {
  const out = []; if (!res) return null; const b = res.bonus || {};
  if (b.streak) out.push(`🔥 Sequência +${b.streak}`); if (b.tpBoost) out.push(`🏆 Boost +${b.tpBoost}`); if (b.shield) out.push(`🛡️ Escudo salvou ${b.shield} 🏆`); if (b.xpBoost) out.push(`⚡ XP +${b.xpBoost}`);
  if (res.mastery) out.push(`🎖️ ${(CH[res.mastery.char] || [''])[0]} +${res.mastery.gained} maestria`);
  return { tags: out, tier: res.tierUp, mastery: res.mastery, missions: res.missionsReady };
}
