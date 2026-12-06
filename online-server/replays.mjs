/* CyberArena · REPLAYS v2: o replay é a PRÓPRIA partida, gravada pelo servidor enquanto ela acontece:
   • posição, direção, vida, estado (vivo/morto) e abates de TODOS (humanos e bots) 2× por segundo, como cada cliente reportou;
   • cada golpe (quem acertou quem, dano, tipo, local) e cada morte (quem matou quem, em que colocação);
   • o resultado OFICIAL da sala (colocações e abates que o servidor contabilizou), igual ao que foi dado a cada jogador.
   Para caber em poucos KB a posição é quantizada (0,5 unidade) e guardada como diferença do quadro anterior, depois gzip.
   O replay é "reduzido" só em resolução de tempo/posição; nada é inventado nem suavizado: o player apenas interpola entre amostras reais.
   Armazenamento: arquivos em DATA_DIR/replays e, com Redis, uma chave por replay (+ índice) para sobreviver a reinício. */
import zlib from 'node:zlib';

export const REPLAY_TTL = 7 * 86400000, MAX_REPLAYS = 300, MAX_FRAMES = 1100, MAX_HITS = 5000, SAMPLE_MS = 500;

export function createReplays({ redis = null, now = () => Date.now() }) {
  const idx = new Map();   // id -> { exp, size }
  const mem = new Map();   // cache pequeno de Buffers
  let dirty = false;
  const rcmd = async cmd => redis && redis.on() ? redis.cmd(cmd) : null;

  async function load() {
    try { const raw = await rcmd(['GET', 'replays_idx']); if (raw) for (const [id, exp, size] of JSON.parse(raw)) if (!idx.has(id)) idx.set(id, { exp, size }); } catch (e) { console.error('replays: índice no Redis indisponível:', e.message); }
    prune();
  }
  function prune() {
    const t = now(); for (const [id, v] of idx) if (v.exp < t) drop(id);
    if (idx.size > MAX_REPLAYS) { const old = [...idx.entries()].sort((a, b) => a[1].exp - b[1].exp).slice(0, idx.size - MAX_REPLAYS); for (const [id] of old) drop(id); }
  }
  function drop(id) { idx.delete(id); mem.delete(id); rcmd(['DEL', 'replay:' + id]).catch(() => { }); dirty = true; }
  async function saveIdx() { if (!dirty) return; dirty = false; try { await rcmd(['SET', 'replays_idx', JSON.stringify([...idx].map(([id, v]) => [id, v.exp, v.size]))]); } catch (e) { dirty = true; } }
  const has = id => { const v = idx.get(String(id)); return !!(v && v.exp > now()); };

  /* ---------- gravação (chamada pelo sync da sala) ---------- */
  const rec = r => r.rec ||= { ents: [], map: new Map(), prev: new Map(), frames: [], hits: [], kinds: [], deaths: [], last: -1e9, truncated: false };
  function ent(R, key, name, skin, ch, human, pid) {
    let i = R.map.get(key);
    if (i == null) { i = R.ents.length; if (i >= 40) return -1; R.ents.push({ n: String(name || key).slice(0, 16), s: String(skin || '').slice(0, 12), c: String(ch || '').slice(0, 10), h: human ? 1 : 0, ...(human && pid ? { p: String(pid).slice(0, 8) } : {}) }); R.map.set(key, i); }
    else { const e = R.ents[i]; if (name && e.n !== name && (human || e.n === String(key).slice(0, 16))) e.n = String(name).slice(0, 16); if (skin && !e.s) e.s = String(skin).slice(0, 12); if (ch && !e.c) e.c = String(ch).slice(0, 10); }
    return i;
  }
  const isBot = id => /^b\d{1,2}$/.test(String(id));
  function sample(r, t, nameOf, force = false) {
    if (r.mode !== 'battle' || t < r.start_at || r.ended_at) return; const R = rec(r);
    if (!force && t - R.last < SAMPLE_MS) return; if (R.frames.length >= MAX_FRAMES) { R.truncated = true; return; } R.last = t;
    const a = [];
    const push = (i, s) => {
      if (i < 0 || !s || typeof s.x !== 'number') return; const x = Math.round(s.x * 2), z = Math.round(s.z * 2), pv = R.prev.get(i) || [0, 0]; R.prev.set(i, [x, z]);
      a.push([i, x - pv[0], z - pv[1], Math.round((Number(s.r) || 0) * 10), s.mh ? Math.max(0, Math.min(50, Math.round(s.hp / s.mh * 50))) : 50, s.d ? 1 : 0, s.k | 0]);
    };
    for (const m of r.members.values()) push(ent(R, m.pid, nameOf(m.pid), m.state && m.state.sk, m.state && m.state.ch, true, m.pid), m.state);
    for (const b of (r.bots || [])) { const s = b && b.s; if (s) push(ent(R, String(b.id), b.name, b.skin || s.sk, s.ch, false), s); }
    if (a.length) R.frames.push({ t: Math.round((t - r.start_at) / 100) / 10, a });
  }
  function hit(r, t, d, by, nameOf) {
    if (r.mode !== 'battle' || t < r.start_at || r.ended_at) return; const R = rec(r); if (R.hits.length >= MAX_HITS) { R.truncated = true; return; }
    const ai = ent(R, by, nameOf(by), '', '', !isBot(by), by), ti = ent(R, d.target, nameOf(d.target), '', '', !isBot(d.target), d.target); if (ai < 0 || ti < 0) return;
    let k = R.kinds.indexOf(d.kind); if (k < 0) { k = R.kinds.length; if (k > 30) k = 0; else R.kinds.push(d.kind); }
    R.hits.push([Math.round((t - r.start_at) / 100) / 10, ai, ti, Math.round(d.dmg || 0), k, Math.round((d.x || 0) * 2), Math.round((d.z || 0) * 2)]);
  }
  function death(r, t, victimId, killerId, placement, vname, kname, nameOf) {
    if (r.mode !== 'battle') return; const R = rec(r), vi = ent(R, victimId, vname || nameOf(victimId), '', '', !isBot(victimId), victimId), ki = killerId && killerId !== victimId ? ent(R, killerId, kname || nameOf(killerId), '', '', !isBot(killerId), killerId) : -1;
    if (vi >= 0) R.deaths.push({ t: Math.round(Math.max(0, t - r.start_at) / 100) / 10, v: vi, k: ki, p: placement });
  }
  /* ---------- encerrar: resultado oficial, compressão e guarda ---------- */
  function finalize(r) {
    if (r.replayDone || r.mode !== 'battle') return null;
    if (!r.rec || r.rec.frames.length < 4) { r.replayDone = true; return null; }
    r.replayDone = true; const R = r.rec, id = r.id;
    // resultado OFICIAL da sala (o mesmo que cada jogador recebeu ao terminar)
    const res = []; let winner = -1;
    for (const [key, i] of R.map) { const sc = (r.scores || {})[key] || {}; res.push([i, sc.p || 0, sc.k || 0]); }
    const dead = new Set(res.filter(x => x[1]).map(x => x[0])); if (r.ended_at) { const alive = [...R.map.values()].filter(i => !dead.has(i)); if (alive.length === 1) { winner = alive[0]; const w = res.find(x => x[0] === winner); if (w) w[1] = 1; } }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const cur = new Map();
    for (const f of R.frames) for (const e of f.a) { const c = cur.get(e[0]) || [0, 0]; c[0] += e[1]; c[1] += e[2]; cur.set(e[0], c); x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); z0 = Math.min(z0, c[1]); z1 = Math.max(z1, c[1]); }
    const data = { v: 2, id, t: r.start_at, dur: R.frames[R.frames.length - 1].t, ranked: !!r.ranked, complete: !!r.ended_at && !R.truncated, partial: !r.ended_at || R.truncated, winner,
      q: 2, bounds: [x0 / 2, z0 / 2, x1 / 2, z1 / 2], ents: R.ents, kinds: R.kinds, frames: R.frames, hits: R.hits, deaths: R.deaths, res };
    const buf = zlib.gzipSync(Buffer.from(JSON.stringify(data)), { level: 9 });
    idx.set(id, { exp: now() + REPLAY_TTL, size: buf.length }); mem.set(id, buf); if (mem.size > 40) mem.delete(mem.keys().next().value); dirty = true; prune();
    rcmd(['SET', 'replay:' + id, buf.toString('base64'), 'EX', String(Math.floor(REPLAY_TTL / 1000))]).then(saveIdx).catch(e => console.error('replays: Redis', e.message));
    r.rec = null; return id;
  }
  async function get(id) {
    id = String(id); if (!has(id)) return null; if (mem.has(id)) return mem.get(id);
    try { const raw = await rcmd(['GET', 'replay:' + id]); if (raw) { const b = Buffer.from(raw, 'base64'); mem.set(id, b); return b; } } catch { }
    return null;
  }
  return { load, sample, hit, death, finalize, get, has, saveIdx, idx };
}
