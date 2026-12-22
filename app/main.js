import {$,$$,state,esc,detectService,btn,pct,dayKey,meter,save,load,rec,coding,types,queue,dot,label,qURL} from './core.js';
import {question} from './question.js';
import {closeDrawer,notesView} from './tools.js';
import {examView,examTick,resultView} from './exam.js';
import {bindMarkdownInteractions} from './markdown.js';

const main=$('main');
const links={'':'总览',chapter:'章节',source:'题集',exam:'模拟考试',wrong:'错题与收藏',notes:'笔记',stats:'统计'};
function rate(items){const sum=k=>items.reduce((n,q)=>n+(rec(q)[k]||0),0);return pct(sum('passed'),sum('graded'))}
function chapters(){
  return `<div class="grid four">${state.chapters.map(c=>{
    const list=state.bank.filter(q=>q.chapterId===c.id),n=list.filter(coding).length,k=list.filter(q=>rec(q).last).length;
    return `<a class="panel chapter" href="#/chapter/${c.id}"><div class="between"><b class="index">${String(c.id).padStart(2,'0')}</b><small>${k} / ${list.length}</small></div><h3>${esc(c.name)}</h3><small>理论 ${list.length-n}　编程 ${n}</small>${meter(k,list.length)}</a>`
  }).join('')}</div>`
}
function dashboard(){
  const n=state.bank.filter(q=>rec(q).attempts).length,codes=state.bank.filter(coding);
  const today=new Date();today.setHours(0,0,0,0);
  function countdown(title,date){const d=Math.round((new Date(date+'T00:00:00')-today)/86400000);return `<div><small>${title} · ${date.slice(5).replace('-','/')}</small><strong>${d>0?d+'<em> 天</em>':d===0?'今天':'已结束'}</strong></div>`}
  const shortcuts=[['wrong','历史错题复盘','7 道扣分 · 11 道曾错','↺'],['exam/lab','阶段测四 · 实验','周四 · 50 分钟 · 30 分','›_'],['exam/theory','期末理论仿真','35 题 · 70 分钟 · 70 分','≡'],['source/book','浙大版编程题库','6 道函数 · 89 道编程','{ }']];
  main.innerHTML=`<h1>冲刺总览</h1><section class="panel metrics"><div><small>刷题进度</small><strong>${n}<em> / ${state.bank.length}</em></strong>${meter(n,state.bank.length)}</div><div><small>理论正确率</small><strong>${rate(state.bank.filter(q=>!coding(q)))}</strong></div><div><small>编程 AC</small><strong>${codes.filter(q=>rec(q).ac).length}<em> / ${codes.length}</em></strong></div>${countdown('阶段测四','2026-12-24')}${countdown('期末考','2027-01-12')}</section>
  <div class="grid four shortcuts">${shortcuts.map(([href,title,info,icon])=>`<a class="panel quick" href="#/${href}"><span>${icon}</span><div><b>${title}</b><small>${info}</small></div></a>`).join('')}</div><h2>章节进度</h2>${chapters()}`
}
function listView(route,id){
  if(route==='chapter'&&!id){main.innerHTML='<h1>按章练习</h1>'+chapters();return}
  let base=state.bank,head='',title='',source,extra='',tag='',bk='',filter='',status='';
  const tabs=(items,value,group)=>`<div class="row pills">${items.map(([k,n])=>`<button class="${value===k?'active':''}" data-${group}="${k}">${esc(n)}</button>`).join('')}</div>`;
  if(route==='chapter'){
    const chapter=state.chapters.find(c=>c.id===+id);if(!chapter)return listView(route);
    title=`第 ${id} 章　${chapter.name}`;base=base.filter(q=>q.chapterId===+id)
  }else if(route==='source'){
    source=state.sources.find(s=>s.id===id)||state.sources[0];const book=source.id==='book';
    title=book?'浙大版《Python 程序设计》':'本学期 PTA 原卷';
    head=`<div class="row pills"><a class="${!book?'active':''}" href="#/source/s1">本学期 16 套</a><a class="${book?'active':''}" href="#/source/book">浙大版 95 题</a></div>`;
    base=source.entries.map(en=>state.byId[en.id]);
    if(book){
      const tags=[...new Set(base.flatMap(q=>q.tags))].sort();
      extra=`<div class="row"><select id="bookChapter"><option value="">全部教材章节</option>${Array.from({length:7},(_,i)=>`<option value="${i+1}">第 ${i+1} 章</option>`).join('')}</select><select id="tags"><option value="">全部考点</option>${tags.map(t=>`<option>${esc(t)}</option>`).join('')}</select></div>`
    }else{
      extra=`<select id="paper">${['周次练习','阶段测','Bonus'].map((name,i)=>`<optgroup label="${name}">${state.sources.slice(0,16).filter(s=>(s.name.startsWith('阶段')?1:s.name==='Bonus'?2:0)===i).map(s=>`<option value="${s.id}" ${source===s?'selected':''}>${esc(s.name)} · ${s.entries.length} 题</option>`).join('')}</optgroup>`).join('')}</select>`
    }
  }else{
    title='错题与收藏';id=id||'history';head=`<div class="row pills">${[['history','PTA 历史 · 18'],['local','本站错题本'],['star','收藏夹']].map(([v,n])=>`<a class="${v===id?'active':''}" href="#/wrong/${v}">${n}</a>`).join('')}</div>`;
    base=base.filter(q=>id==='star'?rec(q).star:id==='local'?rec(q).last===false:q.history);
    if(id==='history')base.sort((a,b)=>Number(b.userHistoryWrong)-Number(a.userHistoryWrong))
  }
  main.innerHTML=`<div class="between"><h1>${esc(title)}</h1>${head}</div><section class="panel"><div class="between">${extra}<div id="filters"></div></div><div class="between"><div id="statuses"></div>${btn('开始连续刷题','begin','primary')}</div><div id="list"></div></section>`;
  const current=location.hash||'#/';
  const stored=load('filter'+current,{});filter=stored.filter||'';status=stored.status||'';tag=stored.tag||'';bk=stored.bk||'';
  function draw(){
    $('#filters').innerHTML=tabs([['','全部'],...Object.entries(types).slice(0,4),['code','函数与编程']],filter,'filter');
    $('#statuses').innerHTML=tabs([['','所有状态'],['new','未做'],['miss','做错'],['star','收藏']],status,'status');
    $$('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;draw()});$$('[data-status]').forEach(b=>b.onclick=()=>{status=b.dataset.status;draw()});
    const filtered=base.filter(q=>(!filter||(filter==='code'?coding(q):q.type===filter))&&(!status||(status==='new'?!rec(q).attempts:status==='miss'?rec(q).last===false:rec(q).star))&&(!tag||q.tags.includes(tag))&&(!bk||q.textbookChapterId===+bk));
    save('filter'+current,{filter,status,tag,bk});
    $('#list').innerHTML=filtered.map(q=>`<a class="entry" href="${qURL(q.id)}"><small>${dot(q)} ${esc(source?.entries.find(x=>x.id===q.id).label||types[q.type])}</small><div>${esc(label(q))}<small>${esc(q.tags.join(' · '))}</small></div><small>${rec(q).star?'★ ':''}${q.userHistoryWrong?'扣分':q.userHistoryStruggled?'曾错':types[q.type]}</small></a>`).join('')||'<p>暂时没有符合条件的题目。</p>';
    $('#begin').disabled=!filtered.length;$('#begin').textContent=`开始连续刷题 · ${filtered.length}`;
    function remember(){queue(filtered,source?`#/source/${source.id}`:current)}
    $('#list').onclick=remember;$('#begin').onclick=()=>{remember();location.hash=qURL(filtered[0].id)}
  }
  if($('#paper'))$('#paper').onchange=ev=>location.hash='#/source/'+ev.target.value;
  if($('#tags')){$('#tags').value=tag;$('#bookChapter').value=bk;$('#tags').onchange=ev=>{tag=ev.target.value;draw()};$('#bookChapter').onchange=ev=>{bk=ev.target.value;draw()}}
  draw()
}
function stats(){
  const cells=Array.from({length:112},(_,i)=>{const d=new Date();d.setDate(d.getDate()-111+i);const day=dayKey(d),n=state.days[day]||0;return `<span title="${day} · ${n} 次" class="level-${Math.min(4,Math.ceil(n/3))}"></span>`});
  main.innerHTML=`<h1>学习统计</h1><div class="grid two"><section class="panel"><h2>作答正确率</h2>${Object.entries(types).map(([type,name])=>`<div class="between stat"><span>${name}</span><b>${rate(state.bank.filter(q=>q.type===type))}</b></div>`).join('')}<div class="between stat"><span>编程与函数 AC 率</span><b>${rate(state.bank.filter(coding))}</b></div></section><section class="panel"><h2>近 16 周作答</h2><div class="heat">${cells.join('')}</div><small>颜色越深，作答次数越多。最近一天在右下角。</small></section></div><h2>章节掌握度</h2>${chapters()}<h2>模考记录</h2>${state.history.map((e,i)=>`<details><summary>${new Date(e.date).toLocaleString()}　${esc(e.name)}　${e.score} / ${e.total}</summary>${resultView(e)}</details>`).join('')||'<small>还没有已交卷的考试。</small>'}`
}
let active='';
function navigate(){
  const hash=location.hash||'#/';
  if(state.dirty&&active!==hash&&!confirm('当前代码已有修改。确定离开这道题吗？')){history.replaceState(null,'',active);return}
  state.dirty=false;state.shortcut=null;state.diagnostic='';active=hash;closeDrawer();
  const [route,id,slug]=hash.slice(2).split('/');
  $('nav').innerHTML=Object.entries(links).map(([k,v])=>`<a href="#/${k}" class="${k===route?'active':''}">${v}</a>`).join('');
  document.body.classList.toggle('workbench',route==='q');
  document.title=(links[route]||'做题')+' · Python 练习站';
  if(route==='q'&&state.byId[id])question(state.byId[id]);
  else if(['chapter','wrong','source'].includes(route))listView(route,id);
  else if(route==='exam')examView(id);
  else if(route==='notes')notesView(decodeURIComponent(id||''),decodeURIComponent(slug||''));
  else if(route==='stats')stats();else dashboard();
  window.scrollTo(0,0)
}
async function loadData(name){
  const r=await fetch('../data/'+name+'.json');
  if(!r.ok)throw Error(`题库读取失败 ${r.status}`);
  return r.json()
}
async function init(){
  function theme(t){document.documentElement.dataset.theme=t;$('#theme').textContent=t==='dark'?'☀':'☾';save('theme',t)}
  theme(load('theme',matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));$('#theme').onclick=()=>theme(document.documentElement.dataset.theme==='dark'?'light':'dark');
  const [bank,catalog]=window.PY_OFFLINE||await Promise.all([loadData('questions'),loadData('catalog'),detectService()]);
  Object.assign(state,catalog,{bank,byId:Object.fromEntries(bank.map(q=>[q.id,q]))});
  bindMarkdownInteractions(document.body);window.onhashchange=navigate;
  window.onbeforeunload=ev=>{if(state.dirty){ev.preventDefault();ev.returnValue=true}};
  document.onkeydown=ev=>{if(ev.key==='Escape')closeDrawer();if(ev.ctrlKey||ev.altKey||ev.metaKey||ev.target.matches('textarea,input,select')||!$('#drawer').hidden)return;if(ev.key==='Enter'&&ev.target.matches('button,a'))return;state.shortcut?.(ev.key.toUpperCase())};
  examTick();setInterval(examTick,1000);navigate()
}
init().catch(err=>main.textContent='启动失败 · '+err.message);
