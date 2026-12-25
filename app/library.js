import {$,$$,state,esc,btn,meter,save,load,rec,coding,types,queue,dot,label,qURL,noteURL,searchText} from './core.js';
import {chapters,bindLearn} from './study.js';
export function listView(route,id){
  const main=$('main');
  if(route==='chapter'&&!id){main.innerHTML='<h1>按章练习</h1>'+chapters();bindLearn(()=>listView(route));return}
  let base=state.bank,head='',title='',source,extra='',tag='',bk='',filter='',status='';
  const tabs=(items,value,group)=>`<div class="row pills">${items.map(([k,n])=>`<button class="${value===k?'active':''}" data-${group}="${k}">${esc(n)}</button>`).join('')}</div>`;
  if(route==='chapter'){
    const chapter=state.chapters.find(c=>c.id===+id);if(!chapter)return listView(route);
    title=`第 ${id} 章　${chapter.name}`;base=base.filter(q=>q.chapterId===+id)
  }else if(route==='source'){
    source=state.sources.find(s=>s.id===id)||state.sources[0];
    const book=source.id==='book',cc98=source.id.startsWith('cc98_');
    const cc98Sources=state.sources.filter(s=>s.id.startsWith('cc98_'));
    const cc98Count=new Set(cc98Sources.flatMap(s=>s.entries.map(e=>e.id))).size;
    const termSources=state.sources.filter(s=>/^s\d+$/.test(s.id));
    title=book?'浙大版《Python 程序设计》':cc98?`历年真题 · ${source.name}`:'本学期 PTA 原卷';
    head=`<div class="row pills"><a class="${!book&&!cc98?'active':''}" href="#/source/s1">本学期 16 套</a><a class="${book?'active':''}" href="#/source/book">浙大版 95 题</a>${cc98Sources.length?`<a class="${cc98?'active':''}" href="#/source/${cc98Sources[0].id}">CC98 与沈睿真题 (${cc98Count})</a>`:''}</div>`;
    base=source.entries.map(en=>state.byId[en.id]);
    if(book){
      const tags=[...new Set(base.flatMap(q=>q.tags))].sort();
      extra=`<div class="row"><select id="bookChapter"><option value="">全部教材章节</option>${Array.from({length:7},(_,i)=>`<option value="${i+1}">第 ${i+1} 章</option>`).join('')}</select><select id="tags"><option value="">全部考点</option>${tags.map(t=>`<option>${esc(t)}</option>`).join('')}</select></div>`
    }else if(cc98){
      extra=`<select id="paper">${[['理论真题与平行班',s=>!s.id.includes('_exp_')],['历年实验与编程',s=>s.id.includes('_exp_')]].map(([name,fn])=>`<optgroup label="${name}">${cc98Sources.filter(fn).map(s=>`<option value="${s.id}" ${source===s?'selected':''}>${esc(s.name)} · ${s.entries.length} 题</option>`).join('')}</optgroup>`).join('')}</select>`
    }else{
      extra=`<select id="paper">${['周次练习','阶段测','Bonus'].map((name,i)=>`<optgroup label="${name}">${termSources.filter(s=>(s.name.startsWith('阶段')?1:s.name==='Bonus'?2:0)===i).map(s=>`<option value="${s.id}" ${source===s?'selected':''}>${esc(s.name)} · ${s.entries.length} 题</option>`).join('')}</optgroup>`).join('')}</select>`
    }
  }else{
    title='错题与收藏';id=id||'history';head=`<div class="row pills">${[['history','PTA 历史错题 (18)'],['local','本站错题本'],['star','收藏夹']].map(([v,n])=>`<a class="${v===id?'active':''}" href="#/wrong/${v}">${n}</a>`).join('')}</div>`;
    base=base.filter(q=>id==='star'?rec(q).star:id==='local'?rec(q).last===false:q.history);
    if(id==='history')base.sort((a,b)=>Number(b.userHistoryWrong)-Number(a.userHistoryWrong))
  }
  const done=base.filter(q=>rec(q).last).length,codeCount=base.filter(coding).length;
  main.innerHTML=`<div class="between"><h1>${esc(title)}</h1>${head}</div>
    <section class="panel"><div class="between"><div>${extra}<h3>共 ${base.length} 题　·　掌握 ${done}　·　编程 ${codeCount}</h3></div>
    <div class="row">${route==='chapter'?`<a class="button" href="${noteURL(state.chapters[+id-1].notes[0])}">看本章笔记</a>`:''}
    ${codeCount?btn('仅刷编程题','codes'):''}${btn('开始连续刷题','begin','primary')}</div></div>${meter(done,base.length)}</section>
    <section class="panel"><div class="between"><div id="filters"></div><input type="search" id="filterText" placeholder="筛选题目、考点…" aria-label="列表关键词"></div><div class="between" id="statuses"></div><div id="list"></div></section>`;
  const current=location.hash||'#/';
  const stored=load('filter'+current,{});filter=stored.filter||'';status=stored.status||'';tag=stored.tag||'';bk=stored.bk||'';
  $('#filterText').value=stored.term||'';$('#filterText').oninput=draw;
  function draw(){
    $('#filters').innerHTML=tabs([['','全部'],...Object.entries(types).slice(0,4),['code','函数与编程']],filter,'filter');
    $('#statuses').innerHTML=tabs([['','所有状态'],['new','未做'],['miss','做错'],['star','收藏']],status,'status');
    $$('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;draw()});$$('[data-status]').forEach(b=>b.onclick=()=>{status=b.dataset.status;draw()});
    const term=$('#filterText').value.trim().toLowerCase();
    const match=base.filter(q=>(!status||(status==='new'?!rec(q).attempts:status==='miss'?rec(q).last===false:rec(q).star))&&(!tag||q.tags.includes(tag))&&(!bk||q.textbookChapterId===+bk)&&(!term||searchText(q).includes(term)));
    const filtered=match.filter(q=>!filter||(filter==='code'?coding(q):q.type===filter));
    save('filter'+current,{filter,status,tag,bk,term});
    $('#list').innerHTML=filtered.map(q=>`<a class="entry" href="${qURL(q.id)}"><small>${dot(q)} ${esc(source?.entries.find(x=>x.id===q.id).label||types[q.type])}</small><div>${esc(label(q))}<small class="violet">${esc(q.tags.join(' · '))}</small></div><small>${rec(q).star?'★ ':''}${q.userHistoryWrong?`扣 ${q.history.lostPoints} 分`:q.userHistoryStruggled?'曾错后满分':types[q.type]}</small></a>`).join('')||'<p>暂时没有符合条件的题目。</p>';
    $('#begin').disabled=!filtered.length;$('#begin').textContent=`开始连续刷题 · ${filtered.length}`;
    function remember(){queue(filtered,source?`#/source/${source.id}`:current)}
    $('#list').onclick=remember;$('#begin').onclick=()=>{remember();location.hash=qURL(filtered[0].id)}
    if($('#codes')){
      $('#codes').disabled=!match.some(coding);
      $('#codes').onclick=()=>{filter='code';draw();$('#begin').click()};
    }
  }
  if($('#paper'))$('#paper').onchange=ev=>location.hash='#/source/'+ev.target.value;
  if($('#tags')){$('#tags').value=tag;$('#bookChapter').value=bk;$('#tags').onchange=ev=>{tag=ev.target.value;draw()};$('#bookChapter').onchange=ev=>{bk=ev.target.value;draw()}}
  draw()
}
