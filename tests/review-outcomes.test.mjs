import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {captureState,emptyDocument,materialize,mergeDocuments} from '../public/sync-model.js';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
function app(){
 const state={wrong:{},marked:{},reviewReport:null};
 const ctx=vm.createContext({data:state,filter:'pending',review:null,requiredReviewCorrect:2,window:{},
  wrongKey:(bank,id)=>bank+':'+id,get:()=>({key:[2]}),pickedRight:(q,a)=>a.length===q.key.length&&q.key.every(n=>a.includes(n)),
  persist(){},navig(){},render(){},alert(){}});
 vm.runInContext(section('function restoreReviewOutcomes(', '\nrestoreReviewOutcomes(data);')+
  section('function reviewItems(', '\nfunction examMistakes(')+
  section('function practiceKey(', '\nfunction startPractice(')+
  section('function finishPractice(', '\nfunction practiceResults('),ctx);
 return ctx;
}
const entry=(id,extra={})=>({bank:'car-old',id,count:1,reviewCorrect:0,mastered:false,...extra});
const ids=items=>Array.from(items,x=>x.id);

test('each review classifies still-wrong items and removes newly correct ones without deleting history',()=>{
 const a=app();a.data.wrong={'car-old:1':entry(1), 'car-old:2':entry(2,{lastReviewOk:false,count:4}), 'car-old:3':entry(3,{count:5})};
 a.review={list:[entry(1),entry(2)],at:0,answers:{'car-old:1':[1],'car-old:2':[2]}};
 a.finishPractice();
 assert.deepEqual(ids(a.reviewItems('reviewWrong')),[1]);
 assert.equal(a.data.wrong['car-old:1'].lastReviewOk,false);
 assert.equal(a.data.wrong['car-old:1'].count,2);
 assert.equal(a.data.wrong['car-old:2'].lastReviewOk,true);
 assert.equal(a.data.wrong['car-old:2'].reviewCorrect,1);
 assert.equal(a.data.wrong['car-old:3'].lastReviewOk,undefined);
 assert.equal(a.reviewItems('all').length,3);
 assert.deepEqual(Array.from(a.data.reviewReport,x=>x.lastReviewOk),[false,true]);
 // Calling finish again after submission must not count the same error twice.
 a.finishPractice();assert.equal(a.data.wrong['car-old:1'].count,2);
 a.review={list:[entry(1)],at:0,answers:{'car-old:1':[2]}};a.finishPractice();
 assert.equal(a.reviewItems('reviewWrong').length,0);assert.equal(a.reviewItems('all').length,3);
});
test('unfinished practice is not recorded as another mistake',()=>{
 const a=app();a.data.wrong={'car-old:1':entry(1)};a.review={list:[entry(1)],at:0,answers:{}};a.finishPractice();
 assert.equal(a.data.wrong['car-old:1'].count,1);assert.equal(a.data.wrong['car-old:1'].lastReviewOk,undefined);assert(a.review);
});
test('existing latest review is recovered without guessing outcomes from cumulative mistake counts',()=>{
 const a=app();a.data.wrong={'car-old:1':entry(1,{count:5}),'car-old:2':entry(2),'car-old:3':entry(3,{lastReviewOk:true})};
 a.data.reviewReport=[{bank:'car-old',id:1,ok:false},{bank:'car-old',id:3,ok:false}];a.restoreReviewOutcomes(a.data);
 assert.deepEqual(ids(a.reviewItems('reviewWrong')),[1]);assert.equal(a.data.wrong['car-old:3'].lastReviewOk,true);assert.equal(a.data.wrong['car-old:2'].lastReviewOk,undefined);
});
test('review outcome survives cloud round trips and a later correct review clears it',()=>{
 const initial={history:[],wrong:{'car-old:1':entry(1,{lastReviewOk:false})},marked:{},viewed:{}};
 const old=captureState(initial,emptyDocument(),'a');assert.equal(materialize(old).wrong['car-old:1'].lastReviewOk,false);
 const state=materialize(old);state.wrong['car-old:1'].lastReviewOk=true;state.wrong['car-old:1'].reviewCorrect=1;
 const next=captureState(state,old,'b');const merged=mergeDocuments(old,next);
 assert.equal(materialize(merged).wrong['car-old:1'].lastReviewOk,true);assert.equal(materialize(merged).wrong['car-old:1'].count,1);
});
