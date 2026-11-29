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
