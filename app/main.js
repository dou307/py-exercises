import {$,$$,state,icon,ui,preference,detectService,api,save,load,rec,sanitizeState,showToast,qURL} from './core.js';
import {question} from './question.js';
import {initRails,resetRail,refreshDirectory,offlineTools} from './tools.js';
import {notesView} from './notes.js';
import {examView,examTick,firstExamQuestion} from './exam.js';
import {bindMarkdownInteractions} from './markdown.js';
import {dashboard,plan,sidebar,stats,destinations} from './study.js';
import {listView} from './library.js';
import {settings} from './settings.js';
import {initCommands} from './commands.js';

const main=$('main');
function initChrome(){
  $$('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
  const system=matchMedia('(prefers-color-scheme: dark)');
  function theme(t){
    const actual=t==='system'?(system.matches?'dark':'light'):t;
    document.documentElement.dataset.theme=actual;
    $('#theme').innerHTML=icon(t==='system'?'system':actual==='dark'?'sun':'moon');
    $('#theme').title='切换主题 · 当前'+({light:'浅色',dark:'深色',system:'跟随系统'})[t];
  }
  let mode=load('theme',system.matches?'dark':'light');theme(mode);
  system.onchange=()=>theme(mode);
  $('#theme').onclick=()=>{mode=({light:'dark',dark:'system',system:'light'})[mode]||'light';theme(mode);save('theme',mode)};
  function layout(){
    document.body.classList.toggle('compact',!!ui.collapsed||!!ui.focus);
    $('#sidebarCollapseBtn').setAttribute('aria-expanded',!ui.collapsed&&!ui.focus);
    $('#focusToggle').setAttribute('aria-pressed',!!ui.focus);
  }
  $('#sidebarCollapseBtn').onclick=()=>{preference('collapsed',!(ui.collapsed||ui.focus));preference('focus',false);layout()};
  $('#focusToggle').onclick=()=>{preference('focus',!ui.focus);layout()};layout();
  initRails();initCommands();bindMarkdownInteractions(document.body);
}
function serviceStatus(){
  const link=$('#service');link.href=state.exam?'#/exam':state.online?'#/notes':'#/settings';link.classList.toggle('online',state.online);
  link.innerHTML=`<i></i><span>${state.online?'本机已连':'离线模式'}</span>`;link.title=state.exam?'考试进行中，交卷后可查看笔记':link.textContent;
}
async function countNotes(){
  state.noteCount=null;if(!state.online)return;
  try{state.noteCount=(await api('/api/notes/status')).count;sidebar()}catch{/* Status does not block practice. */}
}
function progress(){
  const q=state.current,e=state.exam;
  const n=e?Object.keys(e.answers).length:q?state.queue.filter(id=>rec(state.byId[id]).attempts).length:0;
  $('#progress').style.width=100*n/(e?.ids.length||state.queue.length||1)+'%';
}
let active='';
function navigate(){
  let hash=location.hash||'#/';
  if(state.dirty&&active!==hash&&!confirm('当前草稿未保存，确定离开吗？')){history.replaceState(null,'',active);return}
  let [route,id,slug]=hash.slice(2).split('/');
  if(state.exam){
    const allowed=state.exam.settled?(route==='exam'&&!id):(route==='q'&&state.exam.ids.includes(id))||(route==='exam'&&!id);
    if(!allowed){
      const fallback=state.exam.settled?'#/exam':qURL(firstExamQuestion());
      showToast(state.exam.settled?'请先保存或导出本次考试成绩':'考试进行中，交卷后可查看其他页面与笔记');
      hash=fallback;history.replaceState(null,'',hash);
      [route,id,slug]=hash.slice(2).split('/');
    }
  }
  state.page?.abort();state.page=new AbortController();state.closeCommands?.();
  state.dirty=false;state.current=null;state.shortcut=null;state.diagnostic='';active=hash;resetRail();
  document.body.classList.toggle('workbench',route==='q');document.body.classList.remove('coding');
  document.title=(destinations.find(([path])=>path.split('/')[0]===route)?.[1]||'做题')+' · Python 练习站';
  if(route==='q'&&Object.hasOwn(state.byId,id))question(state.byId[id]);
  else if(['chapter','wrong','source'].includes(route))listView(route,id);
  else if(route==='exam'){
    examView(id);
    if(!state.exam&&id==='lab'&&slug==='start'){history.replaceState(null,'','#/exam/lab');$('#lab').click()}
  }else if(route==='notes'){
    try{notesView(decodeURIComponent(id||''),decodeURIComponent(slug||''))}catch{location.hash='#/notes'}
  }else if(route==='stats')stats();else if(route==='settings')settings();else if(route==='plan')plan();else dashboard();
  serviceStatus();sidebar();progress();window.scrollTo(0,0);
}
async function loadData(name){
  const r=await fetch('../data/'+name+'.json');if(!r.ok)throw Error(`题库读取失败 ${r.status}`);return r.json();
}
async function init(){
  const [bank,catalog]=window.PY_OFFLINE||await Promise.all([loadData('questions'),loadData('catalog'),detectService()]);
  Object.assign(state,catalog,{bank,byId:Object.fromEntries(bank.map(q=>[q.id,q]))});
  sanitizeState();
  initChrome();serviceStatus();countNotes();
  window.onhashchange=navigate;
  window.onbeforeunload=ev=>{if(state.dirty){ev.preventDefault();ev.returnValue=true}};
  window.addEventListener('studychange',()=>{serviceStatus();sidebar();progress();refreshDirectory()});
  window.addEventListener('serviceoffline',()=>{serviceStatus();sidebar();offlineTools()});
  window.addEventListener('reconnect',()=>{serviceStatus();countNotes();navigate()});
  examTick();setInterval(examTick,1000);navigate();
}
init().catch(err=>main.textContent='启动失败 · '+err.message);
