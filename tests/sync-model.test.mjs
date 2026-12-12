import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emptyDocument,captureState,mergeDocuments,materialize,importLocal,validateDocument} from '../public/sync-model.js';
const base=()=>({prefs:{license:'two',edition:'auto'},history:[],wrong:{},marked:{},viewed:{},attempt:null,review:null,reviewReport:null});
const wrong=()=>({bank:'car-new',id:23,answer:[1],count:1,reviewCorrect:0,mastered:false});
test('two devices preserve independent exams and wrong answers under either merge order',()=>{
 const a=base(),b=base();a.history=[{id:'a',finishedAt:1,rows:[]}];b.history=[{id:'b',finishedAt:2,rows:[]}];a.wrong['car-new:23']=wrong();b.wrong['car-new:23']=wrong();
 const da=captureState(a,emptyDocument(),'a'),db=captureState(b,emptyDocument(),'b');
 const x=mergeDocuments(da,db),y=mergeDocuments(db,da);
 assert.deepEqual(materialize(x),materialize(y));assert.equal(materialize(x).history.length,2);assert.equal(materialize(x).wrong['car-new:23'].count,2);assert.deepEqual(materialize(mergeDocuments(x,x)),materialize(x));assert(validateDocument(x));
});
test('independent correct reviews add without losing mastery; a later wrong reopens it',()=>{
 const initial=base();initial.wrong['car-new:23']=wrong();const seed=captureState(initial,emptyDocument(),'legacy',true);
 const a=materialize(seed),b=materialize(seed);a.wrong['car-new:23'].reviewCorrect++;b.wrong['car-new:23'].reviewCorrect++;
 let doc=mergeDocuments(captureState(a,seed,'a'),captureState(b,seed,'b'));assert.equal(materialize(doc).wrong['car-new:23'].reviewCorrect,2);assert.equal(materialize(doc).wrong['car-new:23'].mastered,true);
 const state=materialize(doc);state.wrong['car-new:23'].count++;state.wrong['car-new:23'].mastered=false;doc=captureState(state,doc,'a');assert.equal(materialize(doc).wrong['car-new:23'].mastered,false);
});
test('reimport does not duplicate old exams or mistake counts and preserves mastered items',()=>{
 const local=base();local.history=[{id:'old',finishedAt:1,rows:[]}];local.wrong['car-new:23']={...wrong(),count:5,reviewCorrect:3,mastered:true};
 const first=importLocal(emptyDocument(),local,'a'),again=importLocal(first,local,'b');assert.deepEqual(materialize(first),materialize(again));assert.equal(materialize(again).wrong['car-new:23'].mastered,true);
});
test('unmark tombstones survive stale devices and finished exams cannot be resurrected',()=>{
 const s=base();s.marked['car-new:23']=wrong();s.attempt={id:'done',questions:[]};const old=captureState(s,emptyDocument(),'a');const next=materialize(old);delete next.marked['car-new:23'];next.attempt=null;next.history=[{id:'done',finishedAt:1,rows:[]}];const merged=mergeDocuments(captureState(next,old,'b'),old);assert.deepEqual(materialize(merged).marked,{});assert.equal(materialize(merged).attempt,null);
});
test('import does not replace existing cloud settings or an active cloud exam',()=>{
 const cloud=base();cloud.prefs.license='one';cloud.attempt={id:'cloud'};const local=base();local.attempt={id:'local'};const out=materialize(importLocal(captureState(cloud,emptyDocument(),'a'),local,'b'));assert.equal(out.attempt.id,'cloud');assert.equal(out.prefs.license,'one');
});
test('rejects malformed clocks and counter injection',()=>{
 assert(!validateDocument({schema:1,records:{'w:x':{clock:[0,'a'],value:{},counts:{a:-2}}}}));assert(!validateDocument(JSON.parse('{"schema":1,"records":{"__proto__":{"clock":[0,"a"]}}}')));assert(!validateDocument({schema:1,records:{'f:attempt':{clock:['bad','a'],value:null}}}));
});

test('editing restored preferences and draft answers cannot mutate merge baselines',()=>{
 const state=base();state.attempt={id:'active',at:0,answers:{}};const original=captureState(state,emptyDocument(),'a');
 const restored=materialize(original);restored.prefs.mode='wrong';restored.attempt.at=1;restored.attempt.answers['23']=[2];
 assert.equal(materialize(original).prefs.mode,undefined);assert.equal(materialize(original).attempt.at,0);
 const edited=captureState(restored,original,'b');assert.equal(materialize(mergeDocuments(original,edited)).prefs.mode,'wrong');assert.deepEqual(materialize(edited).attempt.answers['23'],[2]);
});
