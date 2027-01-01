'use strict';
(() => {
 const el=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)];
 const C=Motion374, art=MangoArt374, out=MangoExport374, mobile=window.MangoMobile374;
 const preview=el('preview'), ctx=preview.getContext('2d');
 const status=(text,error=false)=>{el('status').textContent=text;el('status').className=error?'error':''};
 const guard=fn=>async e=>{
   try{await fn(e)}catch(err){
     status(err.name==='AbortError'?'Операция отменена.':err.message||'Не удалось выполнить действие.',true);
   }
 };
 const click=(id,fn)=>el(id).onclick=guard(fn);
 const btn=(text,fn)=>{const b=document.createElement('button');b.textContent=text;b.onclick=guard(fn);return b};
 const press=(b,yes)=>b.setAttribute('aria-pressed',String(yes));
 const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
 const demo=JSON.parse(el('sample').textContent).join('\n');
 let p={version:1,ratio:'16:9',name:'Первые лучи',transition:'fade',captions:true,scenes:C.plan(demo)};
 let time=0,index=0,playing=false,timer,origin,context,track,player,undo,revision,identity;
 const here=()=>p.scenes[index];
 const total=()=>C.duration(p);
 const pos=()=>C.clamp((time-C.start(p,index))/here().seconds,0,1);
 // PNG data are immutable. Preserve the shared reference used by the decoder across undo and edits.
 const clone=v=>{
   if(v.frames){const {frames,...rest}=v;return {...clone(rest),frames}}
   return typeof structuredClone==='function'?structuredClone(v):JSON.parse(JSON.stringify(v));
 };
 let sequence=0,currentEdit=0,savedEdit=0;
 const take=()=>{
   undo={p:clone(p),time,track,currentEdit,script:el('script').value};
   currentEdit=++sequence;el('undo').disabled=false;
 };
 const sceneScript=()=>p.scenes.map(s=>s.title+' | '+s.text).join('\n');
 const project=()=>({...p,script:el('script').value});
 function discardFrames(q){delete q.frames;q.version=1}
 function stop(){
   if(player){player.stop();player.disconnect();player=null}
   cancelAnimationFrame(timer);playing=false;el('play').textContent='';el('play').setAttribute('aria-label','Воспроизвести');
 }
 function sound(){
   context??=new AudioContext({sampleRate:24000});
   return context;
 }
 function paint(draft=false){
   if(draft){
     const camera=C.camera(here().keys,pos());
     const {keys}=here();
     const key=readCam();
     here().keys=[{...camera,...key,t:0}];
     try{C.frame(ctx,p,time,true)}finally{here().keys=keys}
   }else C.frame(ctx,p,time,!playing&&!el("move").hidden);
   el('time').value=clock(time);el('seek').value=time;
 }
 function tab(id){
   for(const b of all('[data-tab]')){
     const on=b.dataset.tab===id;
     press(b,on);el(b.dataset.tab).hidden=!on;
   }
   setCam();paint();
 }
 all('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
 function syncCam(cam){
   el('x').value=Math.round(cam.x*100);el('y').value=Math.round(cam.y*100);
   el('zoom').value=Math.round(cam.z*100);el('zoomV').value=el('zoom').value+'%';
 }
 function setCam(){
   const t=pos();
   el('position').value=Math.round(t*100);el('percent').value=el('position').value+'%';
   syncCam(C.camera(here().keys,t));
 }
 const readCam=()=>({x:+el('x').value/100,y:+el('y').value/100,z:+el('zoom').value/100,t:+el('position').value/100});
 const paletteOf=a=>a.id.split('-')[0];
 const palettes=art.styles.filter((a,i,list)=>list.findIndex(b=>paletteOf(a)===paletteOf(b))===i);
 let modelControls;
 function select(){
   const s=here();
   all('#timeline button').forEach((b,k)=>press(b,index===k));
   const current=el('timeline').children[index];
   if(current){
     const track=el('timeline');
     if(current.offsetLeft-track.offsetLeft<track.scrollLeft || current.offsetLeft-track.offsetLeft+current.offsetWidth>track.scrollLeft+track.clientWidth)
       track.scrollLeft=current.offsetLeft-track.offsetLeft-6;
   }
   el('left').disabled=el('prev').disabled=index===0;
   el('right').disabled=el('next').disabled=index===p.scenes.length-1;
   el('delete').disabled=p.scenes.length===1;
   el('inspector').textContent='Сцена '+(index+1);
   const model=s.subject==='turntable';
   const unused=!!p.frames&&!p.scenes.some(item=>item.subject==='turntable');
   el('turntable').hidden=!model&&!unused;
   el('discard3D').hidden=!unused;
   if(unused)el('turntable').textContent='В проекте остались кадры Forma 3D. Выберите «Модель Forma 3D» в списке иллюстраций или уберите кадры перед сохранением.';
   if(model)el('turntable').textContent='Forma 3D · '+p.frames.length+' кадров. Настройте направление вращения и фон. Масштаб меняется во вкладке «Камера».';
   el('remix').hidden=model;
   el('styleName').textContent=model?'Палитра фона':'Художественный стиль';
   if(model!==modelControls){
     modelControls=model;
     el('motion').replaceChildren(...Object.entries(model?C.turns:C.motions).map(([v,label])=>new Option(label,v)));
     el('style').replaceChildren(...(model?palettes:art.styles).map(a=>new Option(model?a.label.split(' · ')[0]:a.label,a.id)));
   }
   for(const id of ['seconds','text','title','subject','motion','style'])el(id).value=s[id];
   if(model)el('style').value=palettes.find(a=>paletteOf(a)===s.style.split('-')[0]).id;
   el('captions').checked=p.captions;el('chart').hidden=s.subject!=='chart';el('values').value=s.values.join(' ');
   el('swatches').replaceChildren(...art.styles.find(a=>a.id===s.style).colors.map(color=>{
     const item=document.createElement('span');item.style.backgroundColor=color;return item;
   }));
   el('keys').replaceChildren(...s.keys.map((k,i)=>{
     const row=document.createElement('div');row.className='row';
     row.append(btn('◆ '+Math.round(k.t*100)+'% · ×'+k.z,()=>position(k.t)),btn('Убрать',()=>change(q=>q.scenes[index].keys.splice(i,1))));
     return row;
   }));
   setCam();
 }
 function seek(t){
   time=C.clamp(t,0,total());
   const next=C.at(p,time).i;
   if(next!==index){index=next;select()}else setCam();
   paint();
 }
 function position(u){
   stop();
   seek(C.start(p,index)+here().seconds*(u===1?.99999999:u));
 }
 function jump(i){
   stop();seek(C.start(p,i));
 }
 function thumbnail(i){
   const s=p.scenes[i],b=el('timeline').children[i],c=b.querySelector('canvas');
   C.illustration(c.getContext('2d'),p,s,.8);
   b.querySelector('span').textContent=s.title||s.text||'Сцена';
   b.querySelector('small').textContent=String(+s.seconds.toFixed(1))+' с';
 }
 function ui(){
   el('name').value=p.name;el('transition').value=p.transition;
   [preview.width,preview.height]=C.ratios[p.ratio];
   all('[data-ratio]').forEach(b=>press(b,b.dataset.ratio===p.ratio));
   el('count').textContent=p.scenes.length;
   const option=el('subject').querySelector('[value="turntable"]');
   if(!p.frames)option?.remove();
   else if(!option)el('subject').add(new Option('Модель Forma 3D','turntable'));
   el('timeline').replaceChildren(...p.scenes.map((s,i)=>{
     const b=btn('',()=>{jump(i);tab('scene')});
     const thumb=document.createElement('canvas'),k=document.createElement('strong');
     thumb.width=300;thumb.height=150;k.textContent=String(i+1).padStart(2,'0');
     b.append(thumb,k,document.createElement('span'),document.createElement('small'));
     return b;
   }));
   p.scenes.forEach((s,i)=>thumbnail(i));
   el('total').value=clock(Math.ceil(total()-.00001));el('seek').max=total();
   el('audioInfo').textContent=track?'Дорожка · '+track.label+' · '+total().toFixed(1)+' с':'Звуковой дорожки нет';
   el('mute').hidden=!track;
   index=C.at(p,time).i;
   select();seek(time);
 }
 function change(edit,affectsSound=false,to=null){
   stop();const q=clone(p);edit(q);
   if(el('status').classList.contains('error'))status('Изменение применено.');
   let checked;
   try{checked=C.validate(q)}catch(err){ui();throw err}
   take();p=checked;
   if(affectsSound&&track){track=null;status('Сцены изменились. Для синхронизации добавьте звук заново.')}
   if(to!=null)time=C.start(p,to);
   time=Math.min(time,total());ui();
 }
 click('undo',()=>{
   if(!undo)return;
   stop();({p,time,track,currentEdit}=undo);el('script').value=undo.script;undo=null;el('undo').disabled=true;ui();status('Изменение отменено.');
 });
 for(const a of art.subjects)el('subject').add(new Option(a.label,a.id));
 for(const b of all('[data-ratio]'))b.onclick=()=>change(q=>q.ratio=b.dataset.ratio);
 for(const id of ['style','subject','motion'])el(id).onchange=guard(()=>change(q=>{
   const s=q.scenes[index];
   if(id==='subject'){
     if(el(id).value==='turntable')s.motion='turn';
     else if(s.subject==='turntable')s.motion='pan';
   }
   s[id]=el(id).value;
 }));
 for(const id of ['text','title','name','script']){
   const field=el(id);
   let edited=false,initial;
   field.onfocus=()=>{stop();edited=false;initial=field.value};
   field.oninput=()=>{
     if(!edited){take();if(id==='script')undo.script=initial;edited=true}
     if(id==='script')return;
     if(id==='name')p.name=field.value;
     else{
       here()[id]=field.value;
       if(id==='text'&&track){track=null;el('mute').hidden=true;el('audioInfo').textContent='Звуковой дорожки нет';status('Текст изменился. Запишите голос ещё раз.')}
       thumbnail(index);paint();
     }
   };
 }
 el('transition').onchange=()=>change(q=>q.transition=el('transition').value);
 el('captions').onchange=()=>change(q=>q.captions=el('captions').checked);
 for(const id of ['seconds','values','motion','subject','style'])el(id).onfocus=stop;
 el('seconds').onchange=guard(()=>{
   const n=+el('seconds').value;
   if(n<.4||total()-here().seconds+n>120.00001){
     el('seconds').value=here().seconds;
     throw Error('Сцена должна длиться от 0,4 с, весь ролик — до 120 с.');
   }
   change(q=>q.scenes[index].seconds=n,true,index);
 });
 el('values').onchange=guard(()=>{
   const values=el('values').value.trim().split(/[;\s]+/).filter(Boolean).map(v=>Number(v.replace(',','.')));
   if(values.length>12||values.some(v=>!Number.isFinite(v)||Math.abs(v)>1000000)){
     el('values').value=here().values.join(' ');
     throw Error('Укажите до 12 чисел от −1 000 000 до 1 000 000 через пробел.');
   }
   change(q=>q.scenes[index].values=values);
 });
 click('remix',()=>change(q=>q.scenes[index].seed=Math.floor(Math.random()*2147483647)));
 click('apply',()=>change(q=>q.scenes.forEach(s=>s.style=here().style)));
 click('discard3D',()=>change(discardFrames));
 click('delete',()=>change(q=>{
   const [removed]=q.scenes.splice(index,1);
   if(removed.subject==='turntable'&&!q.scenes.some(s=>s.subject==='turntable'))discardFrames(q);
 },true,Math.min(index,p.scenes.length-2)));
 click('add',()=>{change(q=>q.scenes.splice(index+1,0,C.plan('Новая сцена',here().style)[0]),true,index+1);tab('scene')});
 click('copy',()=>change(q=>q.scenes.splice(index+1,0,clone(here())),true,index+1));
 for(const [id,d] of [['left',-1],['right',1]])click(id,()=>change(q=>{
   const [s]=q.scenes.splice(index,1);q.scenes.splice(index+d,0,s);
 },true,index+d));
 click('prev',()=>jump(Math.max(0,index-1)));click('next',()=>jump(Math.min(index+1,p.scenes.length-1)));
 el('seek').oninput=e=>{stop();seek(+e.target.value)};
 el('position').oninput=e=>position(+e.target.value/100);
 for(const id of ['x','y','zoom'])el(id).oninput=()=>{stop();el('zoomV').value=el('zoom').value+'%';paint(true)};
 click('put',()=>{
   const key=readCam();
   change(q=>{const s=q.scenes[index];s.keys=s.keys.filter(k=>k.t!==key.t).concat(key).sort((a,b)=>a.t-b.t)});
   position(key.t);
 });
 async function play(){
   if(playing){stop();return}
   if(time>=total()-.001)seek(0);
   if(track){
     const audio=sound();await audio.resume();player=audio.createBufferSource();
     player.buffer=track.buffer;player.connect(audio.destination);player.start(0,time);
   }
   playing=true;el('play').textContent='Ⅱ';el('play').setAttribute('aria-label','Пауза');
   origin=performance.now()-time*1000;
   const tick=()=>{seek((performance.now()-origin)/1000);if(time>=total())stop();else timer=requestAnimationFrame(tick)};
   tick();
 }
 click('play',play);click('preview',play);
 document.addEventListener('keydown',guard(e=>{
   if(!document.body.classList.contains('video382')&&e.code==='Space'&&!e.repeat&&!document.querySelector('dialog[open]')&&!e.target.closest('button,input,textarea,select')){
     e.preventDefault();return play();
   }
 }));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 function generate(){
   const scenes=C.plan(el('script').value,here().style);
   change(q=>{discardFrames(q);q.scenes=scenes;q.name=scenes[0].title.slice(0,64)},true,0);
   tab('scene');status('Раскадровка готова. Выберите сцену для правки.');
 }
 click('generate',generate);
 click('fromScenes',()=>{take();el('script').value=sceneScript()});
 click('example',()=>{take();el('script').value='Как растёт проект | Идея начинается с заметки.\nОт замысла до запуска | Три этапа большого процесса.\nДинамика продаж | Продажи за три месяца составили 15, 32 и 48 тысяч.'});
 function dialog(id){
   stop();el(id).showModal();
 }
 for(const button of all('.close'))button.onclick=()=>button.closest('dialog').close();
 click('project',()=>dialog('menu'));
 function back(){
   const modal=document.querySelector('dialog[open]');
   if(modal){if(modal.id==='wait')el('cancel').click();else modal.close();return}
   stop();
   if(currentEdit!==savedEdit&&!confirm('Выйти из студии без сохранения изменений?'))return;
   if(mobile)mobile.close();else location.href='hub37.html';
 }
 window.mangoBack375=back;
 window.pauseMotion382=stop;
 click('back',back);
 async function busy(title,fn){
   const ctrl=new AbortController(),bar=el('wait').querySelector('progress');
   el('activity').textContent=title;bar.value=0;el('notice').textContent='';
   dialog('wait');
   const cancel=()=>{ctrl.abort();el('notice').textContent='Останавливаем…'};
   el('wait').oncancel=e=>{e.preventDefault();cancel()};el('cancel').onclick=cancel;
   try{await fn(ctrl.signal,v=>bar.value=v)}finally{el('wait').close()}
 }
 async function saveFile(blob,suffix,signal){
   const name='Mango-'+(p.name.trim().replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,50)||'Film')+'.'+suffix;
   if(mobile){if(!await mobile.save(name,blob,signal)){status('Сохранение отменено.');return false}}
   else{
     const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();
     setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   }
   status('Готово · '+name+' · '+(blob.size/1048576).toFixed(2)+' МиБ');
   return true;
 }
 async function render(format){
   el('formats').close();
   await busy('Экспорт '+format.toUpperCase(),async(signal,onProgress)=>{
     const canvas=document.createElement('canvas');[canvas.width,canvas.height]=C.ratios[p.ratio];
     const cx=canvas.getContext('2d'),draw=t=>C.frame(cx,p,t);
     if(format==='png')cx.drawImage(preview,0,0);else draw(0);
     if(['mp4','webm'].includes(format))el('notice').textContent='Не сворачивайте приложение во время записи.';
     const blob=await out.render({format,canvas,duration:total(),draw,audio:track?.buffer||null,onProgress,signal});
     signal.throwIfAborted();await saveFile(blob,format,signal);
   });
 }
 click('toVideo382',async()=>{
   const format=out.formats(!!track).find(f=>f==='mp4'||f==='webm');
   if(!format)throw Error('Видеокодеки недоступны.');
   let file;
   await busy('Подготовка сцен для монтажа',async(signal,onProgress)=>{
     const canvas=document.createElement('canvas');[canvas.width,canvas.height]=C.ratios[p.ratio];
     const cx=canvas.getContext('2d');
     const blob=await out.render({format,canvas,duration:total(),draw:t=>C.frame(cx,p,t),audio:track?.buffer||null,onProgress,signal});
     file=new File([blob],p.name+'.'+format,{type:blob.type});
   });
   if(file)await window.openVideo382(file,p.ratio);
 });
 click('quick',async()=>{
   const format=out.formats().find(f=>f==='mp4'||f==='webm');
   if(!format)throw Error('Видеокодеки не поддерживаются. Создайте сцены и выберите GIF.');
   generate();await render(format);
 });
 click('export',()=>{
   el('dims').textContent=C.ratios[p.ratio].join(' × ')+' · '+total().toFixed(1)+' с · '+(track?'Со звуком':'Без звука');
   const formats=out.formats(!!track);
   el('options').replaceChildren(...['mp4','webm','gif','png'].map(f=>{
     const b=btn(f.toUpperCase(),()=>render(f));b.disabled=!formats.includes(f);return b;
   }));
   dialog('formats');
 });
 const encode=array=>{
   const data=new Uint8Array(array);let text='';
   for(let i=0;i<data.length;i+=16384)text+=String.fromCharCode(...data.subarray(i,i+16384));
   return btoa(text);
 };
 const decode=base64=>Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer;
 // Compact mono PCM in project files. Keep audio independent of OS voices when reopened.
 function pcm(buffer){
   const samples=new Int16Array(buffer.length);
   const channel=buffer.getChannelData(0);
   for(let k=0;k<samples.length;k++)samples[k]=Math.round(C.clamp(channel[k],-1,1)*32767);
   return {rate:buffer.sampleRate,data:encode(samples.buffer)};
 }
 function readPcm(a,duration){
   if(typeof a.data!=='string'||a.data.length>16*1024*1024||!Number.isInteger(a.rate)||a.rate<8000||a.rate>48000)throw Error('Неверная аудиодорожка.');
   const raw=new Int16Array(decode(a.data));
   if(!raw.length||Math.abs(raw.length/a.rate-duration)>.02)throw Error('Звук не совпадает с длиной ролика.');
   const buffer=new AudioBuffer({length:raw.length,sampleRate:a.rate});
   const channel=buffer.getChannelData(0);
   for(let i=0;i<raw.length;i++)channel[i]=raw[i]/32767;
   return {label:'Из проекта',buffer};
 }
 click('save',async()=>{
   el('menu').close();
   const edit=currentEdit,file=JSON.stringify({...project(),audio:track?pcm(track.buffer):null});
   const write=async signal=>{
     if(await saveFile(new Blob([file],{type:'application/json'}),'motion.json',signal))savedEdit=edit;
   };
   if(mobile)await busy('Сохраняем проект',write);else await write();
 });
 async function restore(doc,signal){
   const incoming=doc&&doc.version===undefined&&Array.isArray(doc.frames);
   if(!incoming&&doc?.script!==undefined&&(typeof doc.script!=='string'||doc.script.length>6100))
     throw Error('Проверьте сценарий в файле проекта. Допустимо до 6100 знаков.');
   const checked=await C.prepare(incoming?C.fromForma(doc):doc,signal);
   signal.throwIfAborted();
   const audio=!incoming&&doc.audio?readPcm(doc.audio,C.duration(checked)):null;
   stop();take();p=checked;time=0;track=audio;
   el('script').value=incoming?sceneScript():doc.script??sceneScript();
   if(!incoming)savedEdit=currentEdit;
   ui();tab('scene');status(incoming?'Модель из Forma 3D получена. Нажмите ▶ для просмотра.':'Проект открыт.');
 }
 function pick(button,input,fn){
   click(button,()=>{stop();el('menu').close();el(input).click()});
   el(input).onchange=guard(async e=>{
     const file=e.target.files[0];e.target.value='';
     if(file)await fn(file);
   });
 }
 pick('open','file',async file=>{
   if(file.size>22*1024*1024)throw Error('Проект больше 22 МиБ.');
   let doc;try{doc=JSON.parse(await file.text())}catch{throw Error('Выберите проект .motion.json')}
   await busy('Открываем проект',signal=>restore(doc,signal));
 });
 async function post(op,data,signal){
   if(location.protocol!=='http:')throw Error('Откройте студию из рабочего центра Mango.');
   const res=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-Workshop':sessionStorage.workshop||''},body:JSON.stringify(data),signal});
   const v=await res.json();
   if(!res.ok||v.error)throw Error(v.error||'Перезапустите Mango и откройте студию снова.');
   return v;
 }
 async function draft(save){
   el('menu').close();
   await busy(save?'Сохраняем черновик':'Открываем черновик',async signal=>{
     const key='mango-motion374-v1',value=save?JSON.stringify(project()):null;
     let data,rev;
     if(mobile||location.protocol==='file:'){
       data=localStorage.getItem(key);rev=data;
       if(save){
         if(data&&revision!==rev&&!confirm('Заменить сохранённый черновик?'))return;
         try{localStorage.setItem(key,value)}catch{throw Error('Недостаточно свободного места для черновика. Сохраните проект в файл.')}
         revision=value;
       }
     }else{
       if(!identity){const {user,epoch}=await post('hub',{op:'init'},signal);identity={user,epoch}}
       const req=extra=>post('hub',{...identity,op:'motion374',...extra},signal);
       const result=await req({action:'load'});data=result.value;rev=result.rev;
       if(save){
         if(data&&revision!==rev&&!confirm('Заменить сохранённый черновик?'))return;
         revision=(await req({action:'save',rev,value})).rev;
       }
     }
     if(save){
       if(!track)savedEdit=currentEdit;
       status('Черновик сохранён без звуковой дорожки.');
     }else{
       if(!data)throw Error('Черновик ещё не сохранён.');
       let doc;try{doc=JSON.parse(data)}catch{throw Error('Черновик повреждён. Откройте проект из файла.')}
       await restore(doc,signal);revision=rev;
     }
   });
 }
 click('draft',()=>draft(true));click('load',()=>draft(false));
 function join(buffers,seconds){
   const rate=sound().sampleRate;
   const buf=sound().createBuffer(1,Math.round(seconds.reduce((a,b)=>a+b,0)*rate),rate);
   const dest=buf.getChannelData(0);let offset=0;
   buffers.forEach((part,i)=>{
     const start=Math.round(offset*rate);
     for(let j=0;j<part.numberOfChannels;j++){
       const data=part.getChannelData(j);
       for(let k=0;k<data.length&&k+start<dest.length;k++)dest[start+k]+=data[k]/part.numberOfChannels;
     }
     offset+=seconds[i];
   });
   return buf;
 }
 async function audioDecode(bytes){
   try{return await sound().decodeAudioData(bytes)}catch{throw Error('Устройство не распознало аудио. Попробуйте WAV или MP3.')}
 }
 pick('audio','audioFile',async file=>{
   if(file.size>16*1024*1024)throw Error('Выберите запись до 16 МиБ.');
   await busy('Синхронизация записи',async signal=>{
     const buffer=await audioDecode(await file.arrayBuffer());
     signal.throwIfAborted();
     if(buffer.duration>120||buffer.duration<.4*p.scenes.length)throw Error('Нужно от 0,4 с на сцену до 120 с на весь ролик.');
     const q=clone(p),free=buffer.duration-.4*q.scenes.length;
     q.scenes.forEach(s=>s.seconds=.4+free*s.seconds/total());
     const checked=C.validate(q);take();p=checked;time=0;track={label:file.name,buffer:join([buffer],[buffer.duration])};ui();
     status('Запись синхронизирована по длительности сцен.');
   });
 });
 click('speak',async()=>busy('Озвучиваем сцены',async(signal,progress)=>{
   const buffers=[],q=clone(p);
   let duration=0;
   for(const [i,s] of q.scenes.entries()){
     const text=s.text.trim()||s.title.trim();
     if(!text)throw Error('Добавьте текст в сцену '+(i+1)+'.');
     signal.throwIfAborted();
     const bytes=mobile?await mobile.speak(text,signal):decode((await post('motionvoice',{text},signal)).wav);
     signal.throwIfAborted();
     const b=await audioDecode(bytes);
     s.seconds=Math.max(.4,b.duration+.18);duration+=s.seconds;
     if(duration>120)throw Error('Озвучка дольше двух минут. Сократите текст.');
     buffers.push(b);progress((i+1)/q.scenes.length);
   }
   signal.throwIfAborted();
   const buffer=join(buffers,q.scenes.map(s=>s.seconds));
   take();p=q;track={buffer,label:'Системный голос'};time=0;ui();status('Озвучка готова. Нажмите ▶ для проверки.');
 }));
 click('mute',()=>{stop();take();track=null;ui();status('Звук отключён.')});
 const route=new URLSearchParams(location.hash.slice(1));
 const incoming=route.get('text')?.slice(0,6000);
 if(incoming){try{history.replaceState(null,'',location.pathname)}catch{}}
 if(incoming)currentEdit=++sequence;
 el('script').value=incoming||demo;ui();tab(incoming?'story':'scene');
 status(incoming?'Текст передан из Mango. Проверьте его и создайте сцены.':'Локальный режим · '+art.styles.length+' пресета · до 2 минут');
 if(route.get('from')==='forma375'){
   guard(async()=>{
     const key='mango.3d.frames375',json=sessionStorage.getItem(key);
     if(!json)throw Error('Кадры не найдены. Повторите передачу из Forma или откройте файл .frames.json.');
     sessionStorage.removeItem(key);
     try{history.replaceState(null,'',location.pathname)}catch{}
     let data;
     try{data=JSON.parse(json)}catch{throw Error('Повреждены данные из Forma.')}
     await busy('Открываем модель',signal=>restore(data,signal));
   })();
 }
})();
