/* CyberArena · AdManager (v211)
 * Sistema central de anúncios com recompensa (AdMob via Capacitor / FreeWebToAPK).
 *
 *  COMO CONFIGURAR (só aqui, no topo do arquivo):
 *   1) Troque os IDs 'ca-app-pub-XXXX…' da tabela PROD_IDS pelos blocos reais criados no painel do AdMob.
 *   2) Quando for publicar de verdade, deixe USE_TEST_IDS = false e ALLOW_SIMULATED = false.
 *      (ALLOW_SIMULATED = true faz o navegador/APK sem plugin "assistir" um anúncio de mentira e liberar a recompensa: serve só para testar.)
 *
 *  USO:
 *   AdManager.show('revive', { onRewarded(){…}, onClosed(rewarded){…}, onFailed(motivo){…} })  → Promise<{rewarded, reason}>
 *   AdManager.available('spin')  → true/false
 *
 *  REGRAS GARANTIDAS AQUI:
 *   - ao abrir o anúncio o jogo PAUSA (todo requestAnimationFrame fica retido) e TODO o áudio é silenciado; volta só quando o anúncio fecha;
 *   - a recompensa só é entregue no callback de recompensa concluída (onRewarded), nunca ao abrir ou ao fechar antes da hora.
 */
(function () {
  'use strict';
  if (window.AdManager) return;

  /* ============ CONFIGURAÇÃO (troque aqui) ============ */
  const DEV = (() => { try { return /[?&]adtest=1/.test(location.search) || localStorage.getItem('cyberarena.adtest') === '1'; } catch (_) { return false; } })();   // modo de teste: abra o jogo com ?adtest=1 (fica lembrado) ou rode localStorage.setItem('cyberarena.adtest','1')
  const USE_TEST_IDS = DEV;           // produção: IDs reais abaixo. Em modo de teste (?adtest=1) usa os IDs de teste do Google.
  const ALLOW_SIMULATED = DEV;        // produção: sem plugin/AdMob NÃO há anúncio (nem prêmio). Em modo de teste simula o vídeo.
  const OWN_CONSENT = false;          // false = o jogo NÃO mostra a própria janela de consentimento (GDPR/UMP); quem mostra é o SDK nativo do FreeWebToAPK. true = volta a mostrar a do jogo.
  const SIM_SECONDS = 5;              // duração do vídeo simulado
  const PROD_IDS = {                  // IDs reais de bloco de anúncio (Rewarded) do AdMob
    revive: 'ca-app-pub-3837700841912932/3342072414',    // Reviver ao morrer
    pass: 'ca-app-pub-3837700841912932/8758497738',      // Bônus do Passe (avançar patamar)
    spin: 'ca-app-pub-3837700841912932/4080439013',      // Roleta da loja
    double: 'ca-app-pub-3837700841912932/6316167220',    // Fim da partida: dobrar TROFÉUS (e XP)
    doubleXp: 'ca-app-pub-3837700841912932/7517568255',  // Fim da partida sem troféus a dobrar: dobrar XP e recompensas
  };
  const TEST_REWARDED = 'ca-app-pub-3940256099942544/5224354917';   // ID de teste público do Google (vídeo com recompensa)
  /* ===================================================== */

  const idOf = k => (USE_TEST_IDS || /X{6}/.test(PROD_IDS[k] || '') ? TEST_REWARDED : PROD_IDS[k]);

  /* ---------- pausa: retém requestAnimationFrame e silencia áudio (por janela) ---------- */
  let paused = false;
  const rafO = window.requestAnimationFrame.bind(window), cafO = window.cancelAnimationFrame.bind(window);
  let held = [], hid = 0;
  window.requestAnimationFrame = cb => { if (!paused) return rafO(cb); const id = --hid; held.push([id, cb]); return id; };
  window.cancelAnimationFrame = id => { if (id < 0) held = held.filter(x => x[0] !== id); else cafO(id); };

  const ctxs = new Set(), wasRunning = new Set(), medias = new Map();
  try {
    for (const name of ['AudioContext', 'webkitAudioContext']) {
      const O = window[name]; if (!O) continue;
      const W = function (...a) { const c = new O(...a); ctxs.add(c); if (paused) try { c.suspend(); } catch (_) { } return c; };
      W.prototype = O.prototype; window[name] = W;
    }
    const AP = (window.BaseAudioContext || window.AudioContext || {}).prototype;
    if (AP && AP.resume) { const r = AP.resume; AP.resume = function () { if (paused) return Promise.resolve(); return r.apply(this, arguments); }; }
    const MP = HTMLMediaElement.prototype, pl = MP.play;
    MP.play = function () { if (!medias.has(this)) medias.set(this, null); if (paused) { try { this.muted = true; } catch (_) { } } return pl.apply(this, arguments); };
  } catch (_) { }

  function setPaused(on) {
    on = !!on; if (on === paused) return; paused = on;
    if (on) {
      ctxs.forEach(c => { try { if (c.state === 'running') { wasRunning.add(c); c.suspend(); } } catch (_) { } });
      document.querySelectorAll('audio,video').forEach(m => { if (!medias.has(m)) medias.set(m, null); });
      medias.forEach((_, m) => { try { medias.set(m, !!m.muted); m.muted = true; } catch (_) { } });
    } else {
      medias.forEach((was, m) => { try { if (was !== null) m.muted = was; medias.set(m, null); } catch (_) { } });
      ctxs.forEach(c => { try { if (wasRunning.has(c)) c.resume(); } catch (_) { } }); wasRunning.clear();
      const h = held; held = []; h.forEach(([, cb]) => rafO(cb));
    }
    (on ? AM.onPauseCbs : AM.onResumeCbs).forEach(f => { try { f(); } catch (_) { } });
  }
  function windows() {   // esta janela + a de cima + iframes (mesma origem): o lobby e o jogo rodam em janelas separadas
    const out = new Set([window]);
    try { if (window.parent) out.add(window.parent); } catch (_) { }
    try { if (window.top) out.add(window.top); } catch (_) { }
    try { document.querySelectorAll('iframe').forEach(f => { if (f.contentWindow) out.add(f.contentWindow); }); } catch (_) { }
    try { for (const w of [...out]) w.document.querySelectorAll('iframe').forEach(f => { if (f.contentWindow) out.add(f.contentWindow); }); } catch (_) { }
    return [...out];
  }
  function pauseAll(on) { windows().forEach(w => { try { if (w.AdManager && w.AdManager._pause) w.AdManager._pause(on); } catch (_) { } }); }

  /* ---------- ponte nativa ---------- */
  function native() {
    for (const get of [() => window.Capacitor, () => window.parent && window.parent.Capacitor, () => window.top && window.top.Capacitor]) {
      try { const c = get(); const p = c && c.Plugins && c.Plugins.AdMob; if (p) return p; } catch (_) { }
    }
    return null;
  }
  function appMintBridge() {   // ponte nativa do FreeWebToAPK: MINHA PÁGINA (API APPMINTADS)
    for (const get of [() => window.AppMintAds, () => window.parent && window.parent.AppMintAds]) {
      try { const b = get(); if (b) return b; } catch (_) { }
    }
    return null;
  }
  function bridge() {   // AppMintAds tem prioridade; mantém compatibilidade com AndroidAds
    const appMint = appMintBridge();
    if (appMint) return appMint;
    for (const get of [() => window.AndroidAds, () => window.parent && window.parent.AndroidAds]) { try { const b = get(); if (b && typeof b.showRewarded === 'function') return b; } catch (_) { } }
    return null;
  }
  /* Espera até 4 s desde a abertura do jogo antes do PRIMEIRO pedido de anúncio: dá tempo de o SDK nativo (FreeWebToAPK / UMP) mostrar a janela do GDPR
     antes de qualquer anúncio ser solicitado. Depois do primeiro pedido não espera mais nada. */
  const BOOT_MS = Date.now(); let firstAdAsked = false;
  async function firstAdGate() { if (firstAdAsked) return; firstAdAsked = true; const w = 4000 - (Date.now() - BOOT_MS); if (w > 0) await new Promise(r => setTimeout(r, w)); }
  let inited = null;
  /* ---------- consentimento GDPR/UMP (obrigatório na Europa / Samsung Galaxy Store) ----------
     Roda UMA vez, ANTES de inicializar o AdMob e de carregar o primeiro anúncio. Fora da UE o formulário nem aparece (status NOT_REQUIRED).
     Se o formulário falhar ou o plugin não tiver UMP, o jogo segue (o AdMob simplesmente não serve anúncio personalizado sem consentimento). */
  let consentP = null, consentInfo = null;
  function ensureConsent(p) {
    if (consentP) return consentP;
    if (!OWN_CONSENT) { consentP = Promise.resolve(null); return consentP; }   // janela do jogo desligada
    consentP = (async () => {
      try {
        if (typeof p.requestConsentInfo !== 'function') return null;
        let info = await p.requestConsentInfo(DEV ? { debugGeography: 1, testDeviceIdentifiers: [] } : {});   // debugGeography 1 = simula UE só em modo de teste (?adtest=1)
        consentInfo = info;
        if (info && info.isConsentFormAvailable && info.status === 'REQUIRED' && typeof p.showConsentForm === 'function') {
          info = await p.showConsentForm(); consentInfo = info;
        }
        return info;
      } catch (_) { return null; }
    })();
    return consentP;
  }
  function initNative(p) {
    if (!inited) inited = ensureConsent(p).then(() => p.initialize ? p.initialize({ initializeForTesting: USE_TEST_IDS }) : null).catch(() => { });
    return inited;
  }

  function showNative(p, placement, ssv) {
    return new Promise(async resolve => {
      let rewarded = false, done = false; const subs = [];
      const fin = (reason) => { if (done) return; done = true; subs.forEach(s => { try { s.remove && s.remove(); } catch (_) { } }); clearTimeout(guard); resolve({ rewarded, reason: reason || (rewarded ? 'ok' : 'closed') }); };
      const on = (ev, fn) => { try { const s = p.addListener(ev, fn); if (s && s.then) s.then(x => subs.push(x)); else if (s) subs.push(s); } catch (_) { } };
      const guard = setTimeout(() => fin('timeout'), 180000);
      on('onRewardedVideoAdReward', () => { rewarded = true; });
      on('onRewardedVideoAdDismissed', () => setTimeout(() => fin(), 50));
      on('onRewardedVideoAdFailedToLoad', e => fin('load_failed'));
      on('onRewardedVideoAdFailedToShow', e => fin('show_failed'));
      try {
        await initNative(p);
        await p.prepareRewardVideoAd(ssv ? { adId: idOf(placement), ssv: { userId: String(ssv.userId || ''), customData: String(ssv.customData || '') }, userId: String(ssv.userId || ''), customData: String(ssv.customData || '') } : { adId: idOf(placement) });   // SSV: o Google devolve esse código ao servidor do jogo
        const r = await p.showRewardVideoAd();
        if (r && (r.amount != null || r.type)) rewarded = true;   // versões novas do plugin devolvem o prêmio aqui
        // o fechamento chega pelo evento "Dismissed"; se o plugin não emitir, encerra logo após o retorno
        setTimeout(() => fin(), 1500);
      } catch (e) { fin('error'); }
    });
  }
  function showBridge(b, placement, ssv) {
    return new Promise(resolve => {
      let rewarded = false, done = false;
      const fin = r => { if (done) return; done = true; clearTimeout(g); try { delete window.__adReward; delete window.__adClosed; delete window.__adFail; } catch (_) { } resolve({ rewarded, reason: r || (rewarded ? 'ok' : 'closed') }); };
      const g = setTimeout(() => fin('timeout'), 180000);
      window.__adReward = () => { rewarded = true; }; window.__adClosed = () => setTimeout(() => fin(), 50); window.__adFail = () => fin('failed');
      try {
        if (!window.__bridgeConsent) { window.__bridgeConsent = 1; if (OWN_CONSENT && typeof b.requestConsent === 'function') b.requestConsent(); }
        if (b === appMintBridge()) {
          // A API AppMintAds pode chamar os callbacks globais ou receber callbacks diretamente.
          const callbacks = {
            onRewarded: () => { rewarded = true; },
            onClosed: () => setTimeout(() => fin(), 50),
            onFailed: () => fin('failed')
          };
          if (typeof b.showRewarded === 'function') b.showRewarded(idOf(placement), callbacks);
          else if (typeof b.showRewardedAd === 'function') b.showRewardedAd(idOf(placement), callbacks);
          else if (typeof b.show === 'function') b.show(idOf(placement), callbacks);
          else fin('error');
        } else {
          b.showRewarded(idOf(placement), ssv ? String(ssv.userId || '') : '', ssv ? String(ssv.customData || '') : '');
        }
      } catch (_) { fin('error'); }
    });
  }

  /* ---------- anúncio simulado (navegador / teste) ---------- */
  function showSim(placement) {
    return new Promise(resolve => {
      const names = { revive: 'REVIVER', spin: 'ROLETA', pass: 'BÔNUS DO PASSE', double: 'DOBRAR RECOMPENSAS' };
      const o = document.createElement('div'); o.setAttribute('translate', 'no'); o.id = 'adSim';
      o.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:#05070d;color:#dbe8ff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font:700 15px system-ui,sans-serif;text-align:center;padding:16px;touch-action:none';
      o.innerHTML = '<div style="font-size:11px;letter-spacing:.2em;color:#7fa0d0">ANÚNCIO DE TESTE · ' + (names[placement] || placement) + '</div><div style="width:min(80vw,420px);aspect-ratio:16/9;border-radius:14px;background:linear-gradient(135deg,#17305e,#5a1c7a,#0d4a5a);display:flex;align-items:center;justify-content:center;font-size:44px">▶</div><div id="adSimT" style="font-size:20px">Assistindo… ' + SIM_SECONDS + 's</div><button id="adSimX" style="padding:10px 22px;border-radius:12px;border:1px solid #567;background:#122;color:#9bb;font:700 14px system-ui">Fechar (sem recompensa)</button>';
      document.body.appendChild(o);
      let left = SIM_SECONDS, rewarded = false;
      const t = o.querySelector('#adSimT'), x = o.querySelector('#adSimX');
      const iv = setInterval(() => {
        left--; if (left > 0) { t.textContent = 'Assistindo… ' + left + 's'; return; }
        clearInterval(iv); rewarded = true; t.textContent = '✔ Recompensa liberada'; x.textContent = 'FECHAR ✕'; x.style.cssText += ';background:#1a7a4a;color:#fff;border-color:#3c9';
      }, 1000);
      x.onclick = () => { clearInterval(iv); o.remove(); resolve({ rewarded, reason: rewarded ? 'ok' : 'closed' }); };
    });
  }

  /* ---------- API ---------- */
  let busy = false;
  function notice(r) { try { const f = window.showModal || (window.parent && window.parent.showModal); if (f) f('ANÚNCIO', 'Anúncio indisponível', 'Não foi possível carregar o vídeo agora. Verifique a internet e tente de novo daqui a pouco.'); } catch (_) { } }
  const AM = window.AdManager = {
    IDS: PROD_IDS, TEST: USE_TEST_IDS, onPauseCbs: [], onResumeCbs: [],
    _pause: setPaused, isPaused: () => paused, isBusy: () => busy,
    hasNative: () => !!(native() || bridge()),
    consentInfo: () => consentInfo,
    privacyOptions: async () => { const p = native(); try { if (p && p.showPrivacyOptionsForm) await p.showPrivacyOptionsForm(); } catch (_) { } },   // botão 'Privacidade dos anúncios' (exigido pelo UMP)
    available() { return !!(native() || bridge() || ALLOW_SIMULATED); },
    async show(placement, cb) {
      cb = cb || {};
      if (busy) { cb.onFailed && cb.onFailed('busy'); return { rewarded: false, reason: 'busy' }; }
      if (!AM.available(placement)) { cb.onFailed && cb.onFailed('unavailable'); notice('unavailable'); return { rewarded: false, reason: 'unavailable' }; }
      busy = true;
      if (native() || bridge()) await firstAdGate();   // 4 s desde a abertura antes do 1º pedido de anúncio (GDPR); o jogo só pausa DEPOIS dessa espera
      pauseAll(true);
      let res;
      try {
        const n = native(), b = !n && bridge();
        res = n ? await showNative(n, placement, cb.ssv) : b ? await showBridge(b, placement, cb.ssv) : await showSim(placement);
      } catch (e) { res = { rewarded: false, reason: 'error' }; }
      pauseAll(false); busy = false;    // o jogo só volta DEPOIS que o anúncio fechou
      try {
        if (res.rewarded) cb.onRewarded && await cb.onRewarded();      // recompensa concluída: única hora em que se entrega o prêmio
        else { cb.onFailed && cb.onFailed(res.reason); if (['load_failed', 'show_failed', 'error', 'timeout', 'failed'].includes(res.reason)) notice(res.reason); }
        cb.onClosed && cb.onClosed(!!res.rewarded);
      } catch (e) { console.warn('AdManager callback', e); }
      return res;
    }
  };
})();
