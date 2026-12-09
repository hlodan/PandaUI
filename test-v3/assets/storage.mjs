import {decodeBackup,emptyState,copy} from './model.mjs';
const STORAGE_KEY='pandaui-v3-data',PREVIEW_KEY='pandaui-v3-preview',RESTORE_KEY='pandaui-v3-restore';
export function createStorage(preview=false,migrateLegacy=false){
  const key=preview?PREVIEW_KEY:STORAGE_KEY;let saved=null;
  const database=(mode,value)=>new Promise(resolve=>{try{const req=indexedDB.open(preview?'pandaui-v3-preview':'pandaui-v3',1);req.onupgradeneeded=()=>req.result.createObjectStore('state');req.onerror=()=>resolve(null);req.onsuccess=()=>{const db=req.result,t=db.transaction('state',mode==='read'?'readonly':'readwrite'),s=t.objectStore('state'),q=mode==='read'?s.get('current'):s.put(value,'current');q.onerror=()=>resolve(null);t.oncomplete=()=>{db.close();resolve(mode==='read'?q.result:true);};t.onerror=()=>{db.close();resolve(null);};};}catch{resolve(null);}});
  const oldDatabase=()=>new Promise(resolve=>{try{const req=indexedDB.open('bp',1);req.onupgradeneeded=()=>{};req.onerror=()=>resolve(null);req.onsuccess=()=>{const db=req.result;if(!db.objectStoreNames.contains('k')){db.close();resolve(null);return;}const q=db.transaction('k').objectStore('k').get('S');q.onsuccess=()=>{db.close();resolve(q.result||null);};q.onerror=()=>{db.close();resolve(null);};};}catch{resolve(null);}});
  return {
    key,
    async load(){
      let raw=null;try{raw=localStorage.getItem(key);}catch{}
      if(!raw)raw=await database('read');
      if(raw){saved=decodeBackup(raw).state;return {state:copy(saved),source:'PandaUI 3',migrated:false};}
      if(!preview||migrateLegacy){for(const legacyKey of ['kratom-denik-v1','banana_v7','banana_v6']){try{raw=localStorage.getItem(legacyKey);}catch{}if(raw){const decoded=decodeBackup(raw);saved=decoded.state;return {state:copy(saved),source:legacyKey,migrated:true};}}raw=await oldDatabase();if(raw){const decoded=decodeBackup(raw);saved=decoded.state;return {state:copy(saved),source:'PandaUI IndexedDB',migrated:true};}}
      saved=emptyState();return {state:copy(saved),source:'Nová aplikace',migrated:false};
    },
    async save(state){const text=JSON.stringify(state);let local=false;try{localStorage.setItem(key,text);local=true;}catch{}const idb=await database('write',text);if(!local&&!idb)throw Error('Data se nepodařilo uložit. Exportuj zálohu a zkontroluj volné místo.');saved=copy(state);return {local,indexedDB:!!idb};},
    snapshot(state){const text=JSON.stringify({createdAt:new Date().toISOString(),state});try{localStorage.setItem(preview?RESTORE_KEY+'-preview':RESTORE_KEY,text);}catch{throw Error('Nejde vytvořit bod obnovy. Nejdřív si stáhni zálohu a uvolni místo.');}},
    restorePoint(){let raw=null;try{raw=localStorage.getItem(preview?RESTORE_KEY+'-preview':RESTORE_KEY);}catch{}if(!raw)return null;const p=JSON.parse(raw);return {createdAt:p.createdAt,state:decodeBackup(p.state).state};}
  };
}
