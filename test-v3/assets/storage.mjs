import {decodeBackup,emptyState,copy} from './model.mjs';
const STORAGE_KEY='pandaui-v3-data',PREVIEW_KEY='pandaui-v3-preview',RESTORE_KEY='pandaui-v3-restore';
export function createStorage(preview=false,migrateLegacy=false){
  const key=preview?PREVIEW_KEY:STORAGE_KEY;let saved=null,savedStamp=0;
  const database=(mode,value)=>new Promise(resolve=>{try{const req=indexedDB.open(preview?'pandaui-v3-preview':'pandaui-v3',1);req.onupgradeneeded=()=>req.result.createObjectStore('state');req.onerror=()=>resolve(null);req.onsuccess=()=>{const db=req.result,t=db.transaction('state',mode==='read'?'readonly':'readwrite'),s=t.objectStore('state'),q=mode==='read'?s.get('current'):s.put(value,'current');q.onerror=()=>resolve(null);t.oncomplete=()=>{db.close();resolve(mode==='read'?q.result:true);};t.onerror=()=>{db.close();resolve(null);};};}catch{resolve(null);}});
  const oldDatabase=()=>new Promise(resolve=>{try{const req=indexedDB.open('bp',1);req.onupgradeneeded=()=>{req.transaction.abort();};req.onerror=()=>resolve(null);req.onsuccess=()=>{const db=req.result;if(!db.objectStoreNames.contains('k')){db.close();resolve(null);return;}const q=db.transaction('k').objectStore('k').get('S');q.onsuccess=()=>{db.close();resolve(q.result||null);};q.onerror=()=>{db.close();resolve(null);};};}catch{resolve(null);}});
  return {
    key,
    async load(){
      let raw=null;try{raw=localStorage.getItem(key);}catch{}
      const disk=await database('read'),candidates=[raw,disk].filter(Boolean).map(text=>{try{const parsed=typeof text==='string'?JSON.parse(text):text;return {text,stamp:parsed.format==='PandaUIStorage'?parsed.savedAt||0:0};}catch{return {text,stamp:0};}}).sort((a,b)=>b.stamp-a.stamp);
      if(candidates.length){let error;for(const candidate of candidates)try{saved=decodeBackup(candidate.text).state;savedStamp=candidate.stamp;return {state:copy(saved),source:'PandaUI 3',migrated:false};}catch(e){error=e;}throw error;}
      if(!preview||migrateLegacy){for(const legacyKey of ['kratom-denik-v1','banana_v7','banana_v6']){try{raw=localStorage.getItem(legacyKey);}catch{}if(raw){const decoded=decodeBackup(raw);saved=decoded.state;return {state:copy(saved),source:legacyKey,migrated:true};}}raw=await oldDatabase();if(raw){const decoded=decodeBackup(raw);saved=decoded.state;return {state:copy(saved),source:'PandaUI IndexedDB',migrated:true};}}
      saved=emptyState();return {state:copy(saved),source:'Nová aplikace',migrated:false};
    },
    async save(state){const stamp=Math.max(Date.now(),savedStamp+1),text=JSON.stringify({format:'PandaUIStorage',savedAt:stamp,data:state});let local=false;try{localStorage.setItem(key,text);local=true;}catch{}const idb=await database('write',text);if(!local&&!idb)throw Error('Data se nepodařilo uložit. Exportuj zálohu a zkontroluj volné místo.');saved=copy(state);savedStamp=stamp;return {local,indexedDB:!!idb};},
    snapshot(state){const text=JSON.stringify({createdAt:new Date().toISOString(),state});try{localStorage.setItem(preview?RESTORE_KEY+'-preview':RESTORE_KEY,text);}catch{throw Error('Nejde vytvořit bod obnovy. Nejdřív si stáhni zálohu a uvolni místo.');}},
    restorePoint(){let raw=null;try{raw=localStorage.getItem(preview?RESTORE_KEY+'-preview':RESTORE_KEY);}catch{}if(!raw)return null;const p=JSON.parse(raw);return {createdAt:p.createdAt,state:decodeBackup(p.state).state};}
  };
}
