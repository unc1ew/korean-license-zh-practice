// Shared, deterministic record merge. Learning IDs are display-only, never credentials.
export const emptyDocument=()=>({schema:1,records:{}});
const safeKey=k=>typeof k==='string'&&/^[hwmvf]:[^\u0000-\u001f]{1,180}$/.test(k)&&!k.includes('__proto__');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const vectorSum=v=>Object.values(v||{}).reduce((n,x)=>n+x,0);
const vectorMerge=(a={},b={})=>Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,Math.max(a[k]||0,b[k]||0)]));
export function compareClocks(a,b){return a[0]-b[0]||a[1].localeCompare(b[1]);}
export function validateDocument(doc){
 if(!doc||doc.schema!==1||!doc.records||typeof doc.records!=='object'||Array.isArray(doc.records))return false;
 const entries=Object.entries(doc.records);
 if(entries.length>50000)return false;
 return entries.every(([key,r])=>safeKey(key)&&r&&Array.isArray(r.clock)&&r.clock.length===2&&Number.isSafeInteger(r.clock[0])&&r.clock[0]>=0&&typeof r.clock[1]==='string'&&r.clock[1].length<=100&&Object.hasOwn(r,'value')&&['counts','corrects'].every(field=>!r[field]||(typeof r[field]==='object'&&!Array.isArray(r[field])&&Object.entries(r[field]).every(([d,n])=>d.length<=100&&Number.isSafeInteger(n)&&n>=0&&n<=100000000))));
}
export function mergeDocuments(a=emptyDocument(),b=emptyDocument()){
 const records={...a.records};
 for(const [key,incoming] of Object.entries(b.records)){
  const current=records[key];
  if(!current){records[key]=structuredClone(incoming);continue;}
  const winner=compareClocks(current.clock,incoming.clock)>=0?current:incoming;
  records[key]=key.startsWith('w:')?{...winner,counts:vectorMerge(current.counts,incoming.counts),corrects:vectorMerge(current.corrects,incoming.corrects)}:structuredClone(winner);
 }
 return {schema:1,records};
}
export function materialize(doc){
 const state={prefs:{license:'two',edition:'auto'},attempt:null,wrong:{},marked:{},viewed:{},review:null,reviewReport:null,report:null,history:[]};
 for(const [key,r] of Object.entries(doc.records)){
  const id=key.slice(2);
  if(key.startsWith('h:')&&r.value)state.history.push(r.value);
  if(key.startsWith('w:')&&r.value){const correct=vectorSum(r.corrects);state.wrong[id]={...r.value,count:vectorSum(r.counts),reviewCorrect:correct,mastered:r.outcome==='correct'&&correct>=2};}
  if(key.startsWith('m:')&&r.value)state.marked[id]=r.value;
  if(key.startsWith('v:')&&r.value)state.viewed[id]=true;
  if(key.startsWith('f:')&&['prefs','attempt','review','reviewReport'].includes(id)&&(id!=='prefs'||r.value))state[id]=r.value;
 }
 state.history.sort((a,b)=>(b.finishedAt||0)-(a.finishedAt||0));
 state.report=state.history[0]||null;
 if(state.attempt&&state.history.some(r=>r.id===state.attempt.id))state.attempt=null;
 return structuredClone(state);
}
export function captureState(state,previous=emptyDocument(),device='device',seed=false){
 const doc=structuredClone(previous),before=materialize(previous);
 let tick=seed?0:Math.max(Date.now(),...Object.values(doc.records).map(r=>r.clock[0]));
 const put=(key,value,extra={})=>{doc.records[key]={clock:[++tick,device],value:structuredClone(value),...extra};};
 const history=[...(state.history||[])];if(state.report&&!history.some(r=>r.id===state.report.id))history.push({...state.report,id:state.report.id||'legacy'});
 for(const report of history)if(report?.id&&!same(before.history.find(r=>r.id===report.id),report))put('h:'+report.id,report);
 for(const [field,prefix] of [['wrong','w:'],['marked','m:'],['viewed','v:']]){
  const values=state[field]||{},oldValues=before[field]||{};
  for(const id of new Set([...Object.keys(values),...Object.keys(oldValues)])){
   const value=values[id]??null,old=oldValues[id]??null;if(same(value,old))continue;
   if(field!=='wrong'){put(prefix+id,value);continue;}
   const previousRecord=doc.records['w:'+id]||{};
   const counts={...previousRecord.counts},corrects={...previousRecord.corrects};
   const source=seed?'legacy':device;
   const delta=Math.max(0,(value?.count||0)-(old?.count||0)),correctDelta=Math.max(0,(value?.reviewCorrect||0)-(old?.reviewCorrect||0));
   counts[source]=(counts[source]||0)+delta;corrects[source]=(corrects[source]||0)+correctDelta;
   const outcome=seed?(value?.mastered?'correct':'wrong'):delta?'wrong':correctDelta?'correct':value?.mastered?'correct':previousRecord.outcome||'wrong';
   put('w:'+id,value,{counts,corrects,outcome});
  }
 }
 for(const field of ['prefs','attempt','review','reviewReport'])if(Object.hasOwn(state,field)&&!same(state[field]??null,before[field]??null))put('f:'+field,state[field]??null);
 return doc;
}
export function importLocal(cloud,local,device){
 const imported=captureState(local,emptyDocument(),device,true);
 // Existing cloud preferences and drafts take precedence over an imported device backup.
 for(const key of Object.keys(imported.records))if(key.startsWith('f:')&&cloud.records[key])delete imported.records[key];
 return mergeDocuments(cloud,imported);
}
