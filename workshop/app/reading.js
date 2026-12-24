'use strict';
(()=>{
 const $=k=>document.getElementById(k),ticket=location.hash.slice(1);
 history.replaceState(null,'','/reading.html');
 let closed=false,source='',timer;
 async function call(op){
  const r=await fetch('/api/reading',{method:'POST',headers:{'X-Reading':ticket},body:JSON.stringify({op}),keepalive:op==='drop'});
  if(!r.ok)throw Error('Сеанс закрыт или страница недоступна');
  return r.json()
 }
 function stop(reason='Сеанс закрыт'){
  if(closed)return;
  closed=true;clearInterval(timer);$('origin').textContent='Mango · Чтение';
  $('status').textContent=reason;$('article').replaceChildren();$('tools').hidden=true;$('quote').value='';
  call('drop').catch(()=>{})
 }
 for(const event of ['pagehide','hashchange','popstate'])addEventListener(event,()=>stop());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 $('cancel').onclick=()=>stop();
 const redact=s=>s.slice(0,2000).split(/\r?\n/).map(l=>/@|парол|pin\b|password|secret|bearer|token|otp|cookie|ключ|cvv|(?:\d[ -]?){4}/i.test(l)?'[скрыто]':l).join('\n');
 $('take').onmousedown=e=>e.preventDefault();
 $('take').onclick=()=>{
  const s=getSelection();
  if(closed||document.hidden||s.rangeCount!==1||s.isCollapsed||!$('article').contains(s.getRangeAt(0).commonAncestorContainer))return;
  $('quote').value=redact(s.toString());$('save').hidden=$('quote').hidden=false;$('take').disabled=true
 };
 $('save').onclick=async()=>{
  try{
   await call('alive');if(closed||document.hidden)return;
   const note=redact($('quote').value.trim());if(!note)return;
   const link=document.createElement('a');link.download='Mango.mclip';
   link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'MangoClip/1',origin:source,note})],{type:'application/json'}));
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);stop('Заметка сохранена')
  }catch{stop()}
 };
 if(!ticket){stop();return}
 timer=setInterval(()=>call('alive').catch(()=>stop()),1500);
 call('read').then(v=>{
  if(closed||document.hidden){stop();return}
  source=v.origin;$('origin').textContent=source;$('status').textContent='Разовый доступ · до 60 секунд';
  $('article').textContent=v.body;$('tools').hidden=false
 }).catch(e=>stop(e.message))
})();
