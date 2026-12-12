/* CyberArena · economia 2.0
   Moedas  = comum (partidas, missões) → evoluir personagem, pacotes
   Fichas  = média (partidas, caixas, passe) → evoluir personagem, abrir Cyber/Mecha Caixa
   Gemas   = premium e raras (marcos de nível, caixas épicas) → Passe Premium, nome, câmbio, acelerar evolução
   Tudo que entra tem teto diário; tudo que sai tem preço crescente. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const E={MAXLV:20,DAY:{coins:600,fichas:35},SOFT:.2,GEM_COIN:25,GEM_FICHA:5,XCH_DAY:20,
  MS:{5:{gems:3,coins:100},10:{gems:5,coins:250},15:{gems:8,coins:500},20:{gems:15,coins:1000}}};
/* progresso por CONTA: níveis/XP dos personagens, garantias das caixas e limite de troca são guardados por conta.
   As chaves 'cyberarena.chars.v1' etc. sempre guardam a conta ativa (game.js lê direto); ao trocar de conta, a anterior é guardada e a nova é carregada.
   Conta nova começa do zero; no primeiro uso depois desta atualização, o que já existia continua com quem está logado agora. */
const SLOT_KEYS=['cyberarena.own.v1','cyberarena.chars.v1','cyberarena.pity.v1','cyberarena.xch.v1','cyberarena.econseen'];
function ensureSlot(){
  try{
    const id=typeof activeCyberAccountId!=='undefined'?(activeCyberAccountId||''):'',owner=localStorage.getItem('cyberarena.slot');
    if(owner===null){localStorage.setItem('cyberarena.slot',id);return}
    if(owner===id)return;
    for(const k of SLOT_KEYS){
      const v=localStorage.getItem(k),sk='cyberarena.s:'+owner+':'+k;
      if(v===null)localStorage.removeItem(sk);else localStorage.setItem(sk,v);
      const nv=localStorage.getItem('cyberarena.s:'+id+':'+k);
      if(nv===null)localStorage.removeItem(k);else localStorage.setItem(k,nv);
    }
    localStorage.setItem('cyberarena.slot',id);
    try{seen.clear();for(const x of jget('cyberarena.econseen',[]))seen.add(x)}catch(_){}
  }catch(_){}
}
window.__ensureSlot=ensureSlot;
const jget=(k,d)=>{if(SLOT_KEYS.includes(k))ensureSlot();try{return JSON.parse(localStorage.getItem(k))||d}catch(_){return d}};
const jset=(k,v)=>{if(SLOT_KEYS.includes(k))ensureSlot();try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const CH={nexus:'NEXUS',cyber:'CYBER',atlas:'ATLAS'};
const curChar=()=>{const c=(jget('cyberarena.identity',{})||{}).char;return CH[c]?c:'cyber'};
const remote=()=>typeof cyberRemoteMode!=='undefined'&&cyberRemoteMode;
/* ---- personagens ---- */
const chars=()=>{const c=jget('cyberarena.chars.v1',{});for(const k in CH)c[k]=Object.assign({lvl:1,xp:0,ms:[]},c[k]);return c};
const saveChars=c=>jset('cyberarena.chars.v1',c);
const costOf=L=>{const coins=Math.round(100*Math.pow(1.2,L-1)/10)*10;return{coins,fichas:Math.ceil(coins/12),xp:60+30*(L-1)}};
/* status vêm de mundo/js/charstats.js (mesma conta que o jogo usa): vida, velocidade e dano em números inteiros por personagem e nível */
const statsOf=(id,L)=>window.CYBER_STATS.at(id,L);
const nf=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
function addCharXp(id,n){const c=chars();c[id].xp+=n;saveChars(c);}
/* ---- teto diário ---- */
const dayKey=()=>new Date(Date.now()-3*36e5).toISOString().slice(0,10);
const econ=()=>{const e=jget('cyberarena.econ.v1',{});if(e.day!==dayKey())return{day:dayKey(),coins:0,fichas:0};return e};
/* ---- recompensa por partida ---- */
const seen=new Set(jget('cyberarena.econseen',[]));
function matchReward(r){const pl=+r.placement||99,k=+r.kills||0;
  const pc=pl===1?70:pl===2?45:pl===3?35:pl<=8?20:8, pf=pl===1?6:pl<=3?3:0, px=pl===1?60:pl<=3?35:pl<=8?15:0;
  return{coins:20+pc+k*5,fichas:1+pf+Math.floor(k/2),xp:30+px+k*8,acc:pl===1?50:20};}
function applyMatch(r){
  if(remote())return; const id=String(r.matchId||'')+'|'+r.placement+'|'+r.kills; if(seen.has(id))return; seen.add(id);jset('cyberarena.econseen',[...seen].slice(-30));
  const raw=matchReward(r), e=econ(), f=(have,cap,n)=>{const room=Math.max(0,cap-have),full=Math.min(n,room);return full+Math.max(0,Math.round((n-full)*E.SOFT))};
  const coins=f(e.coins,E.DAY.coins,raw.coins), fichas=Math.max(1,f(e.fichas,E.DAY.fichas,raw.fichas));
  try{const b=JSON.parse(localStorage.getItem('cyberarena.adboost')||'{}');if(b.xp>0){raw.xp*=2;raw.acc*=2;b.xp--;localStorage.setItem('cyberarena.adboost',JSON.stringify(b));window.__adUsed&&window.__adUsed('xp')}}catch(_){}   // v211: dobro de XP da roleta
  e.coins+=raw.coins;e.fichas+=raw.fichas;jset('cyberarena.econ.v1',e);
  const ch=CH[r.char]?r.char:curChar(); addCharXp(ch,raw.xp);
  player.coins+=coins;player.cyber_fichas+=fichas;addXP(raw.acc);saveGame();renderAll();
  const capped=e.coins>E.DAY.coins||e.fichas>E.DAY.fichas;
  setTimeout(()=>{try{startGenericRewardSequence([{kind:'coins',amount:coins},{kind:'tokens',amount:fichas},{kind:'xp',amount:raw.xp}],'PARTIDA · '+(r.placement===1?'VITÓRIA':'#'+r.placement)+(capped?' · LIMITE DIÁRIO (ganho reduzido)':''))}catch(_){}},1200);
}
addEventListener('message',ev=>{const d=ev.data;if(d&&d.type==='cyberarena:match-result'&&d.result&&!d.result.noprog&&!window.cyberOfflineMode)applyMatch(d.result)});
/* v211: "dobrar recompensas" do fim da partida (anúncio): entrega mais uma vez o ganho da partida */
function applyBonus(r){
  if(remote())return; const raw=matchReward(r),ch=CH[r.char]?r.char:curChar();
  addCharXp(ch,raw.xp);player.coins+=raw.coins;player.cyber_fichas+=raw.fichas;addXP(raw.acc);saveGame();renderAll();
  setTimeout(()=>{try{startGenericRewardSequence([{kind:'coins',amount:raw.coins},{kind:'tokens',amount:raw.fichas},{kind:'xp',amount:raw.xp}],'DOBRO · ANÚNCIO')}catch(_){}},200);
}
addEventListener('message',ev=>{const d=ev.data;if(d&&d.type==='cyberarena:match-double'&&d.result&&!window.cyberOfflineMode)applyBonus(d.result)});
/* ---- evolução de personagem ---- */
function levelUp(id,useGems){
  if(remote()){showModal('EVOLUÇÃO','Indisponível','A evolução funciona no modo local por enquanto.');return}
  const c=chars(),L=c[id].lvl; if(L>=E.MAXLV)return; const k=costOf(L);
  if(c[id].xp<k.xp){showModal('EVOLUÇÃO','XP insuficiente','Jogue partidas com este personagem para encher a barra de XP.');return}
  let mc=Math.max(0,k.coins-player.coins),mf=Math.max(0,k.fichas-player.cyber_fichas),gems=0;
  if(mc||mf){ if(!useGems){showModal('EVOLUÇÃO','Recursos insuficientes','Faltam '+(mc?mc+' moedas ':'')+(mf?mf+' fichas':'')+'. Ganhe em partidas e missões, ou complete com gemas.');return}
    gems=Math.ceil(mc/E.GEM_COIN+mf/E.GEM_FICHA); if(player.gems<gems){showModal('EVOLUÇÃO','Gemas insuficientes','Você precisa de '+gems+' gemas para completar.');return} }
  player.coins-=Math.min(player.coins,k.coins);player.cyber_fichas-=Math.min(player.cyber_fichas,k.fichas);player.gems-=gems;
  c[id].xp-=k.xp;c[id].lvl=L+1;
  const ms=E.MS[L+1];let rw=[];if(ms&&!c[id].ms.includes(L+1)){c[id].ms.push(L+1);player.gems+=ms.gems;player.coins+=ms.coins;rw=[{kind:'gems',amount:ms.gems},{kind:'coins',amount:ms.coins}];}
  saveChars(c);saveGame();renderAll();celebrate(id,L,L+1,rw);
}
function celebrate(id,a,b,rw){
  let o=$('evoUp');if(!o){o=document.createElement('div');o.id='evoUp';document.body.appendChild(o);}
  const sa=statsOf(id,a),sb=statsOf(id,b), row=(t,x,y)=>`<div><em>${t}</em><b>${nf(x)} ➜ ${nf(y)}</b><small>+${nf(y-x)}</small></div>`;
  o.innerHTML=`<div class="eu-card"><i class="eu-ray"></i><small>${CH[id]} EVOLUIU</small><div class="eu-lv"><b>${a}</b><span>➜</span><b class="n">${b}</b></div>
   <div class="eu-st">${row('VIDA',sa.hp,sb.hp)}${row('DANO DO COMBO',sa.comboTotal,sb.comboTotal)}${row('VELOCIDADE',sa.spd,sb.spd)}</div>
   ${rw.length?`<p class="eu-ms">★ MARCO DO NÍVEL ${b}: ${rw.map(r=>'+'+r.amount+' '+(r.kind==='gems'?'GEMAS':'MOEDAS')).join(' · ')}</p>`:''}<button onclick="document.getElementById('evoUp').classList.remove('on')">CONTINUAR</button></div>`;
  o.classList.remove('on');void o.offsetWidth;o.classList.add('on');
  try{playGameSound(rw.length?'premium':'mixed',1.2);vibratePattern([40,60,90,60,40],1.3)}catch(_){}
}
window.econLevelUp=levelUp;
function hitRows(h,hn){return h.map((x,i)=>{const num=typeof x.v==='number';return `<div class="cs-h"><span>${esc(x.n)}</span><b>${num?nf(x.v):esc(x.v)}</b>${num&&hn&&hn[i].v>x.v?`<s>➜ ${nf(hn[i].v)}</s>`:''}</div>`}).join('')}
let LK=null;
function atkCard(tag,d,dn,slot,prev,note){
  const need=LK&&window.CYBER_STATS&&slot!=='combo'?window.CYBER_STATS.unlockLv(slot):1,lockTag=LK&&need>LK.L?`<em class="cs-lock">🔒 NÍVEL ${need}</em>`:(need>1?`<em class="cs-lock ok">✔ NV ${need}</em>`:'');
  const pv=prev?`<button class="cs-pv" onclick="cyberPreview('${prev}')" aria-label="Ver animação">▶</button>`:'';
  return `<div class="cs-atk"><div class="cs-ah"><i>${tag}</i><b>${esc(d.name)}</b>${lockTag}${d.cd?`<em>recarga ${d.cd} s</em>`:''}${pv}</div>${d.info?`<p>${esc(d.info)}</p>`:''}${hitRows(d.hits,dn&&dn.hits)}${note?`<div class="cs-note">${note}</div>`:''}</div>`;
}
function renderEvo(){
  const page=document.querySelector('#characters .lc-side');if(!page)return;
  let b=$('evoBox');if(!b){b=document.createElement('div');b.id='evoBox';const ref=page.querySelector('.lc-chars');if(ref)ref.insertAdjacentElement('afterend',b);else page.appendChild(b);}
  const id=curChar(),c=chars()[id],L=c.lvl;
  const sig=[id,L,c.xp,player.coins,player.cyber_fichas,player.gems].join('|');if(b.dataset.sig===sig)return;b.dataset.sig=sig;
  LK={id,L};const s=statsOf(id,L),max=L>=E.MAXLV,n=max?s:statsOf(id,L+1);
  const st=(t,v,nv,u,sub)=>`<div><em>${t}</em><b>${nf(v)}${u||''}</b>${nv>v?`<s>➜ ${nf(nv)}</s>`:''}${sub?`<small>${sub}</small>`:''}</div>`;
  const stats=`<div class="ev-stats cs-stats">${st('VIDA',s.hp,n.hp)}${st('VELOCIDADE',s.spd,n.spd)}${st('DANO DO COMBO',s.comboTotal,n.comboTotal,'','3 socos')}${st('REGENERAÇÃO',s.regen,n.regen,'/s','após 6 s sem dano')}${st('CURA DO KIT',s.kit,n.kit)}${st('PODER POR COMBO',s.comboPower,s.comboPower,'','de 100 · '+Math.ceil(100/s.comboPower)+' combos = super')}</div>`;
  const combo={name:'COMBO',info:'3 golpes seguidos. Cada golpe que acerta gera poder para o super.',hits:s.combo.map(x=>({n:x.n+' · +'+x.pw+' poder',v:x.v}))};
  const comboN={hits:n.combo};
  const atk=`<div class="cs-atks">${atkCard('ATAQUE',combo,comboN,'combo',s.prev.combo)}${atkCard('HABILIDADE',s.skill,n.skill,'skill',s.prev.skill)}${atkCard('SUPER',s.super,n.super,'super',s.prev.super,'Carrega com o poder dos golpes que acertam (100 de poder) e com orbes de energia (+'+window.CYBER_STATS.RULES.orbPower+').')}${atkCard('EXTRA',s.extra,n.extra,'extra',null)}${s.solar?atkCard('SOLAR',s.solar,n.solar,'solar',null):''}</div>`;
  if(max){b.innerHTML=`<div class="ev-head"><b>NÍVEL ${L}</b><span class="ev-max">MÁXIMO</span><em>${s.role}</em></div>${stats}${atk}`;return}
  const k=costOf(L),okXp=c.xp>=k.xp,okC=player.coins>=k.coins,okF=player.cyber_fichas>=k.fichas;
  const mc=Math.max(0,k.coins-player.coins),mf=Math.max(0,k.fichas-player.cyber_fichas),gems=Math.ceil(mc/E.GEM_COIN+mf/E.GEM_FICHA);
  const nextMs=[5,10,15,20].find(x=>x>L);
  b.innerHTML=`<div class="ev-head"><b>NÍVEL ${L}</b><span>${s.role}</span><em>próx. marco: nível ${nextMs} ★</em></div>
   <div class="ev-xp"><u style="width:${Math.min(100,c.xp/k.xp*100)}%"></u><i>${Math.min(c.xp,k.xp)} / ${k.xp} XP</i></div>
   <div class="ev-cost"><span class="${okC?'ok':'no'}"><img src="assests/ui/coin_logo.svg" alt="">${k.coins}</span><span class="${okF?'ok':'no'}"><img src="assests/ui/token_logo.svg" alt="">${k.fichas}</span></div>
   <div class="ev-act"><button class="ev-btn" ${okXp?'':'disabled'} onclick="econLevelUp('${id}')">${okXp?'EVOLUIR PARA O NÍVEL '+(L+1):'FALTA XP'}</button>${okXp&&gems>0?`<button class="ev-gem" onclick="econLevelUp('${id}',1)"><img src="assests/ui/gem_logo.svg" alt="">COMPLETAR · ${gems}</button>`:''}</div>
   ${stats}${atk}`;
}
/* ---- caixas ---- */
const BOX={
 mini:{name:'MINI CAIXA',coin:[8,18],fich:[1,2],bonus:2,w:[78,19,3,0],cost:null},
 cyber:{name:'CYBER CAIXA',coin:[60,110],fich:[12,22],bonus:6,w:[55,32,11,2],cost:60,pity:{epic:12}},
 mecha:{name:'MECHA CAIXA',coin:[150,250],fich:[40,60],bonus:12,w:[35,38,22,5],cost:150,pity:{epic:8,leg:30}}};
const RAR=['COMUM','RARO','ÉPICO','LENDÁRIO'];
const R=(a,b)=>Math.floor(Math.random()*(b-a+1))+a;
function roll(t){const B=BOX[t],p=jget('cyberarena.pity.v1',{});p[t]=p[t]||{e:0,l:0};
  let x=Math.random()*100,r=0,acc=0;for(let i=0;i<4;i++){acc+=B.w[i];if(x<acc){r=i;break}}
  p[t].e++;p[t].l++; if(B.pity){if(B.pity.leg&&p[t].l>=B.pity.leg&&r<3)r=3; else if(p[t].e>=B.pity.epic&&r<2)r=2;} if(r>=2)p[t].e=0; if(r>=3)p[t].l=0; jset('cyberarena.pity.v1',p); return r;}
const dayBox=()=>player.box_daily;
async function newOpenBox(type,afterComplete=null,options={}){
  const B=BOX[type];if(!B)return; if(remote())return window.__origOpenBox(type,afterComplete,options);
  resetDaily();const used=dayBox()[type]||0,inv=player.inventory?.[type]||0;let fromInv=false;
  if(inv>0){player.inventory[type]--;fromInv=true}
  else{ if(used>=BOX_DAILY_LIMIT){showModal(B.name,'Limite diário','Você já abriu '+BOX_DAILY_LIMIT+' caixas deste tipo hoje. Volte amanhã!');return}
       if(B.cost&&player.cyber_fichas<B.cost){showModal(B.name,'Fichas insuficientes','Custa '+B.cost+' Cyber Fichas. Você tem '+player.cyber_fichas+'.');return}
       if(B.cost)player.cyber_fichas-=B.cost; dayBox()[type]=used+1; }
  const r=roll(type),gc=R(...B.coin),gf=R(...B.fich);
  let drop=null;{const un=window.CharOwn?CharOwn.locked():[],P=[0,.6,2.5,12][r];if(un.length&&Math.random()*100<P)drop=un[Math.floor(Math.random()*un.length)]}   // v212: personagem novo em caixa (raro; lendária tem mais chance)player.coins+=gc;player.cyber_fichas+=gf;
  let extraLabel='',extraType='',charXp=0;
  if(r===0){const v=Math.round(gc*.6);player.coins+=v;extraLabel='+'+v+' moedas';extraType='MOEDAS'}
  else if(r===1){const v=Math.round(gf*1.5)+B.bonus;player.cyber_fichas+=v;extraLabel='+'+v+' Cyber fichas';extraType='CYBER FICHAS';charXp=40}
  else if(r===2){const v=R(1,3);player.gems+=v;extraLabel='+'+v+' gemas';extraType='GEMAS';charXp=120}
  else{const v=R(5,10);player.gems+=v;extraLabel='+'+v+' gemas';extraType='GEMAS';charXp=300}
  if(charXp)addCharXp(curChar(),charXp);
  addXP(10);saveGame();renderAll();
  if(drop){CharOwn.grant(drop);const _ac=afterComplete;afterComplete=()=>{try{_ac&&_ac()}catch(_){}setTimeout(()=>CharOwn.announce(drop),300)}}
  showChestOpening(type,{fromInventory:fromInv,guaranteedCoins:gc,guaranteedTokens:gf,extraLabel,extraType,extraChance:[60,30,10,2][r],charXp,rarity:r,sourceTitle:B.name+' · '+RAR[r]},afterComplete);
  const ov=$('chestOpening');ov.dataset.rarity=r;ov.dataset.go='0';let tag=$('chestRarity');if(!tag){tag=document.createElement('div');tag.id='chestRarity';ov.appendChild(tag)}tag.textContent=RAR[r];
  const ph=$('chestPhase');if(ph)ph.textContent='TOQUE NA CAIXA PARA ABRIR';
  if(options.autoStart)setTimeout(activateChestOpening,420);
}
function boxInfo(type){const B=BOX[type];if(!B)return;const d=boxData[type];
  const rows=B.w.map((w,i)=>w?`<div class="bi-r r${i}"><b>${RAR[i]}</b><i><u style="width:${w}%"></u></i><span>${w}%</span></div>`:'').join('');
  const extra=['+60% de moedas','+fichas e 40 XP de personagem','1–3 gemas e 120 XP','5–10 gemas e 300 XP'];
  showModal(B.name,B.name,`<div class="bi"><p>Sempre vem: <b>${B.coin[0]}–${B.coin[1]} moedas</b> + <b>${B.fich[0]}–${B.fich[1]} fichas</b>.</p>${rows}<p class="bi-s">${B.pity?(B.pity.epic?'Garantia: ÉPICO ou melhor a cada '+B.pity.epic+' caixas'+(B.pity.leg?'; LENDÁRIO a cada '+B.pity.leg:''):''):'Custo: grátis (5 por dia)'}</p><p class="bi-s">${B.cost?'Custo: '+B.cost+' Cyber Fichas · máx. 5 por dia':'Custo: grátis · máx. 5 por dia'}</p></div>`);
  const logo=$('modalBoxLogo'),img=$('modalBoxLogoImage');if(logo&&img&&d){img.src=d.image;logo.classList.remove('hidden')}}
const _act=window.activateChestOpening;window.activateChestOpening=function(){const o=$('chestOpening');if(o&&o.dataset.ready==='1')o.dataset.go='1';return _act.apply(this,arguments)};
window.__origOpenBox=window.openBox;window.openBox=newOpenBox;window.showBoxInfo=boxInfo;
function patchBoxCards(){
  const lab={mini:['5 grátis por dia','Comum a Épico · sempre vem moedas e fichas','GRÁTIS'],cyber:['5 por dia · 60 fichas','Raro 32% · Épico 11% · Lendário 2%','60'],mecha:['5 por dia · 150 fichas','Raro 38% · Épico 22% · Lendário 5%','150']};
  for(const t in lab){const c=$('box_'+t);if(!c)continue;const s=c.querySelector('small'),l=c.querySelector('.box-luck'),a=c.querySelector('.box-action');if(s)s.textContent=lab[t][0];if(l)l.textContent=lab[t][1];
    if(a){const left=BOX_DAILY_LIMIT-(player.box_daily[t]||0);const inv=(player.inventory?.[t]||0)>0;a.innerHTML=t==='mini'?'ABRIR · GRÁTIS':`<img src="assests/ui/token_logo.svg" class="bx-ic" alt="">${lab[t][2]}`;a.disabled=left<=0&&!inv;a.classList.toggle('poor',t!=='mini'&&player.cyber_fichas<BOX[t].cost)}}
  const n=document.querySelector('.shop-page-boxes .shop-note');if(n)n.innerHTML='<b>SEMPRE VEM EM TODAS</b><span>Moedas + Cyber fichas. Raridade maior = gemas e XP de personagem.</span>';
  const h=document.querySelector('.shop-page-boxes .shop-page-title small');if(h)h.textContent='5 por dia em cada tipo · garantia de raridade';
}
/* ---- câmbio de gemas ---- */
window.updateGemBundle=function(){const i=$('gemBundleAmount');if(!i)return;i.max=E.XCH_DAY;const g=Math.max(1,Math.min(E.XCH_DAY,+i.value||1));$('gemBundleGems').textContent=g;$('gemBundleReward').textContent=g*E.GEM_COIN+' moedas + '+g*E.GEM_FICHA+' Cyber Fichas'};
window.buyGemBundle=function(){
  const i=$('gemBundleAmount'),g=Math.max(1,Math.min(E.XCH_DAY,+i.value||1));if(remote())return;
  const x=jget('cyberarena.xch.v1',{});const used=x.day===dayKey()?x.n:0;
  if(used+g>E.XCH_DAY){showModal('CÂMBIO','Limite diário','Você pode trocar até '+E.XCH_DAY+' gemas por dia. Já trocou '+used+'.');return}
  if(player.gems<g){showModal('CÂMBIO','Gemas insuficientes','Você precisa de '+g+' gemas.');return}
  jset('cyberarena.xch.v1',{day:dayKey(),n:used+g});
  player.gems-=g;const c=g*E.GEM_COIN,f=g*E.GEM_FICHA;player.coins+=c;player.cyber_fichas+=f;saveGame();renderAll();
  startGenericRewardSequence([{kind:'coins',amount:c},{kind:'tokens',amount:f}],'CÂMBIO');window.updateGemBundle();
};
function patchExchange(){const p=document.querySelector('.shop-page-exchange');if(!p||p.dataset.v2)return;p.dataset.v2=1;
  const t=p.querySelector('.exchange-title h2');if(t)t.textContent='CÂMBIO DE GEMAS';const q=p.querySelector('.exchange-title p');if(q)q.textContent='Gemas são raras: troque só o que precisar. Limite de '+E.XCH_DAY+' por dia.';
  const c=p.querySelector('.exchange-copy p');if(c)c.textContent='1 gema = '+E.GEM_COIN+' moedas + '+E.GEM_FICHA+' Cyber Fichas.';const e=p.querySelector('.exchange-info span');if(e)e.textContent='Para evoluir mais rápido, prefira jogar: partidas dão moedas, fichas e XP.';
  const r=$('gemBundleAmount');if(r){r.max=E.XCH_DAY;r.value=1}window.updateGemBundle()}
/* ---- painel diário (no Perfil) ---- */
function renderDaily(){const host=document.querySelector('#profile .screen-safe');if(!host)return;let b=$('ecoDay');if(!b){b=document.createElement('section');b.id='ecoDay';const ref=$('mxHist');host.insertBefore(b,ref||null)}
  const e=econ(),pc=Math.min(100,e.coins/E.DAY.coins*100),pf=Math.min(100,e.fichas/E.DAY.fichas*100);
  b.innerHTML=`<h3>GANHOS DE HOJE</h3><div class="ed-row"><span><img src="assests/ui/coin_logo.svg" alt="">Moedas de partidas</span><i><u style="width:${pc}%"></u></i><b>${Math.min(e.coins,E.DAY.coins)}/${E.DAY.coins}</b></div><div class="ed-row"><span><img src="assests/ui/token_logo.svg" alt="">Fichas de partidas</span><i><u style="width:${pf}%"></u></i><b>${Math.min(e.fichas,E.DAY.fichas)}/${E.DAY.fichas}</b></div><small>Depois do limite você ainda ganha 20% do valor. Renova todo dia às 03:00.</small>`;}
const _ra=window.renderAll;window.renderAll=function(){const r=_ra.apply(this,arguments);try{patchBoxCards();patchExchange();renderDaily();if(document.querySelector('#characters:not(.hidden)')){const b=$('evoBox');if(b)b.dataset.sig='';renderEvo()}}catch(_){}return r};
setInterval(()=>{if(document.querySelector('#characters:not(.hidden)'))try{renderEvo()}catch(_){}},500);
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.lc-chars button')){const b=$('evoBox');if(b)b.dataset.sig='';setTimeout(renderEvo,60)}},true);
/* e-mail de boas-vindas (uma vez) */
setTimeout(()=>{try{if(remote()||localStorage.getItem('cyberarena.welcome.v1'))return;if(typeof player==='undefined'||!player)return;player.inbox=player.inbox||[];player.inbox.push({id:'welcome-'+Date.now(),type:'welcome',title:'BEM-VINDO À CYBER ARENA',createdAt:Date.now(),rewards:[{kind:'coins',amount:150},{kind:'tokens',amount:10}]});localStorage.setItem('cyberarena.welcome.v1','1');saveGame();renderAll();}catch(_){}},4000);
window.ECON=E;window.__econ={BOX,RAR,chars,costOf,statsOf,matchReward,applyMatch,applyBonus,addCharXp,roll,levelUp,curChar};
})();
