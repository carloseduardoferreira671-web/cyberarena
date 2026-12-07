/* CyberArena · SUPORTE: pedidos dos jogadores (conta, bug, compras, denúncia, sugestão...) com conversa, status, prioridade e notas internas.
   Um registro por pedido no Redis (chave tk:<n>). Tudo que a equipe faz entra na auditoria. */
export const SUP_CATS = { conta: 'Conta / acesso', bug: 'Bug / erro no jogo', compra: 'Compras / gemas', denuncia: 'Denúncia / conduta', punicao: 'Punição / apelo', sugestao: 'Sugestão', outro: 'Outro assunto' };
export const SUP_STATUS = { aberto: 'Aberto', andamento: 'Em andamento', aguardando: 'Aguardando você', resolvido: 'Resolvido' };
const MAX_TEXT = 1500, MAX_SUBJ = 80, MAX_MSGS = 60, NEW_PER_DAY = 3, MAX_OPEN = 5, KEEP_DONE_MS = 90 * 86400000, AUTO_CLOSE_MS = 7 * 86400000, REOPEN_MS = 7 * 86400000;

export function createSupport({ players, redis, key, audit, HttpError, now = () => Date.now() }) {
  const T = new Map(), dirty = new Set(); let seq = 1000, ready = false;
  const rc = async (cmd, ms) => redis.on() ? redis.cmd(cmd, ms) : null;
  const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\r/g, '').trim().slice(0, n);
  const touch = t => { dirty.add(t.id); };

  async function load() {
    if (!redis.on()) { ready = true; return; }
    try {
      let cur = '0'; const keys = [];
      for (let i = 0; i < 60; i++) { const r = await rc(['SCAN', cur, 'MATCH', key + ':tk:*', 'COUNT', '300'], 9000); cur = String(r[0]); for (const k of r[1]) if (!k.endsWith(':seq')) keys.push(k); if (cur === '0') break; }
      for (const k of keys) { try { const raw = await rc(['GET', k], 9000); if (raw) { const t = JSON.parse(raw); T.set(t.id, t); seq = Math.max(seq, t.n || 0); } } catch { } }
      const s = Number(await rc(['GET', key + ':tkseq'])); if (s > seq) seq = s;
      ready = true;
    } catch (e) { console.error('suporte: não consegui carregar do Redis (tento de novo):', e.message); }
  }
  async function save() {
    if (!redis.on() || !dirty.size) return;
    for (const id of [...dirty]) { const t = T.get(id); dirty.delete(id); try { if (t) await rc(['SET', key + ':tk:' + id, JSON.stringify(t)], 9000); else await rc(['DEL', key + ':tk:' + id]); } catch (e) { dirty.add(id); throw e; } }
    try { await rc(['SET', key + ':tkseq', String(seq)]); } catch { }
  }
  function sweep() {   // aguardando há 7 dias sem resposta → resolvido; resolvido há 90 dias → apagado
    const t0 = now();
    for (const t of T.values()) {
      if (t.status === 'aguardando' && t0 - t.updated > AUTO_CLOSE_MS) { t.status = 'resolvido'; t.closedAt = t0; t.auto = true; t.msgs.push({ f: 's', t: t0, x: 'Encerramos este pedido por falta de resposta. Se ainda precisar, responda aqui em até 7 dias que ele reabre.', by: 'Sistema' }); t.unreadP = true; touch(t); }
      if (t.status === 'resolvido' && t0 - (t.closedAt || t.updated) > KEEP_DONE_MS) { T.delete(t.id); dirty.add(t.id); }
    }
  }
  const mine = p => [...T.values()].filter(t => t.pid === p.id);
  const sumP = t => ({ id: t.id, cat: t.cat, catName: SUP_CATS[t.cat], subject: t.subject, status: t.status, statusName: SUP_STATUS[t.status], created: t.created, updated: t.updated, unread: !!t.unreadP, last: (t.msgs[t.msgs.length - 1] || {}).x?.slice(0, 90) || '', rated: t.rating || 0 });
  const viewP = t => ({ ...sumP(t), msgs: t.msgs.map(m => ({ f: m.f, t: m.t, x: m.x, by: m.f === 's' ? (m.by || 'Suporte') : undefined })), canReply: !(t.status === 'resolvido' && now() - (t.closedAt || t.updated) > REOPEN_MS), canRate: t.status === 'resolvido' && !t.rating });

  /* ---------- jogador ---------- */
  function handle(route, p, body) {
    if (!ready) throw new HttpError(503, 'Suporte iniciando, tente de novo em instantes');
    const sub = route.slice(8), t0 = now();
    switch (sub) {
      case 'list': { sweep(); const l = mine(p).sort((a, b) => b.updated - a.updated).slice(0, 30); return { tickets: l.map(sumP), unread: l.filter(t => t.unreadP).length, cats: SUP_CATS }; }
      case 'get': { const t = T.get(String(body.id || '')); if (!t || t.pid !== p.id) throw new HttpError(404, 'Pedido não encontrado'); if (t.unreadP) { t.unreadP = false; touch(t); } return viewP(t); }
      case 'new': {
        const cat = SUP_CATS[body.cat] ? body.cat : 'outro', subject = clean(body.subject, MAX_SUBJ), text = clean(body.text, MAX_TEXT);
        if (subject.length < 4) throw new HttpError(400, 'Escreva um assunto (mínimo 4 letras).'); if (text.length < 15) throw new HttpError(400, 'Descreva o problema com mais detalhes (mínimo 15 letras).');
        const l = mine(p); if (l.filter(t => t.status !== 'resolvido').length >= MAX_OPEN) throw new HttpError(429, 'Você já tem ' + MAX_OPEN + ' pedidos abertos. Aguarde a resposta ou encerre algum.');
        if (l.filter(t => t0 - t.created < 86400000).length >= NEW_PER_DAY) throw new HttpError(429, 'Limite de ' + NEW_PER_DAY + ' pedidos por dia atingido. Tente amanhã ou responda a um pedido existente.');
        if (l.some(t => t.status !== 'resolvido' && t.subject === subject && t.msgs[0] && t.msgs[0].x === text)) throw new HttpError(409, 'Esse pedido já foi enviado.');
        const c = body.ctx && typeof body.ctx === 'object' ? body.ctx : {}, m = p.mod || {};
        const t = { id: 'S-' + (++seq), n: seq, pid: p.id, name: p.name, cat, subject, status: 'aberto', prio: cat === 'punicao' || cat === 'compra' ? 'alta' : 'normal', created: t0, updated: t0,
          msgs: [{ f: 'p', t: t0, x: text }], notes: [], unreadS: true, unreadP: false,
          ctx: { ver: clean(c.ver, 24), ua: clean(c.ua, 160), plat: clean(c.plat, 12), cyber: /^CA-[A-Z0-9]{6}$/.test(String(c.cyber || '')) ? c.cyber : '', lang: clean(c.lang, 8), trophies: p.trophies | 0, matches: p.matches | 0, region: p.region || '', char: p.char || '', strikes: (m.strikes || []).length, restored: p.restoredFrom || '' } };
        T.set(t.id, t); touch(t); return { ok: true, id: t.id };
      }
      case 'reply': {
        const t = T.get(String(body.id || '')); if (!t || t.pid !== p.id) throw new HttpError(404, 'Pedido não encontrado');
        const text = clean(body.text, MAX_TEXT); if (text.length < 2) throw new HttpError(400, 'Escreva sua mensagem.');
        if (t.status === 'resolvido' && t0 - (t.closedAt || t.updated) > REOPEN_MS) throw new HttpError(403, 'Este pedido foi encerrado há mais de 7 dias. Abra um novo.');
        if (t.msgs.length >= MAX_MSGS) throw new HttpError(429, 'Conversa muito longa. Abra um novo pedido.');
        const last = t.msgs[t.msgs.length - 1]; if (last && last.f === 'p' && t0 - last.t < 3000) throw new HttpError(429, 'Calma, aguarde alguns segundos.');
        t.msgs.push({ f: 'p', t: t0, x: text }); t.updated = t0; t.unreadS = true; t.unreadP = false; if (t.status !== 'andamento') { t.status = 'aberto'; delete t.closedAt; } touch(t); return viewP(t);
      }
      case 'close': { const t = T.get(String(body.id || '')); if (!t || t.pid !== p.id) throw new HttpError(404, 'Pedido não encontrado'); t.status = 'resolvido'; t.closedAt = t0; t.updated = t0; t.byPlayer = true; touch(t); return viewP(t); }
      case 'rate': { const t = T.get(String(body.id || '')); if (!t || t.pid !== p.id) throw new HttpError(404, 'Pedido não encontrado'); const r = Math.max(1, Math.min(5, Math.floor(+body.stars) || 0)); if (!r || t.status !== 'resolvido' || t.rating) throw new HttpError(400, 'Não é possível avaliar'); t.rating = r; touch(t); return viewP(t); }
    }
    throw new HttpError(404, 'Rota não encontrada');
  }
  const unreadOf = p => { if (!ready) return 0; let n = 0; for (const t of T.values()) if (t.pid === p.id && t.unreadP) n++; return n; };

  /* ---------- equipe (painel /admin) ---------- */
  const row = t => ({ id: t.id, cat: t.cat, catName: SUP_CATS[t.cat], subject: t.subject, status: t.status, prio: t.prio, name: t.name, pid: t.pid, created: t.created, updated: t.updated, newMsg: !!t.unreadS, n: t.msgs.length, rating: t.rating || 0, assignee: t.assignee || '' });
  function admin(route, body, q, actor) {
    const t0 = now(), who = String(actor || 'admin');
    switch (route) {
      case 'sup-list': {
        sweep(); let l = [...T.values()]; const s = String(q.status || ''), c = String(q.cat || ''), term = String(q.q || '').toLowerCase().trim();
        if (s === 'abertos') l = l.filter(t => t.status !== 'resolvido'); else if (s) l = l.filter(t => t.status === s);
        if (c) l = l.filter(t => t.cat === c); if (term) l = l.filter(t => t.id.toLowerCase() === term || t.id.toLowerCase() === 's-' + term || t.name.toLowerCase().includes(term) || t.subject.toLowerCase().includes(term) || t.pid.startsWith(term));
        const rank = t => (t.unreadS ? 0 : 1) * 1e15 + (t.prio === 'alta' ? 0 : 1) * 1e14 + t.updated;
        l.sort((a, b) => rank(a) - rank(b));
        const all = [...T.values()], day = t0 - 86400000, wk = t0 - 7 * 86400000;
        const fr = all.filter(t => t.created > wk).map(t => { const m = t.msgs.find(x => x.f === 's'); return m ? m.t - t.created : null; }).filter(x => x != null).sort((a, b) => a - b);
        const rt = all.filter(t => t.rating && t.created > t0 - 30 * 86400000).map(t => t.rating);
        return { total: l.length, tickets: l.slice(0, 80).map(row), cats: SUP_CATS,
          stats: { abertos: all.filter(t => t.status === 'aberto').length, novos: all.filter(t => t.unreadS).length, andamento: all.filter(t => t.status === 'andamento').length, aguardando: all.filter(t => t.status === 'aguardando').length, resolvidosHoje: all.filter(t => t.status === 'resolvido' && (t.closedAt || 0) > day).length, primeiraRespostaMs: fr.length ? fr[Math.floor(fr.length / 2)] : null, nota: rt.length ? Math.round(rt.reduce((a, b) => a + b, 0) / rt.length * 10) / 10 : null, avaliacoes: rt.length } };
      }
      case 'sup-get': {
        const t = T.get(String(q.id || '')); if (!t) throw new HttpError(404, 'Pedido não encontrado');
        if (t.unreadS) { t.unreadS = false; touch(t); }
        const p = players.get(t.pid); return { ...row(t), msgs: t.msgs, notes: t.notes, ctx: t.ctx, closedAt: t.closedAt || 0, player: p ? { id: p.id, nome: p.name, trofeus: p.trophies, partidas: p.matches, regiao: p.region || '', mutado: !!(p.mod && p.mod.mute > t0), banido: !!(p.mod && (p.mod.sanctions || []).some(s => s.status === 'active' && s.kind === 'ban')) } : null, other: [...T.values()].filter(x => x.pid === t.pid && x.id !== t.id).slice(0, 5).map(row) };
      }
      case 'sup-reply': {
        const t = T.get(String(body.id || '')); if (!t) throw new HttpError(404, 'Pedido não encontrado'); const text = clean(body.text, MAX_TEXT); if (text.length < 2) throw new HttpError(400, 'Escreva a resposta');
        t.msgs.push({ f: 's', t: t0, x: text, by: clean(body.by, 24) || 'Suporte CyberArena' }); t.updated = t0; t.unreadP = true; t.unreadS = false;
        const st = ['andamento', 'aguardando', 'resolvido'].includes(body.status) ? body.status : (t.status === 'aberto' ? 'andamento' : t.status); t.status = st; if (st === 'resolvido') t.closedAt = t0; else delete t.closedAt;
        touch(t); audit(who, 'sup:responder', { id: t.id, status: st }); return { ok: true };
      }
      case 'sup-set': {
        const t = T.get(String(body.id || '')); if (!t) throw new HttpError(404, 'Pedido não encontrado'); const ch = {};
        if (SUP_STATUS[body.status] && body.status !== t.status) { t.status = body.status; if (body.status === 'resolvido') t.closedAt = t0; else delete t.closedAt; ch.status = body.status; if (body.status === 'resolvido') t.unreadP = true; }
        if (['baixa', 'normal', 'alta'].includes(body.prio) && body.prio !== t.prio) { t.prio = body.prio; ch.prio = body.prio; }
        if (typeof body.assignee === 'string') { t.assignee = clean(body.assignee, 24); ch.assignee = t.assignee; }
        if (SUP_CATS[body.cat] && body.cat !== t.cat) { t.cat = body.cat; ch.cat = body.cat; }
        if (Object.keys(ch).length) { t.updated = t0; touch(t); audit(who, 'sup:alterar', { id: t.id, ...ch }); } return { ok: true };
      }
      case 'sup-note': { const t = T.get(String(body.id || '')); if (!t) throw new HttpError(404, 'Pedido não encontrado'); const x = clean(body.text, 800); if (x.length < 2) throw new HttpError(400, 'Escreva a nota'); t.notes.push({ t: t0, by: who, x }); touch(t); audit(who, 'sup:nota', { id: t.id }); return { ok: true }; }
    }
    return undefined;
  }
  return { load, save, handle, admin, unreadOf, sweep, size: () => T.size, isReady: () => ready, state: T };
}
