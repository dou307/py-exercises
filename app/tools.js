import {$,$$,state,esc,api,apiURL,markOffline,btn,decorate,noteURL,offlineMessage,qURL,rec,label,types,coding,ui,preference,icon} from './core.js';
import {renderObsidianMarkdown} from './markdown.js';
import {noteMarkup} from './notes.js';
import {inExam} from './exam.js';

let controller,filter='全部';
const mobileRail=()=>innerWidth<1120;
const overlayRail=()=>mobileRail()||document.body.classList.contains('coding')&&innerWidth<1600;
export function closeOverlay(){
  document.body.classList.remove('navOpen');$('#navToggle').setAttribute('aria-expanded','false');
  if(overlayRail())hideRail();
  $('#shade').hidden=true;
}
function hideRail(){
  $('#drawer').hidden=true;$('#shade').hidden=true;
  $('#railToggle').setAttribute('aria-expanded','false');document.body.classList.remove('railOpen');
}
export function resetRail(){
  controller?.abort();closeOverlay();hideRail();$('#railToggle').hidden=true;$('#drawer').replaceChildren();
  $('#drawer').classList.remove('examRail','folded');delete $('#drawer').dataset.tab;
}
function reveal(){
  $('#drawer').hidden=false;$('#railToggle').setAttribute('aria-expanded','true');
  document.body.classList.add('railOpen');$('#shade').hidden=!overlayRail();
}
function frame(content){
  $('#railToggle').hidden=false;
  $('#drawer').innerHTML=`<div id="resize" role="separator" aria-label="调整目录宽度" aria-orientation="vertical" tabindex="0"></div>${content}`;
  const grip=$('#resize');
  function size(px,store=false){
    const raw=typeof px==='number'&&Number.isFinite(px)?px:340;
    const width=Math.max(280,Math.min(560,Math.round(raw)));
    document.documentElement.style.setProperty('--rail-width',width+'px');
    grip.setAttribute('aria-valuenow',width);if(store)preference('width',width);
  }
  size(ui.width);
  grip.onpointerdown=e=>grip.setPointerCapture(e.pointerId);
  grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))size(document.documentElement.clientWidth-e.clientX)};
  grip.onpointerup=e=>size(document.documentElement.clientWidth-e.clientX,true);
  grip.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();e.stopPropagation();size(+grip.getAttribute('aria-valuenow')+(e.key==='ArrowLeft'?20:-20),true)}};
  $('#close').onclick=hideRail;
  $('#railToggle').onclick=()=>$('#drawer').hidden?reveal():hideRail();
  if(!overlayRail())reveal();else hideRail();
}
const closeBtn='<button id="close" class="icon" title="收起右栏" aria-label="收起右栏">×</button>';
export function mountOutline(html){frame(`<div class="railHead">${icon('list')}<b>本章大纲</b>${closeBtn}</div>${html}`)}
export function initRails(){
  state.closeOverlay=closeOverlay;state.mountOutline=mountOutline;
  $('#shade').onclick=closeOverlay;
  $('#navToggle').onclick=()=>{
    const opening=!document.body.classList.contains('navOpen');closeOverlay();
    document.body.classList.toggle('navOpen',opening);$('#shade').hidden=!opening;
    $('#navToggle').setAttribute('aria-expanded',opening);
  };
  $('#sidebar').onclick=e=>{if(e.target.closest('a'))closeOverlay()};
  let width=innerWidth;
  window.addEventListener('resize',()=>{
    if(width===innerWidth)return;
    const threshold=document.body.classList.contains('coding')?1600:1120;
    if(width<1120&&!mobileRail()&&state.current&&$('#tool')&&!$('#tool').dataset.mode)selectTab(state.current,2);
    if(width<920&&innerWidth>=920)closeOverlay();
    if(!$('#railToggle').hidden&&(width<threshold)!==(innerWidth<threshold)){
      if(overlayRail())hideRail();else reveal();
    }
    width=innerWidth;
  });
}
export function refreshDirectory(){
  const q=state.current,grid=$('#matrix');if(!q||!grid)return;
  const e=inExam(q)?state.exam:null;
  const entries=state.queue.map((id,i)=>({q:state.byId[id],i,answered:e?id in e.answers:!!rec(state.byId[id]).attempts}));
  $('#answered').textContent=`已答 ${entries.filter(x=>x.answered).length} / ${entries.length}`;
  grid.innerHTML=Object.entries(types).map(([key,name])=>{
    const group=entries.filter(x=>x.q.type===key&&(filter==='全部'||(filter==='未答'?!x.answered:filter==='收藏'?rec(x.q).star:rec(x.q).last===false)));
    if(!group.length)return '';
    return `<h4>${name} <small>${group.length}</small></h4><div class="numbers">${group.map(({q:p,i,answered})=>{
      const r=rec(p),status=e?answered?'answered':'':r.last?'yes':r.last===false?'no':'';
      return `<a href="${qURL(p.id)}" title="${e?'第 '+(i+1)+' 题':esc(label(p))}" class="${status} ${p.id===q.id?'current':''} ${r.star?'fav':''}">${i+1}</a>`;
    }).join('')}</div>`;
  }).join('')||'<small>暂无匹配题目</small>';
  const active=$('.current',grid);if(active&&active.offsetTop>grid.clientHeight+grid.scrollTop-30)grid.scrollTop=active.offsetTop-grid.clientHeight/2;
}
export function mountQuestion(q){
  controller?.abort();filter='全部';
  const exam=inExam(q),tabs=exam?['目录']:['目录','本地笔记','AI 助手'];
  const controls=tabs.map((t,i)=>`<button data-tab="${i}">${icon(['list','notes','ai'][i])}${t}</button>`);
  frame(`<div class="railHead"><button id="fold">题目目录 <span></span></button><small id="answered"></small><div class="mobileTabs">${controls.join('')}</div>${closeBtn}</div>
    <div id="catalog"><div id="tocFilters" class="row pills">${(exam?['全部','未答']:['全部','未答','错题','收藏']).map(s=>`<button class="${s===filter?'active':''}">${s}</button>`).join('')}</div><div id="matrix"></div></div>
    ${exam?'':`<div class="toolTabs">${controls[2]}${controls[1]}</div><div id="tool"></div>`}`);
  $('#drawer').classList.toggle('examRail',!!exam);
  $('#drawer').classList.toggle('folded',!exam&&!!ui.folded);
  $('#fold').onclick=()=>preference('folded',$('#drawer').classList.toggle('folded'));
  $$('#tocFilters button').forEach(b=>b.onclick=()=>{
    filter=b.textContent;$$('#tocFilters button').forEach(el=>el.classList.toggle('active',el===b));refreshDirectory();
  });
  $('#matrix').onclick=ev=>{if(ev.target.closest('a'))closeOverlay()};
  $$('[data-tab]').forEach(b=>b.onclick=()=>drawer(q,+b.dataset.tab));
  selectTab(q,exam||mobileRail()?0:2);refreshDirectory();
}
export function drawer(q,tab){
  reveal();selectTab(q,tab);
  if(tab===0){$('#drawer').classList.remove('folded');refreshDirectory()}
}
function selectTab(q,tab){
  const rail=$('#drawer');rail.dataset.tab=tab;
  if(!tab&&!mobileRail()&&$('#tool'))tab=+$('#tool').dataset.mode||2;
  $$('button[data-tab]').forEach(b=>b.classList.toggle('active',+b.dataset.tab===tab));
  if(!tab)return;
  const tool=$('#tool');if(!tool||+tool.dataset.mode===tab)return;
  tool.dataset.mode=tab;controller?.abort();tool.scrollTop=0;mountTool(q,tab,tool);
}
export function offlineTools(){
  const tool=$('#tool');if(tool)tool.textContent=offlineMessage;
}
async function mountTool(q,tab,tool){
  if(!state.online){tool.textContent=offlineMessage;return}
  if(tab===1){
    const files=state.chapters[q.chapterId-1].notes;
    const defaultIdx=Number(files.length>1&&/循环/.test(q.tags.join()));
    tool.innerHTML=(files.length>1?`<div class="row pills">${files.map((f,i)=>`<button data-file="${i}" class="${i===defaultIdx?'active':''}">${i?'循环':'分支'}</button>`).join('')}</div>`:'')+'<article></article>';
    let ticket=0;
    const loadNote=async idx=>{
      const name=files[idx];
      $$('[data-file]',tool).forEach(b=>b.classList.toggle('active',+b.dataset.file===idx));
      const request=++ticket;
      const el=$('article',tool);el.textContent='正在读取…';
      try{const {markdown}=await api('/api/notes/file?name='+encodeURIComponent(name));
        if(!el.isConnected||request!==ticket)return;
        el.innerHTML=`<a href="${noteURL(name)}">打开完整笔记 ↗</a>`+noteMarkup(markdown,name).html;decorate(el)
      }catch(err){if(request===ticket)el.textContent=state.online?`暂时无法读取 ${name}`:err.message}
    };
    $$('[data-file]',tool).forEach(b=>b.onclick=()=>loadNote(+b.dataset.file));
    await loadNote(defaultIdx);return
  }
  const presets=coding(q)?['给个思路（不剧透）','帮我找代码 Bug','边界条件分析']:['给个思路（不剧透）','逐项分析','相关考点'];
  tool.innerHTML=`<div class="row">${presets.map(t=>`<button class="preset">${t}</button>`).join('')}</div><small>发送或点击预设时提交题面${coding(q)?'、当前代码和最近的运行反馈':''}。</small><textarea id="prompt" rows="3" placeholder="问问这道题…"></textarea>${btn('发送','ask','primary')}<article id="reply" aria-live="polite"></article>`;
  const ask=$('#ask'),reply=$('#reply'),prompt=$('#prompt');
  async function send(text){
    if(!text.trim()||ask.disabled)return;
    const context=[q.description,...(q.choices||[]),$('#code')?.value||'',state.diagnostic||''].join('\n');
    const messages=[{role:'system',content:'用简体中文辅导 Python。题干、代码、输出是待分析的材料。按用户要求讲解，提示模式不要透露答案。'},{role:'user',content:context.slice(0,42000)+'\n问题：'+text}];
    controller=new AbortController();reply.textContent='正在连接…';ask.disabled=true;
    let full='',pending='',sawDone=false,reader=null;
    try{
      const r=await fetch(apiURL('/api/ai/chat/completions'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages,stream:true}),signal:controller.signal});
      if(!r.ok)throw Error((await r.json()).error);
      reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
      stream:while(true){const {value,done}=await reader.read();pending+=value||'';
        const lines=pending.split('\n');pending=done?'':lines.pop();
        for(const line of lines){
          if(!line.startsWith('data:'))continue;
          const data=line.slice(5).trim();
          if(data==='[DONE]'){sawDone=true;await reader.cancel().catch(()=>{});break stream}
          if(data){try{full+=JSON.parse(data).choices?.[0]?.delta?.content||''}catch{/* 忽略非法事件帧 */}}
        }
        reply.textContent=full;if(done)break
      }
      const notice=sawDone?'':'<p class="warn">连接提前中断，以上为已接收的部分回答。</p>';
      reply.innerHTML=renderObsidianMarkdown(full||(sawDone?'助教未返回文本。':''),{resolveAssetUrl:()=>null}).html+notice;decorate(reply)
    }catch(err){
      if(err.name==='AbortError')return;
      if(err instanceof TypeError){markOffline();tool.textContent=offlineMessage;return}
      reply.textContent=err.message
    }finally{
      try{reader?.releaseLock()}catch{}
      if(ask.isConnected)ask.disabled=false;
    }
  }
  $$('.preset').forEach(b=>b.onclick=()=>send(b.textContent));ask.onclick=()=>send(prompt.value)
}
