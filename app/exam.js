import {$,$$,esc,types,coding,qURL,btn,label,showToast,queue,state,correct,record,save,offlineMessage} from './core.js';

function shuffle(items){
  const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a
}
export function paper(kind,bank){
  if(kind==='lab')return ['basic','sequence','mapping'].map(group=>shuffle(bank.filter(q=>q.examGroup===group))[0]);
  const left=Object.fromEntries(Object.keys(types).slice(0,4).map((k,i)=>[k,[12,15,6,2][i]]));
  const chosen=[];
  // Reserve one True/False or single choice per chapter before filling remaining slots.
  for(let chapter=1;chapter<=8;chapter++){
    const q=shuffle(bank.filter(q=>q.chapterId===chapter&&!coding(q)&&!q.blanksCount))[0];
    chosen.push(q);left[q.type]--
  }
  for(const [type,count] of Object.entries(left))chosen.push(...shuffle(bank.filter(q=>q.type===type&&!chosen.includes(q))).slice(0,count));
  return chosen.sort((a,b)=>Object.keys(types).indexOf(a.type)-Object.keys(types).indexOf(b.type))
}
export const inExam=q=>state.exam?.ids.includes(q.id);
export function saveExam(){save('exam',state.exam);examTick()}
export function examTick(){
  const e=state.exam,bar=$('#examBar');if(!e){bar.replaceChildren();return}
  const time=Math.ceil((e.end-Date.now())/1000);
  if(time<=0){finishExam();return}
  if(!$('#clock')){
    bar.innerHTML=`<div class="row"><b>${esc(e.name)}</b><a id="resume"></a><strong id="clock"></strong>${btn('交卷','finish')}</div>`;
    $('#finish').onclick=()=>{if(confirm('确认交卷？未提交的程序和未答题计为零分。'))finishExam()}
  }
  $('#clock').textContent=`${Math.floor(time/60)}:${String(time%60).padStart(2,'0')}`;
  const pending=e.ids.filter(id=>!(id in e.answers));
  $('#resume').textContent=`已答 ${e.ids.length-pending.length} / ${e.ids.length}`;$('#resume').href=qURL(pending[0]||e.ids[0]);
}
function finishExam(){
  const e=state.exam;if(!e)return;
  const details=e.ids.map(id=>{
    const q=state.byId[id],value=e.answers[id],ok=coding(q)?value===true:correct(q,value);
    if(!coding(q)&&value!==undefined)record(q,ok);
    return {id,ok,value}
  });
  state.history.unshift({name:e.name,date:Date.now(),score:details.filter(v=>v.ok).length*e.points,total:e.ids.length*e.points,details});
  state.exam=null;save('history',state.history);saveExam();state.dirty=false;
  queue(e.ids.map(id=>state.byId[id]),'#/stats');
  if(location.hash==='#/exam/result')examView('result');else location.hash='#/exam/result'
}
export function resultView(item){
  return `<section class="panel"><div class="between"><h2>${esc(item.name)} · ${new Date(item.date).toLocaleDateString()}</h2><strong>${item.score} / ${item.total} 分</strong></div>${item.details.map((v,i)=>{
    const q=state.byId[v.id];return `<a class="entry" href="${qURL(v.id)}"><b class="${v.ok?'right':'wrong'}">${i+1} ${v.ok?'✓':'×'}</b><span>${esc(label(q))}${coding(q)?'':`<small>作答 ${esc(v.value??'未作答')}　答案 ${esc(q.answer)}</small>`}</span><span>复盘 ›</span></a>`
  }).join('')}</section>`
}
export function examView(mode){
  const main=$('main');
  if(mode==='result'&&state.history.length){main.innerHTML='<h1>本次成绩</h1>'+resultView(state.history[0]);return}
  const options=(a)=>a.map(([id,text])=>`<option value="${id}">${esc(text)}</option>`).join('');
  main.innerHTML=`<h1>模拟考试</h1><div class="grid two">${[['lab','周四阶段测四 · 实验模拟','50 分钟 · 3 题 · 30 分','基础求和、字符串或列表、字典或排序各一题。按每题 10 分计，提交通过全部测试点得分。'],['theory','期末理论仿真','70 分钟 · 35 题 · 70 分','覆盖八章，含 12 判断、15 单选、6 填空和 2 程序填空。每题 2 分，交卷后查看答案。']].map(([id,name,meta,body])=>`<section class="panel ${id===mode?'focus':''}"><small>${meta}</small><h2>${name}</h2><p>${body}</p>${btn('开始考试',id,'primary')}</section>`).join('')}</div>
  <section class="panel"><h2>自定义组卷</h2><div class="grid two"><fieldset><legend>章节</legend>${state.chapters.map(c=>`<label><input type="checkbox" name="ch" checked value="${c.id}"> 第 ${c.id} 章</label>`).join('')}</fieldset><fieldset><legend>题型</legend>${Object.entries(types).map(([t,n])=>`<label><input type="checkbox" name="kind" value="${t}" checked> ${n}</label>`).join('')}</fieldset></div><div class="row"><select id="from"><option value="">全部来源</option>${options(state.sources.map(s=>[s.id,s.name]))}</select><label>题量 <input id="count" value="10" type="number" min="1" max="383"></label><label>分钟 <input id="minutes" value="30" type="number" min="1" max="300"></label>${btn('随机组卷','custom')}</div><p id="notice"></p></section>`;
  function start(kind){
    if(state.exam)return showToast('请先完成进行中的考试');
    let items,minutes,name;
    if(kind==='custom'){
      const n=$('#count').valueAsNumber;minutes=$('#minutes').valueAsNumber;name='自定义组卷';
      if(!$('#count').checkValidity()||!$('#minutes').checkValidity()||!n||!minutes)return showToast('请输入有效的题量和时长');
      const selected=name=>$$(`input[name=${name}]:checked`).map(el=>el.value);
      const ch=selected('ch'),ts=selected('kind'),src=state.sources.find(s=>s.id===$('#from').value);
      const pool=state.bank.filter(q=>ch.includes(String(q.chapterId))&&ts.includes(q.type)&&(!src||src.entries.some(e=>e.id===q.id)));
      if(pool.length<n){$('#notice').textContent=`符合条件的只有 ${pool.length} 道题，请调整筛选或题量。`;return}
      items=shuffle(pool).slice(0,n)
    }else{items=paper(kind,state.bank);minutes=kind==='lab'?50:70;name=kind==='lab'?'阶段测四实验':'期末理论'}
    if(!state.online&&items.some(coding))return showToast(offlineMessage);
    state.exam={name,ids:items.map(q=>q.id),points:kind==='lab'?10:2,end:Date.now()+minutes*60000,answers:{},drafts:{}};
    saveExam();queue(items,'#/exam');location.hash=qURL(items[0].id)
  }
  for(const id of ['lab','theory','custom'])$('#'+id).onclick=()=>start(id)
}
