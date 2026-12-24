'use strict';
const $=s=>document.querySelector(s),CHUNK=98304,peers=new Set();
const wait=n=>new Promise(resolve=>setTimeout(resolve,n));
function notice(text=''){$('#notice').textContent=text;$('#notice').hidden=!text}
async function call(body,keepalive=false){
 const r=await fetch('command',{method:'POST',headers:{'X-Mango':'1','Content-Type':'application/json'},keepalive,
  body:JSON.stringify(body),cache:'no-store',signal:keepalive?undefined:AbortSignal.timeout(15000)});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(new Error(d.detail||'Проверьте локальное подключение.'),{status:r.status});
 return d
}
function element(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
function count(){
 const n=peers.size;
 $('#empty').hidden=n>0;$('#add').disabled=n>=4;
 $('#peers').textContent=n?'Сеансы · '+n+' из 4':'Нет подключений'
}
function encode(bytes){
 let s='';
 for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return btoa(s)
}
const labels={assist:'Подсказки · подключите с отдельной страницы Artex',file:'Файлы',clip:'Текст',voice:'Artex',screen:'Экран ПК',service:'Диагностика'};
function attach(invite){
 const card=$('#card').content.firstElementChild.cloneNode(true);
 const find=s=>card.querySelector(s),show=(s,on)=>find(s).hidden=!on;
 const send=(op,d={},exit=false)=>call({target:'center',op,token:invite.token,...d},exit);
 const field=s=>find('.'+s);
 let closed=false,current={},stream=null,upload=null,changing=false;
 const deadline=Date.now()+120000;
 const error=t=>field('error').textContent=t;
 const act=(s,fn)=>{
  const item=field(s);item.onclick=async()=>{
   if(item.disabled)return;
   item.disabled=true;error('');
   try{await fn()}catch(e){error(e.message)}finally{item.disabled=false}
  }
 };
 function stopScreen(){
  if(!stream)return;
  stream.getTracks().forEach(t=>t.stop());stream=null;
  find('video').srcObject=null;show('video',false);
  field('share').textContent='Выбрать окно ПК';
  if(!closed)send('frame',{data:null}).catch(()=>{})
 }
 function close(remote=false,exit=false){
  if(closed)return;
  closed=true;stopScreen();card.remove();peers.delete(close);count();
  if(!remote)send('stop',{},exit).catch(()=>{})
 }
 peers.add(close);$('#cards').prepend(card);count();
 field('qr').src=invite.qr;field('proof').textContent='Отпечаток · '+invite.check;
 field('address').textContent='ПК · '+invite.host;
 act('exportReport',()=>{
  if(!current.report)return;
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(current.report)],{type:'application/json'}));
  link.download='Mobile-Service.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),15000)
 });
 act('end',()=>close());
 act('allow',async()=>{
  const scopes=Array.from(card.querySelectorAll('.rights input:checked'),x=>x.value);
  if(current.state==='ready'&&!/^\d{6}$/.test(field('code').value))throw Error('Введите шесть цифр с телефона.');
  changing=true;
  try{render(await send('allow',{scopes,approved:true,code:field('code').value}));field('code').value=''}
  finally{changing=false}
 });
 function render(d){
  if(closed)return;
  const live=d.state==='live';
  show('.invite',d.state==='invite');show('.settings',d.state!=='invite');
  field('time').textContent='Сканируйте в Mobile Bridge · осталось '+Math.max(0,Math.ceil((deadline-Date.now())/1000))+' с';
  if(d.state!=='invite'){
   field('qr').removeAttribute('src');
   field('name').textContent=d.name;
   field('address').textContent=invite.host+' · '+invite.check+' · '+(live?'Подключено':'Сверьте код');
   if(current.state!==d.state){
    field('rights').replaceChildren();
    for(const n of d.offered){
     const l=document.createElement('label'),c=document.createElement('input');
     c.type='checkbox';c.value=n;c.disabled=n==='assist';c.checked=d.scopes.includes(n);l.append(c,labels[n]);field('rights').append(l)
    }
    field('allow').textContent=live?'Применить разрешения':'Подключить';
    show('.code',!live);
    field('info').textContent=live?'Снимите галочку и примените, чтобы отозвать доступ.':field('info').textContent;
   }
  }
  const has=n=>live&&d.scopes.includes(n);
  show('.service',has('service'));
  show('.exportReport',!!d.report);
  field('serviceInfo').textContent=d.report?d.report.model+' · откройте сохранённый JSON в Mobile Service.':'На телефоне нажмите «Отправить отчёт».';
  show('.files',has('file'));show('.notes',has('clip'));show('.screen',has('screen'));show('.voice',has('voice'));
  if(!has('screen'))stopScreen();
  if(!has('clip'))field('entry').value='';
  show('.incoming',!!d.incoming);
  field('filename').textContent=d.incoming?d.incoming.name+' · '+d.incoming.size.toLocaleString('ru-RU')+' Б':'';
  if(!has('file')||d.pending===undefined&&!upload?.busy)upload=null;
  field('pending').textContent=d.pending?'Ожидает сохранения на телефоне.':'';
  show('.cancel',!!upload);
  show('.received',!!d.note);
  find('pre').textContent=d.note?.text||'';
  field('send').textContent=d.clipPending?'Ожидает приёма на телефоне':'Передать текст';
  current=d
 }
 act('send',async()=>{
  const text=field('entry').value;
  if(!text.trim())throw Error('Введите текст.');
  await send('text',{text});if(field('entry').value===text)field('entry').value=''
 });
 act('copy',async()=>{
  const note=current.note;if(!note)return;
  await navigator.clipboard.writeText(note.text);await send('clear',{id:note.id})
 });
 act('discard',()=>send('clear',{id:current.note.id}));
 act('drop',()=>send('drop',{id:current.incoming.id}));
 act('cancel',async()=>{const x=upload;upload=null;if(x)await send('cancel',{id:x.id})});
 field('pick').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  if(upload||f.size>33554432){error('Дождитесь приёма файла. Допустимый размер до 32 МиБ.');return}
  error('');const bar=find('progress');let x;
  try{
   x=await send('put',{name:f.name,size:f.size});x.busy=true;upload=x;
   bar.hidden=false;bar.value=0;
   for(let i=0;i<f.size;i+=CHUNK){
    if(closed||upload!==x)return;
    const bytes=new Uint8Array(await f.slice(i,i+CHUNK).arrayBuffer());
    await send('chunk',{id:x.id,offset:i,data:encode(bytes)});
    bar.value=(i+bytes.length)/f.size
   }
   x.busy=false
  }catch(e){
   if(x&&upload===x){upload=null;send('cancel',{id:x.id}).catch(()=>{})}
   error(e.message)
  }finally{bar.hidden=true}
 };
 act('save',async()=>{
  const f=current.incoming;if(!f)return;
  const parts=[];let n=0;
  while(n<f.size){
   if(closed)return;
   const res=await send('read',{id:f.id,offset:n});
   const bytes=Uint8Array.from(atob(res.data),x=>x.charCodeAt(0));
   if(!bytes.length||bytes.length>f.size-n)throw Error('Неполный файл.');
   parts.push(bytes);n+=bytes.length
  }
  const a=document.createElement('a');
  const url=URL.createObjectURL(new Blob(parts,{type:'application/octet-stream'}));
  a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  await send('drop',{id:f.id})
 });
 act('share',async()=>{
  if(stream){stopScreen();return}
  if(!navigator.mediaDevices?.getDisplayMedia)throw Error('Откройте Mango в Chrome или Edge на самом ПК.');
  const s=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:12,max:15}},audio:false});
  if(closed||!current.scopes.includes('screen')){s.getTracks().forEach(t=>t.stop());return}
  stream=s;
  const v=find('video'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  s.getVideoTracks()[0].onended=()=>{if(stream===s)stopScreen()};
  v.srcObject=s;v.hidden=false;field('share').textContent='Завершить показ';
  try{await v.play()}catch(e){stopScreen();throw e}
  (async()=>{
   try{
    while(!closed&&stream===s){
     const w=v.videoWidth,h=v.videoHeight;
     if(w&&h){
      const scale=Math.min(1,1280/Math.max(w,h));
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);ctx.drawImage(v,0,0,canvas.width,canvas.height);
      let data;
      for(const quality of [.7,.43,.22,.1]){
       data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
       if(data.length<=180000)break
      }
      if(data.length<=180000)await send('frame',{data})
     }
     await wait(85)
    }
   }catch(e){if(stream===s){stopScreen();error(e.message)}}
  })()
 });
 (async()=>{
  while(!closed){
   try{
    const old=current;
    const d=await send('status');
    if(!changing&&old===current)render(d)
   }catch(e){
    if(e.status===410||e.status===403){notice('Связь с '+(current.name||'телефоном')+' завершена.');close(true);break}
    stopScreen();error('Нет ответа от Mango. Проверьте соединение.')
   }
   await wait(700)
  }
 })()
}
$('#add').onclick=async()=>{
 notice();$('#add').disabled=true;
 try{attach(await call({target:'center',op:'new',approved:true,ip:$('#ip').value.trim()}))}
 catch(e){notice(e.message)}finally{count()}
};
$('#usb').onclick=async()=>{
 const area=$('#usbList');area.replaceChildren();notice();$('#usb').disabled=true;
 try{
  const {items}=await call({target:'usb',op:'list'});
  if(!items.length)area.append(element('p','Пока нет устройств. Проверьте USB-кабель и драйвер.'));
  for(const device of items){
   const block=document.createElement('div');area.append(block);
   block.append(element('strong',device.label),element('p',device.serial));
   if(!device.ready){block.append(element('p','Подтвердите доступ на телефоне и повторите поиск.'));continue}
   for(const control of [false,true]){
    const b=element('button',control?'Управлять':'Смотреть');
    block.append(b);b.onclick=async()=>{
     if(!window.confirm((control?'Показывать экран и управлять мышью и клавиатурой':'Показывать экран без ввода')+' · '+device.label+'?'))return;
     try{await call({target:'usb',op:'open',serial:device.serial,control,approved:true});notice('Запрошен запуск scrcpy. Для завершения закройте его окно.')}
     catch(e){notice(e.message)}
    }
   }
  }
 }catch(e){area.append(element('p',e.message))}finally{$('#usb').disabled=false}
};
addEventListener('pagehide',()=>{for(const close of peers)close(false,true)});
call({cmd:'state',interfaces:true}).then(d=>{
 for(const ip of d.ips||[])$('#ips').append(new Option(ip,ip));
 if(!$('#ip').value)$('#ip').value=d.ips?.[0]||''
}).catch(e=>notice(e.message))
