import {$,$$,state,esc,btn,decorate,qURL,showToast,save,record,rec,correct,coding,types,queue,progressChanged} from './core.js';
import {renderObsidianMarkdown} from './markdown.js';
import {inExam,saveExam,examOpen,examTick} from './exam.js';
import {codeView,diff} from './editor.js';
import {drawer,mountQuestion} from './tools.js';

function theory(q,historyCard){
  const e=inExam(q)?state.exam:null;
  const options=q.type==='TRUE_OR_FALSE'?['正确','错误']:q.choices;
  const keys=q.type==='TRUE_OR_FALSE'?['TRUE','FALSE']:options.map((_,i)=>String.fromCharCode(65+i));
  const pool=Object.entries(q.blankChoices||{});
  const stem=pool.length?q.description.split(/可在下面[八九\d]+个/)[0]:q.description;
  const md=s=>renderObsidianMarkdown(s.replaceAll('\\*','*').replaceAll('\\[','[').replaceAll('\\]',']')).html;
  const renderOpt=s=>s.includes('```')?`<pre><code>${esc(s.trim().replace(/^```[^\n]*\n/,'').replace(/\n```$/,''))}</code></pre>`:s.startsWith('$')?md(s):`<span class="optionText">${esc(s.trim().replace(/^`|`$/g,''))}</span>`;
  $('#body').innerHTML=`<article class="panel theory"><div class="row tags"><span class="chip">${types[q.type]}</span>${e?'':q.tags.map(t=>`<span class="violet">${esc(t)}</span>`).join('')}</div><div class="stem">${md(stem)}</div>
  ${options.length?`<div class="options">${options.map((s,i)=>`<button class="option" data-index="${i}"><b>${keys[i][0]}</b><div>${renderOpt(s)}</div></button>`).join('')}</div>`:
  `<div class="pool">${pool.map(([k,v])=>`<button data-letter="${k}"><b>${k}</b> <code>${esc(v)}</code></button>`).join('')}</div>
  <div class="fields">${Array.from({length:q.blanksCount},(_,i)=>`<label>第 ${i+1} 空<input autocomplete="off" spellcheck="false" ${pool.length?'maxlength="1"':''} class="blank" data-index="${i}"></label>`).join('')}</div>`}
  <div class="row">${btn(e?'保存作答':'提交答案','submit','primary')}<small id="hint">${options.length?(q.choices.length?'按字母选择，右键排除':'按 T 或 F 选择'):'保留空格，按原样填写'}</small></div><div id="feedback" aria-live="polite"></div>${historyCard}</article>`;
  const fields=$$('.blank'),buttons=$$('.option');let focus=0,answer=e?.answers[q.id]??(q.blanksCount?fields.map(()=>''):'');
  if(e&&e.answers[q.id]!==undefined)$('#hint').textContent='已保存，可修改';
  const refresh=()=>buttons.forEach((b,i)=>{b.classList.toggle('active',keys[i]===answer);b.setAttribute('aria-pressed',String(keys[i]===answer))});
  const changed=()=>{
    $('#feedback').replaceChildren();$('#submit').disabled=false;buttons.forEach(b=>b.classList.remove('yes','no'));
    if(e){
      if(!examOpen(e)){showToast('考试已截止，正在自动交卷');examTick();return false}
      const complete=Array.isArray(answer)?answer.every(Boolean):answer;
      if(complete)e.answers[q.id]=answer;else delete e.answers[q.id];
      saveExam();$('#hint').textContent=complete?'已保存，可修改':'请填写所有空位';
    }
    return true;
  };
  refresh();
  buttons.forEach((b,i)=>{
    b.onclick=()=>{b.classList.remove('excluded');answer=keys[i];refresh();changed()};
    b.oncontextmenu=ev=>{ev.preventDefault();if(keys[i]===answer){answer='';refresh();changed()}b.classList.toggle('excluded')}
  });
  fields.forEach((el,i)=>{
    el.value=answer[i]||'';el.onfocus=()=>focus=i;
    el.oninput=()=>{if(pool.length)el.value=el.value.toUpperCase();answer=fields.map(f=>f.value);changed()};
    el.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing){ev.preventDefault();if($('#submit').disabled)$('#next').click();else if(fields[i+1])fields[i+1].focus();else $('#submit').click()}}
  });
  $$('[data-letter]').forEach(b=>b.onclick=()=>{const el=fields[focus];el.value=b.dataset.letter;el.oninput();fields[Math.min(focus+1,fields.length-1)].focus()});
  state.shortcut=key=>{
    if(key==='ENTER')return $($('#submit').disabled?'#next':'#submit').click();
    const option=buttons[/^[1-4]$/.test(key)?+key-1:keys.findIndex(k=>k[0]===key)];
    if(option){option.focus();option.click()}
  };
  $('#submit').onclick=()=>{
    if(!answer||Array.isArray(answer)&&!answer.every(Boolean))return showToast('请先完成作答');
    if(e){
      if(!changed())return;
      if(state.queue.at(-1)===q.id)return showToast('作答已保存，可从顶栏交卷');
      return $('#next').click();
    }
    const ok=correct(q,answer),autoStarred=record(q,ok);$('#submit').disabled=true;$('#flag').textContent=ok?'已掌握':'待重练';
    buttons.forEach((b,i)=>b.classList.add(keys[i]===q.answer?'yes':keys[i]===answer?'no':'plain'));
    const differences=Array.isArray(answer)?q.answer.map((a,i)=>a===answer[i]?'':`<h4>第 ${i+1} 空</h4>${diff(a,answer[i])}<small>${a.trim()===answer[i].trim()?'检查首尾空格':Number(a)===Number(answer[i])?'数值相同，请检查类型与小数位':'请逐字符核对，包括空格与引号'}</small>`).join(''):'';
    $('#feedback').innerHTML=`<div class="explain"><b class="${ok?'right':'wrong'}">${ok?'回答正确':autoStarred?'再想一想 · 已自动收藏':'再想一想'}</b>　参考答案 <code>${esc(Array.isArray(q.answer)?q.answer.join(' ｜ '):q.answer)}</code><p>${esc(q.explanation)}</p>${differences}${q.examNotice?`<div class="examNotice"><b>浙大 26–27 口径提醒</b>　${esc(q.examNotice)}</div>`:''}</div>`;
    $('#feedback').scrollIntoView({block:'nearest'})
  }
}
export function question(original){
  const e=inExam(original)?state.exam:null;
  if(e){state.queue=e.ids;state.back='#/exam'}
  else if(!state.queue.includes(original.id))queue(state.bank.filter(p=>p.chapterId===original.chapterId),'#/chapter/'+original.chapterId);
  const source=state.sources.find(s=>state.back===`#/source/${s.id}`);
  const alt=source?.entries.find(en=>en.id===original.id)?.description;
  const q=alt?{...original,description:alt}:original;
  state.current=q;state.shortcut=null;save('last',q.id);
  document.body.classList.toggle('coding',coding(q));
  const i=state.queue.indexOf(q.id),r=rec(q);
  const subtitle=state.back.startsWith('#/chapter/')?`${types[q.type]} · 第 ${q.chapterId} 章 ${state.chapters[q.chapterId-1].name}`:`${types[q.type]} · ${q.sources.join('、')}`;
  const hist=e||!q.history?'':`<details class="review"><summary>${esc(q.history.source)} · ${q.userHistoryWrong?`扣 ${q.history.lostPoints} 分`:'曾错后满分'} · ${q.history.failedAttempts} 次未通过</summary>${q.userHistoryWrong?`<p>当时的作答</p><pre>${esc([q.history.wrongAnswer].flat().join(' ｜ '))}</pre><p>${esc(q.history.reason)}</p>`:'已在 PTA 拿到满分，可再独立完成一次。'}</details>`;
  $('main').innerHTML=`<div class="between questionHead"><div class="row"><a href="${esc(state.back)}">← 返回</a><small>${i+1} / ${state.queue.length}　${esc(subtitle)}</small><span id="flag">${e?'':r.last===true?'已掌握':r.last===false?'待重练':''}</span></div><div class="row">${btn(r.star?'★ 已收藏':'☆ 收藏','star')}${btn('目录','directory')}${e?'':btn('笔记','note')+btn('AI 助教','ai')}</div></div>
  <div id="body"></div><div class="between pager">${i>0?`<a id="prev" class="button" href="${qURL(state.queue[i-1])}">← 上一题</a>`:'<button disabled>← 上一题</button>'}
    <label>第 <select id="jump" aria-label="题号跳转">${state.queue.map((id,j)=>`<option value="${id}" ${j===i?'selected':''}>${j+1}</option>`).join('')}</select> / ${state.queue.length} 题</label>
    ${i+1<state.queue.length?`<a id="next" class="button primary" href="${qURL(state.queue[i+1])}">下一题 →</a>`:`<a id="next" class="button" href="${esc(state.back)}">${e?'返回考试':'返回列表'}</a>`}</div>`;
  $('#jump').onchange=ev=>location.hash=qURL(ev.target.value);
  const syncStar=()=>{const b=$('#star');if(b)b.textContent=rec(q).star?'★ 已收藏':'☆ 收藏'};
  $('#star').onclick=()=>{const value=rec(q);value.star=!value.star;state.records[q.id]=value;save('records',state.records);syncStar();progressChanged()};
  window.addEventListener('studychange',syncStar,{signal:state.page.signal});
  ['directory','note','ai'].forEach((id,tab)=>{if($('#'+id))$('#'+id).onclick=()=>drawer(q,tab)});
  if(coding(q))codeView(q,hist);else theory(q,hist);
  decorate();mountQuestion(q)
}
