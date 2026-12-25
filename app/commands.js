import {$,$$,state,api,esc,searchText,types,label,noteURL,qURL,icon} from './core.js';
import {destinations} from './study.js';
import {closeOverlay} from './tools.js';

export function initCommands(){
  const palette=$('#palette'),help=$('#help');
  const shortcuts=[['Ctrl K 或 /','搜索与命令面板'],['[','折叠或展开导航'],['Z','专注模式'],['?','快捷键帮助'],['A–D / 1–4 / T / F','选择选项，右键可排除'],['Enter','提交答案或进入下一题'],['← / →','上一题或下一题'],['S / N','收藏或查阅笔记'],['Ctrl Enter','运行自测'],['Ctrl Shift Enter','提交判题'],['Esc','关闭弹窗或抽屉']];
  help.innerHTML='<div class="between"><h2>键盘快捷键</h2><button class="icon" title="关闭">×</button></div>'+shortcuts.map(([key,desc])=>`<div class="between"><span>${desc}</span><kbd>${key}</kbd></div>`).join('');
  $('button',help).onclick=()=>help.close();$('#shortcutsBtn').onclick=()=>help.showModal();
  palette.innerHTML=`<div class="row commandHead">${icon('search')}<input id="commandInput" type="search" autocomplete="off" placeholder="搜索题目、考点、PTA 套卷或笔记…"><button>Esc</button></div><div id="results"></div><small class="commandFoot">↑ ↓ 选择　　 Enter 打开　　 Esc 退出</small>`;
  $('button',palette).onclick=()=>palette.close();
  for(const dialog of [palette,help])dialog.onclick=ev=>{if(ev.target===dialog)dialog.close()};
  const input=$('#commandInput'),results=$('#results');
  const safeActions=[['切换主题',()=>$('#theme').click(),'moon'],['专注模式',()=>$('#focusToggle').click(),'focus'],['快捷键帮助',()=>help.showModal(),'help']];
  const groups=[
    ['常用命令',[...destinations.map(([href,name,key])=>[name,'#/'+href,key]),...safeActions]],
    ['课程章节',state.chapters.map(c=>[`第 ${c.id} 章 · ${c.name}`,'#/chapter/'+c.id,'notes'])],
    ['PTA 与 CC98 题集',state.sources.map(s=>[s.name+' · '+s.entries.length+' 题','#/source/'+s.id,'source',(s.id==='book'?'浙大版 教材':s.id.startsWith('cc98_')?'CC98 沈睿 阶段测四 历年 真题 模拟':'PTA')+' '+s.name])],
    ['练习题',state.bank.map(q=>[label(q),qURL(q.id),'list',searchText(q),`第 ${q.chapterId} 章 · ${types[q.type]}`])]
  ];
  let rows=[],rowKeys=[],index=0,moved=false,timer,serial=0;
  function select(n,scroll=true){
    const buttons=$$('button',results);if(!buttons.length)return;
    buttons[index]?.classList.remove('active');index=(n+buttons.length)%buttons.length;
    buttons[index].classList.add('active');if(scroll)buttons[index].scrollIntoView({block:'nearest'});
  }
  function openRow(n){const target=rows[n];if(!target)return;palette.close();if(typeof target==='function')target();else location.hash=target}
  function draw(term,notes=[],status='',preserve=false){
    const prevKey=preserve&&moved?rowKeys[index]:null;
    const prevTop=results.scrollTop;
    rows=[];rowKeys=[];index=0;
    const sections=state.exam?[
      ['本场考试',state.exam.settled?[['处理待保存成绩','#/exam','exam']]:[['考试状态页','#/exam','exam'],...state.exam.ids.map((id,i)=>[`第 ${i+1} 题 · ${types[state.byId[id].type]}`,qURL(id),'list',`第${i+1}题 ${i+1} ${types[state.byId[id].type]}`])]],
      ['安全命令',safeActions]
    ]:[...groups];
    if(!state.exam&&notes.length)sections.splice(3,0,['本地笔记',notes]);
    results.innerHTML=sections.map(([title,items])=>{
      const hits=title==='本地笔记'?items:items.filter(([name,,,text])=>(text||name).toLowerCase().replaceAll(' ','').includes(term));
      if(!hits.length)return '';
      return `<h4>${title} · ${hits.length}</h4>`+hits.map(([name,target,key,,desc])=>{
        const idx=rows.push(target)-1;
        rowKeys.push(typeof target==='string'?target:`fn:${name}`);
        return `<button data-row="${idx}">${icon(key)}<span>${esc(name)}</span><small>${esc(desc||'')}</small></button>`;
      }).join('');
    }).join('')+`<small>${esc(status||(state.exam?'考试进行中，仅显示本场考题与安全命令':!rows.length?'没有匹配结果':''))}</small>`;
    const keep=prevKey?rowKeys.indexOf(prevKey):-1;
    select(keep>=0?keep:0,false);
    if(preserve&&keep>=0)results.scrollTop=prevTop;
  }
  function update(){
    const query=input.value.trim(),term=query.toLowerCase().replaceAll(' ',''),ticket=++serial;
    clearTimeout(timer);moved=false;draw(term);results.scrollTop=0;
    if(!query||!state.online||state.exam)return;
    timer=setTimeout(async()=>{
      try{
        const {results:notes}=await api('/api/notes/search?q='+encodeURIComponent(query));
        if(ticket===serial&&!state.exam)draw(term,notes.map(n=>[n.heading||n.file,noteURL(n.file,n.slug),'notes',null,n.file]),'',true);
      }catch{if(ticket===serial&&!state.exam)draw(term,[],'本地笔记检索暂不可用',true)}
    },250);
  }
  function closeCommands(){
    serial++;clearTimeout(timer);results.replaceChildren();
    if(palette.open)palette.close();
  }
  state.closeCommands=closeCommands;
  palette.onclose=()=>{serial++;clearTimeout(timer);results.replaceChildren()};
  window.addEventListener('studychange',()=>{if(state.exam&&palette.open)closeCommands()});
  input.oninput=update;results.onclick=ev=>{const b=ev.target.closest('[data-row]');if(b)openRow(+b.dataset.row)};
  palette.onkeydown=ev=>{
    if(ev.isComposing)return;
    if(ev.key==='Escape'){ev.preventDefault();palette.close();return}
    if(['ArrowDown','ArrowUp','Enter'].includes(ev.key)){
      ev.preventDefault();if(ev.key==='Enter')openRow(index);else{moved=true;select(index+(ev.key==='ArrowDown'?1:-1))}
    }
  };
  $('#cmdPaletteTrigger').onclick=()=>{closeOverlay();input.value='';palette.showModal();update();input.focus()};
  document.addEventListener('keydown',ev=>{
    if(ev.defaultPrevented||ev.isComposing||$('dialog[open]'))return;
    const key=ev.key.toUpperCase();
    if(key==='ESCAPE'){closeOverlay();return}
    if((ev.ctrlKey||ev.metaKey)&&key==='K'){ev.preventDefault();$('#cmdPaletteTrigger').click();return}
    if(ev.ctrlKey||ev.altKey||ev.metaKey||ev.target.matches('textarea,input,select,[contenteditable=true]'))return;
    const action={'/':'cmdPaletteTrigger','?':'shortcutsBtn','[':innerWidth<920?'navToggle':'sidebarCollapseBtn',Z:'focusToggle',S:'star',N:'note',ARROWLEFT:'prev',ARROWRIGHT:'next'}[key];
    if(action){ev.preventDefault();$('#'+action)?.click();return}
    if(key==='ENTER'&&ev.target.matches('summary,a,button:not(.option)'))return;
    if(state.shortcut&&/^(ENTER|[A-DFT1-4])$/.test(key)){ev.preventDefault();state.shortcut(key)}
  });
}
