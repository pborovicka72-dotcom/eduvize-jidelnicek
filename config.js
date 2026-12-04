'use strict';
const $=id=>document.getElementById(id),ids=['provider','canteen','name','days','allergens','showTime','viewMode'];
const saved={}; // No automatic browser draft restore; cloud profiles remain authoritative.
const query=new URLSearchParams(location.search);
for(const id of ids){const value=query.has(id)?query.get(id):saved[id];if(value!==undefined){if(['allergens','showTime'].includes(id))$(id).checked=value===true||value==='1';else $(id).value=value;}}
if(!$('days').value)$('days').value='5';
if(query.get('presentation')==='day')$('days').value='1';
function values(){return {...Object.fromEntries(ids.map(id=>[id,['allergens','showTime'].includes(id)?$(id).checked:$(id).value.trim()])),presentation:'overview'};}
function output(){const u=new URL('index.html',location.href);for(const [k,v]of Object.entries(values()))u.searchParams.set(k,typeof v==='boolean'?(v?'1':'0'):v);return EduvizeOutputModes.url(u,$('viewMode').value).href;}
function validSource(provider,source){if(provider==='strava'||provider==='ejidelnicek')return /^\d{4,6}$/.test(source);if(provider!=='icanteen')return false;if(/^\d{4,6}$/.test(source))return true;try{const u=new URL(source);return u.protocol==='https:'&&!!u.hostname&&!!u.pathname&&!u.username&&!u.password&&!u.search&&!u.hash}catch{return false}}
function validate(){if(!validSource($('provider').value,$('canteen').value.trim()))throw Error($('provider').value==='icanteen'?'Zadejte kód jídelny nebo její veřejnou HTTPS adresu.':'Číslo jídelny musí mít 4 až 6 číslic.');window.EduvizeMenuOutputSettings.payload({values:values()});}
function syncSource(){const icanteen=$('provider').value==='icanteen';$('canteen-label').textContent=icanteen?'Kód jídelny nebo HTTPS adresa':'Číslo jídelny';$('canteen').inputMode=icanteen?'url':'numeric';$('canteen').placeholder=icanteen?'0340 nebo https://strav.nasejidelna.cz/0340':$('provider').value==='ejidelnicek'?'Například 11260':'Například 11592';}syncSource();
const preview=EduvizeEditorialAdmin.mount({mode:$('viewMode'),url:output,key:'eduvize-menu-segment',host:document.querySelector('.edu-output-section'),allowed:window.EduvizeNSPPicker.contentAllowed,preservePreview:true,reuseGeometryChanges:true,reusePresentationChanges:false,onPreviewContext:(frame,url)=>frame.contentWindow?.postMessage({type:'eduvize-menu-preview-segment',url},location.origin)});
let menuRequest=0,menuTimer,menuController;
async function loadMenu(){
 const request=++menuRequest;
 clearTimeout(menuTimer);menuController?.abort();
 $('retry-menu').hidden=true;
  if(!validSource($('provider').value,$('canteen').value.trim())){$('status').textContent='Zadejte číslo nebo adresu jídelny.';return;}
 try{
  validate();
  menuController=new AbortController();
  $('status').textContent='Načítám jídelníček…';
  const response=await fetch('/jidelnicek/api/menu?'+new URLSearchParams({provider:$('provider').value,canteen:$('canteen').value.trim()}),{signal:menuController.signal});
  const data=await response.json();
  if(request!==menuRequest)return;
  if(!response.ok)throw Error(data.detail||'Jídelníček se nepodařilo načíst.');
  $('status').textContent=data.days.length?'Načteno '+data.days.length+' dnů. Nejbližší jídelníček: '+new Date(data.days[0].date+'T12:00:00').toLocaleDateString('cs-CZ')+'.'+(data.stale?' '+data.warning:''):'Jídelna zatím nezveřejnila jídelníček pro následující dny.';
  preview.refresh();
 }catch(error){
  if(request!==menuRequest||error.name==='AbortError')return;
  $('status').textContent=error.message;
  $('retry-menu').hidden=!validSource($('provider').value,$('canteen').value.trim());
 }
}
function scheduleMenu(){
 ++menuRequest;menuController?.abort();clearTimeout(menuTimer);
 $('retry-menu').hidden=true;
 $('status').textContent='';
 menuTimer=setTimeout(loadMenu,500);
}
$('retry-menu').onclick=loadMenu;
// Draft source values belong to this editor session and the selected school profile.
const sourceDrafts=new Map();
let sourceProvider='',sourceScope='';
function currentSourceScope(){const status=window.EduvizeAdminAuth?.status?.();return (status?.schoolId||'')+':'+(status?.profileId||'');}
function resetSourceDrafts(){sourceDrafts.clear();sourceProvider=$('provider').value;sourceScope=currentSourceScope();sourceDrafts.set(sourceProvider,$('canteen').value);}
resetSourceDrafts();
$('canteen').addEventListener('input',()=>{sourceDrafts.set(sourceProvider,$('canteen').value);scheduleMenu();});
$('provider').addEventListener('change',event=>{
 const next=$('provider').value;
 if(event.isTrusted){
  if(sourceScope!==currentSourceScope()){sourceDrafts.clear();sourceScope=currentSourceScope();}
  sourceDrafts.set(sourceProvider,$('canteen').value);
  $('canteen').value=sourceDrafts.get(next)??'';
 }
 sourceProvider=next;syncSource();scheduleMenu();
});

// Persist the same public menu settings in the shared school/screen profile.
window.EduvizeProfileAdapter={
 app:'menu',
 onProfileReady:()=>{if(sourceScope!==currentSourceScope())resetSourceDrafts();loadMenu();},
 validate:()=>{validate();window.EduvizeMenuOutputSettings.capture({segment:window.EduvizeProfiles.segment()});},
 read:()=>{const native={schemaVersion:1,publicOutput:true,values:values(),segment:window.EduvizeProfiles.segment()};try{return window.EduvizeMenuOutputSettings.save(native,window.EduvizeMenuOutputSettings.capture(native));}catch{return {...native,presentation:null};}},
 apply:async config=>{
  const envelope=config;config=window.EduvizeMenuOutputSettings.native(config);
  if(config?.schemaVersion!==1||!config.values||!validSource(config.values.provider||'strava',String(config.values.canteen||'')))throw Error('Neplatné nastavení jídelníčku.');
  const savedPresentation=config.presentation||envelope.presentation?window.EduvizeMenuOutputSettings.storedPresentation(envelope):null;
  if(savedPresentation?.mode==='kiosk'){
   const {width,height,orientation}=savedPresentation.geometry;
   if(window.EduvizeSegmentSelection?.setKioskGeometry?.({width,height,orientation})!==true)throw Error('Uložené rozměry kiosku nyní nelze obnovit. Aktualizujte společný náhled.');
  }
  window.EduvizeProfiles.fields(ids).apply({showTime:false,...config.values,days:config.values.presentation==='day'?'1':config.values.days});
  resetSourceDrafts();syncSource();window.EduvizeProfiles.applySegment(config.segment);
  if(savedPresentation){
   const p=savedPresentation;
   $('viewMode').value=p.mode;
   window.EduvizeOutputModes.setInteraction?.(p.interaction,{notify:false});
   if(p.mode==='kiosk')window.EduvizeOutputModes.setKioskLayout?.(p.kioskLayout,{notify:false});
  }
  preview.refresh();
 }
};
window.EduvizeProfileAdapter.previewDraftUrl=()=>{validate();const url=new URL(window.EduvizeSegmentSelection.url(),location.href);url.searchParams.set('preview','1');return url;};
window.dispatchEvent(new Event('eduvize-profile-adapter-ready'));
