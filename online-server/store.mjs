/* CyberArena · PERSISTÊNCIA (feita para NÃO perder dados).
   Camadas:
   1) Redis (Upstash REST), UM REGISTRO por jogador/clube/caso (hash). Só o que mudou é enviado; nada de bloco único (o plano grátis limita ~1 MB por requisição).
   2) Arquivo local com gravação atômica (+ .bak) em DATA_DIR e snapshots por hora em DATA_DIR/backups (48 horas).
   3) Se o Redis cair no boot: tenta de novo por até ~90 s; depois sobe em modo DEGRADADO (só arquivo), avisa no /health e no painel,
      e, quando o Redis volta, funde os jogadores sem apagar nada do que já está lá.
   4) Nunca grava no Redis antes de conseguir LER o Redis (para não sobrescrever dados bons com dados vazios).
   5) Migra sozinho o formato antigo (uma chave com todos os jogadores) para o novo e guarda o antigo como backup. */
import fs from 'node:fs';
import path from 'node:path';

const CHUNK_BYTES = 600 * 1024, BOOT_TRIES = Number(process.env.STORE_BOOT_TRIES) || 6;   // < 1 MB por requisição
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function createStore({ dir, url = '', token = '', prefix = 'cyberarena', now = () => Date.now(), log = console, redisGapMs = Number(process.env.STORE_REDIS_GAP_MS) || 12000 }) {
  url = String(url || '').replace(/\/$/, ''); const on = !!(url && token);
  const st = { redis: on, redisOk: !on, degraded: false, lastFlushAt: 0, lastRedisAt: 0, lastBackupAt: 0, lastError: '', lastErrorAt: 0, flushes: 0, redisCmds: 0, records: {}, warnings: [], bootAt: now() };
  fs.mkdirSync(path.join(dir, 'backups'), { recursive: true });
  const fail = e => { st.lastError = String((e && e.message) || e).slice(0, 180); st.lastErrorAt = now(); };

  async function rcmd(cmd, ms = 9000) {
    st.redisCmds++;
    const r = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw new Error('redis HTTP ' + r.status);
    const j = await r.json(); if (j.error) throw new Error('redis: ' + j.error);
    return j.result;
  }
  function writeAtomic(file, str) {
    try { if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak'); } catch { }
    fs.writeFileSync(file + '.tmp', str); fs.renameSync(file + '.tmp', file);
  }
  const readText = f => { for (const x of [f, f + '.bak']) { try { const t = fs.readFileSync(x, 'utf8'); if (t) return t; } catch { } } return null; };

  const cols = new Map(); let forceAll = false;
  function collection(name, { fileName, fileParse, fileBuild, legacyKey, prefer }) {
    const hkey = `${prefix}:h:${name}`, file = path.join(dir, fileName), last = new Map();   // last: chave -> JSON já enviado ao Redis
    const c = { name, hkey, last, remoteLoaded: !on, busy: false, applyRemote: null, loadedFrom: 'vazio' };
    const remoteAll = async () => { const out = new Map(); let cur = '0'; do { const r = await rcmd(['HSCAN', hkey, cur, 'COUNT', '100'], 20000); cur = String(r[0]); const kv = r[1]; for (let i = 0; i < kv.length; i += 2) out.set(kv[i], kv[i + 1]); } while (cur !== '0'); return out; };
    const localMap = () => { const t = readText(file); if (!t) return null; try { return fileParse(t); } catch (e) { fail(e); log.error(`[store] ${name}: arquivo local ilegível (${e.message}); tentando .bak`); try { const b = fs.readFileSync(file + '.bak', 'utf8'); return fileParse(b); } catch { return null; } } };

    /* carrega: Redis (fonte da verdade) + arquivo local (só entra o que falta ou for mais novo). Devolve Map(chave -> JSON). */
    c.load = async () => {
      const local = localMap() || new Map(); let remote = null;
      if (on) {
        for (let i = 0; i < BOOT_TRIES && !remote; i++) {
          try {
            const n = Number(await rcmd(['HLEN', hkey])) || 0;
            if (n > 0) { remote = await remoteAll(); c.loadedFrom = 'redis'; }
            else {
              remote = new Map();   // Redis ainda vazio: tenta o formato antigo (um bloco só)
              if (legacyKey) { const raw = await rcmd(['GET', legacyKey], 20000); if (raw) { remote = fileParse(raw); c.legacyKey = legacyKey; c.loadedFrom = 'redis-legado'; log.log(`[store] ${name}: migrando ${remote.size} registros do formato antigo`); } }
            }
            st.redisOk = true; st.lastRedisAt = now();
          } catch (e) { fail(e); remote = null; log.error(`[store] ${name}: Redis indisponível (${e.message}) — tentativa ${i + 1}/${BOOT_TRIES}`); await sleep(1500 * (i + 1)); }
        }
        if (!remote) { st.degraded = true; st.redisOk = false; st.warnings.push(`Redis indisponível no boot: ${name} em modo DEGRADADO (só arquivo)`); }
      }
      const out = new Map(local);
      if (remote) {
        for (const [k, v] of remote) { if (!out.has(k)) out.set(k, v); else if (prefer && prefer(out.get(k), v) === out.get(k) && out.get(k) !== v) { /* local mais novo: mantém e será enviado */ } else out.set(k, v); }
        if (c.loadedFrom !== 'redis-legado') for (const [k, v] of remote) if (out.get(k) === v) last.set(k, v);   // já está no Redis igual (o formato antigo NÃO está no hash novo)
        c.remoteLoaded = true;
      } else c.remoteLoaded = false;
      if (!remote && local.size) c.loadedFrom = 'arquivo';
      st.records[name] = out.size; return out;
    };
    /* grava: sempre o arquivo (atômico); no Redis só o que mudou. */
    c.flush = async (entries, { force = false } = {}) => {   // devolve true quando arquivo E Redis estão em dia (senão o chamador tenta de novo)
      if (c.busy) return false; c.busy = true; force = force || forceAll;
      try {
        const changed = new Map(); for (const [k, v] of entries) if (last.get(k) !== v) changed.set(k, v);
        const del = []; for (const k of last.keys()) if (!entries.has(k)) del.push(k);
        if (changed.size || del.length || force) { try { writeAtomic(file, fileBuild(entries)); } catch (e) { fail(e); log.error(`[store] ${name}: falha ao gravar arquivo:`, e.message); } }
        st.records[name] = entries.size;
        if (!on) return true;
        if (!c.remoteLoaded) return false;                       // Redis ainda não lido: não escreve nada lá
        if (!changed.size && !del.length) return true;
        if (!force && now() - (c._lastPush || 0) < redisGapMs) return false;   // respeita o limite de comandos do plano grátis; será reenviado
        c._lastPush = now(); let batch = [], bytes = 0; const keys = [];
        const send = async () => { if (!batch.length) return; await rcmd(['HSET', hkey, ...batch], 25000); for (const k of keys) last.set(k, changed.get(k)); batch = []; keys.length = 0; bytes = 0; };
        for (const [k, v] of changed) { if (bytes + v.length > CHUNK_BYTES && batch.length) await send(); batch.push(k, v); keys.push(k); bytes += v.length + k.length; }
        await send();
        for (let i = 0; i < del.length; i += 200) { const part = del.slice(i, i + 200); await rcmd(['HDEL', hkey, ...part]); for (const k of part) last.delete(k); }
        if (c.legacyKey && !c.legacyRenamed) { c.legacyRenamed = true; try { await rcmd(['RENAME', c.legacyKey, c.legacyKey + ':backup-migrado']); } catch { } }   // guarda o bloco antigo como backup
        st.redisOk = true; st.lastRedisAt = now(); st.flushes++; return true;
      } catch (e) { fail(e); st.redisOk = false; log.error(`[store] ${name}: falha ao enviar ao Redis (tento de novo):`, e.message); return false; }
      finally { c.busy = false; st.lastFlushAt = now(); }
    };
    /* Redis voltou depois de um boot degradado: lê e funde sem apagar nada. */
    c.reconnect = async () => {
      if (!on || c.remoteLoaded) return true;
      try { const n = Number(await rcmd(['HLEN', hkey])) || 0; const remote = n > 0 ? await remoteAll() : new Map(); if (c.applyRemote) c.applyRemote(remote); for (const [k, v] of remote) last.set(k, v); c.remoteLoaded = true; st.redisOk = true; st.lastRedisAt = now(); log.log(`[store] ${name}: Redis voltou; ${remote.size} registros fundidos`); return true; }
      catch (e) { fail(e); return false; }
    };
    cols.set(name, c); return c;
  }

  /* Persistência de módulos que guardam um objeto grande (clubes, moderação): divide em registros pequenos. */
  function docPersist(name, { fileName, legacyKey, split, join }) {
    const col = collection(name, { fileName, legacyKey, fileParse: t => split(JSON.parse(t)), fileBuild: m => JSON.stringify(join(m)) });
    let timer = null, lastEntries = null;
    const retry = () => { if (timer) return; timer = setTimeout(async () => { timer = null; if (lastEntries && !(await col.flush(lastEntries))) retry(); }, redisGapMs + 600); timer.unref?.(); };
    return {
      col,
      async read() { const m = await col.load(); return m.size ? JSON.stringify(join(m)) : null; },
      async write(str) { const m = split(JSON.parse(str)); lastEntries = m; const ok = await col.flush(m, { force: false }); if (!ok) retry(); return ok; },
    };
  }

  async function backupTick() {   // snapshot por hora dos arquivos
    const h = Math.floor(now() / 3600000); if (st.lastBackupAt === h) return; st.lastBackupAt = h;
    const tag = new Date(now()).toISOString().slice(0, 13).replace(/[-T]/g, '');
    try {
      for (const f of fs.readdirSync(dir)) if (/\.json$/.test(f)) fs.copyFileSync(path.join(dir, f), path.join(dir, 'backups', `${tag}-${f}`));
      const all = fs.readdirSync(path.join(dir, 'backups')).filter(f => /^\d{10}-/.test(f)).sort(); const tags = [...new Set(all.map(f => f.slice(0, 10)))];
      for (const t of tags.slice(0, Math.max(0, tags.length - 48))) for (const f of all.filter(x => x.startsWith(t))) fs.unlinkSync(path.join(dir, 'backups', f));
    } catch (e) { fail(e); }
  }
  async function tick() { backupTick(); if (st.degraded) { let ok = true; for (const c of cols.values()) ok = (await c.reconnect()) && ok; if (ok) { st.degraded = false; st.warnings = st.warnings.filter(w => !w.startsWith('Redis indisponível')); } } }

  function status() {
    const w = [...st.warnings];
    if (!on && (process.env.RENDER || process.env.RENDER_EXTERNAL_URL)) w.push('ATENÇÃO: sem Redis, o disco grátis do Render é apagado a cada deploy/reinício. Configure UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN (ou um Disco Persistente) para não perder dados.');
    if (st.lastErrorAt && now() - st.lastErrorAt < 600000) w.push('Último erro de gravação: ' + st.lastError);
    return { mode: on ? 'redis+arquivo' : 'arquivo', durable: on && st.redisOk && !st.degraded, redis: on, redisOk: st.redisOk, degraded: st.degraded, lastFlushAt: st.lastFlushAt, lastRedisAt: st.lastRedisAt, records: st.records, redisCommands: st.redisCmds, flushes: st.flushes, warnings: w, loadedFrom: Object.fromEntries([...cols].map(([k, c]) => [k, c.loadedFrom])), bootAt: st.bootAt };
  }
  return { collection, docPersist, tick, status, writeAtomic, rcmd, on, dir, forceAll: v => { forceAll = !!v; }, cols };
}
