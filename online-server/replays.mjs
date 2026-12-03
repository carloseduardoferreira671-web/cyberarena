/* CyberArena · REPLAYS: o servidor grava cada Batalha (posição, vida e abates de todos a 1 amostra/s + linha de mortes),
   comprime (gzip) e guarda por 7 dias. O cliente toca em um minimapa com linha do tempo, velocidade e destaque de abates.
   Armazenamento: arquivos em DATA_DIR/replays e, se houver Redis, uma chave por replay (+ índice) para sobreviver a reinícios. */
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

export const REPLAY_TTL = 7 * 86400000, MAX_REPLAYS = 400, MAX_FRAMES = 460, SAMPLE_MS = 1000;

export function createReplays({ dir, redis = null, now = () => Date.now() }) {
  const idx = new Map();   // id -> { exp, size }
  const mem = new Map();   // cache pequeno de Buffers
  let dirty = false, redisOn = () => false;
  const rcmd = async (cmd) => redis && redis.on() ? redis.cmd(cmd) : null;
  try { fs.mkdirSync(dir, { recursive: true }); } catch { }

  async function load() {
    try { for (const f of fs.readdirSync(dir)) if (f.endsWith('.gz')) { const id = f.slice(0, -3), st = fs.statSync(path.join(dir, f)); idx.set(id, { exp: st.mtimeMs + REPLAY_TTL, size: st.size }); } } catch { }
    try { const raw = await rcmd(['GET', 'replays_idx']); if (raw) for (const [id, exp, size] of JSON.parse(raw)) if (!idx.has(id)) idx.set(id, { exp, size }); } catch (e) { console.error('replays: índice no Redis indisponível:', e.message); }
    prune();
  }
  function prune() {
    const t = now(); for (const [id, v] of idx) if (v.exp < t) drop(id);
    if (idx.size > MAX_REPLAYS) { const old = [...idx.entries()].sort((a, b) => a[1].exp - b[1].exp).slice(0, idx.size - MAX_REPLAYS); for (const [id] of old) drop(id); }
  }
  function drop(id) { idx.delete(id); mem.delete(id); try { fs.unlinkSync(path.join(dir, id + '.gz')); } catch { } rcmd(['DEL', 'replay:' + id]).catch(() => { }); dirty = true; }
  async function saveIdx() { if (!dirty) return; dirty = false; try { await rcmd(['SET', 'replays_idx', JSON.stringify([...idx].map(([id, v]) => [id, v.exp, v.size]))]); } catch (e) { dirty = true; } }
  const has = id => { const v = idx.get(String(id)); return !!(v && v.exp > now()); };

  /* ---------- gravação (chamada pelo sync da sala) ---------- */
  const rec = r => r.rec ||= { ents: [], map: new Map(), frames: [], deaths: [], last: 0 };
  function ent(R, key, name, skin, ch, human) {
    let i = R.map.get(key); if (i == null) { i = R.ents.length; if (i >= 40) return -1; R.ents.push({ n: String(name || key).slice(0, 16), s: String(skin || '').slice(0, 12), c: String(ch || '').slice(0, 10), h: human ? 1 : 0 }); R.map.set(key, i); }
    else if (name && R.ents[i].n !== name && human) R.ents[i].n = String(name).slice(0, 16);
    return i;
  }
  function sample(r, t, nameOf) {
    if (r.mode !== 'battle' || t < r.start_at || r.ended_at) return; const R = rec(r); if (t - R.last < SAMPLE_MS || R.frames.length >= MAX_FRAMES) return; R.last = t;
    const a = [];
    for (const m of r.members.values()) { const s = m.state; if (!s || typeof s.x !== 'number') continue; const i = ent(R, m.pid, nameOf(m.pid), s.sk, s.ch, true); if (i >= 0) a.push([i, Math.round(s.x), Math.round(s.z), s.mh ? Math.max(0, Math.round(s.hp / s.mh * 100)) : 100, s.d ? 1 : 0, s.k | 0]); }
    for (const b of (r.bots || [])) { const s = b && b.s; if (!s || typeof s.x !== 'number') continue; const i = ent(R, String(b.id), b.name, b.skin, s.ch, false); if (i >= 0) a.push([i, Math.round(s.x), Math.round(s.z), s.mh ? Math.max(0, Math.round(s.hp / s.mh * 100)) : 100, s.d ? 1 : 0, s.k | 0]); }
    if (a.length) R.frames.push({ t: Math.round((t - r.start_at) / 100) / 10, a });
  }
  function death(r, t, victimId, killerId, placement, vname, kname, nameOf) {
    if (r.mode !== 'battle') return; const R = rec(r), vi = ent(R, victimId, vname || nameOf(victimId), '', '', !/^b\d/.test(victimId)), ki = killerId && killerId !== victimId ? ent(R, killerId, kname || nameOf(killerId), '', '', !/^b\d/.test(killerId)) : -1;
    if (vi >= 0) R.deaths.push({ t: Math.round(Math.max(0, t - r.start_at) / 100) / 10, v: vi, k: ki, p: placement });
  }
  /* ---------- encerrar: comprime e guarda ---------- */
  function finalize(r) {
    if (r.replayDone || r.mode !== 'battle' || !r.rec || r.rec.frames.length < 8) { r.replayDone = true; return null; }
    r.replayDone = true; const R = r.rec, id = r.id;
    const data = { v: 1, id, t: r.start_at, dur: R.frames.length ? R.frames[R.frames.length - 1].t : 0, ranked: !!r.ranked, ents: R.ents, frames: R.frames, deaths: R.deaths, ended: !!r.ended_at };
    const buf = zlib.gzipSync(Buffer.from(JSON.stringify(data)), { level: 9 });
    try { fs.writeFileSync(path.join(dir, id + '.gz'), buf); } catch (e) { console.error('replays: salvar arquivo', e.message); }
    idx.set(id, { exp: now() + REPLAY_TTL, size: buf.length }); mem.set(id, buf); if (mem.size > 40) mem.delete(mem.keys().next().value); dirty = true; prune();
    rcmd(['SET', 'replay:' + id, buf.toString('base64'), 'EX', String(Math.floor(REPLAY_TTL / 1000))]).then(saveIdx).catch(e => console.error('replays: Redis', e.message));
    r.rec = null; return id;
  }
  async function get(id) {
    id = String(id); if (!has(id)) return null; if (mem.has(id)) return mem.get(id);
    try { const b = fs.readFileSync(path.join(dir, id + '.gz')); mem.set(id, b); return b; } catch { }
    try { const raw = await rcmd(['GET', 'replay:' + id]); if (raw) { const b = Buffer.from(raw, 'base64'); mem.set(id, b); try { fs.writeFileSync(path.join(dir, id + '.gz'), b); } catch { } return b; } } catch { }
    return null;
  }
  return { load, sample, death, finalize, get, has, saveIdx, idx };
}
