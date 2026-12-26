'use strict';
const banks=window.LICENSE_BANKS;
const root=document.querySelector('#view');
const dialog=document.querySelector('#submit-dialog');
const imageDialog=document.querySelector('#image-dialog');
let storageKey=window.LICENSE_STORAGE_KEY||'koroad-zh-simulator-v1';
let viewStorageKey='koroad-zh-simulator-view-v1'+(storageKey==='koroad-zh-simulator-v1'?'':':'+storageKey);
const requiredReviewCorrect=2;
const marks='①②③④⑤⑥';
const licenses={one:'一类普通（1종 보통）',two:'二类普通（2종 보통）',small:'二类小型摩托车',moped:'轻便摩托车'};
const source='https://www.safedriving.or.kr';
const topicTips={
 '路口与信号':'先找灯、停止线和让行对象，再决定停车、减速还是通行。',
 '行人与保护区':'先看有没有人正在过或准备过，再看是否是儿童保护区的无信号斑马线。',
 '标志与标线':'先认形状、颜色和箭头，再判断它是提醒、禁止还是指示。',
 '数字与处罚':'用“车型＋地点＋时段＋违规幅度”给数字加上条件，分开记扣分和罚款。',
 '高速与车道':'先辨认车道和标线，再看车距、盲区和是否允许变道。',
 '车辆与应急':'先辨别是否有二次事故风险，再排出减速、保护现场和求助的先后顺序。',
 '安全驾驶与法规':'记住每题的触发条件和动作。遇到否定题，把每个选项分别判为对或错。'
};
const typeNames={text:'文字题',photo:'照片题',illustration:'图解题',sign:'标志题',video:'视频题'};
const bankFiles={'car-old':'FID00138433&fileSn=0','car-new':'FID00143760&fileSn=0','bike-old':'FID00138433&fileSn=1','bike-new':'FID00143760&fileSn=1'};
const officialKor={'car-old':1921,'car-new':1955,'bike-old':1922,'bike-new':1956};
const read=()=>{try{return JSON.parse(localStorage.getItem(storageKey))||{};}catch{return {};}};
const saved=read();
let data={prefs:saved.prefs||{license:'two',edition:'auto'},attempt:saved.attempt||null,wrong:saved.wrong||{},marked:saved.marked||{},viewed:saved.viewed||{},review:saved.review||null,reviewReport:saved.reviewReport||null,report:saved.report||null,history:saved.history||[]};
function restoreReviewOutcomes(state){
 for(const row of state.reviewReport||[]){
  const entry=state.wrong[row.bank+':'+row.id];
  if(entry&&typeof row.ok==='boolean'&&entry.lastReviewOk==null)entry.lastReviewOk=row.ok;
 }
}
restoreReviewOutcomes(data);
const lastReviewCorrect=new Set((data.reviewReport||[]).filter(row=>row.ok).map(row=>row.bank+':'+row.id));
for(const [key,entry] of Object.entries(data.wrong)){
 if(entry.reviewCorrect==null){
  entry.reviewCorrect=lastReviewCorrect.has(key)?1:0;
  entry.mastered=false;
 }
}
if(data.report&&!data.history.length){
 data.report={...data.report,id:data.report.id||"legacy"};
 data.history=[data.report];
}
let storageFailed=false;
function persist(){
 try{
  const stored=read();
  const combined=new Map((stored.history||[]).map(report=>[report.id,report]));
  for(const report of data.history)combined.set(report.id,report);
  data.history=[...combined.values()].sort((a,b)=>(b.finishedAt||0)-(a.finishedAt||0));
  if(data.history.length)data.report=data.history[0];
  localStorage.setItem(storageKey,JSON.stringify(data));
  window.LicenseCloud?.queue(data);
 }
 catch{storageFailed=true;}
 document.querySelector('footer span').textContent=storageFailed?'浏览器存储不可用，关闭页面后记录可能丢失':(window.LicenseCloud?.storageLabel()||'练习记录保存在当前浏览器');
}
function escape(value){
 return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
const editionNow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date())>='2026-11-30'?'new':'old';
const currentBank=()=>[data.prefs.license==='one'||data.prefs.license==='two'?'car':'bike',data.prefs.mode==='updates'?'new':data.prefs.edition==='auto'?editionNow():data.prefs.edition].join('-');
const editionLabel=bank=>bank.endsWith('new')?'2026.11.30 版':'2026.03.09 版';
const get=(bank,id)=>banks[bank]?.[id-1];
const wrongKey=(bank,id)=>bank+':'+id;
const label=xs=>xs.length?xs.map(i=>marks[i-1]).join('、'):'未作答';
const pickedRight=(q,answer)=>answer.length===q.key.length&&q.key.every(x=>answer.includes(x));
function shuffle(values){
 const copy=[...values];
 for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
 return copy;
}
function type(bank,q){
 if(q.video)return 'video';
 const n=q.id;
 if(bank.startsWith('car')){
  if(n>=866&&n<=965)return 'sign';
  if(n>=681&&n<=865)return n<=780?'photo':'illustration';
 }else{
  if(n>=441&&n<=520)return 'sign';
  if(n>=663&&n<=772)return n<719?'photo':'illustration';
 }
 return q.image?'illustration':'text';
}
function topic(bank,q){
 const s=q.stem;
 if(/儿童保护区|行人|人行横道|校车/.test(s))return '行人与保护区';
 if(type(bank,q)==='sign'||/标线|标志|实线|虚线/.test(s))return '标志与标线';
 if(/扣分|罚款|处罚|酒精浓度|年龄|限速|有效期|几年|多少/.test(s))return '数字与处罚';
 if(/右转|左转|交叉|环形|信号灯|掉头|调头/.test(s))return '路口与信号';
 if(/事故|故障|火灾|轮胎|制动|急救|雨天|雪天/.test(s))return '车辆与应急';
 if(/高速|车道|超车|车距/.test(s))return '高速与车道';
 return '安全驾驶与法规';
}
const weak=(a,b)=>b.lost-a.lost||a.correct/a.total-b.correct/b.total;
function summarize(rows,key){
 const stats={};
 for(const row of rows){
  const group=stats[row[key]]??={name:row[key],total:0,correct:0,lost:0};
  group.total++;
  if(row.ok)group.correct++;else group.lost+=row.points;
 }
 return Object.values(stats).sort(weak);
}
function navig(to){if(location.hash==='#'+to)render();else location.hash=to;}
function recentScores(){
 const reports=data.history.slice(0,10);
 return `<section class="card recent-scores" aria-labelledby="recent-scores-title">
 <div class="section-head"><h2 id="recent-scores-title">最近 10 次模拟考试成绩</h2><a class="source" href="#history">查看全部考试记录 →</a></div>
 ${reports.length?`<div class="recent-score-grid">${reports.map(report=>{
  const passed=report.score>=(report.license==='one'?70:60);
  return `<a class="recent-score" href="#results/${escape(report.id)}"><strong>${report.score} <small>分</small></strong>
  <span class="recent-status ${passed?'pass':'fail'}">${passed?'通过 <span class="recent-smile" aria-hidden="true">🙂</span>':'未通过'}</span>
  <small class="recent-date">${report.finishedAt?historyDate.format(report.finishedAt):'时间未记录'}</small></a>`;
 }).join('')}</div>`:'<p>完成模拟考试并交卷后，成绩会显示在这里。</p>'}</section>`;
}
const examModes={random:'随机模拟',unseen:'优先考未考过的题',wrong:'错题优先',focus:'易错考点专项',updates:'新版新增与修改题专项'};
// Compare the official Chinese question and answer fields, excluding asset filenames and explanations.
function updateKind(bank,q){
 const old=get(bank.replace(/-new$/,'-old'),q.id);
 if(!old)return '新增';
 const fields=item=>JSON.stringify([item.stem,item.choices,item.key,item.note]);
 return fields(old)!==fields(q)?'修改':'';
}
function questionVersionBadge(bank,q){
 if(!bank.endsWith('-new'))return '';
 const kind=updateKind(bank,q);
 if(!kind)return '';
 const label='新版'+kind;
 const description='2026.11.30 版 · '+kind+'题目';
 return `<b class="question-version ${kind==='新增'?'version-added':'version-changed'}" title="${description}">${label}</b>`;
}
function updatedQuestions(bank){return banks[bank].filter(q=>updateKind(bank,q));}
function updateModeInfo(bank){
 const questions=updatedQuestions(bank),seen=seenExamQuestions(bank);
 const added=questions.filter(q=>updateKind(bank,q)==='新增').length;
 return `仅考 2026.11.30 版的新增 ${added} 题与修改 ${questions.length-added} 题，共 ${questions.length} 题；其中 ${questions.filter(q=>!seen.has(q.id)).length} 题未考过。每场抽 40 题，优先未考题，不足时从已考更新题补足。仅文字、选项、答案或补充说明有变化的题计入修改题。`;
}
function seenExamQuestions(bank){
 return new Set(data.history.filter(report=>report.bank===bank).flatMap(report=>report.rows.map(row=>row.id)));
}
const examQuotas=[['text',17,2,1],['text',4,3,2],['photo',7,3],['illustration',6,3],['sign',5,2],['video',1,5]];
const focusExamples=new Set([113,358,362,447,469,527,624,876,958]);
const focusTopics=/让行|无(?:交通疏导|交通管制|信号灯)|右转专用|环形交叉|保护区|人行横道|变更车道|变道|标线|车道消失|并入|驻车|扣分|罚款|警示牌|警示信号|驻波|水膜|胎压|制动力|盲区/;
function examPriority(bank,mode,q,seen){
 if(mode==='focus'){
  if(bank.startsWith('car')&&focusExamples.has(q.id))return 0;
  const related=focusTopics.test(q.stem+' '+(q.note||'')+' '+(q.whyZh||''));
  return (related?1:3)+(seen.has(q.id)?1:0);
 }
 if(mode==='wrong'&&data.wrong[wrongKey(bank,q.id)])return 0;
 return seen.has(q.id)?2:1;
}
function restoreExamOrder(attempt){
 if(!attempt||attempt.weighted||!attempt.mode||attempt.mode==='random')return false;
 const currentId=attempt.questions[attempt.at]?.id;
 const rank=entry=>{
  const q=get(attempt.bank,entry.id);
  const kind=type(attempt.bank,q);
  return examQuotas.findIndex(([quotaKind,,,answers])=>kind===quotaKind&&(!answers||answers===q.key.length));
 };
 const ordered=[...attempt.questions].sort((a,b)=>rank(a)-rank(b));
 if(ordered.every((q,i)=>q===attempt.questions[i]))return false;
 attempt.questions=ordered;
 attempt.at=Math.max(0,ordered.findIndex(q=>q.id===currentId));
 return true;
}
function buildExamQuestions(bank,mode){
 if(mode==='updates'){
  const seen=seenExamQuestions(bank);
  const pool=shuffle(updatedQuestions(bank)).sort((a,b)=>Number(seen.has(a.id))-Number(seen.has(b.id)));
  const rank=q=>examQuotas.findIndex(([kind,,,answers])=>type(bank,q)===kind&&(!answers||q.key.length===answers));
  return pool.slice(0,40).sort((a,b)=>rank(a)-rank(b)).map(q=>({id:q.id,points:2.5}));
 }
 const seen=mode==='random'?null:seenExamQuestions(bank);
 return examQuotas.flatMap(([kind,count,points,answers])=>{
  const matching=shuffle(banks[bank].filter(q=>type(bank,q)===kind&&(!answers||q.key.length===answers)&&(kind==='text'||kind==='video'||q.image)));
  if(seen){
   const priority=q=>examPriority(bank,mode,q,seen);
   matching.sort((a,b)=>priority(a)-priority(b));
  }
  return matching.slice(0,count).map(q=>({id:q.id,points}));
 });
}
function bankCoverage(bank){
 const questions=banks[bank];
 const seen=seenExamQuestions(bank);
 const covered=questions.filter(q=>seen.has(q.id)).length;
 return `<section class="card bank-coverage" aria-labelledby="bank-coverage-title">
 <div class="coverage-main"><h2 id="bank-coverage-title">题库进度</h2><span class="coverage-bank muted">${bank.startsWith('car')?'汽车':'摩托车'} · ${editionLabel(bank)} · 共 ${questions.length} 题</span><div class="coverage-counts"><span>已考过 <strong>${covered}</strong> 题</span><span>未考过 <strong>${questions.length-covered}</strong> 题</span></div><details class="coverage-note"><summary aria-label="题库进度统计说明">说明</summary><p>按已交卷的模拟考试统计，卷中出现的题计入，同一题只计一次。</p></details></div>
 <progress aria-label="已考过的题目" value="${covered}" max="${questions.length}"></progress></section>`;
}
function home(){
 const bank=currentBank(), mode=data.prefs.mode||'random';
 const modeNote={
  random:'按题型随机抽 40 题。',
  unseen:'优先抽未考过的题。同题型新题不足时，从已考过的同题型补足 40 题。',
  wrong:'优先抽错题，再抽未考过的同题型。两者不足时，从已考过的同题型补足 40 题。',
  updates:updateModeInfo(bank),
  focus:'优先抽让行、标志标线、罚款扣分和车辆安全等易混淆考点，按题型组满 40 题。'
 }[mode];

 return `${bankCoverage(bank)}${recentScores()}<section class="hero"><div><div class="eyebrow">韩国驾照学科考试 · 中文</div><h1>科目一模拟考试</h1><p>保留公团公布的中文题干和选项，交卷后自动整理错题。</p></div><div class="hero-stats"><div><strong>40</strong><span>题</span></div><div><strong>40</strong><span>分钟</span></div><div><strong>${data.prefs.license==='one'?70:60}</strong><span>及格分</span></div></div></section>
 <div class="columns"><section class="card" id="exam-settings"><h2>选择考试设置</h2><div class="exam-modes" role="group" aria-label="组卷模式">${Object.entries(examModes).map(([key,label])=>`<button type="button" data-action="exam-mode" data-mode="${key}" aria-pressed="${mode===key}">${label}</button>`).join('')}</div><p class="muted">${modeNote}</p><p class="muted">${mode==='updates'?'更新题没有完整的官方题型配额，本专项按实际抽到的题型依次排列，每题 2.5 分，共 100 分；专项成绩供复习参考。':'本站模拟顺序：文字单选 → 文字双选 → 照片 → 图解 → 标志 → 视频。'}</p><div class="field-row"><label>驾照类别<select id="license">${Object.entries(licenses).map(([k,v])=>`<option value="${k}" ${data.prefs.license===k?'selected':''}>${v}</option>`).join('')}</select></label><label>题库版本<select id="edition" ${mode==='updates'?'disabled aria-describedby="update-edition-note"':''}>${Object.entries({auto:'按韩国当天日期自动选择',old:'2026.03.09 施行',new:'2026.11.30 施行'}).map(([k,v])=>`<option value="${k}" ${(mode==='updates'?'new':data.prefs.edition)===k?'selected':''}>${v}</option>`).join('')}</select></label></div><p class="muted" id="update-edition-note">${editionLabel(bank)} · 共 ${banks[bank].length} 题${mode==='updates'?' · 专项固定使用新版，切换其他模式即可自由选择版本。':''}</p><div class="actions">${data.attempt?`<button class="primary" data-action="resume">继续未完成的考试 · ${examModes[data.attempt.mode||'random']}</button><button data-action="restart">按所选模式重新组卷</button>`:`<button class="primary" data-action="start">开始模拟考试</button>`}</div></section>
 <section class="card"><h2>交卷后怎么复习</h2><ol class="rule-list"><li>先看失分最多的题型和考点。</li><li>错题里对照误选项、漏选项和选对的理由。</li><li>优先重练高亮的反复错题。</li></ol><div class="actions"><a class="button" href="#numbers">数字题专项</a><a class="source" href="#guide">查看速记和答题技巧</a></div></section></div>`;
}
function newExamId(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function createExam(){
 const bank=currentBank(), mode=data.prefs.mode||'random';
 const questions=buildExamQuestions(bank,mode);
 if(questions.length!==40)throw new Error('题库题型配置不足');
 data.attempt={id:newExamId(),bank,mode,weighted:true,license:data.prefs.license,deadline:Date.now()+2400000,questions,answers:{},flags:{},at:0};
 persist();
 navig('exam');
}
function resumeExpiredExam(report){
 if(!report?.expired||!report.rows.length)return;
 if(data.attempt&&!confirm('继续这场超时考试会替换当前未交卷的考试。继续吗？'))return;
 const questions=report.rows.map(({id,points})=>({id,points}));
 const answers=Object.fromEntries(report.rows.map(({id,answer})=>[id,[...answer]]));
 const firstIncomplete=questions.findIndex(({id})=>answers[id].length<get(report.bank,id).key.length);
 data.attempt={
  id:newExamId(),continuedFrom:report.id,bank:report.bank,mode:report.mode,weighted:report.weighted,license:report.license,
  deadline:Date.now()+2400000,questions,answers,flags:{...report.flags},
  at:firstIncomplete<0?Math.min(report.at??0,questions.length-1):firstIncomplete
 };
 if(restoreExamOrder(data.attempt)&&firstIncomplete>=0){
  data.attempt.at=data.attempt.questions.findIndex(({id})=>answers[id].length<get(report.bank,id).key.length);
 }
 persist();
 navig('exam');
}
function media(bank,q){
 const pdf=`https://www.koroad.or.kr/file/FileDown.do?atchFileId=${bankFiles[bank]}`;
 const videoPage=`${source}/subExamBoard/selectSubExamBoardMovie.do?bbscttSn=${q.video}&menuCd=MN-PO-1153`;
 return (q.image?`<div class="media question-media"><button type="button" class="image-open" data-action="open-image" data-pdf="${pdf}${q.page?'#page='+q.page:''}" aria-label="放大第 ${q.id} 题配图"><img src="media/${q.image}" alt="官方题库第 ${q.id} 题配图"></button></div>`:'')+
 (q.video?`<div class="media">${q.mp4?`<video controls autoplay muted playsinline preload="metadata" src="video/${q.mp4}" aria-label="公团官方题目视频"></video>`:''}<a class="source" href="${videoPage}" target="_blank" rel="noopener">查看公团原视频 ↗</a></div>`:'')+
 (!q.image&&!q.video&&type(bank,q)!=='text'?`<div class="media"><a href="${pdf}${q.page?'#page='+q.page:''}" target="_blank" rel="noopener">查看公团原题配图 ↗</a></div>`:'');
}
function optionList(q,answer,review=false){
 return '<div class="opts">'+q.choices.map((text,i)=>{
  const n=i+1, selected=answer.includes(n);
  const inner=`<span>${marks[i]}</span><span>${escape(text)}</span>`;
  return review?`<div class="opt button static ${q.key.includes(n)?'good':selected?'bad':''}">${inner}</div>`:`<button class="opt" data-action="option" data-id="${n}" aria-pressed="${selected}">${inner}</button>`;
 }).join('')+'</div>';
}
function hintFor(bank,q){
 const stem=q.stem;
 const hints=[];
 const negative=/(?:不正确|错误|不属于|不恰当|不安全|不适当|不符合|不违反|不予|不可以|不必要|最低|除外)/.exec(stem);
 if(negative)hints.push('留意题干里的“'+negative[0]+'”，逐项判断后再按这个条件选。');
 if(bank.startsWith('car')&&q.id===567&&stem.includes('警察厅厅长指定')){
  hints.push('把选项分成三类：法律直接规定、总统令指定、申请后由市或道警察厅厅长指定。题目只问第三类。');
  return hints;
 }
 const conditions=q.note?.split(/\n(?=\s*■)/).map(line=>line.replace(/^\s*■\s*/, '').replace(/\s+/g,' ').trim()).filter(Boolean);
 if(conditions?.length)hints.push('先对照题图给出的条件：'+conditions.slice(0,3).join('；')+'。');
 const criterion=stem.match(/(?:根据|依据)《[^》]+》(.*?)(?:[，,。？?]|$)/)?.[1]?.trim();
 if(!conditions?.length&&criterion&&criterion.length>=6&&criterion.length<=42)hints.push('这题限定的是“'+criterion+'”。把选项与题干的适用对象逐一核对。');
 const kind=type(bank,q);
 if(kind==='video'){
  hints.push('重看题目所问的车辆或行人。先找动作开始前的信号、标线和相对位置，再判断后果。');
 }else if(/右转|右拐/.test(stem)){
  hints.push('分开看前方车辆灯、右转专用灯和斑马线。题目有没有给出行人正在过街或准备过街？');
 }else if(/环形交叉|环岛/.test(stem)){
  hints.push('区分准备进入、已经在环岛内和准备驶出三种情况，再核对让行、行驶方向或灯光。');
 }else if(/罚款|罚金|扣分|酒精浓度|限速|年龄|有效期|几年|期限/.test(stem)){
  hints.push('先圈出题目所问的单位，再核对车型、地点、时段和行为条件。相似的数字可能对应不同情形。');
 }else if(kind==='sign'){
  hints.push('先认标志的形状、颜色和图案，再核对箭头、文字或附牌限定的方向与对象。');
 }else if(kind==='photo'||kind==='illustration'){
  hints.push('从题目所指车辆沿行驶方向看图，留意相邻车道、标线和视线被遮住的区域。');
 }else{
  hints.push(topicTips[topic(bank,q)]);
 }
 if(q.key.length>1)hints.push('这题需要选 '+q.key.length+' 项。先独立判断每个选项，再核对选够了吗。');
 return hints;
}
function decisionHint(bank,q){
 if(bank.startsWith('car')&&q.id===567&&q.stem.includes('警察厅厅长指定')){
  return '血液运输车属于法律规定的类别。警用车辆和侦查机关用于办案的车辆属于总统令指定的类别。用这两点排除，再找仍需申请指定的车辆。';
 }
 if(!q.whyZh)return '';
 const rationale=q.whyZh.replace(/(?:正确答案|答案为|正确选项)[：:\s]*[①②③④⑤⑥\d、,，. ]+/g,'').trim();
 return rationale;
}
function hintPanel(bank,q){
 const rationale=decisionHint(bank,q);
 return `<div class="hint-body"><ul>${hintFor(bank,q).map(hint=>`<li>${escape(hint)}</li>`).join('')}</ul>${rationale?`<details class="decision-hint"><summary>看本题判断依据（可能看出答案）</summary><p>${escape(rationale)}</p></details>`:''}</div>`;
}
function plainPanel(bank,q){
 const [stem,choices,note]=window.LICENSE_PLAIN?.[bank]?.[q.id-1]||[q.stem,q.choices,q.note];
 return `<div class="plain-body"><p class="muted">白话理解 · 选项顺序与官方原文一致</p>
 <p class="plain-stem">${escape(stem)}</p>${note?`<p class="note">${escape(note)}</p>`:''}<ol>${choices.map((choice,i)=>`<li><span>${marks[i]}</span> ${escape(choice)}</li>`).join('')}</ol></div>`;
}
function questionTools(bank,q,review){
 const tools=[
  ...(!review?[['hint','提示',hintPanel(bank,q)]]:[]),
  ['plain','中文易懂版',plainPanel(bank,q)]
 ];
 return `<section class="question-tools" aria-label="本题辅助">
 <div class="tools-title"><h2>本题辅助</h2><span class="muted">${editionLabel(bank)}</span></div><div class="tool-tabs">${tools.map(([id,label])=>`<button type="button" data-action="question-tool" data-tool="${id}" aria-controls="tool-${id}" aria-expanded="false">${label}</button>`).join('')}</div>
 ${tools.map(([id,,content])=>`<div id="tool-${id}" class="tool-content" hidden>${content}</div>`).join('')}</section>`;
}
function question(bank,q,answer,review,navigator='',meta='',afterChoices='',controls=''){
 return `<div class="question-layout${q.image?' has-image':''}${controls?' has-controls':''}">
 <div class="question-text"><p class="question-source">${meta?meta+' · ':''}官方第 ${q.id} 题${questionVersionBadge(bank,q)}${meta?'':' · '+editionLabel(bank)}</p><p class="stem" tabindex="-1">${escape(q.stem)}</p>${media(bank,q)}${q.note?`<p class="note">${escape(q.note)}</p>`:''}</div>
 ${questionTools(bank,q,review)}
 <div class="question-choices">${optionList(q,answer,review)}${afterChoices}</div>${controls}${navigator}
 </div>`;
}
function unfinishedExamQuestions(attempt){
 return attempt.questions.filter(({id})=>(attempt.answers[id]||[]).length<get(attempt.bank,id).key.length);
}
function examUnfinishedNotice(attempt,unfinished){
 const index=attempt.questions.indexOf(unfinished[0]);
 return unfinished.length&&attempt.at===attempt.questions.length-1&&!unfinished.includes(attempt.questions[attempt.at])
  ?`<p>还有 ${unfinished.length} 题未答完整，补答后会自动交卷。</p><button type="button" data-action="jump" data-id="${index}">去第 ${index+1} 题补答</button>`:'';
}
function exam(){
 const a=data.attempt;
 if(!a)return home();
 const toolbar=`<div class="exam-top"><h1>中文模拟考试</h1><div class="exam-timer"><div class="clock" id="clock" aria-label="剩余时间">40:00</div><button type="button" data-action="exam-timer-toggle" aria-keyshortcuts="Space" title="快捷键：空格"></button></div></div>`;
 const at=a.at, row=a.questions[at], q=get(a.bank,row.id);
 const unfinished=unfinishedExamQuestions(a);
 const answered=a.questions.length-unfinished.length;
 const navigator=`<aside class="navigator"><p class="exam-license muted">${licenses[a.license]} · ${examModes[a.mode||'random']}<br><button type="button" class="mode-settings-link" data-action="mode-settings">切换组卷模式</button></p><div class="section-head"><h2>答题卡</h2><span class="muted">${answered}/${a.questions.length} 已完成</span></div><div class="grid">${a.questions.map(({id},i)=>`<button class="${i===at?'active ':''}${(a.answers[id]||[]).length===get(a.bank,id).key.length?'done ':''}${a.flags[id]?'flagged':''}" data-action="jump" data-id="${i}" aria-label="第 ${i+1} 题${a.flags[id]?'，已标记':''}">${i+1}</button>`).join('')}</div><div class="actions"><button class="primary" data-action="submit">交卷并查看分析</button></div></aside>`;
 const controls=`<div class="exam-controls"><div class="nav-foot"><button data-action="jump" data-id="${at-1}" ${at===0?'disabled':''}>上一题</button><button data-action="flag" aria-pressed="${!!a.flags[q.id]}">${a.flags[q.id]?'取消标记':'标记此题'}</button>${at<a.questions.length-1?`<button class="primary" data-action="jump" data-id="${at+1}">下一题</button>`:'<button class="primary" data-action="submit">交卷</button>'}</div><div class="exam-unfinished" role="status">${examUnfinishedNotice(a,unfinished)}</div></div>`;
 return `${toolbar}
 <div class="exam"><section class="card">${question(a.bank,q,a.answers[q.id]||[],false,navigator,`本场 ${at+1}/${a.questions.length} · 选 ${q.key.length} 项${a.weighted||!a.mode||a.mode==='random'?' · '+row.points+' 分':''}`,'',controls)}</section>
</div>`;
}
function finish(expired=false){
 const a=data.attempt;
 if(!a)return;
 const rows=a.questions.map(entry=>{
  const q=get(a.bank,entry.id), answer=a.answers[q.id]||[];
  return {...entry,answer,ok:pickedRight(q,answer),type:typeNames[type(a.bank,q)],topic:topic(a.bank,q)};
 });
 for(const row of rows){
  const k=wrongKey(a.bank,row.id), existing=data.wrong[k];
  if(a.flags[row.id])data.marked[k]={bank:a.bank,id:row.id,answer:row.answer,count:0};
  if(!row.ok)data.wrong[k]={...existing,bank:a.bank,id:row.id,answer:row.answer,count:(existing?.count||0)+1,reviewCorrect:existing?.reviewCorrect||0,mastered:false};
 }
 const earned=rows.reduce((n,row)=>row.ok?n+row.points:n,0);
 const score=!a.weighted&&a.mode&&a.mode!=='random'?Math.round(100*earned/rows.length):earned;
 const finishedAt=Date.now();
 const id=a.id||'exam-'+a.deadline;
 const report={id,finishedAt,duration:Math.max(0,Math.min(2400000,2400000-(a.pausedRemaining??(a.deadline-finishedAt)))),bank:a.bank,mode:a.mode,weighted:a.weighted,license:a.license,rows,score,expired,flags:{...a.flags},at:a.at,continuedFrom:a.continuedFrom};
 data.history.unshift(report);
 data.report=report;
 data.attempt=null;
 persist();
 navig('results/'+id);
 window.LicenseCloud?.checkpoint();
}
function wrongButton(item){
 const q=get(item.bank,item.id);
 if(!q)return '';
 const viewed=!!data.viewed[wrongKey(item.bank,item.id)];
 const progress=item.mastered?'<b class="tag mastered-badge">已掌握</b>'
  :item.reviewCorrect?'<b class="tag mastered-badge">重练答对 '+item.reviewCorrect+' 次</b>':'';
 return `<button class="wrong mistake-row ${item.count>=2?'repeat ':''}${viewed?'viewed':''}" data-action="detail" data-bank="${item.bank}" data-id="${item.id}">
 <span class="mistake-meta"><strong>第 ${item.id} 题${questionVersionBadge(item.bank,q)}</strong><small class="muted">${editionLabel(item.bank)} · ${topic(item.bank,q)}</small><span class="mistake-badges">${item.lastReviewOk===false&&!item.mastered?'<b class="tag review-wrong-badge">重练仍错</b>':''}${item.count>=2?`<b class="tag repeat-badge">反复错 ${item.count} 次</b>`:''}${viewed?'<b class="tag viewed-badge">✓ 已浏览</b>':''}${item.ok?`<b class="tag mastered-badge">${item.reviewCorrect!==undefined?'本轮答对':'答对'}</b>`:''}${progress}</span></span>
 <span class="mistake-stem">${escape(q.stem.replace(/\s+/g,' '))}</span><span class="mistake-arrow" aria-hidden="true">›</span></button>`;
}
const historyDate=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'});
function examReport(route=location.hash.slice(1)){
 const [,id]=route.split('/');
 return id?data.history.find(r=>r.id===id):data.report;
}
function examWrongItems(report){
 return report.rows.filter(row=>!row.ok)
  .map(row=>({...row,bank:report.bank,count:data.wrong[wrongKey(report.bank,row.id)]?.count||1}))
  .sort((a,b)=>b.count-a.count);
}
function historyPage(){
 const rows=data.history;
 return `<section class="card"><div class="section-head"><div><h1>考试记录</h1><p>已保存 ${rows.length} 场模拟考试</p></div><a class="button primary" href="#home">开始模拟</a></div>
 <div class="wrong-list">${rows.map(r=>{
  const pass=r.license==='one'?70:60;
  const correct=r.rows.filter(row=>row.ok).length;
  return `<a class="history-row" href="#results/${escape(r.id)}"><div><strong>${r.finishedAt?historyDate.format(r.finishedAt):'此前的最近一场 · 时间未记录'}</strong><small>${licenses[r.license]} · ${editionLabel(r.bank)} · ${examModes[r.mode||'random']} · 答对 ${correct}/${r.rows.length} 题${r.continuedFrom?' · 续考':''}</small></div><span class="${r.score>=pass?'pass':'fail'}"><b>${r.score} 分</b><small>${r.score>=pass?'通过':'未通过'}</small></span><span aria-hidden="true">›</span></a>`;
 }).join('')||'<p>交卷后，每场考试会自动显示在这里。</p>'}</div></section>`;
}
function results(){
 const r=examReport();
 if(!r)return '<section class="card"><h1>成绩分析</h1><p>完成一场模拟考试后会显示分析。</p><div class="actions"><a class="button primary" href="#home">开始模拟</a></div></section>';
 const pass=r.license==='one'?70:60;
 const correct=r.rows.filter(x=>x.ok).length;
 const blank=r.rows.filter(x=>!x.answer.length).length;
 const byType=summarize(r.rows,'type'),byTopic=summarize(r.rows,'topic');
 const special=r.mode==='updates'||!r.weighted&&!!r.mode&&r.mode!=='random';
 const loss=stat=>special?'错 '+stat.lost+' 题':'失 '+stat.lost+' 分';
 const weakTopics=byTopic.filter(x=>x.lost).slice(0,3);
 const wrong=examWrongItems(r);
 const right=r.rows.filter(x=>x.ok).map(x=>({...x,bank:r.bank,count:0}));
 const typeBreakdown=`<table class="type-breakdown" aria-label="按题型失分">
 <thead><tr><th scope="col">题型</th><th scope="col">总数 / 答对</th><th scope="col">错误数</th>${special?'':'<th scope="col">失分</th>'}</tr></thead>
 <tbody>${byType.map(({name,total,correct,lost})=>{
  const errors=total-correct;
  return `<tr><th scope="row">${name}</th><td><span>${total}</span><span class="type-divider"> / </span><strong class="type-correct">${correct}</strong></td><td class="${errors?'type-error':''}">${errors} 题</td>${special?'':`<td class="${lost?'type-error':''}">${lost} 分</td>`}</tr>`;
 }).join('')}</tbody></table>`;
 return `<div class="actions history-back"><a class="button" href="#history">← 考试记录</a></div><section class="hero"><div><div class="eyebrow">${editionLabel(r.bank)} · ${licenses[r.license]} · ${examModes[r.mode||'random']}</div><h1>模拟考试分析</h1><p>${r.finishedAt?historyDate.format(r.finishedAt)+'（韩国时间）':'此前记录 · 时间未保存'}${r.duration!=null?' · 用时 '+Math.floor(r.duration/60000)+' 分 '+Math.floor(r.duration/1000)%60+' 秒':''}</p><p>${r.expired?'时间到，系统已自动交卷。':'已交卷。'} 答对 ${correct}/${r.rows.length} 题 · ${blank} 题未作答</p></div><div class="hero-stats"><div><strong>${r.score}</strong><span>/ 100 分</span></div><div><strong>${r.score>=pass?'通过':'未通过'}</strong><span>${special?'参考及格线':'及格线'} ${pass} 分</span></div></div></section>
 ${r.expired||r.continuedFrom?`<section class="card resume-exam"><div>${r.expired?`<h2>接着本场继续</h2><p>使用同一套题和已选答案，重新计时 40 分钟。</p>`:'<h2>本场为续考</h2>'}
 ${r.continuedFrom?`<a class="source" href="#results/${escape(r.continuedFrom)}">查看续考前的成绩</a>`:''}</div>
 ${r.expired?'<button class="primary" data-action="resume-expired">接着本场继续</button>':''}</section>`:''}
 <div class="analysis"><section class="card"><h2>按题型失分</h2>${typeBreakdown}</section><section class="card"><h2>考点与下一轮重点</h2>${weakTopics.length?weakTopics.map(x=>`<div class="callout"><strong>${x.name} · ${loss(x)}</strong><p>${topicTips[x.name]}</p></div>`).join(''):'<p>本场全部答对，可以换一组题继续练习。</p>'}</section></div>
 <section class="card" style="margin-top:16px"><div class="section-head"><h2>本次错题 · ${wrong.length} 题</h2><a class="source" href="#mistakes/${escape(r.id)}">打开本次错题本</a></div><div class="wrong-list">${wrong.map(wrongButton).join('')||'<p>本场没有错题。</p>'}</div>${right.length?`<details class="history-correct"><summary>查看答对的 ${right.length} 题</summary><div class="wrong-list">${right.map(wrongButton).join('')}</div></details>`:''}</section>`;
}
let filter='pending';
let review=data.review;
const mistakeFilters={reviewWrong:'重练仍错',pending:'待重练',repeat:'只看反复错题',all:'全部错题记录',mastered:'已掌握',marked:'已标记题目'};
function reviewItems(group=filter){
 const items=Object.values(group==='marked'?data.marked:data.wrong);
 return items.filter(x=>group==='marked'||group==='all'||(group==='reviewWrong'?!x.mastered&&x.lastReviewOk===false:group==='mastered'?x.mastered:!x.mastered&&(group!=='repeat'||x.count>=2)))
  .sort((a,b)=>b.count-a.count||a.id-b.id);
}
function examMistakes(route){
 const report=examReport(route);
 if(!report)return '<section class="card"><h1>本次考试错题本</h1><p>找不到这场考试记录。</p><div class="actions"><a class="button" href="#history">返回考试记录</a></div></section>';
 const list=examWrongItems(report);
 return `<div class="section-head"><div><h1>本次考试错题本</h1><p>${list.length} 道错题 · ${report.score} 分${report.finishedAt?' · '+historyDate.format(report.finishedAt):''}</p></div></div>
 <section class="card"><div class="section-head review-controls"><a class="button" href="#results/${escape(report.id)}">← 返回本次成绩分析</a>
 ${list.length?`<div class="actions"><button data-action="review-start">按列表顺序重练</button><button class="primary" data-action="review-start" data-order="random">随机顺序重练</button></div>`:''}</div>
 <div class="wrong-list">${list.map(wrongButton).join('')||'<p>本场没有错题。</p>'}</div></section>`;
}
function mistakes(){
 const route=location.hash.slice(1);
 if(route.startsWith('mistakes/'))return examMistakes(route);
 const everything=Object.values(data.wrong), list=reviewItems(), reviewWrong=reviewItems('reviewWrong');
 return `<div class="section-head"><div><h1>错题本</h1><p>${everything.length} 题历史错题 · ${everything.filter(x=>!x.mastered).length} 题待重练 · ${everything.filter(x=>x.mastered).length} 题已掌握 · ${Object.keys(data.marked).length} 题已标记</p></div></div>
 <section class="card"><div class="repeat-review-summary"><div><h2>重练仍错 · <strong>${reviewWrong.length}</strong> 题</h2><p>最近一次重练仍答错的题，下次答对后移出此分类，历史错题继续保留。</p></div>
 <button class="primary" data-action="review-start" data-scope="reviewWrong" ${reviewWrong.length?'':'disabled'}>只练这些题</button></div>
 <div class="section-head review-controls"><label>查看<select id="filter">${Object.entries(mistakeFilters).map(([key,label])=>`<option value="${key}" ${filter===key?'selected':''}>${label}</option>`).join('')}</select></label>
 ${review?'<a class="button" href="#practice">继续本轮重练</a>':''}${data.reviewReport?'<a class="button" href="#practice-results">上次重练结果</a>':''}${list.length?`<div class="actions"><button data-action="review-start">按列表顺序重练</button><button class="primary" data-action="review-start" data-order="random">随机顺序重练</button></div>`:''}</div>
 ${everything.length?`<div class="breakdown"><button type="button" data-action="review-start" data-scope="all">全部错题再练一次 · ${everything.length} 题</button></div>`:''}
 <div class="wrong-list">${list.map(wrongButton).join('')||`<p>${filter==='marked'?'暂无已标记题目。模拟考中标记的题目会在交卷后显示。':'这个列表暂时没有错题。'}</p>`}</div></section>`;
}
let selectedDetail=null;
let returnPosition=null;
function detailAddress(bank,id){
 const params=new URLSearchParams({from:selectedDetail.back,group:selectedDetail.group||(selectedDetail.marked?'marked':filter)});
 return `detail/${bank}/${id}?${params}`;
}
function restoreDetailRoute(route){
 const [path,query]=route.split('?');
 const [,bank,idText]=path.split('/');
 const id=Number(idText);
 if(!Number.isInteger(id)||!get(bank,id)){
  selectedDetail=null;
  return;
 }
 const params=new URLSearchParams(query);
 const requested=params.get('from')||'mistakes';
 const back=/^(?:mistakes|results)(?:\/[^/]+)?$|^practice-results$/.test(requested)?requested:'mistakes';
 const group=params.get('group');
 const marked=back==='mistakes'&&group==='marked';
 let items;
 if(back==='mistakes'){
  if(Object.hasOwn(mistakeFilters,group))filter=group;
  items=reviewItems();
 }else if(back==='practice-results'){
  items=(data.reviewReport||[]).filter(row=>group==='correct'?row.ok:!row.ok);
 }else{
  const report=examReport(back);
  items=report&&report.bank===bank
   ?group==='correct'?report.rows.filter(row=>row.ok).map(row=>({...row,bank})):examWrongItems(report)
   :[];
 }
 const list=items.map(({bank,id})=>({bank,id}));
 let index=list.findIndex(row=>row.bank===bank&&row.id===id);
 if(index<0){index=list.length;list.push({bank,id});}
 selectedDetail={route,back,group,marked,list,index,position:{top:0,y:0}};
 selectDetailQuestion(bank,id);
 if(!selectedDetail.item&&!(marked?data.marked:data.wrong)[selectedDetail.key]){
  selectedDetail.item={bank,id,answer:[],count:0};
 }
}
function selectDetailQuestion(bank,id){
 const key=wrongKey(bank,id), route=selectedDetail.back;
 const examRoute=route.startsWith('results')||route.startsWith('mistakes/');
 const row=examRoute?examReport(route)?.rows.find(row=>row.id===id)
  :route==='practice-results'?data.reviewReport?.find(row=>row.bank===bank&&row.id===id):null;
 selectedDetail.key=key;
 selectedDetail.item=row?{...row,bank,count:row.count??(row.ok?0:data.wrong[key]?.count||1)}:null;
 data.viewed[key]=true;
 persist();
}
const carOldReviewExplanations={
 83:'题目问的是“最不可取”。即使是每天走的路，也可能遇到施工、堵车或故障车。①把路况当成固定不变，因此否定了提前规划和随机应变的必要性。②备好灭火器、③避免在车内放易燃物、④礼让新手，都有助于预防风险。',
 223:'题干已经给出“有掉头标志处”这个条件，问的是掉头区地面画什么线。顺着道路中央的黄线看，到了掉头区会看到一排白色短虚线。记住位置、颜色和线型：道路中央、白色、虚线，因此选③。',
 362:'想象你从一条小巷驶到路口，左右横过的那条马路比你所在的小巷宽。④说的就是从窄路遇到横向宽路，要减速观察并让宽路上的车先行。①只说慢行，但题设如果连左右来车都看不清，就要先停车确认。②和③都把转弯车辆说成优先。',
 447:'题目问夜间在高速公路上，附加的红色闪光、灯光或火焰信号要能从多远认出来。考试答案是500米。这个数字描述的是信号的可识别距离。题目并未要求把三角警示牌搬到故障车后方500米。',
 461:'想象施工要封右车道。先看到“前方施工”的告示时，还在注意路段，车道尚未减少。再往前，锥桶开始斜着排，右车道逐渐收窄，车辆要向左并线。这排斜锥桶的起点就是②缓行路段起点。到了③施工路段，封闭的车道已经不能用了。',
 469:'②驻波发生在轮胎气压不足又高速行驶时，轮胎被压扁后还没来得及恢复，就继续滚动，胎面出现波状变形。④水膜现象发生在湿路上，轮胎来不及排开积水，轮胎与路面的有效接触减少。①气阻和③刹车失灵都属于制动方面的问题。',
 553:'题目要找两项说错的。②把机动车妨碍酒测的刑期和罚金写低了。按本题的一般处罚档，是有期徒刑 1 至 5 年，或罚金 500 万至 2,000 万韩元。\n\n④把自行车排除在外，也错了。为了干扰检测而追加饮酒或使用规定物品，骑完自行车后这样做也属于妨碍检测。',
 557:'题目问哪个不属于法规所说的助行设备。①手动轮椅、②电动轮椅和③医用轻型摩托车都属于题目列举的助行轮椅类设备。这里的“医用轻型摩托车”指医用代步车。④电动自行车属于自行车类别，即使宽度不足1米，也不因此变成助行设备。',
 588:'这题要选两句说错的话。③把个人代步工具一律排除在自行车道之外。法规把符合定义的个人代步工具（例如符合规定的电动滑板车）和自行车归入“自行车等”，有自行车道时按该类规则通行。\n\n④也错。自行车专用道路属于《道路交通法》所说的道路。①说老年人骑自行车可以走人行道，属于法规允许的例外，仍须慢行并避让行人。',
 624:'货物的重量和摆放位置会改变前后轮承担的重量。刹车时重量还会向前转移，前后轮能提供的制动力也会随之变化，所以④对应这个考点。“略有差异”是题目原文的措辞，题目没有给出变化幅度。①忽略了车头结构对盲区的影响，②忽略了载重变化，③把两侧盲区的大小说反了。',
 773:'题目要选两项不正确的做法。①说可以骑车过人行横道，按本题情形应下车推行。⑤把儿童校车停靠的道路一侧说反了。②在本题是正确的，儿童骑自行车属于可以在人行道行驶的情形，但仍须慢行并避让行人。③头盔和④夜间照明也符合题意。',
 816:'本题比较的是哪两个情况最容易立刻引发事故。①货车可能倒车，②行人又可能从货车后方横穿，货车同时挡住了你和行人的视线。⑤左侧想右转的车也要观察，但题目把“倒车加遮挡后的横穿”列为更直接的危险。',
 833:'从自己的车往前看，先找两种会逼你立刻刹车的情况。①正前方货车亮着施工引导箭头，有可能停在原地，继续接近会有追尾风险。⑤旁边的车如果超车后切到你前面，会一下缩短车距。\n\n其他选项说的是别的车可能减速、继续走或加速。图里最直接的危险，是本车前方出现静止车辆，或者突然有车切进本车路线。',
 924:'图里的箭头告诉你这条车道可以往哪些方向走。准备左转时，进路口之前就要靠近自己一侧的道路中心线，放慢车速，所以选④。\n\n注意这两个位置。道路中心线是你进路口前靠近的线。路口中心是你转弯时用来判断走内侧还是外侧的位置。按本题的一般规则，左转走路口中心内侧。',
 956:'题目问哪一项说错了。先看蓝牌上的 4073。这块基础编号牌就像路边的地址，附近没有建筑时也能用它说明位置。\n\n看距离，4073 × 10 米 = 40.73 公里。看左右，从道路起点朝终点看，左边用单数，右边用双数。4073 是单数，所以这块牌在绿色路左侧。\n\n③的距离和方向都对。②把距离写成 4.73 公里，又把左侧写成右侧，所以选②。'
};
const carOldReviewHighlights={
 83:['把路况当成固定不变'],
 223:['道路中央、白色、虚线'],
 362:['要减速观察并让宽路上的车先行'],
 447:['500米','信号的可识别距离'],
 461:['锥桶开始斜着排','②缓行路段起点'],
 469:['②驻波','④水膜现象'],
 553:['1 至 5 年','500 万至 2,000 万韩元','骑完自行车后这样做也属于妨碍检测'],
 557:['④电动自行车属于自行车类别'],
 588:['有自行车道时按该类规则通行','自行车专用道路属于《道路交通法》所说的道路'],
 624:['前后轮能提供的制动力也会随之变化'],
 773:['应下车推行','停靠的道路一侧说反了'],
 816:['货车可能倒车','从货车后方横穿'],
 833:['有可能停在原地','超车后切到你前面'],
 924:['靠近自己一侧的道路中心线，放慢车速','左转走路口中心内侧'],
 956:['4073 × 10 米 = 40.73 公里','左边用单数，右边用双数','4.73 公里']
};
function matchingExplanationPhrases(text,choices){
 const phrases=new Set();
 for(const choice of choices){
  let longest='';
  for(const part of choice.match(/[\p{Script=Han}0-9.]+/gu)||[]){
   for(let start=0;start<part.length-3;start++){
    for(let end=part.length;end>=start+Math.max(4,longest.length+1);end--){
     const phrase=part.slice(start,end);
     if(text.includes(phrase)&&/\p{Script=Han}/u.test(phrase)){
      longest=phrase;
      break;
     }
    }
   }
  }
  if(longest)phrases.add(longest);
 }
 return [...phrases];
}
function explanationParagraphs(text,highlights=[],splitOptions=true){
 const phrases=[...highlights].sort((a,b)=>b.length-a.length);
 const pattern=phrases.length?new RegExp(phrases.map(phrase=>phrase.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&')).join('|'),'gu'):null;
 const paragraphs=[];
 const separated=splitOptions?text.replace(/(?<![选项])([①-⑩](?:[ \t]*[、,／/][ \t]*[①-⑩])*)(?=[ \t]*(?:[：:.)）]|[\p{L}\p{N}]))/gu,'\n\n$1'):text;
 for(const block of separated.split(/\n\s*\n/)){
  let paragraph='';
  const sentences=block.trim().match(/[^。！？]+[。！？]*[”’」』）]?|[。！？]+/g)||[];
  for(const sentence of sentences){
   if(paragraph&&paragraph.length+sentence.length>68){
    paragraphs.push(paragraph);
    paragraph='';
   }
   paragraph+=sentence;
  }
  if(paragraph)paragraphs.push(paragraph);
 }
 return paragraphs.map(paragraph=>{
  const tag=splitOptions&&/^[①-⑩]/u.test(paragraph)?'<p class="option-explanation">':'<p>';
  if(!pattern)return `${tag}${escape(paragraph)}</p>`;
  let content='',offset=0;
  for(const match of paragraph.matchAll(pattern)){
   content+=escape(paragraph.slice(offset,match.index))+`<mark>${escape(match[0])}</mark>`;
   offset=match.index+match[0].length;
  }
  return `${tag}${content+escape(paragraph.slice(offset))}</p>`;
 }).join('');
}
const carReviewMemory={
 15:['先分清“能不能参加”和“失败后能不能重新参加”。欠缴罚款不能承诺。实践失败后可以重新承诺。','甲还有罚款没缴，乙已缴清但上次承诺期间违规。谁现在可以签承诺？','乙可以重新承诺。甲要先缴清欠款。'],
 83:['熟路也会变。出发前想好路线，遇到突然的路况变化就调整。','天天走的路上突然出现故障车，还按原来的速度和路线开吗？','应减速观察，提醒后车，并根据现场情况安全绕行。'],
 223:['有掉头标志时，找路中央的白色短虚线，记住掉头区画在哪里。','路上既有普通白虚线，又有掉头标志处的中央白虚线。考试问掉头标线，选哪一段？','选掉头标志处、位于道路中央的白色虚线。'],
 362:['先比两条路谁宽，再判断能不能看清来车。窄路遇宽路要减速让行，视线被挡时要先停。','从小巷开出来，墙挡住了左右视线，只放慢车速够吗？','应先停下确认左右安全，再考虑驶入。'],
 447:['先看题目问“看得见多远”还是“放在多远”。夜间高速公路的附加警示信号考前者。','题目把“能从500米处识别”换成“三角警示牌放在车后500米”，还是同一条规则吗？','500米描述的是附加信号的可识别距离，不能用它推定三角警示牌的摆放距离。'],
 461:['看锥桶的摆法。前方施工牌是预告，斜着收窄车道的第一排锥桶才是并线过渡段的起点。','如果这次封的是左车道，开始减少车道的位置会变成施工区入口吗？','仍然从锥桶开始收窄左车道的位置算起，只是并线方向改为向右。'],
 469:['先找诱因：低胎压加高速，想驻波。积水加高速，想水膜。','晴天高速行驶时，低胎压的轮胎出现波状变形。积水这一条件没出现，应判断什么现象？','驻波。水膜现象需要路面有水。'],
 557:['先判断是什么设备，再看宽度。医用代步车和电动自行车是两类设备。','一辆电动自行车宽度不到1米，会因此归入助行设备吗？','不会。宽度是条件之一，设备类别仍须符合规定。'],
 624:['把“大”对应到题干的对象：车头结构影响盲区，货物载重影响前后轮制动力。','如果只重新摆放货物、总重量没变，前后轮的载荷分配还可能变化吗？','可能。货物移向前后会改变重量分配，刹车时各轮的制动条件也会变。'],
 681:['看牌、灯和车道。蓝牌写「비보호」时，圆绿灯亮起后让对向车和行人先行。要右转先靠道路右侧。','图里的红灯变成圆绿灯，但对面有直行车。现在可以先左转吗？','应先让对向直行车通过，确认安全后再左转。'],
 685:['可变车道先看正上方的信号。红叉是禁入信号，绿色向下箭头表示该车道开放。','邻车道亮绿箭头，你正前方车道亮红叉，可以继续走自己这条吗？','不可以。信号分别对应各自下方的车道。'],
 686:['减速数字要跟路况一起记。题库把一般湿滑和路面结冰分开考。','从湿路驶到结冰路面，题目中的最高速度减幅还用20%吗？','结冰按本题解析要降低最高速度的50%。'],
 773:['记住“在人行道上骑”和“骑过人行横道”是两个动作。儿童符合在人行道慢行的条件，遇普通斑马线要下车推行。','孩子刚在人行道上骑车，到普通人行横道后还能骑着过去吗？','按本题情形应下车推行，并留意行人。'],
 816:['找会动的障碍和它挡住的人。倒车货车和突然横穿的行人会在同一小片区域形成冲突。','如果货车暂时不倒车，车身后方还有什么安全风险？','货车仍会遮挡视线。放慢车速，准备在被遮挡的行人横穿时停车。'],
 956:['这类题分两步看。编号乘 10 换算成米，再看末位，单数在起点朝终点方向的左边，双数在右边。','同一路段的基础编号牌如果写着 4074，从道路起点朝终点看，它在大约多远的哪一侧？','约 40.74 公里，右侧。末位是 4，属于双数。']
};
const reviewIndex=new Map();
const reviewSegmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh-CN',{granularity:'word'}):null;
function reviewWords(q){
 const text=[q.stem,q.note,...q.choices].filter(Boolean).join(' ');
 if(!reviewSegmenter)return new Set(text.match(/[\p{Script=Han}]{2,3}/gu)||[]);
 return new Set([...reviewSegmenter.segment(text)].map(({segment})=>segment).filter(word=>/^[\p{Script=Han}]{2,}$/u.test(word)));
}
function relatedReviewQuestion(bank,q){
 if(!reviewIndex.has(bank)){
  const rows=banks[bank].map(question=>({question,words:reviewWords(question)}));
  const frequency=new Map();
  for(const {words} of rows)for(const word of words)frequency.set(word,(frequency.get(word)||0)+1);
  reviewIndex.set(bank,{rows,frequency});
 }
 const {rows,frequency}=reviewIndex.get(bank);
 const anchors=[...rows[q.id-1].words].filter(word=>frequency.get(word)>1&&frequency.get(word)<rows.length/12);
 let best=null,bestScore=0;
 for(const {question,words} of rows){
  if(question.id===q.id||question.image||question.video||type(bank,question)!=='text')continue;
  const shared=anchors.filter(word=>words.has(word));
  if(shared.length<2&&!shared.some(word=>word.length>=4))continue;
  const score=shared.reduce((sum,word)=>sum+Math.log(rows.length/frequency.get(word)),0);
  if(score>bestScore){best=question;bestScore=score;}
 }
 return best;
}
function matchesOriginalCarQuestion(bank,q){
 const base=get('car-old',q.id);
 return bank.startsWith('car')&&base?.stem===q.stem&&base.choices.join('\n')===q.choices.join('\n')&&base.key.join()===q.key.join();
}
function reviewMemory(bank,q){
 if(reviewGuide(bank,q))return '';
 const example=carReviewMemory[q.id]&&matchesOriginalCarQuestion(bank,q)?carReviewMemory[q.id]:null;
 if(example){
  const [tip,prompt,answer]=example;
  return `<section class="callout review-memory"><h3>速记与举一反三</h3><p>${escape(tip)}</p>
  <div class="memory-example"><p>${escape(prompt)}</p><details><summary>查看答案</summary><p>${escape(answer)}</p></details></div></section>`;
 }
 const related=relatedReviewQuestion(bank,q);
 if(!related)return '';
 return `<section class="callout review-memory"><h3>举一反三</h3><div class="memory-example">
 <p class="muted">官方第 ${related.id} 题${questionVersionBadge(bank,related)} · 选 ${related.key.length} 项</p>
 <p>${escape(related.stem)}</p>${related.note?`<p>${escape(related.note)}</p>`:''}
 <ul>${related.choices.map((choice,index)=>`<li>${marks[index]} ${escape(choice)}</li>`).join('')}</ul>
 <details><summary>查看官方答案</summary><p><strong>${label(related.key)}</strong></p>
 ${explanationParagraphs(related.whyZh||related.whyKo||'')}</details></div></section>`;
}
const carWrongChoiceReasons={
 83:{2:'灭火器是为了在车辆起火时及时应对，属于主动防范。题目找的是最不可取的心态。',3:'避免在车里放易燃物能减少火灾风险，符合安全驾驶的心态。',4:'礼让新手能给对方留出反应时间，属于稳妥的做法。'},
 223:{1:'黄色实线这一段分隔对向车流。题目要找掉头标志处的中央白虚线。',2:'颜色对了，线型错了。题里掉头区用白色短虚线。',4:'颜色和线型都不符。看道路中央的白色短虚线。'},
 184:{1:'6 点这个起止时刻提前了。题目问儿童保护区闯信号的双倍扣分时段，应记早 8 点到晚 8 点。',2:'早晚 7 点都早了 1 小时。加重时段按早 8 点到晚 8 点记。',4:'早晚 9 点都晚了 1 小时。加重时段按早 8 点到晚 8 点记。'},
 185:{1:'4 万不是本题保护区违停对应的金额。上午 10 至 11 点在加重时段内，4.5 吨货车按货车档计 9 万韩元。',2:'5 万不是这道题的适用档。先圈出“老年人保护区”和“4.5 吨货车”，题设对应 9 万韩元。',4:'10 万比本题应罚金额多 1 万。这个时段和车型对应 9 万韩元。'},
 264:{2:'题目给了消防设施，门槛是 5 米以内，6 米已经超过这道题问的距离。',3:'8 米不是消防设施的禁停距离，要记 5 米以内。',4:'10 米容易和公交站标记、斑马线等地点混淆。看到消防设施，记 5 米。'},
 282:{1:'这题同时出现儿童保护区、下午 1 点、轿车和违反信号。条件都对上后，本题的金额是 12 万韩元。',2:'7 万容易与普通道路或其他条件的处罚混淆。儿童保护区在题设时段的这项违规是 12 万韩元。',4:'15 万不是题库里这个车型和这项违规的金额。轿车在题设条件下是 12 万韩元。'},
 327:{1:'60 分对应更高的超速档。超出限速 25 公里/小时落在“超过 20 到 40”这一档，15 分翻倍是 30 分。',2:'40 分不是这档加重后的分数。先找出超速 25 对应的基础 15 分，再乘以 2。',4:'15 分只算了普通情况下的基础分。上午 11 点在题设加重时段内，所以是 30 分。'},
 345:{2:'斑马线和铁路道口边缘都属于 10 米以内禁停，这两个距离写对了。题干问哪组规定说错。',3:'题中导流线对应安全地带，安全地带周边和公交站标记都记 10 米。这一组符合题意里的禁停规定。',4:'紧急灭火装置和消防用水设施都记 5 米。这一组两个数字正确。'},
 357:{1:'道路拐角 5 米以内禁停。正好 5 米也包含在“以内”，所以不能驻车。',4:'题里的导流线对应安全地带，周围 10 米以内禁停。离它 5 米仍在禁停范围内。'},
 362:{1:'连左右来车都看不清时，光慢行不够，要先停车确认安全。',2:'在本题的路口，左转车要让直行车先行。选项把顺序写反了。',3:'准备右转这一点本身不会让车辆优先于直行车。'},
 461:{1:'刚看到施工警示时，车道还没开始减少。看锥桶从哪里开始斜着封车道。',3:'到了施工区，封闭的那条车道已经不能走。题目问最早从哪里开始收窄。',4:'结束路段在驶过施工区之后。题目问进入施工区前哪个位置开始并线。'},
 469:{1:'气阻发生在制动系统里。题干要找由轮胎和路面接触状态引出的现象。',3:'刹车失灵属于制动方面的问题。题里从低胎压和积水分别判断驻波和水膜。'},
 508:{2:'浓度在 0.03% 到未满 0.08% 这一档，题设上限是 1 年或 500 万韩元。你选的两个上限都写高了。',3:'3 年和 1,500 万都超过本题浓度档的上限。先按浓度找档，落在最轻的这一档。',4:'你选的这组是浓度达到 0.2% 时的处罚档。题干给的是 0.03% 到未满 0.08%。'},
 517:{1:'这项把刑期上限写成 2 年、罚金上限写成 500 万。题干是机动车首次拒绝正当酒测，记 1 至 5 年或 500 万至 2,000 万韩元。',2:'3 年和 1,000 万都低于题设上限。首次拒绝正当酒测，刑期上限 5 年，罚金上限 2,000 万。',3:'两个下限对了，上限都偏低，应是 5 年和 2,000 万。'},
 533:{2:'再犯档上限 6 年对了，但刑期下限是 1 年，罚金上限是 3,000 万韩元。',3:'罚金上限 3,000 万对了，另外三处都不同。题设是 1 至 6 年，罚金 500 万至 3,000 万韩元。',4:'你选的是题库里首次拒测的档。题干说 3 年前已经因拒测被判罚金，这次属于 10 年内再犯，上限提高到 6 年和 3,000 万。'},
 534:{1:'2 年这个刑期上限对了，但本档还有 1 年的下限。罚金从 500 万起，最高 1,000 万。',2:'罚金范围对了。错在刑期写成了 3 年以下，本档是 1 至 2 年。',4:'这是酒精浓度达到 0.2% 的档。题干的范围到 0.2% 为止，但不包括 0.2%。'},
 553:{1:'①描述的正是妨碍检测。题目找最不恰当的说法，所以这项不该选。',2:'实际处罚档是 1 至 5 年或 500 万至 2,000 万韩元，选项把上限写低了。',3:'为了干扰检测而使用规定的、可能影响酒精浓度的物品，也属于妨碍检测。这项说法符合题意中的定义。',4:'自行车同样在禁止妨碍酒测的范围内，选项把它排除了。'},
 557:{1:'手动轮椅属于题目所说的助行设备。题干让你选不属于这一类的设备。',2:'电动轮椅虽然用电，仍属于助行轮椅。容易混淆的是同样用电但属于自行车类别的④。',3:'这里的“医用轻型摩托车”指医用代步车，题库把它归在助行设备里。'},
 575:{1:'10 万偏高。题干主体是骑自行车的人，在保护区经过行人时违法，对应自行车档 4 万韩元。',2:'8 万容易和轿车档混淆。这题没有开轿车，骑自行车应套 4 万韩元的档。',4:'2 万低于本题保护区的自行车档。车辆类型和保护区条件都要一起看。'},
 588:{1:'①是法律允许的例外。老年人骑自行车可以上人行道，但要慢行，妨碍行人时要停下。题目要选说错的，所以①不该选。',2:'轻便摩托车和符合规定的个人代步工具是不同类别。②说的是轻便摩托车不能走自行车专用车道，这项说对了。',3:'符合规定的个人代步工具属于“自行车等”，可以按该类规则使用自行车道。③把它们一律排除，所以是应选的错误说法。',4:'自行车专用道路也算《道路交通法》里的道路，④把它排除在定义之外。'},
 624:{1:'有没有引擎盖会影响驾驶人前方能看见多少。选项漏掉了车头结构对盲区的影响。',2:'载重变化会改变前后轮各自承担的重量，前后轮能提供的制动力也会变。',3:'按本题的左舵大型货车，驾驶席右侧盲区更宽。你选的这项把左右说反了。'},
 681:{1:'直行要等圆形绿灯。这是正确做法，题目要找不正确的两项。',2:'图里有无保护左转牌。等圆形绿灯并让对向车辆先行后，可以安全左转。',5:'右转前应提前靠道路右侧慢行。⑤正好说对了右转前的位置。'},
 742:{1:'前方有坠落物，开双闪提醒后车，是题目认可的提醒措施。题干要选说错的两项。',2:'这项说的是轿车。按图中高速公路的车道分工，轿车可用第 1 车道超车。⑤换成货车后，超车只能用它正常车道左边紧邻的第 2 车道。',3:'第 3 车道里的绿线用来引导行驶方向，单凭这条线不能判断是公交专用车道。',4:'图中的标志确实提示服务区在右前方。题目找的是错误说明。',5:'图中的货车平时走第 3 车道，超车用紧邻左侧的第 2 车道。第 1 车道隔了一条。'},
 773:{2:'儿童骑自行车属于本题允许在人行道慢行的情形。题目让你选不正确的做法。',3:'道路上骑车佩戴头盔符合本题规则。',4:'夜间用前后灯或题中所说的发光装置，是为了让其他人看见骑行者。'},
 816:{3:'后车需要观察。本题更紧迫的是前方货车可能倒车，而且挡住了横穿的行人。',4:'在人行横道上的行人也要避让。题目优先考的是被货车挡住、可能突然出现的行人。',5:'左侧右转车需要留意。相比之下，倒车货车和从车后横穿的行人会在视线受遮挡的位置直接形成冲突。'},
 833:{1:'施工货车就在你的路线前方。如果它停着，和它的距离会迅速缩短，所以要预留刹车距离。',2:'第 2 车道的公交车是在旁边减速，选项也没说它会突然切进你的车道。题目更直接的危险是你前方可能有停着的货车。',3:'右边公交车如果继续沿第 4 车道行驶，就保持在旁边。真正需要提防的是旁车超车后切到你正前方。',4:'第 1 车道车辆加速只说明它在远处的车道上改变速度。图题要找会直接影响你的路线或跟车距离的危险。',5:'旁车超车后插到你的车头前，跟车距离会一下缩短。前方还有施工货车，留给你反应和刹车的空间会更少。'},
 877:{2:'一上一下确实表示相反方向，但图里还有中间的黑块，箭头也向两侧弯开。这一组图案表示中央隔离带开始。',3:'看箭头怎样绕开中间的黑块，两股车流在这里被隔开。这是中央隔离带开始的图案。',4:'绕障碍的“两侧通行”标志，两支箭头朝同一个方向。这图一上一下，对应隔离带两侧的来往车流。'},
 885:{1:'两支箭头都朝上，表示同方向的车分别从障碍物两边绕过。双向车流会画成一上一下。',2:'这块牌的两支箭头从下方分开，指示同向绕过障碍物。它没有表示相反方向车流的箭头。',4:'中央隔离带起始的图也有黑块，但两个箭头一上一下。这里两个都朝上，所以是两侧通行。'},
 924:{1:'前半句说对了，箭头确实按方向指示通行。后半句把指示标志说成了管制标志，所以整项错。',2:'左转、直行、右转的方向说对了。这个牌是在指示车怎么走，分类应是指示标志。',3:'你选的是路口中心外侧。本题考一般左转走法，应该从路口中心内侧转过去。'},
 952:{1:'高速路牌的里程从这个路牌算到前方最先到达的大田出入口。题目没有用市政厅作为终点。',2:'这里的计算终点是高速公路出入口，跨过行政边界时可能还没有到出口。',3:'这个数字是沿高速公路算出的剩余里程。按纬度找城市中点，得到的是另一种距离。'},
 953:{1:'道路右侧是允许安装掉头标志的位置之一。题干问哪项说错，所以①不该选。',2:'道路中央也是允许安装这个标志的位置。①和②都是牌子可以安装的位置。',4:'掉头牌确实属于指示标志。③多加了“只有绿灯亮才能掉头”这个条件，蓝牌本身没有这个意思。'},
 956:{1:'这块牌可以装在没有建筑的路边作定位。①的说法成立，题目问的是哪项说错。',3:'4073 换算是 40.73 公里。末位 3 是单数，对应从起点朝终点看的左侧。③两处都说对了。',4:'道路名加基础编号就能用来定位。④说的是这块牌实际的用途，题干要找错误说明。'}
};
function reviewChoiceFeedback(bank,q,answer){
 if(!answer.length||pickedRight(q,answer))return '';
 const wrong=answer.filter(n=>!q.key.includes(n));
 const missed=q.key.filter(n=>!answer.includes(n));
 const reasons=carWrongChoiceReasons[q.id]&&matchesOriginalCarQuestion(bank,q)?carWrongChoiceReasons[q.id]:null;
 return `<section class="choice-feedback"><h4>${wrong.length?'我的选项为什么错了':'这题还漏选了什么'}</h4>
 ${wrong.length?`<ul>${wrong.map(n=>`<li><div class="feedback-selection"><span class="feedback-selection-label">你误选</span><strong>${marks[n-1]} ${escape(q.choices[n-1])}</strong></div><p class="feedback-reason">${escape(reasons?.[n]||choiceContrast(q,n))}</p></li>`).join('')}</ul>`:''}
 ${q.key.length>1&&missed.length?`<p>${wrong.length?'另外还要选':'你已选的选项符合题意，还需要选'} <strong>${label(missed)}</strong>。</p>`:''}
 ${q.key.length>1&&missed.some(n=>reasons?.[n])?`<ul>${missed.filter(n=>reasons[n]).map(n=>`<li><strong>${marks[n-1]}</strong> ${escape(reasons[n])}</li>`).join('')}</ul>`:''}
 </section>`;
}
function choiceContrast(q,n){
 const chosen=q.choices[n-1];
 const expected=q.key.map(k=>q.choices[k-1]);
 const correct=`本题应选「${expected.join('」和「')}」。`;
 if(/(?:不正确|错误|最不恰当|不相符|最不可取|有误|不属于)(?:的[^。？！]{0,14}|的是|[^。？！]{0,16})[？?]$/.test(q.stem.trim())){
  return '题目要找说错或不符合条件的选项。'+correct;
 }
 const normalize=text=>text.replace(/\s|[,，。]/g,'');
 const skeleton=text=>normalize(text).replace(/\d+(?:\.\d+)?/g,'#');
 const sameForm=expected.find(choice=>skeleton(choice)===skeleton(chosen));
 if(sameForm){
  const actual=normalize(chosen).match(/\d+(?:\.\d+)?/g)||[];
  const target=normalize(sameForm).match(/\d+(?:\.\d+)?/g)||[];
  const changes=actual.flatMap((value,index)=>Number(value)!==Number(target[index])?[Number(value)>Number(target[index])?`${value} 写大了，应为 ${target[index]}`:`${value} 写小了，应为 ${target[index]}`]:[]);
  if(changes.length)return `按本题的条件，${changes.join('。')}。`;
 }
 return correct;
}
const reviewGuideIndex=new Map((window.LICENSE_REVIEW_GUIDES||[]).map(guide=>[JSON.stringify(guide.match),guide]));
function reviewGuide(bank,q){
 const clean=text=>(text||'').replace(/\s+/g,'');
 const match=[clean(q.stem),q.choices.map(clean),q.key,clean(q.note),q.image||'',String(q.video??'')];
 return reviewGuideIndex.get(JSON.stringify(match));
}
function explanationAnswerSummary(q){
 return `<div class="explanation-heading"><h3>为什么选 ${label(q.key)}</h3></div>
 <div class="explanation-answer"><span class="explanation-answer-label">正确答案</span><div>${q.key.map(n=>`<p><span class="explanation-answer-number">${marks[n-1]}</span><strong>${escape(q.choices[n-1])}</strong></p>`).join('')}</div></div>`;
}
function guidedAnswerExplanation(bank,q,answer,guide){
 const format=text=>explanationParagraphs(text,guide.highlights,false);
 return `<section class="callout answer-explanation detailed-review">${explanationAnswerSummary(q)}
 <section class="review-explain-section"><h4>题目在问什么</h4><p>${escape(guide.ask)}</p></section>
 ${guide.terms.length?`<dl class="review-terms">${guide.terms.map(([term,meaning])=>`<dt>${escape(term)}</dt><dd>${escape(meaning)}</dd>`).join('')}</dl>`:''}
 <section class="review-explain-section"><h4>先记住这个判断依据</h4><div class="explanation-text">${format(guide.rule)}</div></section>
 ${guide.example?`<section class="review-example"><h4>举个例子</h4><div class="explanation-text">${format(guide.example)}</div></section>`:''}
 ${guide.note?`<section class="review-translation"><h4>容易误解的地方</h4><div class="explanation-text">${format(guide.note)}</div></section>`:''}
 <section class="review-explain-section"><h4>逐项解释</h4><div class="review-option-list">
 ${q.choices.map((choice,index)=>{
  const n=index+1,expected=q.key.includes(n),selected=answer.includes(n);
  const missed=answer.length&&expected&&!selected,wrong=selected&&!expected;
  const badge=wrong?'你误选':missed?'你漏选':selected?'你选对了':'';
  return `<article class="review-option ${expected?'expected':''} ${wrong?'mis-picked':''}" data-review-option="${n}">
  <h5><span class="review-option-number">${marks[index]}</span><span>${escape(choice)}</span></h5>
  <div class="review-option-tags"><span>${expected?'本题应选':'本题不选'}</span>${badge?`<strong class="${wrong||missed?'fail':'pass'}">${badge}</strong>`:''}</div>
  <div class="explanation-text">${format(guide.reasons[index])}</div></article>`;
 }).join('')}</div></section>
 <section class="review-short-memory"><h4>一句速记</h4><p>${escape(guide.memory)}</p></section>
 <details class="explanation-reference"><summary>查看官方参考与原解析</summary>
 ${(guide.sources||[]).map(([title,url])=>`<p><a class="source" target="_blank" rel="noopener" href="${escape(url)}">${escape(title)}</a></p>`).join('')}
 <div class="explanation-text">${explanationParagraphs(q.whyZh||q.whyKo||'本题官方解析未提供详细说明。')}</div>
 ${q.whyZh&&q.whyKo?`<details><summary>查看韩文原解析</summary><p lang="ko">${escape(q.whyKo)}</p></details>`:''}
 <p><a class="source" target="_blank" rel="noopener" href="${source}/subExamBoard/selectSubExamBoardKor.do?bbscttSn=${officialKor[bank]}&menuCd=MN-PO-1151">查看公团韩文题库</a></p>
 </details></section>`;
}
function answerExplanation(bank,q,answer){
 const guide=reviewGuide(bank,q);
 if(guide)return guidedAnswerExplanation(bank,q,answer,guide);
 const mismatch=q.whyConflict;
 const detailedExplanation=carOldReviewExplanations[q.id]&&matchesOriginalCarQuestion(bank,q)?carOldReviewExplanations[q.id]:'';
 const explanation=q.whyZh||q.whyKo||'该题的公团韩文题库未提供可匹配的解析。请对照本题图像或视频与官方选项核对。';
 const body=detailedExplanation||explanation;
 const highlights=detailedExplanation?carOldReviewHighlights[q.id]:matchingExplanationPhrases(body,q.key.map(n=>q.choices[n-1]));
 const explanationSource=q.studyNote?'根据官方答案整理的中文说明':q.whyZh?'公团韩文解析 · 中文机器翻译':q.whyKo?'公团韩文原解析':'';
 return ` <div class="callout answer-explanation">${explanationAnswerSummary(q)}
 <section class="review-explain-section"><h4>题目在问什么</h4><p class="review-plain-question">${escape(window.LICENSE_PLAIN?.[bank]?.[q.id-1]?.[0]||q.stem)}</p></section>
 <section class="review-explain-section review-basis"><h4>判断依据</h4>
 ${mismatch?'<p class="muted">本题中韩题库选项编号有差异。评分依据中文版答案。</p>':''}
 <div class="explanation-text">${explanationParagraphs(body,highlights)}</div></section>
 ${reviewChoiceFeedback(bank,q,answer)}
 <details class="explanation-reference"><summary>题库参考与出处</summary>
 ${explanationSource?`<p class="muted">${explanationSource}</p>`:''}
 ${detailedExplanation?`<div class="explanation-text">${explanationParagraphs(explanation)}</div>`:''}
 ${q.whyZh&&q.whyKo?`<details><summary>查看韩文原解析</summary><p lang="ko">${escape(q.whyKo)}</p></details>`:''}
 ${detailedExplanation&&q.id===956?'<p><a class="source" target="_blank" rel="noopener" href="https://law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1015172813">查看道路基础编号规则</a></p>':''}
 <p><a class="source" target="_blank" rel="noopener" href="${source}/subExamBoard/selectSubExamBoardKor.do?bbscttSn=${officialKor[bank]}&menuCd=MN-PO-1151">查看公团韩文题库</a></p></details></div>`;
}
function detail(){
 const d=selectedDetail&&(selectedDetail.item||(selectedDetail.marked?data.marked:data.wrong)[selectedDetail.key]);
 if(!d)return mistakes();
 const q=get(d.bank,d.id);
 const backLabel=selectedDetail.back.startsWith('results')?'返回成绩分析':selectedDetail.back==='practice-results'?'返回重练结果':selectedDetail.back.startsWith('mistakes/')?'返回本次错题本':'返回错题本';
 const backButton=`<button class="button" data-action="detail-back">← ${backLabel}</button>`;
 const nextButton=`<div class="detail-next"><button class="primary" data-action="detail-next" ${selectedDetail.index>=selectedDetail.list.length-1?'disabled':''}>下一题 →</button></div>`;
 return `<div class="section-head"><h1>错题解析</h1>${backButton}</div>
 <section class="card"><div class="q-head"><span>${selectedDetail.marked?'已标记题目':d.ok?'答对':'错题记录'}</span>${selectedDetail.marked?'<button data-action="remove-mark">取消标记</button>':d.ok?'':`<span class="tag">${d.count>=2?'反复错 · ':''}累计错 ${d.count} 次</span>`}</div>${question(d.bank,q,d.answer,true,'','',nextButton)}
 <div class="callout ${d.count>=2?'repeat':''}"><h3>${selectedDetail.marked||pickedRight(q,d.answer)?'本次作答':'你错在哪里'}</h3><p>你的选项 ${label(d.answer)} ｜ 官方答案 ${label(q.key)}</p></div>
 ${answerExplanation(d.bank,q,d.answer)}
 ${reviewMemory(d.bank,q)}<div class="actions detail-actions">${backButton}<button class="primary" data-action="review-one" data-bank="${d.bank}" data-id="${d.id}">重练这道题</button></div></section>`;
}
function practiceKey(item){return wrongKey(item.bank,item.id);}
function practiceAnswer(item){return review.answers[practiceKey(item)]||[];}
function practiceComplete(item){return practiceAnswer(item).length===get(item.bank,item.id).key.length;}
function startPractice(list,origin='mistakes'){
 if(!list.length)return;
 if(review&&!confirm('开始新一轮会替换当前未交卷的重练。继续吗？'))return;
 data.review=review={list:list.map(({bank,id,numberGroup})=>numberGroup?{bank,id,numberGroup}:{bank,id}),at:0,answers:{},origin};
 persist();navig('practice');
}
function practice(){
 if(!review)return '<section class="card"><h1>错题重练</h1><p>从错题本选择要练习的题目。</p><div class="actions"><a href="#mistakes" class="button primary">返回错题本</a></div></section>';
 const {list,at}=review, item=list[at], q=get(item.bank,item.id);
 const completed=list.filter(practiceComplete).length, answered=practiceComplete(item);
 const navigator=`<aside class="navigator"><div class="section-head"><h2>答题卡</h2><span class="muted">${completed}/${list.length} 已完成</span></div>
 <p class="answer-card-legend"><span class="pass">✓ 答对</span><span class="fail">× 答错</span><span>空白为未答完整</span></p>
 <div class="grid">${list.map((entry,i)=>{
  const complete=practiceComplete(entry), correct=complete&&pickedRight(get(entry.bank,entry.id),practiceAnswer(entry));
  const state=complete?(correct?'答对':'答错'):'未答完整';
  return `<button class="${i===at?'active ':''}${complete?(correct?'answer-correct':'answer-wrong'):''}" data-action="practice-jump" data-id="${i}" aria-label="第 ${i+1} 题，${state}">${i+1}${complete?`<span class="answer-status" aria-hidden="true">${correct?'✓':'×'}</span>`:''}</button>`;
 }).join('')}</div></aside>`;
 const controls=`<div class="nav-foot"><button data-action="practice-jump" data-id="${at-1}" ${at===0?'disabled':''}>上一题</button>
 ${at<list.length-1?`<button data-action="practice-jump" data-id="${at+1}">下一题</button>`:''}
 <button class="primary" data-action="practice-submit">交卷并统计对错</button></div>`;
 const numbers=review.origin==='numbers';
 const feedback=answered?`<section class="practice-feedback" aria-labelledby="practice-feedback-title">
 <div class="section-head"><h2 id="practice-feedback-title" tabindex="-1" class="${pickedRight(q,practiceAnswer(item))?'pass':'fail'}">${pickedRight(q,practiceAnswer(item))?'答对了':'答错了'}</h2>
 ${at<list.length-1?`<button class="primary" data-action="practice-jump" data-id="${at+1}">下一题</button>`:'<button class="primary" data-action="practice-submit">完成本轮并查看统计</button>'}</div>
 <p>你的选项 ${label(practiceAnswer(item))} ｜ 官方答案 ${label(q.key)}</p>
 ${answerExplanation(item.bank,q,practiceAnswer(item))}</section>`:'';
 return `<div class="section-head"><h1>${numbers?'数字题专项练习':'错题重练'}</h1><a href="#${escape(review.origin||'mistakes')}" class="button">${numbers?'返回数字专项':'返回错题本'}</a></div><section class="card">
 ${question(item.bank,q,practiceAnswer(item),answered,navigator,`本轮 ${at+1}/${list.length} · 选 ${q.key.length} 项`,feedback,controls)}</section>`;
}
function finishPractice(){
 if(!review)return;
 const incomplete=review.list.findIndex(item=>!practiceComplete(item));
 if(incomplete>=0){
  review.at=incomplete;persist();render();
  alert('还有题目未答完整，已跳到第一道未完成的题。');
  return;
 }
 const rows=review.list.map(item=>{
  const answer=practiceAnswer(item), q=get(item.bank,item.id);
  const ok=pickedRight(q,answer), key=practiceKey(item), entry=data.wrong[key];
  if(ok&&entry){
   entry.lastReviewOk=true;
   entry.reviewCorrect++;
   entry.mastered=entry.reviewCorrect>=requiredReviewCorrect;
  }
  if(!ok)data.wrong[key]={...entry,bank:item.bank,id:item.id,answer,lastReviewOk:false,count:(entry?.count||0)+1,reviewCorrect:entry?.reviewCorrect||0,mastered:false};
  const progress=data.wrong[key];
  return {...item,answer,ok,lastReviewOk:ok,count:progress?.count||0,reviewCorrect:progress?.reviewCorrect||0,mastered:!!progress?.mastered};
 });
 data.reviewReport=rows;
 data.review=review=null;
 persist();navig('practice-results');
 window.LicenseCloud?.checkpoint();
}
function practiceResults(){
 const rows=data.reviewReport||[], wrong=rows.filter(row=>!row.ok), correct=rows.filter(row=>row.ok);
 const numbers=rows.some(row=>row.numberGroup);
 const groups=numbers?numberGroups.map(group=>{
  const items=rows.filter(row=>row.numberGroup===group);
  const right=items.filter(row=>row.ok).length;
  return items.length?`<div class="breakdown"><span>${numberTopics[group].title}</span><span>${right}/${items.length} 答对</span></div>`:'';
 }).join(''):'';
 return `<section class="card"><h1>${numbers?'数字专项结果':'本轮重练结果'}</h1><p>${rows.length} 题 · 答对 ${rows.length-wrong.length} 题 · 答错 ${wrong.length} 题${rows.length?' · 正确率 '+Math.round((rows.length-wrong.length)*100/rows.length)+'%':''}</p>
 <div class="actions">${wrong.length?`<button class="primary" data-action="practice-wrong-start">只练本轮仍错 · ${wrong.length} 题</button>`:''}${numbers?'<a href="#numbers" class="button primary">返回数字专项</a>':''}<a href="#mistakes" class="button ${numbers?'':'primary'}">返回错题本</a></div>${groups}
 <div class="wrong-list">${wrong.map(wrongButton).join('')||(rows.length?'<p>本轮全部答对。</p>':'<p>暂无重练结果。</p>')}</div>
 ${correct.length?`<details class="history-correct" open><summary>本轮答对的 ${correct.length} 题</summary><div class="wrong-list">${correct.map(wrongButton).join('')}</div></details>`:''}</section>`;
}
const studyTypes={
 text:['法规、数字、行驶规则','看漏“不正确”“不属于”，或把罚款和扣分混记。','先圈问题方向，再找对象和条件，最后选够题干要求的项数。'],
 photo:['真实路况、车距、视线遮挡','只看前车，漏看停车车辆之间、路边和斑马线两端。','先定我在哪条车道，再沿行驶路线找看不见的地方。'],
 illustration:['路口通行、变道、行人让行','把别的车道的箭头或信号当作本车适用的指示。','从自己的车开始，按“车道 → 信号 → 标线 → 让谁”读图。'],
 sign:['禁令、指示、路面标线和附牌','只认颜色，忽略形状、箭头或标示的车种。','先看标志要限制谁，再看方向和范围。白色倒三角 ▽ 提醒让行。'],
 video:['危险预判、违法行为、应急反应','只看最后一幕，错过前几秒已经出现的危险线索。','先读问题再看视频，记住哪辆车先动、危险从哪里冒出来。']
};
const studyTopics=[
 ['红灯右转与斑马线','先看右转专用灯。题目给出前方车辆红灯时，重点找停车线。有行人正在过或准备过斑马线时，停车让行。','专用灯 → 前方车灯 → 行人','https://www.police.go.kr/user/bbs/BD_selectBbs.do?q_bbsCode=1007&q_bbscttSn=20230421134249936'],
 ['儿童保护区','儿童保护区内的无信号斑马线，即使无人也要先停车。','儿童区、无灯斑马线、先停','https://law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1025449721'],
 ['让行与变道','白色倒三角 ▽ 表示让行。变道前提前发出信号，普通道路至少 30 米，高速公路至少 100 米。','倒三角先让，变道 30／100','https://www.law.go.kr/LSW/flDownload.do?flSeq=169563965'],
 ['保护区的主管部门','划定程序和标准中，两组都有行政安全部、国土交通部。儿童另加教育部，老年人和残疾人另加保健福利部。','儿童找教育，老人和残疾人找福利','https://law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1024763129'],
 ['转向与停车手势','从左窗打手势：左臂平伸是左转，弯肘前臂朝上是右转，斜向下伸是停车。','平左、上右、下停','https://www.law.go.kr/LSW/flDownload.do?flSeq=169563965'],
 ['罚款与扣分','先看题目问的是金额还是分数，再看车型、路段、时段和违法幅度。','先记条件，再记数字','']
];
const study={bank:null,kind:'text',offset:0,id:null};
const studyBanks={'car-old':'汽车 · 2026.03.09','car-new':'汽车 · 2026.11.30','bike-old':'摩托车 · 2026.03.09','bike-new':'摩托车 · 2026.11.30'};
const studyBatch=30;
function studyPage(){
 const bank=study.bank||currentBank(), rows=banks[bank].filter(q=>type(bank,q)===study.kind);
 const active=study.id===null?null:get(bank,study.id), [focus,pitfall,memory]=studyTypes[study.kind];
 return `<section class="hero"><div><h1>考点与题型</h1><p>按题型看易错点、记答题顺序，再用官方题目练习。</p></div></section>
 <section class="card study-card"><div class="section-head"><h2>按题型复习</h2><a class="button" href="#numbers">数字题专项</a><label>题库版本<select id="study-bank">${Object.entries(studyBanks).map(([key,label])=>`<option value="${key}" ${bank===key?'selected':''}>${label}</option>`).join('')}</select></label></div>
 <div class="tool-tabs study-tabs" aria-label="选择题型">${Object.entries(typeNames).map(([key,label])=>`<button data-action="study-type" data-tool="${key}" aria-pressed="${study.kind===key}">${label}</button>`).join('')}</div>
 <dl class="study-notes"><div><dt>常见考点</dt><dd>${focus}</dd></div><div><dt>容易错在哪</dt><dd>${pitfall}</dd></div><div><dt>怎么快速记</dt><dd>${memory}</dd></div></dl>
 ${active?`<div class="study-example" id="study-example"><div class="section-head"><h3>官方第 ${active.id} 题${questionVersionBadge(bank,active)}</h3><button type="button" data-action="study-close">收起题目</button></div>
 <p class="stem">${escape(active.stem)}</p>${media(bank,active)}${active.note?`<p class="note">${escape(active.note)}</p>`:''}
 <ol>${active.choices.map((choice,i)=>`<li>${marks[i]} ${escape(choice)}</li>`).join('')}</ol><details class="callout"><summary>看官方答案与解析</summary><p>官方答案 ${label(active.key)}</p><p>${escape(active.whyZh||active.whyKo||'')}</p></details></div>`:''}
 <div class="section-head study-list-head"><h3>官方题目 · ${rows.length} 题</h3><span class="muted">${study.offset+1}–${Math.min(study.offset+studyBatch,rows.length)}</span></div>
 <div class="wrong-list">${rows.slice(study.offset,study.offset+studyBatch).map(q=>`<button class="wrong" data-action="study-open" data-id="${q.id}"><span>第 ${q.id} 题${questionVersionBadge(bank,q)} · ${escape(q.stem.replace(/\s+/g,' '))}</span></button>`).join('')}</div>
 <div class="actions"><button data-action="study-page" data-id="-1" ${study.offset===0?'disabled':''}>上一页</button><button data-action="study-page" data-id="1" ${study.offset+studyBatch>=rows.length?'disabled':''}>下一页</button></div></section>
 <section class="study-card"><h2>常考规则与速记</h2><div class="guide-grid">${studyTopics.map(([title,description,mnemonic,link])=>`<section class="card"><h3>${title}</h3><p>${description}</p><strong>${mnemonic}</strong>${link?`<a class="source muted" href="${link}" target="_blank" rel="noopener">法规依据 ↗</a>`:''}</section>`).join('')}</div></section>`;
}
const numberTopics={
 parking:{
  title:'禁停距离',
  tip:'先认地点，再选距离。题目写「以内」时，正好等于这个距离也算。',
  memory:[['5 米','消防设施、路口边缘、道路拐角。'],['10 米','公交站标记、安全地带、斑马线、铁路道口边缘。']],
  cue:'离消防栓正好 5 米，可以临时停车吗？离公交站标牌 7 米呢？',
  answer:'按题库的一般禁停规则，两处都不能停。消防设施是 5 米以内，公交站标记是 10 米以内。',
  links:[['禁停地点依据','https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1027367375']]
 },
 sentence:{
  title:'判刑年限',
  tip:'先圈出行为，再看是首次还是再次、有没有造成伤亡。最后成对记最低刑期和最高刑期。看到“以下”，记的是上限。',
  memory:[['机动车首次拒绝正当酒测','1 至 5 年。'],['前一次刑罚确定后 10 年内再次拒测','1 至 6 年。记「下限都 1 年，上限 5 变 6」。']],
  cue:'机动车拒绝酒测：首次和前一次刑罚确定后 10 年内再犯，最高刑期各是多少？',
  answer:'按题库第 517、533 题的条件，首次最高 5 年，再犯最高 6 年。两题的最低刑期都是 1 年。',
  links:[['酒驾与酒测处罚依据','https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1032387657']]
 },
 money:{
  title:'罚款金额',
  tip:'先看罚给谁、罚什么。题库中文可能都写成“罚款”，要区分刑事罚金、给驾驶人的违章罚款和向车主征收的行政罚款。把金额按“万韩元”读一遍。',
  memory:[['机动车首次拒绝正当酒测','500 万至 2,000 万韩元。'],['前一次刑罚确定后 10 年内再次拒测','500 万至 3,000 万韩元。记「500 万不变，上限 2,000 万变 3,000 万」。']],
  cue:'汽车题库第 517 题问机动车首次拒绝正当酒测，罚金范围是多少？第 533 题问再次拒测，范围又是多少？',
  answer:'第 517 题为 500 万至 2,000 万韩元。第 533 题为 500 万至 3,000 万韩元。两题下限一样，先记上限的差别。',
  links:[['酒测罚金依据','https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1032387657']]
 },
 alcohol:{
  title:'拒绝或妨碍酒精检测',
  tip:'先分动作。拒绝检测是交警要求测却不配合。妨碍检测是为了干扰结果，事后又喝酒或使用规定的物品。再分机动车和自行车、首次和 10 年内再犯。',
  memory:[['汽车题库第 553 题','有充分理由认为醉酒，为妨碍检测而追加饮酒或使用规定物品，骑完自行车后这么做也算妨碍。'],['题设机动车妨碍酒测的处罚档','1 至 5 年，或 500 万至 2,000 万韩元。']],
  cue:'为了干扰结果又喝酒，和拒绝吹气属于同一种行为吗？哪种会考到骑自行车的人？',
  answer:'前者是妨碍检测，后者是拒绝检测。题库两类都考自行车。第 553 题中，骑完自行车后故意妨碍检测，同样属于妨碍检测。',
  links:[['酒测行为与处罚依据','https://www.law.go.kr/LSW/lsInfoP.do?efYd=20260101&lsiSeq=273317']]
 },
 zones:{
  title:'儿童／老年人保护区扣分与罚款',
  tip:'先核对时段（上午 8 点至晚上 8 点），再按“什么车、什么区、什么违章、超了多少”找对应的一档。扣分和罚款分开背。',
  memory:[['儿童区 · 13 点 · 轿车违反信号','12 万韩元（汽车题库第 282 题）。'],['老年人区 · 11 点 · 轿车超速 25 公里/小时','扣 30 分（第 327 题，基础 15 分 × 2）。'],['老年人区 · 10 至 11 点 · 4.5 吨货车违停','9 万韩元（第 185 题）。']],
  cue:'儿童区下午 1 点，轿车违反信号，罚多少？老年人区上午 11 点，轿车超速 25 公里/小时，扣多少？',
  answer:'第 282 题是 12 万韩元。第 327 题是 30 分，因为超速 25 落在“超过 20 到 40”这一档，普通扣 15 分，在题设保护区和时段按两倍计算。第 185 题则是老年人区停车题，4.5 吨货车在给定时段违停罚 9 万韩元。',
  links:[['保护区违章金额表','https://www.law.go.kr/LSW/flDownload.do?bylClsCd=110201&flSeq=169564079'],['扣分表','https://law.go.kr/LSW/flDownload.do?flSeq=162951915']]
 }
};
const numberGroups=Object.keys(numberTopics);
const numberGroupLimit=12;
const numberMixedLimit=24;
function numberQuestionGroups(q){
 const stem=q.stem.replace(/\s+/g,'');
 const choices=q.choices.join(' ').replace(/\s+/g,' ');
 const fine=/(?:\d|[一二三四五六七八九十百千万亿])\s*(?:[千万亿]\s*)?韩元/;
 const groups=[];
 if(/停车|驻车|停放|禁停/.test(stem)&&(/(?:\d|）|\))米|距(?:离)?.+米/.test(stem)||/\d\s*米/.test(choices)))groups.push('parking');
 if(/(?:有期徒刑|徒刑|监禁|判处|拘役)/.test(choices)&&/\d\s*年/.test(choices))groups.push('sentence');
 if(q.choices.filter(choice=>fine.test(choice)).length>=2)groups.push('money');
 if(/妨碍酒精|妨碍酒测|干扰酒精|酒精(?:检测|测量|测试)|拒绝酒|不.{0,6}配合.{0,12}酒测|呼气测试/.test(stem))groups.push('alcohol');
 if(/(?:儿童|老年人?|老人|残疾人)保护区/.test(stem)&&!/保护区除外/.test(stem)&&/扣分|扣多少分|罚款|罚金|金额|记分/.test(stem))groups.push('zones');
 return groups;
}
function numberPracticePools(bank){
 const pools=Object.fromEntries(numberGroups.map(group=>[group,[]]));
 for(const q of banks[bank]){
  for(const group of numberQuestionGroups(q))pools[group].push({bank,id:q.id,numberGroup:group});
 }
 return pools;
}
function numberPracticeList(bank,group){
 const pools=numberPracticePools(bank);
 const ordered=items=>shuffle(items).sort((a,b)=>{
  const pending=item=>{const entry=data.wrong[wrongKey(item.bank,item.id)];return entry&&!entry.mastered?entry.count:0;};
  return pending(b)-pending(a);
 });
 if(group!=='mixed')return ordered(pools[group]).slice(0,numberGroupLimit);
 const queues=numberGroups.map(key=>ordered(pools[key]));
 const seen=new Set(), result=[];
 while(result.length<numberMixedLimit&&queues.some(queue=>queue.length)){
  for(const queue of queues){
   while(queue.length&&seen.has(queue[0].id))queue.shift();
   if(!queue.length||result.length>=numberMixedLimit)continue;
   const item=queue.shift();
   seen.add(item.id);
   result.push(item);
  }
 }
 return shuffle(result);
}
function numbersPage(){
 const bank=currentBank(), pools=numberPracticePools(bank);
 const unique=new Set(Object.values(pools).flat().map(item=>item.id)).size;
 return `<section class="hero"><div><h1>数字题专项</h1><p>${editionLabel(bank)} · ${licenses[data.prefs.license]}</p></div></section>
 <section class="card study-card"><h2>先记条件，再背数字</h2><p>读题时先圈出单位，再用一句话说出“什么人、在什么情况下、要扣几分或罚多少”。小组练完统一看结果，错题会记进错题本。</p>
 <div class="actions">${unique?`<button type="button" class="primary" data-action="number-start" data-group="mixed">混合练习 · ${Math.min(unique,numberMixedLimit)} 题</button>`:''}${review?.origin==='numbers'?'<a class="button" href="#practice">继续数字专项</a>':''}<a class="button" href="#home">返回模拟考试</a></div></section>
 <div class="guide-grid">${numberGroups.map(key=>{
  const item=numberTopics[key], amount=pools[key].length;
  return `<section class="card number-topic"><div class="section-head"><h2>${item.title}</h2><span class="muted">${amount} 道题</span></div>
  <p>${item.tip}</p>
  <section class="number-memory"><h3>快速记忆</h3><dl>${item.memory.map(([condition,value])=>`<div><dt>${condition}</dt><dd>${value}</dd></div>`).join('')}</dl></section>
  <div class="callout"><p>${item.cue}</p><details><summary>翻开核对</summary><p>${item.answer}</p></details></div>
  <div class="actions">${amount?`<button type="button" data-action="number-start" data-group="${key}">练本组 · ${Math.min(amount,numberGroupLimit)} 题</button>`:'<span class="muted">当前题库暂无本组题目</span>'}
  ${item.links.map(([name,url])=>`<a class="source muted" target="_blank" rel="noopener" href="${url}">${name} ↗</a>`).join('')}</div></section>`;
 }).join('')}</div>`;
}
function guide(){
 const tips=[['先读题干','圈出“不正确”“不属于”“最低”和“选两项”。双选题逐项判断，选满后再翻页。'],['右转和斑马线','先看右转专用灯，再看前方车辆灯和过街行人。红灯先停。儿童保护区的无信号斑马线，无人也先停。'],['环岛和路口','环岛记“逆时针、环内先行”。图片题从自己车道出发，沿目标路线逐个检查停止线、标线、行人和其他车辆。'],['图解与视频','先确认题目问哪辆车，再看盲区、斑马线两端和停靠车之间。问“违法”就核对信号、标线、让行义务。'],['数字用条件记','把数字写成“车型＋路段＋时段＋幅度 → 金额或扣分”。同一规则用两个不同条件对比复习。'],['复习顺序','先处理本场失分最多的考点，再刷高亮反复错题。重练时遮住答案，用一句话说出选项成立的条件。最后重新限时做一卷。']];
 return `<h1>速记与答题技巧</h1><div class="guide-grid">${tips.map(([h,p])=>`<section class="card"><h2>${h}</h2><p>${p}</p></section>`).join('')}</div>`;
}
function updateClock(){
 const a=data.attempt;
 if(!a)return;
 const seconds=Math.ceil((a.pausedRemaining??(a.deadline-Date.now()))/1000);
 if(seconds<=0){
  if(dialog.open)dialog.close();
  if(imageDialog.open)imageDialog.close();
  finish(true);
  return;
 }
 const clock=document.querySelector('#clock');
 if(clock){
  clock.textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  const paused=a.pausedRemaining!=null;
  clock.classList.toggle('urgent',seconds<=300&&!paused);
  clock.setAttribute('aria-label',paused?'剩余时间，已暂停':'剩余时间');
  const button=root.querySelector('[data-action="exam-timer-toggle"]');
  const label=paused?'继续计时':'暂停';
  if(button.textContent!==label)button.textContent=label;
 }
}
function render(scroll=true){
 const route=location.hash.slice(1)||'home', page=route.split('/')[0];
 if(page==='detail'&&route!=='detail'&&selectedDetail?.route!==route)restoreDetailRoute(route);
 const views={account:()=>window.LicenseCloud?.page()||'<section class="card">正在加载账号…</section>',home,exam,results,mistakes,detail,practice,'practice-results':practiceResults,guide,study:studyPage,numbers:numbersPage,history:historyPage};
 root.innerHTML=(views[page]||home)();
 document.querySelector('#count').textContent=Object.values(data.wrong).filter(x=>!x.mastered).length||'';
 const navPage=['detail','practice','practice-results','mistakes'].includes(page)?'#mistakes':['account','guide','study','history'].includes(page)?'#'+page:page==='numbers'?'#study':page==='results'?'#history':'#home';
 document.querySelectorAll('nav a').forEach(a=>a.getAttribute('href')===navPage?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 if(returnPosition?.page===route){
  const {key,top,y}=returnPosition;
  returnPosition=null;
  const row=[...root.querySelectorAll('.mistake-row')].find(el=>wrongKey(el.dataset.bank,Number(el.dataset.id))===key);
  if(row){
   const section=row.closest('details');
   if(section)section.open=true;
   window.scrollTo(0,window.scrollY+row.getBoundingClientRect().top-top);
   row.focus({preventScroll:true});
  }else window.scrollTo(0,y);
 }else if(scroll)window.scrollTo(0,0);
 updateClock();
}
function toggle(answer,n,max){
 if(answer.includes(n))return answer.filter(i=>i!==n);
 if(max===1)return [n];
 return answer.length<max?[...answer,n]:answer;
}
function refreshPressed(answer){
 root.querySelectorAll('[data-action="option"]').forEach(b=>b.setAttribute('aria-pressed',answer.includes(Number(b.dataset.id))));
}
root.addEventListener('click',event=>{
 const button=event.target.closest('[data-action]');
 if(!button)return;
 const {action,bank}=button.dataset, id=Number(button.dataset.id), a=data.attempt, route=location.hash.slice(1), page=route.split('/')[0];
 switch(action){
  case 'number-start': {
   const group=button.dataset.group;
   if(group==='mixed'||Object.hasOwn(numberTopics,group))startPractice(numberPracticeList(currentBank(),group),'numbers');
   break;
  }
  case 'study-type':
   study.kind=button.dataset.tool;study.offset=0;study.id=null;render(false);root.querySelector('[data-tool="'+study.kind+'"]').focus();break;
  case 'study-page':
   study.offset+=id*studyBatch;study.id=null;render(false);root.querySelector('.study-list-head').scrollIntoView({block:'start'});break;
  case 'study-open':
   study.id=id;render(false);root.querySelector('#study-example').scrollIntoView({block:'start'});break;
  case 'study-close':
   study.id=null;render(false);break;
  case 'open-image': {
   const sourceImage=button.querySelector('img');
   const enlarged=imageDialog.querySelector('img');
   const zoom=imageDialog.querySelector('.image-zoom');
   zoom.setAttribute('aria-pressed','false');
   zoom.textContent='放大';
   imageDialog.classList.remove('zoomed');
   enlarged.src=sourceImage.src;
   enlarged.alt=sourceImage.alt;
   imageDialog.querySelector('a').href=button.dataset.pdf;
   imageDialog.showModal();
   imageDialog.querySelector('.image-dialog-body').scrollTo(0,0);
   break;
  }
  case 'question-tool': {
   const tools=button.closest('.question-tools');
   const opening=button.getAttribute('aria-expanded')==='false';
   for(const tab of tools.querySelectorAll('[data-tool]')){
    const active=opening&&tab===button;
    tab.setAttribute('aria-expanded',String(active));
    tools.querySelector('#tool-'+tab.dataset.tool).hidden=!active;
   }
   break;
  }
  case 'resume-expired': resumeExpiredExam(examReport(route));break;
  case 'mode-settings':
   navig('home');
   requestAnimationFrame(()=>root.querySelector('#exam-settings')?.scrollIntoView({block:'start'}));
   break;
  case 'exam-mode':
   data.prefs.mode=button.dataset.mode;if(data.prefs.mode==='updates')data.prefs.edition='new';persist();render(false);
   root.querySelector('[data-mode="'+data.prefs.mode+'"]').focus({preventScroll:true});
   break;
  case 'start': createExam();break;
  case 'resume': navig('exam');break;
  case 'restart': if(confirm('重新组卷会结束目前未交卷的考试。继续吗？'))createExam();break;
  case 'option':
   if(page==='exam'&&a){
    const q=get(a.bank,a.questions[a.at].id);
    const answer=toggle(a.answers[q.id]||[],id,q.key.length);
    a.answers[q.id]=answer;
    const unfinished=unfinishedExamQuestions(a);
    if(!unfinished.length){
     finish();
     break;
    }
    const complete=answer.length===q.key.length;
    if(complete&&a.at<a.questions.length-1){
     a.at++;
     persist();
     render();
     root.querySelector('.stem').focus({preventScroll:true});
     break;
    }
    persist();
    refreshPressed(answer);
    root.querySelector('.navigator .section-head .muted').textContent=(a.questions.length-unfinished.length)+'/'+a.questions.length+' 已完成';
    root.querySelector('.grid .active').classList.toggle('done',complete);
    root.querySelector('.exam-unfinished').innerHTML=examUnfinishedNotice(a,unfinished);
   }else if(page==='practice'&&review){
    const item=review.list[review.at], q=get(item.bank,item.id);
    if(practiceComplete(item))break;
    review.answers[practiceKey(item)]=toggle(practiceAnswer(item),id,q.key.length);
    if(practiceComplete(item)){
     persist();render(false);root.querySelector('#practice-feedback-title').focus({preventScroll:true});
    }else{
     persist();refreshPressed(practiceAnswer(item));
     root.querySelector('.navigator .muted').textContent=review.list.filter(practiceComplete).length+'/'+review.list.length+' 已完成';
     root.querySelector('.grid .active').classList.toggle('done',practiceComplete(item));
    }
   }
   break;
  case 'jump': if(a&&id>=0&&id<a.questions.length){a.at=id;persist();render();} break;
  case 'flag': if(a){const qid=a.questions[a.at].id;a.flags[qid]=!a.flags[qid];persist();render(false);}break;
  case 'exam-timer-toggle': {
   if(page!=='exam'||!a)break;
   const now=Date.now();
   if(a.pausedRemaining!=null){
    a.deadline=now+a.pausedRemaining;
    delete a.pausedRemaining;
   }else{
    const remaining=a.deadline-now;
    if(remaining<=0){updateClock();break;}
    a.id??='exam-'+a.deadline;
    a.pausedRemaining=remaining;
   }
   persist();updateClock();
   break;
  }
  case 'submit': if(a){
   const unfinished=unfinishedExamQuestions(a).length;
   document.querySelector('#submit-copy').textContent=unfinished?`还有 ${unfinished} 题未答完整。交卷后将计入错题本。`:`${a.questions.length} 题已答完，交卷后将显示成绩与分析。`;
   dialog.returnValue='';dialog.showModal();
  }break;
  case 'detail': {
   const list=[...button.closest('.wrong-list').querySelectorAll('[data-action="detail"]')]
    .map(row=>({bank:row.dataset.bank,id:Number(row.dataset.id)}));
   const index=list.findIndex(row=>row.bank===bank&&row.id===id);
   const group=button.closest('.history-correct')?'correct':route==='mistakes'?filter:'wrong';
   selectedDetail={back:route,group,
    marked:route==='mistakes'&&filter==='marked',list,index,
    position:{top:button.getBoundingClientRect().top,y:window.scrollY}};
   selectDetailQuestion(bank,id);
   selectedDetail.route=detailAddress(bank,id);
   navig(selectedDetail.route);break;
  }
  case 'detail-next': {
   const next=selectedDetail?.list[selectedDetail.index+1];
   if(next){
    selectedDetail.index++;
    selectDetailQuestion(next.bank,next.id);
    selectedDetail.route=detailAddress(next.bank,next.id);
    history.replaceState(history.state,'','#'+selectedDetail.route);
    render();
    root.querySelector('h1').setAttribute('tabindex','-1');
    root.querySelector('h1').focus({preventScroll:true});
   }
   break;
  }
  case 'detail-back':
   returnPosition={page:selectedDetail.back,key:selectedDetail.key,...selectedDetail.position};
   navig(selectedDetail.back);break;
  case 'review-one': startPractice([{bank,id}],selectedDetail.back.startsWith('mistakes/')?selectedDetail.back:'mistakes');break;
  case 'remove-mark':
   delete data.marked[selectedDetail.key];persist();navig('mistakes');break;
  case 'review-start':{
   const scoped=route.startsWith('mistakes/');
   const report=scoped?examReport(route):null;
   const items=scoped?(report?examWrongItems(report):[]):reviewItems(button.dataset.scope||filter);
   startPractice(button.dataset.order==='random'?shuffle(items):items,route);
   break;
  }
  case 'practice-wrong-start':{
   const rows=data.reviewReport||[];
   startPractice(rows.filter(row=>!row.ok),rows.some(row=>row.numberGroup)?'numbers':'mistakes');
   break;
  }
  case 'practice-jump':
   if(review&&id>=0&&id<review.list.length){review.at=id;persist();render();}
   break;
  case 'practice-submit':finishPractice();break;
 }
});
root.addEventListener('change',event=>{
 const {id,value}=event.target;
 if(id==='license'||id==='edition'){data.prefs[id]=value;persist();render(false);}
 if(id==='study-bank'){study.bank=value;study.offset=0;study.id=null;render(false);root.querySelector('#study-bank').focus();}
 if(id==='filter'){filter=value;render(false);}
});
dialog.addEventListener('close',()=>{if(dialog.returnValue==='submit')finish();});
// Size the frame from the actual image ratio so height limits never add side gutters.
root.addEventListener('load',event=>{
 const img=event.target;
 if(!(img instanceof HTMLImageElement)||!img.naturalHeight)return;
 const frame=img.closest('.question-media .image-open');
 if(frame)frame.style.setProperty('--image-ratio',String(img.naturalWidth/img.naturalHeight));
},true);
imageDialog.querySelector('.image-dialog-body').addEventListener('click',()=>imageDialog.close());
imageDialog.querySelector('.image-zoom').addEventListener('click',event=>{
 const zoomed=imageDialog.classList.toggle('zoomed');
 event.currentTarget.setAttribute('aria-pressed',String(zoomed));
 event.currentTarget.textContent=zoomed?'缩小':'放大';
 if(!zoomed)imageDialog.querySelector('.image-dialog-body').scrollTo(0,0);
});
window.addEventListener('hashchange',event=>{
 const from=new URL(event.oldURL).hash, to=location.hash;
 if((from==='#detail'||from.startsWith('#detail/'))&&selectedDetail&&to==='#'+selectedDetail.back&&!returnPosition){
  returnPosition={page:selectedDetail.back,key:selectedDetail.key,...selectedDetail.position};
 }
 render();
});
window.addEventListener('storage',event=>{
 if(event.key!==storageKey)return;
 const latest=read();
 if(latest.history?.length){
  data.history=latest.history;
  data.report=latest.history[0];
  if(['','#home','#history'].includes(location.hash))render(false);
 }
});
window.addEventListener('keydown',event=>{
 if(event.code!=='Space'||event.defaultPrevented||event.isComposing||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return;
 if(location.hash!=='#exam'||dialog.open||imageDialog.open)return;
 const target=event.target;
 if(target instanceof Element&&(target.isContentEditable||target.closest('input,textarea,select,video,audio,summary,a,button:not([data-action="exam-timer-toggle"])')))return;
 const button=root.querySelector('[data-action="exam-timer-toggle"]');
 if(!button)return;
 event.preventDefault();
 if(!event.repeat)button.click();
});
if(restoreExamOrder(data.attempt))persist();
setInterval(updateClock,500);

function saveView(){
 const route=location.hash.slice(1)||'home';
 try{
  sessionStorage.setItem(viewStorageKey,JSON.stringify({
   route,
   scrollY:window.scrollY,
   filter,
   study,
   detail:route==='detail'||route.startsWith('detail/')?selectedDetail:null,
   openDetails:[...root.querySelectorAll('details[open] > summary')].map(summary=>summary.textContent.trim()),
   questionTool:root.querySelector('.question-tools [data-tool][aria-expanded="true"]')?.dataset.tool
  }));
 }catch{}
}
function restoreView(){
 let view=null;
 try{view=JSON.parse(sessionStorage.getItem(viewStorageKey));}catch{}
 let route=location.hash.slice(1)||'home';
 if(view?.route!==route){
  render();
  return;
 }
 if(Object.hasOwn(mistakeFilters,view.filter))filter=view.filter;
 if(view.study)Object.assign(study,view.study);
 if(route==='detail'||route.startsWith('detail/')){
  selectedDetail=view.detail;
  const entry=selectedDetail?.list[selectedDetail.index];
  if(route==='detail'&&entry){
   route=selectedDetail.route=detailAddress(entry.bank,entry.id);
   history.replaceState(history.state,'','#'+route);
  }
 }
 history.scrollRestoration='manual';
 render(false);
 const openDetails=new Set(view.openDetails);
 for(const summary of root.querySelectorAll('details > summary')){
  if(openDetails.has(summary.textContent.trim()))summary.parentElement.open=true;
 }
 const tool=[...root.querySelectorAll('.question-tools [data-tool]')].find(button=>button.dataset.tool===view.questionTool);
 tool?.click();
 window.scrollTo(0,view.scrollY);
 const initialY=window.scrollY;
 if(initialY<view.scrollY&&document.readyState!=='complete'){
  window.addEventListener('load',()=>{
   if((location.hash.slice(1)||'home')===route&&window.scrollY===initialY)window.scrollTo(0,view.scrollY);
  },{once:true});
 }
}
window.addEventListener('pagehide',saveView);
restoreView();

// Cloud sync uses an account-specific local cache; guest records remain in their original key.
window.LicenseApp={
 getState:()=>structuredClone(data),
 setStorageKey:key=>{storageKey=key;viewStorageKey='koroad-zh-simulator-view-v1:'+key;selectedDetail=null;},
 render:()=>render(false),
 applyState:state=>{
  const busy=['#exam','#practice'].includes(location.hash);
  if(busy){state.attempt=data.attempt;state.review=data.review;state.prefs=data.prefs;}
  if(JSON.stringify(data)===JSON.stringify(state))return;
  restoreReviewOutcomes(state);
  data=state;review=data.review;
  localStorage.setItem(storageKey,JSON.stringify(data));
  if(!busy){selectedDetail=null;render(false);}
 }
};
