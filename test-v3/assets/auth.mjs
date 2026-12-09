const AUTH_KEY='pandaui-access-v1';
function authConfig(preview){try{return JSON.parse(localStorage.getItem(preview?AUTH_KEY+'-v3-preview':AUTH_KEY)||(preview?localStorage.getItem(AUTH_KEY):null)||'{}')||{};}catch{return {};}}
const authHex=bytes=>[...bytes].map(v=>v.toString(16).padStart(2,'0')).join('');
async function pinHash(pin,salt){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);const bytes=Uint8Array.from(salt.match(/../g).map(s=>parseInt(s,16)));return authHex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes,iterations:150000},key,256)));}
function legacyPinHash(pin){let h=5381;for(const c of 'bp|'+pin)h=((h<<5)+h+c.charCodeAt(0))|0;return String(h);}
export function createAccess(stateProvider,preview,onUnlock){
  const key=preview?AUTH_KEY+'-v3-preview':AUTH_KEY,form=document.getElementById('accessForm'),pin=document.getElementById('accessPin'),repeat=document.getElementById('accessRepeat'),error=document.getElementById('accessError'),submit=document.getElementById('accessSubmit');let authorized=false,generation=0,busy=false,idle=Date.now(),changing=false;
  function hasPin(){const c=authConfig(preview),s=stateProvider();return /^[a-f\d]{32}$/.test(c.salt||'')&&/^[a-f\d]{64}$/.test(c.hash||'')||s.set.pinOn&&s.set.pin;}
  function show(){generation++;busy=false;authorized=false;changing=false;document.getElementById('privateApp').hidden=true;document.getElementById('access').hidden=false;document.getElementById('dialog').close();pin.value='';repeat.value='';error.textContent='';submit.disabled=false;const setup=!hasPin();submit.textContent=setup?'Vytvořit PIN':'Odemknout';document.getElementById('accessTitle').textContent=setup?'Nastav si PIN':'Vítej zpět';document.getElementById('accessHelp').textContent=setup?'Zvol 4 až 8 číslic pro přístup k přehledu.':'Zadej svůj stávající PIN.';document.getElementById('accessRepeatLabel').hidden=!setup;document.body.classList.add('locked');if(!document.hidden)pin.focus();}
  async function verify(value,c){if(c.hash)return await pinHash(value,c.salt)===c.hash;const s=stateProvider();return s.set.pinOn&&legacyPinHash(value)===s.set.pin;}
  form.onsubmit=async event=>{event.preventDefault();if(busy)return;const value=pin.value,c=authConfig(preview),setup=!hasPin(),gen=generation;
    if(c.lockedUntil>Date.now()){error.textContent='Další pokus za '+Math.ceil((c.lockedUntil-Date.now())/1000)+' s.';return;}
    if(!/^\d{4,8}$/.test(value)){error.textContent='Zadej 4 až 8 číslic.';return;}if(setup&&value!==repeat.value){error.textContent='PINy se neshodují.';return;}
    busy=true;submit.disabled=true;
    try{
      const okay=setup||await verify(value,c);if(gen!==generation||document.hidden)return;
      if(!okay){c.failed=(c.failed||0)+1;if(c.failed>=5){c.failed=0;c.lockedUntil=Date.now()+30000;}localStorage.setItem(key,JSON.stringify(c));error.textContent=c.lockedUntil>Date.now()?'Další pokus za 30 s.':'Nesprávný PIN.';pin.value='';return;}
      if(setup||!c.hash){c.salt=authHex(crypto.getRandomValues(new Uint8Array(16)));c.hash=await pinHash(value,c.salt);}
      if(gen!==generation||document.hidden)return;c.failed=0;c.lockedUntil=0;c.iterations=150000;localStorage.setItem(key,JSON.stringify(c));authorized=true;idle=Date.now();pin.value='';repeat.value='';document.getElementById('access').hidden=true;document.getElementById('privateApp').hidden=false;document.body.classList.remove('locked');onUnlock();
    }catch{error.textContent='PIN se nepodařilo ověřit nebo uložit. Zkontroluj prohlížeč a úložiště.';}finally{busy=false;submit.disabled=false;}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)show();else if(!authorized)pin.focus();});window.addEventListener('pagehide',show);window.addEventListener('pageshow',e=>{if(e.persisted)show();});
  for(const name of ['pointerdown','keydown','input','scroll'])document.addEventListener(name,()=>{if(authorized)idle=Date.now();},{passive:true});
  setInterval(()=>{if(authorized&&Date.now()-idle>Number(authConfig(preview).idleSeconds||300)*1000)show();},1000);
  return {show,lock:show,get unlocked(){return authorized;},setIdle(seconds){const c=authConfig(preview);c.idleSeconds=[60,300,900].includes(seconds)?seconds:300;localStorage.setItem(key,JSON.stringify(c));},get idleSeconds(){return authConfig(preview).idleSeconds||300;}};
}
