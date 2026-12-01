(()=>{'use strict';
const config=window.HELLXBONE_LEADERBOARD;
let month='',text='',fetchedAt=0,pending=false;
function previousMonth(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit'}).formatToParts(now);
 const year=Number(parts.find(p=>p.type==='year').value),m=Number(parts.find(p=>p.type==='month').value);
 return new Date(Date.UTC(year,m-2,1)).toISOString().slice(0,10);
}
function label(key){return new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(key+'T12:00:00Z')).toUpperCase()}
function draw(){
 document.querySelectorAll('.riff-last-winner,.hx-winner-led').forEach(el=>{
  el.setAttribute('aria-label',text);
  const targets=el.matches('.hx-winner-led')?el.querySelectorAll('span'):[el];
  targets.forEach(target=>{const value=el.matches('.hx-winner-led')?text+' · ':text;if(target.textContent!==value)target.textContent=value});
 });
}
async function refresh(){
 const key=previousMonth();
 if(month!==key){month=key;fetchedAt=0;text='🏆 '+label(key)+' · CHARGEMENT DU VAINQUEUR…'}
 draw();
 if(pending||Date.now()-fetchedAt<60000)return;
 pending=true;
 try{
  if(!config?.url||!config?.anonKey)throw Error('Configuration indisponible');
  const r=await fetch(config.url+'/rest/v1/riff_previous_month_winner?select=month_start,player_name,score',{headers:{apikey:config.anonKey},cache:'no-store'});
  if(!r.ok)throw Error('HTTP '+r.status);
  const rows=await r.json();
  if(key!==previousMonth())return;
  const winner=rows.find(row=>row.month_start===key);
  text=winner?'🏆 VAINQUEUR MEGA RIFF '+label(key)+' : '+winner.player_name+' · '+Number(winner.score).toLocaleString('fr-FR')+' POINTS · BRAVO !':'🏆 '+label(key)+' · AUCUN SCORE ENREGISTRÉ';
  fetchedAt=Date.now();
 }catch(error){text='🏆 '+label(key)+' · RÉSULTAT TEMPORAIREMENT INDISPONIBLE';fetchedAt=Date.now()-45000;console.warn('Résultat mensuel MEGA RIFF',error)}
 finally{pending=false;draw()}
}
new MutationObserver(()=>{draw()}).observe(document.body,{childList:true,subtree:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
setInterval(refresh,60000);refresh();
})();
