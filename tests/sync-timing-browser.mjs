import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require('/Users/uncle.w/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage();
let document={schema:1,records:{}},revision=0,gets=0,posts=0,unavailable=false;
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/api/account',r=>r.fulfill({json:{user:{id:'timing-test',username:'timing-test',name:'timing-test'}}}));
await page.route('**/api/sync',async route=>{
 if(unavailable){await route.fulfill({status:503,json:{error:'sync_unavailable'}});return;}
 if(route.request().method()==='POST'){posts++;document=route.request().postDataJSON().document;revision++;}else gets++;
 await route.fulfill({json:{document,revision,updatedAt:Date.now()}});
});
try{
 await page.clock.install({time:new Date('2026-12-02T10:00:00Z')});
 await page.goto('http://127.0.0.1:8765/#home');await page.waitForFunction(()=>!!window.LicenseApp);
 const initial=gets;assert.equal(posts,0,'unchanged boot does not upload');
 await page.locator('[data-action=start]').click();
 const firstId=await page.evaluate(()=>window.LicenseApp.getState().attempt.questions[0].id);
 for(let i=0;i<5;i++){
  const answers=await page.evaluate(i=>{const a=window.LicenseApp.getState().attempt,q=window.LICENSE_BANKS[a.bank][a.questions[a.at].id-1];return i===0?[q.choices.map((_,j)=>j+1).find(n=>!q.key.includes(n)),...q.key.slice(1)]:q.key;},i);
  for(const n of answers)await page.locator('[data-action=option][data-id="'+n+'"]').click();
  await page.clock.fastForward(2000);
 }
 await page.locator('[data-action=exam-timer-toggle]').click();
 await page.evaluate(()=>{dispatchEvent(new Event('focus'));dispatchEvent(new Event('online'));});
 await page.clock.fastForward(120000);
 assert.equal(gets,initial,'answering, pause, focus and old 60-second polling cause no sync');assert.equal(posts,0);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.LICENSE_STORAGE_KEY)).attempt.at),5,'answers remain saved locally');
 for(let i=5;i<40;i++){
  const key=await page.evaluate(()=>{const a=window.LicenseApp.getState().attempt;return window.LICENSE_BANKS[a.bank][a.questions[a.at].id-1].key;});
  for(const n of key)await page.locator('[data-action=option][data-id="'+n+'"]').click();
 }
 await page.waitForURL(/#results\//);await page.waitForFunction(()=>document.querySelector('#cloud-status span')?.textContent==='已同步');
 assert.equal(posts,1,'exam completion uploads once');assert(Object.keys(document.records).some(k=>k.startsWith('h:')));
 const completedGets=gets;await page.clock.fastForward(120000);assert.equal(posts,1);assert.equal(gets,completedGets,'clean results page does not poll');
 // Normal changes wait for genuine inactivity outside the answering pages.
 await page.evaluate(()=>location.hash='home');await page.locator('[data-mode=wrong]').click();
 await page.clock.fastForward(20000);assert.equal(posts,1);await page.evaluate(()=>dispatchEvent(new PointerEvent('pointerdown')));
 await page.clock.fastForward(29900);assert.equal(posts,1);await page.clock.fastForward(1100);
 await page.waitForFunction(()=>document.querySelector('#cloud-status span')?.textContent==='已同步');assert.equal(posts,2,'idle changes upload after 30 seconds without interaction');
 // The existing review submit flow gets the same completion checkpoint.
 await page.evaluate(firstId=>startPractice([{bank:'car-new',id:firstId}],'mistakes'),firstId);await page.waitForURL(/#practice$/);
 const key=await page.evaluate(()=>{const item=window.LicenseApp.getState().review.list[0];return window.LICENSE_BANKS[item.bank][item.id-1].key;});
 for(const n of key)await page.locator('[data-action=option][data-id="'+n+'"]').click();
 await page.clock.fastForward(61000);assert.equal(posts,2,'review answers remain local until submission');
 await page.locator('[data-action=practice-submit]').click();await page.waitForURL(/#practice-results$/);await page.waitForFunction(()=>document.querySelector('#cloud-status span')?.textContent==='已同步');assert.equal(posts,3,'review completion uploads once');
 await page.evaluate(()=>location.hash='home');await page.locator('[data-mode=unseen]').click();await page.evaluate(()=>location.hash='account');await page.locator('[data-cloud=sync]').click();await page.waitForFunction(()=>document.querySelector('.sync-state')?.textContent==='已同步');assert.equal(posts,4,'manual sync stays immediate');
 await page.evaluate(()=>location.hash='home');await page.locator('[data-mode=updates]').click();unavailable=true;
 await page.reload();await page.waitForFunction(()=>!!window.LicenseApp);unavailable=false;
 await page.clock.fastForward(31000);await page.waitForFunction(()=>document.querySelector('#cloud-status span')?.textContent==='已同步');assert.equal(posts,5,'cached pending changes resume at idle after a temporary connection failure');
 assert.deepEqual(errors,[]);console.log('PASS: no answer/pause/focus/minute polling; immediate local save; one upload after exam/review; genuine 30-second idle gating; unchanged pages stay quiet; manual sync remains immediate.');
}finally{await browser.close();}
