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
export function markOffline(){state.online=false;state.apiBase=''}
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
export function record(q,ok,manual=false){
  const r=rec(q);r.last=ok; r.attempts=(r.attempts||0)+1;r.right=(r.right||0)+Number(ok);
  if(coding(q)&&ok&&!manual)r.ac=true;
  if(!manual){r.graded=(r.graded||0)+1;r.passed=(r.passed||0)+Number(ok)}
  state.records[q.id]=r;save('records',state.records);
  const day=dayKey(new Date());state.days[day]=(state.days[day]||0)+1;save('days',state.days)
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
