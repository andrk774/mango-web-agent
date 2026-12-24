'use strict';
const get=id=>document.getElementById(id);
const yt='https://www.youtube.com';
const active=async()=> (await chrome.tabs.query({active:true,currentWindow:true}))[0];
async function read(tab){
  if(!tab)return null;
  try{return await chrome.tabs.sendMessage(tab.id,{type:'playback'})}catch{return null}
}
async function navigate(url){
  get('error').textContent='';
  try{
    if(!url)throw Error();
    const tab=await active();
    if((await read(tab))?.youtube)await chrome.tabs.update(tab.id,{url});
    else await chrome.tabs.create({url});
  }catch{get('error').textContent='Введите поисковый запрос или ссылку на YouTube.'}
}
for(const button of document.querySelectorAll('[data-path]')){
  button.onclick=()=>navigate(yt+button.dataset.path);
}
document.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  let text=get('q').value.trim();
  if(!text)return;
  if(/^(?:(?:www|m)\.)?youtube\.com\/|^youtu\.be\//i.test(text))text='https://'+text;
  navigate(/^[a-z][\w+.-]*:|^\/\//i.test(text)?youtubeAddress(text):yt+'/results?search_query='+encodeURIComponent(text));
};
let previous=null;
async function poll(){
  try{
    const tab=await active(), data=await read(tab);
    const hasVideo=data?.youtube&&Number.isFinite(data.time)&&Number.isFinite(data.frames);
    const diff=previous&&hasVideo?data.time-previous.time:0;
    const playing=!!(previous&&hasVideo&&data.playing&&previous.tab===tab.id&&
      diff>0&&diff<4&&data.frames>previous.frames);
    get('stats').hidden=!hasVideo;
    get('status').dataset.playing=String(playing);
    get('status').textContent=!hasVideo?'Откройте ролик на YouTube':data.ended?'Видео завершено':
      !data.playing?'Пауза':playing?'Идёт воспроизведение':'Ожидание кадров…';
    if(hasVideo){
      get('elapsed').textContent=Math.floor(data.time/60)+':'+String(Math.floor(data.time%60)).padStart(2,'0');
      get('frames').textContent=data.frames;
    }
    previous=hasVideo?{tab:tab.id,time:data.time,frames:data.frames}:null;
  }catch{previous=null;get('status').textContent='Ожидание вкладки YouTube';get('stats').hidden=true}
  finally{setTimeout(poll,900)}
}
poll();
