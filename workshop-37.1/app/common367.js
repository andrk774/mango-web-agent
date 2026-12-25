'use strict';
const $=id=>document.getElementById(id),phone=!!window.MangoNative;
const node=(name,txt='',cls='')=>{const n=document.createElement(name);n.textContent=txt;n.className=cls;return n};
let alertTimer;
function notice(msg,err=false){$('alert').textContent=msg;$('alert').className=err?'err':'';clearTimeout(alertTimer);alertTimer=setTimeout(()=>$('alert').textContent='',5500)}
function guard(fn){return async e=>{try{await fn(e)}catch(err){notice(err.message,true)}}}
function click(id,fn){$(id).onclick=guard(fn)}
function button(s,fn,cls=''){const n=node('button',s,cls);n.onclick=guard(fn);return n}
const calls=new Map();let serial=0;
function native(action,p={}){
 return new Promise((resolve,reject)=>{
  const id=++serial;
  const timeout=setTimeout(()=>{calls.delete(id);reject(Error('Нет ответа телефона'))},40000);
  calls.set(id,v=>{clearTimeout(timeout);v.error?reject(Error(v.error)):resolve(v)});
  try{MangoNative.request(id,JSON.stringify({action,...p}))}catch(e){clearTimeout(timeout);calls.delete(id);reject(e)}
 })
}
window.nativeResult=(i,v)=>{calls.get(i)?.(v);calls.delete(i)};
if(phone){
 $('nav').replaceChildren(node('strong','Mango','brand'),button('Проекты',()=>MangoNative.projects()),button('Artex UI',()=>MangoNative.gallery()),button('Связь',()=>MangoNative.desk()))
}
let key367='';
if(!phone && ['lab367.html','deck367.html','hub37.html'].some(n=>location.pathname.endsWith('/'+n))){
 if(location.hash){sessionStorage.workshop=location.hash.slice(1);history.replaceState(null,'',location.pathname)}
 key367=sessionStorage.workshop||''
}
async function api(op,d){
 const r=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-Workshop':key367},body:JSON.stringify(d)});
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Перезапустите Центр из Mango');
 const v=await r.json();if(!r.ok||v.error)throw Error(v.error||'Проверьте доступ');return v
}
function b64(data){let s='';for(let i=0;i<data.length;i+=16384)s+=String.fromCharCode(...data.subarray(i,i+16384));return btoa(s)}
async function download(name,data){
 if(phone)return native('export',{name,body:b64(data)});
 const a=node('a');a.download=name;a.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function txt(name,s){return download(name,new TextEncoder().encode(s))}
function choices(id,fn){for(const b of $(id).querySelectorAll('button'))b.onclick=guard(()=>{for(const v of $(id).querySelectorAll('button'))v.setAttribute('aria-pressed',String(v===b));return fn(b.dataset.key)})}
