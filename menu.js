'use strict';
const published=document.documentElement.dataset.menuPublished==='true';
const p=published?new URLSearchParams():new URLSearchParams(location.search),$=id=>document.getElementById(id);
const nativePreviewHost=!published&&p.has('edu-menu-preview-viewport');
if(published)document.documentElement.dataset.menuPublicBooted='true';
let mode=published?'web':EduvizeOutputModes.mode();
let publication=null,publicationSignal=null,publicationRun=0,outputRuntime=null;
const ownedViewport=published&&window.frameElement?.dataset.eduMenuViewport==='1';
function embeddedKiosk(){
 if(!published||window.parent===window)return false;
 try{return !!window.parent.EduvizeKioskCanonicalRuntime?.embeddedPresentationFor(window);}catch{return false;}
}
let viewportFrame=null,viewportHost=null;
document.documentElement.dataset.outputMode=mode;
let canteen=p.get('canteen')||'',provider=p.get('provider')||'strava',presentation='overview',days=p.get('presentation')==='day'?1:Math.max(1,Math.min(10,Number(p.get('days'))||5)),showAllergens=p.get('allergens')!=='0';
let data=null,signature='',pending=false,anchor='',timer=null;
// The public template is inert until verified content and presentation can be committed together.
let publicationStyles=null;
function publicationState(state,message='Načítám jídelníček…'){
 if(!published)return;
 document.documentElement.dataset.menuPublicPhase=state;
 const status=$('menu-public-status');
 if(state==='ready'||state==='viewport')document.documentElement.dataset.menuPublicReady=state;
 else delete document.documentElement.dataset.menuPublicReady;
 if(status){status.hidden=state==='ready'||state==='viewport';status.textContent=message;}
}
function previewState(state,message=''){
 if(published)return;
 document.documentElement.dataset.menuPreviewPhase=state;
 if(state==='error')document.documentElement.dataset.menuPreviewError=message;
 else delete document.documentElement.dataset.menuPreviewError;
}
function reportPreviewResult(result,error){
 if(published||p.get('preview')!=='1'||window.top===window)return;
 window.top.postMessage({type:'eduvize-menu-preview-result',loadId:p.get('edu-menu-load-id')||'',provider,canteen,
  ...(error?{error:String(error)}:{days:result.days.length,firstDate:result.days[0]?.date||'',stale:result.stale,warning:result.warning||''})},location.origin);
}
function removePublicationMarkup(){
 $('menu-app')?.remove();document.querySelector('.edu-web-header')?.remove();
}
function mountPublicationMarkup(){
 if(document.documentElement.dataset.menuPublicBootError==='true')throw Error('Výstup jídelníčku se nepodařilo spustit. Obnovte stránku.');
 if(!$('menu-app')){
  const template=$('menu-public-template');
  if(!template?.content)throw Error('Šablona jídelníčku není dostupná. Obnovte stránku.');
  document.body.insertBefore(template.content.cloneNode(true),$('menu-public-status'));
 }
 window.EduvizeOutputIntegrity.applyMenuPublication();
}
function waitForPublicationStyles(){
 if(!publicationStyles){
  publicationStyles=Promise.all([...document.querySelectorAll('link[rel="stylesheet"]')].map(link=>{
   if(link.sheet)return Promise.resolve();
   return new Promise((resolve,reject)=>{
    let timer;
    const done=error=>{clearTimeout(timer);link.removeEventListener('load',loaded);link.removeEventListener('error',failed);error?reject(error):resolve();};
    const loaded=()=>done(),failed=()=>done(Error('Vzhled jídelníčku se nepodařilo načíst. Obnovte stránku.'));
    link.addEventListener('load',loaded,{once:true});link.addEventListener('error',failed,{once:true});timer=setTimeout(failed,8000);
    if(link.sheet)loaded();
   });
  })).then(()=>document.fonts?.ready).catch(error=>{publicationStyles=null;throw error;});
 }
 return publicationStyles;
}
const sentenceStart=text=>text==null?'':String(text).replace(/^(\s*)(\p{L})/u,(_,space,letter)=>space+letter.toLocaleUpperCase('cs'));
const make=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=sentenceStart(text);if(cls)el.className=cls;return el;};
function allDays(){return data.days.slice(0,days).map((day,index)=>EduvizeMealPresentation.prepareDay(day,index,data.today));}
function geometry(){
 const fixed=published&&window.EduvizePublishedOutput?.metrics.geometry;
 const width=fixed?.width||innerWidth,height=fixed?.height||innerHeight;
 if(published){const app=$('menu-app'),fixedMode=mode!=='web';
  app.style.width=fixedMode?width+'px':'';app.style.height=fixedMode?height+'px':'';
  app.style.transformOrigin='top left';app.style.transform=fixedMode?'scale('+Math.min(innerWidth/width,innerHeight/height)+')':'';
  document.body.style.overflow=fixedMode?'hidden':'';
 }
 const g=EduvizeSegmentProfile.resolve(width,height),profile=EduvizeMealBoard.profile(width,height,mode);
 document.documentElement.style.setProperty('--menu-gap',profile.gap+'px');
 document.documentElement.style.setProperty('--meal-gap',profile.gap+'px');
 document.documentElement.style.setProperty('--meal-body',profile.body+'px');
 if(mode==='nsp'&&height>width){
  if(profile.first>=2){profile.first=2;profile.later=2;profile.stacked=true;}
  profile.horizontal=false;
 }
 else if(mode==='kiosk'&&profile.first>=2)profile.horizontal=true;
 document.documentElement.dataset.mealHorizontal=String(profile.horizontal);
 document.documentElement.dataset.mealWide=String(profile.horizontal&&g.width>=1500);
 document.documentElement.dataset.mealCompact=String(mode!=='web'&&(g.ratio>=2.7||g.width<=1200&&g.height<=720));
 EduvizeOutputHeader.update();return profile;
}
function render(){
 if(viewportFrame||published&&!$('menu-app'))return;
 if(!data)return;clearInterval(timer);const profile=geometry(),selected=allDays(),host=$('menu-content');
 if(mode==='kiosk'&&document.documentElement.dataset.kioskHeader==='dark'&&profile.horizontal===false&&innerWidth>=2400&&innerHeight>=1100){profile.first=4;profile.later=4;}
 $('menu-title').textContent='Jídelníček';$('menu-subtitle').textContent=p.get('name')||(provider==='icanteen'&&canteen.startsWith('https://')?'Jídelna iCanteen':'Jídelna '+canteen);

 if(!selected.length){host.replaceChildren(make('p','Jídelna zatím nezveřejnila jídelníček pro následující dny.','menu-empty'));return;}
 const options={paths:EduvizeMeals.paths,allergens:showAllergens,horizontal:profile.horizontal};
 const stacked=profile.stacked===true||mode!=='web'&&profile.first>=2&&profile.horizontal;
 if(mode==='nsp'&&profile.first>=2)profile.later=Math.min(profile.later,profile.first);
 function draw(target,group){const board=EduvizeMealBoard.render(target,group,options);board.classList.toggle('menu-two-day-stack',stacked&&group.length===2);return board;}
 if(mode==='web'){
  host.replaceChildren();host.className='';
  for(const group of EduvizeMealBoard.pages(selected,profile.first,profile.later))draw(host,group);
  return;
 }
 // Reserve a real pager row before testing full-day cards at their actual dimensions.
 const readOnly=published&&!EduvizeOutputModes.isInteractive();
 const navProbe=make('nav','','edu-pagination'),navButton=make('button','← Předchozí','edu-pagination-button');navButton.hidden=readOnly;navProbe.append(navButton);host.append(navProbe);const navHeight=navProbe.getBoundingClientRect().height;navProbe.remove();
 const available=Math.max(70,host.clientHeight-navHeight-20);
 const probe=make('div','','menu-measure');probe.style.height=available+'px';host.append(probe);
 function fits(group,size){probe.replaceChildren();probe.style.setProperty('--meal-body',size+'px');draw(probe,group);return [...probe.querySelectorAll('.edu-meal-day-body')].every(n=>n.scrollHeight<=n.clientHeight+1)&&[...probe.querySelectorAll('.edu-meal-day')].every(n=>n.scrollHeight<=n.clientHeight+1);}
 const spreads=[];let start=0;const savedAnchor=anchor;let currentPage=0;
 while(start<selected.length){
  let count=Math.min(start===0?profile.first:profile.later,selected.length-start);
  let size=profile.body*(count>=3?.86:1);
  while(count>1){
   const candidate=selected.slice(start,start+count);
   size=profile.body*(count>=3?.86:1);
   while(size>14&&!fits(candidate,size))size=Math.max(14,size-1);
   if(fits(candidate,size))break;
   count--;
  }
  const group=selected.slice(start,start+count);
  size=profile.body*(count>=3?.86:1);
  while(size>14&&!fits(group,size))size=Math.max(14,size-1);
  spreads.push({days:group,size});start+=count;
 }
 probe.remove();
 // Shared pager preserves manual interaction; restore the day anchor after reflow.
 EduvizePagedPanel.mount(host,spreads,{key:provider+':'+canteen+':'+presentation+':'+days,fit:false,render:(sheet,page)=>{sheet.style.setProperty('--meal-body',page.size+'px');draw(sheet,page.days);},onPageChange:i=>{currentPage=i;anchor=spreads[i]?.days[0].date||'';}});
 const nav=host.querySelector('.edu-pagination');
 $('menu-source').querySelector('.edu-pagination')?.remove();$('menu-source').append(nav);
 if(readOnly)for(const button of nav.querySelectorAll('button'))button.hidden=true;
 const target=spreads.findIndex(page=>page.days.some(day=>day.date===savedAnchor));
 if(target>=0){const controls=nav.querySelectorAll('button');while(currentPage>target)controls[0].click();while(currentPage<target)controls[1].click();}
 // Published mode uses the registry presentation, never browser preferences.
 // The shared pager also advances read-only published pages.

}
async function load(){
 if(nativePreviewHost||pending||viewportFrame||published&&(!publication||publicationSignal?.aborted))return;pending=true;previewState('loading');
 const run=publicationRun;
 try{let envelope;
  if(published){const client=EduvizeOutputClient.create({origin:location.origin,signal:publicationSignal,fetch:(url,options)=>fetch(url,{...options,credentials:'omit'})});envelope=await client.getPublicData(publication.id);}
  else{const response=await fetch('/jidelnicek/api/menu?'+new URLSearchParams({provider,canteen}),{cache:'no-store',signal:AbortSignal.timeout(15000)});envelope=await response.json();if(!response.ok)throw Error(envelope.detail||'Jídelníček se nepodařilo načíst.');}
  if(published&&(run!==publicationRun||publicationSignal?.aborted))return;
  const result=published?envelope.data:envelope;
  if(published&&(envelope.schemaVersion!==1||typeof envelope.stale!=='boolean'||envelope.complete!==true||result?.provider!==provider||result?.canteen!==canteen||!Array.isArray(result.days)))throw Error('Neplatná data jídelníčku.');
  if(published){await waitForPublicationStyles();await new Promise(resolve=>requestAnimationFrame(resolve));if(run!==publicationRun||publicationSignal?.aborted)return;mountPublicationMarkup();}
  $('message').textContent=result.stale?result.warning:'';$('message').hidden=!result.stale;
  const next=JSON.stringify([result.days,result.today]);data=result;
  const changed=next!==signature;signature=next;
  const providerLabel={strava:'Strava.cz',icanteen:'iCanteen',ejidelnicek:'e-Jídelníček'}[provider]||'Jídelníček';
  const sourceLabel=provider==='icanteen'&&canteen.startsWith('https://')?providerLabel:providerLabel+' · jídelna '+canteen;
  const link=make('a','Zdroj: '+sourceLabel);if(!published||EduvizeOutputModes.isInteractive()){link.href=data.source;link.target='_self';}else{link.setAttribute('aria-disabled','true');link.tabIndex=-1;}const source=make('span','','menu-source-details edu-footer-source');source.setAttribute('data-edu-source-details','');source.append(link);const updated=make('span','Aktualizováno '+new Intl.DateTimeFormat('cs-CZ',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Prague'}).format(new Date(data.updated*1000)),'menu-updated edu-footer-meta');updated.setAttribute('data-edu-source-details','');const footer=$('menu-source'),nav=footer.querySelector('.edu-pagination');footer.removeAttribute('data-edu-source-details');footer.replaceChildren(source);if(nav)footer.append(nav);footer.append(updated);
  if(changed||published&&!document.documentElement.dataset.menuPublicReady)render();
  if(!published){previewState('ready');reportPreviewResult(result);}
  if(published){EduvizeOutputHeader.update();publicationState('ready');}
 }catch(error){if(published&&(run!==publicationRun||publicationSignal?.aborted))return;if(published&&[401,403,404,410].includes(error.status)){clearPublication(error);return;}if(published&&!document.documentElement.dataset.menuPublicReady){removePublicationMarkup();publicationState('error',error.message);}else{$('message').hidden=false;$('message').textContent=error.message;if(!published){previewState('error',error.message);reportPreviewResult(null,error.message);}}}finally{if(!published||run===publicationRun)pending=false;}
}
let resizeFrame;addEventListener('resize',()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(render);});
document.fonts?.ready.then(()=>{if(data)render();});
function removeViewport(){
 if(viewportFrame){window.EduvizePreviewViewport?.unmount(viewportFrame);viewportHost.remove();viewportFrame=null;viewportHost=null;}
 const app=$('menu-app');if(app)app.style.display='';
}
function viewportError(message){
 if(published){publicationState('error',message);return;}
 removeViewport();$('message').hidden=false;$('message').textContent=message;
}
function mountViewport(url,width,height){
 if(!window.EduvizePreviewViewport)throw Error('Výstupní viewport není dostupný.');
 if(!viewportFrame){viewportHost=document.createElement('div');viewportHost.style.cssText='position:fixed;inset:0;overflow:hidden;visibility:hidden';
  viewportFrame=document.createElement('iframe');viewportFrame.title='Jídelníček';viewportFrame.dataset.eduMenuViewport='1';viewportFrame.src=url;
  const frame=viewportFrame;frame.addEventListener('load',()=>{if(!frame.isConnected)return;let html,doc;try{doc=frame.contentDocument;html=doc?.documentElement}catch{}if(!html){viewportError('Jídelníček se nepodařilo načíst.');return}const ready=()=>{if(!frame.isConnected||frame.contentDocument!==doc)return;const phase=published?html.dataset.menuPublicPhase:html.dataset.menuPreviewPhase;if(phase==='ready'){observer.disconnect();viewportHost.style.visibility='visible';publicationState('viewport')}else if(phase==='error'){observer.disconnect();const error=published?doc.getElementById('menu-public-status')?.textContent:html.dataset.menuPreviewError;viewportError(error||'Jídelníček se nepodařilo načíst.')}};const observer=new MutationObserver(ready);observer.observe(html,{attributes:true,attributeFilter:[published?'data-menu-public-phase':'data-menu-preview-phase']});ready()});
  viewportHost.append(viewportFrame);document.body.append(viewportHost);
 }
 const app=$('menu-app');if(app)app.style.display='none';document.body.style.overflow='hidden';
 window.EduvizePreviewViewport.mount(viewportFrame,{host:viewportHost,width,height,aspect:false});
}
function fixedViewport(snapshot,metrics){
 const url=new URL('published.html',location.href);url.search='';url.hash='';url.searchParams.set('edu-output',snapshot.id);
 mountViewport(url.href,metrics.geometry.width,metrics.geometry.height);if(viewportHost.style.visibility==='visible')publicationState('viewport');
}
function nativePreviewViewport(){
 const keys=['edu-menu-preview-viewport','edu-menu-preview-width','edu-menu-preview-height'];
 if(p.get(keys[0])!=='1'||p.get('preview')!=='1'||p.get('ev_inner')!=='1'||p.has('edu-output')||!['nsp','kiosk'].includes(mode))throw Error('Neplatná adresa náhledu jídelníčku. Otevřete náhled z konfigurace.');
 const width=Number(p.get(keys[1])),height=Number(p.get(keys[2]));
 if(![width,height].every(n=>Number.isInteger(n)&&n>0&&n<=8192))throw Error('Neplatné rozměry náhledu jídelníčku.');
 if(mode==='nsp'){
  const orientation=p.get('segment_orientation')||p.get('orientation')||'landscape',style=Number(p.get('segment_style')||p.get('style')||1),block=Number(p.get('segment_block')||p.get('block')||1);
  const rect=window.EduvizeNSPLayouts?.layouts?.[orientation]?.[style]?.[block-1];
  if(!rect||rect[0]!==width||rect[1]!==height)throw Error('Náhled neodpovídá vybranému segmentu.');
 }else if(width<240||height<240)throw Error('Neplatné rozměry kiosku.');
 const url=new URL(location.href);for(const key of keys)url.searchParams.delete(key);url.searchParams.set('ev_inner','1');
 document.title='Náhled Jídelníčku';mountViewport(url.href,width,height);
}
function clearPublication(){
 removeViewport();publicationRun++;publication=null;data=null;signature='';clearInterval(timer);
 removePublicationMarkup();publicationState('error','Tento výstup není dostupný.');
}
function validPublishedMenuSource(provider,source){
 if(!['strava','icanteen','ejidelnicek'].includes(provider)||typeof source!=='string')return false;
 if(/^[0-9]{4,6}$/.test(source))return true;
 if(provider!=='icanteen'||source.length>250)return false;
 try{const u=new URL(source);return u.protocol==='https:'&&!!u.hostname&&u.hostname.includes('.')&&!u.username&&!u.password&&!u.search&&!u.hash&&(!u.port||u.port==='443')}catch{return false}
}
if(nativePreviewHost){
 try{nativePreviewViewport();}catch(error){viewportError(error.message);}
}else if(published){
 try{outputRuntime=EduvizeOutputRuntime.start({appId:'menu',clear:clearPublication,
  render:async(snapshot,metrics,context)=>{
   const v=snapshot.payload;
   if(!validPublishedMenuSource(v?.provider,v?.canteen)||typeof v.name!=='string'||v.name.length>120||/[\x00-\x1f]/.test(v.name)||!['day','overview'].includes(v.presentation)||!Number.isInteger(v.days)||(v.presentation==='day'?v.days!==1:![1,3,5,10].includes(v.days))||typeof v.allergens!=='boolean'||typeof v.showTime!=='boolean')throw Error('Neplatné nastavení jídelníčku.');
   removePublicationMarkup();publicationState('loading');
   publicationRun++;publication=snapshot;publicationSignal=context.signal;
   mode=snapshot.presentation.mode;provider=v.provider;canteen=v.canteen;presentation='overview';days=v.days;showAllergens=v.allergens;
   p.set('name',v.name);p.set('showTime',v.showTime?'1':'0');signature='';pending=false;
   document.documentElement.dataset.outputMode=mode;
   if(window.EduvizeOutputIntegrity?.menuPublication!=='verified-snapshot-v1'||typeof window.EduvizeOutputIntegrity.applyMenuPublication!=='function')throw Error('Společný vzhled výstupu není připravený. Obnovte stránku.');
   if(mode!=='web'&&!ownedViewport&&!embeddedKiosk()){fixedViewport(snapshot,metrics);return;}
   removeViewport();void load();
  },onError:()=>{if(!document.documentElement.dataset.menuPublicReady){removePublicationMarkup();publicationState('error','Jídelníček nyní není dostupný.');}}
 });}catch{clearPublication();}
}else{geometry();load();}
// Segment selection changes only the preview geometry; keep the loaded menu data.
if(!published&&!nativePreviewHost)window.addEventListener('message',event=>{
 if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='eduvize-menu-preview-segment')return;
 let next;try{next=new URL(event.data.url)}catch{return}
 if(next.origin!==location.origin||next.pathname!==location.pathname||next.searchParams.get('preview')!=='1'||next.searchParams.get('viewMode')!=='nsp'||mode!=='nsp')return;
 for(const key of ['provider','canteen','name','days','allergens','showTime','presentation','interaction','paging'])if(next.searchParams.get(key)!==p.get(key))return;
 history.replaceState(null,'',next.href);
 for(const key of ['segment_orientation','segment_style','segment_block','orientation','style','block']){
  if(next.searchParams.has(key))p.set(key,next.searchParams.get(key));else p.delete(key);
 }
 requestAnimationFrame(()=>{geometry();render();});
});
if(published&&window.EduvizeRefreshPolicy)window.EduvizeRefreshPolicy.every('menu',load,300000);else setInterval(load,300000);

// The header displays the optional clock; each menu card already shows its date.
(function(){
 function clock(){
  const node=$('menu-clock');if(!node)return;
  const visible=p.get('showTime')==='1';
  node.hidden=!visible;node.parentElement.hidden=!visible;
  if(visible)node.textContent=new Intl.DateTimeFormat('cs-CZ',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Prague'}).format(new Date());
 }
 clock();setInterval(clock,1000);
 addEventListener('resize',()=>requestAnimationFrame(()=>EduvizeOutputHeader.update()));
 document.fonts?.ready.then(()=>EduvizeOutputHeader.update());
})();
