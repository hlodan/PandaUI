import {decodeBackup,copy,localTime,typeLabel,findType,priceAnomalies,correctPackagePrice,planImport} from './backup-model.mjs';
const toIso=value=>new Date(value).toISOString();
const fallbackSettings={taperActive:false,taperStartDose:0,taperStep:0,taperStartDate:new Date().toISOString(),dailyLimit:0,userWeight:null,tolerance:1,tBreakActive:false,tBreakStart:null,tBreakTarget:7};
export function nativeFromBackup(raw){
  if(typeof raw==='string')raw=JSON.parse(raw.replace(/^\uFEFF/,''));
  const parsed=decodeBackup(raw),canonical=parsed.state;
  const nativeSource=Array.isArray(raw.products)&&Array.isArray(raw.logs)?raw:null;
  if(nativeSource?.pandaOriginal===1){const data=copy(nativeSource);data.settings={...fallbackSettings,...data.settings};return {data,canonical:canonicalFromNative(data),format:'PandaUI · původní rozhraní'};}
  if(nativeSource){
    const data={...copy(nativeSource),settings:{...fallbackSettings,...copy(nativeSource.settings)},pandaOriginal:1};
    data.preserved={canonical:copy(canonical),productMap:Object.fromEntries(data.products.map(p=>[String(p.id),'banana-product:'+p.id])),logMap:Object.fromEntries(data.logs.filter(l=>!l.isAdjustment).map(l=>[String(l.id),'banana-log:'+l.id])),purchaseMap:Object.fromEntries(data.purchases.map(p=>[String(p.id),'banana-purchase:'+p.id])),settingsAtLoad:copy(data.settings)};
    return {data,canonical,format:parsed.format};
  }
  const vendors=[],vendorMap=new Map(),groups=[],groupMap=new Map();
  const products=canonical.strains.map(s=>{
    const supplier=s.sup||'Bez dodavatele';if(!vendorMap.has(supplier)){const id='vendor:'+vendors.length;vendors.push({id,name:supplier});vendorMap.set(supplier,id);}
    const n=s.name.toLowerCase(),color=/green|zelen|bílý/.test(n)&&/green|zelen/.test(n)?'Zelený':/white|bíl|bil/.test(n)?'Bílý':/red|červ|cerv/.test(n)?'Červený':/gold|zlat|žlut/.test(n)?'Zlatý':'Ostatní';
    if(!groupMap.has(color)){const id='group:'+groups.length;groups.push({id,name:color});groupMap.set(color,id);}
    const pack=canonical.purchases.flatMap(p=>p.items).find(i=>i.strainId===s.id),amount=pack?.grams||1;
    return {id:s.id,name:s.name,vendorId:vendorMap.get(supplier),strainId:groupMap.get(color),amount,price:s.price==null?null:s.price*amount,mitraPct:s.pct||0,note:s.note||'',unitUnknown:s.price==null};
  });
  const logs=canonical.doses.map(d=>({...copy(d),productId:d.components?.[0]?.strainId||d.strainId,amount:d.g,timestamp:toIso(d.time),stomachEmpty:d.tags?.includes('Na lačno')||d.tags?.includes('Nalačno')?true:d.tags?.includes('Po jídle')?false:undefined,components:d.components?copy(d.components):undefined}));
  const purchases=canonical.purchases.map(p=>{const amount=p.items.reduce((s,i)=>s+i.grams*i.quantity,0),price=p.items.reduce((s,i)=>s+i.unitPrice*i.quantity,0);return {id:p.id,timestamp:toIso(p.date+'T12:00'),productId:p.items.length===1?p.items[0].strainId:null,productName:p.items.map(i=>i.strain).join(' + '),amount,price,quantity:p.items.reduce((s,i)=>s+i.quantity,0),canonicalItems:copy(p.items)};});
  const settings={...fallbackSettings,dailyLimit:canonical.set.limOn?canonical.set.lim||0:0,userWeight:canonical.profile.weightKg??canonical.set.kg??null,tolerance:canonical.set.tl||1,...copy(canonical.legacy?.banana?.settings||{})};
  const data={strains:groups,vendors,products,logs,purchases,settings,pandaOriginal:1,preserved:{canonical:copy(canonical),productMap:Object.fromEntries(products.map(p=>[String(p.id),p.id])),logMap:Object.fromEntries(logs.map(l=>[String(l.id),l.id])),purchaseMap:Object.fromEntries(purchases.map(p=>[String(p.id),p.id])),settingsAtLoad:copy(settings)}};
  return {data,canonical,format:parsed.format};
}
export function canonicalFromNative(data){
  const preserved=data.preserved||{},base=copy(preserved.canonical||{strains:[],doses:[],purchases:[],set:{},profile:{},ui:{}}),pmap=preserved.productMap||{},lmap=preserved.logMap||{},qmap=preserved.purchaseMap||{};
  const id=p=>pmap[String(p.id)]||String(p.id),vendor=p=>data.vendors.find(v=>v.id===p.vendorId)?.name||'';
  base.strains=data.products.map(p=>{const key=id(p),prior=base.strains.find(s=>s.id===key)||{};const sup=vendor(p);return {...copy(prior),id:key,name:p.name,sup:sup==='Bez dodavatele'?'':sup,pct:p.mitraPct??prior.pct??0,price:p.unitUnknown?null:p.amount>0?p.price/p.amount:null,note:p.note??prior.note??''};});
  const product=key=>data.products.find(p=>p.id===key),priorLogs=new Map(base.doses.map(d=>[d.id,d]));
  base.doses=data.logs.filter(l=>!l.isAdjustment).map(l=>{const key=lmap[String(l.id)]||String(l.id),prior=priorLogs.get(key),p=product(l.productId),sid=p?id(p):prior?.strainId||null,s=base.strains.find(s=>s.id===sid),time=localTime(new Date(l.timestamp));let result;
    if(prior)result={...copy(prior),g:l.amount,time};else result={id:key,time,g:l.amount,strainId:sid,strain:s?typeLabel(s):l.productName||'Původní druh',price:s?.price??null,pct:s?.pct||0,tags:typeof l.stomachEmpty==='boolean'?[l.stomachEmpty?'Nalačno':'Po jídle']:[],method:l.method||'',note:l.note||''};
    if(l.components){result.components=copy(l.components);result.strainId=null;result.strain=l.components.map(c=>c.strain).join(' + ');result.price=l.components.every(c=>Number.isFinite(c.price))?l.components.reduce((n,c)=>n+c.g*c.price,0)/l.amount:null;result.pct=l.components.reduce((n,c)=>n+c.g*(c.pct||0),0)/l.amount;}
    else if(prior&&prior.strainId!==sid){result.strainId=sid;result.strain=s?typeLabel(s):prior.strain;result.price=s?.price??prior.price;result.pct=s?.pct??prior.pct;delete result.components;}
    if(l.note!==undefined)result.note=l.note;if(l.tags)result.tags=copy(l.tags);return result;
  });
  const priorPurchases=new Map(base.purchases.map(p=>[p.id,p]));base.purchases=data.purchases.map(p=>{const key=qmap[String(p.id)]||String(p.id),prior=priorPurchases.get(key),type=product(p.productId),quantity=p.quantity||1;return {...(prior?copy(prior):{}),id:key,date:localTime(new Date(p.timestamp)).slice(0,10),items:p.canonicalItems?copy(p.canonicalItems):[{strainId:type?id(type):null,strain:p.productName||type?.name||'Původní nákup',grams:p.packageAmount||p.amount/quantity,quantity,unitPrice:p.packagePrice??p.price/quantity}]};});
  const before=preserved.settingsAtLoad||{};base.set=base.set||{};base.profile=base.profile||{};base.ui=base.ui||{};
  if(data.settings.dailyLimit!==before.dailyLimit){base.set.limOn=data.settings.dailyLimit>0;base.set.lim=data.settings.dailyLimit;}
  if(data.settings.userWeight!==before.userWeight)base.profile.weightKg=data.settings.userWeight;
  if(data.settings.tolerance!==before.tolerance)base.set.tl=data.settings.tolerance;
  // Save original app-only metadata without duplicating personal rows at every export.
  base.legacy=base.legacy||{};base.legacy.originalInterface={settings:copy(data.settings),catalogGroups:copy(data.strains),vendors:copy(data.vendors),stockAdjustments:copy(data.logs.filter(l=>l.isAdjustment))};
  return decodeBackup(base).state;
}
export function snapshotNative(vm){return JSON.parse(JSON.stringify({strains:vm.strains,vendors:vm.vendors,products:vm.products,logs:vm.logs,purchases:vm.purchases,settings:vm.settings,preserved:vm.preserved,pandaOriginal:1}));}
export function prepareNativeImport(current,files,mode='merge'){
  const inputs=files.map(f=>nativeFromBackup(f).canonical),plan=planImport(canonicalFromNative(current),inputs,mode),converted=nativeFromBackup(plan.state);
  return {...converted,report:plan.report};
}
export function knownUnitIssues(vm){return priceAnomalies(canonicalFromNative(snapshotNative(vm)));}
export function repairNativePrice(vm,issue){const canonical=canonicalFromNative(snapshotNative(vm)),fixed=correctPackagePrice(canonical,issue.typeId,issue.unit,issue.price);return {...nativeFromBackup(fixed.state),changed:fixed.changed};}
