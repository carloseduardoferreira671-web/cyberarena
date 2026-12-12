/* CyberArena · RANQUEADA: tela própria (como o modo competitivo do Brawl Stars). Caminho de ranks com prêmios coletáveis TODA temporada,
   Top 1000 global/regional de RP, partidas ranqueadas com replay e regras. O progresso vem do servidor (rank/ranked). */
import { REG, esc, css, left, ago, nameStyle, gotText, toast, badge, avatar, rw, call as kcall, shell, goBack } from './arena_kit.js';

let root, net, ui, st = {};
const $ = q => root.querySelector(q);
const call = (p, b) => kcall(net, p, b);

export async function openRanked(tab) {
  root = document.getElementById('rankedRoot'); if (!root) return; net = window.caNet;
  if (!net) { root.innerHTML = '<div class="ax-note">Carregando…</div>'; return; }
  if (!root.dataset.bound) { root.dataset.bound = '1'; root.addEventListener('click', onClick); }
  st = { tab: tab || 'path', bscope: 'global', entries: [], off: 0 };
  root.innerHTML = '<div class="ax axr"><div class="ax-note" style="grid-column:1/3;align-self:center">Carregando Ranqueada…</div></div>';
  const [r, me] = await Promise.all([call('ranked'), call('me')]); if (!r || !me) { root.innerHTML = '<div class="ax axr"><div class="ax-top"><button class="ax-back" data-ax="back">VOLTAR</button></div><div class="ax-note" style="grid-column:1/3"><b>Ranqueada indisponível</b><br>A Ranqueada precisa de conexão com o servidor.<br><br><button class="ax-btn" data-a="retry">TENTAR DE NOVO</button></div></div>'; return; }
  st.r = r; st.me = me; build(); show(st.tab);
}
const tabsOf = () => [['path', '⚔️', 'CAMINHO', st.r.claimable], ['top', '🏆', 'TOP 1000'], ['hist', '📜', 'PARTIDAS'], ['rules', 'ℹ️', 'REGRAS']];
function build() { ui = shell(root, { title: 'RANQUEADA', sub: '', tabs: tabsOf(), active: st.tab }); root.firstElementChild.classList.add('axr'); drawTop(); drawSide(); }
function drawTop() { const r = st.r; ui.sub(`TEMPORADA ${r.season.n} · termina em ${left(r.season.end - Date.now())} · reset parcial: ${r.rp} → ${r.season.resetTo} RP`); ui.tabs(tabsOf(), st.tab); }
async function refresh() { const r = await call('ranked'); if (r) { st.r = r; drawTop(); drawSide(); } return r; }
function show(tab) { st.tab = tab; drawTop(); ui.scroll(); ({ path: tPath, top: tTop, hist: tHist, rules: tRules })[tab](); }

/* ---------- lateral: seu rank + JOGAR ---------- */
const rts = () => { try { const v = Number(localStorage.getItem('cyberarena.rts')); return [2, 4].includes(v) ? v : 1; } catch (_) { return 1; } };
function drawSide() {
  const r = st.r, t = r.tier, nx = t.next, side = ui.side(); if (!side) return;
  const need = Math.max(0, r.need - st.me.trophies);
  side.innerHTML = `<div class="ax-panel" style="--tc:${css(t.color)};text-align:center;padding:12px 10px"><div class="rk-em">${badge(t, 'rkb').replace('ax-badge', 'ax-badge big')}</div>
    <div class="ax-tier" style="color:${css(t.color)};font-size:25px;margin-top:6px">${esc(t.label)}</div><div class="ax-tr" style="font-size:15px">${r.rp} RP</div>
    <div class="ax-bar" style="--tc:${css(t.color)}"><i style="width:${Math.round(t.progress * 100)}%"></i></div><div class="ax-nx">${nx ? `faltam ${nx - r.rp} RP para o próximo rank` : 'Rank máximo!'}<br>recorde da temporada: ${r.peak} RP</div>
    <div class="ax-chips" style="justify-content:center;margin-top:7px"><span class="ax-chip">🌍 ${r.pos.global ? '#' + r.pos.global : '—'}</span><span class="ax-chip">📍 ${esc(st.me.region)} ${r.pos.region ? '#' + r.pos.region : '—'}</span></div></div>
    ${r.unlocked ? `<div class="ax-chips" style="justify-content:center;margin:2px 0 6px">${[[1, 'SOLO'], [2, 'DUPLA'], [4, 'QUARTETO']].map(([v, n]) => `<button class="ax-btn ${rts() === v ? 'y' : ''}" data-a="rts" data-t="${v}" style="padding:6px 8px;font-size:11px">${n}</button>`).join('')}</div><div class="ax-nx" style="text-align:center;margin-bottom:6px">${rts() === 4 ? 'Quarteto: vale mais RP' : rts() === 2 ? 'Dupla: vale um pouco mais de RP' : 'Solo: RP padrão'} ${rts() > 1 ? '· com amigos: crie um grupo (até ' + rts() + '); sem grupo o jogo acha seus parceiros' : ''}</div><button class="ax-btn y" data-a="play" style="padding:12px 6px;font-size:17px;width:100%;white-space:normal;line-height:1.1">${rts() > 1 ? '🔎 PROCURAR<br>JOGADORES' : '⚔️ JOGAR<br>RANQUEADA'}</button>` : `<div class="ax-card" style="border-color:#ff6b81;margin:0"><h4>🔒 Bloqueada</h4><p>Faltam <b>${need} 🏆</b> na Batalha (precisa de ${r.need}).</p><div class="ax-prog" style="margin-top:6px"><i style="width:${Math.min(100, st.me.trophies / r.need * 100)}%"></i></div></div>`}
    <div class="ax-chips" style="justify-content:center"><span class="ax-chip">${r.matches} partidas</span><span class="ax-chip">${r.wins} vitórias</span><span class="ax-chip">${r.top3} Top 3</span><span class="ax-chip">🥇 ${(r.wm || [0])[0]} solo · 👥 ${(r.wm || [0, 0])[1]} dupla · 👥👥 ${(r.wm || [0, 0, 0])[2]} quarteto</span>${r.streak >= 2 ? `<span class="ax-chip">🔥 ${r.streak}</span>` : ''}</div>`;
}

/* ---------- caminho de ranks ---------- */
function tPath() {
  const r = st.r, tot = r.claimable;
  const cards = r.ladder.map(l => `<div class="ax-step rk-step ${l.current ? 'cur' : ''} ${l.claimed ? 'done' : l.reached ? 'ok' : 'lock'}" style="border-color:${css(l.color)}">
    ${l.current ? '<span class="rk-you">VOCÊ</span>' : ''}<div class="n" style="color:${css(l.color)}">${esc(l.name)}</div><small>${l.min} RP</small>
    <div class="ax-rw" style="width:100%"><small style="width:100%;opacity:.65;font-size:9px">COLETE AGORA</small>${l.claim.map(rw).join('')}</div>
    <div class="ax-rw" style="width:100%"><small style="width:100%;opacity:.65;font-size:9px">FIM DA TEMPORADA</small>${l.endRewards.map(rw).join('')}</div>
    ${l.claimed ? '<button class="ax-btn" disabled>✓ COLETADO</button>' : l.reached ? `<button class="ax-btn g" data-a="claim" data-i="${l.index}">COLETAR</button>` : `<small style="opacity:.7">🔒 faltam ${Math.max(0, l.min - r.peak)} RP</small>`}</div>`).join('');
  ui.body().innerHTML = `<div class="ax-h"><b>CAMINHO DE RANKS</b>${tot ? `<button class="ax-btn g" data-a="claimall">COLETAR TUDO (${tot})</button>` : `<small>os prêmios voltam a cada temporada</small>`}</div>
    <p style="font-size:11px;opacity:.8;margin:0 0 6px">Cada rank que você alcança libera <b>itens úteis na hora</b> e você pode coletar de novo <b>toda temporada</b>. Os cosméticos exclusivos chegam na <b>caixa de prêmios</b> quando a temporada termina.</p>
    <div class="ax-track">${cards}</div>
    <div class="ax-card"><h4>Se a temporada acabasse agora</h4><p>Seu maior rank (<b>${esc(r.ladder.filter(l => l.reached).slice(-1)[0]?.name || 'Bronze')}</b>) renderia: ${(r.ladder.filter(l => l.reached).slice(-1)[0]?.endRewards || []).map(rw).join(' ')} · você recomeça com <b>${r.season.resetTo} RP</b>.</p></div>`;
}

/* ---------- top 1000 ---------- */
async function tTop() {
  ui.body().innerHTML = `<div class="ax-seg"><button data-a="bscope" data-s="global" class="${st.bscope === 'global' ? 'on' : ''}">🌍 GLOBAL</button><button data-a="bscope" data-s="region" class="${st.bscope === 'region' ? 'on' : ''}">📍 ${esc(REG[st.me.region] || st.me.region).toUpperCase()}</button></div><div id="rkList"><div class="ax-note">Carregando…</div></div>`;
  st.off = 0; st.entries = []; await more(false);
}
async function more(add) {
  const b = await call('board', { scope: 'ranked', key: st.bscope === 'region' ? st.me.region : '', off: add ? st.off : 0, lim: 50 }); const h = $('#rkList'); if (!b || !h) return;
  st.entries = add ? st.entries.concat(b.entries) : b.entries; st.off = st.entries.length; const me = st.r, medal = ['🥇', '🥈', '🥉'], mp = b.me;
  if (!st.entries.length) { h.innerHTML = '<div class="ax-note"><b>Ninguém no ranking ainda</b><br>Jogue a Ranqueada e seja o primeiro!</div>'; return; }
  h.innerHTML = st.entries.map(p => `<div class="ax-row ${p.id === st.me.id ? 'me' : ''}" style="cursor:default"><span class="ax-pos">${p.pos <= 3 ? medal[p.pos - 1] : '#' + p.pos}</span>${avatar(p.name, p.frame)}<span class="ax-nm"><b ${nameStyle(p.color)}>${esc(p.name)}</b><small><span style="color:${css(p.tc)}">${esc(p.tier)}</span>${p.title ? ' · ' + esc(p.title.n) : ''} · ${esc(p.region)}</small></span><span class="ax-tr2">${p.trophies} RP<small>${p.wm && (p.wm[0] + p.wm[1] + p.wm[2]) ? '🥇 ' + p.wm[0] + ' · 👥 ' + p.wm[1] + ' · 👥👥 ' + p.wm[2] : 'Nv ' + p.level}</small></span></div>`).join('')
    + (st.off < Math.min(b.total, b.size) ? '<button class="ax-more" data-a="more">CARREGAR MAIS</button>' : `<div class="ax-note">Fim do ranking · ${b.total} jogadores</div>`)
    + `<div class="ax-pin"><div class="ax-row me" style="cursor:default"><span class="ax-pos">${mp.pos ? '#' + mp.pos : '—'}</span>${avatar(st.me.name, null)}<span class="ax-nm"><b>${esc(st.me.name)} (você)</b><small>${mp.pos ? (mp.inTop ? 'Dentro do Top ' + b.size : `Fora do Top ${b.size} · Top ${mp.pct}%`) : 'Jogue a Ranqueada para entrar'}</small></span><span class="ax-tr2">${mp.trophies} RP</span></div></div>`;
}

/* ---------- partidas ---------- */
function tHist() {
  const r = st.r;
  ui.body().innerHTML = `<div class="ax-h"><b>SUAS PARTIDAS RANQUEADAS</b><small>replays ficam 7 dias</small></div>` + (r.recent.length ? r.recent.map(x => `<div class="ax-hi"><span class="ax-pl ${x.pl === 1 ? 'w' : x.pl <= 3 ? 't' : ''}">#${x.pl}</span><span><b style="font-size:12px">${x.pl === 1 ? 'Vitória' : 'Colocação #' + x.pl}</b><br><small>${x.k} abates · ${ago(x.t)} atrás</small></span>${x.rep ? (((st.me && st.me.trophies) | 0) >= 100 ? `<button class="ax-btn s" data-a="replay" data-id="${esc(x.rep)}">▶ REPLAY</button>` : '<button class="ax-btn s" data-a="replock" style="opacity:.6">🔒 100 🏆</button>') : '<span></span>'}<span class="ax-d ${x.d >= 0 ? 'up' : 'dn'}">${x.d >= 0 ? '+' : ''}${x.d} RP<small>${x.rp} RP</small></span></div>`).join('') : '<div class="ax-note">Nenhuma partida ranqueada ainda. Toque em JOGAR RANQUEADA!</div>');
}

/* ---------- regras ---------- */
function tRules() {
  const r = st.r;
  ui.body().innerHTML = `<div class="ax-2c"><div><div class="ax-card"><h4>⚔️ Como ganhar RP</h4><p>• Vitória rende o máximo; até o 8º lugar você ainda ganha.<br>• Cada abate vale +3 RP.<br>• Do 9º lugar para baixo você perde RP.<br>• Sequência de Top 3 dá bônus.</p></div>
    <div class="ax-card"><h4>📈 Ranks altos exigem mais</h4><p>Quanto mais alto o rank, menos RP você ganha e mais perde. O Cyber Soberano é o Top 100 da sua região.</p></div></div>
    <div><div class="ax-card"><h4>🛡️ Competição justa</h4><p>Escudo de Troféus, boosts e eventos <b>não</b> valem na Ranqueada. Partidas com quase só bots rendem menos RP.</p></div>
    <div class="ax-card"><h4>🔒 Requisitos</h4><p>Libera com <b>${r.need} 🏆</b> na Batalha. Jogue solo, em dupla ou em quarteto (o jogo escolhe seus colegas de time). Exige internet; sem grupo nem sala por código.</p></div>
    <div class="ax-card"><h4>🗓️ Temporadas</h4><p>A cada 28 dias há reset parcial do RP e novos prêmios. Seus patamares podem ser coletados <b>de novo</b> toda temporada.</p></div></div></div>`;
}

/* ---------- eventos ---------- */
async function onClick(e) {
  const nb = e.target.closest('[data-ax]'); if (nb) { if (nb.dataset.ax === 'back') return goBack(root); if (nb.dataset.ax === 'tab') return show(nb.dataset.t); }
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'retry') return openRanked(st.tab);
  if (a === 'rts') { try { localStorage.setItem('cyberarena.rts', b.dataset.t); } catch (_) { } drawSide(); return; }
  if (a === 'play') { if (window.startRanked) window.startRanked(); return; }
  if (a === 'bscope') { st.bscope = b.dataset.s; return tTop(); }
  if (a === 'more') { b.textContent = 'Carregando…'; return more(true); }
  if (a === 'replock') return toast('Replays são liberados com 100 troféus na conta');
  if (a === 'replay') { if (((st.me && st.me.trophies) | 0) < 100) return toast('Replays são liberados com 100 troféus na conta'); const m = await import('./replay_ui.js'); return m.openReplay(net, b.dataset.id); }
  if (a === 'claim' || a === 'claimall') { b.disabled = true; const r = await call('claim', a === 'claim' ? { kind: 'rtier', id: +b.dataset.i } : { kind: 'rtierAll' }); b.disabled = false; if (r) { toast('Coletado: ' + gotText(r.got)); await refresh(); tPath(); } }
}
