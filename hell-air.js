/* HELL AIR HOCKEY : 1v1, Canvas animation and Supabase Realtime broadcast */
(function(){
'use strict';
const API='https://ldibykpitjutratyqqax.supabase.co',KEY='sb_publishable_YIL89sE8bNs9jQ_az-ClkA_Wq-80zKv',DEVICE='hellx-club-device-v1';
const W=320,H=540,PR=25,R=11,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const s={open:false,root:null,g:null,data:null,selected:null,loading:false,waiting:false,error:'',channel:null,channelId:null,subscribed:false,client:null,
 paddle:[{x:160,y:480,oldX:160},{x:160,y:60,oldX:160}],target:{x:160,y:480},other:{x:160,y:60},puck:{x:160,y:270,vx:150,vy:240},
 remote:null,seq:0,lastSeq:-1,remoteAt:0,lastInput:0,lastFrame:0,freezeUntil:0,scoreBusy:false,paused:false,guestReady:false,guestSeen:0,lastHeartbeat:0,raf:0,last:0,timer:null,context:null,oldOverflow:''};
function mount(){
 if(s.root)return;
 const root=document.createElement('div');root.id='hell-air-root';
 root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
 root.innerHTML='<section class="ha-shell"><div class="ha-top"><strong>HELL AIR HOCKEY</strong><button data-ha="close">✕ RETOUR</button></div><div class="ha-menu"></div><div class="ha-play"><div class="ha-scores"><span class="ha-enemy">ADVERSAIRE</span><b class="ha-result">0 — 0</b><span class="ha-mine">MOI</span></div><div class="ha-status"></div><div class="ha-table"><canvas width="320" height="540" aria-label="Terrain de air hockey, déplace ton frappeur avec le doigt"></canvas></div></div></section>';
 document.body.appendChild(root);s.root=root;
 root.addEventListener('click',click);
 const canvas=root.querySelector('canvas');
 canvas.addEventListener('pointerdown',move);
 canvas.addEventListener('pointermove',move);
 canvas.addEventListener('pointerup',e=>{try{canvas.releasePointerCapture(e.pointerId)}catch(_){}});
}
function move(e){
 if(!s.open||s.g?.status!=='active'||!s.subscribed)return;
 e.preventDefault();if(e.type==='pointerdown'){try{e.currentTarget.setPointerCapture(e.pointerId)}catch(_){}}
 const b=e.currentTarget.getBoundingClientRect();
 const x=clamp((e.clientX-b.left)*W/b.width,PR+4,W-PR-4);
 const y=clamp((e.clientY-b.top)*H/b.height,H/2+PR+6,H-PR-5);
 s.target=s.g.me_side===1?{x,y}:{x:W-x,y:H-y};
 if(s.g.me_side===2){
  s.paddle[1].x=s.target.x;s.paddle[1].y=s.target.y;
  if(performance.now()-s.lastInput>32){s.lastInput=performance.now();send('paddle',s.target);}
 }
}
async function rpc(action='lobby',opts={}){
 const id=localStorage.getItem(DEVICE)||'';
 if(!/^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw Error('Inscription membre introuvable. Retourne à l’accueil.');
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),9000);
 try{
  const res=await fetch(API+'/rest/v1/rpc/hell_air_api',{method:'POST',
   headers:{apikey:KEY,'Content-Type':'application/json'},
   body:JSON.stringify({p_member_id:id,p_action:action,p_game_id:opts.id||null,p_opponent:opts.opponent||null,p_score_a:opts.a??null,p_score_b:opts.b??null}),
   signal:ctrl.signal,cache:'no-store'});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(data.message||'Serveur '+res.status);
  return data;
 }finally{clearTimeout(timeout)}
}
function choose(data){
 if(s.selected){const found=data.games?.find(g=>g.id===s.selected);if(found&&found.status==='active')return found}
 const active=data.games?.find(g=>g.status==='active');if(active)return active;
 if(s.selected)return data.games?.find(g=>g.id===s.selected)||null;
 return null;
}
function reset(){
 s.paddle=[{x:160,y:480,oldX:160},{x:160,y:60,oldX:160}];
 s.puck={x:160,y:270,vx:150,vy:240};
 s.target=s.g?.me_side===2?{x:160,y:60}:{x:160,y:480};
 s.other={x:160,y:60};s.remote=null;s.seq=0;s.lastSeq=-1;
 s.freezeUntil=performance.now()+800;s.scoreBusy=false;s.paused=false;s.guestReady=false;s.guestSeen=0;
}
function apply(data){
 if(s.g?.bot){s.data=data;return;}
 const old=s.g?.id;
 s.data=data;
 if(data.selected_game_id)s.selected=data.selected_game_id;
 s.g=choose(data);
 if(s.g?.status==='active'){
  if(old!==s.g.id){reset();connect(s.g.id)}
  else if(!s.channel)connect(s.g.id);
 }else if(s.channel)disconnect();
 render();
}
async function poll(){
 if(!s.open||s.loading||s.waiting)return;
 s.loading=true;
 try{const data=await rpc();if(s.open){s.error='';apply(data)}}
 catch(e){if(s.open){s.error=e.message;render()}}
 finally{s.loading=false}
}
async function action(name,opts){
 if(s.waiting)return;s.waiting=true;s.error='';
 try{apply(await rpc(name,opts))}
 catch(e){s.error=e.message;render()}
 finally{s.waiting=false;poll()}
}
function render(){
 if(!s.root)return;
 const menu=s.root.querySelector('.ha-menu'),play=s.root.querySelector('.ha-play');
 const g=s.g,active=g?.status==='active';
 menu.hidden=!!active;play.hidden=!active;
 if(active){
  const mine=g.me_side===1?g.score_a:g.score_b,enemy=g.me_side===1?g.score_b:g.score_a;
  s.root.querySelector('.ha-enemy').textContent=g.opponent;
  s.root.querySelector('.ha-mine').textContent=s.data?.me||'MOI';
  s.root.querySelector('.ha-result').textContent=enemy+' — '+mine;
  status(g.bot?'CONTRE HELLX — PREMIER À 7':s.subscribed?'MATCH EN DIRECT — PREMIER À 7':'Connexion du duel…');
  return;
 }
 const pending=s.data?.games?.filter(g=>g.status==='pending')||[],members=s.data?.members||[];
 const done=s.data?.games?.filter(g=>g.status==='done').slice(0,5)||[];
 menu.innerHTML=(s.error?'<p class="ha-error">'+esc(s.error)+'</p>':'')
  +'<p>Défie un membre HELLXBONE. Glisse ton frappeur avec le doigt pour marquer 7 buts avant lui.</p>'
  +(pending.length?'<h3>DÉFIS EN ATTENTE</h3>'+pending.map(g=>'<div class="ha-row"><strong>'+esc(g.opponent)+'</strong>'+(g.me_side===2?'<span><button data-ha="accept" data-id="'+g.id+'">ACCEPTER</button> <button data-ha="decline" data-id="'+g.id+'">REFUSER</button></span>':'<small>Invitation envoyée</small>')+'</div>').join(''):'')
  + '<button style="width:100%;margin:12px 0;background:#83e83d;color:#080808" data-ha="bot">JOUER CONTRE HELLX</button>'
  + (s.g?.bot&&s.g.status==='done'?'<h3>'+ (s.g.score_a===7?'VICTOIRE !':'HELLX A GAGNÉ')+' — '+s.g.score_a+' : '+s.g.score_b+'</h3>':'')
  +'<h3>MEMBRES EN LIGNE ('+members.length+')</h3>'
  +(members.length?members.map(m=>'<div class="ha-row"><strong><i class="ha-dot"></i>'+esc(m.pseudo)+'</strong><button data-ha="new" data-opponent="'+esc(m.pseudo)+'">DÉFIER</button></div>').join(''):'<p>Aucun autre membre actuellement en ligne.</p>')
  +(done.length?'<h3>DERNIERS DUELS</h3>'+done.map(g=>'<div class="ha-row"><strong>'+esc(g.opponent)+'</strong><span>'+g.score_a+' – '+g.score_b+'</span></div>').join(''):'')
  +'<small>Connexion Internet nécessaire. Scores du Puissance 4 inchangés.</small>';
}
function status(text){const el=s.root?.querySelector('.ha-status');if(el)el.textContent=text}
function click(e){
 const b=e.target.closest('[data-ha]');if(!b)return;
 if(b.dataset.ha==='close'){close();return}
 if(b.dataset.ha==='bot'){disconnect();s.g={id:'bot',bot:true,status:'active',me_side:1,opponent:'HELLX',score_a:0,score_b:0};reset();s.botSkill=Math.random();s.botNext=0;s.subscribed=true;render();return}
 if(s.g?.bot){s.g=null;s.subscribed=false;}
 if(b.dataset.ha==='new'){action('new',{opponent:b.dataset.opponent});return}
 if(['accept','decline'].includes(b.dataset.ha)){s.selected=b.dataset.id;action(b.dataset.ha,{id:b.dataset.id})}
}
function library(){
 if(window.supabase?.createClient)return Promise.resolve();
 if(window.__hellAirLibrary)return window.__hellAirLibrary;
 window.__hellAirLibrary=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.10';
  script.onload=()=>window.supabase?.createClient?resolve():reject(Error('Module temps réel indisponible'));
  script.onerror=()=>reject(Error('Connexion temps réel impossible'));
  document.head.appendChild(script);
 });
 return window.__hellAirLibrary;
}
function send(event,payload){
 if(!s.channel||!s.subscribed)return;
 s.channel.send({type:'broadcast',event,payload}).catch(()=>{});
}
function disconnect(){
 s.subscribed=false;if(s.channel&&s.client)s.client.removeChannel(s.channel);
 s.channel=null;s.channelId=null;
}
function connect(gameId){
 if(s.channelId===gameId&&s.channel)return;
 disconnect();s.channelId=gameId;
 library().then(()=>{
  if(!s.open||s.g?.id!==gameId)return;
  s.client=s.client||window.supabase.createClient(API,KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const ch=s.client.channel('hell-air-'+gameId,{config:{broadcast:{self:false,ack:false}}});
  s.channel=ch;
  ch.on('broadcast',{event:'paddle'},({payload})=>{
   if(s.g?.me_side!==1||!Number.isFinite(payload?.x)||!Number.isFinite(payload?.y))return;
   s.other.x=clamp(payload.x,PR+4,W-PR-4);s.other.y=clamp(payload.y,PR+4,H/2-PR-6);s.guestSeen=Date.now();s.guestReady=true;
  });
  ch.on('broadcast',{event:'frame'},({payload})=>{
   if(s.g?.me_side!==2||!payload||!Number.isInteger(payload.seq)||payload.seq<=s.lastSeq)return;
   const p=payload.p;if(!Array.isArray(p)||p.length!==6||!p.every(Number.isFinite))return;
   s.lastSeq=payload.seq;s.remote=p;s.remoteAt=performance.now();
   s.paddle[0].x=p[4];s.paddle[0].y=p[5];
  });
  ch.on('broadcast',{event:'hello'},()=>{if(s.g?.me_side===1){s.guestReady=true;s.guestSeen=Date.now();s.lastFrame=0;sendFrame()}else if(s.g?.me_side===2){send('hello',{})}});
  ch.on('broadcast',{event:'goal'},()=>poll());
  ch.subscribe(name=>{
   if(s.channel!==ch)return;
   s.subscribed=name==='SUBSCRIBED';
   if(s.subscribed){send('hello',{})}
   else status('Reconnexion en cours…');
  });
 }).catch(e=>{if(s.open){s.error=e.message;status(e.message)}});
}
function sendFrame(){
 if(!s.subscribed||s.g?.me_side!==1)return;
 const p=s.puck;
 send('frame',{seq:++s.seq,p:[p.x,p.y,p.vx,p.vy,s.paddle[0].x,s.paddle[0].y]});
}
function goal(side){
 if(s.g?.bot){const g=s.g;if(g.status!=='active')return;g[side===1?'score_a':'score_b']++;if(Math.max(g.score_a,g.score_b)>=7){g.status='done';s.subscribed=false;window.HellxTelemetry?.gameResult('HELL AIR',g.score_a===7?'win':'loss');}s.puck={x:160,y:270,vx:(Math.random()>.5?1:-1)*145,vy:side===1?-230:230};s.freezeUntil=performance.now()+900;render();return;}
 if(s.scoreBusy||!s.g||s.g.me_side!==1)return;
 s.paused=true;s.scoreBusy=true;
 const id=s.g.id,a=s.g.score_a+(side===1?1:0),b=s.g.score_b+(side===2?1:0);
 status('BUT !');
 rpc('score',{id,a,b}).then(data=>{
  if(!s.open||s.g?.id!==id)return;
  apply(data);send('goal',{a,b});
  s.puck={x:160,y:270,vx:(Math.random()>.5?1:-1)*145,vy:side===1?-230:230};
  s.freezeUntil=performance.now()+1150;s.paused=false;
 }).catch(e=>{status('Score à confirmer : '+e.message);poll()})
 .finally(()=>{s.scoreBusy=false});
}
function hit(o,side){
 const p=s.puck,dx=p.x-o.x,dy=p.y-o.y,dist=Math.hypot(dx,dy),minimum=R+PR;
 if(dist>=minimum)return;
 const nx=dx/(dist||1),ny=dy/(dist||1),speed=clamp(Math.hypot(p.vx,p.vy)+24,230,680);
 p.x=o.x+nx*minimum;p.y=o.y+ny*minimum;
 p.vx=clamp(nx*speed+(o.x-o.oldX)*4,-570,570);
 p.vy=side===1?-Math.abs(ny*speed||230):Math.abs(ny*speed||230);
 const length=Math.hypot(p.vx,p.vy);p.vx=p.vx/length*speed;p.vy=p.vy/length*speed;
 tone(170,.06);
}
function physics(dt,now){
 const own=s.paddle[0],away=s.paddle[1];
 own.oldX=own.x;away.oldX=away.x;
 own.x=clamp(s.target.x,PR+4,W-PR-4);own.y=clamp(s.target.y,H/2+PR+6,H-PR-5);
 if(s.g.bot){if(now>(s.botNext||0)){const p=s.puck;const skill=clamp(.65+(s.botSkill-.5)*.4+(s.g.score_a-s.g.score_b)*.035,.35,.9);s.botNext=now+100+(1-skill)*240;const error=(Math.random()-.5)*(1-skill)*180;s.other.x=clamp(p.x+(p.vy<0?p.vx*Math.max(0,(p.y-65)/Math.max(1,-p.vy))*.55:0)+error,29,291);s.other.y=p.y<220?clamp(p.y-30,30,225):65;}s.guestReady=true;s.guestSeen=Date.now();}
 away.x+=(s.other.x-away.x)*clamp(dt*(s.g.bot?5:24),0,1);
 away.y+=(s.other.y-away.y)*clamp(dt*24,0,1);
 if(s.paused||s.scoreBusy||now<s.freezeUntil||!s.guestReady||Date.now()-s.guestSeen>4500)return;
 const p=s.puck,steps=Math.max(1,Math.ceil(dt/.008));
 for(let step=0;step<steps;step++){
  const h=dt/steps;p.x+=p.vx*h;p.y+=p.vy*h;
  if(p.x<R){p.x=R;p.vx=Math.abs(p.vx)}
  if(p.x>W-R){p.x=W-R;p.vx=-Math.abs(p.vx)}
  if(p.y<R&&!(p.x>105&&p.x<215)){p.y=R;p.vy=Math.abs(p.vy)}
  if(p.y>H-R&&!(p.x>105&&p.x<215)){p.y=H-R;p.vy=-Math.abs(p.vy)}
  hit(own,1);hit(away,2);
  if(p.y<-R&&p.x>105&&p.x<215){goal(1);return}
  if(p.y>H+R&&p.x>105&&p.x<215){goal(2);return}
 }
}
function tone(hz,duration){
 try{
  if(!s.context||s.context.state!=='running')return;
  const c=s.context,o=c.createOscillator(),g=c.createGain(),t=c.currentTime;
  o.type='triangle';o.frequency.value=hz;g.gain.setValueAtTime(.055,t);
  g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(c.destination);
  o.start(t);o.stop(t+duration);
 }catch(_){}
}
function draw(){
 if(!s.open||!s.g||!s.root)return;
 const c=s.root.querySelector('canvas'),ctx=c.getContext('2d');if(!ctx)return;
 ctx.clearRect(0,0,W,H);
 const gradient=ctx.createLinearGradient(0,0,0,H);
 gradient.addColorStop(0,'#10180d');gradient.addColorStop(.5,'#030703');gradient.addColorStop(1,'#10180d');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
 ctx.strokeStyle='#376a2d';ctx.lineWidth=2;
 for(let x=40;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}
 ctx.strokeStyle='#74b754';ctx.strokeRect(10,10,W-20,H-20);
 ctx.beginPath();ctx.moveTo(10,270);ctx.lineTo(310,270);ctx.stroke();
 ctx.beginPath();ctx.arc(160,270,50,0,Math.PI*2);ctx.stroke();
 ctx.strokeStyle='#f85454';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(105,10);ctx.lineTo(215,10);ctx.stroke();
 ctx.strokeStyle='#a5ff58';ctx.beginPath();ctx.moveTo(105,H-10);ctx.lineTo(215,H-10);ctx.stroke();
 ctx.fillStyle='#15351b';ctx.font='900 25px system-ui';ctx.textAlign='center';ctx.fillText('HELLXBONE',160,276);
 ctx.save();
 if(s.g.me_side===2){ctx.translate(W,H);ctx.rotate(Math.PI)}
 function disc(x,y,r,base,glow){
  ctx.save();ctx.shadowBlur=15;ctx.shadowColor=glow;
  const grad=ctx.createRadialGradient(x-r*.35,y-r*.4,2,x,y,r);
  grad.addColorStop(0,'#fff');grad.addColorStop(.22,base);grad.addColorStop(1,'#111');
  ctx.fillStyle=grad;ctx.strokeStyle=glow;ctx.lineWidth=3;
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
 }
 disc(s.paddle[0].x,s.paddle[0].y,PR,'#9bff54','#9cff43');
 disc(s.paddle[1].x,s.paddle[1].y,PR,'#ff6464','#ff5454');
 disc(s.puck.x,s.puck.y,R,'#ddd','#ffffff');
 ctx.restore();
}
function frame(now){
 if(!s.open)return;
 const dt=clamp((now-s.last)/1000,0,.033);s.last=now;
 if(s.g?.status==='active'&&s.subscribed){
  if(s.g.me_side===1){
   physics(dt,now);
   if(!s.g.bot&&(!s.guestReady||Date.now()-s.guestSeen>4500))status('En attente de l’autre joueur…');
   if(now-s.lastFrame>40){sendFrame();s.lastFrame=now}
  }else{
   s.paddle[1].x=s.target.x;s.paddle[1].y=s.target.y;
   if(now-s.lastHeartbeat>900){s.lastHeartbeat=now;send('paddle',s.target)}
   if(s.remote){
    const t=clamp((now-s.remoteAt)/1000,0,.09);
    s.puck.x=clamp(s.remote[0]+s.remote[2]*t,R,W-R);
    s.puck.y=clamp(s.remote[1]+s.remote[3]*t,-R,H+R);
   }
   if(s.remote&&now-s.remoteAt>450)status('Synchronisation ralentie…');
  }
  draw();
 }
 s.raf=requestAnimationFrame(frame);
}
function open(){
 mount();if(s.open)return;
 s.open=true;s.g=null;s.data=null;s.selected=null;s.error='';
 s.oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
 s.root.classList.add('visible');
 try{s.context=s.context||new(window.AudioContext||window.webkitAudioContext)();s.context.resume().catch(()=>{})}catch(_){}
 render();poll();s.timer=setInterval(()=>{if(!document.hidden)poll()},2800);
 s.last=performance.now();s.raf=requestAnimationFrame(frame);
 window.HellxTelemetry?.gameStart('HELL AIR');
}
function close(){
 if(!s.open)return;s.open=false;clearInterval(s.timer);cancelAnimationFrame(s.raf);
 disconnect();s.g=null;s.selected=null;s.root.classList.remove('visible');
 document.body.style.overflow=s.oldOverflow;
 window.HellxTelemetry?.gameEnd('HELL AIR');
}
document.addEventListener('click',e=>{if(e.target.closest('[data-hell-air-open]')){e.preventDefault();open()}});
document.addEventListener('visibilitychange',()=>{if(s.open&&!document.hidden){s.last=performance.now();poll()}});
window.HellAir={open,close,loadRealtime:library};
if(new URLSearchParams(location.search).get('game')==='hell-air'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(open,150),{once:true});
 else setTimeout(open,150);
}
})();