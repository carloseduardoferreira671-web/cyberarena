/* CyberArena · SUPORTE (dentro do jogo): o jogador abre pedidos (conta, bug, compras, denúncia, punição, sugestão), acompanha a conversa com a equipe,
   responde, encerra e avalia o atendimento. A equipe responde pela caixa de entrada do painel /admin. */
import { esc, ago, toast, shell, goBack } from './arena_kit.js';

let root, net, ui, st = {};
const CI = { conta: '🔑', bug: '🐞', compra: '💎', denuncia: '🚩', punicao: '⚖️', sugestao: '💡', outro: '💬' };
const ST = { aberto: ['Aberto', '#7fa0ff'], andamento: ['Em andamento', '#38f2ff'], aguardando: ['Aguardando você', '#ffb347'], resolvido: ['Resolvido', '#7bd88f'] };
const fdt = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const call = async (p, b) => { try { if (!net.online) { toast('Sem conexão com o servidor. Tente de novo mais tarde.'); return null; } return await net.post('support/' + p, b || {}); } catch (e) { toast(e.message || 'Erro'); return null; } };
const FAQ = [
  ['Perdi minha conta / troquei de celular', 'Na tela de entrada, toque em ENTRAR e use o ID da sua Cyber Account (começa com CA-) e a senha. O progresso volta da nuvem. Anote o ID e a senha assim que criar a conta. Se esqueceu a senha, abra um pedido em "Conta / acesso" com o ID e o nome da conta.'],
  ['Meu progresso sumiu', 'Verifique se você entrou na Cyber Account certa (Configurações → Conta). Jogar como convidado salva só neste aparelho. Se continuar, abra um pedido em "Conta / acesso" informando o que faltou.'],
  ['Comprei e não recebi', 'Abra um pedido em "Compras / gemas" informando o que comprou e o horário aproximado. Não envie dados de cartão ou senhas.'],
  ['Fui punido e acho injusto', 'Abra um pedido em "Punição / apelo" e explique o que aconteceu. Cada caso é revisado pela equipe.'],
  ['Quero denunciar alguém', 'Use o botão de denúncia no perfil do jogador ou, se precisar contar mais detalhes, abra um pedido em "Denúncia / conduta" com o nome do jogador.'],
];

export async function openSupport(tab) {
  root = document.getElementById('supportRoot'); if (!root) return; net = window.caNet;
  if (!net) { root.innerHTML = '<div class="ax-note">Carregando…</div>'; return; }
  if (!root.dataset.bound) { root.dataset.bound = '1'; root.addEventListener('click', onClick); }
  st = { tab: tab || 'list', list: null, cur: null };
  ui = shell(root, { title: 'SUPORTE', sub: 'Fale com a equipe CyberArena', tabs: tabsOf(), active: st.tab, solo: true });
  show(st.tab);
}
const tabsOf = () => [['list', '📨', 'MEUS PEDIDOS', st.list ? st.list.unread : 0], ['new', '✍️', 'NOVO PEDIDO'], ['faq', '❓', 'AJUDA RÁPIDA']];
function drawTabs() { ui.tabs(tabsOf(), st.tab); }
async function show(tab) {
  st.tab = tab; st.cur = null; drawTabs(); ui.scroll();
  if (tab === 'new') return tNew(); if (tab === 'faq') return tFaq(); return tList();
}
function tFaq() {
  ui.body().innerHTML = `<div class="sp-wrap"><h3 class="sp-h">Ajuda rápida</h3>${FAQ.map(([q, a]) => `<details class="sp-faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}<button class="ax-btn" data-a="gonew">NÃO RESOLVEU? ABRIR UM PEDIDO</button></div>`;
}
async function tList() {
  const b = ui.body(); b.innerHTML = '<div class="ax-note">Carregando…</div>';
  const r = await call('list'); if (!r) { b.innerHTML = '<div class="ax-note">Não foi possível carregar. <button class="ax-btn" data-a="retry">TENTAR DE NOVO</button></div>'; return; }
  st.list = r; drawTabs(); st.cats = r.cats;
  b.innerHTML = `<div class="sp-wrap">${r.tickets.length ? r.tickets.map(t => `<button class="sp-t ${t.unread ? 'un' : ''}" data-a="open" data-id="${esc(t.id)}"><span class="sp-ic">${CI[t.cat] || '💬'}</span><span class="sp-m"><b>${esc(t.subject)}</b><small>${esc(t.id)} · ${esc(t.catName)} · há ${ago(t.updated)}</small><small class="sp-last">${esc(t.last)}</small></span><span class="sp-st" style="color:${ST[t.status][1]}">${t.unread ? '● NOVA RESPOSTA<br>' : ''}${esc(ST[t.status][0])}</span></button>`).join('') : '<div class="ax-note">Você ainda não abriu nenhum pedido.</div>'}<button class="ax-btn" data-a="gonew">✍️ NOVO PEDIDO</button><p class="sp-fine">Respondemos pelo próprio jogo. Você vê o aviso aqui no Suporte.</p></div>`;
}
function tNew(pre) {
  const cats = st.cats || { conta: 'Conta / acesso', bug: 'Bug / erro no jogo', compra: 'Compras / gemas', denuncia: 'Denúncia / conduta', punicao: 'Punição / apelo', sugestao: 'Sugestão', outro: 'Outro assunto' };
  ui.body().innerHTML = `<div class="sp-wrap"><h3 class="sp-h">Novo pedido</h3>
   <label class="sp-l">Assunto do pedido<select id="spCat" class="cl-in">${Object.entries(cats).map(([k, v]) => `<option value="${k}" ${pre === k ? 'selected' : ''}>${CI[k] || ''} ${esc(v)}</option>`).join('')}</select></label>
   <label class="sp-l">Título<input id="spSub" class="cl-in" maxlength="80" placeholder="Resumo em uma frase" autocomplete="off"></label>
   <label class="sp-l">O que aconteceu?<textarea id="spTxt" class="cl-in" rows="6" maxlength="1500" placeholder="Conte com detalhes: o que você fez, o que esperava e o que aconteceu. Informe o ID da Cyber Account (CA-...) se o assunto for conta. Nunca envie sua senha."></textarea></label>
   <p class="sp-fine">Enviamos junto, automaticamente, a versão do jogo, o aparelho, seu nível e troféus para agilizar o atendimento.</p>
   <button class="ax-btn" data-a="send">ENVIAR PEDIDO</button></div>`;
}
const ctxInfo = () => { let ver = ''; try { ver = (window.CYBERARENA_VER || (document.querySelector('meta[name="cyberarena-ver"]') || {}).content || ''); } catch (_) { } let cyber = ''; try { cyber = (localStorage.getItem('cyberArenaActiveAccount') || ''); } catch (_) { }
  return { ver, ua: navigator.userAgent, plat: /wv|; Android/.test(navigator.userAgent) ? 'android' : 'web', cyber, lang: navigator.language }; };
async function sendNew() {
  const sub = document.getElementById('spSub').value, txt = document.getElementById('spTxt').value, cat = document.getElementById('spCat').value;
  if (sub.trim().length < 4) return toast('Escreva um título (mínimo 4 letras).'); if (txt.trim().length < 15) return toast('Descreva com mais detalhes (mínimo 15 letras).');
  const r = await call('new', { cat, subject: sub, text: txt, ctx: ctxInfo() }); if (!r) return; toast('Pedido ' + r.id + ' enviado!'); await show('list'); openTicket(r.id);
}
async function openTicket(id) {
  const t = await call('get', { id }); if (!t) return; st.cur = t; const b = ui.body();
  const bub = m => `<div class="sp-b ${m.f}"><small>${m.f === 's' ? esc(m.by || 'Suporte') : 'Você'} · ${fdt(m.t)}</small><div>${esc(m.x)}</div></div>`;
  b.innerHTML = `<div class="sp-wrap"><button class="ax-btn sm" data-a="back2">← MEUS PEDIDOS</button><h3 class="sp-h">${CI[t.cat] || ''} ${esc(t.subject)}</h3><p class="sp-fine">${esc(t.id)} · ${esc(t.catName)} · <b style="color:${ST[t.status][1]}">${esc(ST[t.status][0])}</b></p>
   <div class="sp-chat" id="spChat">${t.msgs.map(bub).join('')}</div>
   ${t.canReply ? `<textarea id="spRep" class="cl-in" rows="3" maxlength="1500" placeholder="${t.status === 'resolvido' ? 'Responder reabre o pedido' : 'Escreva sua resposta'}"></textarea><div class="sp-act"><button class="ax-btn" data-a="reply" data-id="${esc(t.id)}">ENVIAR</button>${t.status !== 'resolvido' ? `<button class="ax-btn alt" data-a="close" data-id="${esc(t.id)}">JÁ RESOLVI</button>` : ''}</div>` : '<p class="sp-fine">Este pedido foi encerrado. Abra um novo se precisar.</p>'}
   ${t.canRate ? `<div class="sp-rate">Como foi o atendimento? ${[1, 2, 3, 4, 5].map(n => `<button data-a="rate" data-id="${esc(t.id)}" data-n="${n}">★${n}</button>`).join('')}</div>` : (t.rated ? `<p class="sp-fine">Obrigado pela avaliação ★${t.rated}</p>` : '')}</div>`;
  const c = document.getElementById('spChat'); if (c) c.scrollTop = c.scrollHeight; st.list = null; if (typeof window.__supBadge === 'function') window.__supBadge(0, true);
}
async function onClick(e) {
  const nb = e.target.closest('[data-ax]');
  if (nb) { if (nb.dataset.ax === 'back') return goBack(root); if (nb.dataset.ax === 'tab') return show(nb.dataset.t); }
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, id = b.dataset.id;
  if (a === 'retry' || a === 'back2') return show('list'); if (a === 'gonew') return show('new'); if (a === 'send') return sendNew(); if (a === 'open') return openTicket(id);
  if (a === 'reply') { const i = document.getElementById('spRep'); if (!i || i.value.trim().length < 2) return toast('Escreva sua mensagem.'); const r = await call('reply', { id, text: i.value }); if (r) { toast('Enviado'); openTicket(id); } return; }
  if (a === 'close') { if (!confirm('Marcar este pedido como resolvido?')) return; const r = await call('close', { id }); if (r) { toast('Pedido encerrado'); openTicket(id); } return; }
  if (a === 'rate') { const r = await call('rate', { id, stars: +b.dataset.n }); if (r) { toast('Obrigado pela avaliação!'); openTicket(id); } return; }
}
