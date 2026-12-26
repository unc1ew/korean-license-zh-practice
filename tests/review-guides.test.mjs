import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('public/app.js');
const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const sandbox=vm.createContext({window:{},source:'https://www.safedriving.or.kr',officialKor:{'car-new':1955,'car-old':1921},
 escape:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
 label:xs=>xs.map(n=>'①②③④⑤⑥'[n-1]).join('、'),marks:'①②③④⑤⑥',
 pickedRight:(q,a)=>a.length===q.key.length&&q.key.every(n=>a.includes(n))});
for(const bank of ['car-old','car-new','bike-old','bike-new'])vm.runInContext(read('public/'+bank+'.js'),sandbox);
vm.runInContext(read('public/review-guides.js'),sandbox);
vm.runInContext(read('public/plain.js'),sandbox);
const banks=sandbox.window.LICENSE_BANKS,guides=sandbox.window.LICENSE_REVIEW_GUIDES;
sandbox.get=(bank,id)=>banks[bank][id-1];
vm.runInContext(section('function explanationParagraphs(', '\nconst carReviewMemory=')+
 section('const reviewGuideIndex=', '\nfunction answerExplanation(')+
 section('function answerExplanation(', '\nfunction detail('),sandbox);

test('every authored guide has an explanation for each original option and matches its source',()=>{
 assert(guides.length>=299);
 for(const guide of guides){
  const [bank,id]=guide.reference.split(':'),q=banks[bank][Number(id)-1];
  assert.equal(sandbox.reviewGuide(bank,q),guide,guide.reference);
  assert.equal(guide.reasons.length,q.choices.length);
  assert(guide.reasons.every(reason=>typeof reason==='string'&&reason.length>12));
  assert(guide.ask&&guide.rule&&guide.memory);
 }
});
test('guide sharing requires matching content, answers and images rather than a reused number',()=>{
 const q=banks['car-new'][225];assert(sandbox.reviewGuide('car-new',q));
 for(const changed of [{...q,stem:q.stem+'其他情况'},{...q,choices:[...q.choices.slice(1),q.choices[0]]},{...q,key:[2,3]},{...q,image:'different-image.webp'}])assert.equal(sandbox.reviewGuide('car-new',changed),undefined);
 const old=banks['car-old'][225];
 if(JSON.stringify(old.choices)===JSON.stringify(q.choices)&&old.stem===q.stem)assert(sandbox.reviewGuide('car-old',old));
});
test('high occupancy explanation highlights actual occupants, rejects trucks, and marks each mistake',()=>{
 const q=banks['car-new'][225],html=sandbox.answerExplanation('car-new',q,[2,3]);
 assert(html.includes('题目在问什么'));assert(html.includes('举个例子'));assert(html.includes('逐项解释'));assert(html.includes('一句速记'));
 assert(html.includes('实际乘坐至少3人'));assert(html.includes('货车不在本题列举的允许车型'));
 const options=html.split('<article').slice(1);
 assert(options[0].includes('该选，但你没有选'));assert(options[1].includes('不该选，你却选了'));assert(options[2].includes('该选，你已选对'));
 assert(html.includes('<details class="explanation-reference">'));assert(html.includes('<mark>'));
});
test('negative questions label what should be selected without calling wrong statements correct',()=>{
 const q=banks['car-old'][587],html=sandbox.answerExplanation('car-old',q,[1,4]);
 const options=html.split('<article').slice(1);
 assert(options[0].includes('不该选')); assert(options[0].includes('不该选，你却选了'));assert(options[0].includes('慢行、避让行人'));
 assert(options[2].includes('该选')); assert(options[2].includes('该选，但你没有选'));
 assert(options[3].includes('该选')); assert(options[3].includes('该选，你已选对'));
 assert(!html.includes('本题应选「'));
});
test('translation notes distinguish reaction and braking distances and keep unsafe red-light turns false',()=>{
 const reaction=sandbox.answerExplanation('car-old',banks['car-old'][428],[1,2]);
 assert(reaction.includes('制动距离'));assert(reaction.includes('不是指整辆车向前翻倒'));
 const turn=sandbox.answerExplanation('car-new',banks['car-new'][1045],[1]);
 assert(turn.includes('不允许你在红灯时这样左转'));
});
test('guide text is escaped and cannot inject HTML',()=>{
 const q=banks['car-new'][225],guide=sandbox.reviewGuide('car-new',q);
 const html=sandbox.guidedAnswerExplanation('car-new',q,[],{...guide,ask:'<img src=x onerror=bad()>',reasons:guide.reasons.map(()=>'<script>bad()</script>')});
 assert(!html.includes('<img src=x'));assert(!html.includes('<script>'));assert(html.includes('&lt;img'));assert(!html.includes('该选，但你没有选'));
});
test('unfinished practice does not display detailed answers; completed answers do',()=>{
 sandbox.review={list:[{bank:'car-new',id:226}],at:0,answers:{},origin:'mistakes'};
 sandbox.wrongKey=(bank,id)=>bank+':'+id;
 sandbox.question=(bank,q,answer,review,navigator,meta,feedback)=>feedback;
 sandbox.data={wrong:{}};
 vm.runInContext(section('function practiceKey(', '\nfunction finishPractice('),sandbox);
 assert(!sandbox.practice().includes('逐项解释'));
 sandbox.review.answers['car-new:226']=[1];assert(!sandbox.practice().includes('逐项解释'));
 sandbox.review.answers['car-new:226']=[2,3];assert(sandbox.practice().includes('逐项解释'));
});

test('license cancellation review explains each mistaken option and distinguishes procedural conditions',()=>{
 const q=banks['car-new'][1102],html=sandbox.answerExplanation('car-new',q,[3,4]);
 assert.equal((html.match(/data-review-option=/g)||[]).length,4);
 for(const n of [1,2])assert(html.split('data-review-option="'+n+'"')[1].split('</article>')[0].includes('该选，但你没有选'));
 for(const n of [3,4]){
  const card=html.split('data-review-option="'+n+'"')[1].split('</article>')[0];
  assert(card.includes('不该选，你却选了'));assert(card.includes('羁押'));assert(card.includes('刑事立案'));
 }
 assert(html.includes('和路边停车无关'));assert(html.includes('flSeq=161811905'));
 assert(!html.includes('本题应选「'));
});
test('contradictory official wording is disclosed without changing the official grading key',()=>{
 const q=banks['car-new'][765],html=sandbox.answerExplanation('car-new',q,[1,2]).replace(/<[^>]*>/g,'');
 assert.deepEqual(Array.from(q.key),[3,5]);
 assert(html.includes('存在矛盾'));assert(html.includes('不能把③⑤当成正确的现实规则'));
 assert(html.includes('法定标准及例外'));assert(html.includes('毁坏、清除'));
});
test('new explanations keep original option wording and explain the numeric calculation',()=>{
 const q=banks['car-old'][326],guide=sandbox.reviewGuide('car-old',q),html=sandbox.answerExplanation('car-old',q,[1]);
 assert(guide);assert(html.replace(/<[^>]*>/g,'').includes('15乘2等于30分'));
 for(const choice of q.choices)assert(html.includes(sandbox.escape(choice)));
 const speeding=sandbox.answerExplanation('car-old',banks['car-old'][672],[3]);
 assert(speeding.includes('145减80'));assert(speeding.includes('145减100'));
});

test('inline option references in authored notes remain readable sentences',()=>{
 const html=sandbox.answerExplanation('car-new',banks['car-new'][1102],[3,4]);
 const note=html.split('<section class="review-translation">')[1].split('</section>')[0];
 assert(!note.includes('option-explanation'));
 assert(note.replace(/<[^>]*>/g,'').includes('原解析“③、④为停车理由”是错译'));
});

test('review keeps the green official answer panel without repeated answer headings',()=>{
 const q=banks['car-new'][1102],html=sandbox.answerExplanation('car-new',q,[3,4]);
 assert(html.includes('class="explanation-answer"'));
 assert.equal((html.match(/class="explanation-answer-number"/g)||[]).length,2);
 assert(!html.includes('为什么选'));assert(!html.includes('<h3>答案解析</h3>'));
 sandbox.review={list:[{bank:'car-new',id:1103}],at:0,answers:{'car-new:1103':[3,4]},origin:'mistakes'};
 assert(!sandbox.practice().includes('你的选项'));
 assert(sandbox.practice().includes('class="explanation-answer"'));
});

test('display cleanup removes misplaced image captions while keeping original question data',()=>{
 const q=banks['car-new'][870],original=q.choices[3];
 assert(/A\s+B\s+C\s+D\s*$/.test(original));
 assert.equal(sandbox.displayChoice(original),'D标志应设置在公共停车场入口前50米至200米的道路右侧。');
 const html=sandbox.answerExplanation('car-new',q,[1]);
 assert(!html.includes('右侧。\n'));assert.equal(q.choices[3],original);
 assert.equal(sandbox.displayChoice('A、B、C、D都是备选图案。'),'A、B、C、D都是备选图案。');
 assert.deepEqual(Array.from(q.key),[4]);
});
