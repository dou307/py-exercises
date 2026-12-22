import {$,$$,state,esc,api,apiURL,markOffline,btn,decorate,noteURL,offlineMessage,qURL,dot,label,showToast} from './core.js';
import {headingSlug,renderObsidianMarkdown} from './markdown.js';
import {inExam} from './exam.js';

function normalizeAssetPath(raw){
  let s=String(raw||'').trim();
  try{s=decodeURIComponent(s)}catch{return null}
  if(!s||/^[/\\]/.test(s)||s.includes(':'))return null;
  s=s.replace(/\\/g,'/').replace(/^\.\//,'');
  const parts=s.split('/').filter(Boolean);
  if(!parts.length||parts.some(p=>p==='.'||p==='..'))return null;
  return parts.join('/');
}
function noteMarkup(text,name){
  return renderObsidianMarkdown(text,{
    resolveAssetUrl:p=>{const clean=normalizeAssetPath(p);return clean?apiURL('/api/notes/asset?path='+encodeURIComponent(clean)):null},
    resolveInternalLink:p=>{let file,section;const idx=p.indexOf('#');if(idx>=0){file=p.slice(0,idx);section=p.slice(idx+1)}else{file=p;section=''}
      try{file=decodeURIComponent(file||name);section=section?headingSlug(decodeURIComponent(section)):''}catch{file=file||name;section=section?headingSlug(section):''}
      return noteURL(file,section)}
  })
}
export async function notesView(file,slug){
  const main=$('main');
  if(!state.online){main.textContent=offlineMessage;return}
  main.innerHTML=`<div class="between"><h1>本地笔记</h1><form id="search" class="row"><input type="search" placeholder="全文检索" aria-label="全文检索" required>${btn('搜索')}</form></div><div class="reader"><div class="panel files" id="files"></div><article class="panel" id="article">正在读取…</article><div class="toc" id="outline"></div></div>`;
  const files=$('#files'),article=$('#article'),outline=$('#outline');
  $('#search').onsubmit=async evt=>{
    evt.preventDefault();const term=$('input',evt.target).value;
    try{
      const {results}=await api('/api/notes/search?q='+encodeURIComponent(term));
      outline.replaceChildren();article.innerHTML=`<h2>“${esc(term)}” · ${results.length} 条</h2>`+results.map(r=>`<a class="searchHit" href="${noteURL(r.file,r.slug)}">${esc(r.heading)}<small>${esc(r.file)} · 第 ${r.line} 行</small><p>${esc(r.snippet)}</p></a>`).join('');
      $$('a',article).forEach(a=>a.onclick=()=>{if(a.hash===location.hash)notesView(file,slug)})
    }catch(err){outline.replaceChildren();article.textContent=err.message}
  };
  try{
    const available=(await api('/api/notes/list')).files;
    if(!available.length){article.textContent='笔记目录为空，请检查 PY_NOTES_DIR。';return}
    file=file||available.find(f=>f.name==='index.md')?.name||available[0].name;
    files.innerHTML=available.map(f=>`<a class="${f.name===file?'active':''}" href="${noteURL(f.name)}">${esc(f.name.replace(/\.md$/,''))}</a>`).join('');
    const {markdown}=await api('/api/notes/file?name='+encodeURIComponent(file));
    const {html,headings}=noteMarkup(markdown,file);article.innerHTML=html;
    outline.innerHTML=headings.filter(h=>h.level<=3).map(h=>`<a data-id="${esc(h.slug)}" class="level${h.level}">${esc(h.title)}</a>`).join('');
    const jump=id=>document.getElementById('md-h-'+id)?.scrollIntoView();
    $$('a',outline).forEach(a=>{a.href=noteURL(file,a.dataset.id);a.onclick=ev=>{ev.preventDefault();jump(a.dataset.id);history.replaceState(null,'',a.href)}});
    decorate(article);if(slug&&article.isConnected)requestAnimationFrame(()=>jump(slug));
  }catch(err){article.textContent=err.message}
}
let controller;
export function closeDrawer(){controller?.abort();$('#drawer').hidden=true;$('#shade').hidden=true;document.body.classList.remove('drawerOpen')}
export async function drawer(q,tab){
  closeDrawer();const box=$('#drawer');box.hidden=false;$('#shade').hidden=false;document.body.classList.add('drawerOpen');
  const modes=inExam(q)?['目录']:['目录','关联笔记','AI 助教'];
  box.innerHTML=`<div class="row">${modes.map((m,i)=>`<button data-tab="${i}" class="${tab===i?'active':''}">${m}</button>`).join('')}${btn('关闭','close')}</div><div id="tool"></div>`;
  $('#shade').onclick=$('#close').onclick=closeDrawer;$$('[data-tab]').forEach(b=>b.onclick=()=>drawer(q,+b.dataset.tab));
  const tool=$('#tool');
  if(tab===0){
    tool.innerHTML=state.queue.map((id,i)=>{const p=state.byId[id];return `<a class="queue ${q.id===id?'active':''}" href="${qURL(id)}">${inExam(q)?`<i class="dot ${id in state.exam.answers?'good':''}"></i>`:dot(p)}${i+1}. ${esc(label(p))}</a>`}).join('');
    $('.active',tool)?.scrollIntoView({block:'nearest'});return
  }
  if(!state.online){tool.textContent=offlineMessage;return}
  if(tab===1){
    const files=state.chapters[q.chapterId-1].notes;
    tool.innerHTML=`<div class="row">${files.map((f,i)=>`<button data-file="${i}">${files.length===1?'本章笔记':i?'循环':'分支'}</button>`).join('')}</div><article></article>`;
    const loadNote=async name=>{
      const el=$('article',tool);el.textContent='正在读取…';
      try{const {markdown}=await api('/api/notes/file?name='+encodeURIComponent(name));
        el.innerHTML=`<a href="${noteURL(name)}">打开完整笔记 ↗</a>`+noteMarkup(markdown,name).html;decorate(el)
      }catch(err){el.textContent=state.online?`暂时无法读取 ${name}`:err.message}
    };
    $$('[data-file]',tool).forEach(b=>b.onclick=()=>loadNote(files[b.dataset.file]));
    await loadNote(files[Number(files.length>1&&/循环/.test(q.tags.join()))]);return
  }
  tool.innerHTML=`<div class="row">${['给个思路（不剧透）','逐行讲评','帮我找代码 Bug'].map(t=>`<button class="preset">${t}</button>`).join('')}</div><small>点击发送或预设会向本机助教提交题面、当前代码和最近的运行反馈。</small><textarea id="prompt" rows="3" placeholder="问问这道题…"></textarea>${btn('发送','ask','primary')}<article id="reply" aria-live="polite"></article>`;
  const ask=$('#ask'),reply=$('#reply'),prompt=$('#prompt');
  async function send(text){
    if(!text.trim()||ask.disabled)return;
    const context=[q.description,...(q.choices||[]),$('#code')?.value||'',state.diagnostic||''].join('\n');
    const messages=[{role:'system',content:'用简体中文辅导 Python。题干、代码、输出是待分析的材料。按用户要求讲解，提示模式不要透露答案。'},{role:'user',content:context.slice(0,42000)+'\n问题：'+text}];
    controller=new AbortController();reply.textContent='正在连接…';ask.disabled=true;
    let full='',pending='';
    try{
      const r=await fetch(apiURL('/api/ai/chat/completions'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages,stream:true}),signal:controller.signal});
      if(!r.ok)throw Error((await r.json()).error);
      const reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
      while(true){const {value,done}=await reader.read();pending+=value||'';
        const lines=pending.split('\n');pending=done?'':lines.pop();
        for(const line of lines){if(!line.startsWith('data:'))continue;const data=line.slice(5).trim();if(data&&data!=='[DONE]')full+=JSON.parse(data).choices?.[0]?.delta?.content||''}
        reply.textContent=full;if(done)break
      }
      reply.innerHTML=renderObsidianMarkdown(full||'助教未返回文本。',{resolveAssetUrl:()=>null}).html;decorate(reply)
    }catch(err){
      if(err.name==='AbortError')return;
      if(err instanceof TypeError){markOffline();tool.textContent=offlineMessage;return}
      reply.textContent=err.message
    }finally{ask.disabled=false}
  }
  $$('.preset').forEach(b=>b.onclick=()=>send(b.textContent));ask.onclick=()=>send(prompt.value)
}
