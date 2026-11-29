/* HELLXBONE — sessions actives. Liaison au membre uniquement avec son accord. */
(function(){
'use strict';
if(!window.crypto || !crypto.randomUUID || !window.fetch)return;
const VISITOR='hellx-analytics-visitor-v1';
const CONSENT='hellx-member-stats-consent-v1';
const DEVICE='hellx-club-device-v1';
const MEMBER='hellxbone-member-v1';
const endpoint='https://ldibykpitjutratyqqax.supabase.co/rest/v1/hellx_visit_events';
const apikey='sb_publishable_YIL89sE8bNs9jQ_az-ClkA_Wq-80zKv';
const validUUID=s=>typeof s==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const set=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
function announceConsent(){window.dispatchEvent(new CustomEvent('hellx-stats-consent-change',{detail:{enabled:get(CONSENT)==='yes'}}));}
function changeConsent(accepted){set(CONSENT,accepted?'yes':'no');announceConsent();send();updateConsentControl();}

// Explicit request from the HELLXBONE account owner to include his activity.
// Apply once; subsequent changes in the app remain authoritative.
function applyOwnerStatsRequest(){
 let account;try{account=JSON.parse(get(MEMBER)||'null')}catch(e){}
 const marker='hellx-owner-stats-request-20261129';
 if(get(marker)==='done'||!account?.synced||!validUUID(get(DEVICE))||String(account.name||'').trim().toUpperCase()!=='HELLXBONE')return;
 set(marker,'done');
 changeConsent(true);
}

window.HellxStatsConsent={get enabled(){return get(CONSENT)==='yes'},set:changeConsent};
let visitor=get(VISITOR);
if(!validUUID(visitor)){visitor=crypto.randomUUID();set(VISITOR,visitor);}
const visit=crypto.randomUUID();
let activeMs=0,since=document.visibilityState==='visible'?Date.now():null,lastSent=-1,lastMember='';
function seconds(){return Math.min(86400,Math.floor((activeMs+(since===null?0:Date.now()-since))/1000));}
function member(){
 if(get(CONSENT)!=='yes')return null;
 let record;try{record=JSON.parse(get(MEMBER)||'null')}catch(e){}
 const id=get(DEVICE);
 return record && record.synced && validUUID(id)?id:null;
}
function send(){
 const s=seconds(),id=member();
 if(s===lastSent && (id||'')===lastMember)return;
 lastSent=s;lastMember=id||'';
 const payload={visit_id:visit,visitor_id:visitor,active_seconds:s};
 if(id)payload.member_id=id;
 fetch(endpoint,{method:'POST',keepalive:true,headers:{apikey,'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify(payload)}).then(r=>{if(!r.ok)lastSent=-1}).catch(()=>{lastSent=-1});
}
function consentBanner(){
 if(get(CONSENT)!==null || !get(DEVICE))return;
 let record;try{record=JSON.parse(get(MEMBER)||'null')}catch(e){}
 if(!record || !record.synced)return;
 if(document.getElementById('hellx-stats-consent'))return;
 const wrap=document.createElement('aside');
 wrap.id='hellx-stats-consent';
 wrap.setAttribute('role','group');
 wrap.setAttribute('aria-label','Mes statistiques de fréquentation');
 wrap.style.cssText='position:fixed;bottom:12px;left:12px;right:12px;max-width:540px;margin:auto;z-index:2147483600;background:#121612;color:white;border:2px solid #91ff52;border-radius:14px;padding:16px;box-shadow:0 2px 30px #000;font:15px/1.5 system-ui';
 const label=document.createElement('p');
 label.textContent='HELLXBONE : acceptes-tu que ton temps de visite, les jeux auxquels tu joues et les radios que tu écoutes soient associés à ton pseudo dans les statistiques privées du club ? C’est facultatif. Sans accord, ces activités restent anonymes.';
 label.style.margin='0 0 12px';
 const yes=document.createElement('button'),no=document.createElement('button');
 yes.textContent='J’accepte';no.textContent='Non merci';
 for(const b of [yes,no])b.style.cssText='padding:10px 16px;margin:3px;border-radius:8px;border:1px solid #91ff52;font-weight:bold;cursor:pointer';
 yes.style.background='#91ff52';no.style.background='#292929';no.style.color='#fff';
 yes.addEventListener('click',()=>{changeConsent(true);wrap.remove();});
 no.addEventListener('click',()=>{changeConsent(false);wrap.remove();});
 wrap.append(label,yes,no);document.body.append(wrap);
}
// A voluntary, reversible setting in the app, even for members who declined the first prompt.
function updateConsentControl(){
 const mount=document.getElementById('hellx-stats-consent-setting');
 if(!mount)return;
 const b=mount.querySelector('button'),status=mount.querySelector('[data-status]');
 const state=get(CONSENT);
 if(b)b.textContent=state==='yes'?'DÉSACTIVER LE SUIVI PAR PSEUDO':'ACTIVER LE SUIVI PAR PSEUDO';
 if(status)status.textContent=state==='yes'?'Suivi par pseudo actif pour tes prochaines parties et écoutes.':'Tes jeux et écoutes restent anonymes.';
}
function mountConsentControl(){
 let record;try{record=JSON.parse(get(MEMBER)||'null')}catch(e){}
 if(!record?.synced||!validUUID(get(DEVICE)))return;
 if(document.getElementById('hellx-stats-consent-setting')){updateConsentControl();return;}
 // Optional control displayed in the main app, without a blocking overlay.
 const target=document.getElementById('app');
 if(!target)return;
 const section=document.createElement('section');
 section.id='hellx-stats-consent-setting';
 section.setAttribute('aria-label','Confidentialité des statistiques HELLXBONE');
 section.style.cssText='max-width:620px;margin:18px auto;padding:13px;border:1px solid #416347;border-radius:12px;background:#0b130d;color:#d2e8d2;font:14px/1.45 system-ui;text-align:center';
 const label=document.createElement('div');label.textContent='Mes statistiques HELLXBONE';
 label.style.cssText='font-weight:750;color:#a6fb8f;margin-bottom:5px';
 const status=document.createElement('p');status.dataset.status='';status.style.margin='7px 0';
 const button=document.createElement('button');button.type='button';
 button.style.cssText='padding:10px 12px;border:1px solid #8dee72;border-radius:8px;background:#18271a;color:#c6ffb5;font-weight:700;cursor:pointer;max-width:100%';
 button.addEventListener('click',()=>{if(get(CONSENT)==='yes')changeConsent(false);else if(confirm('Associer désormais tes jeux, radios et temps de visite à ton pseudo dans les statistiques privées HELLXBONE ? Tu peux désactiver ce suivi ici à tout moment.'))changeConsent(true)});
 const note=document.createElement('small');note.textContent='Facultatif. Les activités précédemment anonymes ne sont pas attribuées rétroactivement.';
 note.style.cssText='display:block;color:#aebcaf;margin-top:8px';
 section.append(label,status,button,note);
 target.append(section);updateConsentControl();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountConsentControl);else mountConsentControl();
window.addEventListener('hellx-member-synced',()=>{mountConsentControl();setTimeout(mountConsentControl,200)});
window.addEventListener('hellx-stats-consent-change',updateConsentControl);
// Mounted after the member session is validated; avoid observing UI redraws.
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='hidden'){if(since!==null){activeMs+=Date.now()-since;since=null;}send();}
 else if(since===null){since=Date.now();consentBanner();}
});
window.addEventListener('pagehide',()=>{if(since!==null){activeMs+=Date.now()-since;since=null;}send();});
window.addEventListener('hellx-member-synced',()=>{consentBanner();send();});
document.addEventListener('DOMContentLoaded',()=>{consentBanner();});
applyOwnerStatsRequest();
window.addEventListener('hellx-member-synced',applyOwnerStatsRequest);
send();
setInterval(()=>{if(document.visibilityState==='visible')send();},30000);
})();
