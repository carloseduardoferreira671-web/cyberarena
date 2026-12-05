/* CyberArena · anúncios no lobby (v211): Roleta da loja, bônus do Passe, títulos e chamadas de atenção.
   Depende de ads.js (AdManager), main.js (player, grantReward…) e econ.js (__econ). Toda recompensa só é entregue em onRewarded. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const DAILY_SPINS = 5, DAILY_PASS = 3, LS = 'cyberarena.ads.v1';
  const dayNum = () => Math.floor((Date.now() - 3 * 36e5) / 864e5);
  const dayKey = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  const acct = () => (typeof activeCyberAccountId !== 'undefined' && activeCyberAccountId) || 'guest';
  const remote = () => typeof cyberRemoteMode !== 'undefined' && cyberRemoteMode;
  const remoteOff = () => false;   // (contas online passam a ser atendidas pelo servidor — ver spinRemote)
  const readAll = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (_) { return {}; } };
  function st() { if (!remote()) return stL(); const a = player.ad; return a && a.day === dayKey() ? a : { day: dayKey(), spins: 0, pass: 0 }; }   // conta online: o servidor guarda e confere os limites
  const stL = () => { const a = readAll()[acct()] || {}; return a.day === dayKey() ? a : { day: dayKey(), spins: 0, pass: 0 }; };
  function save(a) { if (remote()) return; const s = readAll(); s[acct()] = a; try { localStorage.setItem(LS, JSON.stringify(s)); } catch (_) { } }
  const spinsLeft = () => Math.max(0, DAILY_SPINS - (st().spins || 0));
  const passLeft = () => Math.max(0, DAILY_PASS - (st().pass || 0));

  /* ---- títulos: só saem na roleta; o título do dia muda, as demais recompensas são sempre as mesmas ---- */
  const T_COMMON = ['Novato Elétrico', 'Faísca da Arena', 'Corredor do Vale', 'Sombra Veloz', 'Punho de Aço', 'Caçador de Bots', 'Estrela Cadente'];
  const T_RARE = ['Lenda do Domo', 'Imparável', 'Rei da Arena', 'Fantasma de Neon', 'Titã do Abismo', 'Supernova', 'Mestre Cyber'];
  const todayCommon = () => T_COMMON[dayNum() % T_COMMON.length], todayRare = () => T_RARE[(dayNum() * 3 + 1) % T_RARE.length];

  /* ---- prêmios da roleta (15 casas; pesos em %; rar: 0 comum · 1 raro · 2 épico · 3 lendário) ---- */
  const svg = (body, a, b) => 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs>' + body + '</svg>');
  const IM = {
    coin: 'assests/ui/coin_logo.svg', gem: 'assests/ui/gem_logo.svg', tok: 'assests/ui/token_logo.svg',
    mini: 'assests/ui/mini_box.png', cyber: 'assests/ui/cyber_box.png', mecha: 'assests/ui/mecha_box.png',
    chr: 'assests/ui/portrait_nexus.jpg',   // trocado em tempo real pelo personagem que ainda falta (chrArt)
    xp: svg('<path d="M50 6l12 28 30 3-23 20 7 30-26-16-26 16 7-30L8 37l30-3z" fill="url(#g)" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>', '#8cf6ff', '#1b9bd8'),
    xp2: svg('<path d="M56 4L20 56h26l-6 40 40-56H54z" fill="url(#g)" stroke="#fff" stroke-opacity=".75" stroke-width="3" stroke-linejoin="round"/>', '#fff08a', '#ff9a14'),
    tp2: svg('<path d="M28 10h44v26c0 16-10 26-22 28-12-2-22-12-22-28z" fill="url(#g)" stroke="#fff" stroke-opacity=".75" stroke-width="3"/><path d="M28 18H12c0 16 6 24 18 26M72 18h16c0 16-6 24-18 26" fill="none" stroke="#ffd23f" stroke-width="6" stroke-linecap="round"/><rect x="42" y="64" width="16" height="14" fill="#ffb020"/><rect x="30" y="78" width="40" height="12" rx="3" fill="url(#g)" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>', '#ffe27a', '#ff9a14'),
    tit: svg('<path d="M50 6l36 14v28c0 24-16 38-36 46C30 86 14 72 14 48V20z" fill="url(#g)" stroke="#fff" stroke-opacity=".75" stroke-width="3"/><path d="M50 26l7 15h16l-13 10 5 16-15-10-15 10 5-16-13-10h16z" fill="#fff" fill-opacity=".92"/>', '#b65bff', '#5a22b8'),
    tit2: svg('<path d="M50 6l36 14v28c0 24-16 38-36 46C30 86 14 72 14 48V20z" fill="url(#g)" stroke="#fff" stroke-opacity=".8" stroke-width="3"/><path d="M26 62l-4-26 18 12 10-20 10 20 18-12-4 26z" fill="#fff" fill-opacity=".95"/><rect x="28" y="64" width="44" height="7" rx="2" fill="#fff" fill-opacity=".95"/>', '#ffd23f', '#e0700a'),
    prem: svg('<rect x="8" y="26" width="84" height="48" rx="8" fill="url(#g)" stroke="#fff" stroke-opacity=".8" stroke-width="3"/><circle cx="8" cy="50" r="9" fill="#0a1226"/><circle cx="92" cy="50" r="9" fill="#0a1226"/><path d="M50 34l5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z" fill="#fff"/>', '#ffd23f', '#ff7a14'),
  };
  const PRIZES = [
    { id: 'c200', im: 'coin', sh: '×200', rar: 0, t: '200 MOEDAS', w: 16, g: () => ({ str: '200 MOEDAS' }) },
    { id: 'c500', im: 'coin', sh: '×500', rar: 1, t: '500 MOEDAS', w: 8, g: () => ({ str: '500 MOEDAS' }) },
    { id: 'g5', im: 'gem', sh: '×5', rar: 2, t: '5 GEMAS', w: 9, g: () => ({ str: '5 GEMAS' }) },
    { id: 'g15', im: 'gem', sh: '×15', rar: 3, t: '15 GEMAS', w: 2.5, g: () => ({ str: '15 GEMAS' }) },
    { id: 'mini3', im: 'mini', sh: '×3', rar: 0, t: '3 MINI CAIXAS', w: 12, g: () => ({ str: '3 MINI CAIXAS' }) },
    { id: 'cyber', im: 'cyber', sh: '×1', rar: 1, t: 'CYBER CAIXA', w: 8, g: () => ({ str: '1 CYBER CAIXA' }) },
    { id: 'mecha', im: 'mecha', sh: '×1', rar: 2, t: 'MECHA CAIXA', w: 3, g: () => ({ str: '1 MECHA CAIXA' }) },
    { id: 'f30', im: 'tok', sh: '×30', rar: 1, t: '30 CYBER FICHAS', w: 9, g: () => ({ str: '30 FICHAS' }) },
    { id: 'cx300', im: 'xp', sh: '300 XP', rar: 1, t: '300 XP DO PERSONAGEM', w: 8, g: () => ({ charXp: 300 }) },
    { id: 'chr', im: 'chr', sh: 'NOVO', rar: 3, t: 'PERSONAGEM NOVO', w: 1.5, g: () => ({ chr: true }) },
    { id: 'xp2', im: 'xp2', sh: '2× XP', rar: 1, t: 'DOBRO DE XP (PRÓXIMA PARTIDA)', w: 6, g: () => ({ boost: 'xp' }) },
    { id: 'tp2', im: 'tp2', sh: '2× 🏆', rar: 2, t: 'DOBRO DE TROFÉUS (PRÓXIMA PARTIDA)', w: 5, g: () => ({ boost: 'tp' }) },
    { id: 'tc', im: 'tit', sh: 'TÍTULO', rar: 2, t: 'TÍTULO', w: 6, g: () => ({ title: todayCommon() }) },
    { id: 'tr', im: 'tit2', sh: '★ RARO', rar: 3, t: 'TÍTULO RARO', w: 2, g: () => ({ title: todayRare() }) },
    { id: 'prem', im: 'prem', sh: '3 DIAS', rar: 3, t: 'PASSE PREMIUM · 3 DIAS', w: .5, g: () => ({ premium: 3 }) },
  ];
  const RC = ['#9fb0c8', '#3aa0ff', '#b05cff', '#ffb020'], RN = ['COMUM', 'RARO', 'ÉPICO', 'LENDÁRIO'];
  const prizeLabel = p => p.id === 'tc' ? 'TÍTULO: ' + todayCommon().toUpperCase() : p.id === 'tr' ? 'TÍTULO RARO: ' + todayRare().toUpperCase() : p.t;
  function pick() {
    const tot = PRIZES.reduce((a, p) => a + p.w, 0), buf = new Uint32Array(1); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(buf) : (buf[0] = Math.random() * 4294967295);
    let x = buf[0] / 4294967296 * tot; for (let i = 0; i < PRIZES.length; i++) { x -= PRIZES[i].w; if (x < 0) return i; } return 0;
  }
  const titles = () => Array.isArray(player.titles) ? player.titles : (player.titles = []);

  /* ---- entrega (só depois do vídeo) ---- */
  function grant(p) {
    const r = p.g(), sub = 'ROLETA';
    if (r.str) {
      const box = grantReward(r.str); saveGame(); renderAll();
      if (box) showChestAcquired(box.type, box.count, sub);
      else { const q = r.str.match(/(\d+)\s*(GEMAS|FICHAS|MOEDAS)/i); if (q) startGenericRewardSequence([{ kind: /GEM/i.test(q[2]) ? 'gems' : /FICH/i.test(q[2]) ? 'tokens' : 'coins', amount: +q[1] }], sub); }
    } else if (r.chr) {
      const un = window.CharOwn ? CharOwn.locked() : [];
      if (!un.length) { const X = window.__econ; if (X && X.addCharXp) X.addCharXp(X.curChar(), 800); saveGame(); renderAll(); showModal('ROLETA', '+800 XP de personagem', 'Você já tem todos os personagens: o prêmio virou XP.'); }
      else { const id = un[Math.floor(Math.random() * un.length)]; CharOwn.grant(id); renderAll(); CharOwn.announce(id); }
    } else if (r.charXp) {
      const X = window.__econ; if (X && X.addCharXp) X.addCharXp(X.curChar(), r.charXp); saveGame(); renderAll();
      showModal('ROLETA', '+' + r.charXp + ' XP de personagem', 'O XP foi para o seu personagem atual.');
    } else if (r.boost) {
      let b = {}; try { b = JSON.parse(localStorage.getItem('cyberarena.adboost') || '{}'); } catch (_) { }
      b[r.boost] = (b[r.boost] || 0) + 1; try { localStorage.setItem('cyberarena.adboost', JSON.stringify(b)); } catch (_) { }
      showModal('ROLETA', r.boost === 'xp' ? 'DOBRO DE XP!' : 'DOBRO DE TROFÉUS!', 'Vale para a sua PRÓXIMA partida (' + (r.boost === 'xp' ? 'XP de conta, passe e personagem' : 'troféus positivos') + ').');
    } else if (r.title) {
      if (titles().includes(r.title)) { player.coins += 150; saveGame(); renderAll(); showModal('ROLETA', 'Título repetido', 'Você já tem "' + r.title + '": +150 moedas de consolo.'); }
      else { titles().push(r.title); if (!player.title) player.title = r.title; saveGame(); renderAll(); showModal('ROLETA', 'NOVO TÍTULO!', '"' + r.title + '" — só dá para ganhar na roleta. Equipe na aba da roleta.'); }
    } else if (r.premium) {
      if (player.premium_pass && !player.premium_until) { player.gems += 10; saveGame(); renderAll(); showModal('ROLETA', 'Você já é Premium', 'Em troca: +10 gemas.'); }
      else { player.premium_pass = true; player.premium_until = Math.max(Date.now(), player.premium_until || 0) + r.premium * 864e5; saveGame(); renderAll(); showModal('ROLETA', 'PASSE PREMIUM GRÁTIS!', 'Trilha Premium liberada por ' + r.premium + ' dias.'); }
    }
  }

  /* ---- UI da roleta ---- */
  let rot = 0, spinning = false, built = false; const IMG = {};
  const chrId = () => { try { return (CharOwn.locked()[0]) || 'atlas'; } catch (_) { return 'nexus'; } };
  const chrArt = () => 'assests/ui/portrait_' + chrId() + '.jpg';
  const loadImgs = () => Promise.all(Object.keys(IM).map(k => new Promise(r => { const i = new Image(); i.onload = i.onerror = () => { IMG[k] = i; r(); }; i.src = k === 'chr' ? chrArt() : IM[k]; })));
  function drawWheel(cv) {
    const S = 760, c = cv.getContext('2d'); cv.width = cv.height = S; const n = PRIZES.length, a = Math.PI * 2 / n, R = S / 2, rin = R * .17, rseg = R * .905;
    c.clearRect(0, 0, S, S);
    // aro externo metálico com LEDs
    let g = c.createRadialGradient(R, R, R * .88, R, R, R); g.addColorStop(0, '#1b2f66'); g.addColorStop(.55, '#3b63c9'); g.addColorStop(1, '#0b1636');
    c.beginPath(); c.arc(R, R, R - 3, 0, 7); c.fillStyle = g; c.fill(); c.lineWidth = 6; c.strokeStyle = '#ffd23f'; c.stroke();
    for (let i = 0; i < n * 2; i++) { const t = -Math.PI / 2 + i * a / 2, x = R + Math.cos(t) * (R * .945), y = R + Math.sin(t) * (R * .945); c.beginPath(); c.arc(x, y, 7, 0, 7); c.fillStyle = i % 2 ? '#fff6c8' : '#2fe6ff'; c.shadowColor = i % 2 ? '#ffd23f' : '#1be5ff'; c.shadowBlur = 14; c.fill(); c.shadowBlur = 0; }
    // casas
    for (let i = 0; i < n; i++) {
      const p = PRIZES[i], t0 = -Math.PI / 2 + i * a - a / 2, t1 = t0 + a, col = RC[p.rar];
      c.beginPath(); c.moveTo(R, R); c.arc(R, R, rseg, t0, t1); c.closePath();
      const mid = t0 + a / 2, gx = c.createLinearGradient(R + Math.cos(mid) * rin, R + Math.sin(mid) * rin, R + Math.cos(mid) * rseg, R + Math.sin(mid) * rseg);
      gx.addColorStop(0, i % 2 ? '#0c1534' : '#10204a'); gx.addColorStop(1, mix(col, i % 2 ? '#0c1534' : '#10204a', .38)); c.fillStyle = gx; c.fill();
      c.lineWidth = 3; c.strokeStyle = 'rgba(120,170,255,.45)'; c.stroke();
      c.beginPath(); c.arc(R, R, rseg - 7, t0 + .035, t1 - .035); c.lineWidth = 9; c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 12; c.stroke(); c.shadowBlur = 0;   // faixa de raridade
      c.save(); c.translate(R, R); c.rotate(mid + Math.PI / 2);
      const im = IMG[p.im], isz = R * .28, iy = -R * .73;
      if (im && im.width) { if (p.im === 'chr') { c.save(); c.beginPath(); c.arc(0, iy + isz * .35, isz * .5, 0, 7); c.clip(); c.drawImage(im, -isz * .52, iy - isz * .15, isz * 1.04, isz * 1.04); c.restore(); c.beginPath(); c.arc(0, iy + isz * .35, isz * .5, 0, 7); c.lineWidth = 4; c.strokeStyle = col; c.stroke(); } else c.drawImage(im, -isz / 2, iy - isz * .15, isz, isz); }
      c.font = '900 ' + Math.round(R * .098) + 'px BigShoulders,"Arial Narrow",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 5; c.strokeStyle = 'rgba(2,6,20,.9)'; c.fillStyle = '#fff'; c.save(); c.translate(0, -R * .47); c.rotate(-Math.PI / 2); c.strokeText(p.sh, 0, 0); c.fillText(p.sh, 0, 0); c.restore();
      c.restore();
    }
    // miolo
    g = c.createRadialGradient(R, R, 0, R, R, rin * 1.5); g.addColorStop(0, '#16306b'); g.addColorStop(1, '#070d24'); c.beginPath(); c.arc(R, R, rin * 1.35, 0, 7); c.fillStyle = g; c.fill(); c.lineWidth = 7; c.strokeStyle = '#1be5ff'; c.shadowColor = '#1be5ff'; c.shadowBlur = 18; c.stroke(); c.shadowBlur = 0;
  }
  function mix(a, b, k) { const h = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)); const A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v * k + B[i] * (1 - k)).toString(16).padStart(2, '0')).join(''); }
  const oddsHtml = () => { const t = PRIZES.reduce((x, p) => x + p.w, 0), r = [0, 0, 0, 0]; PRIZES.forEach(p => r[p.rar] += p.w); return r.map((v, i) => '<span style="--rc:' + RC[i] + '"><b>' + Math.round(v / t * 100) + '%</b>' + RN[i].slice(0, 3) + '</span>').join(''); };
  function build() {
    const track = $('shopTrack'); if (!track || built) return; built = true;
    const sec = document.createElement('section'); sec.className = 'shop-page shop-page-wheel';
    sec.innerHTML = '<div class="shop-page-title"><h2>ROLETA</h2><small>Assista a um anúncio e gire · ' + DAILY_SPINS + ' por dia</small></div>' +
      '<div class="wh2"><div class="wh2-wheel"><i class="wh2-pin"></i><canvas id="whCv"></canvas><div class="wh2-hub"><b>GIRAR</b></div></div>' +
      '<div class="wh2-card"><div class="wh2-head"><i class="bx-tag">GRÁTIS · ANÚNCIO</i><span id="whMeta"></span></div><div class="wh2-pips" id="whPips"></div>' +
      '<div class="wh2-odds" id="whOdds"></div>' +
      '<button class="bx-go" id="whBtn"><img src="assests/ui/token_logo.svg" alt="" style="display:none">▶ GIRAR GRÁTIS</button><small class="wh2-note">O prêmio só é entregue depois do vídeo.</small></div></div>' +
      '<div class="wh2-sub">PRÊMIOS DA ROLETA</div><div class="wh2-prizes" id="whPrizes"></div><div class="wh2-sub">MEUS TÍTULOS</div><div class="wh2-titles" id="whTitles"></div>';
    if (!document.getElementById('i-wheel')) { const sv = document.createElement('div'); sv.style.display = 'none'; sv.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="i-wheel" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 3v6.8M12 14.2V21M3 12h6.8M14.2 12H21M5.6 5.6l4.8 4.8M13.6 13.6l4.8 4.8M18.4 5.6l-4.8 4.8M10.4 13.6l-4.8 4.8" stroke="currentColor" stroke-width="1.4" fill="none"/></symbol></svg>'; document.body.appendChild(sv); }
    const side = document.querySelector('#shop .shop-sidebar');
    if (side && !side.querySelector('.ad-side')) { const sb = document.createElement('button'); sb.className = 'ad-side'; sb.setAttribute('onclick', 'setShopPage(3)'); sb.innerHTML = '<span><svg class="ic"><use href="#i-wheel"/></svg></span>ROLETA'; side.appendChild(sb); }
    track.appendChild(sec); SHOP_PAGE_COUNT = 4; try { updateShopRange(); } catch (_) { }
    $('whBtn').onclick = spin; const hub = sec.querySelector('.wh2-hub'); if (hub) hub.onclick = spin; setTimeout(badges, 0); loadImgs().then(() => drawWheel($('whCv'))); (document.fonts && document.fonts.ready || Promise.resolve()).then(() => { try { drawWheel($('whCv')); } catch (_) { } }); refreshWheel();
  }
  function refreshWheel() {
    if (!built) return; const left = spinsLeft(), b = $('whBtn');
    $('whPips').innerHTML = Array.from({ length: DAILY_SPINS }, (_, i) => '<i class="' + (i < left ? 'on' : '') + '"></i>').join('');
    $('whMeta').textContent = remoteOff() ? 'Indisponível' : left + '/' + DAILY_SPINS + ' hoje';
    b.disabled = spinning || left <= 0 || remoteOff(); b.classList.toggle('poor', left <= 0);
    b.lastChild.textContent = spinning ? 'GIRANDO…' : left > 0 ? '▶ GIRAR GRÁTIS' : 'VOLTE AMANHÃ';
    $('whOdds').innerHTML = oddsHtml();
    $('whPrizes').innerHTML = PRIZES.map(p => '<div class="wh2-p" style="--rc:' + RC[p.rar] + '"><div class="wh2-pi"><img src="' + (p.im === 'chr' ? chrArt() : IM[p.im]) + '" alt=""></div><b>' + prizeLabel(p) + '</b><em>' + RN[p.rar] + '</em></div>').join('');
    const T = titles(); $('whTitles').innerHTML = T.length ? T.map(t => '<button class="' + (player.title === t ? 'eq' : '') + '" data-t="' + t.replace(/"/g, '') + '">' + (player.title === t ? '✔ ' : '') + t + '</button>').join('') : '<small>Nenhum ainda. Gire a roleta!</small>';
    $('whTitles').querySelectorAll('button').forEach(x => x.onclick = () => { const t = player.title === x.dataset.t ? '' : x.dataset.t; if (remote()) { remoteCommand('set_title', { title: t }).catch(e => showModal('TÍTULOS', 'Não foi possível equipar', remoteErrorMessage(e))); return; } player.title = t; saveGame(); renderAll(); });
  }
  async function adTicket(placement) {   // código único do anúncio (conta online): o servidor só entrega o prêmio com ele
    try { return await cyberApi('/ads/nonce', { method: 'POST', body: JSON.stringify({ placement }) }); } catch (e) { return null; }
  }
  async function spin() {
    if (spinning || spinsLeft() <= 0 || remoteOff() || !window.AdManager) return;
    spinning = true; refreshWheel();
    let tk = null;
    if (remote()) { tk = await adTicket('spin'); if (!tk) { spinning = false; refreshWheel(); showModal('ROLETA', 'Sem conexão', 'Não consegui falar com o servidor. Verifique a internet e tente de novo.'); return; } }
    AdManager.show('spin', {
      ssv: tk ? { userId: tk.userId, customData: tk.nonce } : null,
      onRewarded: async () => {
        if (tk) {   // servidor sorteia, confere limite diário e entrega
          try {
            const r = await remoteCommand('ad_spin', { nonce: tk.nonce }), i = Math.max(0, PRIZES.findIndex(p => p.id === r.prize));
            animateTo(i); setTimeout(() => { try { grantRemote(PRIZES[i], r); } catch (e) { console.warn('roleta', e); } spinning = false; refreshWheel(); badges(); }, 5300);
          } catch (e) { spinning = false; refreshWheel(); showModal('ROLETA', 'Não foi possível entregar', remoteErrorMessage(e, 'Tente girar de novo.')); }
          return;
        }
        const a = st(); a.spins = (a.spins || 0) + 1; save(a);            // gasta o giro e sorteia só aqui, depois do vídeo
        const i = pick(); animateTo(i); grantNow(PRIZES[i]);
      },
      onFailed: () => { spinning = false; refreshWheel(); }
    });
  }
  function grantRemote(p, r) {   // o servidor já creditou tudo; aqui só mostramos o prêmio
    const sub = 'ROLETA', X = window.__econ;
    if (r.character) { try { CharOwn.announce(r.character); window.cyberRenderChars && window.cyberRenderChars(); } catch (_) { } return; }
    if (r.charXp) { try { X && X.addCharXp && X.addCharXp(X.curChar(), r.charXp); } catch (_) { } showModal(sub, '+' + r.charXp + ' XP de personagem', r.converted ? 'Você já tem todos os personagens: o prêmio virou XP.' : 'O XP foi para o seu personagem atual.'); return; }
    if (r.boost) { showModal(sub, r.boost === 'xp' ? 'DOBRO DE XP!' : 'DOBRO DE TROFÉUS!', 'Vale para a sua PRÓXIMA partida.'); return; }
    if (r.title) { showModal(sub, r.duplicate ? 'Título repetido' : 'NOVO TÍTULO!', r.duplicate ? 'Você já tem "' + r.title + '": +150 moedas de consolo.' : '"' + r.title + '" — só dá para ganhar na roleta. Equipe na aba da roleta.'); return; }
    if (p.id === 'prem') { showModal(sub, r.converted ? 'Você já é Premium' : 'PASSE PREMIUM GRÁTIS!', r.converted ? 'Em troca: +10 gemas.' : 'Trilha Premium liberada por 3 dias.'); return; }
    const str = (p.g().str || ''), box = typeof grantRewardLocalVisual === 'function' ? grantRewardLocalVisual(str) : null;
    if (box) showChestAcquired(box.type, box.count, sub);
    else { const q = str.match(/(\d+)\s*(GEMAS|FICHAS|MOEDAS)/i); if (q) startGenericRewardSequence([{ kind: /GEM/i.test(q[2]) ? 'gems' : /FICH/i.test(q[2]) ? 'tokens' : 'coins', amount: +q[1] }], sub); }
  }
  function animateTo(i) {
    const n = PRIZES.length, deg = 360 / n, jitter = (Math.random() - .5) * deg * .6;
    rot += 360 * 6 + ((360 - (i * deg + jitter)) - (rot % 360) + 360) % 360;
    const cv = $('whCv'); if (cv) cv.style.transform = 'rotate(' + rot + 'deg)';
  }
  function grantNow(prize) {   // o prêmio é gravado na hora (não se perde se fechar o app); a tela de prêmio aparece quando a roda para
    const apply = () => { try { grant(prize); } catch (e) { console.warn('roleta', e); } spinning = false; refreshWheel(); badges(); };
    setTimeout(apply, 5300);
  }

  /* ---- bônus do Passe: assistir anúncio = avançar 1 patamar ---- */
  function passBtn() {
    const host = document.querySelector('#pass .pass-progress'); if (!host) return;
    let b = $('passAdBtn'); if (!b) { b = document.createElement('button'); b.id = 'passAdBtn'; b.className = 'pass-adbtn bx-go'; host.insertAdjacentElement('afterend', b); b.onclick = passAd; }
    const left = passLeft(), full = typeof PASS_LEVELS !== 'undefined' && player.pass_level >= PASS_LEVELS;
    b.disabled = left <= 0 || full;
    b.textContent = full ? 'PASSE NO MÁXIMO' : left > 0 ? '▶ AVANÇAR 1 PATAMAR · ANÚNCIO  (' + left + '/' + DAILY_PASS + ')' : 'VOLTE AMANHÃ';
  }
  async function passAd() {
    if (passLeft() <= 0 || !window.AdManager || (typeof PASS_LEVELS !== 'undefined' && player.pass_level >= PASS_LEVELS)) return;
    let tk = null;
    if (remote()) { tk = await adTicket('pass'); if (!tk) { showModal('CYBER PASS', 'Sem conexão', 'Não consegui falar com o servidor. Tente de novo.'); return; } }
    AdManager.show('pass', {
      ssv: tk ? { userId: tk.userId, customData: tk.nonce } : null,
      onRewarded: async () => {
        if (tk) { try { const r = await remoteCommand('ad_pass', { nonce: tk.nonce }); showModal('CYBER PASS', 'Patamar avançado!', 'Você chegou ao patamar ' + r.level + '. Colete as recompensas!'); } catch (e) { showModal('CYBER PASS', 'Não foi possível avançar', remoteErrorMessage(e)); } return; }
        const a = st(); a.pass = (a.pass || 0) + 1; save(a);
        if (player.pass_level < PASS_LEVELS) { player.pass_xp = 0; player.pass_level++; }
        saveGame(); renderAll(); showModal('CYBER PASS', 'Patamar avançado!', 'Você chegou ao patamar ' + player.pass_level + '. Colete as recompensas!');
      }
    });
  }

  /* ---- chamadas de atenção ---- */
  function badges() {
    const n = spinsLeft();
    const dot = (b, on, txt) => {   // bolinha vermelha estática (igual às do resto do jogo): sem balançar nem pulsar
      let d = b.querySelector(':scope > .ad-dot');
      if (on) { if (!d) { d = document.createElement('i'); d.className = 'ad-dot'; d.setAttribute('translate', 'no'); b.style.setProperty('position', 'relative', 'important'); b.appendChild(d); } d.textContent = txt; }
      else if (d) d.remove();
    };
    document.querySelectorAll('button[onclick*="openScreen(\'shop\')"]').forEach(b => dot(b, n > 0, '!'));
    const sb = document.querySelector('.shop-sidebar .ad-side'); if (sb) dot(sb, n > 0, n);
    const old = $('adPill'); if (old) old.remove(); const oc = $('shopAdChip'); if (oc) oc.remove();
    passBtn();
  }
  function titleChip() {
    document.querySelectorAll('#playerName,#playerName2').forEach(el => {
      let c = el.nextElementSibling; const ok = c && c.classList && c.classList.contains('ad-title');
      if (player.title) { if (!ok) { c = document.createElement('span'); c.className = 'ad-title'; el.insertAdjacentElement('afterend', c); } c.textContent = player.title.toUpperCase(); }
      else if (ok) c.remove();
    });
  }
  function expire() { try { if (!remote() && player.premium_until && Date.now() > player.premium_until) { player.premium_pass = false; player.premium_until = 0; saveGame(); } } catch (_) { } }

  function syncBoost() {   // conta online: o saldo de bônus é o do servidor
    if (!remote() || !player || !player.boost) return;
    try { localStorage.setItem('cyberarena.adboost', JSON.stringify({ xp: player.boost.xp || 0, tp: player.boost.tp || 0 })); } catch (_) { }
  }
  window.__adUsed = k => { if (remote()) remoteCommand('use_boost', { kind: k }).catch(() => { }); };   // gastou o bônus na partida: avisa o servidor

  const _ra = window.renderAll;
  window.renderAll = function () { expire(); syncBoost(); const r = _ra.apply(this, arguments); try { build(); refreshWheel(); passBtn(); badges(); titleChip(); } catch (e) { } return r; };
  setInterval(() => { try { badges(); } catch (_) { } }, 1500);
  setTimeout(() => { try { build(); badges(); passBtn(); } catch (_) { } }, 800);
  window.ADS_UI = { PRIZES, spinsLeft, passLeft, titles: () => titles() };
})();
