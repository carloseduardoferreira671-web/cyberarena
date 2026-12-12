import { DurableObject } from 'cloudflare:workers';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createSocial } from './social.mjs';
import { createRanking, RANKED_UNLOCK } from './ranking.mjs';
import { createModeration } from './moderation.mjs';
import { createClubs } from './clubs.mjs';
import { createReplays, REPLAY_TTL } from './replays.mjs';
import zlib from 'node:zlib';
import { createSupport } from './support.mjs';
import adminHtml from './admin.html';

const MAX_PLAYERS = 16, BATTLE_MS = 10 * 60 * 1000;
const TROPHY_TABLE = [0, 32, 24, 18, 13, 8, 8, 4, 4, 0, 0, -4, -4, -7, -7, -10, -10];
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type,x-admin-token',
};

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const sha = s => createHash('sha256').update(s).digest('hex');
const isId = s => typeof s === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(s);
const BK_FIELDS = ['name', 'skin', 'char', 'trophies', 'xp', 'wins', 'kills', 'matches', 'best_placement', 'region', 'ct', 'peak_all', 'peak_s', 'season', 'streak', 'best_streak', 'rk', 'mas', 'cos', 'eq', 'items', 'road', 'roadS', 'mail', 'slog', 'club', 'clubInfo'];
const cleanName = s => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16) : '') || '';
const cleanPlat = s => (s === 'apk' ? 'apk' : 'web');
const cleanSkin = s => (typeof s === 'string' && /^[a-z0-9_]{1,16}$/.test(s) ? s : '');
const cleanChar = s => (['cyber', 'nexus', 'atlas'].includes(s) ? s : '');
const cleanCode = s => (typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) : '') || null;
const cleanText = s => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 120) : '');
const num = (v, a, b, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };

const RANKS = [[0, 'Bronze'], [200, 'Prata'], [500, 'Ouro'], [900, 'Platina'], [1400, 'Diamante'], [2000, 'Mestre'], [2800, 'Cyber Lenda']];
function rankOf(t) {
  let i = 0; RANKS.forEach((r, k) => { if (t >= r[0]) i = k; });
  const next = RANKS[i + 1], span = next ? next[0] - RANKS[i][0] : 400;
  const tier = next ? 3 - Math.min(2, Math.floor((t - RANKS[i][0]) / span * 3)) : 1;
  return { name: RANKS[i][1], tier, index: i, min: RANKS[i][0], next: next ? next[0] : null };
}
function levelOf(xp) {
  let lvl = 1, need = 250, left = xp;
  while (left >= need && lvl < 100) { left -= need; lvl++; need = 250 + (lvl - 1) * 50; }
  return { level: lvl, levelXp: left, levelNext: need };
}
const profileOut = p => ({
  id: p.id, name: p.name, skin: p.skin, trophies: p.trophies, xp: p.xp, ct: p.ct || {},
  ...levelOf(p.xp), wins: p.wins, kills: p.kills, matches: p.matches,
  bestPlacement: p.best_placement ?? null, rank: rankOf(p.trophies),
});

/* população humana por troféus (Batalha comum): quanto mais troféus, mais jogadores de verdade na sala; o resto são bots que entram como jogadores */
const HUMAN_CAP = tr => tr >= 1250 ? 16 : tr >= 1000 ? 12 : tr >= 700 ? 8 : tr >= 500 ? 4 : tr >= 300 ? 2 : 1;
const WS_ROUTES = new Set(['room/sync', 'room/leave', 'match/finish', 'support/ping']);
export class CyberArenaHub extends DurableObject {
  /* Cada mensagem do cliente é {i, p, b} (id, rota, corpo) e usa EXATAMENTE a mesma lógica do HTTP: a resposta volta como {i, s, b}. */
  async webSocketMessage(ws, message) {
    let m = null; try { m = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message)); } catch (_) { return; }
    if (!m || typeof m.p !== 'string' || !WS_ROUTES.has(m.p)) { try { ws.send(JSON.stringify({ i: m && m.i, s: 400, b: '{"error":"rota inválida"}' })); } catch (_) { } return; }
    try {
      const res = await this.fetch(new Request('https://ws.local/api/' + m.p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m.b || {}) }));
      ws.send(JSON.stringify({ i: m.i, s: res.status, b: await res.text() }));
    } catch (e) { try { ws.send(JSON.stringify({ i: m.i, s: 500, b: '{"error":"interno"}' })); } catch (_) { } }
  }
  webSocketClose(ws) { try { ws.close(); } catch (_) { } }
  webSocketError() { }
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx; this.env = env;
    this.players = new Map(); this.rooms = new Map();
    this.eventSeq = 0; this.dirty = false;
    this.remoteReady = false; this.remoteBusy = false; this.remoteDirty = false;
    this.lastClean = 0; this.lastSave = 0; this.lastModTick = 0;
    this.TR_CACHE = new Map();
    const clean = v => String(v || '').trim().replace(/^["']+|["']+$/g, '').trim();   // tira espaços, quebras de linha e aspas coladas por engano
    this.RURL = clean(env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL).replace(/\/+$/, '');
    this.RTOK = clean(env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN);
    this.RKEY = env.REDIS_KEY || 'cyberarena:players';
    this.remoteOn = !!(this.RURL && this.RTOK);
    this.initPromise = this.init();
  }

  async redisCmd(cmd, ms = 6000) {
    const r = await fetch(this.RURL, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + this.RTOK, 'content-type': 'application/json' },
      body: JSON.stringify(cmd),
      signal: AbortSignal.timeout(ms),
    });
    if (!r.ok) throw new Error('redis HTTP ' + r.status);
    const j = await r.json();
    if (j.error) throw new Error('redis: ' + j.error);
    return j.result;
  }

  async loadRemote() {
    if (!this.remoteOn) return;
    try {
      const raw = await this.redisCmd(['GET', this.RKEY], 8000);
      if (raw) {
        for (const p of JSON.parse(raw)) {
          const l = this.players.get(p.id);
          if (!l || (p.matches || 0) >= (l.matches || 0)) this.players.set(p.id, p);
        }
      }
      this.remoteReady = true; this.lastLoadOk = Date.now(); this.lastError = '';
    } catch (e) { this.lastError = 'load: ' + e.message; console.error('Redis load error:', e.message); }
  }

  async saveRemote(force = false) {
    if (!this.remoteOn || !this.remoteReady || (this.remoteBusy && !force)) return;
    if (!this.dirty && !this.remoteDirty && !force) return;
    this.dirty = false; this.remoteDirty = false; this.remoteBusy = true;
    try { await this.redisCmd(['SET', this.RKEY, JSON.stringify([...this.players.values()])], 8000); this.lastSaveOk = Date.now(); }
    catch (e) { this.remoteDirty = true; this.lastError = 'save: ' + e.message; }
    finally { this.remoteBusy = false; }
  }

  async init() {
    if (this.remoteOn) await this.loadRemote();
    await this.loadBackupSecret();
    const nowMs = () => Date.now();
    const live = (m, ms) => !m.left && nowMs() - m.last_seen < ms;
    const markDirty = () => { this.dirty = true; };
    this.replays = createReplays({ redis: { on: () => this.remoteOn, cmd: c => this.redisCmd(c) } });
    this.mod = createModeration({
      players: this.players, markDirty, sid: p => String(p.id).slice(0, 8), adminToken: this.env.ADMIN_TOKEN || '',
      persist: {
        read: async () => this.remoteOn ? await this.redisCmd(['GET', this.RKEY + ':mod'], 8000) : null,
        write: async str => { if (this.remoteOn) await this.redisCmd(['SET', this.RKEY + ':mod', str], 8000); },
      },
    });
    this.ranking = createRanking({ players: this.players, markDirty, rankOf, levelOf, replayAlive: id => !!(this.replays && this.replays.has(id)), pendingRoom: id => { const r = this.rooms && this.rooms.get(id); return !!(r && r.mode === 'battle' && !r.replayDone); } });
    this.clubs = createClubs({
      players: this.players, markDirty, ranking: this.ranking, mod: this.mod,
      sid: p => String(p.id).slice(0, 8), HttpError, cleanText,
      persist: {
        read: async () => this.remoteOn ? await this.redisCmd(['GET', this.RKEY + ':clubs'], 8000) : null,
        write: async str => { if (this.remoteOn) await this.redisCmd(['SET', this.RKEY + ':clubs', str], 8000); },
      },
    });
    const chatGuard = (p, text) => {
      const u = this.mod.isMuted(p);
      if (u) throw new HttpError(403, 'Você está silenciado até ' + new Date(u).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + ' (BRT)');
      this.mod.logChat(p, text, 'grupo');
    };
    this.social = createSocial({ players: this.players, rooms: this.rooms, live, rankOf, levelOf, markDirty, HttpError, cleanText, cleanCode, chatGuard });
    this.support = createSupport({ players: this.players, redis: { on: () => this.remoteOn, cmd: (c, ms) => this.redisCmd(c, ms) }, key: this.RKEY, audit: (a, b, c) => this.mod.audit(a, b, c), HttpError });
    await this.mod.load(); await this.clubs.load(); await this.replays.load(); await this.support.load();
  }

  async flushBackground() {
    const t = Date.now();
    if (this.remoteOn && !this.remoteReady && t - (this.lastLoadTry || 0) > 15000) { this.lastLoadTry = t; await this.loadRemote(); if (this.remoteReady && !this.bkOk) await this.loadBackupSecret(); }
    if (this.remoteOn && this.support && !this.support.isReady() && t - (this.lastSupTry || 0) > 15000) { this.lastSupTry = t; this.support.load(); }   // se o Redis falhou ao ligar, tenta de novo (sem isso nada era gravado até reiniciar)
    try { await this.ctx.storage.setAlarm(t + 10000); } catch (_) { }   // garante um último salvamento ~10 s depois da última requisição, mesmo que a sala fique parada
    if (t - this.lastSave >= 8000) {
      this.lastSave = t;
      this.ctx.waitUntil(Promise.all([this.saveRemote(), this.mod.save(), this.clubs.save(), this.replays.saveIdx(), this.support.save()]).catch(() => {}));
    }
    if (t - this.lastModTick >= 10 * 60 * 1000) { this.lastModTick = t; try { this.mod.tick(); } catch {} }
  }

  /* ===== BACKUP ASSINADO: o servidor entrega ao aparelho uma cópia COMPLETA do perfil assinada com HMAC. Se o servidor perder o perfil,
     o aparelho devolve a cópia e ela é restaurada na hora. Forjar exige o segredo (BACKUP_SECRET, ou um segredo guardado no Redis). ===== */
  async loadBackupSecret() {
    let s = String(this.env.BACKUP_SECRET || '');
    if (!s && this.remoteOn) {
      try { const k = this.RKEY.replace(/:players$/, '') + ':secret'; let v = await this.redisCmd(['GET', k]); if (!v) { await this.redisCmd(['SET', k, randomBytes(24).toString('hex'), 'NX']); v = await this.redisCmd(['GET', k]); } if (v) s = String(v); }
      catch (e) { console.error('segredo de backup: Redis indisponível', e.message); }
    }
    this.bkOk = !!s; this.BK_SECRET = s || this.BK_SECRET || randomBytes(24).toString('hex');
  }
  bkSig(id, d) { return createHmac('sha256', this.BK_SECRET || '').update(id + '.' + d).digest('base64url').slice(0, 32); }
  makeBackup(p) { const o = {}; for (const k of BK_FIELDS) if (p[k] !== undefined) o[k] = p[k]; const d = JSON.stringify(o); return { v: 2, d, sig: this.bkSig(p.id, d), at: Date.now() }; }
  verifyBackup(id, bk) {
    try {
      if (!bk || bk.v !== 2 || typeof bk.d !== 'string' || bk.d.length > 200000 || typeof bk.sig !== 'string') return null;
      return timingSafeEqual(Buffer.from(this.bkSig(id, bk.d)), Buffer.from(bk.sig.padEnd(32, '_').slice(0, 32))) ? JSON.parse(bk.d) : null;
    } catch { return null; }
  }
  applyBackup(p, bk, id) {
    const signed = this.verifyBackup(id, bk);
    if (signed) { for (const k of BK_FIELDS) if (signed[k] !== undefined && k !== 'club' && k !== 'clubInfo') p[k] = signed[k]; if (signed.name) p.name = cleanName(signed.name) || p.name; p.restoredAt = Date.now(); p.restoredFrom = 'assinado'; return 'assinado'; }
    if (this.env.ALLOW_LEGACY_BACKUPS !== '0' && bk && typeof bk === 'object' && !bk.v) {   // formato antigo: só números básicos, com limites; implausível fica oculto do ranking por 5 partidas
      const n = (v, mx) => Math.max(0, Math.min(mx, Math.floor(+v) || 0)), matches = n(bk.matches, 100000);
      let tr = n(bk.trophies, 6000); const wins = Math.min(n(bk.wins, 100000), matches), kills = Math.min(n(bk.kills, 1000000), matches * 16), xp = Math.min(n(bk.xp, 2000000), matches * 450 + 600);
      const maxTr = 250 + matches * 30, plausible = tr <= maxTr; if (!plausible) tr = maxTr;
      Object.assign(p, { trophies: tr, xp, wins, kills, matches, best_placement: bk.best >= 1 && bk.best <= 16 ? Math.floor(bk.best) : null });
      p.restoredAt = Date.now(); p.restoredFrom = plausible ? 'legado' : 'legado-implausivel'; if (!plausible) p.hide_until_m = matches + 5; return p.restoredFrom;
    }
    return null;
  }

  auth(body) {
    const id = body?.playerId, secret = body?.secret;
    if (!isId(id) || typeof secret !== 'string' || secret.length < 16 || secret.length > 128) throw new HttpError(400, 'Identidade inválida');
    const name = cleanName(body.name), skin = cleanSkin(body.skin), char = cleanChar(body.char), h = sha(secret);
    let p = this.players.get(id);
    if (!p) {
      p = { id, secret_hash: h, name: name || 'Cyber' + Math.floor(1000 + Math.random() * 9000), skin: skin || 'cyber', char: char || 'nexus', trophies: 0, xp: 0, wins: 0, kills: 0, matches: 0, best_placement: null, last_chat_at: 0 };
      p.fresh_until = Date.now() + 10 * 60000; if (body.backup) this.applyBackup(p, body.backup, id);   // perfil perdido no servidor: restaura da cópia do aparelho
      this.players.set(id, p); this.dirty = true;
    } else if (p.secret_hash !== h) {
      throw new HttpError(403, 'Identidade não confere');
    } else if (body.backup && p.fresh_until > Date.now() && !p.matches && !p.restoredAt && this.applyBackup(p, body.backup, id)) {
      this.dirty = true;
    } else {
      if (name && name !== p.name && !(p.mod && p.mod.badNames && p.mod.badNames.includes(name))) { p.name = name; this.dirty = true; }
      if (skin && skin !== p.skin) { p.skin = skin; this.dirty = true; }
      if (char && char !== p.char) { p.char = char; this.dirty = true; }
    }
    return p;
  }

  live(m, ms) { return !m.left && Date.now() - m.last_seen < ms; }
  activeCount(r, ms) { let n = 0; for (const m of r.members.values()) if (this.live(m, ms)) n++; return n; }
  membersOf(r) {
    const now = Date.now();
    return [...r.members.values()].filter(m => this.live(m, 10000)).sort((a, b) => a.joined_at - b.joined_at).map(m => {
      const p = this.players.get(m.pid);
      return { id: m.pid, name: p.name, skin: p.skin, trophies: p.trophies, plat: m.plat || 'web', s: m.state, alive: m.alive, age: now - m.last_seen };
    });
  }
  hostOf(r) { const h = [...r.members.values()].filter(m => this.live(m, 4000)).sort((a, b) => a.joined_at - b.joined_at)[0]; return h ? h.pid : null; }
  roomInfo(r, hostId, pl) {
    return { bm: !!r.bm, ts: r.ts || 1, cap: r.cap || MAX_PLAYERS, roomId: r.id, mode: r.mode, ranked: !!r.ranked, seed: r.seed, code: r.code, startAt: r.start_at, endAt: r.mode === 'battle' ? r.start_at + BATTLE_MS : null, serverNow: Date.now(), hostId, players: pl.map(m => ({ id: m.id, name: m.name, skin: m.skin, trophies: m.trophies })) };
  }
  pushEvent(r, from, type, data) { r.events.push({ id: ++this.eventSeq, from, type, data, t: Date.now() }); if (r.events.length > 600) r.events.splice(0, r.events.length - 600); }

  /* HISTÓRICO estilo Brawl Stars: ao fim da partida, guarda em cada jogador humano a lista dos 16 participantes (jogadores e bots) com colocação e abates. */
  attachRoster(r) {
    r.rosterDone = true; const ents = [];
    const add = (key, n, c, human, fake) => { const sc = (r.scores || {})[key] || {}; ents.push({ n: String(n || key).slice(0, 16), c: String(c || '').slice(0, 10), h: human || fake ? 1 : 0, p: human ? String(key).slice(0, 8) : '', pl: sc.p | 0, k: sc.k | 0 }); };
    for (const m of r.members.values()) { const pl = this.players.get(m.pid); add(m.pid, pl && pl.name, (m.state && m.state.ch) || (pl && pl.char), true); }
    for (const b of (r.bots || [])) if (b && b.id != null) add(String(b.id), b.name, (b.s && b.s.ch) || b.ch, false, !!(r.bm || r.cap));
    ents.filter(e => !e.pl).sort((a, b) => b.k - a.k).forEach((e, i) => { e.pl = i + 1; });
    const ro = ents.sort((a, b) => a.pl - b.pl || b.k - a.k).slice(0, MAX_PLAYERS).map(e => e.p ? [e.n, e.c, e.h, e.pl, e.k, e.p] : [e.n, e.c, e.h, e.pl, e.k]), rm = r.id.slice(0, 8);
    for (const m of r.members.values()) { const p = this.players.get(m.pid); if (!p || !p.hist) continue; const h = p.hist.slice(0, 4).find(x => x.rm === rm); if (h) { h.ro = ro; for (let i = 15; i < p.hist.length; i++) delete p.hist[i].ro; this.dirty = true; } }
  }
  /* monta os times quando a partida vai começar: humanos distribuídos por força (alternando, para os times ficarem equilibrados), bots completam as vagas */
  assignTeams(r) {
    const ts = r.ts || 1; if (ts <= 1 || r.tm) return;
    const hs = [...r.members.values()].filter(m => !m.left).map(m => m.pid), T = MAX_PLAYERS / ts, tm = {}, free = Array(T).fill(ts), TD = Math.max(1, Math.min(T, Math.ceil(hs.length / ts)));   // TD = equipes que recebem humanos (os times saem completos)
    if (r.bronze) for (const id of hs.slice(0, ts)) { tm[id] = 0; free[0]--; }
    else {   // unidades = grupos de amigos (ficam juntos) ou jogadores soltos; as maiores primeiro, cada uma vai para a equipe mais fraca que ainda tem vaga
      const us = new Map(); for (const id of hs) { const g = (this.social.partyOf && this.social.partyOf(id)) || id; if (!us.has(g)) us.set(g, []); us.get(g).push(id); }
      const units = [...us.values()].map(ids => ({ ids: ids.slice(0, ts), s: ids.reduce((a, id) => a + this.skillIdx(this.players.get(id), true), 0) })).sort((a, b) => b.ids.length - a.ids.length || b.s - a.s), sum = Array(T).fill(0);
      for (const u of units) { let x = -1; for (let i = 0; i < TD; i++) if (free[i] >= u.ids.length && (x < 0 || sum[i] < sum[x])) x = i; if (x < 0) for (let i = 0; i < T; i++) if (free[i] >= u.ids.length) { x = i; break; } if (x < 0) x = 0; for (const id of u.ids) { tm[id] = x; free[x]--; } sum[x] += u.s; }
    }
    const nb = MAX_PLAYERS - Object.keys(tm).length; let x = 0;
    for (let i = 0; i < nb; i++) { while (x < T - 1 && free[x] <= 0) x++; tm['b' + i] = x; free[x]--; }
    r.tm = tm;
  }
  aliveTeamCount(r) { const s = new Set(); for (const [id, x] of Object.entries(r.tm || {})) if (!(r.scores[id] && r.scores[id].p)) s.add(x); return s.size; }
  settleTeams(r) {   // fim da partida: as equipes que sobraram recebem a colocação (mais sobreviventes = melhor)
    const left = new Map(); for (const [id, x] of Object.entries(r.tm || {})) if (!(r.scores[id] && r.scores[id].p)) left.set(x, (left.get(x) || 0) + 1);
    [...left.entries()].sort((a, b) => b[1] - a[1]).forEach(([x], i) => { for (const [id, y] of Object.entries(r.tm)) if (y === x) { r.scores[id] = { ...(r.scores[id] || { k: 0 }), p: i + 1 }; const mm = r.members.get(id); if (mm) mm.placement = i + 1; } });
  }
  roomLastSeen(r) { let l = 0; for (const m of r.members.values()) l = Math.max(l, m.last_seen || 0); return l; }
  cleanup(force) {
    const t = Date.now(); if (!force && t - this.lastClean < 15000) return; this.lastClean = t;
    for (const [id, r] of this.rooms) {
      r.events = r.events.filter(e => t - e.t < 120000);
      const gone = r.members.size > 0 && t - this.roomLastSeen(r) > 30000 && t - r.start_at > 20000;   // todo mundo saiu (ex.: o único jogador morreu e foi embora): fecha a sala mesmo sem fim oficial
      if (r.mode === 'battle' && !r.rosterDone && ((r.ended_at && t - r.ended_at > 20000) || gone || t - r.start_at > 1140000)) { try { this.attachRoster(r); } catch (e) { console.error('roster', e.message); } }
      if (r.mode === 'battle' && !r.replayDone && ((r.ended_at && t - r.ended_at > 25000) || gone || t - r.start_at > 1150000)) this.replays.finalize(r);
      const anySeen = [...r.members.values()].some(m => t - m.last_seen < 600000);
      if ((r.ended_at && t - r.ended_at > 600000) || (r.mode !== 'battle' && !anySeen) || (r.mode === 'battle' && t - r.start_at > 1200000)) this.rooms.delete(id);
    }
  }

  skillIdx(p, ranked) { return ranked ? this.ranking.rtierOf((p.rk && p.rk.rp) || 0).index : rankOf(p.trophies).index; }
  roomAvgRank(r) { let sum = 0, n = 0; for (const m of r.members.values()) if (this.live(m, 8000)) { sum += this.skillIdx(this.players.get(m.pid), r.ranked); n++; } return n ? sum / n : null; }
  bracketOk(r, p, t) {
    const avg = this.roomAvgRank(r); if (avg === null) return true;
    const waited = Math.max(0, t - r.created_at), tol = 1 + Math.floor(waited / 8000);
    return Math.abs(this.skillIdx(p, r.ranked) - avg) <= tol;
  }
  makeRoom(mode, code, startAt) {
    const r = { id: randomUUID(), mode, code, seed: Math.floor(Math.random() * 2147483647), start_at: startAt, ended_at: null, bots: [], scores: {}, deaths: 0, created_at: Date.now(), members: new Map(), events: [] };
    this.rooms.set(r.id, r); return r;
  }

  queue(p, body) {
    const mode = ['open', 'space', 'train', 'soccer_gold', 'soccer_blue'].includes(body.mode) ? body.mode : 'battle';
    const ranked = mode === 'battle' && body.ranked === true, code = ranked ? '' : cleanCode(body.code);
    if (ranked) { this.ranking.ensure(p); if (p.trophies < RANKED_UNLOCK) throw new HttpError(403, `A Ranqueada libera com ${RANKED_UNLOCK} troféus na Batalha`); }
    this.cleanup();
    for (const r of this.rooms.values()) { const m = r.members.get(p.id); if (m && !m.left) m.left = true; }
    let room = null, best = -1;
    const t = Date.now();
    const partyId = typeof body.party === 'string' && /^[A-Z0-9]{8}$/.test(body.party) ? body.party : null;
    const pr = this.social.roomFor(p.id, partyId, mode, code);
    const prOk = pr && (mode === 'battle' && (!!pr.ranked !== ranked || (pr.ts || 1) !== (ranked && [2, 4].includes(Number(body.ts)) ? Number(body.ts) : 1)) ? false : mode !== 'battle' ? this.activeCount(pr, 10000) < MAX_PLAYERS : pr.start_at > t + 1000 && this.activeCount(pr, 8000) < MAX_PLAYERS);
    if (prOk) room = pr;
    /* PARTIDA DE REFORÇO (estilo Brawl Stars): depois de 3 derrotas seguidas na Batalha comum, a próxima é só você contra bots mais fracos, sala privada que começa rápido. */
    /* Ranqueada em equipe: ts = tamanho do time (1 solo, 2 dupla, 4 quarteto). No Bronze os adversários são sempre bots (os colegas de time podem ser jogadores); da Prata em diante os times são de jogadores. */
    const ts = ranked && [2, 4].includes(Number(body.ts)) ? Number(body.ts) : 1, bronze = ranked && this.ranking.rtierOf((p.rk && p.rk.rp) || 0).index === 0;
    let cap = MAX_PLAYERS; if (mode === 'battle' && !code && (!partyId || ranked)) cap = !ranked ? HUMAN_CAP(p.trophies | 0) : (bronze ? ts : MAX_PLAYERS);
    if (!room && mode === 'battle' && !code && (!partyId || ranked) && (cap === 1 || (p.lossRun | 0) >= 3)) { room = this.makeRoom('battle', '', t + 14000 + Math.floor(Math.random() * 8000)); room.bm = true; room.cap = 1; room.ranked = ranked; room.ts = ts; room.bronze = bronze; p.lossRun = 0; this.dirty = true; }
    if (!room && mode === 'battle') {
      for (const r of this.rooms.values()) {
        if (r.mode !== 'battle' || r.bm || r.ended_at || r.start_at <= t + 2000 || r.code !== code || !!r.ranked !== ranked || (r.ts || 1) !== ts || !!r.bronze !== bronze) continue;
        const n = this.activeCount(r, 8000); if (n >= (r.cap || MAX_PLAYERS) || (r.cap || MAX_PLAYERS) !== cap) continue;
        if (!code && !this.bracketOk(r, p, t)) continue;
        if (n > best || (n === best && room && r.start_at < room.start_at)) { best = n; room = r; }
      }
      if (!room) { room = this.makeRoom('battle', code, t + (code ? 30000 : 25000)); room.ranked = ranked; room.ts = ts; room.bronze = bronze; if (cap < MAX_PLAYERS) room.cap = cap; }
    } else if (!room) {
      for (const r of this.rooms.values()) {
        if (r.mode !== mode || r.ended_at || r.code !== code) continue;
        const n = this.activeCount(r, 10000); if (n >= MAX_PLAYERS) continue;
        if (n > best || (n === best && room && r.created_at < room.created_at)) { best = n; room = r; }
      }
      if (!room) room = this.makeRoom(mode, code, t);
    }
    const old = room.members.get(p.id);
    if (old) { old.left = false; old.last_seen = t; old.alive = true; old.plat = cleanPlat(body.platform); }
    else room.members.set(p.id, { pid: p.id, plat: cleanPlat(body.platform), joined_at: t, last_seen: t, state: null, alive: true, left: false, placement: null, rewarded: false, result: null });
    if (mode === 'battle' && this.activeCount(room, 8000) >= (room.cap || MAX_PLAYERS)) room.start_at = Math.min(room.start_at, t + 3000);
    this.social.setRoom(p.id, partyId, room);
    return this.roomInfo(room, this.hostOf(room), this.membersOf(room));
  }

  sync(p, body) {
    const roomId = body.roomId; if (!isId(roomId)) throw new HttpError(400, 'Sala inválida');
    const r = this.rooms.get(roomId); if (!r) throw new HttpError(404, 'Sala não encontrada');
    const m = r.members.get(p.id); if (!m || m.left) throw new HttpError(409, 'Você não está nesta sala');
    const stateStr = JSON.stringify(body.state ?? null); m.state = stateStr.length <= 1024 ? (body.state ?? null) : null; m.last_seen = Date.now();
    const host = this.hostOf(r), t = Date.now(), nameOfPid = pid => (this.players.get(pid) || {}).name || '';
    const isBattle = r.mode === 'battle', running = isBattle && t >= r.start_at && !r.ended_at;
    if (host === p.id && Array.isArray(body.bots)) { const bots = body.bots.slice(0, MAX_PLAYERS); if (JSON.stringify(bots).length < 16000) r.bots = bots; }
    this.replays.sample(r, t, nameOfPid);
    const evs = Array.isArray(body.events) ? body.events.slice(0, 30) : [];
    for (const e of evs) {
      const type = typeof e?.type === 'string' ? e.type : '', d = e?.data && typeof e.data === 'object' ? e.data : {};
      if (type === 'chat') {
        const text = cleanText(d.text); if (!text) continue;
        if (this.mod.isMuted(p)) continue;
        if (t - (p.last_chat_at || 0) < 700) continue; p.last_chat_at = t; this.mod.logChat(p, text, 'sala:' + r.id.slice(0, 6));
        this.pushEvent(r, p.id, 'chat', { text, name: p.name });
      } else if (type === 'hit') {
        if (!running && r.mode !== 'space' && r.mode !== 'train') continue;
        const hv = { target: String(d.target ?? '').slice(0, 64), dmg: num(d.dmg, 0, 20000), kind: String(d.kind ?? '').slice(0, 12), x: num(d.x, -500, 500), y: num(d.y, -50, 100), z: num(d.z, -500, 500), by: String(d.by ?? p.id).slice(0, 64) }; this.replays.hit(r, t, hv, hv.by, nameOfPid); this.pushEvent(r, p.id, 'hit', hv);
      } else if (type === 'death') {
        if (!isBattle || r.ended_at) continue;
        const victim = String(d.victim ?? '').slice(0, 64), killer = String(d.killer ?? '').slice(0, 64);
        if (victim !== p.id && host !== p.id) continue;
        if (victim !== p.id && !/^b\d{1,2}$/.test(victim)) continue;
        if (r.scores[victim]?.p) continue;
        const alive = MAX_PLAYERS - r.deaths; r.scores[victim] = { ...(r.scores[victim] || { k: 0 }), p: alive, dt: t };
        if (killer && killer !== victim) r.scores[killer] = { ...(r.scores[killer] || { k: 0 }), k: (r.scores[killer]?.k || 0) + 1 };
        r.deaths++;
        if (r.tm && r.tm[victim] !== undefined) {   // equipe: a colocação vale para a equipe inteira, quando o último dela cai
          const x = r.tm[victim];
          if (!Object.entries(r.tm).some(([id, y]) => y === x && !(r.scores[id] && r.scores[id].p))) { const tp = this.aliveTeamCount(r) + 1; for (const [id, y] of Object.entries(r.tm)) if (y === x) { r.scores[id] = { ...(r.scores[id] || { k: 0 }), p: tp }; const mm = r.members.get(id); if (mm) { mm.placement = tp; mm.alive = false; } } }
        }
        if (victim === p.id) { m.alive = false; if (!r.tm) m.placement = alive; }
        this.replays.death(r, t, victim, killer, alive, String(d.name ?? '').slice(0, 16), String(d.kname ?? '').slice(0, 16), nameOfPid);
        this.pushEvent(r, p.id, 'death', { victim, killer, placement: alive, name: String(d.name ?? '').slice(0, 16), kname: String(d.kname ?? '').slice(0, 16) });
      } else if (type === 'revive') {   // v248: aliado revivido com o fragmento 💠 — desfaz a eliminação (só enquanto a partida corre e a equipe ainda tem alguém vivo)
        if (!isBattle || r.ended_at) continue;
        const victim = String(d.victim ?? '').slice(0, 64); if (victim !== p.id && !(host === p.id && /^b\d{1,2}$/.test(victim))) continue;
        const sc = r.scores[victim]; if (!sc || !sc.p) continue;
        if (r.tm && r.tm[victim] !== undefined) { const x = r.tm[victim]; if (!Object.entries(r.tm).some(([id, y]) => y === x && id !== victim && !(r.scores[id] && r.scores[id].p))) continue; }   // equipe já eliminada: não volta
        if (t - (sc.dt || 0) > 90000) continue;
        delete sc.p; delete sc.dt; r.deaths = Math.max(0, r.deaths - 1);
        const mm = r.members.get(victim); if (mm) { mm.alive = true; if (!r.tm) mm.placement = null; }
        this.pushEvent(r, p.id, 'revive', { victim });
      } else if (type === 'fx') {
        const s = JSON.stringify(d); if (s.length < 400) this.pushEvent(r, p.id, 'fx', d);
      }
    }
    if (isBattle && !r.ended_at && t >= r.start_at + BATTLE_MS) {   // fim dos 8 min: prorrogação ou morte súbita na Cúpula (≤6 vivos)
      const al = MAX_PLAYERS - r.deaths; if (!r.sd) r.sd = { sq: t, dome: 0 };
      if (!r.sd.dome && al <= 6) r.sd.dome = t + 400;
    }
    const SD_END = r.start_at + BATTLE_MS + 6 * 60000 + 15000;
    if (isBattle && r.ts > 1 && !r.tm && t >= r.start_at - 2000) this.assignTeams(r);
    if (isBattle && !r.ended_at && t >= r.start_at && (t > SD_END || (r.tm ? this.aliveTeamCount(r) <= 1 : MAX_PLAYERS - r.deaths <= 1))) { if (r.tm) this.settleTeams(r); this.replays.sample(r, t, nameOfPid, true); r.ended_at = t; }
    const since = Math.max(0, Math.floor(Number(body.since) || 0));
    const events = r.events.filter(e => e.id > since && t - e.t < 20000).slice(0, 200);
    const status = r.mode !== 'battle' ? 'open' : r.ended_at ? 'ended' : t < r.start_at ? 'waiting' : 'running';
    return {
      bm: !!r.bm, tm: r.tm || null, ts: r.ts || 1, serverNow: Date.now(), status, startAt: r.start_at, endAt: isBattle ? r.start_at + BATTLE_MS : null, hostId: host,
      players: this.membersOf(r), bots: r.bots, events: events.map(e => ({ id: e.id, from: e.from, type: e.type, data: e.data })),
      cursor: events.length ? events[events.length - 1].id : since, scores: r.scores, alive: MAX_PLAYERS - r.deaths, sd: r.sd || null,
    };
  }

  finish(p, body) {
    const roomId = body.roomId; if (!isId(roomId)) throw new HttpError(400, 'Sala inválida');
    const r = this.rooms.get(roomId); if (!r || r.mode !== 'battle') throw new HttpError(404, 'Partida não encontrada');
    const m = r.members.get(p.id); if (!m) throw new HttpError(409, 'Você não está nesta partida');
    if (m.rewarded && m.result) return { ...m.result, profile: profileOut(p) };
    const t = Date.now(); if (t < r.start_at + 5000) throw new HttpError(409, 'A partida ainda não começou');
    const alive = MAX_PLAYERS - r.deaths;
    let placement = m.placement ?? (r.tm ? Math.max(1, this.aliveTeamCount(r)) : (alive <= 1 ? 1 : alive));
    if (!m.placement && !r.ended_at && !r.tm) { placement = alive; m.alive = false; m.placement = alive; r.scores[p.id] = { ...(r.scores[p.id] || { k: 0 }), p: alive }; r.deaths++; }
    const TS = r.tm ? (r.ts || 1) : 1; placement = Math.max(1, Math.min(MAX_PLAYERS / TS, placement));
    const seq = (placement - 1) * TS + 1;   // colocação equivalente no solo (para a tabela de troféus/RP)
    const kills = Math.min(15, Number(r.scores?.[p.id]?.k || 0));
    if (this.mod.rankFrozen(p)) {
      p.matches++; this.dirty = true;
      const fr = { placement, kills, trophiesDelta: 0, xpGain: 0, frozen: true };
      m.rewarded = true; m.result = fr; m.left = true;
      return { ...fr, profile: profileOut(p) };
    }
    this.ranking.ensure(p);
    const others = [...r.members.values()].filter(o => o.pid !== p.id).map(o => String(o.pid).slice(0, 8)).slice(0, 4);
    const base = TROPHY_TABLE[seq] + 2 * kills, xpBase = 40 + 15 * kills + 6 * (17 - seq);
    const x = this.ranking.onMatch(p, {
      ranked: !!r.ranked, placement: seq, tpl: placement, ts: TS, kills, base, xpBase,
      humans: Math.max(1, this.activeCount(r, 20000)),
      extra: { dur: Math.max(0, Math.round((Date.now() - r.start_at) / 1000)), md: r.ranked ? 'ranked' : (r.code ? 'code' : 'battle'), ...(TS > 1 ? { ts: TS } : {}), ...(r.bm ? { hb: 1 } : {}), rm: r.id.slice(0, 8), ...(others.length ? { w: others } : {}) },
    });
    this.clubs.onMatch(p, { placement, kills });
    if (p.hist[0] && p.hist[0].t >= t - 5000) { p.hist[0].rep = { id: r.id, exp: Date.now() + REPLAY_TTL }; if (r.mode === 'battle' && !r.replayDone) p.hist[0].pend = r.id; }   // v264: a partida só entra no histórico (com replay) quando ela TERMINA, como no Brawl Stars
    p.xp += x.xpGain; p.wins += placement === 1 ? 1 : 0; p.kills += kills; p.matches++;
    p.best_placement = Math.min(p.best_placement ?? 99, placement); this.dirty = true;
    if (!r.bm && !r.code) p.lossRun = seq > 8 ? Math.min(3, (p.lossRun | 0) + 1) : 0;   // derrota = ficar na metade de baixo
    const result = { placement, ts: TS, kills, trophiesDelta: x.trophiesDelta, xpGain: x.xpGain, bonus: x.bonus, streak: x.streak, tierUp: x.tierUp, mastery: x.mastery, missionsReady: x.missionsReady, ...(r.ranked ? { ranked: x.ranked } : {}) };
    m.rewarded = true; m.result = result; m.left = true;
    this.ctx.waitUntil(this.saveRemote(true).catch(() => {}));
    return { ...result, profile: profileOut(p) };
  }

  adBonus(p, body) {
    const roomId = body.roomId; if (!isId(roomId)) throw new HttpError(400, 'Sala inválida');
    const r = this.rooms.get(roomId); const m = r?.members.get(p.id);
    if (!m || !m.rewarded || !m.result) throw new HttpError(409, 'Partida ainda sem resultado');
    if (m.bonus) return { ...m.bonus, profile: profileOut(p) };
    const d = Math.max(0, Number(m.result.trophiesDelta) || 0), xp = Math.max(0, Number(m.result.xpGain) || 0);
    if (m.result.frozen) return { trophiesDelta: 0, xpGain: 0, profile: profileOut(p) };
    p.trophies = (p.trophies || 0) + d; p.xp += xp; this.dirty = true; m.bonus = { trophiesDelta: d, xpGain: xp };
    return { ...m.bonus, profile: profileOut(p) };
  }

  json(status, data) {
    return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
  }

  async alarm() {
    await this.initPromise;
    if (this.remoteOn && !this.remoteReady) await this.loadRemote();
    try { this.cleanup(true); const t = Date.now(); if ([...this.rooms.values()].some(r => r.mode === 'battle' && (!r.rosterDone || !r.replayDone) && t - this.roomLastSeen(r) < 180000)) await this.ctx.storage.setAlarm(t + 10000); } catch (e) { console.error('alarm', e.message); }   // mantém o relógio ligado até gravar histórico e replay das partidas que acabaram
    await Promise.all([this.saveRemote(true), this.mod.save(), this.clubs.save(), this.replays.saveIdx(), this.support.save()]).catch(() => { });
  }

  async fetch(request) {
    await this.initPromise;
    await this.flushBackground();
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    const route = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
    if (route === 'ws' && request.headers.get('Upgrade') === 'websocket' && typeof WebSocketPair !== 'undefined') {   // conexão contínua: mensagens que o servidor envia são grátis; as do jogador contam 20:1
      const pair = new WebSocketPair(); this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    try {
      if (route === 'status' && request.method === 'GET') {   // diagnóstico: abra /api/status no navegador
        return this.json(200, { ok: true, redis: { configurado: this.remoteOn, endereco: (() => { try { return new URL(this.RURL).host; } catch { return 'INVÁLIDO: ' + String(this.RURL).slice(0, 4) + '…'; } })(), tokenTamanho: this.RTOK.length, conectado: this.remoteReady, ultimoErro: this.lastError || null, ultimoSalvamento: this.lastSaveOk ? new Date(this.lastSaveOk).toISOString() : null, ultimaLeitura: this.lastLoadOk ? new Date(this.lastLoadOk).toISOString() : null }, jogadores: this.players.size, salas: this.rooms.size });
      }
      if (route === 'translate' && request.method === 'GET') {
        const sl = url.searchParams.get('sl') || 'auto', tl = url.searchParams.get('tl') || '', q = (url.searchParams.get('q') || '').slice(0, 3500);
        if (!/^[A-Za-z-]{2,8}$/.test(tl) || !/^[A-Za-z-]{2,8}$/.test(sl) || !q) return this.json(400, { error: 'parâmetros' });
        const key = sl + '|' + tl + '|' + q, hit = this.TR_CACHE.get(key); if (hit) return this.json(200, { text: hit, cached: true });
        const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + sl + '&tl=' + tl + '&dt=t&q=' + encodeURIComponent(q), { signal: AbortSignal.timeout(8000) });
        if (!r.ok) return this.json(502, { error: 'tradutor ' + r.status });
        const j = await r.json(), text = j[0].map(s => s[0]).join('');
        if (this.TR_CACHE.size > 30000) this.TR_CACHE.delete(this.TR_CACHE.keys().next().value); this.TR_CACHE.set(key, text);
        return this.json(200, { text });
      }
      if (route.startsWith('cloud/') && request.method === 'POST') {   // Cyber Account na nuvem: guarda o progresso no Redis para restaurar em qualquer aparelho / depois de limpar os dados
        if (!this.remoteOn) throw new HttpError(503, 'Redis desligado');
        const body = await request.json().catch(() => ({})), sub = route.slice(6);
        const id = String(body.id || '').toUpperCase().trim(), ph = String(body.ph || '');
        if (!/^CA-[A-Z0-9]{6}$/.test(id)) throw new HttpError(400, 'id inválido');
        if (!/^[a-f0-9]{64}$/.test(ph)) throw new HttpError(400, 'senha inválida');
        const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
        const key = this.RKEY + ':acct:' + id, raw = await this.redisCmd(['GET', key]); let acc = raw ? JSON.parse(raw) : null;
        const dataStr = JSON.stringify(body.data || {}); if (dataStr.length > 700000) throw new HttpError(413, 'dados grandes demais');
        if (sub === 'register') {
          if (acc) throw new HttpError(409, 'exists');
          const salt = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
          acc = { id, name: String(body.name || '').slice(0, 24), salt, h: await sha(salt + ph), data: body.data || {}, created: Date.now(), updated: Date.now() };
          await this.redisCmd(['SET', key, JSON.stringify(acc)]); return this.json(200, { ok: true });
        }
        if (!acc) throw new HttpError(404, 'not_found');
        this.cloudFail = this.cloudFail || new Map(); const f = this.cloudFail.get(id) || { n: 0, t: Date.now() };
        if (Date.now() - f.t > 600000) { f.n = 0; f.t = Date.now(); }
        if (f.n >= 8) throw new HttpError(429, 'muitas tentativas, aguarde alguns minutos');
        if (await sha(acc.salt + ph) !== acc.h) { f.n++; this.cloudFail.set(id, f); throw new HttpError(401, 'wrong_password'); }
        if (sub === 'login') return this.json(200, { ok: true, name: acc.name, data: acc.data, updated: acc.updated });
        if (sub === 'save') { acc.data = body.data || {}; acc.updated = Date.now(); await this.redisCmd(['SET', key, JSON.stringify(acc)]); return this.json(200, { ok: true, updated: acc.updated }); }
        throw new HttpError(404, 'rota');
      }
      if (route.startsWith('admin/')) {
        const ip = String(request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '').split(',')[0].trim();
        const actor = this.mod.adminAuth(request.headers.get('x-admin-token'), ip);
        const sub = route.slice(6);
        if (sub === 'persist') return this.json(200, { mode: this.remoteOn ? 'redis (Cloudflare Worker)' : 'só memória', durable: this.remoteOn && !!this.remoteReady, redis: this.remoteOn, redisOk: !!this.remoteReady, degraded: false, lastFlushAt: this.lastSaveOk || 0, lastRedisAt: this.lastSaveOk || 0, redisCommands: 0, loadedFrom: { jogadores: this.remoteOn ? 'redis' : 'memória' }, records: { jogadores: this.players.size }, warnings: this.remoteOn ? [] : ['Redis não configurado: nada é guardado.'], rank: this.ranking.diagnostics() });
        if (sub === 'players' || sub === 'player' || sub === 'cyber-reset') {   // SUPORTE: achar jogador, ver perfil/histórico/chat e recuperar Cyber Account
          const sp = Object.fromEntries(url.searchParams), shaHex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
          const pub = p => ({ sid: String(p.id).slice(0, 8), id: p.id, nome: p.name, char: p.char, trofeus: p.trophies, xp: p.xp, vitorias: p.wins, abates: p.kills, partidas: p.matches, melhor: p.best_placement, regiao: p.region || '' });
          const accList = async () => {
            if (!this.remoteOn) return [];
            const out = []; let cur = '0';
            for (let i = 0; i < 30; i++) {
              const r = await this.redisCmd(['SCAN', cur, 'MATCH', this.RKEY + ':acct:*', 'COUNT', '200']); cur = String(r[0]);
              for (const k of r[1]) { try { const a = JSON.parse(await this.redisCmd(['GET', k])); let pid = ''; try { pid = JSON.parse((a.data && a.data.online && a.data.online['cyberarena.identity']) || '{}').playerId || ''; } catch { } out.push({ id: a.id, name: a.name, created: a.created, updated: a.updated, resetAt: a.resetAt || 0, playerId: pid }); } catch { } }
              if (cur === '0') break;
            }
            return out;
          };
          if (sub === 'players') {
            const q = String(sp.q || '').trim(), ql = q.toLowerCase(), off = Math.max(0, +sp.off || 0);
            let arr = [...this.players.values()].filter(p => !ql || String(p.name || '').toLowerCase().includes(ql) || String(p.id).toLowerCase().startsWith(ql));
            arr.sort((a, b) => (b.trophies || 0) - (a.trophies || 0) || (b.matches || 0) - (a.matches || 0));
            const accounts = ql ? (await accList()).filter(a => a.id.toLowerCase().includes(ql) || String(a.name || '').toLowerCase().includes(ql) || (a.playerId && a.playerId.toLowerCase().startsWith(ql))) : [];
            return this.json(200, { total: arr.length, off, players: arr.slice(off, off + 30).map(pub), accounts });
          }
          if (sub === 'player') {
            const x = String(sp.id || ''); let p = this.players.get(x); if (!p && x.length >= 6) p = [...this.players.values()].find(v => String(v.id).startsWith(x));
            if (!p) throw new HttpError(404, 'Jogador não encontrado');
            const m = p.mod || {}, acc = (await accList()).filter(a => a.playerId === p.id);
            return this.json(200, { ...pub(p), restoredFrom: p.restoredFrom || '', oculto: !!(p.hide_until_m && p.matches < p.hide_until_m), club: p.club || null, hist: (p.hist || []).slice(0, 25), chat: (m.chat || []).slice(-40), sanctions: (m.sanctions || []).slice(-10).map(z => ({ kind: z.kind, cat: z.cat, status: z.status, until: z.until, reason: z.reason, t: z.t })), strikes: (m.strikes || []).length, contas: acc });
          }
          if (sub === 'cyber-reset') {   // suporte: define uma senha NOVA (a antiga nunca é visível, só existe como hash)
            if (!this.remoteOn) throw new HttpError(503, 'Redis desligado');
            const rb = request.method === 'POST' ? await request.json().catch(() => ({})) : {}, id = String(rb.id || '').toUpperCase().trim(), pw = String(rb.password || '');
            if (!/^CA-[A-Z0-9]{6}$/.test(id)) throw new HttpError(400, 'ID inválido'); if (pw.length < 6 || pw.length > 32) throw new HttpError(400, 'A senha nova precisa ter de 6 a 32 caracteres');
            const key = this.RKEY + ':acct:' + id, raw = await this.redisCmd(['GET', key]); if (!raw) throw new HttpError(404, 'Conta não encontrada na nuvem (só contas que já sincronizaram aparecem)');
            const acc = JSON.parse(raw), salt = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
            acc.salt = salt; acc.h = await shaHex(salt + await shaHex(pw)); acc.resetAt = Date.now(); if (this.cloudFail) this.cloudFail.delete(id);
            await this.redisCmd(['SET', key, JSON.stringify(acc)]); this.mod.audit(actor, 'conta:redefinir-senha', { id, nome: acc.name }); return this.json(200, { ok: true, id, name: acc.name });
          }
        }
        if (sub === 'backup') return new Response(JSON.stringify({ v: 1, at: Date.now(), players: [...this.players.values()], clubs: this.clubs.snapshot(), mod: this.mod.snapshot() }), { status: 200, headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="cyberarena-backup.json"', 'cache-control': 'no-store', ...CORS } });
        if (sub === 'restore') {
          const rb = request.method === 'POST' ? await request.json().catch(() => ({})) : {}, b = rb.bundle;
          if (rb.confirm !== 'RESTAURAR' || !b || !Array.isArray(b.players) || !b.players.every(x => x && typeof x.id === 'string')) throw new HttpError(400, 'Envie { confirm: "RESTAURAR", bundle } com um backup válido');
          if (this.remoteOn) await this.redisCmd(['SET', this.RKEY + ':pre-restore', JSON.stringify([...this.players.values()])], 15000);   // cópia de segurança do estado atual
          this.players.clear(); for (const x of b.players) this.players.set(x.id, x);
          this.clubs.restore(b.clubs || { clubs: [] }); if (b.mod) this.mod.restore(b.mod);
          this.dirty = true; await Promise.all([this.saveRemote(true), this.mod.save(), this.clubs.save()]).catch(() => { });
          return this.json(200, { ok: true, players: this.players.size });
        }
        const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
        const sres = this.support.admin(sub, body, Object.fromEntries(url.searchParams), actor); if (sres !== undefined) return this.json(200, sres);
        const out = this.mod.adminHandle(sub, body, Object.fromEntries(url.searchParams), actor);
        if (sub === 'overview' && out && typeof out === 'object') { out.persist = { mode: this.remoteOn ? 'redis' : 'memória', durable: this.remoteOn && !!this.remoteReady, redis: this.remoteOn, redisOk: !!this.remoteReady, records: { jogadores: this.players.size } }; out.rank = this.ranking.diagnostics(); }
        return this.json(200, out);
      }
      if (route === 'health') return this.json(200, { ok: true, gameApi: true, social: true, rooms: this.rooms.size, players: this.players.size, ...this.social.stats() });
      if (route === 'leaderboard' && request.method === 'GET') {
        const b = this.ranking.getBoard({ id: '', trophies: 0, ct: {} }, { scope: url.searchParams.get('scope') || 'global', key: url.searchParams.get('key') || '', off: +url.searchParams.get('off') || 0, lim: +url.searchParams.get('lim') || 50 });
        return this.json(200, { players: b.entries, total: b.total, size: b.size, season: b.season });
      }
      if (route === 'replay' && request.method === 'GET') {
        const id = url.searchParams.get('id') || ''; if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) throw new HttpError(400, 'Replay inválido');
        const buf = await this.replays.get(id); if (!buf) throw new HttpError(404, 'Replay não encontrado ou expirado');
        let raw; try { raw = zlib.gunzipSync(buf); } catch (_) { raw = null; } if (!raw) throw new HttpError(404, 'Replay corrompido');   // v264: entrega JSON puro (o gzip com content-encoding fazia o app mostrar "sem conexão" em alguns aparelhos)
        return new Response(raw, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
      }
      if (route === 'player' && request.method === 'GET') {
        const r = this.ranking.publicProfile(url.searchParams.get('id') || ''); if (!r) throw new HttpError(404, 'Jogador não encontrado');
        return this.json(200, r);
      }
      if (route === 'stats' && request.method === 'GET') {
        const t = Date.now(); let online = 0, battles = 0, open = 0, waiting = 0, apk = 0, web = 0;
        for (const r of this.rooms.values()) {
          const n = this.activeCount(r, 12000); if (!n) continue;
          for (const m of r.members.values()) if (this.live(m, 12000)) { if (m.plat === 'apk') apk++; else web++; }
          online += n; if (r.mode !== 'battle') open += n; else if (!r.ended_at) { battles++; if (r.start_at > t) waiting += n; }
        }
        return this.json(200, { online, apk, web, battles, openWorld: open, waitingBattle: waiting, registered: this.players.size });
      }
      if (route === 'online' && request.method === 'GET') {
        const on = new Set(), wait = new Set(), t = Date.now();
        for (const r of this.rooms.values()) for (const m of r.members.values()) if (this.live(m, 12000)) { on.add(m.pid); if (r.mode === 'battle' && !r.ended_at && r.start_at > t) wait.add(m.pid); }
        return this.json(200, { online: on.size, waitingBattle: wait.size });
      }
      if (request.method !== 'POST') throw new HttpError(405, 'Método não permitido');
      const body = await request.json().catch(() => { throw new HttpError(400, 'JSON inválido'); });
      const p = this.auth(body);
      this.ranking.touch(p, body, Object.fromEntries(request.headers.entries()));
      this.mod.touch(p);
      const blocked = this.mod.gate(p, route);
      if (blocked) return this.json(403, blocked);
      if (route.startsWith('support/')) return this.json(200, this.support.handle(route, p, body));
      if (route.startsWith('mod/')) return this.json(200, this.mod.publicHandle(route, p, body));
      if (route.startsWith('club/')) return this.json(200, this.clubs.handle(route, p, body));
      if (route.startsWith('rank/')) return this.json(200, this.ranking.handle(route, p, body));
      switch (route) {
        case 'profile': return this.json(200, { ...profileOut(p), region: p.region, tierInfo: this.ranking.tierOf(p.trophies), streak: p.streak, missionsReady: this.ranking.readyCount(p), supportReady: this.support.unreadOf(p), arenaReady: this.ranking.arenaReady(p), rankedReady: this.ranking.rtReady(p), mod: this.mod.summary(p), club: this.clubs.summary(p), season: this.ranking.seasonInfo() , bk: this.makeBackup(p) });
        case 'mm/queue': return this.json(200, this.queue(p, body));
        case 'room/sync': return this.json(200, this.sync(p, body));
        case 'room/leave': { const r = isId(body.roomId) ? this.rooms.get(body.roomId) : null; const m = r?.members.get(p.id); if (m) m.left = true; return this.json(200, { ok: true }); }
        case 'match/finish': return this.json(200, this.finish(p, body));
        case 'match/bonus': return this.json(200, this.adBonus(p, body));
      }
      if (route.startsWith('social/')) return this.json(200, this.social.handle(route, p, body));
      throw new HttpError(404, 'Rota não encontrada');
    } catch (e) {
      if (e && e.status && e.message) return this.json(e.status, { error: e.message });
      return this.json(500, { error: 'Erro interno' });
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/admin') {
      return new Response(adminHtml, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' } });
    }
    if (url.pathname.startsWith('/api/') || url.pathname === '/api') {
      const id = env.GAME_HUB.idFromName('global-hub-v1');
      return env.GAME_HUB.get(id).fetch(request);
    }
    return new Response('CyberArena API Online', { status: 200, headers: CORS });
  },
};
