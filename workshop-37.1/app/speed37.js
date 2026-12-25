'use strict';
const $=id=>document.getElementById(id),time=()=>performance.now();
let key=location.hash.slice(1);
history.replaceState(null,'','/');
async function request(path,body){
 const r=await fetch('/'+path,{method:'POST',headers:{'X-Speed':key},body,cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Код уже использован или канал закрыт');
 if(path==='down'){if((await r.arrayBuffer()).byteLength!==1048576)throw Error('Неполные данные');return}
 return r.json()
}
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
function fail(e){$('message').textContent=e.message+'. Создайте новый QR на ПК.';$('go').disabled=true}
function line(label,v,unit){const p=document.createElement('p');p.textContent=label+' · '+v.toFixed(2)+' '+unit;$('numbers').append(p)}
async function ping(){const t=time();await request('ping');return time()-t}
async function start(){
 $('go').disabled=true;$('message').textContent='Проверяем задержку';
 const p=[],busy=[],size=1048576,data=new Uint8Array(size);
 for(let i=0;i<size;i+=65536)crypto.getRandomValues(data.subarray(i,i+65536));
 await ping();for(let i=0;i<9;i++)p.push(await ping());
 const result={ping:median(p),jitter:p.slice(1).reduce((s,x,i)=>s+Math.abs(x-p[i]),0)/(p.length-1)};
 line('Задержка',result.ping,'мс');line('Джиттер',result.jitter,'мс');
 for(const dir of ['down','up']){
  const name=dir==='down'?'Приём':'Отдача';$('message').textContent=name;
  const t=time();
  for(let i=0;i<4;i++){
   const batch=await Promise.all([request(dir,dir==='up'?data:undefined),request(dir,dir==='up'?data:undefined),ping()]);
   busy.push(batch[2]);$('bar').value+=2
  }
  result[dir]=size*8*8/(Math.max(1,time()-t)*1000);line(name,result[dir],'Мбит/с')
 }
 result.busy=median(busy);line('Под нагрузкой',result.busy,'мс');
 await request('finish',JSON.stringify(result));$('message').textContent='Измерение завершено';$('go').hidden=true
}
$('go').onclick=()=>start().catch(fail);
request('join').then(r=>{key=r.key;$('message').textContent='Связь установлена';$('go').disabled=false}).catch(fail)
