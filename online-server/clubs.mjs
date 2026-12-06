/* CyberArena · CLUBES (estilo Brawl Stars): criar/entrar, cargos (presidente, vice, sênior, membro), tipo aberto/por convite/fechado,
   requisito de troféus, chat do clube (moderado), ranking global/regional de clubes e Metas Semanais cooperativas com prêmios. */

export const MAX_MEMBERS = 30, CREATE_MIN_TROPHIES = 150, CHAT_KEEP = 80, JOIN_COOLDOWN = 6 * 3600000, WEEK = 7 * 86400000;
const ROLES = { pres: 3, vice: 2, senior: 1, member: 0 };
const ROLE_NAME = { pres: 'Presidente', vice: 'Vice-presidente', senior: 'Sênior', member: 'Membro' };
const TAG_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/* metas semanais: vitórias POR MEMBRO (escala com o tamanho do clube). Quem jogou 2+ partidas na semana pega o prêmio. */
const GOALS = [
  { id: 'g1', per: 3, n: 'Aquecimento', r: [['mastery_token', 1], ['xp_boost', 1]] },
  { id: 'g2', per: 7, n: 'Em chamas', r: [['tp_boost', 1], ['shield', 1], ['mastery_token', 2]] },
  { id: 'g3', per: 13, n: 'Dominação', r: [['tp_boost', 2], ['shield', 2], ['mastery_token', 4], ['reroll', 2]] },
];
const MIN_MATCHES_CLAIM = 2;
const weekNo = t => Math.floor((t - 4 * 86400000) / WEEK);

export function createClubs({ players, markDirty, persist, ranking, mod, sid, HttpError, cleanText, now = () => Date.now() }) {
  const S = { clubs: new Map(), msgSeq: 1 };
  let dirty = false, cache = new Map();
  const touch = () => { dirty = true; };
  const bad = (m, s = 400) => new HttpError(s, m);

  async function load() { try { const raw = await persist.read(); if (raw) { const j = JSON.parse(raw); S.clubs = new Map((j.clubs || []).map(c => [c.id, c])); S.msgSeq = j.msgSeq || 1; } } catch (e) { console.error('clubes: não consegui carregar', e.message); }
    for (const p of players.values()) if (p.club && !S.clubs.has(p.club)) { p.club = null; p.clubInfo = null; }   // clube apagado
    for (const c of S.clubs.values()) for (const pid of Object.keys(c.members)) { const p = players.get(pid); if (!p) continue; if (p.club !== c.id) { p.club = c.id; p.clubInfo = { tag: c.tag, name: c.name }; } } }
  const snapshot = () => ({ clubs: [...S.clubs.values()], msgSeq: S.msgSeq });
  function reconcile() { for (const p of players.values()) if (p.club && !S.clubs.has(p.club)) { p.club = null; p.clubInfo = null; } for (const c of S.clubs.values()) for (const pid of Object.keys(c.members)) { const p = players.get(pid); if (!p) continue; if (p.club !== c.id) { p.club = c.id; p.clubInfo = { tag: c.tag, name: c.name }; } } }
  function restore(j) { S.clubs = new Map((j.clubs || []).map(c => [c.id, c])); S.msgSeq = j.msgSeq || 1; reconcile(); cache.clear(); touch(); }
  async function save() { if (!dirty) return; dirty = false; try { await persist.write(JSON.stringify(snapshot())); } catch (e) { dirty = true; console.error('clubes: falha ao salvar', e.message); } }
  async function start() { await load(); setInterval(save, 20000).unref?.(); }

  const byTag = t => { t = String(t || '').toUpperCase().replace(/^#/, ''); for (const c of S.clubs.values()) if (c.tag === t) return c; return null; };
  const newTag = () => { for (let k = 0; k < 50; k++) { let t = ''; for (let i = 0; i < 6; i++) t += TAG_CHARS[Math.floor(Math.random() * TAG_CHARS.length)]; if (!byTag(t)) return t; } throw bad('Não foi possível gerar o código do clube', 500); };
  const cleanName = (s, max) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const cleanBadge = b => ({ i: Math.max(0, Math.min(23, (b && b.i) | 0)), c: Math.max(0, Math.min(11, (b && b.c) | 0)) });
  const roleOf = (c, p) => c.members[p.id]?.role;
  const weekOf = c => { const w = weekNo(now()); if (!c.wk || c.wk.w !== w) { c.wk = { w, wins: 0, kills: 0, matches: 0, contrib: {}, claimed: {} }; touch(); } return c.wk; };
  const trophiesOf = c => { const v = Object.keys(c.members).map(id => players.get(id)?.trophies || 0).sort((a, b) => b - a); return v.slice(0, MAX_MEMBERS).reduce((a, x) => a + x, 0); };

  const brief = c => ({ tag: c.tag, name: c.name, desc: c.desc, badge: c.badge, type: c.type, req: c.req, region: c.region, members: Object.keys(c.members).length, max: MAX_MEMBERS, trophies: trophiesOf(c) });
  function memberList(c) {
    return Object.entries(c.members).map(([id, m]) => { const p = players.get(id); return p ? { id: sid(p), name: p.name, role: m.role, roleName: ROLE_NAME[m.role], trophies: p.trophies, level: 0, region: p.region || 'BR', joined: m.joined, week: (weekOf(c).contrib[id] || {}).w || 0 } : null; }).filter(Boolean)
      .sort((a, b) => ROLES[b.role] - ROLES[a.role] || b.trophies - a.trophies);
  }
  function goalsView(c, p) {
    const wk = weekOf(c), n = Math.max(3, Object.keys(c.members).length), me = wk.contrib[p.id] || { m: 0, w: 0, k: 0 }, cl = wk.claimed[p.id] || [];
    return { week: wk.w, resetsAt: (wk.w + 1) * WEEK + 4 * 86400000, wins: wk.wins, kills: wk.kills, matches: wk.matches, me, minMatches: MIN_MATCHES_CLAIM,
      goals: GOALS.map(g => ({ id: g.id, name: g.n, need: g.per * n, done: wk.wins >= g.per * n, claimed: cl.includes(g.id), rewards: g.r.map(([id, q]) => ({ id, q })) })) };
  }
  function full(c, p) {
    const mine = c.members[p.id], isLead = mine && ROLES[mine.role] >= 1;
    return { ...brief(c), created: c.created, me: mine ? { role: mine.role, roleName: ROLE_NAME[mine.role], perms: perms(mine.role) } : null, memberList: memberList(c), goals: mine ? goalsView(c, p) : null,
      requests: isLead ? c.requests.map(r => ({ id: r.sid, name: r.name, trophies: r.trophies, t: r.t })) : undefined, pendingMine: !mine && c.requests.some(r => r.pid === p.id) };
  }
  const perms = role => ({ kickBelow: ROLES[role] >= 1 ? (ROLES[role] === 3 ? 3 : ROLES[role]) : 0, accept: ROLES[role] >= 1, edit: ROLES[role] >= 2, promote: ROLES[role] >= 2, transfer: role === 'pres', manage: role === 'pres' });

  function myClub(p) { const c = p.club && S.clubs.get(p.club); if (p.club && !c) { p.club = null; p.clubInfo = null; } return c || null; }
  function setClub(p, c) { p.club = c ? c.id : null; p.clubInfo = c ? { tag: c.tag, name: c.name } : null; markDirty(); }
  function summary(p) { const c = myClub(p); if (!c) return null; const r = roleOf(c, p); return { tag: c.tag, name: c.name, badge: c.badge, role: r, pending: ROLES[r] >= 1 ? c.requests.length : 0 }; }
  function sys(c, text) { c.chat.push({ id: S.msgSeq++, sys: 1, text, t: now() }); if (c.chat.length > CHAT_KEEP) c.chat.shift(); touch(); }
  function checkText(text, what) { const prob = mod.nameProblem(text); if (prob) throw bad(`${what} não permitido (${prob}). Escolha outro.`); }

  /* ---------- ações ---------- */
  function create(p, b) {
    if (myClub(p)) throw bad('Você já está em um clube', 409);
    if (p.trophies < CREATE_MIN_TROPHIES) throw bad(`Para criar um clube você precisa de ${CREATE_MIN_TROPHIES} troféus`, 403);
    if (now() - (p.clubLeftAt || 0) < JOIN_COOLDOWN) throw bad('Aguarde um pouco depois de sair de um clube para criar outro', 429);
    const name = cleanName(b.name, 20); if (name.length < 3) throw bad('O nome precisa ter de 3 a 20 caracteres'); checkText(name, 'Nome do clube');
    if ([...S.clubs.values()].some(c => c.name.toLowerCase() === name.toLowerCase())) throw bad('Já existe um clube com esse nome', 409);
    const desc = cleanName(b.desc, 120); if (desc) checkText(desc, 'Descrição');
    const type = ['open', 'invite', 'closed'].includes(b.type) ? b.type : 'open', req = Math.max(0, Math.min(5000, (b.req | 0) || 0)) - ((Math.max(0, Math.min(5000, (b.req | 0) || 0))) % 50);
    const c = { id: 'c' + Math.random().toString(36).slice(2, 10), tag: newTag(), name, desc, badge: cleanBadge(b.badge), type, req, region: p.region || 'BR', created: now(), members: { [p.id]: { role: 'pres', joined: now() } }, requests: [], chat: [], wk: null, renamedAt: now() };
    S.clubs.set(c.id, c); setClub(p, c); sys(c, `${p.name} fundou o clube.`); touch(); cache.clear(); return { club: full(c, p) };
  }
  function join(p, b) {
    if (myClub(p)) throw bad('Você já está em um clube', 409); const c = byTag(b.tag); if (!c) throw bad('Clube não encontrado', 404);
    if (now() - (p.clubLeftAt || 0) < JOIN_COOLDOWN) throw bad('Aguarde um pouco depois de sair de um clube para entrar em outro', 429);
    if (Object.keys(c.members).length >= MAX_MEMBERS) throw bad('Clube cheio', 409); if (p.trophies < c.req) throw bad(`Este clube exige ${c.req} troféus`, 403);
    if (c.type === 'closed') throw bad('Este clube está fechado para novos membros', 403);
    if (c.type === 'invite') { if (c.requests.some(r => r.pid === p.id)) throw bad('Você já pediu para entrar', 409); if (c.requests.length >= 40) throw bad('A fila de pedidos do clube está cheia', 409); c.requests.push({ pid: p.id, sid: sid(p), name: p.name, trophies: p.trophies, t: now() }); touch(); return { requested: true, club: brief(c) }; }
    addMember(c, p); return { joined: true, club: full(c, p) };
  }
  function addMember(c, p) { c.members[p.id] = { role: 'member', joined: now() }; c.requests = c.requests.filter(r => r.pid !== p.id); setClub(p, c); sys(c, `${p.name} entrou no clube.`); touch(); cache.clear(); }
  function respond(p, b) {
    const c = needClub(p); if (ROLES[roleOf(c, p)] < 1) throw bad('Sem permissão', 403);
    const r = c.requests.find(x => x.sid === b.id || x.pid === b.id); if (!r) throw bad('Pedido não encontrado', 404); c.requests = c.requests.filter(x => x !== r); const q = players.get(r.pid); touch();
    if (!b.accept || !q) return { ok: true };
    if (q.club) return { ok: true, note: 'O jogador já entrou em outro clube' }; if (Object.keys(c.members).length >= MAX_MEMBERS) throw bad('Clube cheio', 409);
    addMember(c, q); return { ok: true, accepted: true };
  }
  function removeMember(c, pid, why) {
    delete c.members[pid]; const q = players.get(pid); if (q) { setClub(q, null); q.clubLeftAt = now(); }
    const ids = Object.keys(c.members); if (!ids.length) { S.clubs.delete(c.id); cache.clear(); touch(); return; }
    if (!ids.some(i => c.members[i].role === 'pres')) {   // presidente saiu: sobe o vice > sênior > membro mais antigo
      const next = ids.sort((a, b) => ROLES[c.members[b].role] - ROLES[c.members[a].role] || c.members[a].joined - c.members[b].joined)[0]; c.members[next].role = 'pres'; sys(c, `${players.get(next)?.name || 'Alguém'} agora é o presidente.`);
    }
    if (why) sys(c, why); touch(); cache.clear();
  }
  function leave(p) { const c = needClub(p); const n = p.name; removeMember(c, p.id, `${n} saiu do clube.`); return { ok: true }; }
  function needClub(p) { const c = myClub(p); if (!c) throw bad('Você não está em um clube', 409); return c; }
  function target(c, b) { const q = [...Object.keys(c.members)].map(id => players.get(id)).find(x => x && (sid(x) === b.id || x.id === b.id)); if (!q) throw bad('Membro não encontrado', 404); return q; }
  function kick(p, b) {
    const c = needClub(p), q = target(c, b), mr = roleOf(c, p), tr = roleOf(c, q); if (q.id === p.id) throw bad('Use "Sair do clube"');
    if (!(ROLES[mr] >= 1 && ROLES[mr] > ROLES[tr])) throw bad('Você não pode expulsar este membro', 403);
    removeMember(c, q.id, `${q.name} foi expulso do clube.`); return { ok: true };
  }
  function promote(p, b, dir) {
    const c = needClub(p), q = target(c, b), mr = roleOf(c, p), tr = roleOf(c, q); if (q.id === p.id) throw bad('Ação inválida'); if (ROLES[mr] < 2) throw bad('Sem permissão', 403);
    const order = ['member', 'senior', 'vice']; const i = order.indexOf(tr); if (i < 0) throw bad('Não dá para alterar o cargo do presidente', 403);
    const ni = i + dir; if (ni < 0 || ni >= order.length) throw bad('Cargo já está no limite'); if (order[ni] === 'vice' && mr !== 'pres') throw bad('Só o presidente promove a vice', 403); if (tr === 'vice' && mr !== 'pres') throw bad('Só o presidente rebaixa um vice', 403);
    c.members[q.id].role = order[ni]; sys(c, `${q.name} agora é ${ROLE_NAME[order[ni]]}.`); touch(); return { ok: true };
  }
  function transfer(p, b) { const c = needClub(p); if (roleOf(c, p) !== 'pres') throw bad('Só o presidente pode passar a liderança', 403); const q = target(c, b); if (q.id === p.id) throw bad('Ação inválida'); c.members[q.id].role = 'pres'; c.members[p.id].role = 'vice'; sys(c, `${q.name} agora é o presidente.`); touch(); return { ok: true }; }
  function edit(p, b) {
    const c = needClub(p), r = roleOf(c, p); if (ROLES[r] < 2) throw bad('Sem permissão', 403);
    if (b.name != null && cleanName(b.name, 20) !== c.name) { if (r !== 'pres') throw bad('Só o presidente muda o nome', 403); if (now() - c.renamedAt < 7 * 86400000) throw bad('O nome só pode mudar a cada 7 dias', 429); const nm = cleanName(b.name, 20); if (nm.length < 3) throw bad('Nome curto demais'); checkText(nm, 'Nome do clube'); if ([...S.clubs.values()].some(x => x !== c && x.name.toLowerCase() === nm.toLowerCase())) throw bad('Já existe um clube com esse nome', 409); c.name = nm; c.renamedAt = now(); for (const id of Object.keys(c.members)) { const q = players.get(id); if (q) q.clubInfo = { tag: c.tag, name: c.name }; } }
    if (b.desc != null) { const d = cleanName(b.desc, 120); if (d) checkText(d, 'Descrição'); c.desc = d; }
    if (b.type != null && ['open', 'invite', 'closed'].includes(b.type)) c.type = b.type;
    if (b.req != null) { const q = Math.max(0, Math.min(5000, b.req | 0)); c.req = q - (q % 50); }
    if (b.badge) c.badge = cleanBadge(b.badge); touch(); cache.clear(); markDirty(); return { club: full(c, p) };
  }

  /* ---------- chat ---------- */
  function chat(p, b) {
    const c = needClub(p), text = cleanText(b.text); if (!text) return { ok: true };
    const u = mod.isMuted(p); if (u) throw bad('Você está silenciado até ' + new Date(u).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + ' (BRT)', 403);
    const t = now(); if (t - (p._lastClubChat || 0) < 700) throw bad('Devagar! Espere um instante', 429); Object.defineProperty(p, '_lastClubChat', { value: t, enumerable: false, writable: true, configurable: true });
    mod.logChat(p, text, 'clube:' + c.tag);
    c.chat.push({ id: S.msgSeq++, from: sid(p), name: p.name, role: roleOf(c, p), text, t }); if (c.chat.length > CHAT_KEEP) c.chat.shift(); touch(); return { ok: true };
  }
  function messages(p, b) { const c = needClub(p), since = b.since | 0; return { msgs: c.chat.filter(m => m.id > since).slice(-60), last: c.chat.length ? c.chat[c.chat.length - 1].id : 0 }; }

  /* ---------- metas semanais ---------- */
  function onMatch(p, { placement, kills }) {
    const c = myClub(p); if (!c) return; const wk = weekOf(c), me = wk.contrib[p.id] ||= { m: 0, w: 0, k: 0 };
    me.m++; me.k += kills; wk.matches++; wk.kills += kills; if (placement === 1) { me.w++; wk.wins++; } touch();
  }
  function claim(p, b) {
    const c = needClub(p), wk = weekOf(c), g = GOALS.find(x => x.id === b.id); if (!g) throw bad('Meta inválida'); const n = Math.max(3, Object.keys(c.members).length);
    if (wk.wins < g.per * n) throw bad('Meta ainda não atingida', 409); const me = wk.contrib[p.id] || { m: 0 }; if (me.m < MIN_MATCHES_CLAIM) throw bad(`Jogue pelo menos ${MIN_MATCHES_CLAIM} partidas na semana para pegar o prêmio`, 403);
    const cl = wk.claimed[p.id] ||= []; if (cl.includes(g.id)) throw bad('Já resgatado', 409); cl.push(g.id); touch();
    return { got: ranking.grant(p, g.r.map(([id, q]) => ranking.ITEM(id, q))) };
  }

  /* ---------- busca e rankings ---------- */
  function search(p, b) {
    const q = String(b.q || '').toLowerCase().trim().replace(/^#/, ''); let list = [...S.clubs.values()];
    if (q) list = list.filter(c => c.name.toLowerCase().includes(q) || c.tag.toLowerCase() === q); if (b.region && /^[A-Z]{2}$/.test(b.region)) list = list.filter(c => c.region === b.region); if (b.open) list = list.filter(c => c.type !== 'closed' && Object.keys(c.members).length < MAX_MEMBERS);
    return { clubs: list.map(brief).sort((a, c2) => c2.trophies - a.trophies).slice(0, 30) };
  }
  function top(p, b) {
    const key = 'top:' + (b.region || 'all'), t = now(), cc = cache.get(key); if (cc && t - cc.at < 30000) return cc.v;
    let list = [...S.clubs.values()]; if (b.region && /^[A-Z]{2}$/.test(b.region)) list = list.filter(c => c.region === b.region);
    const arr = list.map(brief).sort((a, c) => c.trophies - a.trophies).slice(0, 200).map((c, i) => ({ ...c, pos: i + 1 })); const v = { clubs: arr, total: list.length }; cache.set(key, { at: t, v }); return v;
  }
  const view = (p, b) => { const c = byTag(b.tag); if (!c) throw bad('Clube não encontrado', 404); return { club: full(c, p) }; };

  function handle(route, p, b = {}) {
    switch (route) {
      case 'club/me': { const c = myClub(p); return { club: c ? full(c, p) : null, createMin: CREATE_MIN_TROPHIES, cooldown: Math.max(0, (p.clubLeftAt || 0) + JOIN_COOLDOWN - now()), reqPending: [...S.clubs.values()].filter(c => c.requests.some(r => r.pid === p.id)).map(brief) }; }
      case 'club/create': return create(p, b); case 'club/join': return join(p, b); case 'club/respond': return respond(p, b); case 'club/leave': return leave(p);
      case 'club/kick': return kick(p, b); case 'club/promote': return promote(p, b, 1); case 'club/demote': return promote(p, b, -1); case 'club/transfer': return transfer(p, b); case 'club/edit': return edit(p, b);
      case 'club/chat': return chat(p, b); case 'club/messages': return messages(p, b); case 'club/claim': { const r = claim(p, b); return { ...r, goals: goalsView(needClub(p), p) }; }
      case 'club/search': return search(p, b); case 'club/top': return top(p, b); case 'club/view': return view(p, b);
      case 'club/cancel': { for (const c of S.clubs.values()) c.requests = c.requests.filter(r => r.pid !== p.id); touch(); return { ok: true }; }
    }
    throw bad('Rota não encontrada', 404);
  }
  return { start, load, save, snapshot, restore, handle, onMatch, summary, state: S, ROLE_NAME };
}
