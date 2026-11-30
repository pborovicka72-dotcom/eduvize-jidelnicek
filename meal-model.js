/* Meal semantics shared by all output modes; the provider's meal text remains intact. */
(function(root){
 const paths={
 breakfast:'<path d="M5 12a7 7 0 0 1 14 0M3 12h18M6 16h12v5H6zM12 2v3M4 5l2 2m14-2-2 2"/>',
 lunch:'<circle cx="13" cy="12" r="7"/><circle cx="13" cy="12" r="4"/><path d="M2 3v7m3-7v7M2 7h3m-1.5 3v11M23 3v18"/>',
 dinner:'<path d="M20 9A8 8 0 0 1 8 3a8 8 0 1 0 12 6ZM4 20h16"/>',
 soup:'<path d="M3 12h18a9 9 0 0 1-18 0ZM6 21h12M7 3c-3 3 3 3 0 6m5-6c-3 3 3 3 0 6m5-6c-3 3 3 3 0 6"/>',
 drinks:'<path d="M5 7h14l-2 14H7ZM5 11h14M13 7l2-5h5"/>',
 fruit:'<path d="M12 7c-7-5-12 5-6 12 2 3 4 2 6 1 2 1 4 2 6-1 6-7 1-17-6-12ZM12 7c0-4 2-5 5-5-1 3-2 4-5 5Z"/>',
 dessert:'<path d="M3 12h18v9H3ZM3 16c3 4 3-4 6 0s3-4 6 0 3-4 6 0M6 12V8h12v4M12 8V5m0-3v1"/>',
 vegetables:'<path d="m5 21 5-13 6 6-11 7ZM12 8l3-5m0 8 6-3m-6 3 3-7M8 13l3 2"/>',
 snack:'<path d="M3 16 12 5l9 11H3Zm0 0v4h18v-4M8 15l4-5 4 5"/>',
 other:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>'
 };
 const supplementGroup=/doplněk|doplnek|ostatní|zákusek\s*\/\s*nápoj|zakusek\s*\/\s*napoj|dezert\s*\/\s*nápoj/i;
 function contentKind(name){
  const n=String(name).trim().toLocaleLowerCase('cs');
  if(/^(?:(?:ovocný|bylinkový|zelený|černý|ledový|teplý|horká|ochucené|neochucené|minerální|perlivá|neperlivá|plnotučné|polotučné|nízkotučné)\s+)*(?:čaj|caj|voda|mléko|mleko|kakao|caro|granko|nápoj|napoj|džus|dzus|mošt|most|limonáda|limonada|šťáva|stava|čokoláda)(?=$|[\s,;:])/u.test(n))return 'drinks';
  if(/^(?:ovoce|jablko|jablka|banán|banánky|pomeranč|hruška|mandarinka)(?=$|[\s,;:])/u.test(n))return 'fruit';
  if(/^(?:zelenina|zeleninový salát|okurka|mrkev)(?=$|[\s,;:])/u.test(n))return 'vegetables';
  if(/^(?:dezert|moučník|buchta|puding|pudink|jogurt|koláč|zákusek)(?=$|[\s,;:])/u.test(n))return 'dessert';
  return '';
 }
 function drinkOnly(name){
  return String(name).split(/\s*,\s*|\s+a\s+/iu).map(part=>part.trim()).filter(Boolean).every(part=>contentKind(part)==='drinks');
 }
 function kind(group,name=''){
  const g=String(group).toLocaleLowerCase('cs');
  const content=contentKind(name);
  if(/polév|polev/.test(g))return 'soup';
  if(supplementGroup.test(g))return content==='drinks'&&!drinkOnly(name)?'other':content||(/zákusek|zakusek|dezert/.test(g)?'dessert':'other');
  // Provider sections such as "Oběd · Zákusek/Nápoj" and "Přesnídávka · Menu 1"
  // contain meal words, but the item itself or a more specific course wins.
  if(content==='drinks'&&drinkOnly(name))return 'drinks';
  if(/přesnídáv|presnidav|svačin|svacin/.test(g))return 'snack';
  if(/snídan|snidan/.test(g))return 'breakfast';
  if(/večeř|vecer/.test(g))return 'dinner';
  if(/oběd|obed|menu/.test(g))return 'lunch';
  if(/nápoj|napoj|pití/.test(g))return 'drinks';
  if(/dezert|mouční|moucni|zákus|zakus/.test(g))return 'dessert';
  if(/ovoce/.test(g))return 'fruit';
  if(/zelenin/.test(g))return 'vegetables';
  return content||'other';
 }
 const labels={breakfast:'Snídaně',lunch:'Oběd',dinner:'Večeře',soup:'Polévka',drinks:'Nápoje',fruit:'Ovoce',dessert:'Dezert',vegetables:'Zelenina',snack:'Svačina',other:'Ostatní'};
 function expand(meal){
  if(Array.isArray(meal.components)&&meal.components.length)return meal.components.flatMap(part=>expand({...meal,components:undefined,...part}));
  const supplement=supplementGroup.test(meal.group);
  const groups=new Map();
  for(const name of supplement?meal.name.split(',').map(x=>x.trim()).filter(Boolean):[meal.name]){
   const type=kind(meal.group,name),variant=String(meal.variant||String(meal.group).match(/(?:oběd|obed|menu)\s*([0-9]+|[A-Z]{2,4})\s*$/i)?.[1]||'');
   const key=type+variant;
   const baseLabel=supplement?labels[type]:meal.group.replace(/\s*(?:[0-9]+|[A-Z]{2,4})\s*$/,'').trim();
   const suffix=variant?(/^[0-9]+$/.test(variant)?' · menu '+variant:' · '+variant):'';
   if(!groups.has(key))groups.set(key,{...meal,type,variant,label:variant?baseLabel+suffix:supplement?labels[type]:meal.group,names:[]});
   groups.get(key).names.push(name);
  }
  return [...groups.values()].map(x=>({...x,name:x.names.join(', '),sharedAllergens:supplement}));
 }
 root.EduvizeMeals=Object.freeze({paths,kind,expand,labels});
})(typeof window==='undefined'?globalThis:window);
/* Canonical Jídelníček presentation for standalone output and school overview. */
(function(root){
 'use strict';
 const EduvizeMeals=root.EduvizeMeals;
function displayMealName(value){
 const source=String(value).trim();
 const properNames=new Set(['Coca-Cola','Kofola','Pepsi','Nutella','Hellmann’s','Hellmann\'s','Maggi']);
 let result='',depth=0,first=true,segmentStart=true,afterSeparator=false;
 for(let i=0;i<source.length;i++){
  const character=source[i];
  if(depth===0&&(character===','||character===';')){
   result=result.replace(/\s+$/u,'')+character;
   first=false;segmentStart=true;afterSeparator=true;
   continue;
  }
  if(afterSeparator){
   if(/\s/u.test(character))continue;
   result+=' ';afterSeparator=false;
  }
  if(character==='(')depth++;
  if(character===')')depth=Math.max(0,depth-1);
  if(segmentStart&&/\p{L}/u.test(character)){
   const token=source.slice(i).match(/^[\p{L}\p{M}'’.-]+/u)?.[0]||character;
   const proper=properNames.has(token)||token.length>1&&token===token.toLocaleUpperCase('cs')||/\p{Lu}/u.test(token.slice(1));
   result+=first?character.toLocaleUpperCase('cs'):proper?character:character.toLocaleLowerCase('cs');
   segmentStart=false;
  }else result+=character;
 }
 return result;
}
const dateLabel=date=>{const label=new Intl.DateTimeFormat('cs-CZ',{weekday:'long',day:'numeric',month:'long'}).format(new Date(date+'T12:00:00'));return label.charAt(0).toLocaleUpperCase('cs')+label.slice(1);};
function title(date,index,today){
 const current=today||new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague'}).format(new Date());
 const tomorrow=new Date(current+'T12:00:00Z');tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
 return date===current?'Dnes na talíři':date===tomorrow.toISOString().slice(0,10)?'Zítra na talíři':index===0?'Nejbližší nabídka':dateLabel(date).split(' ')[0];
}
function mealChoiceKey(meal){return meal.type+'\u0000'+(['breakfast','snack','dinner'].includes(meal.type)?(meal.sourceGroup||meal.group)+'\u0000':'')+meal.name.normalize('NFC').replace(/\s+/g,' ').trim().toLocaleLowerCase('cs');}
function mealVariantLabel(value){return value?(/^[0-9]+$/.test(value)?'menu '+value:value):'bez označení menu';}
function mergeIdenticalMeals(meals){
 const buckets=new Map();
 for(const meal of meals){const key=mealChoiceKey(meal);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(meal);}
 return [...buckets.values()].map(rows=>{
  if(rows.length===1)return rows[0];
  const variants=[...new Set(rows.map(m=>m.variant||''))],notes=new Map();
  for(const row of rows){
   const key=JSON.stringify([row.allergenText,row.allergenTitle,row.allergenScope||'',!!row.sharedAllergens]);
   if(!notes.has(key))notes.set(key,{text:row.allergenText,title:row.allergenTitle,variants:new Set()});
   notes.get(key).variants.add(row.variant||'');
  }
  const list=[...notes.values()],label=note=>[...note.variants].map(mealVariantLabel).join(', ');
  return {...rows[0],variant:variants.length===1?variants[0]:'',
   name:rows[0].name+(variants.length>1?' ('+variants.map(mealVariantLabel).join(', ')+')':''),
   allergenText:list.length===1?list[0].text:list.map(n=>label(n)+': '+n.text).join(' · '),
   allergenTitle:list.length===1?list[0].title:list.map(n=>label(n)+': '+(n.title||'neuvedeny')).join(' · '),
   variantDetails:rows.map(m=>({variant:m.variant||'',sourceGroup:m.sourceGroup||m.group,allergenScope:m.allergenScope,allergens:m.allergens}))};
 });
}
// The provider can identify the serving without identifying a specific menu choice.
function supplementServing(meal){
 const source=String(meal.sourceGroup||meal.group||'').split('·')[0].trim();
 return /^(?:oběd|obed|přesnídáv|presnidav|svačin|svacin|snídan|snidan|večeř|vecer)/i.test(source)?source:'';
}
function prepareDay(day,index,today){
 const records=day.meals.flatMap(meal=>EduvizeMeals.expand(meal)),groups=[];
 // Keep supplements attached to their source serving; never infer a menu variant.
 for(const kind of ['breakfast','soup','lunch','snack','dinner','other','drinks']){
  const candidates=records.filter(m=>kind==='other'?['fruit','vegetables','dessert','other'].includes(m.type):m.type===kind);
  if(!candidates.length)continue;
  const supplemental=kind==='other'||kind==='drinks';
  const servings=supplemental?[...new Set(candidates.map(supplementServing))]:[''];
  for(const serving of servings){
   let meals=serving?candidates.filter(m=>supplementServing(m)===serving):supplemental?candidates.filter(m=>!supplementServing(m)):candidates;
   const choices=new Set(meals.map(m=>m.variant?'variant:'+m.variant:mealChoiceKey(m))).size;
   meals=mergeIdenticalMeals(meals.map(m=>{
    const codes=[...new Set((m.allergens||'').match(/\b\d{1,2}(?=\s*(?:-|,|$))/g)||[])].map(Number).join(', ');
    const scope=m.allergenScope==='menu'?'celého menu':m.allergenScope==='section'?'hlavního chodu a doplňků':m.sharedAllergens?'celého doplňku':'';
    return {...m,allergenText:codes?'Alergeny'+(scope?' '+scope:'')+': '+codes:'Alergeny'+(scope?' '+scope:'')+' neuvedeny',allergenTitle:m.allergens};
   }));
   if(kind==='other'&&meals.every(m=>!m.variantDetails&&m.sharedAllergens&&m.allergenText===meals[0].allergenText&&m.allergenTitle===meals[0].allergenTitle&&m.variant===meals[0].variant&&m.sourceGroup===meals[0].sourceGroup))meals=[{...meals[0],name:meals.map(m=>m.name).join(', ')}];
   const label=serving?serving+' · '+(kind==='drinks'?'nápoje':'doplněk'):kind==='lunch'?'Hlavní jídla'+(choices>1?' · výběr z '+choices+' menu':''):kind==='other'?'Doplněk':EduvizeMeals.labels[kind];
   groups.push({kind,label,meals:meals.map(meal=>({...meal,name:displayMealName(meal.name)}))});
  }
 }
 return {date:day.date,title:title(day.date,index,today),dateLabel:dateLabel(day.date),groups};
}
 root.EduvizeMealPresentation=Object.freeze({prepareDay});
})(typeof window==='undefined'?globalThis:window);
