/* HELL CANNON — server-scored mobile shooting duels. */
(()=>{'use strict';
if(window.HellCannon)return;
const URL='https://ldibykpitjutratyqqax.supabase.co/rest/v1/rpc/hell_cannon_api';
const KEY='sb_publishable_YIL89sE8bNs9jQ_az-ClkA_Wq-80zKv',DEVICE='hellx-club-device-v1';
const GAME_KEY='hell-cannon-last-game';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const S={open:false,loading:false,fetching:false,epoch:0,data:null,selected:null,panel:'lobby',error:'',hor:0,vert:0,power:50,timer:null,root:null,overflow:'',hit:null,hitTimer:null,previousInviteCount:0};
function member(){try{return localStorage.getItem(DEVICE)||''}catch{return ''}}
async function api(action='lobby',opts={}){
 if(!uuid.test(member()))throw Error('Pseudo non connecté : retourne à l’accueil pour t’identifier.');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const res=await fetch(URL,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},
    body:JSON.stringify({p_member_id:member(),p_action:action,p_game_id:opts.id??null,p_opponent:opts.opponent??null,
      p_horizontal:opts.hor??null,p_vertical:opts.vert??null,p_power:opts.power??null}),
    cache:'no-store',signal:controller.signal});
  const body=await res.json().catch(()=>({}));
  if(!res.ok){
   const key=String(body.message||'');
   throw Error(({PAS_TON_TOUR:'Ce n’est pas ton tour.',ADVERSAIRE_INVALIDE:'Ce membre n’est plus en ligne.',
     DEFI_NON_DISPONIBLE:'Invitation expirée ou refusée.',MEMBRE_INCONNU:'Compte membre introuvable.',
     TROP_DE_DEFIS:'Trop de duels ouverts.',VISEE_INVALIDE:'Réglage de tir invalide.',
     PARTIE_INTROUVABLE:'Partie introuvable.'})[key]||('Serveur indisponible : '+(key||res.status)));
  }
  return body;
 }catch(e){if(e.name==='AbortError')throw Error('Le serveur ne répond pas. Réessaie.');throw e}
 finally{clearTimeout(timeout)}
}
function game(){return S.data?.games?.find(g=>Number(g.id)===Number(S.selected))||null}
function score(g,side){return (g?.shots||[]).filter(s=>Number(s.side)===side).reduce((a,s)=>a+Number(s.score||0),0)}
function shots(g,side){return (g?.shots||[]).filter(s=>Number(s.side)===side).length}
function online(name){return name==='HELLX'||S.data?.members?.some(m=>m.pseudo===name)}
function mount(){
 if(S.root)return;
 const root=document.createElement('div');root.id='hell-cannon-root';
 root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','HELL CANNON — tir de précision');
 root.innerHTML='<div class="hc-stage">'+
 '<img class="hc-art" src="./hell-cannon.png" alt="Stand de tir gothique HELL CANNON, une cible fixe" draggable="false">'+
 '<button class="hc-quit" data-hc="close" aria-label="Quitter le jeu"></button>'+
 '<div class="hc-name left"></div><div class="hc-name right"></div><div class="hc-subtitle">TIR DE PRÉCISION</div>'+
 '<div class="hc-scoreline"></div><div class="hc-zoom"></div><div class="hc-weather"></div><div class="hc-reticle" aria-hidden="true"></div>'+
 '<button class="hc-cmd hc-up" data-hc="up" aria-label="Viser plus haut"></button>'+
 '<button class="hc-cmd hc-down" data-hc="down" aria-label="Viser plus bas"></button>'+
 '<button class="hc-cmd hc-left" data-hc="left" aria-label="Viser vers la gauche"></button>'+
 '<button class="hc-cmd hc-right" data-hc="right" aria-label="Viser vers la droite"></button>'+
 '<div class="hc-elevation"></div><div class="hc-drift"></div><div class="hc-angle"></div><div class="hc-elev-caption">VERTICAL</div><div class="hc-drift-caption">HORIZONTAL</div>'+
 '<input class="hc-power" type="range" min="0" max="100" step="1" value="50" aria-label="Puissance du canon">'+
 '<div class="hc-power-label"></div><div class="hc-ammo"></div><div class="hc-shots"></div>'+
 '<div class="hc-status"></div><button class="hc-fire" data-hc="fire" aria-label="Effectuer un tir">TIR</button>'+
 '<div class="hc-shade"></div><section class="hc-modal" aria-label="Menu des duels"></section>'+
 '<div class="hc-toast" role="status" hidden></div></div>';
 document.body.appendChild(root);root.addEventListener('click',click);
 root.querySelector('.hc-power').addEventListener('input',e=>{S.power=Number(e.target.value);render()});
 S.root=root;
}
function announce(msg){
 if(!S.open)return;
 const t=S.root.querySelector('.hc-toast');t.textContent=msg;t.hidden=false;
 clearTimeout(announce.timer);announce.timer=setTimeout(()=>{t.hidden=true},2600);
}
function displayShot(shot,side){
 if(!shot)return;
 S.hit={...shot,me:Number(shot.side)===Number(side)};
 clearTimeout(S.hitTimer);
 S.hitTimer=setTimeout(()=>{S.hit=null;if(S.open)render()},5500);
}
function render(){
 if(!S.root)return;
 const r=S.root,g=game(),w=g?.conditions||{};
 r.querySelector('.hc-name.left').textContent=g?.challenger_name||S.data?.me||'JOUEUR';
 r.querySelector('.hc-name.right').textContent=g?.opponent_name||'HELLX';
 r.querySelector('.hc-scoreline').textContent=g?score(g,1)+' — '+score(g,2)+' POINTS':'CHOISIS TON ADVERSAIRE';
 const turn=!!g&&g.status==='active'&&g.turn===g.me_side;
 r.querySelector('.hc-elevation').textContent=(S.vert>0?'+':'')+S.vert+'°';
 r.querySelector('.hc-drift').textContent=(S.hor>0?'+':'')+S.hor+'°';
 r.querySelector('.hc-angle').textContent=(45+S.vert)+'°';
 const reticle=r.querySelector('.hc-reticle');reticle.style.left=(50+S.hor*.65)+'%';reticle.style.top=(46.3-S.vert*.45)+'%';
 r.querySelector('.hc-power-label').textContent='PUISSANCE '+S.power+' %';
 r.querySelector('.hc-power').value=String(S.power);
 r.querySelector('.hc-ammo').textContent=g?(5-shots(g,Number(g.me_side)))+'/5':'5/5';
 r.querySelector('.hc-weather').innerHTML=g?'<strong>CONDITIONS DE TIR</strong>'+
 '<span>VENT : '+(Number(w.wind)>0?'→ ':Number(w.wind)<0?'← ':'• ')+Math.abs(Number(w.wind)||0)+' km/h</span>'+
 '<span>CHALEUR : '+esc(w.temp)+' °C</span>'+
 '<span>PRESSION : '+esc(w.pressure)+' hPa</span>'+
 '<span>HUMIDITÉ : '+esc(w.humidity)+' %</span>'+
 '<span>TURBULENCES : '+esc(w.turbulence)+' %</span>':'';
 r.querySelector('.hc-shots').textContent=g?'TIRS : '+shots(g,1)+'/5 — '+shots(g,2)+'/5':'';
 let status='SÉLECTIONNE UN DUEL';
 if(g?.status==='pending')status=g.me_side===2?'INVITATION REÇUE':'DÉFI EN ATTENTE';
 else if(g?.status==='done')status=g.winner===3?'ÉGALITÉ':g.winner===g.me_side?'VICTOIRE !':'DÉFAITE';
 else if(g?.status==='active')status=turn?'À TOI DE TIRER !':'AU TOUR DE '+String(g.opponent).toUpperCase();
 r.querySelector('.hc-status').textContent=status;
 const last=S.hit||(g?.shots?.length?g.shots[g.shots.length-1]:null);
 if(last){
  const px=clamp(50+Number(last.x)*34,2,98),py=clamp(50-Number(last.y)*38,3,97);
  const own=Number(last.side)===Number(g?.me_side);
  r.querySelector('.hc-zoom').innerHTML='<div class="hc-impact '+(own?'':'bot')+'" style="left:'+px+'%;top:'+py+'%"></div>'+
    '<div class="hc-impact-label">'+esc(own?'TON IMPACT : ':'ADVERSAIRE : ')+Number(last.score)+' /10</div>';
 }else r.querySelector('.hc-zoom').innerHTML='';
 const enabled=turn&&!S.loading&&S.panel==='play';
 r.querySelectorAll('.hc-cmd,.hc-fire,.hc-power').forEach(el=>{el.disabled=!enabled});
 r.querySelector('.hc-shade').hidden=S.panel==='play';
 const modal=r.querySelector('.hc-modal');modal.hidden=S.panel==='play';
 if(S.panel!=='play'){const scroll=modal.scrollTop;modal.innerHTML=panel();modal.scrollTop=scroll;}
}
function row(name,button,action,attrs=''){
 return '<div class="hc-row"><strong><span class="hc-dot"></span>'+esc(name)+'</strong><button class="hc-action" data-hc="'+action+'" '+attrs+'>'+button+'</button></div>';
}
function panel(){
 const g=game(),all=S.data?.games||[],members=S.data?.members||[];
 const nav='<div class="hc-actions"><button class="hc-action secondary" data-hc="lobby">RETOUR AU SALON</button></div>';
 if(S.panel==='error')return '<h2>HELL CANNON</h2><p class="hc-error">'+esc(S.error)+'</p>'+
 '<div class="hc-actions"><button class="hc-action" data-hc="retry">RÉESSAYER</button></div>'+nav;
 if(S.panel==='ranking'){
  const ranks=S.data?.ranking||[];
  return '<h2>CLASSEMENT HELL CANNON</h2>'+(ranks.length?'<table class="hc-table"><thead><tr><th>#</th><th>Pseudo</th><th>Vict.</th><th>Points</th></tr></thead><tbody>'+
    ranks.slice(0,30).map((v,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(v.pseudo)+'</td><td>'+Number(v.wins)+'</td><td>'+Number(v.points)+'</td></tr>').join('')+'</tbody></table>':'<p>Aucun duel terminé.</p>')+nav;
 }
 if(S.panel==='result'&&g){
  const result=g.winner===3?'MATCH NUL':g.winner===g.me_side?'VICTOIRE !':'DÉFAITE';
  return '<h2>'+result+'</h2><p>Face à '+esc(g.opponent)+' : '+score(g,Number(g.me_side))+' à '+score(g,3-Number(g.me_side))+' points.</p>'+
    '<div class="hc-actions"><button class="hc-action" data-hc="replay">REVANCHE</button>'+
    '<button class="hc-action secondary" data-hc="play">VOIR LA CIBLE</button></div>'+nav;
 }
 if(S.panel==='invite'&&g){
  return '<h2>DÉFI DE '+esc(g.opponent)+'</h2><p>Ce membre t’invite à un duel de tir de précision : cinq tirs chacun, même cible fixe.</p>'+
   '<div class="hc-actions"><button class="hc-action" data-hc="accept">ACCEPTER</button>'+
   '<button class="hc-action red" data-hc="decline">REFUSER</button></div>'+nav;
 }
 const invites=all.filter(x=>x.status==='pending'&&x.me_side===2);
 const active=all.filter(x=>x.status==='active');
 const pending=all.filter(x=>x.status==='pending'&&x.me_side===1);
 const ended=all.filter(x=>x.status==='done').slice(0,5);
 return '<h2>HELL CANNON</h2><p>Une seule cible fixe. Vent, chaleur et turbulences changent à chaque manche. Cinq tirs chacun.</p>'+
 '<div class="hc-actions"><button class="hc-action" data-hc="bot">DÉFIER HELLX</button><button class="hc-action secondary" data-hc="ranking">CLASSEMENT</button></div>'+
 (invites.length?'<h2>INVITATIONS REÇUES ('+invites.length+')</h2>'+invites.map(x=>row(x.opponent,'RÉPONDRE','view','data-id="'+x.id+'"')).join(''):'')+
 (active.length?'<h2>DUELS EN COURS</h2>'+active.map(x=>row(x.opponent,x.turn===x.me_side?'À TOI DE JOUER':'REJOINDRE','view','data-id="'+x.id+'"')).join(''):'')+
 (pending.length?'<h2>INVITATIONS EN ATTENTE</h2>'+pending.map(x=>row(x.opponent,'VOIR','view','data-id="'+x.id+'"')).join(''):'')+
 '<h2>MEMBRES EN LIGNE ('+members.length+')</h2>'+
 (members.length?members.map(x=>row(x.pseudo,'DÉFIER','challenge','data-opponent="'+esc(x.pseudo)+'"')).join(''):'<p class="hc-hint">Aucun autre membre connecté. HELLX est toujours disponible.</p>')+
 (ended.length?'<h2>DERNIERS DUELS</h2>'+ended.map(x=>row(x.opponent,'RÉSULTAT','view','data-id="'+x.id+'"')).join(''):'');
}
function apply(data,id){
 if(!S.open)return;
 const prev=game(),oldLen=prev?.shots?.length||0;
 S.data=data;
 if(id!=null)S.selected=Number(id);
 else if(data.selected_game_id!=null)S.selected=Number(data.selected_game_id);
 if(S.selected!=null&&!data.games?.some(g=>Number(g.id)===Number(S.selected)))S.selected=null;
 const next=game();
 if(next&&next.shots?.length>oldLen&&S.panel==='play'){
  const recent=next.shots.slice(oldLen);
  displayShot(recent.find(s=>Number(s.side)===Number(next.me_side))||recent[recent.length-1],Number(next.me_side));
 }
 if(next?.status==='done'&&prev?.status==='active'){
  S.panel='result';
  const outcome=next.winner===3?'draw':next.winner===next.me_side?'win':'loss';
  window.HellxTelemetry?.gameResult('HELL CANNON',outcome);
 }
 const inviteCount=data.games?.filter(x=>x.status==='pending'&&x.me_side===2).length||0;
 if(inviteCount>S.previousInviteCount&&S.panel==='play')announce('Nouveau défi HELL CANNON reçu !');
 S.previousInviteCount=inviteCount;
 render();
}
async function refresh(silent=true){
 if(!S.open||S.loading||S.fetching||document.hidden)return;
 const epoch=S.epoch;S.fetching=true;
 try{const data=await api('lobby');if(S.open&&epoch===S.epoch)apply(data)}
 catch(e){if(!silent&&epoch===S.epoch){S.error=e.message;S.panel='error';render()}}
 finally{S.fetching=false;if(S.open&&epoch===S.epoch)render()}
}
async function action(name,opts={},panelName){
 if(S.loading)return;
 S.epoch++;S.loading=true;render();
 try{
  const data=await api(name,opts);
  if(!S.open)return;
  if(panelName)S.panel=panelName;
  apply(data,data.selected_game_id??opts.id);
  if(name==='new'&&S.selected!=null)try{localStorage.setItem(GAME_KEY,String(S.selected))}catch{}
 }catch(e){S.error=e.message;S.panel='error'}
 finally{S.loading=false;if(S.open)render()}
}
function open(){
 mount();if(S.open)return;
 S.open=true;S.data=null;S.selected=null;S.panel='lobby';S.error='';
 S.hor=0;S.vert=0;S.power=50;S.hit=null;S.previousInviteCount=0;
 S.overflow=document.body.style.overflow;document.body.style.overflow='hidden';
 S.root.classList.add('hc-open');
 window.HellxTelemetry?.gameStart('HELL CANNON');
 render();
 refresh(false).then(()=>{
  if(!S.open||!S.data)return;
  const last=Number(localStorage.getItem(GAME_KEY)||'0');
  if(S.data.games?.some(g=>Number(g.id)===last&&g.status==='active')){S.selected=last;S.panel='play';render()}
 });
 S.timer=setInterval(()=>refresh(true),1800);
}
function close(){
 if(!S.open)return;
 S.open=false;clearInterval(S.timer);clearTimeout(S.hitTimer);clearTimeout(announce.timer);
 window.HellxTelemetry?.gameEnd('HELL CANNON');
 S.root.classList.remove('hc-open');document.body.style.overflow=S.overflow;
}
function view(id){
 S.selected=Number(id);const g=game();if(!g){S.panel='lobby';render();return}
 S.panel=g.status==='pending'&&g.me_side===2?'invite':g.status==='done'?'result':g.status==='declined'?'lobby':'play';
 S.hit=null;render();
}
async function click(e){
 const b=e.target.closest('[data-hc]');if(!b||!S.root?.contains(b))return;
 const what=b.dataset.hc;
 if(what==='close'){close();return}
 if(what==='lobby'){S.panel='lobby';render();return}
 if(what==='play'){S.panel='play';render();return}
 if(what==='ranking'){S.panel='ranking';render();return}
 if(what==='retry'){S.panel='lobby';render();refresh(false);return}
 if(what==='up'){S.vert=clamp(S.vert+1,-12,12);render();return}
 if(what==='down'){S.vert=clamp(S.vert-1,-12,12);render();return}
 if(what==='left'){S.hor=clamp(S.hor-1,-12,12);render();return}
 if(what==='right'){S.hor=clamp(S.hor+1,-12,12);render();return}
 if(what==='view'){view(b.dataset.id);return}
 if(what==='bot'){S.hit=null;S.hor=0;S.vert=0;S.power=50;await action('new',{opponent:'__HELLX__'},'play');return}
 if(what==='challenge'){
  if(!online(b.dataset.opponent)){announce('Ce membre n’est plus en ligne.');await refresh(true);return}
  S.hit=null;S.hor=0;S.vert=0;S.power=50;
  await action('new',{opponent:b.dataset.opponent},'play');return;
 }
 const g=game();
 if(!g)return;
 if(what==='accept'){await action('accept',{id:g.id},'play');return}
 if(what==='decline'){await action('decline',{id:g.id},'lobby');return}
 if(what==='replay'){
  if(g.status!=='done'){announce('Termine d’abord ce duel.');return}
  if(!g.bot&&!online(g.opponent)){S.panel='lobby';render();return}
  S.hor=0;S.vert=0;S.power=50;S.hit=null;
  await action('new',{opponent:g.bot?'__HELLX__':g.opponent},'play');return;
 }
 if(what==='fire'){
  if(g.status!=='active'||g.me_side!==g.turn||S.loading)return;
  S.hit=null;
  await action('shot',{id:g.id,hor:S.hor,vert:S.vert,power:S.power},'play');
  const current=game();
  const recent=current?.shots?.filter(s=>Number(s.side)===Number(current.me_side)).at(-1);
  if(recent){displayShot(recent,current.me_side);if(S.open)render()}
 }
}
// Heartbeat across the whole app so members are considered online without opening a game.
let heartbeatBusy=false;
async function heartbeat(){
 if(heartbeatBusy||document.hidden||!uuid.test(member()))return;
 heartbeatBusy=true;
 try{
  const info=await api('presence');
  for(const b of document.querySelectorAll('[data-hell-cannon-open]')){
   b.dataset.invites=String(Number(info.invitations)||0);
  }
 }catch(e){}finally{heartbeatBusy=false}
}
document.addEventListener('click',e=>{if(e.target.closest('[data-hell-cannon-open]')){e.preventDefault();open()}});
window.addEventListener('hellx-member-synced',heartbeat);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){heartbeat();if(S.open)refresh(true)}});
setInterval(heartbeat,20000);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',heartbeat,{once:true});else heartbeat();
window.HellCannon={open,close};
if(new URLSearchParams(location.search).get('game')==='hell-cannon'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(open,400),{once:true});
 else setTimeout(open,400);
}
})();