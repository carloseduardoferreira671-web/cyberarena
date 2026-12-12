/* CyberArena · cliente de rede (polling HTTP contra /api). Funciona offline com fallback local. */
// no app Android (APK) o jogo roda dentro do aparelho; o online usa o servidor publicado
// endereço do servidor: ?api=https://meu-servidor/api/ (fica salvo) · ou campo "Servidor" na tela Sala com amigos · padrão: mesmo site (ou Netlify no APK)
const API = (() => {
  try { const q = new URLSearchParams(location.search).get('api'); if (q) localStorage.setItem('cyberarena.api', q === 'reset' ? '' : q); } catch (_) { }
  let o = ''; try { o = localStorage.getItem('cyberarena.api') || ''; } catch (_) { }
  if (/^https?:\/\//.test(o)) return o.replace(/\/*$/, '/');
  // dentro de um app (APK/WebView/Capacitor/file://) não existe /api no próprio app: usa o servidor padrão (troque a linha abaixo ou use o campo "Servidor" no jogo)
  const DEFAULT_API = 'https://cyberarena.carloseduardoferreira671.workers.dev/api/';
  const w = window.CYBERARENA_API;
  if (typeof w === 'string' && w.trim()) return w.replace(/\/?$/, '/');
  const m = document.querySelector('meta[name="cyberarena-api"]');
  if (m && m.content) return m.content.trim().replace(/\/?$/, '/');
  const inApp = location.hostname === 'appassets.androidplatform.net' || !/^https?:$/.test(location.protocol) || (location.hostname === 'localhost' && !location.port);
  return inApp || /\.pages\.dev$/.test(location.hostname) ? DEFAULT_API : '/api/';
})();
export const API_URL = API;
try { window.CYBERARENA_API_URL = API; } catch (_) { }

const PLATFORM = location.hostname === 'appassets.androidplatform.net' ? 'apk' : 'web';   // APK e site entram nas MESMAS salas (cross-play)
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { return ''; } })();
const KEY = 'cyberarena.identity', LKEY = 'cyberarena.localProfile';
const rnd = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : rnd(8) + '-' + rnd(4) + '-' + rnd(4) + '-' + rnd(4) + '-' + rnd(12));

export function getIdentity() {
  let id = null; try { id = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { }
  if (!id || !id.playerId || !id.secret) { id = { playerId: uuid(), secret: rnd(32), name: 'Cyber' + Math.floor(1000 + Math.random() * 9000), skin: 'cyber' }; localStorage.setItem(KEY, JSON.stringify(id)); }
  return id;
}
export function saveIdentity(partial) { const id = Object.assign(getIdentity(), partial || {}); localStorage.setItem(KEY, JSON.stringify(id)); return id; }

const RANKS = [[0, 'Bronze'], [200, 'Prata'], [500, 'Ouro'], [900, 'Platina'], [1400, 'Diamante'], [2000, 'Mestre'], [2800, 'Cyber Lenda']];
export function rankOf(t) { let i = 0; RANKS.forEach((r, k) => { if (t >= r[0]) i = k; }); const nx = RANKS[i + 1], span = nx ? nx[0] - RANKS[i][0] : 400; return { name: RANKS[i][1], tier: nx ? 3 - Math.min(2, Math.floor((t - RANKS[i][0]) / span * 3)) : 1, index: i, min: RANKS[i][0], next: nx ? nx[0] : null }; }
export function levelOf(xp) { let lvl = 1, need = 250, left = xp; while (left >= need && lvl < 100) { left -= need; lvl++; need = 250 + (lvl - 1) * 50; } return { level: lvl, levelXp: left, levelNext: need }; }
const TROPHY = [0, 32, 24, 18, 13, 8, 8, 4, 4, 0, 0, -4, -4, -7, -7, -10, -10];
export function localResult(placement, kills) { return { placement, kills, trophiesDelta: TROPHY[placement] + 2 * kills, xpGain: 40 + 15 * kills + 6 * (17 - placement) }; }

/* Cópia do perfil guardada no aparelho: se o servidor (Render grátis) perder os dados num reinício, ele restaura daqui e o ranking não zera. */
const BKEY = 'cyberarena.profileBackup';
function readBackup() { try { return JSON.parse(localStorage.getItem(BKEY) || 'null'); } catch (_) { return null; } }
function writeBackup(p) {   // cópia local do perfil: números básicos + backup COMPLETO assinado pelo servidor (p.bk), restaurado se o servidor perder o perfil
  try {
    if (!p || !(p.matches >= 0)) return; const o = readBackup();
    if (o && (o.matches || 0) > (p.matches || 0) && (o.trophies || 0) > (p.trophies || 0) + 50 && !p.bk) return;
    const out = { trophies: p.trophies | 0, xp: p.xp | 0, wins: p.wins | 0, kills: p.kills | 0, matches: p.matches | 0, best: p.best_placement ?? p.bestPlacement ?? null };
    if (p.bk && p.bk.sig) out.bk = p.bk; else if (o && o.bk) out.bk = o.bk;
    localStorage.setItem(BKEY, JSON.stringify(out));
  } catch (_) { }
}
// o servidor aceita: backup assinado (v:2, completo) ou o formato antigo (números básicos)
function backupForServer(path) { const b = readBackup(); if (!b) return null; if (path === 'profile') return b.bk ? { ...b.bk } : { trophies: b.trophies, xp: b.xp, wins: b.wins, kills: b.kills, matches: b.matches, best: b.best }; return null; }
function localProfile(id) {
  let p = null; try { p = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch (_) { }
  p = Object.assign({ trophies: 0, xp: 0, wins: 0, kills: 0, matches: 0, bestPlacement: null }, p || {}, { id: id.playerId, name: id.name, skin: id.skin });
  return Object.assign(p, levelOf(p.xp), { rank: rankOf(p.trophies), offline: true });
}
export const NOPROG = new URLSearchParams(location.search).get('noprog') === '1';
function saveLocal(p) { const { trophies, xp, wins, kills, matches, bestPlacement } = p; localStorage.setItem(LKEY, JSON.stringify({ trophies, xp, wins, kills, matches, bestPlacement })); }

export class Net {
  constructor(identity) {
    this.id = identity || getIdentity(); this.online = location.protocol !== 'file:' || API !== '/api/'; this.room = null; this.since = 0;
    this.offset = 0; this.hasOffset = false; this.outbox = []; this.timer = 0; this.inflight = false; this.fails = 0; this.host = false; this.running = false; this.last = null;
    addEventListener('pagehide', () => this._beaconLeave());
  }
  _wsUrl() { return API.replace(/^http/, 'ws').replace(/\/?$/, '/') + 'ws'; }
  _wsOpen() {   // abre a conexão contínua (uma vez); se falhar, o jogo segue pelo HTTP e tenta de novo depois
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    if (!/^https?:/.test(API) || typeof WebSocket === 'undefined' || Date.now() < (this.wsRetry || 0)) return;
    try {
      const ws = new WebSocket(this._wsUrl()); this.ws = ws; this.wsPend = new Map(); this.wsSeq = 0;
      ws.onmessage = ev => { try { const m = JSON.parse(ev.data), q = this.wsPend.get(m.i); if (q) { this.wsPend.delete(m.i); q(m); } } catch (_) { } };
      const drop = () => { if (this.ws === ws) { this.ws = null; this.wsRetry = Date.now() + 20000; } for (const q of this.wsPend.values()) q(null); this.wsPend.clear(); };
      ws.onclose = drop; ws.onerror = drop;
    } catch (_) { this.ws = null; this.wsRetry = Date.now() + 20000; }
  }
  _wsCall(path, body) {   // devolve a resposta ou null (então quem chamou usa o HTTP)
    const ws = this.ws; if (!ws || ws.readyState !== 1) return Promise.resolve(null);
    return new Promise(res => {
      const i = ++this.wsSeq, to = setTimeout(() => { this.wsPend.delete(i); res(null); }, 4000);
      this.wsPend.set(i, m => { clearTimeout(to); res(m); });
      try { ws.send(JSON.stringify({ i, p: path, b: body })); } catch (_) { clearTimeout(to); this.wsPend.delete(i); res(null); }
    });
  }
  _wsClose() { const w = this.ws; this.ws = null; try { if (w) w.close(); } catch (_) { } }
  async _post(path, body) {
    if (path === 'room/sync' && this.ws && this.ws.readyState === 1) {
      const t0 = Date.now(), m = await this._wsCall(path, Object.assign({ playerId: this.id.playerId, secret: this.id.secret, name: this.id.name, skin: this.id.skin, char: this.id.char, platform: PLATFORM, backup: backupForServer(path), tz: TZ }, body || {}));
      if (m) {
        let data = null; try { data = JSON.parse(m.b); } catch (_) { }
        if (m.s >= 400) { const e = new Error((data && data.error) || ('HTTP ' + m.s)); e.status = m.s; throw e; }
        if (data === null || typeof data !== 'object') throw new Error('Resposta inválida do servidor');
        if (data.serverNow) { const est = data.serverNow + (Date.now() - t0) / 2 - Date.now(); this.offset = this.hasOffset ? this.offset * .8 + est * .2 : est; this.hasOffset = true; }
        return data;
      }   // sem resposta pela conexão contínua: cai para o HTTP abaixo
    }
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
    try {
      const t0 = Date.now();
      const r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ playerId: this.id.playerId, secret: this.id.secret, name: this.id.name, skin: this.id.skin, char: this.id.char, platform: PLATFORM, backup: backupForServer(path), tz: TZ }, body || {})), signal: ctl.signal });
      clearTimeout(to);   // o prazo vale para o servidor responder; ler o corpo não pode ser cancelado se o aparelho estiver ocupado (carregando o mundo 3D)
      let data = null; try { data = await r.json(); } catch (_) { }
      if (!r.ok) { const e = new Error((data && data.error) || ('HTTP ' + r.status)); e.status = r.status; throw e; }
      if (data === null || typeof data !== 'object') throw new Error('Resposta inválida do servidor');   // nunca tratar resposta ilegível como sucesso
      if (data.serverNow) { const est = data.serverNow + (Date.now() - t0) / 2 - Date.now(); this.offset = this.hasOffset ? this.offset * .8 + est * .2 : est; this.hasOffset = true; }
      return data;
    } finally { clearTimeout(to); }
  }
  serverNow() { return Date.now() + this.offset; }
  async profile(update) {
    if (update) this.id = saveIdentity(update);
    if (this.online) { try { const p = await this._post('profile', {}); p.offline = false; if (p.name && p.name !== this.id.name) this.id = saveIdentity({ name: p.name }); writeBackup(p); return p; } catch (e) { if (!e.status) this.online = false; } }
    return localProfile(this.id);
  }
  post(path, body) { return this._post(path, body); }
  /* sistema competitivo (rank/*): null se estiver offline */
  async rk(path, body) { if (!this.online) return null; try { return await this._post('rank/' + path, body || {}); } catch (e) { if (!e.status) this.online = false; throw e; } }
  async replay(id) { if (!this.online) return { error: 'Sem conexão' }; let r; try { r = await fetch(API + 'replay?id=' + encodeURIComponent(id), { cache: 'no-store' }); } catch (_) { return { error: 'Sem conexão' }; } if (!r.ok) { const j = await r.json().catch(() => ({})); return { error: j.error || 'Replay indisponível' }; } try { return await r.json(); } catch (_) { return { error: 'Replay indisponível (arquivo inválido)' }; } }   // v264: separa 'sem conexão' de replay inexistente/corrompido
  async publicPlayer(id) { if (!this.online) return null; try { const r = await fetch(API + 'player?id=' + encodeURIComponent(id)); return r.ok ? await r.json() : null; } catch (_) { return null; } }   // chamadas avulsas (amigos/grupo do lobby)
  async queue({ mode, code, party, ranked, ts }) {
    this.mode = mode;
    if (this.online) {
      try { const r = await this._post('mm/queue', { mode, code: code || null, party: party || null, ranked: ranked === true, ts: ts || 1 }); this.room = r; this.since = 0; if (!r.offline) this._wsOpen(); this.host = r.hostId === this.id.playerId; return r; }
      catch (e) { if (!e.status) this.online = false; else throw e; }
    }
    const now = Date.now();
    this.room = { roomId: 'local', mode, seed: (Math.random() * 2147483647) | 0, startAt: now + (mode === 'battle' ? 3000 : 0), endAt: mode === 'battle' ? now + 3000 + 600000 : null, serverNow: now, hostId: this.id.playerId, code: null, players: [{ id: this.id.playerId, name: this.id.name, skin: this.id.skin, trophies: localProfile(this.id).trophies }], offline: true };
    this.offset = 0; this.host = true; return this.room;
  }
  isHost() { return !this.room || this.room.offline || this.host; }
  get offline() { return !this.room || this.room.offline; }
  start(h) {
    this.h = h; this.running = true; const rate = this.mode === 'open' ? 333 : 166;
    const loop = async () => {
      if (!this.running) return;
      if (this.offline) { this.timer = setTimeout(loop, 500); return; }
      if (this.inflight) { this.timer = setTimeout(loop, 30); return; }
      this.inflight = true; const evs = this.outbox.splice(0, 30), t0 = performance.now();
      try {
        const body = { roomId: this.room.roomId, since: this.since, state: h.getState(), events: evs };
        if (this.host && h.getBots) { const b = h.getBots(); if (b) body.bots = b; }
        const r = await this._post('room/sync', body);
        this.fails = 0; this.since = r.cursor; this.host = r.hostId === this.id.playerId; this.last = r;
        try { h.onSync(r); } catch (e) { console.error(e); }
      } catch (e) {
        this.outbox.unshift(...evs.filter(x => x.type !== 'fx')); this.fails++;
        if (e.status === 404 || e.status === 409 || this.fails === 6) { h.onOffline?.(e); if (e.status) { this.running = false; this.inflight = false; return; } }
      }
      this.inflight = false;
      const wait = this.fails ? Math.min(4000, rate * 2 ** this.fails) : Math.max(10, rate - (performance.now() - t0));
      this.timer = setTimeout(loop, wait);
    };
    loop();
  }
  send(type, data) {
    if (this.offline) { if (type === 'chat' && this.h) setTimeout(() => this.h.onSync({ local: true, events: [{ id: 0, from: this.id.playerId, type: 'chat', data: { text: data.text, name: this.id.name } }] }), 0); return; }
    this.outbox.push({ type, data }); if (this.outbox.length > 60) this.outbox.splice(0, this.outbox.length - 60);
  }
  chat(text) { text = String(text || '').trim().slice(0, 120); if (text) this.send('chat', { text }); }
  async finish(local) {
    if (!this.offline) {
      // envia eventos pendentes (morte) antes de pedir o resultado
      for (let i = 0; i < 20 && (this.inflight || this.outbox.length); i++) await new Promise(r => setTimeout(r, 150));
      try { return await this._post('match/finish', { roomId: this.room.roomId }); } catch (e) { console.warn('finish', e); }
    }
    const res = localResult(local.placement, local.kills), p = localProfile(this.id);
    if (NOPROG) return Object.assign(res, { trophiesDelta: 0, xpGain: 0, profile: p, offline: true, noprog: true });   // MODO OFFLINE: sem troféus, XP ou qualquer progresso
    if (false) {   // v146: o progresso offline antigo foi desligado (progresso só vem do servidor)
      p.trophies = Math.max(0, p.trophies + res.trophiesDelta); p.xp += res.xpGain; p.kills += local.kills; p.matches++; if (local.placement === 1) p.wins++;
      p.bestPlacement = Math.min(p.bestPlacement || 99, local.placement); saveLocal(p); Object.assign(p, levelOf(p.xp), { rank: rankOf(p.trophies) });
    }
    return Object.assign(res, { profile: p, offline: true });
  }
  async leave() { this.running = false; clearTimeout(this.timer); this._wsClose(); if (this.room && !this.offline) { try { await this._post('room/leave', { roomId: this.room.roomId }); } catch (_) { } } this.room = null; }
  _beaconLeave() { if (this.room && !this.offline && navigator.sendBeacon) navigator.sendBeacon(API + 'room/leave', new Blob([JSON.stringify({ playerId: this.id.playerId, secret: this.id.secret, roomId: this.room.roomId })], { type: 'application/json' })); }
  async onlineCount() { if (!this.online) return null; try { const r = await fetch(API + 'online'); return r.ok ? await r.json() : null; } catch (_) { return null; } }
  async leaderboard() { if (!this.online) return null; try { const r = await fetch(API + 'leaderboard'); return r.ok ? (await r.json()).players : null; } catch (_) { return null; } }
}
