/* CyberArena · servidor ONLINE próprio (sem Netlify, sem banco de dados, sem dependências).
   Serve o site (arquivos da pasta do jogo) + a mesma API do Netlify em /api/*:
   perfil, matchmaking, salas (batalha 16 / mundo aberto), sync, resultado, ranking e "online agora".
   Rodar:  node online-server/server.mjs   (PORT=3000 por padrão)
   Perfis (troféus/XP) ficam em online-server/data/players.json. Salas ficam só na memória. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash, randomUUID } from 'node:crypto';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createSocial } from './social.mjs';
import { createRanking, RANKED_UNLOCK } from './ranking.mjs';
import { createModeration } from './moderation.mjs';
import { createClubs } from './clubs.mjs';
import { createReplays, REPLAY_TTL } from './replays.mjs';
import { createStore } from './store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = 16, BATTLE_MS = 10 * 60 * 1000;
const TROPHY_TABLE = [0, 32, 24, 18, 13, 8, 8, 4, 4, 0, 0, -4, -4, -7, -7, -10, -10];
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-admin-token' };

/* ---------------- util ---------------- */
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const sha = s => createHash('sha256').update(s).digest('hex');
const isId = s => typeof s === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(s);
const cleanName = s => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16) : '') || '';
const cleanPlat = s => (s === 'apk' ? 'apk' : 'web');
const cleanSkin = s => (typeof s === 'string' && /^[a-z0-9_]{1,16}$/.test(s) ? s : '');
const cleanChar = s => (['cyber', 'nexus', 'atlas'].includes(s) ? s : '');
const cleanCode = s => (typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) : '') || null;
const cleanText = s => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 120) : '');
const num = (v, a, b, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };

const RANKS = [[0, 'Bronze'], [200, 'Prata'], [500, 'Ouro'], [900, 'Platina'], [1400, 'Diamante'], [2000, 'Mestre'], [2800, 'Cyber Lenda']];
function rankOf(t) { let i = 0; RANKS.forEach((r, k) => { if (t >= r[0]) i = k; }); const next = RANKS[i + 1], span = next ? next[0] - RANKS[i][0] : 400; const tier = next ? 3 - Math.min(2, Math.floor((t - RANKS[i][0]) / span * 3)) : 1; return { name: RANKS[i][1], tier, index: i, min: RANKS[i][0], next: next ? next[0] : null }; }
function levelOf(xp) { let lvl = 1, need = 250, left = xp; while (left >= need && lvl < 100) { left -= need; lvl++; need = 250 + (lvl - 1) * 50; } return { level: lvl, levelXp: left, levelNext: need }; }
const profileOut = p => ({ id: p.id, name: p.name, skin: p.skin, trophies: p.trophies, xp: p.xp, ...levelOf(p.xp), wins: p.wins, kills: p.kills, matches: p.matches, bestPlacement: p.best_placement ?? null, rank: rankOf(p.trophies) });

/* ---------------- estado ---------------- */
const players = new Map();   // id -> perfil (persistido)
const rooms = new Map();     // id -> sala (memória)
let eventSeq = 0, dirty = false;

fs.mkdirSync(DATA_DIR, { recursive: true });
/* PERSISTÊNCIA (store.mjs): Redis com UM REGISTRO por jogador + arquivo atômico + snapshots por hora. Variáveis: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
   (ou KV_REST_API_URL + KV_REST_API_TOKEN). Sem elas só o arquivo local é usado (no Render grátis ele é apagado a cada deploy: use o Redis ou um Disco Persistente). */
const RURL = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/$/, ''), RTOK = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const RKEY = process.env.REDIS_KEY || 'cyberarena:players', PREFIX = RKEY.replace(/:players$/, '') || 'cyberarena';
const store = createStore({ dir: DATA_DIR, url: RURL, token: RTOK, prefix: PREFIX });
const remoteOn = store.on, redisCmd = store.rcmd;
const pcol = store.collection('players', { fileName: 'players.json', legacyKey: RKEY,
  fileParse: t => new Map(JSON.parse(t).map(p => [p.id, JSON.stringify(p)])), fileBuild: m => '[' + [...m.values()].join(',') + ']',
  prefer: (l, r) => ((JSON.parse(l).matches || 0) > (JSON.parse(r).matches || 0)) ? l : r });   // na dúvida, vale quem tem mais partidas
pcol.applyRemote = remote => { for (const [id, json] of remote) { const l = players.get(id), r = JSON.parse(json); if (!l || (r.matches || 0) >= (l.matches || 0)) players.set(id, r); } dirty = true; };
for (const [id, json] of await pcol.load()) players.set(id, JSON.parse(json));
console.log(`perfis carregados: ${players.size} · origem: ${pcol.loadedFrom} · Redis: ${remoteOn ? 'ligado' : 'desligado'}`);
dirty = true;   // após o boot, envia ao Redis tudo o que ele ainda não tem (migração de arquivo/formato antigo)
if (!remoteOn && (process.env.RENDER || process.env.RENDER_EXTERNAL_URL)) console.error('ATENÇÃO: sem Redis no Render, os dados somem a cada deploy/reinício. Defina UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN.');
let flushing = false;
async function savePlayers(force = false) {
  if (flushing || (!dirty && !force)) return; flushing = true; dirty = false;
  try { const m = new Map(); for (const p of players.values()) m.set(p.id, JSON.stringify(p)); if (!(await pcol.flush(m, { force }))) dirty = true; }   // dirty fica ligado até arquivo e Redis estarem em dia
  catch (e) { dirty = true; console.error('salvar perfis', e); } finally { flushing = false; }
}
setInterval(() => { savePlayers().catch(() => { }); store.tick().catch(() => { }); }, 4000).unref();
let leaving = false;
async function shutdown(code = 0) {
  if (leaving) return; leaving = true; store.forceAll(true);
  try { for (const r of rooms.values()) if (r.mode === 'battle' && !r.replayDone) replays.finalize(r); } catch { }
  try { for (let i = 0; i < 20 && flushing; i++) await new Promise(r => setTimeout(r, 250)); await savePlayers(true); await mod.save(); await clubs.save(); await replays.saveIdx(); } catch (e) { console.error('erro ao salvar no desligamento', e); }
  process.exit(code);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => shutdown(0));
process.on('uncaughtException', e => { console.error('ERRO NÃO TRATADO:', e); shutdown(1); });
process.on('unhandledRejection', e => console.error('promessa rejeitada:', e));

/* Anti-sono: hospedagens grátis (Render) dormem sem tráfego. O servidor chama o próprio endereço público a cada 10 min.
   Usa KEEPALIVE_URL, ou RENDER_EXTERNAL_URL (Render cria sozinho), ou RAILWAY_PUBLIC_DOMAIN. */
const SELF_URL = (process.env.KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : '')).replace(/\/$/, '');
if (SELF_URL) {
  setInterval(() => { fetch(SELF_URL + '/api/health', { signal: AbortSignal.timeout(15000) }).catch(e => console.error('anti-sono falhou:', e.message)); }, 10 * 60 * 1000).unref();
  console.log('anti-sono ligado:', SELF_URL);
}

/* ---------------- identidade ---------------- */
/* ===== BACKUP ASSINADO: o servidor entrega ao aparelho uma cópia COMPLETA do perfil assinada com HMAC. Se o servidor perder o perfil,
   o aparelho devolve a cópia e ela é restaurada na hora, sem limites artificiais e sem esconder o jogador do ranking. Forjar exige o segredo. */
let BK_SECRET = process.env.BACKUP_SECRET || '';
async function loadBackupSecret() {
  const f = path.join(DATA_DIR, 'backup.secret');
  if (!BK_SECRET && remoteOn) { try { let v = await redisCmd(['GET', PREFIX + ':secret']); if (!v) { await redisCmd(['SET', PREFIX + ':secret', crypto.randomBytes(24).toString('hex'), 'NX']); v = await redisCmd(['GET', PREFIX + ':secret']); } if (v) BK_SECRET = String(v); } catch (e) { console.error('segredo de backup: Redis indisponível', e.message); } }
  if (!BK_SECRET) { try { BK_SECRET = fs.readFileSync(f, 'utf8').trim(); } catch { } }
  if (!BK_SECRET) BK_SECRET = crypto.randomBytes(24).toString('hex');
  try { fs.writeFileSync(f, BK_SECRET); } catch { }
}
await loadBackupSecret();
const BK_FIELDS = ['name', 'skin', 'char', 'trophies', 'xp', 'wins', 'kills', 'matches', 'best_placement', 'region', 'ct', 'peak_all', 'peak_s', 'season', 'streak', 'best_streak', 'rk', 'mas', 'cos', 'eq', 'items', 'road', 'roadS', 'mail', 'slog', 'club', 'clubInfo'];
const bkSig = (id, d) => crypto.createHmac('sha256', BK_SECRET).update(id + '.' + d).digest('base64url').slice(0, 32);
function makeBackup(p) { const o = {}; for (const k of BK_FIELDS) if (p[k] !== undefined) o[k] = p[k]; const d = JSON.stringify(o); return { v: 2, d, sig: bkSig(p.id, d), at: nowMs() }; }
function verifyBackup(id, bk) { try { if (!bk || bk.v !== 2 || typeof bk.d !== 'string' || bk.d.length > 200000 || typeof bk.sig !== 'string') return null; const ok = crypto.timingSafeEqual(Buffer.from(bkSig(id, bk.d)), Buffer.from(bk.sig.padEnd(32, '_').slice(0, 32))); return ok ? JSON.parse(bk.d) : null; } catch { return null; } }
const ALLOW_LEGACY = process.env.ALLOW_LEGACY_BACKUPS !== '0';   // backups antigos (sem assinatura): aceitos com verificação de plausibilidade; ponha 0 depois da migração
function applyBackup(p, bk, id) {
  const signed = verifyBackup(id, bk);
  if (signed) { for (const k of BK_FIELDS) if (signed[k] !== undefined && k !== 'club' && k !== 'clubInfo') p[k] = signed[k]; if (signed.name) p.name = cleanName(signed.name) || p.name; p.restoredAt = nowMs(); p.restoredFrom = 'assinado'; return 'assinado'; }
  if (ALLOW_LEGACY && bk && typeof bk === 'object' && !bk.v) {   // formato antigo: só números básicos. Aceita se for plausível; senão limita e esconde do ranking por 5 partidas reais
    const n = (v, mx) => Math.max(0, Math.min(mx, Math.floor(+v) || 0)); const matches = n(bk.matches, 100000);
    let tr = n(bk.trophies, 6000), wins = Math.min(n(bk.wins, 100000), matches), kills = Math.min(n(bk.kills, 1000000), matches * 16), xp = Math.min(n(bk.xp, 2000000), matches * 450 + 600);
    const maxTr = 250 + matches * 30, plausible = tr <= maxTr; if (!plausible) tr = maxTr;
    Object.assign(p, { trophies: tr, xp, wins, kills, matches, best_placement: bk.best >= 1 && bk.best <= 16 ? Math.floor(bk.best) : null });
    p.restoredAt = nowMs(); p.restoredFrom = plausible ? 'legado' : 'legado-implausivel'; if (!plausible) p.hide_until_m = matches + 5; return p.restoredFrom;
  }
  return null;
}
function auth(body) {
  const id = body?.playerId, secret = body?.secret;
  if (!isId(id) || typeof secret !== 'string' || secret.length < 16 || secret.length > 128) throw new HttpError(400, 'Identidade inválida');
  const name = cleanName(body.name), skin = cleanSkin(body.skin), char = cleanChar(body.char), h = sha(secret);
  let p = players.get(id);
  if (!p) { p = { id, secret_hash: h, name: name || 'Cyber' + Math.floor(1000 + Math.random() * 9000), skin: skin || 'cyber', char: char || 'nexus', trophies: 0, xp: 0, wins: 0, kills: 0, matches: 0, best_placement: null, last_chat_at: 0 };
    p.fresh_until = nowMs() + 10 * 60000; if (body.backup) applyBackup(p, body.backup, id);   // perfil perdido no servidor: restaura da cópia do aparelho (assinada = completa)
    players.set(id, p); dirty = true; }
  else if (p.secret_hash !== h) throw new HttpError(403, 'Identidade não confere');
  else if (body.backup && p.fresh_until > nowMs() && !p.matches && !p.restoredAt && applyBackup(p, body.backup, id)) { dirty = true; }   // perfil recém-criado por outra rota: ainda dá para restaurar
  else { if (name && name !== p.name && !(p.mod && p.mod.badNames && p.mod.badNames.includes(name))) { p.name = name; dirty = true; } if (skin && skin !== p.skin) { p.skin = skin; dirty = true; } if (char && char !== p.char) { p.char = char; dirty = true; } }
  return p;
}

/* ---------------- salas ---------------- */
const nowMs = () => Date.now();
const live = (m, ms) => !m.left && nowMs() - m.last_seen < ms;
const activeCount = (r, ms) => { let n = 0; for (const m of r.members.values()) if (live(m, ms)) n++; return n; };
/* amigos + grupo + chat + voz do lobby (online-server/social.mjs) */
const chatGuard = (p, text) => { const u = mod.isMuted(p); if (u) throw new HttpError(403, 'Você está silenciado até ' + new Date(u).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + ' (BRT)'); mod.logChat(p, text, 'grupo'); };
const social = createSocial({ players, rooms, live, rankOf, levelOf, markDirty: () => { dirty = true; }, HttpError, cleanText, cleanCode, chatGuard });
let replaysRef = null;
const ranking = createRanking({ players, markDirty: () => { dirty = true; }, rankOf, levelOf, replayAlive: id => !!(replaysRef && replaysRef.has(id)), pendingRoom: id => { const r = rooms.get(id); return !!(r && r.mode === 'battle' && !r.replayDone); } });
/* moderação: casos/auditoria/apelos ficam em moddata.json (e no Redis, se ligado). Painel: /admin com ADMIN_TOKEN (24+ caracteres) no ambiente. */
const mod = createModeration({ players, markDirty: () => { dirty = true; }, sid: p => String(p.id).slice(0, 8), adminToken: process.env.ADMIN_TOKEN || '',
  persist: store.docPersist('mod', { fileName: 'moddata.json', legacyKey: RKEY + ':mod',
    split: j => { const m = new Map(); m.set('meta', JSON.stringify({ cfg: j.cfg, seq: j.seq, words: j.words })); for (const c of j.cases || []) m.set('c:' + c.id, JSON.stringify(c)); for (const a of j.appeals || []) m.set('p:' + a.id, JSON.stringify(a)); const au = j.audit || []; for (let i = 0; i < au.length; i += 100) m.set('a:' + String(i / 100).padStart(5, '0'), JSON.stringify(au.slice(i, i + 100))); return m; },
    join: m => { const o = { cases: [], audit: [], appeals: [], seq: 1 }; for (const [k, v] of [...m].sort((a, b) => a[0] < b[0] ? -1 : 1)) { const x = JSON.parse(v); if (k === 'meta') { o.cfg = x.cfg; o.seq = x.seq; if (x.words) o.words = x.words; } else if (k[0] === 'c') o.cases.push(x); else if (k[0] === 'p') o.appeals.push(x); else if (k[0] === 'a') o.audit.push(...x); } return o; } }) });
await mod.start();
const clubs = createClubs({ players, markDirty: () => { dirty = true; }, ranking, mod, sid: p => String(p.id).slice(0, 8), HttpError, cleanText,
  persist: store.docPersist('clubs', { fileName: 'clubs.json', legacyKey: RKEY + ':clubs',
    split: j => { const m = new Map(); m.set('meta', JSON.stringify({ msgSeq: j.msgSeq })); for (const c of j.clubs || []) m.set('c:' + c.id, JSON.stringify(c)); return m; },
    join: m => { const o = { clubs: [], msgSeq: 1 }; for (const [k, v] of m) { const x = JSON.parse(v); if (k === 'meta') o.msgSeq = x.msgSeq || 1; else o.clubs.push(x); } return o; } }) });
await clubs.start();
const replays = createReplays({ dir: path.join(DATA_DIR, 'replays'), redis: { on: () => remoteOn, cmd: redisCmd } }); replaysRef = replays; await replays.load();
const nameOfPid = pid => (players.get(pid) || {}).name || '';
if (!mod.adminOn()) console.log('AVISO: painel /admin DESATIVADO. Defina ADMIN_TOKEN (24+ caracteres) nas variáveis de ambiente do Render.'); else console.log('painel de moderação ligado em /admin');
function membersOf(r) { return [...r.members.values()].filter(m => live(m, 10000)).sort((a, b) => a.joined_at - b.joined_at).map(m => { const p = players.get(m.pid); return { id: m.pid, name: p.name, skin: p.skin, trophies: p.trophies, plat: m.plat || 'web', s: m.state, alive: m.alive, age: nowMs() - m.last_seen }; }); }
function hostOf(r) { const h = [...r.members.values()].filter(m => live(m, 4000)).sort((a, b) => a.joined_at - b.joined_at)[0]; return h ? h.pid : null; }
function roomInfo(r, hostId, pl) { return { roomId: r.id, mode: r.mode, ranked: !!r.ranked, seed: r.seed, code: r.code, startAt: r.start_at, endAt: r.mode === 'battle' ? r.start_at + BATTLE_MS : null, serverNow: nowMs(), hostId, players: pl.map(m => ({ id: m.id, name: m.name, skin: m.skin, trophies: m.trophies })) }; }
function pushEvent(r, from, type, data) { r.events.push({ id: ++eventSeq, from, type, data, t: nowMs() }); if (r.events.length > 600) r.events.splice(0, r.events.length - 600); }

let lastClean = 0;
function cleanup() {
  const t = nowMs(); if (t - lastClean < 15000) return; lastClean = t;
  for (const [id, r] of rooms) {
    r.events = r.events.filter(e => t - e.t < 120000);
    if (r.mode === 'battle' && !r.replayDone && ((r.ended_at && t - r.ended_at > 25000) || t - r.start_at > 1150000)) replays.finalize(r);
    const anySeen = [...r.members.values()].some(m => t - m.last_seen < 600000);
    if ((r.ended_at && t - r.ended_at > 600000) || (r.mode !== 'battle' && !anySeen) || (r.mode === 'battle' && t - r.start_at > 1200000)) rooms.delete(id);
  }
}

function queue(p, body) {
  const mode = ['open', 'space', 'train', 'soccer_gold', 'soccer_blue'].includes(body.mode) ? body.mode : 'battle', ranked = mode === 'battle' && body.ranked === true, code = ranked ? '' : cleanCode(body.code);
  if (ranked) { ranking.ensure(p); if (p.trophies < RANKED_UNLOCK) throw new HttpError(403, `A Ranqueada libera com ${RANKED_UNLOCK} troféus na Batalha`); }   // soccer_* = estádios (um por mapa): quem entra cai na sala que já tem gente e ainda não está cheia, igual ao mundo aberto;   // 'open' = mundo aberto, 'space' = teste de poderes online, 'train' = treino online (sala livre, separada do mundo aberto)
  cleanup();
  for (const r of rooms.values()) { const m = r.members.get(p.id); if (m && !m.left) m.left = true; }
  let room = null, best = -1;
  const t = nowMs();
  /* grupo: quem entra depois cai na MESMA sala do primeiro membro (se ainda der: não começou e não está cheia) */
  const partyId = !ranked && typeof body.party === 'string' && /^[A-Z0-9]{8}$/.test(body.party) ? body.party : null;
  const pr = social.roomFor(p.id, partyId, mode, code);
  const prOk = pr && (mode !== 'battle' ? activeCount(pr, 10000) < MAX_PLAYERS : pr.start_at > t + 1000 && activeCount(pr, 8000) < MAX_PLAYERS);
  if (prOk) room = pr;
  if (room) { /* sala do grupo */ }
  else if (mode === 'battle') {
    for (const r of rooms.values()) {
      if (r.mode !== 'battle' || r.ended_at || r.start_at <= t + 2000 || r.code !== code || !!r.ranked !== ranked) continue;
      const n = activeCount(r, 8000); if (n >= MAX_PLAYERS) continue;
      if (!code && !bracketOk(r, p, t)) continue;   // matchmaking por habilidade (só em partidas públicas)
      if (n > best || (n === best && room && r.start_at < room.start_at)) { best = n; room = r; }
    }
    if (!room) { room = makeRoom('battle', code, t + (code ? 30000 : 25000)); room.ranked = ranked; }
  } else {
    for (const r of rooms.values()) {
      if (r.mode !== mode || r.ended_at || r.code !== code) continue;
      const n = activeCount(r, 10000); if (n >= MAX_PLAYERS) continue;
      if (n > best || (n === best && room && r.created_at < room.created_at)) { best = n; room = r; }
    }
    if (!room) room = makeRoom(mode, code, t);
  }
  const old = room.members.get(p.id);
  if (old) { old.left = false; old.last_seen = t; old.alive = true; old.plat = cleanPlat(body.platform); }
  else room.members.set(p.id, { pid: p.id, plat: cleanPlat(body.platform), joined_at: t, last_seen: t, state: null, alive: true, left: false, placement: null, rewarded: false, result: null });
  if (mode === 'battle' && activeCount(room, 8000) >= MAX_PLAYERS) room.start_at = Math.min(room.start_at, t + 3000);
  social.setRoom(p.id, partyId, room);
  return roomInfo(room, hostOf(room), membersOf(room));
}
/* Matchmaking por faixa: o jogador entra numa sala pública se a diferença de rank (Bronze…Cyber Lenda)
   para a média da sala for pequena. A tolerância cresce conforme a sala se aproxima do início (sala quase
   vazia aceita qualquer um, para ninguém ficar esperando sozinho). */
const skillIdx = (p, ranked) => ranked ? ranking.rtierOf((p.rk && p.rk.rp) || 0).index : rankOf(p.trophies).index;
function roomAvgRank(r, t) { let sum = 0, n = 0; for (const m of r.members.values()) if (live(m, 8000)) { sum += skillIdx(players.get(m.pid), r.ranked); n++; } return n ? sum / n : null; }
function bracketOk(r, p, t) {
  const avg = roomAvgRank(r, t); if (avg === null) return true;
  const waited = Math.max(0, t - r.created_at), tol = 1 + Math.floor(waited / 8000);   // 1 faixa, +1 a cada 8s da sala
  return Math.abs(skillIdx(p, r.ranked) - avg) <= tol;
}
function makeRoom(mode, code, startAt) {
  const r = { id: randomUUID(), mode, code, seed: Math.floor(Math.random() * 2147483647), start_at: startAt, ended_at: null, bots: [], scores: {}, deaths: 0, created_at: nowMs(), members: new Map(), events: [] };
  rooms.set(r.id, r); return r;
}

function sync(p, body) {
  const roomId = body.roomId; if (!isId(roomId)) throw new HttpError(400, 'Sala inválida');
  const r = rooms.get(roomId); if (!r) throw new HttpError(404, 'Sala não encontrada');
  const m = r.members.get(p.id); if (!m || m.left) throw new HttpError(409, 'Você não está nesta sala');
  const stateStr = JSON.stringify(body.state ?? null); m.state = stateStr.length <= 1024 ? (body.state ?? null) : null; m.last_seen = nowMs();
  const host = hostOf(r), t = nowMs();
  const isBattle = r.mode === 'battle', running = isBattle && t >= r.start_at && !r.ended_at;
  if (host === p.id && Array.isArray(body.bots)) { const bots = body.bots.slice(0, MAX_PLAYERS); if (JSON.stringify(bots).length < 16000) r.bots = bots; }
  replays.sample(r, t, nameOfPid);   // grava o quadro do replay (1 por segundo, só em partida rodando)
  const evs = Array.isArray(body.events) ? body.events.slice(0, 30) : [];
  for (const e of evs) {
    const type = typeof e?.type === 'string' ? e.type : '', d = e?.data && typeof e.data === 'object' ? e.data : {};
    if (type === 'chat') {
      const text = cleanText(d.text); if (!text) continue;
      if (mod.isMuted(p)) continue;   // silenciado: a mensagem não sai
      if (t - (p.last_chat_at || 0) < 700) continue; p.last_chat_at = t; mod.logChat(p, text, 'sala:' + r.id.slice(0, 6));
      pushEvent(r, p.id, 'chat', { text, name: p.name });
    } else if (type === 'hit') {
      if (!running && r.mode !== 'space' && r.mode !== 'train') continue;   // no teste de poderes e no treino online os jogadores podem se acertar
      const hv = { target: String(d.target ?? '').slice(0, 64), dmg: num(d.dmg, 0, 20000), kind: String(d.kind ?? '').slice(0, 12), x: num(d.x, -500, 500), y: num(d.y, -50, 100), z: num(d.z, -500, 500), by: String(d.by ?? p.id).slice(0, 64) };
      replays.hit(r, t, hv, hv.by, nameOfPid);   // golpe entra no replay
      pushEvent(r, p.id, 'hit', hv);
    } else if (type === 'death') {
      if (!isBattle || r.ended_at) continue;
      const victim = String(d.victim ?? '').slice(0, 64), killer = String(d.killer ?? '').slice(0, 64);
      if (victim !== p.id && host !== p.id) continue;
      if (victim !== p.id && !/^b\d{1,2}$/.test(victim)) continue;
      if (r.scores[victim]?.p) continue;
      const alive = MAX_PLAYERS - r.deaths; r.scores[victim] = { ...(r.scores[victim] || { k: 0 }), p: alive };
      if (killer && killer !== victim) r.scores[killer] = { ...(r.scores[killer] || { k: 0 }), k: (r.scores[killer]?.k || 0) + 1 };
      r.deaths++;
      if (victim === p.id) { m.alive = false; m.placement = alive; }
      replays.death(r, t, victim, killer, alive, String(d.name ?? '').slice(0, 16), String(d.kname ?? '').slice(0, 16), nameOfPid);
      pushEvent(r, p.id, 'death', { victim, killer, placement: alive, name: String(d.name ?? '').slice(0, 16), kname: String(d.kname ?? '').slice(0, 16) });
    } else if (type === 'fx') {
      const s = JSON.stringify(d); if (s.length < 400) pushEvent(r, p.id, 'fx', d);
    }
  }
  if (isBattle && !r.ended_at && t >= r.start_at && (t > r.start_at + BATTLE_MS + 15000 || MAX_PLAYERS - r.deaths <= 1)) { replays.sample(r, t, nameOfPid, true); r.ended_at = t; }   // quadro final forçado no instante em que a partida termina
  const since = Math.max(0, Math.floor(Number(body.since) || 0));
  const events = r.events.filter(e => e.id > since && t - e.t < 20000).slice(0, 200);
  const status = r.mode !== 'battle' ? 'open' : r.ended_at ? 'ended' : t < r.start_at ? 'waiting' : 'running';
  return {
    serverNow: nowMs(), status, startAt: r.start_at, endAt: isBattle ? r.start_at + BATTLE_MS : null, hostId: host,
    players: membersOf(r), bots: r.bots, events: events.map(e => ({ id: e.id, from: e.from, type: e.type, data: e.data })),
    cursor: events.length ? events[events.length - 1].id : since, scores: r.scores, alive: MAX_PLAYERS - r.deaths,
  };
}

function finish(p, body) {
  const roomId = body.roomId; if (!isId(roomId)) throw new HttpError(400, 'Sala inválida');
  const r = rooms.get(roomId); if (!r || r.mode !== 'battle') throw new HttpError(404, 'Partida não encontrada');
  const m = r.members.get(p.id); if (!m) throw new HttpError(409, 'Você não está nesta partida');
  if (m.rewarded && m.result) return { ...m.result, profile: profileOut(p) };
  const t = nowMs(); if (t < r.start_at + 5000) throw new HttpError(409, 'A partida ainda não começou');
  const alive = MAX_PLAYERS - r.deaths;
  let placement = m.placement ?? (alive <= 1 ? 1 : alive);
  if (!m.placement && !r.ended_at) { placement = alive; m.alive = false; m.placement = alive; r.scores[p.id] = { ...(r.scores[p.id] || { k: 0 }), p: alive }; r.deaths++; }
  placement = Math.max(1, Math.min(MAX_PLAYERS, placement));
  const kills = Math.min(15, Number(r.scores?.[p.id]?.k || 0));
  if (mod.rankFrozen(p)) { p.matches++; dirty = true; const fr = { placement, kills, trophiesDelta: 0, xpGain: 0, frozen: true }; m.rewarded = true; m.result = fr; m.left = true; return { ...fr, profile: profileOut(p) }; }   // suspensão do ranqueado: sem troféus/XP/missões
  ranking.ensure(p);
  const others = [...r.members.values()].filter(o => o.pid !== p.id).map(o => String(o.pid).slice(0, 8)).slice(0, 4);   // outros humanos da partida (sentinela de conluio)
  const base = TROPHY_TABLE[placement] + 2 * kills, xpBase = 40 + 15 * kills + 6 * (17 - placement);
  const x = ranking.onMatch(p, { ranked: !!r.ranked, placement, kills, base, xpBase, humans: Math.max(1, activeCount(r, 20000)), extra: { dur: Math.max(0, Math.round((nowMs() - r.start_at) / 1000)), rm: r.id.slice(0, 8), ...(others.length ? { w: others } : {}) } });   // streak, boosts, escudo, maestria, missões e histórico
  clubs.onMatch(p, { placement, kills });
  if (p.hist[0] && p.hist[0].t >= t - 5000) { p.hist[0].rep = { id: r.id, exp: nowMs() + REPLAY_TTL }; if (r.mode === 'battle' && !r.replayDone) p.hist[0].pend = r.id; }   // replay disponível ~30 s após o fim da partida
  const trophiesDelta = x.trophiesDelta, xpGain = x.xpGain;
  p.xp += xpGain; p.wins += placement === 1 ? 1 : 0; p.kills += kills; p.matches++;
  p.best_placement = Math.min(p.best_placement ?? 99, placement); dirty = true;
  const result = { placement, kills, trophiesDelta, xpGain, bonus: x.bonus, streak: x.streak, tierUp: x.tierUp, mastery: x.mastery, missionsReady: x.missionsReady, ...(r.ranked ? { ranked: x.ranked } : {}) };
  m.rewarded = true; m.result = result; m.left = true;
  return { ...result, profile: profileOut(p) };
}

const TR_CACHE = new Map();
async function translateRoute(req, res) {
  const u = new URL(req.url, 'http://x'), sl = u.searchParams.get('sl') || 'auto', tl = u.searchParams.get('tl') || '', q = (u.searchParams.get('q') || '').slice(0, 3500);
  if (!/^[A-Za-z-]{2,8}$/.test(tl) || !/^[A-Za-z-]{2,8}$/.test(sl) || !q) return send(res, 400, { error: 'parâmetros' });
  const key = sl + '|' + tl + '|' + q, hit = TR_CACHE.get(key); if (hit) return send(res, 200, { text: hit, cached: true });
  const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + sl + '&tl=' + tl + '&dt=t&q=' + encodeURIComponent(q), { signal: AbortSignal.timeout(8000) });
  if (!r.ok) return send(res, 502, { error: 'tradutor ' + r.status });
  const j = await r.json(), text = j[0].map(s => s[0]).join('');
  if (TR_CACHE.size > 30000) TR_CACHE.delete(TR_CACHE.keys().next().value); TR_CACHE.set(key, text);
  return send(res, 200, { text });
}

/* v211: bônus de anúncio no fim da partida — repete UMA vez o ganho de troféus/XP da partida (só se foi positivo) */
function adBonus(p, body) {
  const roomId = body.roomId; if (!isId(roomId)) throw new HttpError(400, 'Sala inválida');
  const r = rooms.get(roomId); const m = r?.members.get(p.id);
  if (!m || !m.rewarded || !m.result) throw new HttpError(409, 'Partida ainda sem resultado');
  if (m.bonus) return { ...m.bonus, profile: profileOut(p) };
  const d = Math.max(0, Number(m.result.trophiesDelta) || 0), xp = Math.max(0, Number(m.result.xpGain) || 0);
  if (m.result.frozen) return { trophiesDelta: 0, xpGain: 0, profile: profileOut(p) };
  p.trophies = (p.trophies || 0) + d; p.xp += xp; dirty = true; m.bonus = { trophiesDelta: d, xpGain: xp };
  return { ...m.bonus, profile: profileOut(p) };
}

/* ---------------- HTTP ---------------- */
const send = (res, status, data) => { /*gz-api*/ const b = JSON.stringify(data), h = { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS }; if (b.length > 300 && /\bgzip\b/.test(res._ae || '')) { const z = zlib.gzipSync(b, { level: 4 }); h['content-encoding'] = 'gzip'; h.vary = 'accept-encoding'; res.writeHead(status, h); return res.end(z); } res.writeHead(status, h); res.end(b); };

async function adminApi(req, res, route) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const actor = mod.adminAuth(req.headers['x-admin-token'], ip);
  let body = {}; if (req.method === 'POST') { let text = ''; for await (const c of req) { text += c; if (text.length > (route === 'restore' ? 80e6 : 20000)) throw new HttpError(413, 'Requisição grande demais'); } try { body = JSON.parse(text || '{}'); } catch { throw new HttpError(400, 'JSON inválido'); } }
  const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  if (route === 'persist') return send(res, 200, { ...store.status(), rank: ranking.diagnostics() });
  if (route === 'backup') {   // baixa TUDO (jogadores, clubes, moderação) num arquivo — guarde fora do servidor
    const bundle = { v: 1, at: nowMs(), players: [...players.values()], clubs: clubs.snapshot(), mod: mod.snapshot() }; mod.adminHandle('audit', {}, {}, actor);
    res.writeHead(200, { 'content-type': 'application/json', 'content-disposition': `attachment; filename="cyberarena-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json"`, 'cache-control': 'no-store', ...CORS }); return res.end(JSON.stringify(bundle));
  }
  if (route === 'restore') {
    const b = body.bundle; if (body.confirm !== 'RESTAURAR' || !b || !Array.isArray(b.players)) throw new HttpError(400, 'Envie { confirm: "RESTAURAR", bundle } com um backup válido');
    if (!b.players.every(p => p && typeof p.id === 'string')) throw new HttpError(400, 'Backup inválido (jogadores)');
    const pre = { v: 1, at: nowMs(), players: [...players.values()], clubs: clubs.snapshot(), mod: mod.snapshot() };   // cópia de segurança do estado atual antes de restaurar
    try { fs.writeFileSync(path.join(DATA_DIR, 'backups', `pre-restore-${nowMs()}.json`), JSON.stringify(pre)); } catch (e) { throw new HttpError(500, 'Não consegui salvar a cópia de segurança; restauração cancelada'); }
    players.clear(); for (const p of b.players) players.set(p.id, p);
    if (b.clubs) clubs.restore(b.clubs); else clubs.restore({ clubs: [] }); if (b.mod) mod.restore(b.mod);
    dirty = true; store.forceAll(true); await savePlayers(true); await mod.save(); await clubs.save(); store.forceAll(false);
    mod.adminHandle('config', {}, {}, actor); return send(res, 200, { ok: true, players: players.size });
  }
  const out = mod.adminHandle(route, body, q, actor); if (route === 'overview') { out.persist = store.status(); out.rank = ranking.diagnostics(); }
  return send(res, 200, out);
}
async function api(req, res, route) {
  if (route === 'translate' && req.method === 'GET') return await translateRoute(req, res);
  try {
    if (route.startsWith('admin/')) return await adminApi(req, res, route.slice(6));
    if (route === 'health') { const ps = store.status(); return send(res, 200, { ok: true, gameApi: true, social: true, rooms: rooms.size, players: players.size, persist: { mode: ps.mode, durable: ps.durable, degraded: ps.degraded, warnings: ps.warnings.length }, ...social.stats() }); }
    if (route === 'leaderboard' && req.method === 'GET') {
      const u = new URL(req.url, 'http://x'), b = ranking.getBoard({ id: '', trophies: 0, ct: {} }, { scope: u.searchParams.get('scope') || 'global', key: u.searchParams.get('key') || '', off: +u.searchParams.get('off') || 0, lim: +u.searchParams.get('lim') || 50 });
      return send(res, 200, { players: b.entries, total: b.total, size: b.size, season: b.season });
    }
    if (route === 'replay' && req.method === 'GET') {
      const id = new URL(req.url, 'http://x').searchParams.get('id') || ''; if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) throw new HttpError(400, 'Replay inválido');
      const buf = await replays.get(id); if (!buf) throw new HttpError(404, 'Replay não encontrado ou expirado (guardamos por 7 dias)');
      let raw; try { raw = zlib.gunzipSync(buf); } catch (_) { throw new HttpError(404, 'Replay corrompido'); } res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS }); return res.end(raw);
    }
    if (route === 'player' && req.method === 'GET') {
      const r = ranking.publicProfile(new URL(req.url, 'http://x').searchParams.get('id') || ''); if (!r) throw new HttpError(404, 'Jogador não encontrado'); return send(res, 200, r);
    }
    if (route === 'stats' && req.method === 'GET') {
      const t = nowMs(); let online = 0, battles = 0, open = 0, waiting = 0, apk = 0, web = 0;
      for (const r of rooms.values()) { const n = activeCount(r, 12000); if (!n) continue; for (const m of r.members.values()) if (live(m, 12000)) { if (m.plat === 'apk') apk++; else web++; }
        online += n; if (r.mode !== 'battle') open += n; else if (!r.ended_at) { battles++; if (r.start_at > t) waiting += n; } }
      return send(res, 200, { online, apk, web, battles, openWorld: open, waitingBattle: waiting, registered: players.size });
    }
    if (route === 'online' && req.method === 'GET') {
      const on = new Set(), wait = new Set(), t = nowMs();
      for (const r of rooms.values()) for (const m of r.members.values()) if (live(m, 12000)) { on.add(m.pid); if (r.mode === 'battle' && !r.ended_at && r.start_at > t) wait.add(m.pid); }
      return send(res, 200, { online: on.size, waitingBattle: wait.size });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Método não permitido');
    let text = ''; for await (const c of req) { text += c; if (text.length > 24000) throw new HttpError(413, 'Requisição grande demais'); }
    let body; try { body = JSON.parse(text || '{}'); } catch { throw new HttpError(400, 'JSON inválido'); }
    const p = auth(body);
    ranking.touch(p, body, req.headers); mod.touch(p);
    const blocked = mod.gate(p, route); if (blocked) return send(res, 403, blocked);
    if (route.startsWith('mod/')) return send(res, 200, mod.publicHandle(route, p, body));
    if (route.startsWith('club/')) return send(res, 200, clubs.handle(route, p, body));
    if (route.startsWith('rank/')) return send(res, 200, ranking.handle(route, p, body));
    switch (route) {
      case 'profile': return send(res, 200, { ...profileOut(p), region: p.region, tierInfo: ranking.tierOf(p.trophies), streak: p.streak, missionsReady: ranking.readyCount(p), arenaReady: ranking.arenaReady(p), rankedReady: ranking.rtReady(p), mod: mod.summary(p), club: clubs.summary(p), season: ranking.seasonInfo(), bk: makeBackup(p) });
      case 'mm/queue': return send(res, 200, queue(p, body));
      case 'room/sync': return send(res, 200, sync(p, body));
      case 'room/leave': { const r = isId(body.roomId) ? rooms.get(body.roomId) : null; const m = r?.members.get(p.id); if (m) m.left = true; return send(res, 200, { ok: true }); }
      case 'match/finish': return send(res, 200, finish(p, body));
      case 'match/bonus': return send(res, 200, adBonus(p, body));
    }
    if (route.startsWith('social/')) return send(res, 200, social.handle(route, p, body));
    throw new HttpError(404, 'Rota não encontrada');
  } catch (e) {
    if (e && e.status && e.message && (e instanceof HttpError || e instanceof ranking.Bad || e instanceof mod.Bad)) return send(res, e.status, { error: e.message });
    console.error('api error', e); return send(res, 500, { error: 'Erro interno' });
  }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream', '.apk': 'application/vnd.android.package-archive', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const BLOCK = /^\/(online-server|server|netlify|db|legacy|character_sources|tools|\.github|node_modules)(\/|$)|\/\.|^\/(package(-lock)?\.json|drizzle\.config\.ts|server_tmp\.txt)$/i;
const gz = new Map();

function serveStatic(req, res, pathname) {
  let rel; try { rel = decodeURIComponent(pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel === '/') rel = '/index.html';
  if (BLOCK.test(rel)) { res.writeHead(404); return res.end('404'); }
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('404'); }
    const ext = path.extname(file).toLowerCase(), type = MIME[ext] || 'application/octet-stream';
    const heavy = st.size > 400000 || ['.png', '.jpg', '.webp', '.mp3', '.wav', '.bin', '.apk'].includes(ext);
    const cache = ['.html', '.js', '.css', '.webmanifest'].includes(ext) ? 'no-cache' : 'public, max-age=86400';
    const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (range && st.size) {
      let a = range[1] === '' ? Math.max(0, st.size - Number(range[2])) : Number(range[1]), b = range[1] !== '' && range[2] !== '' ? Number(range[2]) : st.size - 1;
      b = Math.min(b, st.size - 1);
      if (a > b) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${b}/${st.size}`, 'accept-ranges': 'bytes', 'content-length': b - a + 1, 'cache-control': cache });
      return fs.createReadStream(file, { start: a, end: b }).pipe(res);
    }
    const canGz = !heavy && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && ['.html', '.js', '.mjs', '.css', '.json', '.svg', '.webmanifest', '.txt'].includes(ext);
    if (canGz) {
      const key = file + st.mtimeMs; let buf = gz.get(key);
      if (!buf) { buf = zlib.gzipSync(fs.readFileSync(file)); gz.set(key, buf); }
      res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip', 'content-length': buf.length, vary: 'accept-encoding', 'cache-control': cache });
      return res.end(buf);
    }
    res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'accept-ranges': 'bytes', 'cache-control': cache });
    fs.createReadStream(file).pipe(res);
  });
}

/* limite simples por IP (anti-abuso): 40 req/s por IP no /api (o jogo faz ~6/s) */
const hits = new Map();
setInterval(() => hits.clear(), 1000).unref();
const limited = req => { const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(); const n = (hits.get(ip) || 0) + 1; hits.set(ip, n); return n > 40; };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  res._ae = req.headers['accept-encoding'] || '';
  if ((url.pathname.startsWith('/api/') || url.pathname === '/api') && req.method !== 'OPTIONS' && limited(req)) return send(res, 429, { error: 'Muitas requisições' });
  if (url.pathname === '/sobre') return serveStatic(req, res, '/site/index.html');   // página de apresentação (opcional); o jogo É o site em "/"
  if (url.pathname === '/admin') { fs.readFile(path.join(__dirname, 'admin.html'), (err, buf) => { if (err) { res.writeHead(404); return res.end('painel não encontrado'); } res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); res.end(buf); }); return; }
  if (url.pathname === '/jogar') { res.writeHead(302, { location: '/' }); return res.end(); }
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return api(req, res, url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, ''));
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  /*site-redirect*/ const SITE = (process.env.SITE_URL || '').replace(/\/$/, ''); if (SITE) { let h = ''; try { h = new URL(SITE).host; } catch {} if (h && (req.headers.host || '') !== h) { res.writeHead(302, { location: SITE + req.url, 'cache-control': 'no-store' }); return res.end(); } }
  serveStatic(req, res, url.pathname);
}).listen(PORT, '0.0.0.0', () => console.log(`CyberArena online em http://localhost:${PORT}  (site + API /api)`));
