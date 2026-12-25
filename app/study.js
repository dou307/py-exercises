import {$,$$,state,icon,esc,load,save,rec,chapterQuestions,coding,pct,meter,dayKey,noteURL,qURL,numberLabel,types,queue,isPlainObject} from './core.js';
import {resultView} from './exam.js';

const topics=[
  ['入门','Getting started','输入输出、变量与赋值','基础起点'],
  ['数据类型与表达式','Expressions','数值运算、类型转换与优先级','★★★ 理论必考'],
  ['分支与循环','Control flow','条件分支、循环与累加','★★★ 实验核心'],
  ['字符串与序列','Sequences','索引、切片与嵌套列表','★★★ 实验核心'],
  ['字典与集合','Mappings & sets','计数、去重与排序','★★★ 实验核心'],
  ['函数与模块','Functions','参数传递、作用域与递归','★★★ 理论必考'],
  ['文件与异常','Files & exceptions','读写模式、资源释放与异常','阶段测四'],
  ['面向对象编程','Classes','类、实例与继承','阶段测四']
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
const countdown=()=>deadlines.map(([title,date])=>`<span class="chip">${remaining(date)>0?'距':''}${title} ${date.slice(5).replace('-','/')} <b>${daysText(remaining(date))}</b></span>`).join('');
export const destinations=[['','学习工作台','home'],['plan','冲刺路线图','plan'],['notes','Obsidian 笔记','notes'],['exam','模拟考试','exam'],['stats','学习统计','stats'],['wrong/history','PTA 历史错题','history'],['wrong/local','本站错题本','wrong'],['wrong/star','收藏夹','star'],['source/s1','PTA 与 CC98 题集','source'],['settings','设置与数据','settings']];
export function sidebar(){
  const path=state.current?state.back.slice(2):location.hash.slice(2);
  const next=deadlines.find(([,date])=>remaining(date)>=0);
  const badges={plan:next?daysText(remaining(next[1])):null,notes:state.online?state.noteCount:null,history:state.bank.filter(q=>q.history).length,wrong:count(state.bank,r=>r.last===false),star:count(state.bank,r=>r.star)};
  const link=(href,html,badge,cls='')=>{
    const locked=!!state.exam&&href!=='exam';
    const on=!locked&&(path===href||(href==='source/s1'&&path.startsWith('source'))||(['notes','exam'].includes(href)&&path.startsWith(href+'/')));
    return `<a class="${cls} ${on?'active':''} ${locked?'exam-locked':''}" ${on?'aria-current="page"':''} ${locked?'aria-disabled="true" title="考试进行中，交卷后开放"':''} href="#/${locked?'exam':href}">${html}${badge!=null?`<small>${badge}</small>`:''}</a>`;
  };
  const group=(title,start,end)=>`<h3>${title}</h3>`+destinations.slice(start,end).map(([href,text,key])=>link(href,`${icon(key)}<span>${text}</span>`,badges[key],key==='notes'?'violet':'')).join('');
  $('#sidebar').innerHTML=group('工作台',0,5)+group('复习与题集',5,10)+'<h3>Python 课程 · 8 章</h3>'+state.chapters.map(c=>{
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
export function chapters(){return [['基础与流程控制',0,3],['复合容器与函数',3,6],['文件、异常与面向对象',6,8]].map(([title,a,b],i)=>`<h2 class="part"><span>Part ${i+1}</span> ${title}</h2><div class="grid three">${state.chapters.slice(a,b).map(chapterCard).join('')}</div>`).join('')}
export function dashboard(){
  const all=state.bank,codes=all.filter(coding),today=state.days[dayKey(new Date())]||0,goal=load('dailyGoal',20);
  const chapter=([6,7,8,1,2,3,4,5].find(id=>!learned[id])||6),c=state.chapters[chapter-1];
  const theory=chapterQuestions(chapter).filter(q=>!coding(q)),last=state.byId[load('last','')];
  const metrics=[['总覆盖',count(all,r=>r.attempts),` / ${all.length}`],['理论正确率',rate(all.filter(q=>!coding(q))),''],['编程 AC',count(codes,r=>r.ac),` / ${codes.length}`],['当前错题 / 收藏',count(all,r=>r.last===false),` / ${count(all,r=>r.star)}`]];
  $('main').innerHTML=`<section class="panel hero"><div><div class="row">${countdown()}</div><h1>Python 程序设计练习站</h1><p>8 章 · ${all.length} 题（${all.length-codes.length} 理论 + ${codes.length} 编程/函数）· 含 PTA 与 CC98 历年真题</p>
    <div class="row"><button class="primary" id="today">${icon('bolt')}今日开工</button><a class="button" href="${last?qURL(last.id):'#/exam/lab'}">${last?'继续上次题目':'50 分钟实验模拟'}</a></div></div>
    <div class="heroStats"><a class="ring" href="#/settings" title="修改每日目标"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="48"/>${today?`<circle cx="55" cy="55" r="48" pathLength="100" stroke-dasharray="${Math.min(100,today/goal*100)} 100"/>`:''}</svg><div><small>今日目标</small><strong>${today}<em> / ${goal}</em></strong></div></a>
    <div class="metrics">${metrics.map(([title,n,suffix])=>`<div><small>${title}</small><strong>${n}<em>${suffix}</em></strong></div>`).join('')}</div></div></section>
    <div class="between sectionTitle"><h2>今日冲刺</h2><a href="#/plan">完整路线图 →</a></div>
    <div class="grid three sprint">${[
      ['notes','学笔记',`第 ${chapter} 章 · ${esc(c.name)}`,`<a href="${noteURL(c.notes[0])}">看本章笔记 →</a>`],
      ['list','刷理论与错题',`本章 ${theory.length} 道理论题 · PTA 历史 18 题`,'<button class="text" id="practice">刷本章理论 →</button><button class="text" id="mistakes">复盘错题</button>'],
      ['code','练编程实战','阶段测四 · 50 分钟 · 3 题','<button class="text" id="simulate">开始实验模拟 →</button>']
    ].map(([key,title,desc,action],i)=>`<section class="panel"><div class="row"><span class="tile">${icon(key)}</span><h3>${title}</h3><b class="step">0${i+1}</b></div><p>${desc}</p><div class="row">${action}</div></section>`).join('')}</div>${chapters()}`;
  const start=(list,back)=>{queue(list,back);location.hash=qURL((list.find(q=>!rec(q).last)||list[0]).id)};
  $('#today').onclick=$('#practice').onclick=()=>start(theory,'#/chapter/'+chapter);
  $('#mistakes').onclick=()=>start(all.filter(q=>q.history),'#/wrong/history');
  $('#simulate').onclick=()=>{location.hash='#/exam/lab/start'};
  bindLearn(dashboard);
}
export function plan(){
  const section=(title,ids)=>`<section class="panel"><h2>${title}</h2>${ids.map(id=>{
    const c=state.chapters[id-1],list=chapterQuestions(id);
    return `<div class="between planRow"><div><b>${numberLabel(id)}　${esc(c.name)}</b><small>已掌握 ${count(list,r=>r.last)} / ${list.length} · ${topics[id-1][2]}</small></div><div class="row">${learnButton(id)}<a href="${noteURL(c.notes[0])}">看笔记</a><a class="button" href="#/chapter/${id}">刷题 →</a></div></div>`;
  }).join('')}</section>`;
  const tasks=[['沈睿历年阶段测四·理论','source/cc98_sr_s4_theory'],['沈睿历年阶段测四·实验','source/cc98_exp_sr_s4'],['PTA 历史错题','wrong/history'],['练习 10','source/s16'],['23–24 理论期末卷','source/cc98_2324_final'],['CC98 历年实验真题','source/cc98_exp_past']];
  $('main').innerHTML=`<div class="between"><h1>冲刺路线图</h1><div class="row">${countdown()}</div></div>
    ${section('01　期末前先稳住第 6–8 章',[6,7,8])}
    <section class="panel"><h2>02　必刷核心卷：沈睿历年阶段测四、历史错题与 CC98 历年真题</h2><div class="grid three">${tasks.map(([title,path])=>{
      const list=path.startsWith('wrong')?state.bank.filter(q=>q.history):state.sources.find(s=>path.endsWith('/'+s.id)).entries.map(en=>state.byId[en.id]);
      return `<a class="task" href="#/${path}">${title} →<small>剩余 ${list.length-count(list,r=>r.last)} / ${list.length} 题</small></a>`;
    }).join('')}</div><details><summary>阶段测通关标准与高频避坑</summary><p>练习 9、10 独立做完，18 道历史错题逐题复盘，补刷 CC98 23–24 理论期末卷与历年实验真题，再限时 50 分钟完成 3 道实验题。先用最小输入跑通，再检查重复值、空格和小数位。</p><p>函数题只交定义。分清返回值和打印结果，确认可变参数是否被原地修改。文件读写用 with，检查异常路径能否关闭文件。</p><a href="#/exam/lab">进入实验模拟 →</a></details></section>
    ${section('03　1 月 12 日期末 · 回到基础，串联八章',[1,2,3,4,5])}
    <details class="panel"><summary>期末通关标准与高频避坑</summary><p>用 70 分钟完成 35 题，按章节回看错题。重点手算负数整除和取余、切片边界、短路求值、浅复制与递归返回顺序。填空保留引号与空格，复核输出类型。</p><a href="#/exam/theory">进入期末仿真 →</a></details>`;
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
