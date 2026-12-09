/* Data and accounting only. Source backup fields are retained for round-trip export. */
export const RELEASE='3.0.0';
export const copy=value=>structuredClone(value);
export const number=value=>typeof value==='number'?value:typeof value==='string'&&value.trim()!==''?Number(value.replace(',','.')):NaN;
export const finite=value=>Number.isFinite(value);
export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
export const decimal=value=>Number(value).toLocaleString('cs-CZ',{maximumFractionDigits:2});
export const money=value=>decimal(value)+' Kč';
export function localTime(date=new Date()){return new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,16);}
export const dayKey=(date=new Date())=>localTime(date).slice(0,10);
export const typeLabel=s=>s.name+(s.sup?' · '+s.sup:'');
export function emptyState(){return {strains:[],doses:[],purchases:[],set:{limOn:false,lim:0},profile:{weightKg:null},ui:{},pandaVersion:3};}
function insist(condition,message){if(!condition)throw Error(message);}
function recordTime(value){
  insist(typeof value==='string'||typeof value==='number','Záznam nemá platný čas.');
  if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}/.test(value)){const [y,m,d]=value.slice(0,10).split('-').map(Number);insist(m>=1&&m<=12&&d>=1&&d<=new Date(Date.UTC(y,m,0)).getUTCDate(),'Záznam obsahuje neplatný den v kalendáři.');}
  const date=new Date(value);insist(finite(date.getTime()),'Záznam obsahuje neplatný čas.');
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)?value:localTime(date);
}
function recordDate(value){if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return recordTime(value+'T12:00').slice(0,10);const time=recordTime(value);return time.slice(0,10);}
function goodPrice(value){return value==null?null:number(value);}
function normalizeType(type){
  insist(type&&type.id!=null&&typeof type.name==='string'&&type.name.trim(),'Druh nemá název nebo ID.');
  const price=goodPrice(type.price),pct=type.pct==null?0:number(type.pct);
  insist(price===null||finite(price)&&price>=0,'Cena druhu musí být nezáporná.');
  insist(finite(pct)&&pct>=0&&pct<=100,'Druh obsahuje neplatné složení.');
  return {...copy(type),id:String(type.id),name:type.name.trim(),price,pct};
}
function normalizePart(part){
  insist(part&&typeof part.strain==='string','Záznam neobsahuje název druhu.');
  const g=number(part.g),price=goodPrice(part.price),pct=part.pct==null?0:number(part.pct);
  insist(finite(g)&&g>0,'Množství v záznamu musí být větší než nula.');
  insist(price===null||finite(price)&&price>=0,'Záznam obsahuje neplatnou cenu.');
  insist(finite(pct)&&pct>=0&&pct<=100,'Záznam obsahuje neplatné složení.');
  return {...copy(part),g,price,pct,strainId:part.strainId==null?null:String(part.strainId)};
}
function normalizeDose(d){
  insist(d&&d.id!=null,'Záznam nemá ID.');
  const result={...normalizePart(d),id:String(d.id),time:recordTime(d.time),tags:Array.isArray(d.tags)?copy(d.tags):[]};
  insist(result.tags.every(t=>typeof t==='string'),'Neplatné štítky záznamu.');
  if(d.components!=null){
    insist(Array.isArray(d.components)&&d.components.length>=2,'Neplatný vícedruhový záznam.');
    result.components=d.components.map(normalizePart);
    insist(Math.abs(result.components.reduce((s,p)=>s+p.g,0)-result.g)<.00001,'Součet druhů nesouhlasí s množstvím záznamu.');
  }
  return result;
}
function normalizePurchase(p){
  insist(p&&p.id!=null&&Array.isArray(p.items)&&p.items.length,'Nákup nemá ID nebo položky.');
  const items=p.items.map(item=>{
    const grams=number(item.grams),quantity=number(item.quantity),unitPrice=number(item.unitPrice);
    insist(finite(grams)&&grams>0&&Number.isSafeInteger(quantity)&&quantity>0&&finite(unitPrice)&&unitPrice>=0,'Nákup obsahuje neplatnou velikost, počet nebo cenu balení.');
    return {...copy(item),strainId:item.strainId==null?null:String(item.strainId),strain:String(item.strain||'Bez druhu'),grams,quantity,unitPrice};
  });
  return {...copy(p),id:String(p.id),date:recordDate(p.date),items};
}
function uniqueIds(rows,label){insist(new Set(rows.map(r=>r.id)).size===rows.length,'Záloha má duplicitní ID: '+label+'.');}
function fromBanana(raw){
  insist(Array.isArray(raw.products)&&Array.isArray(raw.logs),'Původní záloha nemá produkty a historii.');
  const mapped=id=>'banana-product:'+String(id),label=id=>raw.products.find(p=>String(p.id)===String(id));
  const strains=raw.products.map(p=>{const vendor=(raw.vendors||[]).find(v=>String(v.id)===String(p.vendorId)),amount=number(p.amount),price=number(p.price);return {...copy(p),id:mapped(p.id),name:p.name||'Původní druh',sup:vendor?.name||'',pct:number(p.mitraPct)||0,price:amount>0&&finite(price)?price/amount:null,legacyProductId:p.id};});
  const doses=raw.logs.filter(l=>!l.isAdjustment).map(l=>{const product=label(l.productId),s=strains.find(s=>s.id===mapped(l.productId));return {...copy(l),id:'banana-log:'+String(l.id),time:recordTime(l.timestamp),g:number(l.amount),strainId:s?.id||null,strain:s?typeLabel(s):l.productName||'Původní druh již není v katalogu',price:s?.price??null,pct:s?.pct||0,tags:typeof l.stomachEmpty==='boolean'?[l.stomachEmpty?'Nalačno':'Po jídle']:[],note:l.note||'',method:l.method||''};});
  const purchases=(raw.purchases||[]).map(p=>{const s=strains.find(s=>s.id===mapped(p.productId));return {...copy(p),id:'banana-purchase:'+String(p.id),date:recordDate(p.timestamp||p.date||p.id),items:[{strainId:s?.id||null,strain:s?typeLabel(s):p.productName||'Původní nákup',grams:number(p.amount),quantity:1,unitPrice:number(p.price)}]};});
  return {strains,doses,purchases,set:{limOn:number(raw.settings?.dailyLimit)>0,lim:number(raw.settings?.dailyLimit)||0},profile:{weightKg:number(raw.settings?.userWeight)||null},ui:{},legacy:{banana:copy(raw)},migration:{format:'Banana Pro',stockAdjustmentsRetained:(raw.logs||[]).filter(l=>l.isAdjustment).length}};
}
export function decodeBackup(input){
  let raw=typeof input==='string'?JSON.parse(input):copy(input);
  insist(raw&&typeof raw==='object'&&!Array.isArray(raw),'Soubor neobsahuje zálohu aplikace.');
  if(raw.data&&!raw.doses&&!raw.logs)raw=raw.data;
  const banana=Array.isArray(raw.logs)&&Array.isArray(raw.products);
  if(banana)raw=fromBanana(raw);
  insist(Array.isArray(raw.strains)&&Array.isArray(raw.doses),'Soubor nemá druhy a historii.');
  const state={...raw,strains:raw.strains.map(normalizeType),doses:raw.doses.map(normalizeDose),purchases:(raw.purchases||[]).map(normalizePurchase),set:{...(raw.set||{})},profile:{...(raw.profile||{})},ui:{...(raw.ui||{})},pandaVersion:3};
  uniqueIds(state.strains,'druhy');uniqueIds(state.doses,'záznamy');uniqueIds(state.purchases,'nákupy');
  return {state,format:banana?'Banana Pro':raw.pandaVersion===3?'PandaUI 3':'PandaUI 1–2',counts:{types:state.strains.length,doses:state.doses.length,purchases:state.purchases.length},adjustments:state.migration?.stockAdjustmentsRetained||0};
}
export function mergeStates(current,incoming){
  const result=copy(current),report={doses:0,purchases:0,types:0,duplicates:0,conflicts:0};
  for(const [key,counter]of [['strains','types'],['doses','doses'],['purchases','purchases']]){
    const map=new Map(result[key].map(r=>[r.id,r]));
    for(const row of incoming[key]){const existing=map.get(row.id);if(existing){report.duplicates++;if(JSON.stringify(existing)!==JSON.stringify(row))report.conflicts++;}else{result[key].push(copy(row));map.set(row.id,row);report[counter]++;}}
  }
  // Entire source snapshots retain fields that have no matching control in this simpler UI.
  const legacy=copy(result.legacy||{});if(incoming.legacy){legacy.imported=legacy.imported||[];const text=JSON.stringify(incoming.legacy);if(!legacy.imported.some(x=>JSON.stringify(x)===text))legacy.imported.push(copy(incoming.legacy));}
  const metadata=copy(incoming);for(const key of ['strains','doses','purchases','legacy'])delete metadata[key];
  legacy.importedSettings=legacy.importedSettings||[];if(!legacy.importedSettings.some(x=>JSON.stringify(x)===JSON.stringify(metadata)))legacy.importedSettings.push(metadata);result.legacy=legacy;
  return {state:result,report};
}
export function planImport(current,inputs,mode='merge'){
  insist(inputs.length>0,'Vyber alespoň jednu zálohu.');
  const decoded=inputs.map(decodeBackup);let state=mode==='replace'?copy(decoded[0].state):copy(current),report={doses:0,purchases:0,types:0,duplicates:0,conflicts:0};
  for(const file of decoded.slice(mode==='replace'?1:0)){const merged=mergeStates(state,file.state);state=merged.state;for(const k of Object.keys(report))report[k]+=merged.report[k];}
  decodeBackup(state);return {state,report,files:decoded.map(x=>({format:x.format,counts:x.counts,adjustments:x.adjustments})),mode};
}
const cleanName=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('cs-CZ');
export const parts=d=>Array.isArray(d.components)&&d.components.length?d.components:[d];
export function findType(state,p){const id=state.strains.find(s=>s.id===p.strainId);if(id)return id;const name=cleanName(p.strain),matches=state.strains.filter(s=>cleanName(typeLabel(s))===name||cleanName(s.name)===name);return name&&matches.length===1?matches[0]:null;}
export function unitPrice(state,p){const s=findType(state,p);if(s&&finite(s.price)&&s.price>=0)return {value:s.price,source:'type'};if(finite(p.price)&&(p.price>0||p.priceKnown))return {value:p.price,source:'record'};return {value:null,source:'missing'};}
export function costs(state,rows){const out={grams:0,cost:0,missing:0,stored:0,average:null,groups:[]},groups=new Map();for(const d of rows)for(const p of parts(d)){const type=findType(state,p),q=unitPrice(state,p),key=type?.id||p.strainId||p.strain;const g=groups.get(key)||{id:type?.id||null,name:type?typeLabel(type):p.strain,grams:0,cost:0,missing:0,records:new Set()};out.grams+=p.g;g.grams+=p.g;g.records.add(d.id);if(q.value==null){out.missing+=p.g;g.missing+=p.g;}else{out.cost+=p.g*q.value;g.cost+=p.g*q.value;if(q.source==='record')out.stored+=p.g;}groups.set(key,g);}out.average=out.grams&&out.missing<1e-8?out.cost/out.grams:null;out.groups=[...groups.values()].map(g=>({...g,records:g.records.size,average:g.grams&&g.missing<1e-8?g.cost/g.grams:null})).sort((a,b)=>b.grams-a.grams);return out;}
export function historyRows(state,now=new Date()){return state.doses.filter(d=>new Date(d.time)<=now).sort((a,b)=>b.time.localeCompare(a.time));}
export function periodRows(state,days,now=new Date()){const start=new Date(now);start.setDate(start.getDate()-days+1);const key=dayKey(start);return historyRows(state,now).filter(d=>d.time.slice(0,10)>=key);}
export function historySummary(state,days=30,now=new Date()){
  const all=historyRows(state,now),rows=periodRows(state,days,now),total=costs(state,rows);const utc=k=>Date.parse(k+'T00:00:00Z');
  const from=new Date(now);from.setDate(from.getDate()-days+1);const first=all.length?all.at(-1).time.slice(0,10):dayKey(now),start=first>dayKey(from)?first:dayKey(from);
  const covered=all.length?Math.max(1,Math.round((utc(dayKey(now))-utc(start))/864e5)+1):0;
  return {...total,rows,days:covered,from:start,to:dayKey(now),daily:covered?total.grams/covered:null,monthly:covered&&total.average!=null?total.cost/covered*30:null};
}
export function lifetime(state,now=new Date()){const rows=historyRows(state,now),total=costs(state,rows);const days=rows.length?Math.max(1,Math.round((Date.parse(dayKey(now)+'T00:00:00Z')-Date.parse(rows.at(-1).time.slice(0,10)+'T00:00:00Z'))/864e5)+1):0;return {...total,days,count:rows.length,daily:days?total.grams/days:null};}
export function limitStreak(state,now=new Date()){if(!state.set.limOn||!(number(state.set.lim)>=0))return 0;const rows=historyRows(state,now);if(!rows.length)return 0;const first=rows.at(-1).time.slice(0,10),by=new Map();for(const d of rows)by.set(d.time.slice(0,10),(by.get(d.time.slice(0,10))||0)+d.g);let n=0;const day=new Date(now);day.setHours(12,0,0,0);day.setDate(day.getDate()-1);while(dayKey(day)>=first&&n<50000){if((by.get(dayKey(day))||0)>number(state.set.lim))break;n++;day.setDate(day.getDate()-1);}return n;}
export function priceAnomalies(state){const issues=[];for(const s of state.strains){if(!(s.price>0))continue;for(const p of state.purchases)for(const i of p.items){if(i.strainId!==s.id||!(i.unitPrice>0))continue;const unit=i.unitPrice/i.grams;if(s.price>=unit*5){issues.push({typeId:s.id,name:typeLabel(s),price:s.price,grams:i.grams,packageCost:i.unitPrice,unit});break;}}}return [...new Map(issues.map(x=>[x.typeId,x])).values()];}
export function correctPackagePrice(state,typeId,unit,oldPrice){
  insist(finite(unit)&&unit>=0,'Neplatná cena za gram.');const result=copy(state),type=result.strains.find(s=>s.id===typeId);insist(type,'Druh již neexistuje.');type.price=unit;let changed=0;
  for(const d of result.doses){for(const p of parts(d))if(p.strainId===typeId&&p.price===oldPrice){p.price=unit;changed++;}if(d.components)d.price=d.components.every(p=>finite(p.price))?d.components.reduce((s,p)=>s+p.g*p.price,0)/d.g:null;}
  return {state:result,changed};
}
export function purchaseTotals(state){return state.purchases.reduce((sum,p)=>{for(const i of p.items){sum.cost+=i.quantity*i.unitPrice;sum.grams+=i.quantity*i.grams;sum.packages+=i.quantity;}return sum;},{cost:0,grams:0,packages:0});}
export function dailySeries(state,days=14,now=new Date()){const rows=periodRows(state,days,now);return Array.from({length:days},(_,i)=>{const date=new Date(now);date.setDate(date.getDate()-days+i+1);const key=dayKey(date),ds=rows.filter(d=>d.time.slice(0,10)===key);return {date:key,g:ds.reduce((s,d)=>s+d.g,0),count:ds.length};});}
