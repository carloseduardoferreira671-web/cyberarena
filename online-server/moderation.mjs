/* CyberArena · MODERAÇÃO: denúncias → caso de investigação → bots "sentinela" analisam a conta durante dias →
   punição proporcional à gravidade, com escada de reincidência, apelo e auditoria.
   Princípios de segurança (para não punir inocentes):
   • Denúncias SOZINHAS nunca banem (teto de 30 pts, e o ban exige 60+). Precisa de prova objetiva dos sentinelas.
   • Punição forte exige corroboração (2 fontes de prova, ou 1 prova "forte" como vitória impossível).
   • Os bots só aplicam sozinhos até o degrau `autoMaxStep`; acima disso aplicam o degrau máximo e pedem revisão humana.
   • Ban permanente NUNCA é automático. Ameaça grave / segurança de menores sempre vai para um humano.
   • Todo castigo tem motivo, prazo, apelo e fica no registro de auditoria. */
import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';

const H = 3600000, D = 24 * H;

/* ====================== TABELAS DE PUNIÇÃO E TEMPO (editáveis) ====================== */
export const CATS = {
  hack: 'Cheat / hack / exploração', chat: 'Chat ofensivo', nome: 'Nome inadequado', conluio: 'Conluio / boost de ranking',
  spam: 'Spam / golpe / venda de conta', seguranca: 'Ameaça / segurança (assédio grave, menores)',
};
export const REPORT_CATS = ['hack', 'chat', 'nome', 'conluio', 'spam', 'seguranca'];
/* Escada por categoria: degrau 0 = aviso … O degrau sobe com a PONTUAÇÃO das provas e com a REINCIDÊNCIA (strikes). */
export const LADDER = {
  hack:    [{ k: 'warn' }, { k: 'rankban', h: 72 }, { k: 'ban', h: 168 }, { k: 'ban', h: 720 }, { k: 'ban', h: 2160 }, { k: 'ban', h: 8760, perm: true }],
  conluio: [{ k: 'warn' }, { k: 'rankban', h: 72, rb: true }, { k: 'rankban', h: 336, rb: true }, { k: 'ban', h: 720 }, { k: 'ban', h: 2160 }, { k: 'ban', h: 8760, perm: true }],
  chat:    [{ k: 'warn' }, { k: 'mute', h: 24 }, { k: 'mute', h: 72 }, { k: 'mute', h: 168 }, { k: 'mute', h: 720 }, { k: 'ban', h: 720 }],
  spam:    [{ k: 'warn' }, { k: 'mute', h: 6 }, { k: 'mute', h: 24 }, { k: 'mute', h: 72 }, { k: 'mute', h: 168 }, { k: 'ban', h: 168 }],
  nome:    [{ k: 'rename' }, { k: 'rename', mute: 24 }, { k: 'rename', mute: 72 }, { k: 'ban', h: 72 }, { k: 'ban', h: 168 }, { k: 'ban', h: 720 }],
  seguranca: [{ k: 'mute', h: 168 }, { k: 'mute', h: 168 }, { k: 'mute', h: 168 }, { k: 'mute', h: 168 }, { k: 'mute', h: 168 }, { k: 'mute', h: 168 }],   // só precaução: decisão é humana
};
export const SCORE_STEPS = [20, 40, 60, 80, 100, 140];   // pontos mínimos para degrau 0..5 (< 20 = arquivar)
export const TIME = {
  window: 72 * H,            // janela padrão em que os sentinelas observam a conta denunciada
  windowLong: 7 * D,         // janela para casos graves (3+ denunciantes ponderados) ou reincidentes
  windowFast: 6 * H,         // prova objetiva muito forte: decide em até 6h
  extend: 24 * H,            // cada nova denúncia durante o caso estende a janela (até windowLong)
  reportCooldown: 24 * H,    // mesmo denunciante → mesmo alvo
  reportBlock: 7 * D,        // denunciante com denúncias falsas repetidas fica bloqueado
  strikeLife: 90 * D, warnLife: 30 * D, cleanBonus: 30 * D,   // validade dos strikes; 30 dias limpo apaga 1 strike
  chatKeep: 14 * D, caseKeep: 180 * D, noticeKeep: 30 * D,
  tick: Number(process.env.MOD_TICK_MS) || 10 * 60 * 1000,    // ciclo dos sentinelas
};
const DEFAULT_CFG = { auto: true, autoMaxStep: 3, minMatchesToReport: 5, maxReportsPerDay: 5 };

/* ====================== SENTINELAS: listas de texto (edite em DATA_DIR/mod_words.json) ====================== */
const WORDS = {
  insult: ['porra', 'caralho', 'puta', 'fdp', 'filho da puta', 'merda', 'bosta', 'cuzao', 'arrombad', 'otario', 'idiota', 'imbecil', 'babaca', 'trouxa', 'vagabund', 'desgraca', 'lixo humano', 'fuck', 'shit', 'bitch', 'asshole', 'dumbass', 'stfu', 'motherfucker'],
  hate: ['nigger', 'nigga', 'faggot', 'tranny', 'retard', 'viado', 'sapatao', 'macaco imundo', 'volta pra senzala', 'hitler tinha razao', 'gas them', 'morte aos gays', 'raca inferior'],
  threat: ['vou te achar', 'sei onde voce mora', 'sei onde vc mora', 'sei onde voce estuda', 'vou explodir a escola', 'vou explodir', 'se mata', 'se mate', 'kys', 'kill yourself', 'i know where you live', 'vou ate sua casa'],   // 'vou te matar' etc. é fala comum de jogo: não entra
  sexual: ['nudes', 'nude', 'manda foto', 'manda fotos', 'foto pelada', 'manda nude', 'send nudes', 'sexo com voce'],   // 'pelada' (futebol) fica de fora
  scam: ['vendo conta', 'compro conta', 'vendo moedas', 'pix', 'paypal', 'hack gratis', 'mod apk', 'robux', 'giftcard', 'gift card', 'cheat gratis', 'discord.gg'],
  impers: ['admin', 'moderador', 'moderator', 'cyberarena', 'cyber arena', 'staff', 'suporte', 'oficial', 'developer', 'dono'],
};
const RX = { phone: /(?:\+?55)?\s?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}/, email: /[\w.+-]+@[\w-]+\.[\w.]+/, cpf: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, url: /(https?:\/\/|www\.)\S+/i };
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[01345 7@$!]/g, c => LEET[c] ?? c).replace(/(.)\1{2,}/g, '$1$1').replace(/[^a-z0-9 .]/g, ' ').replace(/\s+/g, ' ').trim();
const squash = s => norm(s).replace(/ /g, '');

/* ====================== CATÁLOGO DOS SENTINELAS (pontos e tetos por sentinela) ====================== */
const DET = {   // cap = máximo de pontos que ESTE sentinela soma num caso; strong = prova objetiva
  'S-DURACAO':   { cat: 'hack', cap: 120, strong: true, name: 'Sentinela de Duração' },
  'S-VELOCIDADE': { cat: 'hack', cap: 60, name: 'Sentinela de Velocidade' },
  'S-ESTATISTICA': { cat: 'hack', cap: 40, name: 'Sentinela de Estatística' },
  'S-CONLUIO':   { cat: 'conluio', cap: 100, strong: true, name: 'Sentinela de Conluio' },
  'S-CHAT-OFENSA': { cat: 'chat', cap: 40, name: 'Sentinela de Chat (ofensas)' },
  'S-CHAT-ODIO': { cat: 'chat', cap: 90, strong: true, name: 'Sentinela de Chat (ódio)' },
  'S-CHAT-AMEACA': { cat: 'seguranca', cap: 105, strong: true, name: 'Sentinela de Ameaças' },
  'S-CHAT-DADOS': { cat: 'seguranca', cap: 60, name: 'Sentinela de Dados Pessoais' },
  'S-CHAT-SEXUAL': { cat: 'seguranca', cap: 80, strong: true, name: 'Sentinela de Segurança de Menores' },
  'S-CHAT-SPAM': { cat: 'spam', cap: 50, name: 'Sentinela de Spam/Golpe' },
  'S-NOME':      { cat: 'nome', cap: 120, strong: true, name: 'Sentinela de Nome' },
  'S-DENUNCIAS': { cat: null, cap: 30, name: 'Volume de denúncias' },   // cat = a mais denunciada; nunca passa de 30
};

/* ====================== helper ====================== */
class Bad extends Error { constructor(m, s = 400, extra) { super(m); this.status = s; this.extra = extra; } }
const safeEq = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };

export function createModeration({ players, markDirty, sid, persist, now = () => Date.now(), cleanName, adminToken = '' }) {
  const S = { cases: new Map(), audit: [], appeals: [], cfg: { ...DEFAULT_CFG }, seq: 1 };
  let words = WORDS, dirtyM = false, byShort = new Map();
  const touchM = () => { dirtyM = true; };
  const id = p => p.id;
  const find = x => { x = String(x || ''); if (players.has(x)) return players.get(x); if (byShort.has(x)) return byShort.get(x); if (x.length >= 6 && x.length <= 16) { for (const p of players.values()) if (sid(p) === x.slice(0, 8)) { byShort.set(x, p); return p; } } return null; };
  const M = p => (p.mod ||= { strikes: [], sanctions: [], chat: [], notices: [], rep: { ok: 0, bad: 0, blocked: 0, last: {}, day: 0, n: 0 }, excl: 0, mute: 0, nameChk: '', cleanSince: now() });
  const act = (arr, t) => arr.filter(s => s.status === 'active' && (!s.until || s.until > t));

  /* ---------- persistência do estado de moderação (casos, apelos, auditoria, config) ---------- */
  async function load() { try { const raw = await persist.read(); if (raw) { const j = JSON.parse(raw); S.cases = new Map((j.cases || []).map(c => [c.id, c])); S.audit = j.audit || []; S.appeals = j.appeals || []; S.cfg = { ...DEFAULT_CFG, ...(j.cfg || {}) }; S.seq = j.seq || 1; if (j.words) words = { ...WORDS, ...j.words }; } } catch (e) { console.error('moderação: não consegui carregar', e.message); } }
  const snapshot = () => ({ cases: [...S.cases.values()], audit: S.audit.slice(-5000), appeals: S.appeals, cfg: S.cfg, seq: S.seq });
  function restore(j) { S.cases = new Map((j.cases || []).map(c => [c.id, c])); S.audit = j.audit || []; S.appeals = j.appeals || []; S.cfg = { ...DEFAULT_CFG, ...(j.cfg || {}) }; S.seq = j.seq || 1; touchM(); }
  async function save() { if (!dirtyM) return; dirtyM = false; try { await persist.write(JSON.stringify(snapshot())); } catch (e) { dirtyM = true; console.error('moderação: falha ao salvar', e.message); } }
  const audit = (actor, action, data = {}) => { S.audit.push({ t: now(), actor, action, ...data }); if (S.audit.length > 6000) S.audit.splice(0, 1000); touchM(); };
  const notice = (p, kind, text) => { const m = M(p); m.notices.push({ id: randomBytes(4).toString('hex'), t: now(), kind, text }); if (m.notices.length > 20) m.notices.shift(); markDirty(); };

  /* ====================== DENÚNCIAS ====================== */
  const reliability = r => Math.max(0.3, Math.min(1, 0.3 + 0.7 * (r.ok + 1) / (r.ok + r.bad + 2)));
  function report(rp, body) {
    const t = now(), m = M(rp), r = m.rep, cat = String(body.cat || ''); if (!REPORT_CATS.includes(cat)) throw new Bad('Motivo inválido');
    if (rp.matches < S.cfg.minMatchesToReport) throw new Bad(`Jogue pelo menos ${S.cfg.minMatchesToReport} partidas para poder denunciar`, 403);
    if (r.blocked > t) throw new Bad('Suas denúncias estão temporariamente pausadas por excesso de denúncias sem violação', 403);
    const tg = find(body.target); if (!tg) throw new Bad('Jogador não encontrado', 404); if (tg.id === rp.id) throw new Bad('Você não pode denunciar a si mesmo');
    const day = Math.floor(t / D); if (r.day !== day) { r.day = day; r.n = 0; } if (r.n >= S.cfg.maxReportsPerDay) throw new Bad('Limite diário de denúncias atingido', 429);
    if (t - (r.last[tg.id] || 0) < TIME.reportCooldown) throw new Bad('Você já denunciou este jogador hoje. Nossos sentinelas já estão analisando.', 429);
    r.last[tg.id] = t; r.n++; for (const k of Object.keys(r.last)) if (t - r.last[k] > 3 * D) delete r.last[k];
    const w = +(reliability(r) * (rp.matches < 15 ? 0.5 : 1)).toFixed(2), note = String(body.note || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 200);
    let c = [...S.cases.values()].find(x => x.sid === tg.id && x.status === 'monitoring');
    if (!c) {
      c = { id: 'C' + (S.seq++).toString(36).toUpperCase().padStart(4, '0'), sid: tg.id, tname: tg.name, status: 'monitoring', opened: t, windowEnd: t + TIME.window, reports: [], findings: [], keys: {}, caps: {}, snap: [], needsReview: false, decision: null, seen: { chat: 0 } };
      S.cases.set(c.id, c); audit('sistema', 'caso_aberto', { case: c.id, alvo: sid(tg), cat });
    }
    c.reports.push({ by: rp.id, byName: rp.name, w, cat, note, t });
    const prior = M(tg).strikes.some(s => s.until > t), W = c.reports.reduce((a, x) => a + x.w, 0), cap = c.opened + TIME.windowLong;
    c.windowEnd = (prior || W >= 3) ? cap : Math.min(cap, Math.max(c.windowEnd, t + TIME.extend));   // caso grave/reincidente: observa 7 dias; senão +24h a cada nova denúncia
    if (['chat', 'spam', 'seguranca', 'nome'].includes(cat)) snapshotChat(c, tg);
    touchM(); markDirty(); analyze(c); if (c.status === 'monitoring') maybeFast(c);
    return { ok: true, msg: 'Denúncia recebida. Nossos sentinelas vão analisar a conta nos próximos dias. Obrigado por ajudar!' };
  }
  function snapshotChat(c, tg) { const have = new Set(c.snap.map(x => x.t + x.x)); for (const l of M(tg).chat.slice(-20)) if (!have.has(l.t + l.x)) c.snap.push({ t: l.t, x: l.x, r: l.r }); if (c.snap.length > 60) c.snap.splice(0, c.snap.length - 60); }

  /* ====================== SENTINELAS ====================== */
  function addFinding(c, code, key, pts, detail, extra = {}) {
    if (c.keys[key]) return false; const d = DET[code], used = c.caps[code] || 0, add = Math.max(0, Math.min(pts, d.cap - used)); c.keys[key] = 1; if (add <= 0) return false;
    c.caps[code] = used + add; c.findings.push({ t: now(), code, cat: extra.cat || d.cat, pts: add, strong: !!(d.strong && (extra.strong ?? true)), detail, ...(extra.h ? { h: extra.h } : {}) }); touchM(); return true;
  }
  const hasTerm = (txt, list) => { const n = ' ' + norm(txt) + ' ', q = ' ' + squash(txt) + ' '; return list.find(w => { const nw = norm(w); return n.includes(' ' + nw + ' ') || n.includes(nw) && nw.length >= 6 || squash(w).length >= 5 && q.includes(squash(w)); }); };

  function scanChat(c, p) {
    const m = M(p), t0 = c.seen.chat; let top = t0;
    for (const l of m.chat) {
      if (l.t <= t0) continue; top = Math.max(top, l.t); const x = l.x, k = 'c:' + l.t;
      let hit;
      if ((hit = hasTerm(x, words.threat))) addFinding(c, 'S-CHAT-AMEACA', k + 'T', 35, `ameaça/incitação: "${hit}" em "${x.slice(0, 60)}"`);
      if ((hit = hasTerm(x, words.hate))) addFinding(c, 'S-CHAT-ODIO', k + 'H', 30, `discriminação/ódio: "${hit}" em "${x.slice(0, 60)}"`);
      if ((hit = hasTerm(x, words.sexual))) addFinding(c, 'S-CHAT-SEXUAL', k + 'X', 40, `conteúdo sexual/aliciamento: "${hit}"`);
      if (/quantos anos/.test(norm(x)) && /(whats|zap|insta|privado|snap|telegram|foto)/.test(norm(x))) addFinding(c, 'S-CHAT-SEXUAL', k + 'Y', 40, 'padrão de aliciamento (idade + contato privado)');
      if (RX.phone.test(x) || RX.email.test(x) || RX.cpf.test(x)) addFinding(c, 'S-CHAT-DADOS', k + 'D', 30, 'dado pessoal (telefone/e-mail/CPF) no chat');
      if ((hit = hasTerm(x, words.scam)) || RX.url.test(x)) addFinding(c, 'S-CHAT-SPAM', k + 'S', 15, `spam/golpe: "${hit || 'link'}"`);
      if ((hit = hasTerm(x, words.insult))) addFinding(c, 'S-CHAT-OFENSA', k + 'I', 4, `ofensa: "${hit}"`);
    }
    // flood: 8+ mensagens em 20 s
    const ts = m.chat.map(l => l.t); for (let i = 0; i + 7 < ts.length; i++) if (ts[i + 7] - ts[i] <= 20000) { addFinding(c, 'S-CHAT-SPAM', 'flood:' + Math.floor(ts[i] / 60000), 10, 'flood de mensagens (8+ em 20 s)'); break; }
    c.seen.chat = top;
  }
  function scanMatches(c, p) {
    const h = p.hist || [], t = now(), hour = h.filter(x => t - x.t < H), day = h.filter(x => t - x.t < D);
    for (const x of h) if (t - x.t < 14 * D && x.pl === 1 && x.dur && x.dur < 90) { x.sus = 1; addFinding(c, 'S-DURACAO', 'dur:' + x.t, 40, `vitória em ${x.dur}s (impossível sem manipular bots)`, { h: x.t }); }
    for (const x of h) if (t - x.t < 14 * D && x.k >= 10 && x.dur && x.dur < 150) { x.sus = 1; addFinding(c, 'S-DURACAO', 'kdur:' + x.t, 25, `${x.k} abates em ${x.dur}s`, { h: x.t }); }
    if (hour.length > 11) addFinding(c, 'S-VELOCIDADE', 'vel:' + Math.floor(t / H), 25, `${hour.length} partidas em 1 hora (humanamente impossível)`, { strong: false });
    const gain = day.reduce((a, x) => a + Math.max(0, x.d), 0); if (gain > 700) addFinding(c, 'S-VELOCIDADE', 'gain:' + Math.floor(t / D), 25, `+${gain} troféus em 24h`, { strong: false });
    const wins = day.filter(x => x.pl === 1).length; if (wins >= 14) addFinding(c, 'S-VELOCIDADE', 'win:' + Math.floor(t / D), 20, `${wins} vitórias em 24h`, { strong: false });
    if (p.matches >= 40) { const wr = p.wins / p.matches; if (wr > 0.9) addFinding(c, 'S-ESTATISTICA', 'wr90', 40, `taxa de vitória ${(wr * 100).toFixed(0)}% em ${p.matches} partidas`, { strong: false }); else if (wr > 0.75) addFinding(c, 'S-ESTATISTICA', 'wr75', 20, `taxa de vitória ${(wr * 100).toFixed(0)}% em ${p.matches} partidas`, { strong: false }); }
  }
  function scanCollusion(c, p) {
    const t = now(), pair = new Map();
    for (const x of (p.hist || [])) { if (t - x.t > 7 * D || !x.w || !x.rm || x.pl > 2) continue; for (const ws of x.w) { const q = find(ws); if (!q) continue; const e = (q.hist || []).find(y => y.rm === x.rm); if (e && e.pl >= 14) { const a = pair.get(q.id) || { q, n: 0, ts: [] }; a.n++; a.ts.push(x.t); pair.set(q.id, a); x.sus = 1; } } }
    for (const { q, n, ts } of pair.values()) if (n >= 4) { addFinding(c, 'S-CONLUIO', 'pair:' + q.id, n >= 8 ? 80 : 45, `${n} partidas onde ele(a) vence e ${q.name} morre cedo (7 dias)`); linkCase(q, c, n); }
  }
  function linkCase(q, from, n) { const t = now(); if ([...S.cases.values()].some(x => x.sid === q.id && x.status === 'monitoring')) return; const c = { id: 'C' + (S.seq++).toString(36).toUpperCase().padStart(4, '0'), sid: q.id, tname: q.name, status: 'monitoring', opened: t, windowEnd: t + TIME.window, reports: [], findings: [], keys: {}, caps: {}, snap: [], needsReview: false, decision: null, seen: { chat: 0 }, linked: from.id, src: 'sentinela' }; S.cases.set(c.id, c); audit('sistema', 'caso_aberto_por_conluio', { case: c.id, ligado: from.id }); }
  function scanName(c, p) { const bad = nameProblem(p.name); if (bad) addFinding(c, 'S-NOME', 'nm:' + p.name, 60, `nome "${p.name}": ${bad}`); }
  function nameProblem(n) { if (hasTerm(n, words.hate)) return 'discriminação'; if (hasTerm(n, words.insult)) return 'palavrão/ofensa'; if (hasTerm(n, words.sexual)) return 'conteúdo sexual'; if (hasTerm(n, words.impers)) return 'finge ser equipe/oficial'; if (RX.phone.test(n) || RX.email.test(n) || RX.cpf.test(n) || RX.url.test(n)) return 'dado pessoal/link'; return ''; }
  function scanReports(c) {
    const by = {}; const seen = new Set(); let W = 0; for (const r of c.reports) { if (seen.has(r.by)) continue; seen.add(r.by); W += r.w; by[r.cat] = (by[r.cat] || 0) + r.w; }
    const cat = Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0]; if (!cat) return; const pts = W >= 8 ? 30 : W >= 4 ? 20 : W >= 2 ? 10 : W >= 1 ? 4 : 2;
    c.findings = c.findings.filter(f => f.code !== 'S-DENUNCIAS');
    c.findings.push({ t: now(), code: 'S-DENUNCIAS', cat, pts, strong: false, detail: `${seen.size} denunciante(s), peso ${W.toFixed(1)}, motivo mais citado: ${CATS[cat]}` });
  }
  function analyze(c) {
    const p = players.get(c.sid); if (!p) return; M(p); const before = c.findings.length;
    scanReports(c); scanName(c, p); scanChat(c, p); scanMatches(c, p); scanCollusion(c, p);
    if (c.findings.some(f => ['S-CHAT-AMEACA', 'S-CHAT-SEXUAL'].includes(f.code))) escalate(c, p);
    c.lastRun = now(); return c.findings.length - before;
  }
  function escalate(c, p) {   // ameaça grave / segurança de menores: silencia por precaução e manda para humano. NUNCA ban automático.
    if (c.needsReview && c.precaution) return; c.needsReview = true; c.precaution = true; c.priority = 'critica';
    applySanction(p, { kind: 'mute', hours: 168, cat: 'seguranca', step: 0, caseId: c.id, reason: 'Silenciado preventivamente enquanto a moderação analisa mensagens graves.', auto: true, tag: 'precaucao' });
    audit('sentinela', 'escalado_para_humano', { case: c.id, motivo: 'segurança' });
  }
  function maybeFast(c) { const strong = c.findings.filter(f => f.strong).reduce((a, f) => a + f.pts, 0); if (strong >= 100 && c.status === 'monitoring') { c.windowEnd = Math.min(c.windowEnd, now() + TIME.windowFast); } }

  /* ====================== DECISÃO ====================== */
  function tally(c) {
    const by = {}; for (const f of c.findings) if (f.cat) by[f.cat] = (by[f.cat] || 0) + f.pts;
    const entries = Object.entries(by).sort((a, b) => b[1] - a[1]); const cat = entries[0]?.[0] || null, score = entries[0]?.[1] || 0;
    const codes = new Set(c.findings.filter(f => f.cat === cat && f.code !== 'S-DENUNCIAS').map(f => f.code)); const strong = c.findings.some(f => f.cat === cat && f.strong);
    const W = [...new Set(c.reports.map(r => r.by))].length; const reportsW = c.reports.reduce((a, r) => a + r.w, 0);
    const sources = codes.size + (reportsW >= 3 ? 1 : 0);
    return { cat, score, strong, sources, by };
  }
  const stepFromScore = s => { let k = -1; SCORE_STEPS.forEach((v, i) => { if (s >= v) k = i; }); return k; };
  const strikesNow = (p, t) => M(p).strikes.filter(s => s.until > t).length;
  function decide(c, why = 'fim da janela') {
    const p = players.get(c.sid), t = now(); if (!p) { c.status = 'closed'; c.closedAt = t; return; }
    const tl = tally(c); let step = stepFromScore(tl.score), note = [];
    const objective = c.findings.some(f => f.code !== 'S-DENUNCIAS' && f.cat === tl.cat);
    if (!objective) { if (step >= 0) { note.push('só havia denúncias, sem prova dos sentinelas: denúncias sozinhas não punem'); const W = c.reports.reduce((a, r) => a + r.w, 0); if (W >= 4 && tl.cat !== 'nome') c.needsReview = true; } step = -1; }
    if (step >= 0 && tl.cat) { const bump = Math.min(2, strikesNow(p, t)); if (bump) { step += bump; note.push(`+${bump} por reincidência`); } }
    if (step >= 3 && !(tl.sources >= 2 || tl.strong)) { step = 2; c.needsReview = true; note.push('prova insuficiente para punição forte: limitado ao degrau 2'); }
    if (tl.cat === 'seguranca') { c.needsReview = true; c.priority = 'critica'; }
    const lad = LADDER[tl.cat || 'chat'] || LADDER.chat; step = Math.min(step, lad.length - 1);
    let applied = Math.min(step, S.cfg.autoMaxStep); if (step > applied) { c.needsReview = true; note.push(`recomendado degrau ${step}, aplicado degrau ${applied} até revisão humana`); }
    if (lad[applied]?.perm) { applied = Math.max(0, applied - 1); c.needsReview = true; note.push('ban permanente exige confirmação humana'); }
    const dec = { at: t, why, cat: tl.cat, score: tl.score, step: step, applied: step < 0 ? -1 : applied, sources: tl.sources, strong: tl.strong, note: note.join('; '), auto: true };
    c.decision = dec; c.status = c.needsReview ? 'pendente_revisao' : 'decidido'; c.closedAt = t;
    if (step < 0) { c.status = c.needsReview ? 'pendente_revisao' : 'arquivado'; settleReporters(c, false); audit('sentinela', 'arquivado', { case: c.id, score: tl.score }); touchM(); return; }
    if (S.cfg.auto || tl.cat === 'seguranca') { applyFromLadder(p, c, tl.cat, applied, true); settleReporters(c, true); } else { c.status = 'pendente_revisao'; c.needsReview = true; }
    audit('sentinela', 'decisao', { case: c.id, cat: tl.cat, score: tl.score, degrau: applied }); touchM();
  }
  function settleReporters(c, ok, penalize = false) {   // penalize: só quando um HUMANO confirma que a denúncia era falsa; falta de prova não pune o denunciante
    const seen = new Set(); for (const r of c.reports) { if (seen.has(r.by)) continue; seen.add(r.by); const q = players.get(r.by); if (!q) continue; const rr = M(q).rep; if (ok) rr.ok++; else if (penalize) { rr.bad++; if (rr.bad >= 5 && rr.bad > rr.ok * 3) rr.blocked = now() + TIME.reportBlock; }
      notice(q, 'thanks', ok ? 'Analisamos sua denúncia e tomamos as medidas cabíveis. Obrigado por ajudar a manter a arena justa!' : 'Analisamos sua denúncia e não encontramos violação até o momento. Obrigado por avisar.'); }
  }

  /* ====================== SANÇÕES ====================== */
  function applyFromLadder(p, c, cat, step, auto, reasonExtra = '') { const e = LADDER[cat][step]; return applySanction(p, { kind: e.k === 'warn' ? 'warn' : e.k, hours: e.h || 0, cat, step, caseId: c.id, auto, rollback: !!e.rb || (cat === 'hack' && step >= 1), rename: e.k === 'rename', muteH: e.mute, reason: `${CATS[cat]} — degrau ${step + 1}/${LADDER[cat].length}${reasonExtra}` }); }
  function applySanction(p, o) {
    const t = now(), m = M(p); let until = o.hours ? t + o.hours * H : 0, kind = o.kind, text;
    if (kind === 'rename') { const old = p.name; (m.badNames ||= []).unshift(old); m.badNames.length = Math.min(m.badNames.length, 8); p.name = 'Cyber' + Math.floor(1000 + Math.random() * 9000); m.nameChk = p.name; kind = o.muteH ? 'mute' : 'warn'; until = o.muteH ? t + o.muteH * H : 0; notice(p, 'rename', `Seu nome "${old}" violou as regras e foi trocado. Escolha um nome adequado.`); }
    if (o.rollback) { const lost = rollbackTrophies(p); if (lost) o.lost = lost; }
    const s = { id: 'S' + randomBytes(3).toString('hex'), kind, until, cat: o.cat, step: o.step, reason: o.reason, caseId: o.caseId, t, status: kind === 'warn' ? 'expired' : 'active', auto: !!o.auto, tag: o.tag || '', lost: o.lost || 0, appealed: false, pendingPerm: !!o.perm };
    m.sanctions.unshift(s); if (m.sanctions.length > 40) m.sanctions.pop();
    if (!o.tag) m.strikes.push({ t, until: t + (kind === 'warn' ? TIME.warnLife : TIME.strikeLife), cat: o.cat, s: s.id }); m.cleanSince = t;
    recompute(p);
    const when = until ? `até ${new Date(until).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (BRT)` : '';
    text = { warn: `Aviso: ${CATS[o.cat]}. Novas infrações levam a punições maiores.`, mute: `Você está silenciado (chat) ${when}. Motivo: ${CATS[o.cat]}.`, rankban: `Suspensão do ranqueado ${when}: sem troféus e fora do ranking. Motivo: ${CATS[o.cat]}.${s.lost ? ' ' + s.lost + ' troféus ganhos de forma irregular foram removidos.' : ''}`, ban: `Conta suspensa ${when}. Motivo: ${CATS[o.cat]}.` }[kind] || 'Medida aplicada.';
    notice(p, 'sanction', text + (kind !== 'warn' ? ' Você pode apelar na tela da conta.' : '')); markDirty(); touchM(); return s;
  }
  function rollbackTrophies(p) { let lost = 0; for (const x of p.hist || []) if (x.sus && x.d > 0 && !x.rb) { x.rb = 1; lost += x.d; if (x.rk) { if (p.rk) p.rk.rp = Math.max(0, p.rk.rp - x.d); continue; } const ch = x.ch; if (p.ct && ch in p.ct) p.ct[ch] = Math.max(0, p.ct[ch] - x.d); p.trophies = Math.max(0, p.trophies - x.d); } return lost; }
  function recompute(p) { const t = now(), m = M(p); let ex = 0, mu = 0; for (const s of m.sanctions) { if (s.status !== 'active') continue; const u = s.until || 8.64e15; if (u <= t) { s.status = 'expired'; continue; } if (s.kind === 'ban' || s.kind === 'rankban') ex = Math.max(ex, u); if (s.kind === 'mute' || s.kind === 'ban') mu = Math.max(mu, u); } m.excl = ex; m.mute = mu; }
  const banOf = (p, t = now()) => M(p).sanctions.find(s => s.status === 'active' && s.kind === 'ban' && (!s.until || s.until > t));
  const view = s => s && ({ id: s.id, kind: s.kind, cat: s.cat, catName: CATS[s.cat], until: s.until, reason: s.reason, canAppeal: !s.appealed && s.kind !== 'warn', t: s.t, lost: s.lost, pendingPerm: s.pendingPerm });
  function lift(p, sId, actor, note) { const m = M(p), s = m.sanctions.find(x => x.id === sId); if (!s || s.status !== 'active') return false; s.status = 'lifted'; m.strikes = m.strikes.filter(x => x.s !== sId); recompute(p); notice(p, 'lift', 'Uma punição da sua conta foi revogada após revisão.'); audit(actor, 'punicao_revogada', { alvo: sid(p), sancao: sId, note }); markDirty(); return true; }

  /* ====================== GANCHOS DO SERVIDOR ====================== */
  const isMuted = p => { const m = p.mod; if (!m || !m.mute) return 0; if (m.mute > now()) return m.mute; recompute(p); return 0; };
  const rankFrozen = p => { const m = p.mod; return !!(m && m.excl > now()); };
  function logChat(p, text, where) {
    const m = M(p), t = now(); m.chat.push({ t, x: String(text).slice(0, 120), r: where }); if (m.chat.length > 40) m.chat.shift();
    const c = [...S.cases.values()].find(x => x.sid === p.id && x.status === 'monitoring'); if (c) { snapshotChat(c, p); analyze(c); }
  }
  const GATE_BLOCK = new Set(['mm/queue', 'room/sync', 'match/finish', 'rank/claim', 'rank/equip', 'rank/use', 'rank/region']);
  function gate(p, route) { const m = p.mod; if (!m || !m.excl) return null; const b = banOf(p); if (!b) return null; if (GATE_BLOCK.has(route) || route.startsWith('social/') || (route.startsWith('club/') && route !== 'club/me' && route !== 'club/leave')) return { error: 'Conta suspensa', ban: view(b) }; return null; }
  function touch(p) {   // chamado em toda requisição autenticada: nome, expiração e notificações
    const m = M(p), t = now(); if (m.nameChk !== p.name) { m.nameChk = p.name; const bad = nameProblem(p.name); if (bad) { applySanction(p, { kind: 'rename', cat: 'nome', step: 0, caseId: '-', auto: true, reason: `Nome impróprio (${bad})`, tag: '' }); audit('sentinela', 'nome_trocado', { alvo: sid(p), motivo: bad }); } }
    if ((m.excl && m.excl <= t) || (m.mute && m.mute <= t)) recompute(p); return p;
  }
  function summary(p) { const m = M(p), t = now(); const a = m.sanctions.filter(s => s.status === 'active' && s.kind !== 'warn' && (!s.until || s.until > t)).map(view); return { active: a, notices: m.notices.length, strikes: m.strikes.filter(s => s.until > t).length }; }
  function status(p) { const m = M(p); return { ...summary(p), notices: m.notices.map(n => ({ id: n.id, kind: n.kind, text: n.text, t: n.t })), history: m.sanctions.slice(0, 10).map(s => ({ ...view(s), status: s.status })), rules: { windows: '72 h (até 7 dias em casos graves)', decay: 'strikes expiram em 90 dias' } }; }
  function ack(p, body) { const m = M(p), ids = Array.isArray(body.ids) ? body.ids : []; m.notices = ids.length ? m.notices.filter(n => !ids.includes(n.id)) : []; markDirty(); return { ok: true }; }
  function appeal(p, body) {
    const m = M(p), s = m.sanctions.find(x => x.id === body.id); if (!s) throw new Bad('Punição não encontrada', 404); if (s.appealed) throw new Bad('Esta punição já foi contestada', 409); if (s.status !== 'active' || s.kind === 'warn') throw new Bad('Só dá para apelar de punições ativas', 409);
    const text = String(body.text || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 400); if (text.length < 15) throw new Bad('Explique melhor (mínimo 15 caracteres)');
    s.appealed = true; const c = S.cases.get(s.caseId), tl = c ? tally(c) : { score: 99, strong: true, sources: 9 };
    const easy = s.step <= 1 && !tl.strong && tl.score < 60 && strikesNow(p, now()) <= 1;   // 1ª infração leve sem prova forte: revisão automática
    const ap = { id: 'A' + (S.seq++).toString(36).toUpperCase().padStart(4, '0'), pid: p.id, pname: p.name, sId: s.id, caseId: s.caseId, text, t: now(), status: 'aberto' };
    if (easy) { ap.status = 'aceito_auto'; ap.note = 'Revisão automática: infração leve, sem prova forte, sem reincidência.'; lift(p, s.id, 'sentinela-revisora', ap.id); S.appeals.push(ap); audit('sentinela-revisora', 'apelo_aceito_auto', { apelo: ap.id }); touchM(); return { ok: true, result: 'aceito', msg: 'Apelo aceito: a punição foi revogada na revisão automática.' }; }
    S.appeals.push(ap); audit(p.name, 'apelo_aberto', { apelo: ap.id }); touchM(); return { ok: true, result: 'em_analise', msg: 'Apelo enviado. A moderação vai analisar.' };
  }

  /* ====================== CICLO DOS SENTINELAS (tempo) ====================== */
  function tick() {
    const t = now(); let n = 0;
    for (const c of S.cases.values()) { if (c.status !== 'monitoring') continue; analyze(c); n++; if (t >= c.windowEnd) decide(c); else { maybeFast(c); if (t >= c.windowEnd) decide(c, 'prova objetiva forte (via rápida)'); } }
    for (const p of players.values()) { const m = p.mod; if (!m) continue; if (m.excl || m.mute) recompute(p);
      m.strikes = m.strikes.filter(s => s.until > t); if (m.strikes.length && t - m.cleanSince > TIME.cleanBonus) { m.strikes.shift(); m.cleanSince = t; }
      m.chat = m.chat.filter(l => t - l.t < TIME.chatKeep); m.notices = m.notices.filter(x => t - x.t < TIME.noticeKeep); for (const s of m.sanctions) if (s.status === 'active' && s.until && s.until <= t) s.status = 'expired'; }
    for (const [k, c] of S.cases) if (c.closedAt && t - c.closedAt > TIME.caseKeep) S.cases.delete(k);
    byShort.clear(); touchM(); return n;
  }
  let timer = null;
  async function start() { await load(); setInterval(() => { try { tick(); } catch (e) { console.error('sentinelas', e); } }, TIME.tick).unref?.(); setInterval(save, 20000).unref?.(); }

  /* ====================== PAINEL DO ADMIN ====================== */
  const fails = new Map();
  const adminOn = () => adminToken && adminToken.length >= 24;
  function adminAuth(token, ip) {
    if (!adminOn()) throw new Bad('Painel desativado: defina ADMIN_TOKEN (24+ caracteres) no servidor', 503);
    const f = fails.get(ip) || { n: 0, until: 0 }; if (f.until > now()) throw new Bad('Muitas tentativas. Aguarde 15 minutos.', 429);
    if (!token || !safeEq(token, adminToken)) { f.n++; if (f.n >= 5) { f.until = now() + 15 * 60000; f.n = 0; } fails.set(ip, f); audit('desconhecido', 'admin_token_errado', { ip: createHash('sha256').update(ip).digest('hex').slice(0, 8) }); throw new Bad('Token inválido', 401); }
    fails.delete(ip); return 'admin';
  }
  const caseBrief = c => { const tl = tally(c); const p = players.get(c.sid); return { id: c.id, sid: sid({ id: c.sid }), alvo: c.tname, status: c.status, cat: tl.cat, catName: CATS[tl.cat], score: tl.score, strong: tl.strong, fontes: tl.sources, reports: c.reports.length, opened: c.opened, windowEnd: c.windowEnd, needsReview: c.needsReview, prioridade: c.priority || (tl.score >= 80 ? 'alta' : tl.score >= 40 ? 'media' : 'baixa'), decisao: c.decision, src: c.src || 'denuncia', online: !!p }; };
  function caseFull(c) {
    const p = players.get(c.sid), tl = tally(c), m = p ? M(p) : null;
    return { ...caseBrief(c), findings: c.findings, reports: c.reports.map(r => ({ por: r.byName, w: r.w, cat: r.cat, note: r.note, t: r.t })), chat: c.snap, porCat: tl.by, linked: c.linked,
      alvoInfo: p ? { id: sid(p), nome: p.name, trofeus: p.trophies, partidas: p.matches, vitorias: p.wins, abates: p.kills, regiao: p.region, strikes: m.strikes.filter(s => s.until > now()).length, sancoes: m.sanctions.slice(0, 8).map(s => ({ ...view(s), status: s.status, auto: s.auto })), recente: (p.hist || []).slice(0, 12).map(x => ({ t: x.t, pl: x.pl, k: x.k, d: x.d, dur: x.dur, sus: !!x.sus })) } : null, recomendado: recommend(c, tl) };
  }
  function recommend(c, tl) { const st = stepFromScore(tl.score); if (st < 0) return 'Arquivar: provas insuficientes.'; const lad = LADDER[tl.cat || 'chat']; const e = lad[Math.min(st, lad.length - 1)]; return `Degrau ${Math.min(st, lad.length - 1) + 1}: ${e.k}${e.h ? ' ' + e.h + 'h' : ''}${tl.strong || tl.sources >= 2 ? '' : ' (faltam provas independentes: cuidado)'}`; }
  function adminHandle(route, body, q, actor = 'admin') {
    const t = now();
    switch (route) {
      case 'overview': { const cs = [...S.cases.values()]; const act = []; for (const p of players.values()) if (p.mod) for (const s of p.mod.sanctions) if (s.status === 'active' && s.kind !== 'warn' && (!s.until || s.until > t)) act.push(s);
        return { auto: S.cfg.auto, monitoring: cs.filter(c => c.status === 'monitoring').length, review: cs.filter(c => c.status === 'pendente_revisao').length, appeals: S.appeals.filter(a => a.status === 'aberto').length, activeSanctions: act.length, decidedToday: cs.filter(c => c.decision && t - c.decision.at < D).length, reports24h: cs.reduce((a, c) => a + c.reports.filter(r => t - r.t < D).length, 0), cfg: S.cfg, tickMin: TIME.tick / 60000, players: players.size }; }
      case 'cases': { const st = q.status || ''; let l = [...S.cases.values()].filter(c => !st || c.status === st || (st === 'abertos' && ['monitoring', 'pendente_revisao'].includes(c.status))); const w = { critica: 3, alta: 2, media: 1, baixa: 0 }; return { cases: l.map(caseBrief).sort((a, b) => (b.needsReview - a.needsReview) || (w[b.prioridade] - w[a.prioridade]) || b.score - a.score).slice(0, 200) }; }
      case 'case': { const c = S.cases.get(q.id); if (!c) throw new Bad('Caso não encontrado', 404); return caseFull(c); }
      case 'decide': { const c = S.cases.get(body.id), p = c && players.get(c.sid); if (!c || !p) throw new Bad('Caso não encontrado', 404); const a = body.action, tl = tally(c), cat = REPORT_CATS.includes(body.cat) ? body.cat : (tl.cat || 'chat');
        if (a === 'dismiss') { c.status = 'arquivado'; c.needsReview = false; c.closedAt = t; c.decision = { ...(c.decision || {}), by: actor, dismissed: true, at: t }; settleReporters(c, false, true); audit(actor, 'caso_arquivado', { case: c.id, note: body.note }); }
        else if (a === 'confirm') { const rec = stepFromScore(tl.score), st = body.step != null ? Math.min(LADDER[cat].length - 1, Math.max(0, body.step | 0)) : Math.min(LADDER[cat].length - 1, Math.max(0, rec + Math.min(2, strikesNow(p, t)))); applyFromLadder(p, c, cat, st, false, ' (confirmado por humano)'); c.status = 'decidido'; c.needsReview = false; c.decision = { ...(c.decision || {}), by: actor, at: t, applied: st }; settleReporters(c, true); audit(actor, 'caso_confirmado', { case: c.id, degrau: st, note: body.note }); }
        else if (['ban', 'mute', 'rankban'].includes(a)) { const h = body.perm ? 0 : Math.min(8760, Math.max(1, +body.hours || 24)); const s = applySanction(p, { kind: a, hours: h, cat, step: 9, caseId: c.id, auto: false, rollback: a !== 'mute' && cat === 'hack', reason: `${CATS[cat]} — decisão humana${body.note ? ': ' + String(body.note).slice(0, 80) : ''}` }); if (body.perm) { s.until = 0; s.pendingPerm = false; s.perm = true; recompute(p); } c.status = 'decidido'; c.needsReview = false; c.decision = { ...(c.decision || {}), by: actor, at: t, manual: a }; settleReporters(c, true); audit(actor, 'sancao_manual', { case: c.id, a, h: body.perm ? 'permanente' : h, note: body.note }); }
        else throw new Bad('Ação inválida'); touchM(); return { ok: true }; }
      case 'manual': { const p = find(body.sid); if (!p) throw new Bad('Jogador não encontrado', 404); const a = body.action; if (!['ban', 'mute', 'rankban', 'warn'].includes(a)) throw new Bad('Ação inválida'); const cat = REPORT_CATS.includes(body.cat) ? body.cat : 'hack'; const s = applySanction(p, { kind: a, hours: body.perm ? 0 : Math.min(8760, Math.max(1, +body.hours || 24)), cat, step: 9, caseId: '-', auto: false, reason: `${CATS[cat]} — decisão humana${body.note ? ': ' + String(body.note).slice(0, 80) : ''}` }); if (body.perm) { s.until = 0; s.perm = true; recompute(p); } audit(actor, 'sancao_direta', { alvo: sid(p), a, h: body.perm ? 'permanente' : body.hours, note: body.note }); return { ok: true }; }
      case 'lift': { const p = find(body.sid); if (!p) throw new Bad('Jogador não encontrado', 404); const ok = lift(p, body.sanction, actor, body.note); return { ok }; }
      case 'search': { const qs = String(q.q || '').toLowerCase().trim(); if (qs.length < 2) return { players: [] }; const out = []; for (const p of players.values()) { if (p.name.toLowerCase().includes(qs) || sid(p).startsWith(qs) || p.id.startsWith(qs)) { const m = M(p); out.push({ sid: sid(p), nome: p.name, trofeus: p.trophies, partidas: p.matches, regiao: p.region, strikes: m.strikes.filter(s => s.until > t).length, ativo: m.sanctions.filter(s => s.status === 'active' && s.kind !== 'warn').map(view) }); if (out.length >= 25) break; } } return { players: out }; }
      case 'appeals': { return { appeals: S.appeals.slice().reverse().slice(0, 100).map(a => { const p = players.get(a.pid), s = p && M(p).sanctions.find(x => x.id === a.sId); return { ...a, sancao: s ? view(s) : null, caso: a.caseId && S.cases.get(a.caseId) ? caseBrief(S.cases.get(a.caseId)) : null }; }) }; }
      case 'appeal': { const a = S.appeals.find(x => x.id === body.id); if (!a || a.status !== 'aberto') throw new Bad('Apelo não encontrado', 404); const p = players.get(a.pid); if (body.verdict === 'accept') { if (p) lift(p, a.sId, actor, a.id); a.status = 'aceito'; } else { a.status = 'negado'; if (p) notice(p, 'lift', 'Seu apelo foi analisado e a punição foi mantida.'); } a.note = String(body.note || '').slice(0, 200); a.by = actor; audit(actor, 'apelo_' + a.status, { apelo: a.id }); touchM(); return { ok: true }; }
      case 'config': { if (body && Object.keys(body).length) { const c = S.cfg; if (typeof body.auto === 'boolean') c.auto = body.auto; if (body.autoMaxStep != null) c.autoMaxStep = Math.max(0, Math.min(4, body.autoMaxStep | 0)); if (body.minMatchesToReport != null) c.minMatchesToReport = Math.max(0, Math.min(100, body.minMatchesToReport | 0)); if (body.maxReportsPerDay != null) c.maxReportsPerDay = Math.max(1, Math.min(50, body.maxReportsPerDay | 0)); audit(actor, 'config', body); touchM(); } return { cfg: S.cfg, ladder: LADDER, steps: SCORE_STEPS, time: Object.fromEntries(Object.entries(TIME).map(([k, v]) => [k, v >= H ? v / H + ' h' : v + ' ms'])), sentinelas: Object.entries(DET).map(([k, d]) => ({ id: k, nome: d.name, cat: d.cat, teto: d.cap, forte: !!d.strong })) }; }
      case 'audit': return { log: S.audit.slice(-200).reverse() };
    }
    throw new Bad('Rota não encontrada', 404);
  }
  const publicHandle = (route, p, body) => { switch (route) { case 'mod/report': return report(p, body || {}); case 'mod/status': return status(p); case 'mod/ack': return ack(p, body || {}); case 'mod/appeal': return appeal(p, body || {}); } throw new Bad('Rota não encontrada', 404); };
  return { audit, start, load, save, snapshot, restore, tick, report, gate, touch, summary, isMuted, rankFrozen, logChat, publicHandle, adminAuth, adminHandle, adminOn, Bad, state: S, find, DET, nameProblem, analyze, decide, M, CATS };
}
