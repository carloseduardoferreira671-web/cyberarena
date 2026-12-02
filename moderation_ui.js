/* CyberArena · moderação no cliente: denunciar jogador, status da conta (punições com contagem regressiva), apelo e avisos. */
const REASONS = [
  ['hack', '🎮 Cheat / hack / vitória impossível', 'Vence rápido demais, comportamento impossível, exploração de bug.'],
  ['chat', '💬 Ofensas, ódio ou assédio no chat', 'Xingamentos, discriminação, perseguição.'],
  ['conluio', '🤝 Combinando partidas', 'Entrega vitória, boost de ranking com amigos.'],
  ['spam', '📢 Spam, golpe ou venda de conta', 'Links, venda de moedas/contas, pedidos de Pix.'],
  ['nome', '🏷️ Nome inadequado', 'Nome ofensivo, que finge ser da equipe ou com dados pessoais.'],
  ['seguranca', '🚨 Ameaça ou perigo (inclui menores)', 'Ameaças, pedidos de fotos/contato privado, aliciamento.'],
];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const left = ms => { ms = Math.max(0, ms); const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return d ? `${d}d ${h}h` : h ? `${h}h ${m}min` : `${Math.max(1, m)}min`; };
const KIND = { mute: '🔇 Chat silenciado', rankban: '⛔ Ranqueado suspenso', ban: '🚫 Conta suspensa', warn: '⚠️ Aviso' };
let cssDone = false;
function ensureCss() { if (cssDone) return; cssDone = true; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./ranking_ui.css', import.meta.url).href; document.head.appendChild(l); }
function toast(t) { document.querySelectorAll('.ar-toast').forEach(x => x.remove()); const e = document.createElement('div'); e.className = 'ar-toast'; e.style.bottom = '24px'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 3200); }
function sheet(html) { ensureCss(); const sh = document.createElement('div'); sh.className = 'ar-sheet'; sh.style.zIndex = 100010; sh.innerHTML = `<div>${html}</div>`; sh.addEventListener('click', e => { if (e.target === sh || e.target.dataset.x) sh.remove(); }); document.body.appendChild(sh); return sh; }

/* ---------- denunciar ---------- */
export function reportDialog(net, { id, name, onDone }) {
  const sh = sheet(`<button class="ar-x" data-x="1">✕</button><h3 style="margin:0 0 4px;font-size:16px">🚩 Denunciar ${esc(name)}</h3>
    <p style="font-size:12px;opacity:.8;margin:0 0 10px">Sua denúncia é <b>sigilosa</b>. Nossos sentinelas analisam a conta por dias e só punem com provas. Denúncias falsas reduzem o peso das suas próximas.</p>
    ${REASONS.map(([k, t, d], i) => `<label class="ar-card" style="display:block;cursor:pointer"><input type="radio" name="rr" value="${k}" ${i === 0 ? 'checked' : ''} style="margin-right:8px"><b style="font-size:13px">${t}</b><p style="margin-left:24px">${d}</p></label>`).join('')}
    <textarea id="rpNote" maxlength="200" placeholder="Detalhes (opcional, até 200 caracteres)" style="width:100%;min-height:60px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#0d1530;color:#fff;padding:8px;font:inherit"></textarea>
    <button class="ar-btn" id="rpGo" style="width:100%;margin-top:10px;padding:12px">ENVIAR DENÚNCIA</button>`);
  sh.querySelector('#rpGo').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; const cat = sh.querySelector('input[name=rr]:checked').value;
    try { const r = await net.post('mod/report', { target: id, cat, note: sh.querySelector('#rpNote').value }); sh.remove(); toast(r.msg || 'Denúncia enviada'); onDone && onDone(); }
    catch (err) { b.disabled = false; toast(err.message || 'Não foi possível enviar'); }
  };
}

/* ---------- status da conta ---------- */
export async function accountStatus(net) {
  let s; try { s = await net.post('mod/status', {}); } catch (e) { toast(e.message || 'Erro'); return; }
  const now = Date.now(), act = s.active || [];
  const sh = sheet(`<button class="ar-x" data-x="1">✕</button><h3 style="margin:0 0 8px;font-size:16px">🛡️ Conta e punições</h3>
    ${act.length ? act.map(a => `<div class="ar-card" style="border-color:#ff6b81"><h4>${KIND[a.kind] || a.kind}</h4><p>${esc(a.catName || '')} · ${a.until ? 'termina em <b>' + left(a.until - now) + '</b>' : '<b>sem data de término</b> (em análise)'}</p><p style="margin-top:4px">${esc(a.reason || '')}${a.lost ? ' · ' + a.lost + ' 🏆 removidos' : ''}</p>${a.canAppeal ? `<button class="ar-btn y" style="margin-top:8px" data-ap="${esc(a.id)}">APELAR</button>` : '<p style="margin-top:6px;opacity:.7">Apelo já enviado.</p>'}</div>`).join('') : '<div class="ar-card"><h4>✅ Conta em dia</h4><p>Nenhuma punição ativa.</p></div>'}
    <div class="ar-card"><h4>Como funciona</h4><p>• Denúncias abrem uma investigação de <b>72h</b> (até <b>7 dias</b> em casos graves).<br>• Só punimos com <b>provas</b>: denúncias sozinhas nunca punem.<br>• Reincidência aumenta a punição; <b>${s.strikes || 0} strike(s)</b> ativo(s) na sua conta (expiram em 90 dias).<br>• Você pode apelar de qualquer suspensão ou silenciamento.</p></div>
    ${(s.history || []).length ? '<div class="ar-h"><b>HISTÓRICO</b></div>' + s.history.map(h => `<div class="ar-hi" style="grid-template-columns:1fr auto"><span><b style="font-size:13px">${KIND[h.kind] || h.kind}</b><br><small>${esc(h.catName || '')}</small></span><small>${({ active: 'ativa', expired: 'expirada', lifted: 'revogada' })[h.status] || esc(h.status)}</small></div>`).join('') : ''}`);
  if ((s.notices || []).length) net.post('mod/ack', { ids: s.notices.map(n => n.id) }).catch(() => { });
  sh.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => {
    sh.remove(); const s2 = sheet(`<button class="ar-x" data-x="1">✕</button><h3 style="margin:0 0 6px;font-size:16px">Apelar</h3><p style="font-size:12px;opacity:.8">Explique por que a punição não está certa. Casos leves e sem prova forte são revisados automaticamente na hora; os demais vão para a moderação.</p><textarea id="apT" maxlength="400" style="width:100%;min-height:110px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#0d1530;color:#fff;padding:8px;font:inherit"></textarea><button class="ar-btn" id="apGo" style="width:100%;margin-top:10px;padding:12px">ENVIAR APELO</button>`);
    s2.querySelector('#apGo').onclick = async e => { const bt = e.currentTarget; bt.disabled = true; try { const r = await net.post('mod/appeal', { id: b.dataset.ap, text: s2.querySelector('#apT').value }); s2.remove(); toast(r.msg); } catch (err) { bt.disabled = false; toast(err.message); } };
  });
}

/* ---------- ao abrir o lobby: avisos pendentes e banner de punição ---------- */
let shown = false;
export function checkAccount(net, profile) {
  const m = profile && profile.mod; if (!m) return;
  const bar = document.getElementById('modBanner');
  if (m.active && m.active.length) {
    ensureCss(); const a = m.active.find(x => x.kind === 'ban') || m.active[0];
    const b = bar || Object.assign(document.createElement('button'), { id: 'modBanner' });
    b.style.cssText = 'position:fixed;top:calc(8px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:99980;background:#4a0f1c;border:1px solid #ff6b81;color:#fff;padding:7px 14px;border-radius:99px;font:800 12px Outfit,system-ui,sans-serif;max-width:92vw';
    b.textContent = `${KIND[a.kind] || 'Punição'} · ${a.until ? left(a.until - Date.now()) : 'em análise'} · toque para ver`; b.onclick = () => accountStatus(net); if (!bar) document.body.appendChild(b);
  } else if (bar) bar.remove();
  if (m.notices > 0 && !shown) { shown = true; accountStatus(net); }
}
