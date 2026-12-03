/* CyberArena · CLUBE: tela cheia (paisagem). Explorar/criar, chat, membros e cargos, metas semanais, top clubes e configurações. */
import { esc, left, ago, gotText, toast, sheet, avatar, shell, goBack } from './arena_kit.js';

const ICONS = ['🛡️', '⚔️', '🐉', '🦅', '🐺', '🦁', '🔥', '⚡', '💀', '👑', '🚀', '🌙', '☠️', '🎯', '🧬', '🤖', '🐍', '🦂', '🦈', '🐻', '🦊', '🌟', '💎', '🏆'];
const COLORS = [['#38f2ff', '#0b5fd8'], ['#ff5577', '#8d1230'], ['#ffd34d', '#b86b00'], ['#7cff9a', '#0f7a35'], ['#c06bff', '#4a1a8a'], ['#ff9d3d', '#a13a00'], ['#ff2bd6', '#6a0a5a'], ['#9fb4c8', '#324a66'], ['#52e0d0', '#0a6d62'], ['#ff7a1a', '#7a1f00'], ['#4db8ff', '#10337a'], ['#e8f1ff', '#4a5a7a']];
const TYPE = { open: 'Aberto', invite: 'Por convite', closed: 'Fechado' };
const ROLE_ICON = { pres: '👑', vice: '⭐', senior: '🔰', member: '' };
const GOAL_ITEMS = { mastery_token: '🎖️ Ficha de Maestria', xp_boost: '⚡ Boost de XP', tp_boost: '🏆 Boost de Troféus', shield: '🛡️ Escudo', reroll: '🔄 Troca de Missão' };

let root, net, ui, st = {}, timer = null;
const $ = q => root.querySelector(q);
const call = async (p, b) => { try { if (!net.online) return null; return await net.post(p, b || {}); } catch (e) { if (!e.status) net.online = false; toast(e.message || 'Erro'); return null; } };
const badge = (b, s = 46) => { const c = COLORS[b.c] || COLORS[0]; return `<span class="cl-badge" style="--s:${s}px;background:linear-gradient(145deg,${c[0]},${c[1]})">${ICONS[b.i] || '🛡️'}</span>`; };
const style = () => { if (document.getElementById('clStyle')) return; const e = document.createElement('style'); e.id = 'clStyle'; e.textContent = `.cl-badge{width:var(--s);height:var(--s);flex:none;display:grid;place-items:center;border-radius:calc(var(--s)*.28);font-size:calc(var(--s)*.55);border:2px solid rgba(255,255,255,.6);box-shadow:0 3px 8px rgba(0,0,0,.45)}
.cl-pick{display:grid;grid-template-columns:repeat(12,1fr);gap:4px;margin-top:5px}.cl-pick button{aspect-ratio:1;border:2px solid transparent;border-radius:8px;background:rgba(255,255,255,.07);font-size:15px;cursor:pointer;padding:0}.cl-pick button.on{border-color:#ffd34d;background:rgba(255,211,77,.18)}.cl-pick.c button{background:var(--g)}
.ax .cl-in{width:100%;background:#0d1530;border:1px solid rgba(255,255,255,.2);border-radius:9px;padding:7px 9px;color:#fff;font:inherit;font-size:12px;margin-top:3px}
.cl-chat{display:flex;flex-direction:column;height:100%}.cl-msgs{flex:1;min-height:0;overflow-y:auto;padding:4px 2px}.cl-msg{margin:0 0 5px;padding:5px 9px;border-radius:10px;background:rgba(255,255,255,.06);font-size:12px;line-height:1.3;max-width:88%}.cl-msg b{font-size:11px}.cl-msg small{opacity:.55;font-size:9px;margin-left:5px}.cl-msg.me{background:rgba(56,242,255,.16);margin-left:auto}.cl-msg.sys{background:none;text-align:center;max-width:100%;opacity:.65;font-size:10.5px;font-style:italic}
.cl-send{display:flex;gap:6px;padding-top:6px}.cl-send input{flex:1}` ; document.head.appendChild(e); };

export async function openClub() {
  root = document.getElementById('clubRoot'); if (!root) return; net = window.caNet; style();
  if (!net) { root.innerHTML = '<div class="ax-note">Carregando…</div>'; return; }
  if (!root.dataset.bound) { root.dataset.bound = '1'; root.addEventListener('click', onClick); root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'clMsg') send(); if (e.key === 'Enter' && e.target.id === 'clQ') search(); }); }
  clearInterval(timer); const open = window.__clubOpen; window.__clubOpen = '';
  st = { tab: 'my', since: 0, msgs: [], pick: { i: 0, c: 0 }, topScope: 'all', q: '' };
  root.innerHTML = '<div class="ax"><div class="ax-note" style="grid-column:1/3;align-self:center">Carregando clube…</div></div>';
  const me = await call('club/me'); if (!me) { root.innerHTML = '<div class="ax"><div class="ax-top"><button class="ax-back" data-ax="back">VOLTAR</button></div><div class="ax-note" style="grid-column:1/3"><b>Clube indisponível</b><br>Sem conexão com o servidor.<br><br><button class="ax-btn" data-a="retry">TENTAR DE NOVO</button></div></div>'; return; }
  st.me = me; build(); show(open ? 'explore' : 'my'); if (open) viewClub(open);
}
const tabsOf = () => st.me.club ? [['my', '🛡️', 'CLUBE'], ['chat', '💬', 'CHAT'], ['members', '👥', 'MEMBROS', st.me.club.requests && st.me.club.requests.length], ['goals', '🎯', 'METAS'], ['top', '🏆', 'TOP'], ['explore', '🔎', 'BUSCAR'], ...(st.me.club.me && st.me.club.me.perms.edit ? [['cfg', '⚙️', 'AJUSTES']] : [])] : [['my', '🛡️', 'CLUBE'], ['explore', '🔎', 'BUSCAR'], ['create', '➕', 'CRIAR'], ['top', '🏆', 'TOP']];
function build() { ui = shell(root, { title: 'CLUBE', sub: st.me.club ? `#${st.me.club.tag} · ${st.me.club.name}` : 'Encontre ou crie seu clube', tabs: tabsOf(), active: st.tab, solo: !st.me.club }); }
async function refresh() { const me = await call('club/me'); if (me) { st.me = me; build(); show(st.tab, true); } }
function show(tab, keep) {
  clearInterval(timer); const bd0 = ui.body(); if (bd0) bd0.style.overflow = ''; if (!tabsOf().some(t => t[0] === tab)) tab = 'my'; st.tab = tab; ui.tabs(tabsOf(), tab); if (!keep) ui.scroll();
  if (st.me.club) drawSide();
  ({ my: tMy, chat: tChat, members: tMembers, goals: tGoals, top: tTop, explore: tExplore, create: tCreate, cfg: tCfg })[tab]();
}

/* ---------- lateral do clube ---------- */
function drawSide() {
  const c = st.me.club, side = ui.side(); if (!side) return;
  side.innerHTML = `<div class="ax-panel" style="text-align:center">${badge(c.badge, 62)}<div style="font:900 20px BigShoulders,Outfit;margin-top:6px;letter-spacing:.04em">${esc(c.name)}</div><div style="font-size:11px;color:#7fe7ff;font-weight:800">#${esc(c.tag)}</div>
    <div class="ax-chips" style="justify-content:center;margin-top:7px"><span class="ax-chip">🏆 ${c.trophies}</span><span class="ax-chip">👥 ${c.members}/${c.max}</span><span class="ax-chip">📍 ${esc(c.region)}</span><span class="ax-chip">${TYPE[c.type]}${c.req ? ' · ' + c.req + '🏆' : ''}</span></div>
    ${c.desc ? `<p style="font-size:11px;opacity:.8;margin:8px 0 0;line-height:1.35">${esc(c.desc)}</p>` : ''}
    <div style="margin-top:8px;font-size:11px">Seu cargo: <b>${esc(c.me.roleName)}</b></div></div>
    <button class="ax-btn r" data-a="leave">SAIR DO CLUBE</button>`;
}

/* ---------- meu clube / visão geral ---------- */
function tMy() {
  const b = ui.body(), me = st.me;
  if (me.club) {
    const c = me.club, wk = c.goals, nextGoal = wk.goals.find(g => !g.done);
    b.innerHTML = `<div class="ax-2c"><div><div class="ax-h"><b>META DA SEMANA</b><small>reinicia em ${left(wk.resetsAt - Date.now())}</small></div>${goalsHtml(wk, true)}</div>
      <div><div class="ax-h"><b>MEMBROS EM DESTAQUE</b><small>vitórias na semana</small></div>${c.memberList.slice().sort((a, b2) => b2.week - a.week).slice(0, 5).map(m => `<div class="ax-hi" style="grid-template-columns:30px 1fr auto"><span>${avatar(m.name, null, 28)}</span><span><b style="font-size:12px">${ROLE_ICON[m.role]} ${esc(m.name)}</b><br><small>${esc(m.roleName)} · 🏆 ${m.trophies}</small></span><span class="ax-d">${m.week}<small>vitórias</small></span></div>`).join('')}</div></div>`;
    return;
  }
  b.innerHTML = `<div class="ax-note" style="padding:24px"><div style="font-size:44px">🛡️</div><b style="font-size:16px">Você ainda não tem clube</b><br>Entre em um clube para conversar, completar metas semanais com prêmios e subir no ranking de clubes.<br><br><button class="ax-btn y" data-a="gotab" data-t="explore" style="padding:10px 18px">BUSCAR CLUBES</button> <button class="ax-btn" data-a="gotab" data-t="create" style="padding:10px 18px">CRIAR CLUBE</button>
    ${me.cooldown ? `<p style="margin-top:10px;font-size:11px">Você poderá entrar em outro clube em ${left(me.cooldown)}.</p>` : ''}
    ${me.reqPending.length ? `<p style="margin-top:10px;font-size:11px">Pedidos pendentes: ${me.reqPending.map(c => esc(c.name)).join(', ')} <button class="ax-btn s" data-a="cancelreq">CANCELAR</button></p>` : ''}</div>`;
}
function goalsHtml(g, compact) {
  return `<div class="ax-card"><div class="ax-ms"><span class="t">🏆 ${g.wins} vitórias do clube · ${g.matches} partidas · ${g.kills} abates</span><span></span><div class="ax-pt">Você: ${g.me.m} partidas, ${g.me.w} vitórias (precisa de ${g.minMatches}+ partidas para pegar prêmios)</div></div></div>` +
    g.goals.map(x => `<div class="ax-card" style="${x.done ? 'border-color:#7cff9a' : ''}"><div class="ax-ms"><span class="t">${esc(x.name)} · ${x.need} vitórias</span>${x.claimed ? '<button class="ax-btn" disabled>✓</button>' : x.done ? `<button class="ax-btn g" data-a="claimgoal" data-id="${x.id}">PEGAR</button>` : '<span></span>'}<div class="ax-prog"><i style="width:${Math.min(100, g.wins / x.need * 100)}%"></i></div><div class="ax-pt">${Math.min(g.wins, x.need)} / ${x.need}</div><div class="ax-rw">${x.rewards.map(r => `<span class="ax-it">${GOAL_ITEMS[r.id] || r.id}${r.q > 1 ? ' ×' + r.q : ''}</span>`).join('')}</div></div></div>`).join('');
}
function tGoals() { const g = st.me.club.goals; ui.body().innerHTML = `<div class="ax-h"><b>METAS SEMANAIS DO CLUBE</b><small>reiniciam em ${left(g.resetsAt - Date.now())}</small></div><p style="font-size:11px;opacity:.8;margin:0 0 8px">Todo o clube joga junto: cada vitória de qualquer membro conta. As metas crescem com o número de membros.</p>${goalsHtml(g)}`; }

/* ---------- chat ---------- */
async function tChat() {
  ui.body().innerHTML = `<div class="cl-chat"><div class="cl-msgs" id="clMsgs"><div class="ax-note">Carregando…</div></div><div class="cl-send"><input class="cl-in" id="clMsg" maxlength="160" placeholder="Mensagem para o clube…" autocomplete="off" style="margin:0"><button class="ax-btn" data-a="sendmsg">ENVIAR</button></div></div>`;
  ui.body().style.overflow = 'hidden'; st.since = 0; st.msgs = []; await poll(true); timer = setInterval(() => poll(false), 3000);
}
async function poll(first) {
  if (st.tab !== 'chat') return; const r = await call('club/messages', { since: st.since }); if (!r) return; if (r.msgs.length) { st.msgs = st.msgs.concat(r.msgs).slice(-100); st.since = r.last; draw(true); } else if (first) draw(false);
  function draw(scroll) {
    const host = $('#clMsgs'); if (!host) return; const meSid = st.me.club.memberList.find(m => m.name === (window.caNet?.id?.name))?.id;
    host.innerHTML = st.msgs.length ? st.msgs.map(m => m.sys ? `<div class="cl-msg sys">${esc(m.text)}</div>` : `<div class="cl-msg ${m.from === myId() ? 'me' : ''}"><b>${ROLE_ICON[m.role] || ''} ${esc(m.name)}</b><small>${new Date(m.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small><br>${esc(m.text)}</div>`).join('') : '<div class="ax-note">Nenhuma mensagem ainda. Diga oi! 👋</div>';
    if (scroll) host.scrollTop = host.scrollHeight;
  }
}
const myId = () => String(window.caNet?.id?.playerId || '').slice(0, 8);
async function send() { const i = $('#clMsg'); if (!i || !i.value.trim()) return; const text = i.value; i.value = ''; const r = await call('club/chat', { text }); if (r) { await poll(false); } }

/* ---------- membros ---------- */
function tMembers() {
  const c = st.me.club, canAccept = c.me.perms.accept;
  const reqs = canAccept && c.requests && c.requests.length ? `<div class="ax-h"><b>PEDIDOS DE ENTRADA</b><small>${c.requests.length}</small></div>` + c.requests.map(r => `<div class="ax-hi" style="grid-template-columns:30px 1fr auto auto"><span>${avatar(r.name, null, 28)}</span><span><b style="font-size:12px">${esc(r.name)}</b><br><small>🏆 ${r.trophies} · ${ago(r.t)} atrás</small></span><button class="ax-btn g" data-a="resp" data-id="${esc(r.id)}" data-ok="1">ACEITAR</button><button class="ax-btn s" data-a="resp" data-id="${esc(r.id)}" data-ok="0">✕</button></div>`).join('') : '';
  ui.body().innerHTML = reqs + `<div class="ax-h"><b>MEMBROS</b><small>${c.members}/${c.max}</small></div>` + c.memberList.map(m => `<button class="ax-row" data-a="member" data-id="${esc(m.id)}" style="grid-template-columns:30px 30px 1fr auto"><span class="ax-pos">${ROLE_ICON[m.role]}</span>${avatar(m.name, null, 30)}<span class="ax-nm"><b>${esc(m.name)}${m.id === myId() ? ' (você)' : ''}</b><small>${esc(m.roleName)} · ${esc(m.region)}</small></span><span class="ax-tr2">🏆 ${m.trophies}<small>${m.week} vit. semana</small></span></button>`).join('');
}
function memberSheet(id) {
  const c = st.me.club, m = c.memberList.find(x => x.id === id); if (!m) return; const mr = c.me.role, R = { pres: 3, vice: 2, senior: 1, member: 0 }, self = m.id === myId();
  const can = { kick: !self && R[mr] >= 1 && R[mr] > R[m.role], up: !self && R[mr] >= 2 && m.role !== 'pres' && m.role !== 'vice' && (mr === 'pres' || m.role === 'member'), down: !self && R[mr] >= 2 && (m.role === 'senior' || (m.role === 'vice' && mr === 'pres')), tr: mr === 'pres' && !self };
  const sh = sheet(`<button class="ax-x" data-x="1">✕</button><div class="ax-ban">${avatar(m.name, null, 48)}<div><div style="font:900 20px BigShoulders,Outfit">${esc(m.name)}</div><div style="font-size:11px;opacity:.85">${ROLE_ICON[m.role]} ${esc(m.roleName)} · 🏆 ${m.trophies} · ${esc(m.region)}</div></div></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="ax-btn s" data-s="profile">VER PERFIL</button>${can.up ? '<button class="ax-btn g" data-s="promote">PROMOVER</button>' : ''}${can.down ? '<button class="ax-btn y" data-s="demote">REBAIXAR</button>' : ''}${can.tr ? '<button class="ax-btn y" data-s="transfer">PASSAR LIDERANÇA</button>' : ''}${can.kick ? '<button class="ax-btn r" data-s="kick">EXPULSAR</button>' : ''}${!self ? '<button class="ax-btn s" data-s="report">🚩 DENUNCIAR</button>' : ''}</div>`);
  sh.addEventListener('click', async e => { const b = e.target.closest('[data-s]'); if (!b) return; const s = b.dataset.s;
    if (s === 'profile') { sh.remove(); const p = await net.publicPlayer(id); if (p) toast(`${p.name} · ${p.tier.label} · 🏆 ${p.trophies}`); return; }
    if (s === 'report') { sh.remove(); import('./moderation_ui.js').then(x => x.reportDialog(net, { id, name: m.name })); return; }
    if (s === 'kick' && !confirm(`Expulsar ${m.name}?`)) return; if (s === 'transfer' && !confirm(`Passar a presidência para ${m.name}?`)) return;
    const r = await call('club/' + s, { id }); if (r) { sh.remove(); toast('Pronto'); refresh(); } });
}

/* ---------- top clubes ---------- */
async function tTop() {
  ui.body().innerHTML = `<div class="ax-seg"><button data-a="topscope" data-r="all" class="${st.topScope === 'all' ? 'on' : ''}">🌍 GLOBAL</button><button data-a="topscope" data-r="${esc(st.me.club ? st.me.club.region : 'BR')}" class="${st.topScope !== 'all' ? 'on' : ''}">📍 MINHA REGIÃO</button></div><div id="clList"><div class="ax-note">Carregando…</div></div>`;
  const r = await call('club/top', { region: st.topScope === 'all' ? '' : st.topScope }); if (!r) return; const mine = st.me.club && st.me.club.tag;
  $('#clList').innerHTML = r.clubs.length ? r.clubs.map(c => clubRow(c, c.tag === mine)).join('') : '<div class="ax-note">Nenhum clube ainda. Crie o primeiro!</div>';
}
const clubRow = (c, me) => `<button class="ax-row ${me ? 'me' : ''}" data-a="viewclub" data-tag="${esc(c.tag)}" style="grid-template-columns:${c.pos ? '34px ' : ''}46px 1fr auto">${c.pos ? `<span class="ax-pos">#${c.pos}</span>` : ''}${badge(c.badge, 38)}<span class="ax-nm"><b>${esc(c.name)}</b><small>#${esc(c.tag)} · ${TYPE[c.type]}${c.req ? ' · ' + c.req + '🏆' : ''} · ${esc(c.region)}</small></span><span class="ax-tr2">🏆 ${c.trophies}<small>👥 ${c.members}/${c.max}</small></span></button>`;

/* ---------- buscar / ver clube ---------- */
function tExplore() {
  ui.body().innerHTML = `<div style="display:flex;gap:6px;margin-bottom:8px"><input class="cl-in" id="clQ" placeholder="Nome ou #código do clube" style="margin:0" value="${esc(st.q)}"><button class="ax-btn" data-a="search">BUSCAR</button></div><div id="clList"></div>`; search();
}
async function search() { const i = $('#clQ'); st.q = i ? i.value : st.q; const r = await call('club/search', { q: st.q, open: !st.q }); const h = $('#clList'); if (!r || !h) return; h.innerHTML = r.clubs.length ? r.clubs.map(c => clubRow(c, false)).join('') : '<div class="ax-note">Nenhum clube encontrado.</div>'; }
async function viewClub(tag) {
  const r = await call('club/view', { tag }); if (!r) return; const c = r.club, mineTag = st.me.club && st.me.club.tag;
  const sh = sheet(`<button class="ax-x" data-x="1">✕</button><div class="ax-ban">${badge(c.badge, 56)}<div style="min-width:0"><div style="font:900 22px BigShoulders,Outfit">${esc(c.name)}</div><div style="font-size:11px;color:#7fe7ff;font-weight:800">#${esc(c.tag)}</div><div class="ax-chips" style="margin-top:4px"><span class="ax-chip">🏆 ${c.trophies}</span><span class="ax-chip">👥 ${c.members}/${c.max}</span><span class="ax-chip">📍 ${esc(c.region)}</span><span class="ax-chip">${TYPE[c.type]}${c.req ? ' · exige ' + c.req + '🏆' : ''}</span></div></div></div>
    ${c.desc ? `<p style="font-size:12px;opacity:.85;margin:0 0 8px">${esc(c.desc)}</p>` : ''}
    <div style="max-height:150px;overflow-y:auto;margin-bottom:8px">${c.memberList.map(m => `<div class="ax-hi" style="grid-template-columns:26px 1fr auto"><span>${ROLE_ICON[m.role] || ''}</span><span><b style="font-size:12px">${esc(m.name)}</b> <small>${esc(m.roleName)}</small></span><span class="ax-d" style="font-size:12px">🏆 ${m.trophies}</span></div>`).join('')}</div>
    ${mineTag === c.tag ? '' : st.me.club ? '<div class="ax-note" style="padding:6px">Saia do seu clube para entrar neste.</div>' : c.pendingMine ? '<button class="ax-btn" disabled>PEDIDO ENVIADO</button>' : c.type === 'closed' ? '<button class="ax-btn" disabled>CLUBE FECHADO</button>' : `<button class="ax-btn y" data-s="join" style="padding:9px 18px">${c.type === 'invite' ? 'PEDIR PARA ENTRAR' : 'ENTRAR NO CLUBE'}</button>`}`);
  sh.addEventListener('click', async e => { const b = e.target.closest('[data-s=join]'); if (!b) return; b.disabled = true; const j = await call('club/join', { tag: c.tag }); b.disabled = false; if (j) { sh.remove(); toast(j.requested ? 'Pedido enviado! Aguarde a resposta.' : 'Você entrou no clube!'); refresh(); } });
}

/* ---------- criar / ajustes ---------- */
function form(c) {
  const b = c ? c.badge : st.pick;
  return `<div class="ax-2c"><div><label style="font-size:10px;opacity:.7">NOME (3 a 20 letras)</label><input class="cl-in" id="fName" maxlength="20" value="${esc(c ? c.name : '')}" ${c && !c.me.perms.manage ? 'disabled' : ''}>
    <label style="font-size:10px;opacity:.7;display:block;margin-top:6px">DESCRIÇÃO</label><input class="cl-in" id="fDesc" maxlength="120" value="${esc(c ? c.desc : '')}">
    <div style="display:flex;gap:8px;margin-top:6px"><div style="flex:1"><label style="font-size:10px;opacity:.7">TIPO</label><select class="cl-in" id="fType">${Object.entries(TYPE).map(([k, v]) => `<option value="${k}" ${(c ? c.type : 'open') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div style="flex:1"><label style="font-size:10px;opacity:.7">TROFÉUS MÍNIMOS</label><input class="cl-in" id="fReq" type="number" min="0" max="5000" step="50" value="${c ? c.req : 0}"></div></div></div>
    <div><label style="font-size:10px;opacity:.7">EMBLEMA</label><div style="display:flex;align-items:center;gap:8px;margin-top:3px"><span id="fPrev">${badge(b, 46)}</span></div><div class="cl-pick" id="fIcons">${ICONS.map((x, i) => `<button data-a="pickicon" data-i="${i}" class="${b.i === i ? 'on' : ''}">${x}</button>`).join('')}</div><div class="cl-pick c" id="fCols">${COLORS.map((x, i) => `<button data-a="pickcol" data-i="${i}" style="--g:linear-gradient(145deg,${x[0]},${x[1]})" class="${b.c === i ? 'on' : ''}"></button>`).join('')}</div></div></div>`;
}
function readForm() { return { name: $('#fName').value, desc: $('#fDesc').value, type: $('#fType').value, req: +$('#fReq').value || 0, badge: { ...(st.me.club ? st.me.club.badge : st.pick), ...st.pickNow } }; }
function tCreate() { st.pickNow = null; ui.body().innerHTML = `<div class="ax-card"><h4>Criar clube</h4><p>Precisa de ${st.me.createMin} 🏆. Você será o presidente e define quem entra.</p></div>${form(null)}<div style="margin-top:10px"><button class="ax-btn y" data-a="docreate" style="padding:10px 20px;font-size:15px">CRIAR CLUBE</button></div>`; }
function tCfg() { const c = st.me.club; st.pick = { ...c.badge }; st.pickNow = null; ui.body().innerHTML = `<div class="ax-card"><h4>Ajustes do clube</h4><p>Só presidente e vice editam. O nome só muda a cada 7 dias (presidente).</p></div>${form(c)}<div style="margin-top:10px"><button class="ax-btn y" data-a="dosave" style="padding:10px 20px;font-size:15px">SALVAR</button></div>`; }
function pick(kind, i) { st.pickNow = { ...(st.pickNow || {}), [kind]: i }; const b = { ...(st.me.club ? st.me.club.badge : st.pick), ...st.pickNow }; $('#fPrev').innerHTML = badge(b, 46); $('#fIcons').querySelectorAll('button').forEach((x, k) => x.classList.toggle('on', k === b.i)); $('#fCols').querySelectorAll('button').forEach((x, k) => x.classList.toggle('on', k === b.c)); }

/* ---------- eventos ---------- */
async function onClick(e) {
  const nb = e.target.closest('[data-ax]');
  if (nb) { if (nb.dataset.ax === 'back') { clearInterval(timer); return goBack(root); } if (nb.dataset.ax === 'tab') { const b = ui.body(); b.style.overflow = ''; return show(nb.dataset.t); } }
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'retry') return openClub();
  if (a === 'gotab') return show(b.dataset.t);
  if (a === 'viewclub') return viewClub(b.dataset.tag);
  if (a === 'search') return search();
  if (a === 'topscope') { st.topScope = b.dataset.r; return tTop(); }
  if (a === 'member') return memberSheet(b.dataset.id);
  if (a === 'sendmsg') return send();
  if (a === 'pickicon') return pick('i', +b.dataset.i); if (a === 'pickcol') return pick('c', +b.dataset.i);
  if (a === 'cancelreq') { const r = await call('club/cancel'); if (r) refresh(); return; }
  if (a === 'leave') { if (!confirm('Sair do clube? Você só poderá entrar em outro após 6 horas.')) return; const r = await call('club/leave'); if (r) { toast('Você saiu do clube'); refresh(); } return; }
  if (a === 'resp') { const r = await call('club/respond', { id: b.dataset.id, accept: b.dataset.ok === '1' }); if (r) { toast(b.dataset.ok === '1' ? 'Membro aceito' : 'Pedido recusado'); refresh(); } return; }
  if (a === 'claimgoal') { b.disabled = true; const r = await call('club/claim', { id: b.dataset.id }); b.disabled = false; if (r) { st.me.club.goals = r.goals; toast('Prêmio: ' + gotText(r.got) + ' · +120 XP do Passe'); if (window.cyberAddPassXP) window.cyberAddPassXP(120); show(st.tab, true); } return; }
  if (a === 'docreate') { b.disabled = true; const r = await call('club/create', readForm()); b.disabled = false; if (r) { toast('Clube criado!'); await refresh(); show('my'); } return; }
  if (a === 'dosave') { const body = readForm(); if (!st.me.club.me.perms.manage) delete body.name; b.disabled = true; const r = await call('club/edit', body); b.disabled = false; if (r) { toast('Salvo'); refresh(); } return; }
}
