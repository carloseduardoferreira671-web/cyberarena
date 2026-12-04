/* CyberArena · personagens liberados (v212)
   Só o CYBER vem liberado. NEXUS e ATLAS abrem: (a) com gemas, (b) ao chegar no nível de conta indicado, (c) em caixas (raro; mais chance na lendária) ou (d) na roleta.
   O que foi liberado fica guardado POR CONTA (chave 'cyberarena.own.v1', mesmo esquema do progresso dos personagens). */
(function () {
  'use strict';
  const REQ = { nexus: { gems: 120, lvl: 6, name: 'NEXUS' }, atlas: { gems: 250, lvl: 12, name: 'ATLAS' } };
  const KEY = 'cyberarena.own.v1', ALL = ['cyber', 'nexus', 'atlas'];
  const remote = () => { try { return typeof cyberRemoteMode !== 'undefined' && cyberRemoteMode; } catch (_) { return false; } };
  const slot = () => { try { window.__ensureSlot && window.__ensureSlot(); } catch (_) { } };
  const read = () => { slot(); try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const write = o => { slot(); try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (_) { } };
  function grant(id) { if (!REQ[id] || remote()) return false; const o = read(); if (o[id]) return false; o[id] = Date.now(); write(o); refresh(); return true; }
  function has(id) {
    if (id === 'cyber' || !REQ[id]) return true;
    if (remote()) { try { return (Array.isArray(player.own) && player.own.includes(id)) || player.level >= REQ[id].lvl; } catch (_) { return false; } }   // conta online: o servidor é quem guarda
    const o = read(); if (o[id]) return true;
    try { const c = (JSON.parse(localStorage.getItem('cyberarena.chars.v1') || '{}') || {})[id]; if (c && (c.lvl > 1 || c.xp > 0)) { o[id] = 1; write(o); return true; } } catch (_) { }   // quem já evoluiu o personagem antes desta atualização continua com ele
    try { if (typeof player !== 'undefined' && player && player.level >= REQ[id].lvl) { o[id] = 2; write(o); return true; } } catch (_) { }   // liberado por progressão
    return false;
  }
  const locked = () => ['nexus', 'atlas'].filter(c => !has(c));
  function sanitize() {
    try {
      const id = JSON.parse(localStorage.getItem('cyberarena.identity') || '{}');
      if (!ALL.includes(id.char) || !has(id.char)) { id.char = 'cyber'; localStorage.setItem('cyberarena.identity', JSON.stringify(id)); }
    } catch (_) { }
  }
  function refresh() { try { sanitize(); window.cyberRenderChars && window.cyberRenderChars(); renderAll(); } catch (_) { } }
  function box(html) {
    let o = document.getElementById('ownPanel'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'ownPanel'; o.setAttribute('translate', 'no'); o.innerHTML = '<div class="own-card">' + html + '</div>'; document.body.appendChild(o);
    o.onclick = e => { if (e.target === o) o.remove(); }; return o;
  }
  function offer(id) {
    const r = REQ[id]; if (!r) return;
    let lv = 1, gems = 0; try { lv = player.level; gems = player.gems; } catch (_) { }
    const o = box('<small>PERSONAGEM BLOQUEADO</small><h2>' + r.name + '</h2><p>Desbloqueie com <b>' + r.gems + ' gemas</b>, ou chegue ao <b>nível de conta ' + r.lvl + '</b> (você está no ' + lv + '). Ele também pode vir em <b>caixas</b> (raro, mais chance nas lendárias) e na <b>roleta</b>.</p>' +
      '<button id="ownBuy" class="own-go"' + (gems < r.gems ? ' disabled' : '') + '>DESBLOQUEAR · ' + r.gems + ' 💎</button><small>Você tem ' + gems + ' gemas</small><button id="ownX" class="own-x">FECHAR</button>');
    o.querySelector('#ownX').onclick = () => o.remove();
    o.querySelector('#ownBuy').onclick = () => {
      if (remote()) { remoteCommand('unlock_character', { id }).then(() => { o.remove(); try { window.cyberRenderChars && window.cyberRenderChars(); window.cyberSetChar && window.cyberSetChar(id); } catch (_) { } announce(id, true); }).catch(e => { try { showModal('PERSONAGEM', 'Não foi possível desbloquear', remoteErrorMessage(e)); } catch (_) { } }); return; }
      if (player.gems < r.gems) return; player.gems -= r.gems; saveGame(); grant(id); o.remove();
      try { window.cyberSetChar && window.cyberSetChar(id); } catch (_) { } announce(id, true);
    };
  }
  function announce(id, bought) {
    const r = REQ[id]; if (!r) return;
    try { showModal('NOVO PERSONAGEM!', r.name + ' liberado!', bought ? 'Você já pode usar ' + r.name + ' na tela PERSONAGEM. Evolua-o para liberar os poderes.' : r.name + ' agora é seu! Escolha na tela PERSONAGEM e evolua para liberar os poderes.'); } catch (_) { }
  }
  window.CharOwn = { REQ, has, grant, locked, offer, announce, sanitize };
  setTimeout(() => { try { sanitize(); } catch (_) { } }, 600);
})();
