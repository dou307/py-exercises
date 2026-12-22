import {$,$$,esc,state,rec,record,load,save,api,btn,showToast,decorate,offlineMessage} from './core.js';
import {inExam,saveExam} from './exam.js';
import {renderObsidianMarkdown} from './markdown.js';

export function diff(a,b){
  const norm=s=>s.replaceAll('\r\n','\n').replace(/\n$/,'');
  a=norm(a);b=norm(b);
  let left=0,end=0;
  while(left<a.length && a[left]===b[left])left++;
  while(end<Math.min(a.length,b.length)-left&&a.at(-end-1)===b.at(-end-1))end++;
  const visible=s=>esc(s).replaceAll(' ','·').replaceAll('\t','⇥').replaceAll('\n','↵\n');
  const part=s=>visible(s.slice(0,left))+(a===b?'':`<mark>${visible(s.slice(left,s.length-end))||'∅'}</mark>`)+visible(s.slice(s.length-end));
  return `<div class="grid two"><div><small>期望</small><pre>${part(a)}</pre></div><div><small>实际</small><pre>${part(b)}</pre></div></div>`
}
function report(r){
  const warnings=r.warnings.map(t=>`<p class="warn">${esc(t)}</p>`).join('');
  if(!r.results)return `<b class="${r.ok?'right':'wrong'}">${r.status} · ${r.elapsedMs} ms</b>${warnings}<pre>${esc(r.stdout)||'（无标准输出）'}</pre>${r.stderr?`<pre class="wrong">${esc(r.stderr)}</pre>`:''}`;
  return `<h3 class="${r.verdict==='AC'?'right':'wrong'}">${r.verdict}　${r.passed} / ${r.total} 通过</h3>${warnings}`+r.results.map(t=>`<details ${t.status!=='AC'?'open':''}><summary><b class="${t.status==='AC'?'right':'wrong'}">${t.status}</b>　${esc(t.name)} · ${t.elapsedMs} ms</summary><small>输入</small><pre>${esc(t.input)}</pre>${diff(t.expected,t.actual)}${t.diffHint?`<pre class="warn">${esc(t.diffHint)}</pre>`:''}</details>`).join('')
}
function editKey(event){
  if(event.isComposing)return;
  const box=event.target,{selectionStart:a,selectionEnd:b,value:s}=box;
  const start=s.lastIndexOf('\n',a-1)+1;
  if(event.ctrlKey&&event.key==='Enter'){event.preventDefault();$(event.shiftKey?'#judge':'#run')?.click();return}
  if(event.key==='Enter'){
    const line=s.slice(start,a);
    box.setRangeText('\n'+line.match(/^ */)[0]+(/:\s*(#.*)?$/.test(line)?'    ':''),a,b,'end')
  }else if(event.key==='Tab'){
    if(a===b&&!event.shiftKey)box.setRangeText('    ',a,b,'end');
    else{
      const lineEnd=s.indexOf('\n',Math.max(b-1,a)),stop=lineEnd<0?s.length:lineEnd;
      const block=s.slice(start,stop),changed=event.shiftKey?block.replace(/^ {1,4}/gm,''):block.replace(/^/gm,'    ');
      box.setRangeText(changed,start,stop,'select');
      if(a===b)box.setSelectionRange(Math.max(start,a+changed.length-block.length),Math.max(start,a+changed.length-block.length))
    }
  }else return;
  event.preventDefault();box.dispatchEvent(new Event('input'))
}
export function codeView(q,historyCard){
  const e=inExam(q)?state.exam:null, key='draft:'+q.id,initial=q.starterCode||'';
  const samples=q.testCases.filter(c=>c.source==='sample');
  const desc=q.description.split(/(?:###\s*)?裁判测试程序样例|(?:###\s*)?输入样例|```\s*in\s*\n/)[0].replaceAll('\\*','*').replaceAll('&times;','×');
  const bonus=q.key==='13.0'?q.description.split('### 输出格式')[1].split('```')[0]:'';
  const stripSample=desc.replace(/\n+在这里给出一组输入。例如：\s*$/,'');
  $('#body').innerHTML=`<div class="ide"><article class="panel statement"><h1>${esc(q.title)}</h1>${renderObsidianMarkdown(stripSample+(bonus?'\n### 输出格式\n'+bonus:'')).html}
    ${q.judgeTemplate?`<details><summary>裁判测试程序</summary><pre><code>${esc(q.judgeTemplate)}</code></pre></details>`:''}
    ${samples.map((s,i)=>`<div class="sample"><div class="between"><b>${esc(s.name)}</b><div class="row"><button data-fill="${i}">填入自测</button><button data-copy="${i}">复制样例输出</button></div></div><small>输入</small><pre>${esc(s.input)||'（无输入）'}</pre><small>输出</small><pre>${esc(s.expectedOutput)}</pre></div>`).join('')}
    ${!e&&q.referenceSolution?`<details><summary>参考解法与思路要点</summary>${q.explanation?`<p>${esc(q.explanation)}</p>`:''}${renderObsidianMarkdown('```python\n'+q.referenceSolution+'\n```').html}</details>`:''}${historyCard}</article>
    <section class="panel editor"><div class="between"><b>Python 3 ${q.judgeTemplate?'· 仅提交函数定义':''}</b><div class="row"><small id="draftStatus"></small>${btn('重置模板','reset')}</div></div>
    <div class="codebox"><pre id="lines" aria-hidden="true"></pre><textarea id="code" spellcheck="false" wrap="off" autocapitalize="off" aria-label="Python 代码" placeholder="# 在这里编写代码"></textarea></div>
    <label for="stdin">自定义输入</label><textarea id="stdin" spellcheck="false" rows="3"></textarea>
    <div class="row" id="actions"></div>${state.online?'<small>代码将以本机用户权限执行，只运行可信代码。</small>':''}
    <details><summary>判题规则</summary><p>每个测试点限时 3 秒，输出上限 64 KiB。仅容许末尾单个换行差异，空格、大小写和小数位均须一致。差异中的 · 表示空格，∅ 表示缺失。</p><p>本地 AC 仅表示通过本站样例和附加测试。Ctrl + Enter 自测，Ctrl + Shift + Enter 提交。</p></details><div id="result" aria-live="polite"></div></section></div>`;
  const code=$('#code'),stdin=$('#stdin'),result=$('#result'),lines=$('#lines');
  code.value=e?e.drafts[q.id]??initial:load(key,initial);stdin.value=samples[0].input;
  function numbering(){lines.textContent=code.value.split('\n').map((_,i)=>i+1).join('\n');lines.scrollTop=code.scrollTop}
  numbering();code.onscroll=()=>lines.scrollTop=code.scrollTop;code.onkeydown=editKey;
  code.oninput=()=>{
    numbering();state.dirty=true;
    if(e){e.drafts[q.id]=code.value;saveExam()}
    $('#draftStatus').textContent=(e||save(key,code.value))?'草稿已保存':'未保存';
  };
  $('#reset').onclick=()=>{if(code.value===initial||confirm('确定清除当前草稿并恢复初始模板？')){code.value=initial;code.oninput();state.dirty=false;result.replaceChildren();state.diagnostic=''}};
  $$('[data-fill]').forEach(el=>el.onclick=()=>{stdin.value=samples[el.dataset.fill].input;stdin.focus()});
  $$('[data-copy]').forEach(el=>el.onclick=async()=>{try{await navigator.clipboard.writeText(samples[el.dataset.copy].expectedOutput);showToast('已复制样例输出')}catch{showToast('请手动选择输出文本复制')}});
  function selfRate(){
    $('#actions').innerHTML=`<div class="warn">${esc(offlineMessage)}</div>`+(e?'':btn('自评通过','pass')+btn('需要重练','redo'));
    if(!e)for(const id of ['pass','redo'])$('#'+id).onclick=()=>{record(q,id==='pass',true);showToast('已记录自评，不计入 AC')}
  }
  if(!state.online)return selfRate();
  $('#actions').innerHTML=btn('▷ 运行自测','run')+btn('✓ 提交判题','judge','primary');
  async function submit(isJudge){
    if(!code.value.trim())return showToast('请先输入代码');
    const run=$('#run'),judge=$('#judge'),text=code.value;
    run.disabled=judge.disabled=true;result.textContent='正在运行…';
    try{
      const r=await api('/api/python/'+(isJudge?'judge':'run'),isJudge?{questionId:q.id,code:text}:{code:text,stdin:stdin.value,judgeTemplate:q.judgeTemplate||''});
      if(e&&e!==state.exam)return;
      if(isJudge){const ok=r.verdict==='AC';record(q,ok);if(e){e.answers[q.id]=ok||!!e.answers[q.id];saveExam()}else if(code.isConnected)$('#flag').textContent=ok?'已掌握':'待重练'}
      if(!code.isConnected)return;
      if(code.value===text)state.dirty=false;
      state.diagnostic=JSON.stringify(r.results?.filter(t=>t.status!=='AC')??r).slice(0,4000);
      result.innerHTML=report(r);result.scrollIntoView({block:'nearest'})
    }catch(err){result.textContent=err.message;if(code.isConnected&&(!state.online||err instanceof TypeError))selfRate()}
    finally{run.disabled=judge.disabled=false}
  }
  $('#run').onclick=()=>submit(false);$('#judge').onclick=()=>submit(true)
}
