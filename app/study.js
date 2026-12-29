import {$,$$,state,icon,esc,load,save,rec,chapterQuestions,coding,pct,meter,dayKey,noteURL,qURL,numberLabel,types,queue,isPlainObject} from './core.js';
import {resultView} from './exam.js';

const topics=[
  ['入门','Getting started','输入输出、变量与赋值','基础起点'],
  ['数据类型与表达式','Expressions','数值运算、类型转换与优先级','★★★ 理论必考'],
  ['分支与循环','Control flow','条件分支、循环与累加','★★★ 实验核心'],
  ['字符串与序列','Sequences','索引、切片与嵌套列表','★★★ 实验核心'],
  ['字典与集合','Mappings & sets','计数、去重与排序','★★★ 实验核心'],
  ['函数与模块','Functions','参数传递、作用域与递归','★★★ 理论必考'],
  ['文件与异常','Files & exceptions','读写模式、资源释放与异常','理论基础'],
  ['面向对象编程','Classes','类、实例、__init__ 与 self','理论基础']
];
const learned=(()=>{
  const raw=load('learned',{}),clean={};
  if(isPlainObject(raw))for(const [k,v] of Object.entries(raw))if(/^[1-8]$/.test(k)&&typeof v==='boolean')clean[k]=v;
  return clean;
})();
const count=(list,fn)=>list.filter(q=>fn(rec(q))).length;
const rate=list=>{
  const sum=k=>list.reduce((n,q)=>n+(rec(q)[k]||0),0);
  return pct(sum('passed'),sum('graded'));
};
const deadlines=[['阶段测四','2026-12-24'],['期末','2027-01-12']];
function remaining(date){
  const now=new Date();now.setHours(0,0,0,0);
  return Math.round((new Date(date+'T00:00:00')-now)/86400000);
}
const daysText=d=>d>0?`${d} 天`:d===0?'今天':'已结束';
const countdown=()=>{
  const active=deadlines.filter(([,date])=>remaining(date)>=0);
  const chips=(active.length?active:deadlines.slice(-1)).map(([title,date])=>`<span class="chip">${remaining(date)>0?'距':''}${title} ${date.slice(5).replace('-','/')} <b>${daysText(remaining(date))}</b></span>`);
  chips.push('<span class="chip">理论 70m · 实验 50m</span>');
  return chips.join('');
};
const pastOrder=['cc98_sr_s4_theory','cc98_exp_sr_s4','cc98_2324_final','cc98_exp_past','cc98_2526_parallel','cc98_2019_mock','cc98_exp_adapted','cc98_2425_h_selected'];
function pastSources(){
  return state.sources.filter(s=>s.id.startsWith('cc98_')).sort((a,b)=>{
    const ia=pastOrder.indexOf(a.id),ib=pastOrder.indexOf(b.id);
    return (ia<0?99:ia)-(ib<0?99:ib);
  });
}
function pastQuestions(){
  const seen=new Set(),list=[];
  for(const s of pastSources())for(const e of s.entries){
    if(seen.has(e.id))continue;
    const q=state.byId[e.id];
    if(q){seen.add(e.id);list.push(q)}
  }
  return list;
}
function historyQuestions(){
  return state.bank.filter(q=>q.history).sort((a,b)=>Number(b.userHistoryWrong)-Number(a.userHistoryWrong));
}
function tier1Questions(){
  const seen=new Set(),list=[];
  for(const q of [...historyQuestions(),...pastQuestions()]){
    if(!seen.has(q.id)){seen.add(q.id);list.push(q)}
  }
  return list;
}
export const destinations=[
  ['','学习工作台','home'],
  ['plan','冲刺路线图','plan'],
  ['wrong/history','PTA 历史错题','history'],
  ['source/cc98_sr_s4_theory','CC98 与沈睿真题','source'],
  ['exam','限时全真模拟','exam'],
  ['wrong/local','本站错题本','wrong'],
  ['wrong/star','收藏夹','star'],
  ['notes','Obsidian 笔记','notes'],
  ['stats','学习统计','stats'],
  ['settings','设置与数据','settings']
];
export function sidebar(){
  const path=state.current?state.back.slice(2):location.hash.slice(2);
  const next=deadlines.find(([,date])=>remaining(date)>=0);
  const badges={
    plan:next?daysText(remaining(next[1])):null,
    history:state.bank.filter(q=>q.history).length,
    source:pastQuestions().length,
    wrong:count(state.bank,r=>r.last===false),
    star:count(state.bank,r=>r.star),
    notes:state.online?state.noteCount:null
  };
  const link=(href,html,badge,cls='')=>{
    const locked=!!state.exam&&href!=='exam';
    const on=!locked&&(path===href||(href.startsWith('source/')&&path.startsWith('source'))||(['notes','exam'].includes(href)&&path.startsWith(href+'/')));
    return `<a class="${cls} ${on?'active':''} ${locked?'exam-locked':''}" ${on?'aria-current="page"':''} ${locked?'aria-disabled="true" title="考试进行中，交卷后开放"':''} href="#/${locked?'exam':href}">${html}${badge!=null?`<small>${badge}</small>`:''}</a>`;
  };
  const group=(title,start,end)=>`<h3>${title}</h3>`+destinations.slice(start,end).map(([href,text,key])=>link(href,`${icon(key)}<span>${text}</span>`,badges[key],key==='notes'?'violet':'')).join('');
  $('#sidebar').innerHTML=group('第一梯队 · 冲刺必刷',0,5)+group('错题与按需工具',5,10)+'<h3>第二梯队 · 按章加练</h3>'+state.chapters.map(c=>{
    const list=chapterQuestions(c.id);
    return link('chapter/'+c.id,`<b>${numberLabel(c.id)}</b><span>${topics[c.id-1][0]}${meter(count(list,r=>r.last),list.length)}</span>`,list.length,'course');
  }).join('');
}
function learnButton(id){return `<button class="learn ${learned[id]?'done':''}" data-learn="${id}" aria-pressed="${!!learned[id]}">${learned[id]?'✓ 已学':'标为已学'}</button>`}
export function bindLearn(redraw){
  $$('[data-learn]').forEach(b=>b.onclick=()=>{const id=b.dataset.learn;learned[id]=!learned[id];save('learned',learned);redraw()});
}
function chapterCard(c){
  const list=chapterQuestions(c.id),n=list.filter(coding).length,k=count(list,r=>r.last),seen=count(list,r=>r.attempts);
  const [,english,desc,priority]=topics[c.id-1];
  return `<section class="panel chapter"><div class="between"><div class="row"><b class="index">${numberLabel(c.id)}</b><small class="priority">${priority}</small></div>${learnButton(c.id)}</div>
  <a href="#/chapter/${c.id}"><h3>${esc(c.name)}</h3><small>${english} · ${desc}</small><div class="between"><small>理论 ${list.length-n}　编程 ${n}</small><small>掌握 ${k}/${list.length} · 覆盖 ${pct(seen,list.length)}</small></div>${meter(k,list.length)}</a></section>`;
}
export function chapters(){return [['基础与流程控制',0,3],['复合容器与函数',3,6],['文件、异常与面向对象',6,8]].map(([title,a,b],i)=>`<h3 class="part"><span>Part ${i+1}</span> ${title}</h3><div class="grid three">${state.chapters.slice(a,b).map(chapterCard).join('')}</div>`).join('')}
export function dashboard(){
  const all=state.bank,codes=all.filter(coding),today=state.days[dayKey(new Date())]||0,goal=load('dailyGoal',20);
  const last=state.byId[load('last','')];
  const hist=historyQuestions(),past=pastQuestions(),t1=tier1Questions(),pastSets=pastSources();
  const hDone=count(hist,r=>r.last),pDone=count(past,r=>r.last),t1Done=count(t1,r=>r.last),t1Seen=count(t1,r=>r.attempts);
  const allDone=count(all,r=>r.last),allSeen=count(all,r=>r.attempts);
  const metrics=[['总覆盖',allSeen,` / ${all.length}`],['理论正确率',rate(all.filter(q=>!coding(q))),''],['编程 AC',count(codes,r=>r.ac),` / ${codes.length}`],['当前错题 / 收藏',count(all,r=>r.last===false),` / ${count(all,r=>r.star)}`]];
  $('main').innerHTML=`<section class="panel hero"><div><div class="row">${countdown()}</div><h1>Python 程序设计练习站</h1><p>${all.length} 题（${all.length-codes.length} 理论 + ${codes.length} 编程/函数）· 第一梯队直刷冲刺，第二梯队按章补漏</p>
    <div class="row"><button class="primary" id="today">${icon('bolt')}今日开工 · 刷第一梯队</button><a class="button" href="${last?qURL(last.id):'#/exam/lab'}">${last?'继续上次题目':'50 分钟实验模拟'}</a></div></div>
    <div class="heroStats"><a class="ring" href="#/settings" title="修改每日目标"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="48"/>${today?`<circle cx="55" cy="55" r="48" pathLength="100" stroke-dasharray="${Math.min(100,today/goal*100)} 100"/>`:''}</svg><div><small>今日目标</small><strong>${today}<em> / ${goal}</em></strong></div></a>
    <div class="metrics">${metrics.map(([title,n,suffix])=>`<div><small>${title}</small><strong>${n}<em>${suffix}</em></strong></div>`).join('')}</div></div></section>
    <section class="panel tierSection tier1" aria-label="第一梯队必刷冲刺">
      <div class="between tierHead"><div class="row"><span class="tierBadge t1">第一梯队</span><h2>必刷冲刺 · 刷题直达</h2></div><div class="row tierMeta"><b>已掌握 ${t1Done} / ${t1.length} 题</b><small>覆盖 ${pct(t1Seen,t1.length)}</small><a href="#/plan">冲刺路线图 →</a></div></div>
      ${meter(t1Done,t1.length)}
      <div class="grid three sprint">
        <article class="tierCard"><div class="row"><span class="tile warnTile">${icon('history')}</span><h3>PTA 历史错题</h3><b class="step">01</b></div><p>剩余 <b>${hist.length-hDone}</b> / ${hist.length} 题 · 优先清零 7 道扣分原题</p>${meter(hDone,hist.length)}<div class="row cardActions"><button class="text" id="mistakes">立即复盘 →</button><a href="#/wrong/history">题目清单</a></div></article>
        <article class="tierCard"><div class="row"><span class="tile">${icon('source')}</span><h3>CC98 &amp; 沈睿真题</h3><b class="step">02</b></div><p>剩余 <b>${past.length-pDone}</b> / ${past.length} 题 · ${pastSets.length} 套含阶段测四与期末卷</p>${meter(pDone,past.length)}<div class="row cardActions"><button class="text" id="pastPapers">刷未掌握真题 →</button><a href="#/source/cc98_sr_s4_theory">按套切换</a></div></article>
        <article class="tierCard"><div class="row"><span class="tile okTile">${icon('code')}</span><h3>限时全真模拟</h3><b class="step">03</b></div><p>26–27 正式分段 · 70m 理论 / 50m 实验 3 题</p><small class="simStat">已完成模拟 ${state.history.length} 场 · 笔记按需在侧栏/单题抽屉查阅</small><div class="row cardActions"><button class="text" id="simulateLab">50m 实验模拟 →</button><button class="text" id="simulateTheory">70m 理论模拟</button></div></article>
      </div>
    </section>
    <section class="panel tierSection tier2" aria-label="第二梯队按章巩固加练池">
      <div class="between tierHead"><div class="row"><span class="tierBadge t2">第二梯队</span><h2>按章巩固加练池</h2><small>选刷 · 按薄弱章针对性补漏</small></div><div class="row tierMeta"><span>全库掌握 ${allDone} / ${all.length} 题</span><small>覆盖 ${pct(allSeen,all.length)}</small></div></div>
      ${meter(allDone,all.length)}
      ${chapters()}
    </section>`;
  const start=(list,back)=>{if(!list.length)return;queue(list,back);location.hash=qURL((list.find(q=>!rec(q).last)||list[0]).id)};
  $('#today').onclick=()=>start(t1,'#/');
  $('#mistakes').onclick=()=>start(hist,'#/wrong/history');
  $('#pastPapers').onclick=()=>start(past,'#/source/cc98_sr_s4_theory');
  $('#simulateLab').onclick=()=>{location.hash='#/exam/lab/start'};
  $('#simulateTheory').onclick=()=>{location.hash='#/exam/theory'};
  bindLearn(dashboard);
}
export function plan(){
  const all=state.bank,t1=tier1Questions();
  const t1Done=count(t1,r=>r.last),t1Seen=count(t1,r=>r.attempts);
  const allDone=count(all,r=>r.last),allSeen=count(all,r=>r.attempts);
  const tasks=[
    ['PTA 历史错题','wrong/history'],
    ['沈睿历年阶段测四·理论','source/cc98_sr_s4_theory'],
    ['沈睿历年阶段测四·实验','source/cc98_exp_sr_s4'],
    ['23–24 理论期末卷','source/cc98_2324_final'],
    ['CC98 历年实验真题','source/cc98_exp_past'],
    ['25–26 平行班理论题库','source/cc98_2526_parallel']
  ];
  const groupRows=(title,ids)=>`<h3 class="tierSubhead">${title}</h3>${ids.map(id=>{
    const c=state.chapters[id-1],list=chapterQuestions(id);
    return `<div class="between planRow"><div><b>${numberLabel(id)}　${esc(c.name)}</b><small>已掌握 ${count(list,r=>r.last)} / ${list.length} · ${topics[id-1][2]}</small></div><div class="row">${learnButton(id)}<a class="button" href="#/chapter/${id}">刷题 →</a><a class="mutedLink" href="${noteURL(c.notes[0])}">笔记</a></div></div>`;
  }).join('')}`;
  $('main').innerHTML=`<div class="between"><h1>冲刺路线图</h1><div class="row">${countdown()}</div></div>
    <section class="panel tierSection tier1" aria-label="第一梯队冲刺核心卷">
      <div class="between tierHead"><div class="row"><span class="tierBadge t1">第一梯队</span><h2>必刷核心卷与全真模拟</h2></div><div class="row tierMeta"><b>已掌握 ${t1Done} / ${t1.length} 题</b><small>覆盖 ${pct(t1Seen,t1.length)}</small></div></div>
      ${meter(t1Done,t1.length)}
      <div class="grid three tierTasks">${tasks.map(([title,path])=>{
        const list=path.startsWith('wrong')?historyQuestions():(state.sources.find(s=>path.endsWith('/'+s.id))?.entries||[]).map(en=>state.byId[en.id]).filter(Boolean);
        return `<a class="task" href="#/${path}">${title} →<small>剩余 ${list.length-count(list,r=>r.last)} / ${list.length} 题</small></a>`;
      }).join('')}</div>
      <div class="row tierActions"><a class="button primary" href="#/exam/lab">50 分钟实验模拟 →</a><a class="button" href="#/exam/theory">70 分钟理论仿真 →</a></div>
      <details><summary>26–27 期末考场硬红线与高频避坑</summary><p>官方《2026-2027秋冬考试须知》确认：闭卷机考 120 分钟（理论 70 分钟 70 分，1–8 章除 2.7/6.7.2/7.3/7.4/8.3–8.5；实验 50 分钟 30 分，1–6 章除 2.7/6.7.2）。全程使用 OMS 客户端，理论结束切勿退出 OMS，直接切换至实验环节；理论段严禁打开浏览器/IDE/AI/通讯工具。</p><p>实验按「基础求和 → 中等综合 → 较难综合」推进，先用最小输入跑通，再检查空格、大小写和小数位；函数题只提交 def 定义。</p></details>
    </section>
    <section class="panel tierSection tier2" aria-label="第二梯队按章巩固加练池">
      <div class="between tierHead"><div class="row"><span class="tierBadge t2">第二梯队</span><h2>按章巩固加练池</h2><small>选刷 · 针对薄弱章回刷，笔记按需翻查</small></div><div class="row tierMeta"><span>全库掌握 ${allDone} / ${all.length} 题</span><small>覆盖 ${pct(allSeen,all.length)}</small></div></div>
      ${meter(allDone,all.length)}
      ${groupRows('重点攻坚 · 第 6–8 章（函数、文件异常、OOP 基础）',[6,7,8])}
      ${groupRows('基础补漏 · 第 1–5 章（语法、循环、序列与字典集合）',[1,2,3,4,5])}
    </section>`;
  bindLearn(plan);
}
export function stats(){
  const cells=Array.from({length:168},(_,i)=>{
    const d=new Date();d.setDate(d.getDate()-167+i);const day=dayKey(d),n=state.days[day]||0;
    return `<span title="${day} · ${n} 次" data-level="${n>=30?4:n>=15?3:n>=5?2:n?1:0}"></span>`;
  });
  const codes=state.bank.filter(coding);
  $('main').innerHTML=`<h1>学习统计</h1><div class="grid two"><section class="panel"><h2>作答正确率</h2>${Object.entries(types).map(([type,name])=>`<div class="between stat"><span>${name}</span><b>${rate(state.bank.filter(q=>q.type===type))}</b></div>`).join('')}<div class="between stat"><span>编程与函数 AC 率</span><b>${pct(count(codes,r=>r.ac),codes.length)}</b></div></section><section class="panel"><h2>近 24 周作答</h2><div class="heat">${cells.join('')}</div><small>颜色越深，作答次数越多。右下角为今天。</small></section></div><h2>章节掌握度</h2><div class="grid three">${state.chapters.map(chapterCard).join('')}</div><h2>模考记录</h2>${state.history.map(e=>`<details class="panel"><summary>${new Date(e.date).toLocaleString()}　${esc(e.name)}　${e.score} / ${e.total}</summary>${resultView(e)}</details>`).join('')||'<small>还没有已交卷的考试。</small>'}`;
  bindLearn(stats);
}
