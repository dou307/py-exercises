import {$,$$,state,esc,load,save,showToast,detectService,validateStudyData,autoStarWrong,preference} from './core.js';

export function serviceCard(){
  return `<section class="panel serviceCard"><h2>${state.online?'本机伴随服务已连接':'未检测到本机服务'}</h2><p>在站点根目录打开 PowerShell，运行以下命令，保持窗口开启。授权浏览器访问本地网络后，即可使用笔记、判题与 AI 助手。</p><pre><code>.\\scripts\\start.ps1</code></pre><div class="row"><button id="copyLaunch">复制命令</button><button class="primary" id="retry">重新检测本机服务</button></div>${location.protocol==='file:'?'<p>文件模式仅支持离线自评。启动后请<a href="http://127.0.0.1:8767/app/">打开本机练习站</a>。</p>':''}</section>`;
}
export function bindService(){
  $('#copyLaunch').onclick=async()=>{
    try{await navigator.clipboard.writeText($('.serviceCard code').textContent);showToast('启动命令已复制')}
    catch{showToast('请手动复制命令')}
  };
  $('#retry').onclick=async ev=>{
    ev.currentTarget.disabled=true;await detectService();
    if(!state.online)showToast('未检测到本机服务，请检查启动窗口与网络权限');
    window.dispatchEvent(new Event('reconnect'));
  };
}
const prefix='pystudy:';
function snapshot(){
  const out={};
  for(const k of Object.keys(localStorage)){
    if(!k.startsWith(prefix))continue;
    try{out[k]=JSON.parse(localStorage.getItem(k))}catch{/* 跳过损坏项 */}
  }
  return out;
}
function validate(data){validateStudyData(data,state.byId)}
function replaceStudyData(data){
  const backup=snapshot();
  const write=values=>{
    for(const k of Object.keys(localStorage))if(k.startsWith(prefix))localStorage.removeItem(k);
    for(const [k,v] of Object.entries(values))localStorage.setItem(k,JSON.stringify(v));
  };
  try{write(data)}catch(err){write(backup);throw err}
  location.reload();
}
export function settings(){
  $('main').innerHTML=`<h1>设置与数据</h1><div class="grid two"><section class="panel"><h2>刷题偏好</h2><form id="goalForm" class="row"><label for="goal">每日目标</label><input type="number" id="goal" aria-label="每日目标" required min="1" max="999" value="${esc(load('dailyGoal',20))}"> 题 <button class="primary">保存目标</button></form><label class="row settingToggle"><input type="checkbox" id="autoStarWrong" ${autoStarWrong()?'checked':''}><span>做错后自动收藏到收藏夹</span></label></section>
  <section class="panel"><h2>学习进度</h2><p>仅保存于当前浏览器与站点。备份含草稿、答题记录、模考和偏好设置，请妥善保管。</p><div class="row"><button id="exportData">导出 JSON</button><button id="importData">导入 JSON</button><input type="file" id="backup" accept=".json" hidden><button class="wrong" id="clearData">清空本地进度</button></div></section></div>${serviceCard()}`;
  bindService();
  $('#goalForm').onsubmit=ev=>{ev.preventDefault();if(save('dailyGoal',$('#goal').valueAsNumber))showToast('每日目标已更新')};
  $('#autoStarWrong').onchange=ev=>{
    if(preference('autoStarWrong',ev.target.checked))showToast(ev.target.checked?'已开启做错自动收藏':'已关闭做错自动收藏');
    else ev.target.checked=autoStarWrong();
  };
  $('#exportData').onclick=()=>{
    const file=document.createElement('a');file.download='pystudy.json';file.href=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));file.click();setTimeout(()=>URL.revokeObjectURL(file.href),1000);
  };
  $('#importData').onclick=()=>$('#backup').click();
  $('#backup').onchange=async ev=>{
    const file=ev.target.files[0];if(!file)return;ev.target.value='';
    try{const data=JSON.parse(await file.text());validate(data);if(confirm('确定用备份替换当前进度、草稿和进行中的考试？'))replaceStudyData(data)}
    catch{showToast('导入失败，请检查备份格式和存储空间')}
  };
  $('#clearData').onclick=()=>{if(confirm('确定清空本站学习记录、草稿、考试及设置？')&&confirm('此操作无法撤销，确认已备份并清空？'))replaceStudyData({})};
}
