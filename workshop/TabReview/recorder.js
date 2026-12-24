'use strict';
// Executed only after explicit selection of this top-level document.
function recordHere(address) {
 if(location.href!==address||location.protocol!=='https:'||window.top!==window||document.visibilityState!=='visible')return false;
 if(globalThis.mangoEnd)globalThis.mangoEnd();
 const steps=[],panel=document.createElement('div'),shadow=panel.attachShadow({mode:'closed'});
 panel.style.cssText='position:fixed!important;top:14px!important;right:16px!important;z-index:2147483647!important;display:block!important;';
 const box=document.createElement('div');box.style.cssText='min-width:270px;padding:16px;border-radius:16px;background:#103c34;color:#fff;font:15px system-ui;box-shadow:0 8px 38px #0003';
 const info=document.createElement('div');box.append(info);
 function button(label,fn){
  const b=document.createElement('button');b.style.cssText='margin:9px 5px 0 0;padding:8px 12px;color:#17362e;border-radius:8px;background:white;border:0;cursor:pointer';
  b.textContent=label;b.onclick=e=>{if(e.isTrusted)fn()};box.append(b)
 }
 function update(){info.textContent='Mango · только выбор целей · '+steps.length+' / 12'}
 let timeout,watch;
 function stop(){
  document.removeEventListener('click',pick,true);
  window.removeEventListener('pagehide',stop);document.removeEventListener('visibilitychange',hidden);
  clearTimeout(timeout);clearInterval(watch);panel.remove();delete globalThis.mangoEnd
 }
 function hidden(){if(document.hidden)stop()}
 function attributes(e){
  if(!e||e.closest('[data-private],[data-sensitive],[aria-secret],[contenteditable],form[autocomplete=off],iframe,[inert]')||e.disabled)return;
  const role=e.matches('a')?'link':e.matches('input[type=checkbox]')?'checkbox':e.matches('input,textarea')?'textbox':'button';
  if(e.matches('input:not([type=text],[type=search],[type=checkbox],:not([type])),[autocomplete*=password],[autocomplete*=cc-],[autocomplete=one-time-code]'))return;
  const name=(e.getAttribute('aria-label')||e.labels?.[0]?.innerText||e.innerText||e.placeholder||'').trim().replace(/\s+/g,' ').slice(0,120);
  if(name&&!/парол|pin\b|secret|password|ключ|код\s|api.key|token|otp|cvv|cvc|bearer|@|(?:\d[ -]?){4}/i.test(name))
   return {role,name,op:role==='textbox'?'fill':'click',...(role==='textbox'?{value:'Пример'}:{})}
 }
 const selector='button,a[href],input,textarea,[role=button]';
 function pick(ev){
  if(location.href!==address||!panel.isConnected){stop();return}
  if(ev.target===panel||!ev.isTrusted)return;
  const e=ev.target.closest(selector);
  if(!e)return;
  ev.preventDefault();ev.stopImmediatePropagation();
  if(steps.length>=12)return;
  const entry=attributes(e);
  if(!entry){info.textContent='Mango · защищённое или пустое поле';return}
  const matches=Array.from(document.querySelectorAll(selector)).filter(el=>{const a=attributes(el);return el.offsetWidth>0&&a?.role===entry.role&&a.name===entry.name});
  if(matches.length>1)entry.which=matches.indexOf(e)+1;
  steps.push(entry);update()
 }
 button('Отменить шаг',()=>{steps.pop();update()});
 button('Сохранить',()=>{
  if(location.href!==address||!steps.length){stop();return}
  const a=document.createElement('a');a.download='Mango.mroute';
  const u=URL.createObjectURL(new Blob([JSON.stringify({format:'MangoRoute/1',origin:location.origin,steps})],{type:'application/json'}));a.href=u;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);stop()
 });
 button('Стоп',stop);
 shadow.append(box);document.documentElement.append(panel);update();globalThis.mangoEnd=stop;
 document.addEventListener('click',pick,true);
 window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',hidden);
 timeout=setTimeout(stop,120000);watch=setInterval(()=>{if(location.href!==address||!panel.isConnected)stop()},150);
 return true
}
