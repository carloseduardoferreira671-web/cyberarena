/* CyberArena · sistema competitivo (ranking global/regional/por personagem, temporadas, Estrada de Troféus,
   missões diárias/semanais/lendárias, maestria de personagem, histórico de partidas e recompensas úteis).
   Tudo é decidido pelo SERVIDOR. Inspirado em Brawl Stars (rankings global/local, Trophy Road, reset parcial)
   e Free Fire (tiers com divisões, Grandmaster por posição regional, recompensas de fim de temporada). */

export const BOARD_SIZE = 1000;
export const CHARS = ['cyber', 'nexus', 'atlas'];
export const REGIONS = { BR: 'Brasil', LA: 'América Latina', NA: 'América do Norte', EU: 'Europa', AS: 'Ásia', AF: 'África', OC: 'Oceania' };
const SEASON_EPOCH = Date.UTC(2026, 11, 1), SEASON_MS = 28 * 86400000, DAY = 86400000;
const HIST_MAX = 50;

/* ---------- tiers (mesmos limites do rankOf do servidor, com cor/nome/ícone) ---------- */
const TIERS = [
  { id: 'bronze', n: 'Bronze', c: '#cd7f32', min: 0 }, { id: 'prata', n: 'Prata', c: '#c7d0dc', min: 200 },
  { id: 'ouro', n: 'Ouro', c: '#ffd34d', min: 500 }, { id: 'platina', n: 'Platina', c: '#52e0d0', min: 900 },
  { id: 'diamante', n: 'Diamante', c: '#4db8ff', min: 1400 }, { id: 'mestre', n: 'Mestre', c: '#c06bff', min: 2000 },
  { id: 'lenda', n: 'Cyber Lenda', c: '#ff5a7a', min: 2800 },
];
export const RTIERS = [
  { id: 'bronze', n: 'Bronze', c: '#cd7f32', min: 0 }, { id: 'prata', n: 'Prata', c: '#c7d0dc', min: 300 }, { id: 'ouro', n: 'Ouro', c: '#ffd34d', min: 700 },
  { id: 'platina', n: 'Platina', c: '#52e0d0', min: 1200 }, { id: 'diamante', n: 'Diamante', c: '#4db8ff', min: 1800 }, { id: 'mestre', n: 'Mestre', c: '#c06bff', min: 2500 }, { id: 'lenda', n: 'Cyber Lenda', c: '#ff5a7a', min: 3300 },
];
export const RANKED_UNLOCK = 250;   // troféus na Batalha para liberar a fila ranqueada
export const SOBERANO = { id: 'soberano', n: 'Cyber Soberano', c: '#ff2bd6', min: 2800 };   // top 100 da região (como o Grandmaster do Free Fire)
export function tierOf(t, regionPos = null, tbl = TIERS) {
  let i = 0; tbl.forEach((r, k) => { if (t >= r.min) i = k; });
  const T = tbl[i], nx = tbl[i + 1], span = nx ? nx.min - T.min : 400;
  const div = nx ? 3 - Math.min(2, Math.floor((t - T.min) / span * 3)) : 1;   // 3 = III (mais baixo) … 1 = I
  const sob = i === 6 && regionPos && regionPos <= 100;
  const base = sob ? SOBERANO : T;
  return { id: base.id, name: base.n, color: base.c, index: sob ? 7 : i, div: sob ? 0 : div, min: T.min, next: nx ? nx.min : null, label: sob ? base.n : (nx ? `${T.n} ${['', 'I', 'II', 'III'][div]}` : T.n) };
}

/* ---------- temporada ---------- */
export function seasonInfo(now = Date.now()) {
  const n = Math.max(1, Math.floor((now - SEASON_EPOCH) / SEASON_MS) + 1);
  const start = SEASON_EPOCH + (n - 1) * SEASON_MS;
  return { n, start, end: start + SEASON_MS, left: Math.max(0, start + SEASON_MS - now) };
}
export const rtierOf = (rp, regionPos = null) => tierOf(rp, regionPos, RTIERS);
export const rSoftReset = r => (r <= 700 ? r : 700 + Math.floor((r - 700) * 0.4));
export const softReset = t => (t <= 500 ? t : 500 + Math.floor((t - 500) * 0.4));   // acima de 500 perde 60% do excedente (queda de várias divisões)

/* ---------- recompensas ---------- */
const COSM = (k, id, n, c, r, ltd = null) => ({ t: 'cos', k, id, n, c, r, ltd });
const ITEM = (id, q = 1) => ({ t: 'item', id, q });
export const ITEMS = {
  xp_boost: { n: 'Boost de XP', d: '+50% de XP nas próximas 5 partidas', ic: '⚡' },
  tp_boost: { n: 'Boost de Troféus', d: '+25% de troféus ganhos nas próximas 3 partidas', ic: '🏆' },
  shield: { n: 'Escudo de Troféus', d: 'Na próxima derrota você não perde troféus', ic: '🛡️' },
  mastery_token: { n: 'Ficha de Maestria', d: '+250 de maestria em um personagem à escolha', ic: '🎖️' },
  reroll: { n: 'Troca de Missão', d: 'Troca uma missão diária por outra', ic: '🔄' },
};
const CH_NAME = { cyber: 'Cyber', nexus: 'Nexus', atlas: 'Atlas' }, CH_COLOR = { cyber: '#38f2ff', nexus: '#b46bff', atlas: '#ff9d3d' };

/* ESTRADA DA TEMPORADA: marcos do seu MAIOR total de troféus NESTA temporada. Só itens úteis. Volta a ficar disponível toda temporada
   (após o reset parcial os marcos mais baixos já aparecem prontos de novo, e os de cima você conquista outra vez). */
const ROAD_S = [
  [100, [ITEM('mastery_token')]], [200, [ITEM('xp_boost')]], [300, [ITEM('shield')]], [450, [ITEM('tp_boost')]], [600, [ITEM('mastery_token', 2)]],
  [800, [ITEM('shield', 2), ITEM('xp_boost')]], [1000, [ITEM('tp_boost', 2)]], [1300, [ITEM('mastery_token', 3), ITEM('reroll', 2)]], [1600, [ITEM('shield', 2), ITEM('tp_boost')]],
  [2000, [ITEM('mastery_token', 4), ITEM('xp_boost', 2)]], [2400, [ITEM('shield', 3), ITEM('tp_boost', 2)]], [2800, [ITEM('mastery_token', 5), ITEM('reroll', 3)]], [3500, [ITEM('tp_boost', 3), ITEM('mastery_token', 6)]],
];
/* MARCOS ETERNOS: cosméticos para sempre, baseados no maior total de troféus que você já teve. Uma vez só na vida da conta. */
const ROAD_E = [
  [200, [COSM('title', 'road_200', 'Competidor', '#c7d0dc', 'comum')]], [800, [COSM('frame', 'road_800', 'Moldura Aço', '#9fb4c8', 'raro')]], [1300, [COSM('color', 'road_1300', 'Nome Ciano', '#38f2ff', 'raro')]],
  [2000, [COSM('banner', 'road_2000', 'Banner Neon', 'linear-gradient(120deg,#0a2a5a,#38f2ff)', 'epico')]], [2800, [COSM('title', 'road_2800', 'Veterano de Arena', '#ffd34d', 'epico'), ITEM('mastery_token', 4)]],
  [3500, [COSM('frame', 'road_3500', 'Moldura Plasma', 'conic-gradient(#ff2bd6,#38f2ff,#ff2bd6)', 'lendario')]], [4500, [COSM('title', 'road_4500', 'Imortal', '#ff2bd6', 'lendario')]],
];
/* PATAMARES DA RANQUEADA: itens coletáveis assim que o rank é alcançado, TODA temporada (os cosméticos exclusivos vêm no fim da temporada) */
const RT_ITEMS = [
  [ITEM('mastery_token')], [ITEM('xp_boost'), ITEM('mastery_token')], [ITEM('shield'), ITEM('tp_boost')], [ITEM('shield', 2), ITEM('mastery_token', 2)],
  [ITEM('tp_boost', 2), ITEM('xp_boost', 2), ITEM('reroll')], [ITEM('mastery_token', 4), ITEM('shield', 3)], [ITEM('tp_boost', 3), ITEM('mastery_token', 6), ITEM('reroll', 3)],
];

/* recompensas por tier (maior tier da temporada) – o item de cosmético leva o nº da temporada = exclusivo/limitado */
function tierRewards(tier, S) {
  const T = TIERS[Math.min(tier, 6)], out = [];
  const rar = ['comum', 'comum', 'raro', 'raro', 'epico', 'epico', 'lendario'][Math.min(tier, 6)];
  out.push(ITEM('mastery_token', 1 + tier)); if (tier >= 1) out.push(ITEM('xp_boost', tier)); if (tier >= 2) out.push(ITEM('shield', tier - 1)); if (tier >= 3) out.push(ITEM('tp_boost', tier - 2));
  if (tier >= 2) out.push(COSM('title', `s${S}_${T.id}`, `${T.n} · T${S}`, T.c, rar, S));
  if (tier >= 3) out.push(COSM('frame', `s${S}_${T.id}`, `Moldura ${T.n} T${S}`, T.c, rar, S));
  if (tier >= 5) out.push(COSM('banner', `s${S}_${T.id}`, `Banner ${T.n} T${S}`, `linear-gradient(120deg,#0b0f1c,${T.c})`, rar, S));
  return out;
}
function rankedTierRewards(tier, S) {   // prêmios de FIM de temporada (exclusivos); os itens estão em RT_ITEMS (coletáveis na hora)
  const T = RTIERS[Math.min(tier, 6)], out = [], rar = ['comum', 'comum', 'raro', 'raro', 'epico', 'epico', 'lendario'][Math.min(tier, 6)];
  out.push(ITEM('mastery_token', 1 + tier));
  if (tier >= 2) out.push(COSM('title', `r${S}_${T.id}`, `Ranqueada ${T.n} · T${S}`, T.c, rar, S));
  if (tier >= 3) out.push(COSM('frame', `r${S}_${T.id}`, `Moldura Ranqueada ${T.n} T${S}`, `conic-gradient(${T.c},#fff,${T.c})`, rar, S));
  if (tier >= 5) out.push(COSM('banner', `r${S}_${T.id}`, `Banner Ranqueada ${T.n} T${S}`, `linear-gradient(120deg,#0b0f1c,${T.c})`, rar, S));
  return out;
}
function rankedPositionRewards(gpos, rpos, S) {
  const out = [];
  if (gpos && gpos <= 1000) out.push(COSM('title', `r${S}_top1000`, `Top 1000 Ranqueado · T${S}`, '#ffd34d', 'epico', S));
  if (rpos && rpos <= 100) out.push(COSM('frame', `r${S}_top100`, `Soberano Ranqueado T${S}`, 'conic-gradient(#ff2bd6,#ffd34d,#38f2ff,#ff2bd6)', 'lendario', S), ITEM('mastery_token', 6));
  if (rpos && rpos <= 10) out.push(COSM('banner', `r${S}_top10`, `Elite Ranqueada T${S}`, 'linear-gradient(120deg,#ff2bd6,#ffd34d)', 'lendario', S));
  if (gpos && gpos <= 3) out.push(COSM('title', `r${S}_top3`, `Pódio Ranqueado T${S}`, '#ff2bd6', 'lendario', S));
  if (gpos === 1) out.push(COSM('color', `r${S}_campeao`, `Nome Campeão Ranqueado T${S}`, '#ffd34d', 'lendario', S));
  return out;
}
function positionRewards(gpos, rpos, S) {
  const out = [];
  if (gpos && gpos <= 1000) out.push(COSM('title', `s${S}_top1000`, `Top 1000 · T${S}`, '#ffd34d', 'epico', S));
  if (rpos && rpos <= 100) out.push(COSM('frame', `s${S}_top100`, `Soberano T${S}`, 'conic-gradient(#ff2bd6,#ffd34d,#38f2ff,#ff2bd6)', 'lendario', S), ITEM('mastery_token', 5));
  if (rpos && rpos <= 10) out.push(COSM('banner', `s${S}_top10`, `Elite Regional T${S}`, 'linear-gradient(120deg,#ff2bd6,#ffd34d)', 'lendario', S));
  if (gpos && gpos <= 3) out.push(COSM('title', `s${S}_top3`, `Pódio Global T${S}`, '#ff2bd6', 'lendario', S));
  if (gpos === 1) out.push(COSM('color', `s${S}_campeao`, `Nome Campeão T${S}`, '#ffd34d', 'lendario', S));
  return out;
}

/* Maestria por personagem (como o rank dos Brawlers): sobe jogando com ele; dá recompensas ÚTEIS exclusivas daquele personagem */
const MAS_NEED = l => 120 + 70 * (l - 1), MAS_MAX = 15;
export const masteryLevel = xp => { let l = 1, left = xp; while (l < MAS_MAX && left >= MAS_NEED(l)) { left -= MAS_NEED(l); l++; } return { level: l, xp: left, next: l >= MAS_MAX ? 0 : MAS_NEED(l) }; };
const masteryRewards = (ch, l) => ({
  2: [ITEM('xp_boost')], 3: [COSM('title', `m_${ch}_3`, `Piloto ${CH_NAME[ch]}`, CH_COLOR[ch], 'comum')], 4: [ITEM('shield')], 5: [COSM('frame', `m_${ch}_5`, `Moldura ${CH_NAME[ch]}`, CH_COLOR[ch], 'raro'), ITEM('tp_boost')],
  7: [ITEM('mastery_token', 2), ITEM('shield', 2)], 8: [COSM('banner', `m_${ch}_8`, `Banner ${CH_NAME[ch]}`, `linear-gradient(120deg,#0b0f1c,${CH_COLOR[ch]})`, 'epico')], 10: [COSM('title', `m_${ch}_10`, `Mestre ${CH_NAME[ch]}`, CH_COLOR[ch], 'epico'), ITEM('tp_boost', 2)],
  12: [COSM('color', `m_${ch}_12`, `Nome ${CH_NAME[ch]}`, CH_COLOR[ch], 'epico'), ITEM('reroll', 3)], 15: [COSM('frame', `m_${ch}_15`, `Lenda ${CH_NAME[ch]}`, `conic-gradient(${CH_COLOR[ch]},#fff,${CH_COLOR[ch]})`, 'lendario'), COSM('title', `m_${ch}_15`, `Lenda de ${CH_NAME[ch]}`, '#ffd34d', 'lendario')],
}[l] || null);

/* ---------- eventos por horário (UTC) ---------- */
export function activeEvents(t) {
  const d = new Date(t), dow = d.getUTCDay(), h = d.getUTCHours(), out = [], day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  if (h >= 22) out.push({ id: 'golden', n: 'Hora Dourada', d: '+20% de troféus nas vitórias e Top 3 (19h–21h BRT)', ends: day0 + 24 * 3600000 });
  if (dow === 6 || dow === 0) out.push({ id: 'weekend', n: 'Fim de Semana de XP', d: '+50% de XP em todas as partidas', ends: day0 + (dow === 6 ? 2 : 1) * 86400000 });
  return out;
}
const nextGolden = t => { const d = new Date(t), day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); return day0 + 22 * 3600000 > t ? day0 + 22 * 3600000 : day0 + 46 * 3600000; };

/* ---------- missões ---------- */
// t = contador usado; n = meta; r = recompensa
const D_POOL = [
  { id: 'd_play3', t: 'matches', n: 3, x: 'Jogue 3 partidas', r: [ITEM('mastery_token')] }, { id: 'd_play6', t: 'matches', n: 6, x: 'Jogue 6 partidas', r: [ITEM('xp_boost')] },
  { id: 'd_kills6', t: 'kills', n: 6, x: 'Consiga 6 abates', r: [ITEM('mastery_token')] }, { id: 'd_kills12', t: 'kills', n: 12, x: 'Consiga 12 abates', r: [ITEM('tp_boost')] },
  { id: 'd_top5', t: 'top5', n: 2, x: 'Termine no Top 5 duas vezes', r: [ITEM('shield')] }, { id: 'd_win1', t: 'wins', n: 1, x: 'Vença 1 partida', r: [ITEM('tp_boost')] },
  { id: 'd_top3', t: 'top3', n: 2, x: 'Termine no Top 3 duas vezes', r: [ITEM('xp_boost'), ITEM('shield')] },
];
const W_POOL = [
  { id: 'w_win5', t: 'wins', n: 5, x: 'Vença 5 partidas', r: [ITEM('tp_boost', 2), ITEM('mastery_token', 2)] }, { id: 'w_kills50', t: 'kills', n: 50, x: 'Consiga 50 abates', r: [ITEM('xp_boost', 2), ITEM('mastery_token', 2)] },
  { id: 'w_play25', t: 'matches', n: 25, x: 'Jogue 25 partidas', r: [ITEM('shield', 2), ITEM('reroll', 2)] }, { id: 'w_top3_10', t: 'top3', n: 10, x: 'Termine no Top 3 dez vezes', r: [ITEM('mastery_token', 3)] },
  { id: 'w_killm8', t: 'killm', n: 8, x: 'Faça 8 abates em uma única partida', r: [ITEM('tp_boost', 2), ITEM('shield')] },
];
const S_LIST = (S) => [
  { id: 's_win40', t: 'wins', n: 40, x: 'Imparável: 40 vitórias na temporada', r: [COSM('title', `s${S}_imparavel`, `Imparável · T${S}`, '#ffd34d', 'epico', S), ITEM('tp_boost', 3)] },
  { id: 's_kills400', t: 'kills', n: 400, x: 'Ceifador: 400 abates na temporada', r: [COSM('banner', `s${S}_ceifador`, `Ceifador T${S}`, 'linear-gradient(120deg,#2a0000,#ff2b2b)', 'epico', S), ITEM('mastery_token', 5)] },
  { id: 's_trio', t: 'eachwin', n: 10, x: 'Trindade: 10 vitórias com CADA personagem', r: [COSM('frame', `s${S}_trindade`, `Moldura Trindade T${S}`, 'conic-gradient(#38f2ff,#b46bff,#ff9d3d,#38f2ff)', 'lendario', S), COSM('title', `s${S}_trindade`, `Trindade · T${S}`, '#fff', 'lendario', S)] },
  { id: 's_streak6', t: 'streak', n: 6, x: 'Sequência de Fogo: 6 Top 3 seguidos', r: [COSM('color', `s${S}_fogo`, `Nome Chama T${S}`, '#ff7a1a', 'epico', S), ITEM('shield', 3)] },
  { id: 's_diamante', t: 'tier', n: 4, x: 'Alcance Diamante', r: [ITEM('mastery_token', 4), ITEM('xp_boost', 3)] },
  { id: 's_lenda', t: 'tier', n: 6, x: 'Alcance Cyber Lenda', r: [COSM('frame', `s${S}_lenda`, `Moldura Lenda T${S}`, 'conic-gradient(#ff5a7a,#ffd34d,#ff5a7a)', 'lendario', S), ITEM('tp_boost', 5)] },
  { id: 's_massacre', t: 'killm', n: 12, x: 'Massacre: 12 abates em uma partida', r: [COSM('title', `s${S}_massacre`, `Massacre · T${S}`, '#ff2b2b', 'epico', S), ITEM('mastery_token', 3)] },
  { id: 's_marathon', t: 'matches', n: 250, x: 'Maratonista: 250 partidas na temporada', r: [COSM('banner', `s${S}_maratona`, `Maratonista T${S}`, 'linear-gradient(120deg,#0b1f3a,#38f2ff 60%,#fff)', 'lendario', S), ITEM('reroll', 5)] },
];
const seeded = (seed, n) => { let s = seed >>> 0 || 1; const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dayNo = t => Math.floor(t / DAY), weekNo = t => Math.floor((t - 4 * DAY) / (7 * DAY));   // semana começa na segunda (UTC)

/* ======================================================================= */
export function createRanking({ players, markDirty, rankOf, levelOf, replayAlive = () => false, pendingRoom = () => false, now = () => Date.now() }) {
  /* v264 · troféus da conta = soma dos troféus dos personagens (como no Brawl Stars). Antes, perder com um personagem sem troféus baixava a conta mas não o personagem (e bônus soltos subiam só a conta), então os números divergiam. */
  const sumCt = p => CHARS.reduce((n, c) => n + (p.ct[c] | 0), 0);
  function reconcile(p) {
    if (!p.ct) return; const s = sumCt(p), t = p.trophies | 0;
    if (t > s) { const main = CHARS.includes(p.char) ? p.char : CHARS.slice().sort((a, b) => (p.ct[b] | 0) - (p.ct[a] | 0))[0]; p.ct[main] = (p.ct[main] | 0) + (t - s); markDirty(); }
    else if (s > t) { p.trophies = s; markDirty(); }
  }
  const cache = new Map();   // board key -> { at, list }
  const sidMap = new Map();  // id curto -> perfil
  const sid = p => String(p.id).slice(0, 8);
  const fresh = () => ({ matches: 0, kills: 0, wins: 0, top3: 0, top5: 0, top8: 0, killm: 0, streak: 0, tier: 0, cw: { cyber: 0, nexus: 0, atlas: 0 } });

  function ensure(p) {
    if (p._rk) { reconcile(p); return p; }
    p.region = p.region || ''; p.ct = p.ct || { cyber: 0, nexus: 0, atlas: 0 }; p.hist = p.hist || []; p.mas = p.mas || {}; p.cos = p.cos || []; p.eq = p.eq || {}; p.items = p.items || {};
    p.act = p.act || { xp: 0, tp: 0, shield: false }; p.streak = p.streak || 0; p.best_streak = p.best_streak || 0; p.peak_all = Math.max(p.peak_all || 0, p.trophies || 0); p.road = p.road || {}; p.mail = p.mail || []; p.slog = p.slog || [];
    p.season = p.season || seasonInfo(now()).n; p.peak_s = Math.max(p.peak_s || 0, p.trophies || 0); p.mis = p.mis || { d: 0, w: 0, s: 0, D: fresh(), W: fresh(), S: fresh(), claimed: {}, rr: {} };
    p.rk = p.rk || { rp: 0, peak: 0, w: 0, m: 0, t3: 0, st: 0 }; p.rank_chg = p.rank_chg || 0; Object.defineProperty(p, '_rk', { value: true, enumerable: false }); reconcile(p); return p;
  }
  const bumpAll = () => { cache.clear(); sidMap.clear(); };

  /* ---- fim de temporada: congela posições, entrega recompensas, faz o reset parcial ---- */
  function rollover() {
    const S = seasonInfo(now()).n, old = [...players.values()].filter(p => (p.season || S) < S); if (!old.length) return false;
    for (const p of old) ensure(p);
    const eligible = old.filter(p => p.matches > 0 && !(p.hide_until_m && p.matches < p.hide_until_m) && !(p.mod && p.mod.excl > now()));
    const glob = [...eligible].sort((a, b) => b.trophies - a.trophies || b.xp - a.xp), gpos = new Map(glob.map((p, i) => [p.id, i + 1]));
    const byReg = {}; for (const p of eligible) (byReg[p.region || 'BR'] ||= []).push(p);
    const rpos = new Map(); for (const k in byReg) byReg[k].sort((a, b) => b.trophies - a.trophies || b.xp - a.xp).forEach((p, i) => rpos.set(p.id, i + 1));
    const rel = eligible.filter(p => p.rk.m > 0), rglob = [...rel].sort((a, b) => b.rk.rp - a.rk.rp), rgpos = new Map(rglob.map((p, i) => [p.id, i + 1]));
    const rbyReg = {}; for (const p of rel) (rbyReg[p.region || 'BR'] ||= []).push(p); const rrpos = new Map(); for (const k in rbyReg) rbyReg[k].sort((a, b) => b.rk.rp - a.rk.rp).forEach((p, i) => rrpos.set(p.id, i + 1));
    for (const p of old) {
      if (p.rk.m > 0) {
        const ended = p.season, gp = rgpos.get(p.id) || null, rp = rrpos.get(p.id) || null, sob = rtierOf(p.rk.rp, rp).index === 7, tier = sob ? 6 : Math.min(6, rtierOf(p.rk.peak).index);
        p.mail.unshift({ id: `rseason_${ended}`, ti: `Ranqueada · Temporada ${ended}`, d: `Maior rank: ${rtierOf(p.rk.peak, sob ? rp : null).label} (${p.rk.peak} RP)${gp && gp <= 1000 ? ` · Top ${gp} global` : ''}`, items: [...rankedTierRewards(tier, ended), ...rankedPositionRewards(gp, rp, ended)], t: now() });
        p.slog.unshift({ s: ended, peak: p.rk.peak, tier: 'Ranqueada ' + rtierOf(p.rk.peak, sob ? rp : null).label, gpos: gp, rpos: rp, region: p.region, final: p.rk.rp }); p.slog.length = Math.min(p.slog.length, 24); p.mail.length = Math.min(p.mail.length, 30);
      }
      p.rk.rp = rSoftReset(p.rk.rp); p.rk.peak = p.rk.rp; p.rk.m = 0; p.rk.w = 0; p.rk.t3 = 0; p.rk.st = 0;
    }
    for (const p of old) {
      const ended = p.season, active = p.mis.S.matches > 0;
      const peakIdx = tierOf(p.peak_s, null).index, gp = gpos.get(p.id) || null, rp = rpos.get(p.id) || null;
      const sobFinal = tierOf(p.trophies, rp).index === 7;
      if (active) {
        const tier = sobFinal ? 6 : Math.min(6, peakIdx), items = [...tierRewards(tier, ended), ...positionRewards(gp, rp, ended)];
        p.mail.unshift({ id: `season_${ended}`, ti: `Recompensas da Temporada ${ended}`, d: `Maior rank: ${tierOf(p.peak_s, sobFinal ? rp : null).label}${gp && gp <= 1000 ? ` · Top ${gp} global` : ''}${rp && rp <= 1000 ? ` · Top ${rp} ${p.region}` : ''}`, items, t: now() });
        p.slog.unshift({ s: ended, peak: p.peak_s, tier: tierOf(p.peak_s, sobFinal ? rp : null).label, gpos: gp, rpos: rp, region: p.region, final: p.trophies }); p.slog.length = Math.min(p.slog.length, 24);
        p.mail.length = Math.min(p.mail.length, 30);
      }
      for (const c of CHARS) p.ct[c] = softReset(p.ct[c] || 0); p.trophies = sumCt(p);
      p.peak_s = p.trophies; p.season = S; p.streak = 0; p.mis.S = fresh(); p.mis.s = S; p.act.shield = false;
      for (const k of Object.keys(p.mis.claimed)) if (k.startsWith('s_')) delete p.mis.claimed[k];
    }
    bumpAll(); markDirty(); return true;
  }

  /* ---- região ---- */
  const EU = 'AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA TR'.split(' ');
  const LA = 'AR BO CL CO CR CU DO EC SV GT HN MX NI PA PY PE PR UY VE HT JM TT BZ GY SR'.split(' ');
  function regionFromCountry(cc) { cc = String(cc || '').toUpperCase(); if (cc === 'BR') return 'BR'; if (LA.includes(cc)) return 'LA'; if (cc === 'US' || cc === 'CA') return 'NA'; if (EU.includes(cc)) return 'EU'; if (cc === 'AU' || cc === 'NZ' || cc === 'FJ' || cc === 'PG') return 'OC'; if (cc.length === 2) return 'AS'; return ''; }
  function regionFromTz(tz) { tz = String(tz || ''); if (/Sao_Paulo|Fortaleza|Recife|Bahia|Manaus|Belem|Cuiaba|Campo_Grande|Rio_Branco|Noronha|Araguaina|Maceio|Porto_Velho|Boa_Vista|Santarem|Eirunepe/.test(tz)) return 'BR'; if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Toronto|Vancouver|Anchorage|Halifax|Detroit|Edmonton|Winnipeg)/.test(tz)) return 'NA'; if (/^America\//.test(tz)) return 'LA'; if (/^Europe\//.test(tz)) return 'EU'; if (/^(Asia)\//.test(tz)) return 'AS'; if (/^Africa\//.test(tz)) return 'AF'; if (/^(Australia|Pacific)\//.test(tz)) return 'OC'; return ''; }
  function detectRegion(headers, hint) { const cc = headers['cf-ipcountry'] || headers['x-vercel-ip-country'] || headers['x-country-code'] || headers['cloudfront-viewer-country']; return regionFromCountry(cc) || (REGIONS[String(hint?.region || '').toUpperCase()] ? String(hint.region).toUpperCase() : '') || regionFromTz(hint?.tz) || 'BR'; }

  /* ---- chamada a cada requisição autenticada ---- */
  function touch(p, body, headers) {
    ensure(p); rollover();
    if (!p.region) { p.region = detectRegion(headers || {}, { tz: body?.tz, region: body?.regionHint }); markDirty(); }
    resetMissionScopes(p); return p;
  }

  /* ---- boards (Top 1000, cache de 20s) ---- */
  const eligible = p => p.matches > 0 && !(p.hide_until_m && p.matches < p.hide_until_m) && p.trophies >= 0 && !(p.mod && p.mod.excl > now());   // perfil restaurado do aparelho só entra nos rankings após 10 partidas novas
  function board(scope, key) {
    const ck = scope + ':' + key, c = cache.get(ck), t = now(); if (c && t - c.at < 20000) return c.list;
    const val = scope === 'char' ? (p => p.ct?.[key] || 0) : scope === 'ranked' ? (p => p.rk.rp) : (p => p.trophies);
    let arr = [...players.values()].filter(p => { ensure(p); if (scope === 'ranked') return p.rk.m > 0 && !(p.mod && p.mod.excl > now()) && (key === 'all' || (p.region || 'BR') === key); return eligible(p) && (scope !== 'region' || (p.region || 'BR') === key) && (scope !== 'char' || (p.ct?.[key] || 0) > 0 || p.char === key); });
    arr.sort((a, b) => val(b) - val(a) || b.xp - a.xp || a.id.localeCompare(b.id));
    const list = arr.slice(0, BOARD_SIZE), total = arr.length, pos = new Map(arr.map((p, i) => [p.id, i + 1]));   // pos de TODOS (para mostrar "#1234")
    const out = { list, total, pos, val }; cache.set(ck, { at: t, list: out }); for (const p of list) sidMap.set(sid(p), p); return out;
  }
  const regPos = p => { const b = board('region', p.region || 'BR'); return b.pos.get(p.id) || null; };
  const view = (p, i, scope, key, val) => { const T = scope === 'ranked' ? rtierOf(p.rk.rp, p.region && rtierOf(p.rk.rp).index === 6 ? (board('ranked', p.region).pos.get(p.id) || null) : null) : tierOf(p.trophies, p.region && tierOf(p.trophies).index === 6 ? (board('region', p.region).pos.get(p.id) || null) : null);
    return { pos: i, id: sid(p), name: p.name, trophies: val(p), tier: T.label, tc: T.color, ti: T.index, level: levelOf(p.xp).level, wins: p.wins, wm: [(p.rk && p.rk.wm && p.rk.wm[1]) | 0, (p.rk && p.rk.wm && p.rk.wm[2]) | 0, (p.rk && p.rk.wm && p.rk.wm[4]) | 0], region: p.region || 'BR', char: p.char || 'nexus', title: eqOf(p, 'title'), frame: eqOf(p, 'frame'), color: eqOf(p, 'color'), rank: T.name }; };
  function eqOf(p, k) { const id = p.eq?.[k]; if (!id) return null; const c = p.cos.find(x => x.k === k && x.id === id); return c ? { n: c.n, c: c.c, r: c.r } : null; }

  function getBoard(p, { scope = 'global', key = '', off = 0, lim = 50 }) {
    if (scope === 'friends') {
      ensure(p); const ids = new Set([p.id, ...(Array.isArray(p.friends) ? p.friends : [])]); const arr = [...ids].map(i => players.get(i)).filter(q => q && ensure(q) && (q.id === p.id || eligible(q))).sort((a, b) => b.trophies - a.trophies || b.xp - a.xp);
      const val = q => q.trophies, entries = arr.slice(0, 100).map((q, i) => view(q, i + 1, 'friends', 'all', val)), mp = arr.findIndex(q => q.id === p.id) + 1;
      return { scope, key: 'all', entries, total: arr.length, size: 100, off: 0, me: { pos: mp || null, inTop: true, trophies: p.trophies, pct: null, total: arr.length }, season: seasonInfo(now()), updated: now() };
    }
    scope = ['global', 'region', 'char', 'ranked'].includes(scope) ? scope : 'global';
    if (scope === 'ranked') key = REGIONS[key] ? key : 'all'; else if (scope === 'region') key = REGIONS[key] ? key : (p.region || 'BR'); else if (scope === 'char') key = CHARS.includes(key) ? key : (p.char && CHARS.includes(p.char) ? p.char : 'nexus'); else key = 'all';
    const b = board(scope, key); off = Math.max(0, Math.min(BOARD_SIZE - 1, off | 0)); lim = Math.max(1, Math.min(100, lim | 0 || 50));
    const entries = b.list.slice(off, off + lim).map((q, i) => view(q, off + i + 1, scope, key, b.val));
    const mp = b.pos.get(p.id) || null, mine = { pos: mp, inTop: !!(mp && mp <= BOARD_SIZE), trophies: b.val(p), pct: mp && b.total ? Math.max(1, Math.ceil(mp / b.total * 100)) : null, total: b.total };
    return { scope, key, entries, total: b.total, size: BOARD_SIZE, off, me: mine, season: seasonInfo(now()), updated: cache.get(scope + ':' + key).at, unit: scope === 'ranked' ? 'RP' : '🏆' };
  }

  /* ---- missões ---- */
  function counters(sc) { return sc; }
  function resetMissionScopes(p) {
    const t = now(), d = dayNo(t), w = weekNo(t), S = seasonInfo(t).n, m = p.mis;
    if (m.d !== d) { m.d = d; m.D = fresh(); m.rr = {}; for (const k of Object.keys(m.claimed)) if (k.startsWith('d_')) delete m.claimed[k]; }
    if (m.w !== w) { m.w = w; m.W = fresh(); for (const k of Object.keys(m.claimed)) if (k.startsWith('w_')) delete m.claimed[k]; }
    if (m.s !== S) { m.s = S; m.S = fresh(); for (const k of Object.keys(m.claimed)) if (k.startsWith('s_')) delete m.claimed[k]; }
  }
  const dailySet = (p) => { const d = dayNo(now()), order = seeded(d * 7919 + 13, D_POOL.length); const base = order.slice(0, 3).map(i => D_POOL[i]); const extra = order.slice(3); const rr = p.mis.rr || {};
    return base.map((m, k) => rr[k] != null ? D_POOL[rr[k]] : m).filter(Boolean); };
  const weeklySet = () => { const o = seeded(weekNo(now()) * 104729 + 7, W_POOL.length); return o.slice(0, 3).map(i => W_POOL[i]); };
  function prog(m, sc) { switch (m.t) { case 'eachwin': return Math.min(...CHARS.map(c => sc.cw[c] || 0)); case 'tier': return sc.tier; default: return sc[m.t] || 0; } }
  function missionList(p) {
    resetMissionScopes(p); const mk = (list, sc, scope) => list.map(m => { const v = Math.min(m.n, prog(m, sc)); return { id: m.id, scope, text: m.x, n: m.n, v, done: v >= m.n, claimed: !!p.mis.claimed[m.id], rewards: m.r.map(describe) }; });
    const S = seasonInfo(now());
    return { daily: mk(dailySet(p), p.mis.D, 'd'), weekly: mk(weeklySet(), p.mis.W, 'w'), season: mk(S_LIST(S.n), p.mis.S, 's'),
      resets: { daily: (dayNo(now()) + 1) * DAY, weekly: (weekNo(now()) + 1) * 7 * DAY + 4 * DAY, season: S.end } };
  }
  const findMission = (p, id) => [...dailySet(p), ...weeklySet(), ...S_LIST(seasonInfo(now()).n)].find(m => m.id === id);

  /* ---- inventário ---- */
  const describe = r => r.t === 'item' ? { t: 'item', id: r.id, q: r.q, n: ITEMS[r.id].n, ic: ITEMS[r.id].ic, d: ITEMS[r.id].d } : { t: 'cos', k: r.k, id: r.id, n: r.n, c: r.c, r: r.r, ltd: r.ltd };
  function grant(p, list) {
    const got = [];
    for (const r of list) {
      if (r.t === 'item') { p.items[r.id] = Math.min(99, (p.items[r.id] || 0) + r.q); got.push(describe(r)); }
      else if (!p.cos.some(c => c.k === r.k && c.id === r.id)) { p.cos.push({ k: r.k, id: r.id, n: r.n, c: r.c, r: r.r, ltd: r.ltd, at: now() }); got.push(describe(r)); if (!p.eq[r.k]) p.eq[r.k] = r.id; }
      else { p.items.mastery_token = Math.min(99, (p.items.mastery_token || 0) + 1); got.push({ ...describe(ITEM('mastery_token', 1)), dup: true }); }   // duplicado vira Ficha de Maestria
    }
    markDirty(); return got;
  }

  /* ---- resultado de partida: chamado por finish() ---- */
  function onMatch(p, { placement, tpl, ts = 1, kills, base, xpBase, humans, extra, ranked }) {
    ensure(p); resetMissionScopes(p); const t = now(), S = seasonInfo(t).n, ch = CHARS.includes(p.char) ? p.char : 'nexus';
    const before = p.trophies, tierBefore = tierOf(before).index, bonus = {}, rkBefore = p.rk.rp, rtBefore = rtierOf(rkBefore).index;
    let realDelta = 0, xp = xpBase, tierAfter = tierBefore, rkDelta = 0;
    if (ranked) {   // RANQUEADA: só RP. Sem boost, escudo ou eventos (competição justa); a Batalha normal segue com troféus
      const tbl = [0, 50, 40, 32, 25, 18, 12, 6, 2, -2, -6, -10, -14, -18, -22, -26, -30]; let d = tbl[placement] + kills * 3;
      const hf = 0.5 + 0.5 * Math.min(1, Math.max(0, (humans - 1) / 5));   // quase só bots = menos RP (anti-farm)
      if (d > 0) d = Math.max(1, Math.round(d * hf * (1 - 0.07 * rtBefore) * (ts >= 4 ? 1.25 : ts >= 2 ? 1.12 : 1))); else if (d < 0) d = Math.round(d * (1 + 0.08 * rtBefore));
      if (placement <= 3) { p.rk.st++; if (d > 0 && p.rk.st >= 3) { const sb = Math.min(6, (p.rk.st - 2) * 2); d += sb; bonus.streak = sb; } } else if (placement > 8) p.rk.st = 0;
      p.rk.rp = Math.max(0, rkBefore + d); rkDelta = p.rk.rp - rkBefore; p.rk.peak = Math.max(p.rk.peak, p.rk.rp); p.rk.m++; if (placement === 1) { p.rk.w++; const wm = p.rk.wm ||= { 1: 0, 2: 0, 4: 0 }; wm[ts] = (wm[ts] | 0) + 1; } if (placement <= 3) p.rk.t3++;
    } else {
    let delta = base;
    if (delta > 0 && p.act.tp > 0) { const add = Math.ceil(delta * 0.25); delta += add; bonus.tpBoost = add; }
    if (delta < 0 && p.act.shield) { bonus.shield = -delta; delta = 0; p.act.shield = false; }
    const evs = activeEvents(t); if (evs.some(e => e.id === 'golden') && delta > 0 && placement <= 3) { const add = Math.ceil(delta * 0.2); delta += add; bonus.golden = add; }
    if (placement <= 3) { p.streak++; if (delta > 0 && p.streak >= 2) { const sb = Math.min(5, p.streak - 1); delta += sb; bonus.streak = sb; } } else if (placement > 8) p.streak = 0;
    p.best_streak = Math.max(p.best_streak, p.streak);
    if (evs.some(e => e.id === 'weekend')) { const add = Math.floor(xp * 0.5); xp += add; bonus.weekend = add; }
    if (p.act.xp > 0) { const add = Math.floor(xp * 0.5); xp += add; bonus.xpBoost = add; }
    if (p.act.xp > 0) p.act.xp--; if (p.act.tp > 0) p.act.tp--;
    { const cb = p.ct[ch] | 0, cn = Math.max(0, cb + delta); p.ct[ch] = cn; p.trophies = Math.max(0, before + (cn - cb)); realDelta = p.trophies - before; }
    p.peak_s = Math.max(p.peak_s || 0, p.trophies); p.peak_all = Math.max(p.peak_all || 0, p.trophies);
    tierAfter = tierOf(p.trophies).index;
    }
    // maestria
    const M = p.mas[ch] ||= { xp: 0, m: 0, w: 0, k: 0 }, lvBefore = masteryLevel(M.xp).level; const mx = 20 + 4 * kills + (placement <= 3 ? 25 : 0) + (placement === 1 ? 25 : 0);
    M.xp += mx; M.m++; M.k += kills; if (placement === 1) M.w++; const lvAfter = masteryLevel(M.xp).level, unlocked = [];
    for (let l = lvBefore + 1; l <= lvAfter; l++) { const r = masteryRewards(ch, l); if (r) unlocked.push({ char: ch, level: l, got: grant(p, r) }); }
    // contadores de missão
    for (const sc of [p.mis.D, p.mis.W, p.mis.S]) { sc.matches++; sc.kills += kills; if (placement === 1) { sc.wins++; sc.cw[ch] = (sc.cw[ch] || 0) + 1; } if (placement <= 3) sc.top3++; if (placement <= 5) sc.top5++; if (placement <= 8) sc.top8++; sc.killm = Math.max(sc.killm, kills); sc.streak = Math.max(sc.streak, p.streak); sc.tier = Math.max(sc.tier, tierAfter, ranked ? rtierOf(p.rk.rp).index : 0); }
    // histórico
    const h = { t, s: S, pl: tpl || placement, k: kills, d: ranked ? rkDelta : realDelta, xp, ch, h: humans, tr: ranked ? p.rk.rp : p.trophies, st: ranked ? p.rk.st : p.streak, ...(ranked ? { rk: 1 } : {}), b: Object.keys(bonus).length ? bonus : undefined, ...(extra || {}) };
    p.hist.unshift(h); if (p.hist.length > HIST_MAX) p.hist.length = HIST_MAX;
    bumpAll(); markDirty();
    const rtAfter = rtierOf(p.rk.rp);
    return { trophiesDelta: realDelta, xpGain: xp, bonus, streak: ranked ? p.rk.st : p.streak, ranked: ranked ? { rpDelta: rkDelta, rp: p.rk.rp, tier: rtAfter.label, color: rtAfter.color, progress: rtAfter.next ? (p.rk.rp - rtAfter.min) / (rtAfter.next - rtAfter.min) : 1, up: rtAfter.index > rtBefore ? rtAfter.label : null, down: rtAfter.index < rtBefore } : undefined, tierUp: ranked ? (rtAfter.index > rtBefore ? { from: rtierOf(rkBefore).label, to: rtAfter.label, color: rtAfter.color } : (rtAfter.index < rtBefore ? { down: true, from: rtierOf(rkBefore).label, to: rtAfter.label } : null)) : tierAfter > tierBefore ? { from: tierOf(before).label, to: tierOf(p.trophies).label, color: tierOf(p.trophies).color } : (tierAfter < tierBefore ? { down: true, from: tierOf(before).label, to: tierOf(p.trophies).label } : null),
      mastery: { char: ch, gained: mx, ...masteryLevel(M.xp), unlocked }, missionsReady: readyCount(p), entry: h };
  }
  const curSeason = () => seasonInfo(now()).n;
  const roadSt = p => { ensure(p); const S = curSeason(); if (!p.roadS || p.roadS.s !== S) p.roadS = { s: S, c: {} }; return p.roadS; };
  const rtSt = p => { ensure(p); const S = curSeason(); if (!p.rk.cl || p.rk.cl.s !== S) p.rk.cl = { s: S, c: {} }; return p.rk.cl; };
  const roadViewS = p => { const st = roadSt(p); return ROAD_S.map(([at, r]) => ({ at, rewards: r.map(describe), reached: p.peak_s >= at, claimed: !!st.c[at] })); };
  const roadViewE = p => ROAD_E.map(([at, r]) => ({ at, rewards: r.map(describe), reached: p.peak_all >= at, claimed: !!p.road[at] }));
  const rtReady = p => { const cl = rtSt(p); return RTIERS.filter((t, i) => p.rk.peak >= t.min && !cl.c[i]).length; };
  const arenaReady = p => readyCount(p) + roadViewS(p).filter(x => x.reached && !x.claimed).length + roadViewE(p).filter(x => x.reached && !x.claimed).length;
  const readyCount = p => { const l = missionList(p); return [...l.daily, ...l.weekly, ...l.season].filter(m => m.done && !m.claimed).length; };

  /* ---- visões ---- */
  function me(p) {
    ensure(p); resetMissionScopes(p); const S = seasonInfo(now()), g = board('global', 'all'), r = board('region', p.region || 'BR'), c = board('char', CHARS.includes(p.char) ? p.char : 'nexus');
    const rp = r.pos.get(p.id) || null, T = tierOf(p.trophies, rp), nx = T.next;
    const roadS = roadViewS(p), roadE = roadViewE(p);
    return { id: sid(p), name: p.name, region: p.region || 'BR', regionName: REGIONS[p.region || 'BR'], char: p.char, trophies: p.trophies, peakSeason: p.peak_s, peakAll: p.peak_all, tier: { ...T, progress: nx ? (p.trophies - T.min) / (nx - T.min) : 1 },
      pos: { global: g.pos.get(p.id) || null, region: rp, char: c.pos.get(p.id) || null, totals: { global: g.total, region: r.total } }, streak: p.streak, bestStreak: p.best_streak,
      season: { ...S, resetTo: softReset(p.trophies) }, events: activeEvents(now()), nextGolden: nextGolden(now()), shield: p.act.shield, boosts: { xp: p.act.xp, tp: p.act.tp }, items: Object.entries(p.items).filter(([, q]) => q > 0).map(([id, q]) => ({ id, q, ...ITEMS[id] })),
      cosmetics: p.cos.map(({ k, id, n, c: cc, r: rr, ltd }) => ({ k, id, n, c: cc, r: rr, ltd })), equipped: p.eq, roadS, roadE, roadNextS: ROAD_S.find(([at]) => p.peak_s < at)?.[0] || null, rankedReady: rtReady(p), arenaReady: arenaReady(p),
      mastery: CHARS.map(ch => { const M = p.mas[ch] || { xp: 0, m: 0, w: 0, k: 0 }; return { char: ch, name: CH_NAME[ch], color: CH_COLOR[ch], trophies: p.ct[ch] || 0, matches: M.m, wins: M.w, kills: M.k, ...masteryLevel(M.xp), max: MAS_MAX, nextReward: (() => { const l = masteryLevel(M.xp).level; for (let i = l + 1; i <= MAS_MAX; i++) { const rw = masteryRewards(ch, i); if (rw) return { level: i, rewards: rw.map(describe) }; } return null; })() }; }),
      mail: p.mail.map(m => ({ id: m.id, ti: m.ti, d: m.d, items: m.items.map(describe), t: m.t })), missionsReady: readyCount(p), seasonsLog: p.slog.slice(0, 12), stats: stats(p), regionLocked: p.rank_chg === S.n };
  }
  function stats(p) {
    const h = p.hist, n = h.length, avg = n ? h.reduce((a, x) => a + x.pl, 0) / n : 0, last10 = h.slice(0, 10);
    return { matches: p.matches, wins: p.wins, kills: p.kills, winRate: p.matches ? p.wins / p.matches : 0, top3: h.filter(x => x.pl <= 3).length, avgPlace: n ? +avg.toFixed(1) : null, kpm: p.matches ? +(p.kills / p.matches).toFixed(2) : 0, best: p.best_placement ?? null, form: last10.map(x => x.pl) };
  }
  function rankedView(p) {
    ensure(p); const S = seasonInfo(now()), g = board('ranked', 'all'), r = board('ranked', p.region || 'BR'), rp = r.pos.get(p.id) || null, rk = p.rk, T = rtierOf(rk.rp, rp), nx = T.next;
    return { unlocked: p.trophies >= RANKED_UNLOCK, need: RANKED_UNLOCK, wm: [(rk.wm && rk.wm[1]) | 0, (rk.wm && rk.wm[2]) | 0, (rk.wm && rk.wm[4]) | 0], rp: rk.rp, peak: rk.peak, peakIndex: rtierOf(rk.peak).index, tier: { ...T, progress: nx ? (rk.rp - T.min) / (nx - T.min) : 1 }, matches: rk.m, wins: rk.w, top3: rk.t3, streak: rk.st,
      pos: { global: rk.m ? g.pos.get(p.id) || null : null, region: rk.m ? rp : null }, season: { ...S, resetTo: rSoftReset(rk.rp) },
      ladder: RTIERS.map((x, i) => ({ index: i, name: x.n, color: x.c, min: x.min, endRewards: rankedTierRewards(i, S.n).map(describe), claim: RT_ITEMS[i].map(describe), reached: rk.peak >= x.min, claimed: !!rtSt(p).c[i], current: T.index === i })), claimable: rtReady(p),
      recent: (p.hist || []).filter(x => x.rk && !(x.pend && pendingRoom(x.pend))).slice(0, 20).map(x => ({ t: x.t, pl: x.pl, k: x.k, d: x.d, rp: x.tr, h: x.h, ch: x.ch, rep: x.rep && (x.rep.exp || 0) > now() && replayAlive(x.rep.id) ? x.rep.id : undefined })) };
  }
  function diagnostics() {   // por que alguém pode não aparecer nos rankings
    const d = { total: 0, semPartidas: 0, comPartidas: 0, visiveisNoRanking: 0, ocultosPorBackupImplausivel: 0, suspensos: 0, jogadoresRanqueada: 0, restauradosAssinado: 0, restauradosLegado: 0, restauradosLegadoImplausivel: 0, porRegiao: {} };
    for (const p of players.values()) { ensure(p); d.total++; if (p.restoredFrom === 'assinado') d.restauradosAssinado++; else if (p.restoredFrom === 'legado') d.restauradosLegado++; else if (p.restoredFrom === 'legado-implausivel') d.restauradosLegadoImplausivel++;
      if (!p.matches) { d.semPartidas++; continue; } d.comPartidas++; if (p.mod && p.mod.excl > now()) d.suspensos++; else if (p.hide_until_m && p.matches < p.hide_until_m) d.ocultosPorBackupImplausivel++; else { d.visiveisNoRanking++; const g = p.region || 'BR'; d.porRegiao[g] = (d.porRegiao[g] || 0) + 1; } if (p.rk.m > 0) d.jogadoresRanqueada++; }
    return d;
  }
  const history = (p, off = 0, lim = 20) => { const vis = p.hist.filter(x => !(x.pend && pendingRoom(x.pend))); return ({ matches: vis.slice(off, off + lim).map(x => ({ ...x, pend: undefined, rep: x.rep && (x.rep.exp || 0) > now() && replayAlive(x.rep.id) ? x.rep.id : undefined, rm: undefined, w: undefined })), total: vis.length, stats: stats(p) }); };
  function publicProfile(id) {
    board('global', 'all'); const p = sidMap.get(String(id).slice(0, 8)) || [...players.values()].find(x => sid(x) === String(id).slice(0, 8)); if (!p) return null; ensure(p);
    const g = board('global', 'all'), r = board('region', p.region || 'BR'), rp = r.pos.get(p.id) || null, T = tierOf(p.trophies, rp);
    return { id: sid(p), name: p.name, region: p.region || 'BR', regionName: REGIONS[p.region || 'BR'], char: p.char, trophies: p.trophies, peakAll: p.peak_all, tier: T, level: levelOf(p.xp).level, pos: { global: g.pos.get(p.id) || null, region: rp }, title: eqOf(p, 'title'), frame: eqOf(p, 'frame'), banner: eqOf(p, 'banner'), color: eqOf(p, 'color'), ranked: p.rk.m ? (() => { const R = rtierOf(p.rk.rp); return { rp: p.rk.rp, label: R.label, color: R.color }; })() : null, club: p.clubInfo || null,
      stats: stats(p), recent: p.hist.slice(0, 10).map(x => ({ t: x.t, pl: x.pl, k: x.k, d: x.d, ch: x.ch })), seasonsLog: p.slog.slice(0, 8), badges: p.cos.filter(c => c.ltd).slice(-12).map(c => ({ k: c.k, n: c.n, c: c.c, r: c.r })),
      mastery: CHARS.map(ch => ({ char: ch, level: masteryLevel((p.mas[ch] || { xp: 0 }).xp).level, trophies: p.ct[ch] || 0 })) };
  }

  /* ---- ações ---- */
  class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s; } }
  function claim(p, { kind, id }) {
    ensure(p); resetMissionScopes(p);
    if (kind === 'mission') { const m = findMission(p, String(id)); if (!m) throw new Bad('Missão inválida'); if (p.mis.claimed[m.id]) throw new Bad('Já resgatada', 409); const sc = m.id[0] === 'd' ? p.mis.D : m.id[0] === 'w' ? p.mis.W : p.mis.S; if (prog(m, sc) < m.n) throw new Bad('Missão incompleta', 409); p.mis.claimed[m.id] = true; return { got: grant(p, m.r) }; }
    const claimOne = (st, list, at, peak, store) => { const e = list.find(([x]) => x === Number(at)); if (!e) throw new Bad('Marco inválido'); if (store[e[0]]) throw new Bad('Já resgatado', 409); if (peak < e[0]) throw new Bad('Marco não alcançado', 409); store[e[0]] = true; return grant(p, e[1]); };
    if (kind === 'roadS') return { got: claimOne(null, ROAD_S, id, p.peak_s, roadSt(p).c) };
    if (kind === 'roadE' || kind === 'road') return { got: claimOne(null, ROAD_E, id, p.peak_all, p.road) };
    if (kind === 'roadSAll' || kind === 'roadEAll') { const S = kind === 'roadSAll', list = S ? ROAD_S : ROAD_E, store = S ? roadSt(p).c : p.road, peak = S ? p.peak_s : p.peak_all, got = []; for (const [at, r] of list) if (peak >= at && !store[at]) { store[at] = true; got.push(...grant(p, r)); } if (!got.length) throw new Bad('Nada para coletar', 409); return { got }; }
    if (kind === 'rtier' || kind === 'rtierAll') { const cl = rtSt(p), got = []; const ids = kind === 'rtier' ? [Number(id)] : RTIERS.map((_, i) => i); for (const i of ids) { if (!RTIERS[i]) throw new Bad('Patamar inválido'); if (cl.c[i]) { if (kind === 'rtier') throw new Bad('Já resgatado', 409); continue; } if (p.rk.peak < RTIERS[i].min) { if (kind === 'rtier') throw new Bad('Patamar não alcançado', 409); continue; } cl.c[i] = true; got.push(...grant(p, RT_ITEMS[i])); } if (!got.length) throw new Bad('Nada para coletar', 409); return { got }; }
    if (kind === 'mail') { const i = p.mail.findIndex(m => m.id === String(id)); if (i < 0) throw new Bad('Mensagem não encontrada', 404); const [m] = p.mail.splice(i, 1); return { got: grant(p, m.items) }; }
    throw new Bad('Tipo inválido');
  }
  function equip(p, { k, id }) { ensure(p); if (!['title', 'frame', 'banner', 'color'].includes(k)) throw new Bad('Slot inválido'); if (id == null || id === '') { delete p.eq[k]; markDirty(); cache.clear(); return {}; } if (!p.cos.some(c => c.k === k && c.id === id)) throw new Bad('Você não possui este item', 403); p.eq[k] = id; markDirty(); cache.clear(); return {}; }
  function useItem(p, { id, char, slot }) {
    ensure(p); if (!ITEMS[id]) throw new Bad('Item inválido'); if (!(p.items[id] > 0)) throw new Bad('Você não tem este item', 409);
    if (id === 'xp_boost') { if (p.act.xp > 0) throw new Bad('Boost de XP já ativo', 409); p.act.xp = 5; }
    else if (id === 'tp_boost') { if (p.act.tp > 0) throw new Bad('Boost de Troféus já ativo', 409); p.act.tp = 3; }
    else if (id === 'shield') { if (p.act.shield) throw new Bad('Escudo já ativo', 409); p.act.shield = true; }
    else if (id === 'mastery_token') { if (!CHARS.includes(char)) throw new Bad('Escolha um personagem'); const M = p.mas[char] ||= { xp: 0, m: 0, w: 0, k: 0 }, lv0 = masteryLevel(M.xp).level; M.xp += 250; const lv1 = masteryLevel(M.xp).level, un = []; for (let l = lv0 + 1; l <= lv1; l++) { const r = masteryRewards(char, l); if (r) un.push({ char, level: l, got: grant(p, r) }); } p.items[id]--; markDirty(); return { unlocked: un }; }
    else if (id === 'reroll') { const k = Math.max(0, Math.min(2, slot | 0)), cur = dailySet(p)[k]; if (!cur) throw new Bad('Missão inválida'); if (p.mis.claimed[cur.id]) throw new Bad('Missão já resgatada', 409); const used = new Set(dailySet(p).map(m => m.id)); const opts = D_POOL.map((m, i) => i).filter(i => !used.has(D_POOL[i].id)); if (!opts.length) throw new Bad('Sem opções', 409); p.mis.rr = { ...(p.mis.rr || {}), [k]: opts[(now() / 1000 | 0) % opts.length] }; }
    p.items[id]--; markDirty(); return {};
  }
  function setRegion(p, { region }) { ensure(p); region = String(region || '').toUpperCase(); if (!REGIONS[region]) throw new Bad('Região inválida'); const S = seasonInfo(now()).n; if (region === p.region) return {}; if (p.rank_chg === S) throw new Bad('Você já trocou de região nesta temporada', 409); p.region = region; p.rank_chg = S; bumpAll(); markDirty(); return {}; }

  function handle(route, p, body) {
    switch (route) {
      case 'rank/me': return me(p);
      case 'rank/ranked': return rankedView(p);
      case 'rank/board': return getBoard(p, body || {});
      case 'rank/missions': return missionList(p);
      case 'rank/history': return history(p, body?.off | 0, Math.min(50, body?.lim | 0 || 20));
      case 'rank/claim': { const r = claim(p, body || {}); bumpAll(); return { ...r, me: me(p) }; }
      case 'rank/equip': { equip(p, body || {}); return me(p); }
      case 'rank/use': { const r = useItem(p, body || {}); return { ...r, me: me(p) }; }
      case 'rank/region': { setRegion(p, body || {}); return me(p); }
      case 'rank/player': { const r = publicProfile(body?.id || ''); if (!r) throw new Bad('Jogador não encontrado', 404); return r; }
    }
    throw new Bad('Rota não encontrada', 404);
  }
  return { touch, ensure, onMatch, handle, publicProfile, getBoard, me, seasonInfo, tierOf, rtierOf, rankedView, rollover, readyCount, arenaReady, rtReady, diagnostics, Bad, regionFromCountry, detectRegion, grant, ITEM, COSM, missionList, sid };
}
