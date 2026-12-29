export const $ = (selector, root=document) => root.querySelector(selector);
export const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
export const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
let toastTimer;
export function showToast(message){
  const t=$('#toast'); t.textContent=message; t.hidden=false;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.hidden=true,3000);
}
export function openImageLightbox(src,alt){
  const el=document.createElement('dialog');
  el.innerHTML=`<img referrerpolicy="origin" src="${esc(src)}" alt="${esc(alt)}">`;
  document.body.append(el);el.showModal();el.onclick=()=>el.close();el.onclose=()=>el.remove();
  return ()=>el.close();
}
export function load(key,fallback){try{return JSON.parse(localStorage.getItem('pystudy:'+key))??fallback}catch{return fallback}}
export function save(key,value){try{localStorage.setItem('pystudy:'+key,JSON.stringify(value));return true}catch{showToast('浏览器存储不可用，请手动备份草稿');return false}}
export const types={TRUE_OR_FALSE:'判断',MULTIPLE_CHOICE:'单选',FILL_IN_THE_BLANK:'填空',FILL_IN_THE_BLANK_FOR_PROGRAMMING:'程序填空',CODE_COMPLETION:'函数',PROGRAMMING:'编程'};
export const coding=q=>!!q.testCases;
export const dayKey=d=>`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
export const pct=(n,d)=>d?Math.round(n/d*100)+'%':'—';
export const meter=(n,d)=>`<progress value="${n}" max="${d||1}"></progress>`;
export const btn=(s,id='',cls='')=>`<button id="${id}" class="${cls}">${s}</button>`;
export const noteURL=(file,slug='')=>`#/notes/${encodeURIComponent(file)}/${encodeURIComponent(slug)}`;
export const qURL=id=>`#/q/${id}`;
export const LOCAL_BASE='http://127.0.0.1:8767';
export const offlineMessage='未检测到本机服务：在电脑运行 .\\scripts\\start.ps1（或开机自启）后刷新即可启用真机判题、本地笔记与 AI 助教。';
export const state={records:load('records',{}),history:load('history',[]),days:load('days',{}),exam:load('exam',null),queue:load('queue',[]),back:load('back','#/'),online:false,apiBase:''};
export function markOffline(){state.online=false;state.apiBase='';window.dispatchEvent(new Event('serviceoffline'))}
export async function detectService(){
  state.online=false;state.apiBase='';
  if(!['http:','https:'].includes(location.protocol))return;
  const base=[LOCAL_BASE,'http://localhost:8767'].includes(location.origin)?'':LOCAL_BASE;
  const probe=new AbortController(),timer=setTimeout(()=>probe.abort(),1500);
  try{
    const r=await fetch(base+'/api/status',{mode:'cors',signal:probe.signal,redirect:'error'});
    if(r.ok&&(await r.json()).service==='py-exercises'){
      state.apiBase=base;state.online=true
    }
  }catch{/* 本机服务不可用时继续使用静态题库。 */}
  finally{clearTimeout(timer)}
}
export function apiURL(path){
  if(!state.online)throw Error(offlineMessage);
  return state.apiBase+path
}
export const rec=q=>state.records[q.id]??{};
export const label=q=>coding(q)?q.title:q.description.replace(/```[\s\S]*?```|[`\n]/g,'').trim().slice(0,64)||q.title;
export const correct=(q,a)=>JSON.stringify(q.answer)===JSON.stringify(a);
export const dot=q=>`<i class="dot ${rec(q).last===false?'bad':rec(q).last?'good':''}"></i>`;
export function queue(list,back){state.queue=list.map(q=>q.id);state.back=back;save('queue',state.queue);save('back',back)}
export const autoStarWrong=()=>ui.autoStarWrong!==false;
export function record(q,ok,manual=false){
  const r=rec(q);r.last=ok; r.attempts=(r.attempts||0)+1;r.right=(r.right||0)+Number(ok);
  const autoStarred=!ok&&autoStarWrong()&&r.star===undefined;
  if(autoStarred)r.star=true;
  if(coding(q)&&ok&&!manual)r.ac=true;
  if(!manual){r.graded=(r.graded||0)+1;r.passed=(r.passed||0)+Number(ok)}
  state.records[q.id]=r;save('records',state.records);
  const day=dayKey(new Date());state.days[day]=(state.days[day]||0)+1;save('days',state.days);progressChanged();
  return autoStarred
}
export async function api(url,body){
  let r;
  try{
    r=await fetch(apiURL(url),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  }catch(err){
    if(err instanceof TypeError){markOffline();throw Error(offlineMessage)}
    throw err
  }
  if(!(r.headers.get('Content-Type')||'').includes('application/json')){markOffline();throw Error(offlineMessage)}
  const data=await r.json();if(!r.ok)throw Error(data.error||`请求失败 ${r.status}`);return data
}
export function highlight(code){
  const tokens=/(#[^\n]*|(?:[frbu]{0,2})(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(?:if|else|elif|def|class|while|for|try|in|except|with|as|from|import|break|pass|continue|return|and|or|not|is|global|lambda|True|False|None|yield|finally|raise)\b|\b(?:print|input|range|int|list|dict|str|float|sum|len|map|set|tuple|zip|sorted|enumerate|open)\b|\b\d+(?:\.\d+)?\b)/g;
  return code.split(tokens).map((s,i)=>i%2?`<span class="${s[0]==='#'?'comment':/['"]/.test(s)?'string':/^\d/.test(s)?'number':/^(print|input|range|int|list|dict|str|float|sum|len|map|set|tuple|zip|sorted|enumerate|open)$/.test(s)?'fn':'kw'}">${esc(s)}</span>`:esc(s)).join('')
}
export function decorate(root=document.querySelector('main')){
  $$('pre code:not([data-done])',root).forEach(el=>{el.innerHTML=highlight(el.textContent);el.dataset.done='1'});
  if(window.renderMathInElement)window.renderMathInElement(root,{throwOnError:false,delimiters:[{left:'$$',right:'$$',display:false},{left:'$',right:'$',display:false},{left:'\\(',right:'\\)',display:false},{left:'\\[',right:'\\]',display:true}]})
}

export function isPlainObject(v){return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype}
const rawUi=load('ui',{});
export const ui=isPlainObject(rawUi)?rawUi:{};
export function validAnswerFor(q,v){
  if(!q)return false;
  if(coding(q))return typeof v==='boolean';
  if(q.blanksCount)return Array.isArray(v)&&v.length===q.blanksCount&&v.every(s=>typeof s==='string');
  if(q.type==='TRUE_OR_FALSE')return v==='TRUE'||v==='FALSE';
  return typeof v==='string'&&v.length===1&&v>='A'&&v<String.fromCharCode(65+(q.choices?.length||0));
}
export function validateStudyData(data,byId){
  const validId=id=>typeof id==='string'&&Object.hasOwn(byId,id);
  const natural=n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
  const checkMap=(m,fn)=>isPlainObject(m)&&Object.entries(m).every(([k,v])=>validId(k)&&fn(v));
  const validDetail=d=>isPlainObject(d)&&validId(d.id)&&typeof d.ok==='boolean'&&(d.value===undefined||validAnswerFor(byId[d.id],d.value))&&(d.code===undefined||typeof d.code==='string');
  const validScore=e=>isPlainObject(e)&&typeof e.name==='string'&&e.name.trim().length>0&&natural(e.date)&&natural(e.score)&&natural(e.total)&&e.total>0&&e.score<=e.total&&Array.isArray(e.details)&&e.details.length>0&&e.details.every(validDetail)&&new Set(e.details.map(d=>d.id)).size===e.details.length;
  const validExam=e=>{
    if(e===null)return true;
    if(!isPlainObject(e)||typeof e.name!=='string'||!e.name.trim()||!natural(e.end)||!natural(e.points)||e.points<=0)return false;
    if(!Array.isArray(e.ids)||!e.ids.length||!e.ids.every(validId))return false;
    const idSet=new Set(e.ids);
    if(idSet.size!==e.ids.length)return false;
    if(!isPlainObject(e.answers)||!Object.entries(e.answers).every(([k,v])=>idSet.has(k)&&validAnswerFor(byId[k],v)))return false;
    if(!isPlainObject(e.drafts)||!Object.entries(e.drafts).every(([k,v])=>idSet.has(k)&&typeof v==='string'))return false;
    if(e.settled!==undefined&&!validScore(e.settled))return false;
    if(e.recorded!==undefined&&typeof e.recorded!=='boolean')return false;
    return true;
  };
  const validUi=u=>isPlainObject(u)&&Object.entries(u).every(([k,v])=>{
    if(k==='width')return typeof v==='number'&&Number.isFinite(v)&&v>=280&&v<=560;
    if(k==='font')return v===0||v===1||v===2;
    if(['collapsed','focus','folded','autoStarWrong'].includes(k))return typeof v==='boolean';
    return false;
  });
  const validLearned=m=>isPlainObject(m)&&Object.entries(m).every(([k,v])=>/^[1-8]$/.test(k)&&typeof v==='boolean');
  const validRecords=m=>checkMap(m,r=>isPlainObject(r)&&Object.entries(r).every(([k,v])=>['star','last','ac'].includes(k)?typeof v==='boolean':['attempts','right','graded','passed'].includes(k)&&natural(v)));
  const validDays=m=>isPlainObject(m)&&Object.entries(m).every(([k,v])=>/^\d{4}-\d{1,2}-\d{1,2}$/.test(k)&&natural(v));
  const validators={records:validRecords,days:validDays,history:a=>Array.isArray(a)&&a.every(validScore),exam:validExam,queue:a=>Array.isArray(a)&&a.every(validId),back:v=>typeof v==='string'&&v.startsWith('#/'),last:validId,theme:v=>['light','dark','system'].includes(v),dailyGoal:v=>natural(v)&&v>=1&&v<=999,ui:validUi,learned:validLearned};
  if(!isPlainObject(data)||!Object.keys(data).length)throw Error('备份为空');
  for(const [key,value] of Object.entries(data)){
    if(!key.startsWith('pystudy:'))throw Error('备份包含非法键');
    const k=key.slice(8);
    const valid=Object.hasOwn(validators,k)?validators[k](value):k.startsWith('draft:')?validId(k.slice(6))&&typeof value==='string':k.startsWith('filter#/')&&isPlainObject(value)&&Object.values(value).every(v=>typeof v==='string');
    if(!valid)throw Error('备份格式或字段无效');
  }
}
export function sanitizeState(){
  const byId=state.byId||{};
  const cleanUi={};
  if(isPlainObject(ui)){
    if(typeof ui.width==='number'&&Number.isFinite(ui.width)&&ui.width>=280&&ui.width<=560)cleanUi.width=Math.round(ui.width);
    if(ui.font===0||ui.font===1||ui.font===2)cleanUi.font=ui.font;
    for(const k of ['collapsed','focus','folded','autoStarWrong'])if(typeof ui[k]==='boolean')cleanUi[k]=ui[k];
  }
  for(const k of Object.keys(ui))delete ui[k];
  Object.assign(ui,cleanUi);
  const cleanRecords={};
  if(isPlainObject(state.records)){
    for(const [id,r] of Object.entries(state.records)){
      if(!Object.hasOwn(byId,id)||!isPlainObject(r))continue;
      const item={};
      for(const k of ['star','last','ac'])if(typeof r[k]==='boolean')item[k]=r[k];
      for(const k of ['attempts','right','graded','passed'])if(typeof r[k]==='number'&&Number.isSafeInteger(r[k])&&r[k]>=0)item[k]=r[k];
      cleanRecords[id]=item;
    }
  }
  state.records=cleanRecords;
  const cleanDays={};
  if(isPlainObject(state.days)){
    for(const [d,n] of Object.entries(state.days))if(/^\d{4}-\d{1,2}-\d{1,2}$/.test(d)&&typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)cleanDays[d]=n;
  }
  state.days=cleanDays;
  state.history=Array.isArray(state.history)?state.history.filter(item=>{try{validateStudyData({'pystudy:history':[item]},byId);return true}catch{return false}}):[];
  if(state.exam!==null){
    try{validateStudyData({'pystudy:exam':state.exam},byId)}catch{state.exam=null}
  }
  state.queue=Array.isArray(state.queue)?state.queue.filter(id=>typeof id==='string'&&Object.hasOwn(byId,id)):[];
  if(typeof state.back!=='string'||!state.back.startsWith('#/'))state.back='#/';
}
export function preference(name,value){const prev=ui[name];ui[name]=value;if(save('ui',ui))return true;if(prev===undefined)delete ui[name];else ui[name]=prev;return false}
export const chapterQuestions=id=>state.bank.filter(q=>q.chapterId===id);
export const numberLabel=n=>String(n).padStart(2,'0');
export const searchText=q=>[q.title,q.description,q.key,types[q.type],...q.tags,...q.sources].join(' ').toLowerCase();
export const progressChanged=()=>window.dispatchEvent(new Event('studychange'));
const glyphPaths={
  side:'M4 3h16q1 0 1 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 1-2M9 3v18',rail:'M4 3h16q1 0 1 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 1-2M15 3v18',menu:'M3 6h18M3 12h18M3 18h18',
  search:'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',focus:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01',
  moon:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',system:'M3 4h18v13H3zM9 21h6m-3 0v-4',
  home:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',plan:'M5 21V4m0 1q4-4 8-1t7 0v10q-3 3-7 0t-8 1',notes:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  exam:'M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0M10 2h4m-2 4V2m6 6 2-2m-8 8 3-4',stats:'M4 20v-8m7 8V4m7 16V8M2 21h20',history:'M3 5v5h5M3 10a9 9 0 1 1 1 7m8-10v6l3 2',wrong:'M3 4h18v16H3zM9 9l6 6M9 15l6-6',
  star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',source:'M3 5h7l2 3h9v12H3zM3 11h18',settings:'M4 6h4m4 0h8M4 12h10m4 0h2M4 18h4m4 0h8M8 4v4h4V4zM14 10v4h4v-4zM8 16v4h4v-4z',
  bolt:'M14 2 4 14h7l-1 8 10-12h-7z',code:'m7 6-6 6 6 6m10-12 6 6-6 6m-4-15-3 18',check:'m4 12 5 5L20 6',ai:'M10 3q1 9 9 10-8 1-9 9-1-8-8-9 8-1 8-10M19 2v6m-3-3h6',list:'M3 5h1M3 12h1M3 19h1M8 5h13M8 12h13M8 19h13'
};
export const icon=name=>`<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphPaths[name]}"></path></svg>`;
