import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require('/Users/uncle.w/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const base='http://127.0.0.1:8765',username='qa_'+crypto.randomUUID().slice(0,8),password='Test-'+crypto.randomUUID();
const a=await browser.newContext({viewport:{width:390,height:844}}),b=await browser.newContext(),c=await browser.newContext();
const pa=await a.newPage(),pb=await b.newPage(),pc=await c.newPage(),errors=[];for(const p of [pa,pb,pc])p.on('pageerror',e=>errors.push(e.message));
const guestKey='koroad-zh-simulator-v1';
const legacy={prefs:{license:'two',edition:'new'},attempt:null,wrong:{'car-old:23':{id:23,bank:'car-old',answer:[1],count:3,reviewCorrect:2,mastered:true}},marked:{},viewed:{'car-old:23':true},history:[{id:'old-'+username,finishedAt:1,bank:'car-old',license:'two',mode:'random',weighted:true,score:0,rows:[{id:23,answer:[1],ok:false,points:2,type:'文字题',topic:'安全驾驶与法规'}]}]};
async function load(p,hash='account'){await p.goto(base+'/#'+hash);await p.waitForFunction(()=>!!window.LicenseApp);}
async function login(p,name=username,pass=password){await p.locator('input[name=username]').fill(name);await p.locator('input[name=password]').fill(pass);await p.locator('#account-form [type=submit]').click();await p.waitForFunction(()=>document.querySelector('[data-cloud=logout]'));}
async function sync(p){if(!p.url().endsWith('#account')){await p.goto(base+'/#account');await p.waitForFunction(()=>!!window.LicenseApp);}await p.locator('[data-cloud=sync]').click();await p.waitForFunction(()=>document.querySelector('.sync-state')?.textContent==='已同步');}
try{
 await load(pa);await pa.evaluate(({guestKey,legacy})=>localStorage.setItem(guestKey,JSON.stringify(legacy)),{guestKey,legacy});await pa.reload();await pa.waitForSelector('input[name=username]');
 await pa.locator('[data-mode=register]').click();await pa.locator('input[name=username]').fill(username);await pa.locator('input[name=password]').fill(password);await pa.locator('input[name=confirmPassword]').fill(password);await pa.locator('#account-form [type=submit]').click();await pa.waitForSelector('.recovery-code');const recoveryCode=await pa.locator('.recovery-code').textContent();assert.equal(recoveryCode.length,48);
 assert.equal(await pa.evaluate(k=>JSON.parse(localStorage.getItem(k)).history.length,guestKey),1,'registration must not overwrite the legacy guest cache');
 await pa.locator('[data-cloud=import]').click();await sync(pa);assert.equal(await pa.evaluate(()=>window.LicenseApp.getState().history.length),1);assert.equal(await pa.evaluate(()=>window.LicenseApp.getState().wrong['car-old:23'].mastered),true);
 await pa.locator('[data-cloud=import]').click();await sync(pa);assert.equal(await pa.evaluate(()=>window.LicenseApp.getState().wrong['car-old:23'].count),3,'second import must not double counters');
 await load(pb);await login(pb);await sync(pb);assert.equal(await pb.evaluate(()=>window.LicenseApp.getState().history.length),1,'second device receives legacy history');
 await pa.goto(base+'/#home');await pa.locator('[data-mode=updates]').click();await pa.locator('[data-action=start]').click();await pa.locator('[data-action=flag]').click();
 const first=await pa.evaluate(()=>{const a=window.LicenseApp.getState().attempt;const q=window.LICENSE_BANKS[a.bank][a.questions[0].id-1];return [q.choices.map((_,n)=>n+1).find(n=>!q.key.includes(n)),...q.key.slice(1)];});
 for(const n of first)await pa.locator('[data-action=option][data-id="'+n+'"]').click();
 await pa.locator('[data-action=exam-timer-toggle]').click();await sync(pa);await sync(pb);
 const draftA=await pa.evaluate(()=>window.LicenseApp.getState().attempt),draftB=await pb.evaluate(()=>window.LicenseApp.getState().attempt);assert.deepEqual(draftB,draftA,'questions, selected answers and paused timer sync');
 await pb.goto(base+'/#home');await pb.locator('[data-action=resume]').click();assert.equal(await pb.locator('.question-source').innerText().then(x=>x.includes('本场 2/40')),true);await pb.goto(base+'/#account');
 await pa.goto(base+'/#home');await pa.locator('[data-action=resume]').click();
 for(let i=1;i<40;i++){
  const answers=await pa.evaluate(({i})=>{const a=window.LicenseApp.getState().attempt;const q=window.LICENSE_BANKS[a.bank][a.questions[a.at].id-1];if(i===0){const alternative=q.choices.map((_,n)=>n+1).find(n=>!q.key.includes(n));return [alternative,...q.key.slice(1)];}return q.key;},{i});
  for(const n of answers)await pa.locator('[data-action=option][data-id="'+n+'"]').click();
 }
 await pa.waitForURL(/#results\//);await sync(pa);await sync(pb);
 const result=await pb.evaluate(()=>{const s=window.LicenseApp.getState();return {n:s.history.length,wrong:Object.keys(s.wrong).length,marked:Object.keys(s.marked).length,score:s.history[0].score};});assert.equal(result.n,2);assert.equal(result.wrong,2);assert.equal(result.marked,1);assert.equal(result.score,97.5);
 await b.setOffline(true);
 // A hash navigation stays local while offline.
 await pb.evaluate(()=>location.hash='home');await pb.locator('[data-mode=wrong]').click();
 await b.setOffline(false);await sync(pb);await sync(pa);assert.equal(await pa.evaluate(()=>window.LicenseApp.getState().prefs.mode),'wrong','offline changes upload on reconnect');
 // Independent accounts have isolated data. Anonymous visitors cannot read or write it.
 await load(pc);const anonymous=await pc.evaluate(async()=>({get:(await fetch('/api/sync')).status,post:(await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status}));assert.deepEqual(anonymous,{get:401,post:401});
 await pc.locator('[data-mode=register]').click();await pc.locator('input[name=username]').fill(username+'_other');await pc.locator('input[name=password]').fill(password);await pc.locator('input[name=confirmPassword]').fill(password);await pc.locator('#account-form [type=submit]').click();await pc.waitForSelector('.recovery-code');await sync(pc);assert.equal(await pc.evaluate(()=>window.LicenseApp.getState().history.length),0);
 // A stale tab must not upload its old account's records after another tab changes the session.
 await pa.request.post(base+'/api/auth/login',{headers:{Origin:base},data:{username:username+'_other',password}});
 await pa.locator('[data-cloud=sync]').click();await pa.waitForSelector('#account-form');await sync(pc);assert.equal(await pc.evaluate(()=>window.LicenseApp.getState().history.length),0,'stale-tab upload cannot cross accounts');
 await pa.request.post(base+'/api/auth/login',{headers:{Origin:base},data:{username,password}});await pa.reload();await pa.waitForFunction(()=>!!window.LicenseApp);await sync(pa);
 const csrf=await pa.request.post(base+'/api/sync',{headers:{Origin:'https://evil.example','Content-Type':'application/json'},data:'{}'});assert.equal(csrf.status(),403);
 // Real simultaneous uploads retain both independent records through revision conflicts.
 const current=await pb.evaluate(async()=>await (await fetch('/api/sync')).json());const docs=[];for(const id of ['parallel-a','parallel-b']){const doc=structuredClone(current.document);doc.records['h:'+id]={clock:[Date.now(),id],value:{id,bank:'car-new',license:'two',mode:'random',score:100,finishedAt:Date.now(),rows:[]}};docs.push(doc);}
 const upload=(p,document,revision)=>p.evaluate(async({document,revision})=>{const r=await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({document,revision})});return {status:r.status,body:await r.json()};},{document,revision});
 const parallel=await Promise.all([upload(pa,docs[0],current.revision),upload(pb,docs[1],current.revision)]);assert.deepEqual(parallel.map(r=>r.status).sort(),[200,409]);const loser=parallel.findIndex(r=>r.status===409);await upload(loser?pb:pa,docs[loser],parallel[loser].body.revision);await sync(pb);assert.equal(await pb.evaluate(()=>window.LicenseApp.getState().history.length),4);
 await pa.reload();await pa.waitForFunction(()=>!!window.LicenseApp);assert.equal(await pa.locator('[data-cloud=logout]').count(),1,'login persists on reload');
 assert.equal(await pa.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await pa.screenshot({path:'/tmp/license-account-mobile.png',fullPage:true});
 // Password recovery is single-use and invalidates the other device session.
 await pb.locator('[data-cloud=logout]').click();await pb.waitForSelector('input[name=username]');await pb.locator('[data-mode=reset]').click();await pb.locator('input[name=username]').fill(username);await pb.locator('input[name=recoveryCode]').fill(recoveryCode);const newPassword=password+'!';await pb.locator('input[name=password]').fill(newPassword);await pb.locator('input[name=confirmPassword]').fill(newPassword);await pb.locator('#account-form [type=submit]').click();await pb.waitForSelector('.recovery-code');assert.equal(await pa.evaluate(async()=>(await fetch('/api/sync')).status),401);
 const reused=await pb.evaluate(async({username,password,recoveryCode})=>{const r=await fetch('/api/auth/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password,recoveryCode})});return r.status;},{username,password:newPassword,recoveryCode});assert.equal(reused,401);
 assert.deepEqual(errors,[]);console.log('PASS: custom registration/login, two-device sync, guest backup/import/dedup, exam auto-submit and wrong/marked sync, account isolation, anonymous/CSRF rejection, concurrent updates, persistent sessions, mobile layout, recovery and revocation.');
}catch(error){console.error(error);console.error('Visible account feedback:',await pa.locator('#view').innerText().catch(()=>''));process.exitCode=1;}finally{await browser.close();}
