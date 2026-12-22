import {$,$$,state,esc,api,apiURL,decorate,noteURL,qURL,icon,label,dot,queue,types,chapterQuestions,ui,preference} from './core.js';
import {headingSlug,renderObsidianMarkdown} from './markdown.js';
import {serviceCard,bindService} from './settings.js';
function normalizeAssetPath(raw){
  let s=String(raw||'').trim();
  try{s=decodeURIComponent(s)}catch{return null}
  if(!s||/^[/\\]/.test(s)||s.includes(':'))return null;
  s=s.replace(/\\/g,'/').replace(/^\.\//,'');
  const parts=s.split('/').filter(Boolean);
  if(!parts.length||parts.some(p=>p==='.'||p==='..'))return null;
  return parts.join('/');
}
export function noteMarkup(text,name){
  return renderObsidianMarkdown(text,{
    resolveAssetUrl:p=>{const clean=normalizeAssetPath(p);return clean?apiURL('/api/notes/asset?path='+encodeURIComponent(clean)):null},
    resolveInternalLink:p=>{let file,section;const idx=p.indexOf('#');if(idx>=0){file=p.slice(0,idx);section=p.slice(idx+1)}else{file=p;section=''}
      try{file=decodeURIComponent(file||name);section=section?headingSlug(decodeURIComponent(section)):''}catch{file=file||name;section=section?headingSlug(section):''}
      return noteURL(file,section)}
  })
}

function noteLibrary(files){
  $('main').innerHTML=`<div class="between"><h1>Obsidian 笔记</h1><form id="search" class="row"><input type="search" placeholder="全文检索笔记…" aria-label="全文检索"><button class="primary">搜索</button></form></div><div id="files"></div>`;
  const box=$('#files');
  function cards(){
    box.innerHTML=`<p>本地笔记库 · ${files.length} 篇</p><div class="grid three">${files.map(({name})=>{
      const c=state.chapters.find(c=>c.notes.includes(name));
      return `<a class="panel noteCard" href="${noteURL(name)}"><div class="row violet">${icon('notes')}${c?'第 '+c.id+' 章':'学习资料'}</div><h3>${esc(name.replace(/\.md$/,''))}</h3><small>阅读笔记 →</small></a>`;
    }).join('')}</div>`;
  }
  cards();let serial=0;
  $('#search').onsubmit=async ev=>{
    ev.preventDefault();const term=$('input',ev.target).value.trim(),ticket=++serial;if(!term)return cards();
    box.textContent='正在搜索…';
    try{
      const {results}=await api('/api/notes/search?q='+encodeURIComponent(term));if(ticket!==serial)return;
      box.innerHTML=`<h2>“${esc(term)}” · ${results.length} 条</h2>`+results.map(r=>`<a class="panel searchHit" href="${noteURL(r.file,r.slug)}"><b>${esc(r.heading)}</b><small>${esc(r.file)} · 第 ${r.line} 行</small><p>${esc(r.snippet)}</p></a>`).join('');
    }catch(err){if(ticket===serial&&box.isConnected)notesError(err)}
  };
  $('#search input').onsearch=ev=>{if(!ev.target.value){serial++;cards()}};
}
function notesError(err){
  if(!state.online){$('main').innerHTML=serviceCard();bindService()}
  else $('main').innerHTML=`<a href="#/notes">← 返回笔记库</a><p>${esc(err.message)}</p>`;
}
export async function notesView(file,slug){
  if(!state.online)return notesError();
  const main=$('main');main.innerHTML='<p id="loadingNote">正在读取笔记…</p>';
  const loading=$('#loadingNote');
  try{
    const {files}=await api('/api/notes/list');if(!loading.isConnected)return;
    if(!files.length){loading.textContent='笔记目录为空，请检查 PY_NOTES_DIR。';return}
    if(!file)return noteLibrary(files);
    const {markdown}=await api('/api/notes/file?name='+encodeURIComponent(file));if(!loading.isConnected)return;
    const {html,headings}=noteMarkup(markdown,file),chapter=state.chapters.find(c=>c.notes.includes(file));
    const list=chapter?chapterQuestions(chapter.id):[];
    main.innerHTML=`<div class="row readerTools"><a href="#/notes">← 返回笔记库</a><select id="switchNote" aria-label="切换笔记">${files.map(f=>`<option ${file===f.name?'selected':''}>${esc(f.name)}</option>`).join('')}</select><div class="row pills">${['小','中','大'].map((s,i)=>`<button data-size="${i}">${s}</button>`).join('')}</div>${chapter?`<a href="#/chapter/${chapter.id}">去刷本章题</a>`:''}<button id="reloadNote">重新加载</button></div>
      <article id="article" class="panel">${html}</article>${chapter?`<section class="panel" id="related"><h2>本章练习 · ${list.length} 题</h2>${list.map(q=>`<a class="entry" href="${qURL(q.id)}"><small>${dot(q)}${types[q.type]}</small><span>${esc(label(q))}</span></a>`).join('')}</section>`:''}`;
    if(chapter)$('#related').onclick=()=>queue(list,noteURL(file));
    $('#switchNote').onchange=ev=>location.hash=noteURL(ev.target.value);
    $('#reloadNote').onclick=()=>location.reload();
    const article=$('#article');
    const font=i=>{article.style.fontSize=[14,16,18][i]+'px';$$('[data-size]').forEach(b=>b.classList.toggle('active',+b.dataset.size===i))};
    font(ui.font??1);$$('[data-size]').forEach(b=>b.onclick=()=>{preference('font',+b.dataset.size);font(ui.font)});
    decorate(article);
    const outline=headings.filter(h=>h.level<=3);
    state.mountOutline(`<div id="outline">${outline.map(h=>`<a href="${noteURL(file,h.slug)}" data-id="${esc(h.slug)}" class="level${h.level}">${esc(h.title)}</a>`).join('')||'<small>暂无标题</small>'}</div>`);
    const links=$$('#outline a'),nodes=links.map(a=>document.getElementById('md-h-'+a.dataset.id));
    function jump(id,behavior){document.getElementById('md-h-'+id)?.scrollIntoView({behavior,block:'start'})}
    links.forEach(a=>a.onclick=ev=>{ev.preventDefault();state.closeOverlay();history.replaceState(null,'',a.href);jump(a.dataset.id,'smooth')});
    let last=-1;
    const track=()=>{
      const index=Math.max(0,nodes.findLastIndex(n=>n&&n.getBoundingClientRect().top<=100));if(index===last)return;
      links[last]?.classList.remove('active');last=index;links[index]?.classList.add('active');
      const box=$('#outline'),a=links[index];if(a&&box&&(a.offsetTop<box.scrollTop||a.offsetTop>box.scrollTop+box.clientHeight-40))box.scrollTop=a.offsetTop-60;
    };
    window.addEventListener('scroll',track,{passive:true,signal:state.page.signal});
    requestAnimationFrame(()=>{if(article.isConnected){if(slug)jump(slug,'instant');track()}});
  }catch(err){if(loading.isConnected)notesError(err);else throw err}
}
