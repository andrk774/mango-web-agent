'use strict';
function publicPage(s){
 const u=new URL(s);
 return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)&&!/\.(local|internal|localhost|lan|home|arpa|test|invalid|corp|onion)$/i.test(u.hostname);
}
function clipSelection(address){
 if(location.href!==address||window.top!==window||document.visibilityState!=='visible')return '';
 const s=window.getSelection();
 if(!s||s.isCollapsed||s.rangeCount!==1)return '';
 const r=s.getRangeAt(0),node=r.commonAncestorContainer;
 const hidden='[data-private],[data-sensitive],[aria-secret],input,select,textarea,[contenteditable],[role=textbox],iframe,object,script,style,template';
 if((node.nodeType===1?node:node.parentElement)?.closest(hidden)||document.activeElement?.closest(hidden))return '';
 for(const el of document.querySelectorAll(hidden))if(r.intersectsNode(el))return '';
 return s.toString().trim().slice(0,2000)
}
function masked(text){
 return text.split(/\r?\n/).map(line=>/password|pin\b|passwd|otp|код\s+подтверждения|cvv|cvc|парол|api.key|secret|cookie|token|bearer|@|(?:\d[- ]?){4}/i.test(line)?'[скрыто]':line).join('\n')
}
if(typeof module!=='undefined')module.exports={publicPage,clipSelection,masked};
else {
 const el=id=>document.getElementById(id);
 let tab,expired=false,spent=false;
 function revoke(){
  el('record').disabled=true;expired=true;tab=null;el('content').value='';el('draft').hidden=true;el('read').disabled=true;
  el('hint').textContent='Доступ закрыт. Для нового выделения откройте расширение снова.'
 }
 async function active(){return (await chrome.tabs.query({active:true,currentWindow:true}))[0]}
 async function valid(){
  if(!tab||expired)throw Error('Доступ закрыт.'); const next=await active();
  if(expired||next.id!==tab.id||next.url!==tab.url){revoke();throw Error('Страница изменилась. Откройте расширение повторно.')}
 }
 const safe=fn=>async()=>{try{await fn()}catch(e){revoke();el('hint').textContent=e.message}};
 el('exit').onclick=revoke;
 chrome.tabs.onUpdated.addListener((id,delta)=>{if(tab&&tab.id===id&&(delta.url||delta.status==='loading'))revoke()});
 chrome.tabs.onActivated.addListener(revoke);
 window.addEventListener('pagehide',revoke);
 safe(async()=>{
  tab=await active();
  if(!tab?.url||!publicPage(tab.url))throw Error('Выберите публичную HTTPS-страницу.');
  el('site').textContent=new URL(tab.url).origin;
  el('read').disabled=false;el('record').disabled=false;setTimeout(revoke,60000)
 })();
 el('record').onclick=safe(async()=>{
  if(spent)return;spent=true;await valid();
  const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:recordHere,args:[tab.url]});
  if(!result.result)throw Error('Вкладка изменилась');
  window.close()
 });
 el('read').onclick=safe(async()=>{
  if(spent)return;spent=true;el('read').disabled=true;await valid();
  const [res]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:clipSelection,args:[tab.url]});
  await valid();
  if(!res?.result)throw Error('Нет подходящего выделения. Выберите обычный текст на странице.');
  el('content').value=masked(res.result);el('draft').hidden=false;
  el('hint').textContent='Проверьте данные перед сохранением. Добавится только адрес сайта без пути и параметров.'
 });
 el('save').onclick=safe(async()=>{
  await valid();if(el('draft').hidden)return;
  const note=masked(el('content').value.trim().slice(0,2000));
  if(!note)throw Error('Пустая заметка');
  const data={format:'MangoClip/1',origin:new URL(tab.url).origin,note};
  const a=document.createElement('a');a.download='Mango.mclip';
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);revoke()
 })
}
