import {emptyDocument,mergeDocuments,captureState,materialize,importLocal} from './sync-model.js';
const guestKey='koroad-zh-simulator-v1',lastAccountKey=guestKey+'-last-account';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
const save=(k,v)=>{localStorage.setItem(k,JSON.stringify(v));};
let device=read(guestKey+'-device');if(!device){device=crypto.randomUUID();save(guestKey+'-device',device);}
let user=null,verified=false,doc=emptyDocument(),revision=0,updatedAt=0,inFlight=null,timer=null,authMode='login',authError='',recoveryCode='',status='正在连接云端',accountKey=guestKey,docKey='',lastBackup=null;
let dirty=false,lastActivity=Date.now();
const idleSyncDelay=30000;
const isAnswering=()=>['exam','practice'].includes(location.hash.slice(1).split('/')[0]);
const errors={invalid_login:'用户名或密码不正确。',username_taken:'这个用户名已被使用，请换一个。',invalid_credentials_format:'用户名需为 3–32 个字、字母、数字、下划线或短横线；密码需为 10–128 位。',too_many_attempts:'尝试次数过多，请 15 分钟后再试。',invalid_recovery:'用户名或恢复码不正确。',service_unavailable:'账号服务暂时不可用，请稍后重试。',sync_unavailable:'同步暂时不可用，本机记录已保留。',too_large:'本次数据量过大，请先下载备份。'};
async function request(path,options={}){
 const response=await fetch(path,{...options,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{...(options.body?{'Content-Type':'application/json'}:{}),...(path==='/api/sync'&&user?{'X-Learning-Account':user.id}:{}),...options.headers}});
 let body;try{body=await response.json();}catch{throw new Error('service_unavailable');}
 if(!response.ok&&!(response.status===409&&path==='/api/sync'&&body.error==='conflict'))throw Object.assign(new Error(body.error||'service_unavailable'),{status:response.status});
 return {...body,httpStatus:response.status};
}
const snapshot=()=>window.LicenseApp?.getState()||read(accountKey)||{};
function remember(){if(user&&docKey)save(docKey,doc);}
function backupCurrent(){const value=read(accountKey);if(value){lastBackup=accountKey+'-before-cloud-merge';save(lastBackup,{savedAt:Date.now(),state:value});}}
function showStatus(text){status=text;paint();}
function guestRecords(){const state=read(guestKey)||{};const history=state.history||[];return {state,exams:history.length|| (state.report?1:0),wrong:Object.keys(state.wrong||{}).length,marked:Object.keys(state.marked||{}).length,draft:!!state.attempt||!!state.review};}
function changed(a,b){return JSON.stringify(a)!==JSON.stringify(b);}
function adopt(){
 const state=materialize(doc);
 if(window.LicenseApp)window.LicenseApp.applyState(state);
 else save(accountKey,state);
}
function renderBanner(){
 const bar=document.querySelector('#cloud-status');if(!bar)return;
 const footer=document.querySelector('footer span');if(footer)footer.textContent=user?'本机保留缓存，登录后自动同步云端':'练习记录保存在当前浏览器，登录后可同步';
 const content=`<div><strong title="${user?esc(user.name||user.username):'跨设备同步'}">${user?esc(user.name||user.username):'跨设备同步'}</strong><span class="header-sync-status" title="${esc(status)}">${esc(status)}</span></div><a class="button header-account-link" href="#account" aria-label="${user?'账号与同步':'登录 / 注册'}"><span class="account-full">${user?'账号与同步':'登录 / 注册'}</span><span class="account-short" aria-hidden="true">${user?'账号':'登录'}</span></a>`;
 if(bar.innerHTML!==content)bar.innerHTML=content;
}
function paint(){renderBanner();if(location.hash==='#account'&&window.LicenseApp)window.LicenseApp.render();}
function accountPage(){
 const guest=guestRecords();
 if(!user||!verified){
  return `<section class="card account-card"><h1>账号与云端同步</h1><p>设置自己的用户名和密码，在其他设备登录同一账号，即可继续查看成绩、错题和学习进度。</p><div class="exam-modes" role="group" aria-label="账号操作">${[['login','登录'],['register','注册账号'],['reset','找回密码']].map(([mode,label])=>`<button type="button" data-cloud="auth-mode" data-mode="${mode}" aria-pressed="${authMode===mode}">${label}</button>`).join('')}</div>
  <form id="account-form" class="account-form"><label>用户名<input name="username" autocomplete="username" minlength="3" maxlength="32" required placeholder="3–32 个字、字母、数字、_ 或 -" autocapitalize="none" spellcheck="false"></label>
  ${authMode==='reset'?'<label>恢复码<input name="recoveryCode" autocomplete="off" required maxlength="48" placeholder="注册时保存的 48 位恢复码" spellcheck="false"></label>':''}
  <label>${authMode==='reset'?'新密码':'密码'}<span class="password-row"><input name="password" type="password" autocomplete="${authMode==='login'?'current-password':'new-password'}" minlength="10" maxlength="128" required placeholder="至少 10 位"><button type="button" data-cloud="show-password" aria-label="显示密码">显示</button></span></label>
  ${authMode!=='login'?'<label>确认密码<input name="confirmPassword" type="password" autocomplete="new-password" minlength="10" maxlength="128" required placeholder="再次输入密码"></label>':''}
  <p id="account-error" class="account-error" role="alert">${esc(authError)}</p><button class="primary" type="submit">${authMode==='login'?'登录并同步':authMode==='register'?'注册并开启同步':'重设密码并登录'}</button></form>
  <p class="muted">${authMode==='reset'?'需要注册时保存的恢复码。重设密码会让其他设备退出账号。':'无需 GPT 账号。用户名不区分英文字母大小写；密码区分大小写。'}</p></section>
  <section class="card account-card"><h2>本机记录会保留</h2><p>本机有 ${guest.exams} 次考试、${guest.wrong} 道历史错题、${guest.marked} 道标记题${guest.draft?'，还有未完成的练习':''}。登录后可选择合并。</p><button data-cloud="export">下载本机记录备份</button></section>`;
 }
 const state=snapshot(),time=updatedAt?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'}).format(updatedAt):'尚未同步';
 return `<section class="card account-card"><div class="section-head"><div><h1>账号与云端同步</h1><p>用户名 / 学习 ID：<strong>${esc(user.name||user.username)}</strong></p></div><button data-cloud="logout">退出登录</button></div><p class="sync-state" role="status">${esc(status)}</p><p class="muted">最近云端保存：${time}（韩国时间）</p><p>${state.history?.length||0} 次考试 · ${Object.keys(state.wrong||{}).length} 道历史错题 · ${Object.keys(state.marked||{}).length} 道标记题</p><div class="actions"><button class="primary" data-cloud="sync" ${!verified?'disabled':''}>立即同步</button><button data-cloud="copy-id">复制用户名</button><button data-cloud="export">下载记录备份</button></div><p class="muted">答题时先保存到本机，每场考试或重练结束后自动同步。其他修改会在页面闲置 30 秒后同步。换设备前，也可以点击“立即同步”保存当前进度。</p><p class="muted">同一场考试建议只在一台设备答题。同时练习会合并历史；进行中的考试以最近保存的进度为准。</p></section>
 ${recoveryCode?`<section class="card account-card recovery-card"><h2>保存你的恢复码</h2><p>忘记密码时，用用户名和这段恢复码重设密码。恢复码仅显示这一次，请保存到自己安全的地方。</p><code class="recovery-code">${esc(recoveryCode)}</code><div class="actions"><button data-cloud="copy-recovery">复制恢复码</button><button data-cloud="download-recovery">下载恢复码</button><button data-cloud="hide-recovery">我已保存</button></div></section>`:''}
 ${(guest.exams||guest.wrong||guest.marked||guest.draft)?`<section class="card account-card"><h2>合并原来的本机记录</h2><p>检测到登录前的 ${guest.exams} 次考试、${guest.wrong} 道历史错题、${guest.marked} 道标记题${guest.draft?'及未完成练习':''}。确认这些是你自己的记录后，可以合并到账号中。相同考试只保留一份，原记录会保留备份。</p><button data-cloud="import">合并本机记录到此账号</button><p id="import-feedback" class="muted" role="status"></p></section>`:''}`;
}
function pendingStatus(){return !navigator.onLine?'离线中，本机已保存':isAnswering()?'本机已保存，答完后同步':'本机已保存，空闲时同步';}
function scheduleSync(delay=idleSyncDelay){
 clearTimeout(timer);timer=null;
 if(!user||!verified||!dirty||inFlight||isAnswering()||document.visibilityState==='hidden')return;
 timer=setTimeout(()=>{
  timer=null;
  if(!dirty||!verified||isAnswering()||document.visibilityState==='hidden')return;
  const remaining=idleSyncDelay-(Date.now()-lastActivity);
  if(remaining>0){scheduleSync(remaining);return;}
  flush();
 },delay);
}
function queue(state){
 if(!user)return;
 const next=captureState(state,doc,device);
 if(!changed(next,doc))return;
 doc=next;dirty=true;remember();status=pendingStatus();renderBanner();scheduleSync();
}
function checkpoint(){
 // Completion is explicit; a paused exam is still an answering page.
 if(!user||!verified||!dirty)return;
 clearTimeout(timer);timer=null;return flush();
}
async function flush(){
 if(!user||!verified)return;
 if(inFlight)return inFlight;
 clearTimeout(timer);timer=null;
 inFlight=(async()=>{
  showStatus('正在同步…');
  try{
   for(let tries=0;tries<5;tries++){
    const remote=await request('/api/sync');
    doc=mergeDocuments(remote.document,doc);revision=remote.revision;
    // Queue() continues collecting edits while the network request is in flight.
    const sent=structuredClone(doc);
    const response=changed(sent,remote.document)?await request('/api/sync',{method:'POST',body:JSON.stringify({document:sent,revision})}):remote;
    if(response.httpStatus===409){doc=mergeDocuments(response.document,doc);remember();continue;}
    doc=mergeDocuments(response.document,doc);revision=response.revision;updatedAt=response.updatedAt;remember();adopt();
    if(!changed(doc,response.document)){dirty=false;showStatus('已同步');return;}
    dirty=true;
    if(isAnswering()){status=pendingStatus();renderBanner();return;}
   }
   showStatus('本机已保存，正在合并其他设备的更新');scheduleSync();
  }catch(error){
   dirty=true;
   if(error.status===401||error.message==='account_changed'){verified=false;showStatus(error.message==='account_changed'?'其他页面已切换账号，本机记录已保留，请重新登录':'登录已过期，本机记录已保留，请重新登录');}
   else showStatus(navigator.onLine?(errors[error.message]||'连接失败，本机已保存，稍后自动重试'):'离线中，联网后自动同步');
  }
 })();
 try{await inFlight;}finally{inFlight=null;if(dirty)scheduleSync();}
}
function download(name,value){const url=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function copy(text,button){try{await navigator.clipboard.writeText(text);button.textContent='已复制';}catch{button.textContent='请长按上方文字复制';}}
async function activate(nextUser){
 user=nextUser;verified=true;accountKey=guestKey+'-account-'+user.id;docKey=accountKey+'-sync';
 save(lastAccountKey,user);window.LICENSE_STORAGE_KEY=accountKey;window.LicenseApp?.setStorageKey(accountKey);
 const cached=read(docKey);doc=cached?.schema===1?cached:captureState(read(accountKey)||{},emptyDocument(),device,true);dirty=Object.keys(doc.records).length>0;
 try{const remote=await request('/api/sync');doc=mergeDocuments(remote.document,doc);dirty=changed(doc,remote.document);revision=remote.revision;updatedAt=remote.updatedAt;remember();backupCurrent();adopt();status=dirty?pendingStatus():'已同步';}catch{status='本机已保存，连接云端后继续同步';}
}
window.LicenseCloud={queue,checkpoint,page:accountPage,storageLabel:()=>user?'本机保留缓存，登录后自动同步云端':'练习记录保存在当前浏览器，登录后可同步'};
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-cloud]');if(!button)return;
 const action=button.dataset.cloud;
 if(action==='auth-mode'){authMode=button.dataset.mode;authError='';paint();}
 if(action==='show-password'){const input=button.parentElement.querySelector('input');input.type=input.type==='password'?'text':'password';button.textContent=input.type==='password'?'显示':'隐藏';}
 if(action==='sync'){await flush();}
 if(action==='copy-id')await copy(user.name||user.username,button);
 if(action==='copy-recovery')await copy(recoveryCode,button);
 if(action==='download-recovery')download('韩国驾照账号恢复码.txt',`用户名：${user.name||user.username}\n恢复码：${recoveryCode}\n请私下保存，勿发给别人。\n`);
 if(action==='hide-recovery'){recoveryCode='';paint();}
 if(action==='export')download('韩国驾照学习记录-'+new Date().toISOString().slice(0,10)+'.json',{format:'korean-license-backup-v1',exportedAt:Date.now(),username:user?.username||null,state:snapshot()});
 if(action==='import'){
  button.disabled=true;backupCurrent();save(guestKey+'-before-account-import',{savedAt:Date.now(),state:guestRecords().state});
  doc=importLocal(doc,guestRecords().state,device);dirty=true;remember();adopt();await flush();
  document.querySelector('#import-feedback')?.append(document.createTextNode('本机记录已合并；原有记录和备份均已保留。'));
 }
 if(action==='logout'){
  button.disabled=true;await flush();
  try{await request('/api/auth/logout',{method:'POST',body:'{}'});localStorage.removeItem(lastAccountKey);location.reload();}catch{button.disabled=false;showStatus('退出失败，请联网后重试。');}
 }
});
document.addEventListener('submit',async event=>{
 if(event.target.id!=='account-form')return;event.preventDefault();
 const form=event.target,inputs=new FormData(form),payload=Object.fromEntries(inputs),feedback=form.querySelector('#account-error'),button=form.querySelector('[type=submit]');
 if(authMode!=='login'&&payload.password!==payload.confirmPassword){feedback.textContent='两次输入的密码不一致。';return;}
 delete payload.confirmPassword;button.disabled=true;feedback.textContent='正在处理…';
 try{
  const result=await request('/api/auth/'+authMode,{method:'POST',body:JSON.stringify(payload)});
  // Passwords and recovery codes never enter localStorage, exports, or sync records.
  form.reset();recoveryCode=result.recoveryCode||'';await activate(result.user);window.LicenseApp?.setStorageKey(accountKey);adopt();paint();await flush();
 }catch(error){feedback.textContent=errors[error.message]||'网络连接失败，请重试。';button.disabled=false;}
});
async function boot(){
 try{const response=await request('/api/account');if(response.user)await activate(response.user);else{status='登录后同步，当前记录仅保存在本机';localStorage.removeItem(lastAccountKey);}}
 catch{const previous=read(lastAccountKey);if(previous){user=previous;accountKey=guestKey+'-account-'+user.id;docKey=accountKey+'-sync';doc=read(docKey)||emptyDocument();dirty=Object.keys(doc.records).length>0;}status='暂时离线，本机记录可继续使用';}
 window.LICENSE_STORAGE_KEY=accountKey;
 await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/app.js?v=cloud-1';script.onload=resolve;script.onerror=reject;document.head.append(script);});
 paint();scheduleSync();
}
function activity(){lastActivity=Date.now();if(dirty&&!timer&&!inFlight)scheduleSync();}
for(const event of ['pointerdown','keydown','input','scroll'])window.addEventListener(event,activity,{passive:true});
window.addEventListener('hashchange',()=>{lastActivity=Date.now();scheduleSync();if(dirty){status=pendingStatus();renderBanner();}});
window.addEventListener('online',async()=>{if(!verified){const response=await request('/api/account').catch(()=>null);if(response?.user&&response.user.id===user?.id)verified=true;}scheduleSync();});
window.addEventListener('focus',()=>{lastActivity=Date.now();scheduleSync();});
window.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){clearTimeout(timer);timer=null;}else{lastActivity=Date.now();scheduleSync();}});
// Closing a tab saves locally; pending edits are uploaded at the next completion or idle period.
window.addEventListener('pagehide',()=>{clearTimeout(timer);if(user)remember();});
boot().catch(()=>{document.querySelector('#view').innerHTML='<section class="card"><h1>暂时无法加载</h1><p>本机记录仍然保留，请刷新页面重试。</p></section>';});
