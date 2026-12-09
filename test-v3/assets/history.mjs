export function historyDateKey(value){const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
export function historyMonthKey(date=new Date()){return historyDateKey(date).slice(0,7);}
export function shiftHistoryMonth(month,step){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return historyMonthKey();const [y,m]=month.split('-').map(Number),d=new Date(y,m-1+step,1,12);return historyMonthKey(d);}
export function recordsOnDay(logs,key){return logs.filter(l=>!l.isAdjustment&&historyDateKey(l.timestamp)===key).sort((a,b)=>a.timestamp.localeCompare(b.timestamp));}
export function historyCalendar(logs,month){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return [];
  const [year,m]=month.split('-').map(Number),first=new Date(year,m-1,1,12),offset=(first.getDay()+6)%7,days=new Date(year,m,0,12).getDate(),group=new Map();
  for(const l of logs){if(l.isAdjustment)continue;const key=historyDateKey(l.timestamp);if(!key.startsWith(month+'-'))continue;const a=group.get(key)||{grams:0,count:0};a.grams+=Number(l.amount)||0;a.count++;group.set(key,a);}
  return [...Array.from({length:offset},(_,i)=>({key:'empty-'+i,empty:true})),...Array.from({length:days},(_,i)=>{const key=month+'-'+String(i+1).padStart(2,'0'),v=group.get(key)||{grams:0,count:0};return {key,day:i+1,empty:false,...v};})];
}
