/* Shared editing surface for Mango and Mango Mail. Project data never enter HTML. */
'use strict';
(() => {
 const C=VideoCore382,F=VideoFiles382,R=VideoRender382,encoder=MangoExport374;
 const {round,clamp,check,duration,end}=C,$=key=>document.getElementById('v'+key);
 const ui=$('Studio'),previousBack=window.mangoBack375;
 let p=C.empty(),id='',time=0,assets=new Map(),undo=[],redo=[],view,playing=false,ticker,player,ac,job;
 let initiated=false,storage,revision=0,saved=0,saving=null,timeout,wasOpen=false,paintToken=0;
 const selected=()=>p.clips.find(c=>c.id===id);
 const name=c=>c.text||assets.get(c.asset)?.file.name||'Текст';
 const copy=obj=>JSON.parse(JSON.stringify(obj));
 const note=(s,bad=false)=>{$('Message').textContent=s;$('Message').classList.toggle('bad',bad)};
 const error=e=>note(e.name==='AbortError'?'Операция отменена.':e.message||'Проверьте файл и повторите попытку.',true);
 const safe=fn=>async e=>{try{await fn(e)}catch(err){error(err)}};
 const on=(key,fn)=>$(key).onclick=safe(fn);
 const element=(parent,tag,text,cls)=>{
   const el=document.createElement(tag);
   if(text!==undefined)el.textContent=text;
   if(cls)el.className=cls;parent.append(el);return el;
 };
 const button=(parent,label,fn,cls='wide')=>{
   const b=element(parent,'button',label,cls);b.onclick=safe(fn);return b;
 };
 const clock=t=>{
   const ticks=Math.round(t*100);
   return Math.floor(ticks/6000)+':'+((ticks%6000)/100).toFixed(2).padStart(5,'0');
 };
 const last=lane=>p.clips.reduce((v,c)=>c.lane===lane?Math.max(v,end(c)):v,0);
 const status=(s,bad=false)=>{$('Save').textContent=s;$('Save').classList.toggle('bad',bad)};
 function changed(){
   revision++;clearTimeout(timeout);status('Сохраняем…');
   timeout=setTimeout(()=>flush().catch(error),350);
 }
 function flush(){
   if(saving)return saving;
   if(saved===revision)return Promise.resolve();
   saving=(async()=>{
     while(saved!==revision){
       const n=revision;
       check(storage,'Автосохранение недоступно. Сохраните проект в файл.');
       await storage.save(F.snapshot(p,assets));
       saved=n;
     }
     status('Сохранено');
   })().catch(e=>{status('Не сохранено',true);throw e}).finally(()=>saving=null);
   return saving;
 }
 function prune(){
   const used=new Set([p,...undo,...redo].flatMap(q=>q.clips.map(c=>c.asset)));
   for(const [key,a] of assets)if(!used.has(key)){R.dispose(a);assets.delete(key)}
 }
 function mutate(fn,next=id,at=time){
   stop();
   const q=copy(p);
   fn(q,q.clips.find(c=>c.id===id));
   C.validate(q,assets);F.snapshot(q,assets);
   undo.push(p);if(undo.length>30)undo.shift();
   p=q;redo=[];id=next;time=at;
   prune();changed();refresh();
 }
 function historyStep(from,to){
   if(!from.length)return;
   stop();to.push(p);p=from.pop();id=selected()?.id||p.clips[0]?.id||'';changed();refresh();
 }
 function seek(t,draw=true){
   time=clamp(t,0,duration(p));$('Current').textContent=clock(time);$('Seek').value=time;
   const x=time*Number($('Zoom').value);
   $('Head').style.left=x+'px';
   const sc=$('Scroll');
   if((x<sc.scrollLeft||x>sc.scrollLeft+sc.clientWidth-10)&&sc.clientWidth)sc.scrollLeft=Math.max(0,x-24);
   if(draw&&p.clips.length){
     // Paint asynchronously sought video frames on a separate canvas so old seeks cannot overwrite newer ones.
     const token=++paintToken,buf=document.createElement('canvas'),canvas=$('Canvas');
     buf.width=canvas.width;buf.height=canvas.height;
     const still=R.renderer(buf,p,assets);
     Promise.resolve(still.frame(time)).then(()=>{
       if(token===paintToken&&!playing){
         canvas.getContext('2d',{alpha:false}).drawImage(buf,0,0);
         $('Engine').textContent=R.backend()+' · '+new Set(p.clips.map(c=>c.asset).filter(Boolean)).size+' файлов';
       }
     }).catch(e=>{if(token===paintToken)error(e)});
   }
 }
 function stop(){
   playing=false;paintToken++;cancelAnimationFrame(ticker);view?.pause();
   if(player){player.stop();player.disconnect();player=null}
   $('Play').textContent='▶';$('Play').setAttribute('aria-label','Воспроизвести монтаж');
 }
 async function play(){
   if(playing){stop();return}
   check(p.clips.length,'Добавьте видео, изображение, аудио или титры.');
   stop();if(time>=duration(p)-.01)seek(0,false);
   const start=time;playing=true;const token=paintToken;
   $('Play').textContent='Ⅱ';$('Play').setAttribute('aria-label','Пауза');
   try{
     ac??=new AudioContext();await ac.resume();
     const mix=await C.mix(p,assets);
     if(!playing||token!==paintToken)return;
     if(mix){
       player=ac.createBufferSource();player.buffer=mix;player.connect(ac.destination);player.start(0,start);
     }
     const origin=performance.now();
     const tick=async()=>{
       if(!playing||token!==paintToken)return;
       try{
         seek(start+(performance.now()-origin)/1000,false);
         await view.frame(time,'live');
         if(!playing||token!==paintToken)return;
         if(time>=duration(p)){stop();seek(0)}else ticker=requestAnimationFrame(tick);
       }catch(e){if(token===paintToken){stop();error(e)}}
     };
     tick();
   }catch(e){stop();throw e}
 }
 function timeline(){
   const colors=['#7850bc','#396ca4','#176657','#97522d','#893e68','#4e548f'];
   const scale=Number($('Zoom').value),root=$('Tracks'),sc=$('Scroll');
   root.replaceChildren();$('Lanes').replaceChildren();
   const seconds=Math.max(Math.ceil(duration(p)+1),Math.ceil(sc.clientWidth/scale));
   root.style.width=seconds*scale+'px';root.style.setProperty('--tick',scale+'px');
   const ruler=element(root,'div','','vruler');
   for(let i=0;i<seconds;i+=scale<45?2:1)element(ruler,'span',i+'с').style.left=i*scale+3+'px';
   C.lanes.forEach((label,lane)=>{
     element($('Lanes'),'div',label).style.setProperty('--clip',colors[lane]);
     const row=element(root,'div','','vlane');
     for(const c of p.clips.filter(c=>c.lane===lane)){
       const b=element(row,'button',name(c),'vclip');
       b.title=name(c)+' · '+clock(c.start)+' – '+clock(end(c));
       b.style.setProperty('--clip',colors[lane]);b.style.width=Math.max(4,c.len*scale)+'px';b.style.left=c.start*scale+'px';
       b.setAttribute('aria-pressed',String(id===c.id));
       let first=null,delta=0,dragged=false;
       b.onpointerdown=e=>{if(e.button!==0)return;first=e.clientX;dragged=false;delta=0;b.setPointerCapture(e.pointerId);stop()};
       b.onpointermove=e=>{
         if(first===null)return;
         const dx=e.clientX-first;if(!dragged&&Math.abs(dx)<5)return;
         dragged=true;delta=dx/scale;b.style.left=clamp(c.start+delta,0,C.limit-c.len)*scale+'px';
       };
       b.onpointercancel=()=>{first=null;b.style.left=c.start*scale+'px'};
       b.onpointerup=safe(e=>{
         if(first===null)return;first=null;
         if(!dragged)return;
         b.style.left=c.start*scale+'px';id=c.id;
         let t=clamp(round(c.start+delta),0,C.limit-c.len);
         for(const item of p.clips)if(item!==c&&item.lane===lane){
           if(Math.abs(end(item)-t)<6/scale)t=end(item);
           else if(Math.abs(item.start-t-c.len)<6/scale)t=Math.max(0,round(item.start-c.len));
         }
         try{mutate((q,k)=>k.start=t,id,t)}catch(e){refresh();throw e}
       });
       b.onclick=e=>{
         e.stopPropagation();if(dragged){dragged=false;return}
         stop();id=c.id;time=e.detail?clamp((e.clientX-root.getBoundingClientRect().left)/scale,c.start,end(c)-.01):c.start;refresh();
       };
     }
   });
   element(root,'div').id='vHead';
   root.onclick=e=>{stop();seek((e.clientX-root.getBoundingClientRect().left)/scale)};
 }
 // Keep the caret while typing. Record a single undo step per focus session.
 function liveText(input,key){
   let owner;
   input.onblur=()=>{owner=null};
   input.oninput=safe(()=>{
     const obj=key==='name'?p:selected();
     if(!obj||obj[key]===input.value)return;
     stop();
     if(owner!==obj){
       undo.push(copy(p));if(undo.length>30)undo.shift();
       owner=obj;redo=[];prune();$('Undo').disabled=false;$('Redo').disabled=true;
     }
     obj[key]=input.value;changed();
     if(key==='text'){
       $('Inspect').querySelector('h2').textContent=name(obj);
       timeline();seek(time);
     }
   });
 }
 function field(box,label,key,options,obj,change){
   const wrap=element(box,'label',label),sel=Array.isArray(options);
   const input=element(wrap,sel?'select':options.text?'textarea':'input');
   input.setAttribute('aria-label',label);
   if(sel){
     for(const [value,text] of options)input.add(new Option(text,String(value)));
   }else{
     if(options.text){input.maxLength=320;wrap.className='full'}
     else Object.assign(input,{type:'number',step:'any',...options});
   }
   input.value=obj[key];
   if(options.text)return liveText(input,key);
   input.onchange=safe(()=>{
     const value=typeof obj[key]==='number'?Number(input.value):input.value;
     try{
       check(input.type!=='number'||(input.value!==''&&input.validity.valid),'Проверьте диапазон значения.');
       change(value);
     }catch(e){input.value=obj[key];throw e}
   });
 }
 function inspector(){
   const root=$('Inspect'),c=selected();root.replaceChildren();
   if(!c){
     element(root,'h2','Монтаж на устройстве');
     element(root,'p','Добавьте файлы по порядку. Перетаскивайте клипы по шкале или задайте точное начало в секундах.');
     button(root,'Открыть проект',()=>$('File').click());
     button(root,'Выбрать шаблон',templates);
     element(root,'p','До 3 минут и 120 МиБ исходников. Черновик с медиа сохраняется в текущем профиле.');
     return;
   }
   element(root,'h2',name(c));const a=assets.get(c.asset);
   const grid=element(root,'div','','vfields');
   function edit(label,k,options,box=grid){
     field(box,label,k,options,c,value=>{
       mutate((q,item)=>{
         if(k==='speed')item.len=round(item.len*item.speed/value);
         item[k]=value;
       },id,k==='start'?value:time);
     });
   }
   if(!a)edit('Текст','text',{text:true});
   edit('Начало, с','start',{min:0,max:180});edit('Длина, с','len',{min:.05,max:180});
   if(a)edit('Дорожка','lane',C.lanes.map((v,i)=>[i,v]).slice(...(c.lane<2?[0,2]:[2,4])));
   if(a&&a.kind!=='image'){
     edit('Скорость, ×','speed',{min:.25,max:4});edit('Отступ в файле, с','offset',{min:0});
     if(a.audio){
       edit('Громкость, ×','volume',{min:0,max:2});
       edit('Затухание, с','fade',{min:0,max:5});
     }else element(grid,'p','Нет доступного звука.','vwide');
   }
   if(!a){
     edit('Оформление','style',[['label','Плашка'],['plain','Тень'],['list','Список'],['paper','Бумага'],['red','Красная лента']]);
     edit('Цвет текста','ink',{type:'color'});edit('Размер, %','font',{min:2,max:24});
   }
   if(c.lane<2||!a){
     edit('Переход','transition',[['cut','Срез'],['fade','Затемнение'],['wipe','Шторка'],['slide','Сдвиг']]);
     edit('По горизонтали, %','x',{min:-100,max:100});edit('По вертикали, %','y',{min:-100,max:100});
     edit('Непрозрачность','opacity',{min:0,max:1});
   }
   if(c.lane<2){
     edit('Кадрирование','fit',[['cover','Заполнить'],['contain','Вписать']]);edit('Масштаб, ×','zoom',{min:.1,max:6});
     edit('Фильтр','effect',[['none','Оригинал'],['mono','Чёрно-белый'],['sepia','Сепия'],['bright','Светлее'],['cool','Сдвиг тона'],['contrast','Контраст'],['blur','Размытие']]);
     edit('Маска','mask',[['none','Без маски'],['circle','Круг'],['round','Скругление'],['diamond','Ромб']]);
     button(grid,'Убрать фон по краям',()=>mutate((q,item)=>item.key=R.autoKey(a)),'vwide');
     if(c.key){
       edit('Цвет фона клипа','key',{type:'color'});edit('Допуск','threshold',{min:.01,max:1});
       button(grid,'Вернуть фон',()=>mutate((q,item)=>item.key=''),'vwide');
     }
     element(grid,'p','Для однотонного фона. Похожие цвета внутри объекта тоже станут прозрачными.','vwide');
   }
   button(root,'Обрезать до курсора',()=>mutate((q,item)=>C.trim(item,time,true)));
   button(root,'Обрезать после курсора',()=>mutate((q,item)=>C.trim(item,time,false)));
 }
 function refresh(){
   $('Name').value=p.name;$('Ratio').value=p.ratio;$('Color').value=p.color;
   $('Undo').disabled=!undo.length;$('Redo').disabled=!redo.length;
   for(const k of ['Split','Copy','Delete','Join'])$(k).disabled=!selected();
   const len=duration(p);
   $('Play').disabled=$('Export').disabled=$('Seek').disabled=!len;
   $('Start').hidden=!!len;$('Total').textContent=clock(len);$('Seek').max=len||1;
   const canvas=$('Canvas');[canvas.width,canvas.height]=C.layout(p.ratio,540);
   view=R.renderer(canvas,p,assets);
   timeline();inspector();seek(time);
   note(len?'Перетащите клип или выберите точку на шкале.':'Добавьте файлы или выберите шаблон.');
 }
 function sheet(title){
   stop();$('Heading').textContent=title;
   const body=$('Body');body.replaceChildren();$('Sheet').showModal();return body;
 }
 function item(body,label,fn,cls){
   return button(body,label,()=>{$('Sheet').close();return fn()},cls);
 }
 async function busy(title,fn){
   if(job)return;
   stop();const task=job=new AbortController(),bar=$('Progress'),d=$('Busy');
   $('Task').textContent=title;bar.value=0;$('Details').textContent='';d.showModal();
   try{
     await fn(task.signal,value=>{
       if(typeof value==='number')bar.value=value;
       else $('Details').textContent=value;
     });
   }finally{job=null;d.close()}
 }
 on('Cancel',()=>job?.abort());
 $('Busy').oncancel=e=>{e.preventDefault();job?.abort()};
 on('Close',()=>$('Sheet').close());
 async function save(blob,ext,signal){
   check(blob.size>0&&(!window.MangoMobile374||blob.size<=128*1024**2),'Превышен лимит файла. Сократите ролик или уменьшите разрешение.');
   const filename='Mango-'+(p.name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,42)||'Video')+'.'+ext;
   signal.throwIfAborted();
   if(window.MangoMobile374){
     if(!await MangoMobile374.save(filename,blob,signal)){note('Сохранение отменено.');return}
   }else{
     const a=document.createElement('a');a.download=filename;a.href=URL.createObjectURL(blob);
     a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   }
   note(filename+' · '+(blob.size<8192?blob.size+' Б':(blob.size/1048576).toFixed(2)+' МиБ'));
 }
 function projectMenu(){
   const body=sheet('Проект');
   element(body,'p','При замене непустого монтажа остаётся одна предыдущая версия. Для постоянной копии сохраните ZIP с исходниками.');
   item(body,'Сохранить проект в файл',()=>busy('Сохраняем проект',async signal=>{
     await save(await F.pack(F.snapshot(p,assets)),'mango.zip',signal);
   }),'hot wide');
   item(body,'Открыть проект',()=>$('File').click());
   item(body,'Новый монтаж',()=>busy('Создаём монтаж',async signal=>{
     if(p.clips.length&&!confirm('Начать заново? Текущий монтаж займёт место предыдущей копии.'))return;
     const empty=C.empty();
     await persistReplacement(empty,new Map(),signal);
     stop();undo.push(p);if(undo.length>30)undo.shift();
     p=empty;redo=[];id='';time=0;prune();refresh();
   }));
   item(body,'Вернуть предыдущий монтаж',()=>busy('Возвращаем монтаж',async(signal,progress)=>{
     check(storage,'Нет доступа к локальному хранилищу.');
     await flush();
     const raw=await storage.previous();
     check(raw,'Предыдущей копии в этом профиле пока нет.');
     await restore(raw,signal,progress,true);
   }));
   item(body,'Сохранить черновик',async()=>{changed();await flush()});
 }
 function templates(){
   const body=sheet('Форматы и шаблоны');
   element(body,'p','Измените формат кадра без удаления клипов.');
   for(const [label,ratio] of [['Shorts · 9:16','9:16'],['TikTok · 9:16','9:16'],['Reels · 9:16','9:16'],['YouTube · 16:9','16:9'],['Квадрат · 1:1','1:1']]){
     item(body,label,()=>mutate(q=>q.ratio=ratio));
   }
   element(body,'p','Добавить редактируемые титры к вашему проекту');
   const template=(kind)=>{
     const a=last(4),list=kind==='list';
     const clips=list?[
       C.clip({lane:4,start:a,len:6,text:'5 МЕСТ, ГДЕ ИИ\nУЖЕ РАБОТАЕТ',ink:'#171619',y:-30,font:8,style:'plain',transition:'slide'}),
       C.clip({lane:5,start:Math.max(a,last(5)),len:6,text:'БРАУЗЕР\nДОРОГА\nПОДДЕРЖКА\nМЕДИЦИНА\nКОД',ink:'#171619',y:6,font:7.5,style:'list'})
     ]:[
       C.clip({lane:4,start:a,len:4,text:'СВЯЗЬ БЕЗ\nИНТЕРНЕТА',ink:'#211c18',style:'paper',font:10,y:-23,transition:'slide'}),
       C.clip({lane:4,start:a+4,len:4,text:'ГОЛОСОВЫЕ КОМНАТЫ',style:'red',font:9,y:-22,transition:'wipe'}),
       C.clip({lane:5,start:Math.max(a,last(5)),len:8,text:'Локальная сеть',font:6,y:28})
     ];
     mutate(q=>{q.ratio='9:16';q.color=list?'#fff7ed':'#142a39';q.clips.push(...clips)},clips[0].id,a+2);
   };
   item(body,'01   /   Список из пяти пунктов',()=>template('list'),'vexample');
   item(body,'02   /   Бумажные титры',()=>template('paper'),'vexample');
 }
 async function readMedia(file,bank,key,signal){
   check(file.size>0&&file.size<=C.bytes,'Файл пуст или превышает 120 МиБ.');
   signal.throwIfAborted();
   // A file-picker File (also a ZIP slice) can point at the original path even in IndexedDB.
   const parts=[];
   for(let pos=0;pos<file.size;pos+=2*1024**2){
     signal.throwIfAborted();
     parts.push(new Blob([await file.slice(pos,pos+2*1024**2).arrayBuffer()]));
   }
   file=new File(parts,file.name,{type:file.type,lastModified:file.lastModified});
   signal.throwIfAborted();
   const a=await R.loadMedia(file);
   bank.set(key,a);
   const usage=[...bank.values()].reduce((s,b)=>s+(b.audio?.length||0)*(b.audio?.numberOfChannels||0)*4+(b.kind==='image'?b.w*b.h*4:0),0);
   check(usage<=256*1024**2,'Не хватает места для декодированных медиа. Сократите запись.');
   signal.throwIfAborted();return a;
 }
 async function addFiles(files,ratio){
   if(!files.length)return;
   await busy('Читаем медиа',async(signal,progress)=>{
     const q=copy(p),newIds=[],warnings=[];
     if(!p.clips.length&&ratio)q.ratio=ratio;
     const existing=F.snapshot(p,assets).files;
     check(existing.length+files.length<=48&&[...existing,...files].reduce((n,f)=>n+f.size,0)<=C.bytes,'Допустимо до 48 файлов и 120 МиБ исходников.');
     try{
       for(const f of files){
         const key=C.uid();progress(f.name);
         const a=await readMedia(f,assets,key,signal);
         const lane=a.kind==='audio'?2:0;
         const start=q.clips.reduce((v,c)=>c.lane===lane?Math.max(v,end(c)):v,0);
         const len=round(Math.min(a.length,C.limit-start));
         check(len>=.05,'На дорожке нет места. Сократите её до добавления новых клипов.');
         if(a.length-len>.01)warnings.push('Длина ограничена тремя минутами.');
         if(a.kind==='video'&&!a.audio)warnings.push('Звук отсутствует или не поддерживается.');
         const c=C.clip({lane,start,len,asset:key});q.clips.push(c);
         newIds.push(c);progress(newIds.length/files.length);
       }
       mutate(next=>Object.assign(next,q),newIds[0].id,newIds[0].start);
       if(warnings.length)note([...new Set(warnings)].join(' '),true);
     }finally{prune()}
   });
 }
 // Keep the current canvas and source objects alive until the replacement commits.
 async function persistReplacement(project,bank,signal){
   if(!storage){
     check(!p.clips.length,'Нет автосохранения. Сохраните проект в файл и перезапустите студию.');
     signal.throwIfAborted();changed();return;
   }
   await flush();
   signal.throwIfAborted();
   await storage.save(F.snapshot(project,bank),p.clips.length>0);
   status('Сохранено');
 }
 async function restore(raw,signal,progress,replace){
   const {project,media}=F.parse(raw.doc),next=new Map();
   try{
     check(media.length===raw.files.length);
     for(let i=0;i<media.length;i++){
       const m=media[i];
       check(raw.files[i].size===m.size);
       progress(m.name);
       await readMedia(new File([raw.files[i]],m.name,{type:m.type}),next,m.id,signal);
       progress((i+1)/media.length);
     }
     signal.throwIfAborted();C.validate(project,next);
     if(replace&&p.clips.length&&!confirm('Открыть другой проект? Текущий монтаж займёт место предыдущей копии.'))return;
     if(replace)await persistReplacement(project,next,signal);
     stop();for(const a of assets.values())R.dispose(a);
     p=project;assets=next;id=p.clips[0]?.id||'';undo=[];redo=[];time=0;
     if(!replace)status('Сохранено');
     refresh();
   }finally{if(next!==assets)for(const a of next.values())R.dispose(a)}
 }
 async function captions(only){
   const range=p.clips.find(c=>c.id===only);
   const start=range?.start??0,finish=range?end(range):duration(p);
   const overlaps=c=>c.lane===5&&c.start<finish&&end(c)>start;
   if(p.clips.some(overlaps)&&!confirm(range?'Заменить субтитры только в пределах выбранного клипа?':'Заменить текущие субтитры после успешного распознавания?'))return;
   await busy('Распознаём речь на устройстве',async(signal,progress)=>{
     progress('Подготовка звука…');
     const mix=await C.mix(p,assets,16000,only);
     check(mix,'Добавьте клип с доступным звуком и проверьте громкость.');
     const words=await MangoSpeech382.recognize(mix.getChannelData(0),{signal,onProgress:progress});
     signal.throwIfAborted();
     const subs=[];
     for(const w of words){
       const at=Math.max(start,round(w.start)),len=round(Math.min(finish,round(w.end))-at);
       if(len>=.05)subs.push(C.clip({lane:5,text:w.text,start:at,len,y:32,font:5.5}));
     }
     check(subs.length,'Речь не найдена. Проверьте запись или добавьте текст вручную.');
     mutate(q=>{
       const kept=[];
       for(const c of q.clips){
         if(!overlaps(c)){kept.push(c);continue}
         // Preserve the portions of a manually edited cue outside the selected clip.
         const left=round(start-c.start),right=round(end(c)-finish);
         if(left>=.05)kept.push({...c,len:left});
         if(right>=.05)kept.push({...c,id:C.uid(),start:finish,len:right});
       }
       q.clips=kept.concat(subs);
     },subs[0].id,subs[0].start);
     note('Фрагментов: '+subs.length+'. Проверьте текст и время на дорожке «Субтитры».');
   });
 }
 function addTitle(lane){
   const c=C.clip({text:lane===4?'Новый заголовок':'Новая реплика',lane,start:Math.max(time,last(lane)),y:lane===4?0:32});
   c.len=Math.min(c.len,round(C.limit-c.start));
   check(c.len>=.05,'Передвиньте курсор в начало или укоротите дорожку.');
   mutate(q=>q.clips.push(c),c.id,c.start);
 }
 // Only exchange lane 5. Keep cue IDs and styling in the project, never parse subtitle markup as HTML.
 const milliseconds=t=>Math.round(t*1000);
 const rangeKey=c=>milliseconds(c.start)+'/'+milliseconds(end(c));
 const subtitles=()=>p.clips.filter(c=>c.lane===5).sort((a,b)=>a.start-b.start);
 function srtStamp(t){
   const ms=milliseconds(t),pad=n=>String(n).padStart(2,'0');
   return '00:'+pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+','+String(ms%1000).padStart(3,'0');
 }
 function srtText(text,n){
   check(text.length<=320,'Реплика '+n+' длиннее 320 знаков. Разделите её на части.');
   check(!/[\0\uD800-\uDFFF]/u.test(text)&&!text.includes('-->')&&text.split('\n').every(line=>line.trim()),
     'Проверьте реплику '+n+'. В тексте SRT недопустимы пустые строки и стрелки -->.');
   return text;
 }
 function exportSrt(signal){
   const cues=subtitles();
   check(cues.length,'Сначала добавьте субтитры.');
   const blocks=cues.map((c,i)=>{
     const text=srtText(c.text.replace(/\r\n?/g,'\n'),i+1);
     return [i+1,srtStamp(c.start)+' --> '+srtStamp(end(c)),text,'',''].join('\n');
   });
   return save(new Blob(blocks,{type:'application/x-subrip'}),'srt',signal);
 }
 function parseSrt(bytes){
   let source;
   try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
   catch{throw Error('Сохраните файл SRT в кодировке UTF-8.')}
   const lines=source.replace(/\r\n?/g,'\n').split('\n'),cues=[];
   const range=/^(\d{1,4}:[0-5]\d:[0-5]\d[,.]\d{3})[ \t]*-->[ \t]*(\d{1,4}:[0-5]\d:[0-5]\d[,.]\d{3})$/;
   const ms=stamp=>{
     const [h,m,s,f]=stamp.split(/[:,.]/).map(Number);
     return ((h*60+m)*60+s)*1000+f;
   };
   let prev=0;
   for(let i=0;i<lines.length;){
     if(!lines[i].trim()){i++;continue}
     const n=cues.length+1;
     check(n<=240,'Для монтажа доступно до 240 клипов вместе с субтитрами.');
     if(/^\d{1,12}$/.test(lines[i].trim()))i++;
     const match=range.exec(lines[i++]?.trim());
     check(match,'Проверьте время реплики '+n+' по образцу 00:00:00,000 --> 00:00:02,500.');
     const start=ms(match[1]),finish=ms(match[2]);
     check(finish-start>=50&&finish<=C.limit*1000,'Реплика '+n+' должна длиться не менее 0,05 с и завершаться не позже 03:00.');
     check(start>=prev,'Реплика '+n+' пересекается с предыдущей или нарушает порядок времени.');
     prev=finish;
     const begin=i;
     while(i<lines.length&&lines[i].trim())i++;
     const text=srtText(lines.slice(begin,i).join('\n'),n);
     cues.push(C.clip({lane:5,text,start:start/1000,len:(finish-start)/1000,y:32,font:5.5}));
   }
   check(cues.length,'В файле SRT нет реплик.');
   return cues;
 }
 async function importSrt(file){
   const original=revision;
   let cues;
   await busy('Проверяем SRT',async signal=>{
     check(file.size>0&&file.size<=256*1024,'Выберите непустой файл SRT до 256 КиБ.');
     const bytes=await file.arrayBuffer();
     signal.throwIfAborted();
     cues=parseSrt(bytes);
   });
   if(!cues)return;
   const current=subtitles(),rest=p.clips.length-current.length;
   check(rest+cues.length<=240,'Вместе с другими дорожками в проекте будет '+(rest+cues.length)+' клипов. Допустимо до 240.');
   const targets=new Map(current.map(c=>[rangeKey(c),c]));
   // Atlas-One Фраза retains source intervals even when only some lines were translated.
   const matched=cues.every(c=>targets.has(rangeKey(c)));
   const body=sheet('Импорт SRT');
   element(body,'p','Реплики · '+cues.length+' · '+srtStamp(cues[0].start)+' – '+srtStamp(end(cues.at(-1))));
   const preview=element(body,'p',cues[0].text);
   preview.style.overflowWrap='anywhere';preview.style.whiteSpace='pre-wrap';
   if(p.clips.length&&end(cues.at(-1))>duration(p))element(body,'p','Субтитры продлят монтаж.');
   function apply(merge){
     check(revision===original,'Монтаж изменился. Откройте файл SRT ещё раз.');
     const texts=new Map(cues.map(c=>[rangeKey(c),c.text]));
     const first=merge?targets.get(rangeKey(cues[0])):cues[0];
     mutate(q=>{
       if(merge){
         for(const c of q.clips)if(c.lane===5)c.text=texts.get(rangeKey(c))??c.text;
       }else q.clips=q.clips.filter(c=>c.lane!==5).concat(cues);
     },first.id,first.start);
     note('Субтитры загружены. Кнопка «Отменить» вернёт прежнюю дорожку.');
   }
   if(matched){
     element(body,'p','Время совпадает. Изменится только текст совпавших реплик. Оформление сохранится.');
     item(body,'Применить перевод',()=>apply(true),'hot wide');
   }else if(current.length){
     element(body,'p','Время не совпадает. Все прежние субтитры ('+current.length+') и их оформление будут заменены. Титры останутся.');
     item(body,'Заменить все реплики',()=>apply(false),'hot wide');
   }else item(body,'Добавить субтитры',()=>apply(false),'hot wide');
   item(body,'Отмена',()=>{});
 }
 $('Srt').onchange=safe(e=>{
   const file=e.target.files[0];e.target.value='';
   if(file)return importSrt(file);
 });
 function subsMenu(){
   const body=sheet('Субтитры');
   element(body,'p','Русская речь · Vosk. Распознавание идёт на устройстве. Проверьте получившийся текст.');
   if(assets.get(selected()?.asset)?.audio)item(body,'Распознать выбранный клип',()=>captions(id),'hot wide');
   item(body,'Распознать весь монтаж',()=>captions(null));
   item(body,'Добавить реплику вручную',()=>addTitle(5));
   element(body,'p','Для перевода сохраните SRT, выберите «Нейроперевод офлайн» во «Фразе» Atlas-One и откройте здесь переведённую копию с теми же таймкодами.');
   const cues=subtitles();
   item(body,'Сохранить SRT',()=>busy('Сохраняем SRT',exportSrt)).disabled=!cues.length;
   item(body,'Открыть SRT',()=>$('Srt').click());
   if(cues.length>60||cues.some(c=>c.text.length>180))
     element(body,'p','Для редактора «Кадр» Atlas-One нужны до 60 реплик по 180 знаков. Mango сохранит файл без сокращений.');
 }
 function exportMenu(){
   const body=sheet('Экспорт видео');
   let size=720;
   const opts={size};
   field(body,'Разрешение','size',[360,540,720,1080].map(n=>[n,C.layout(p.ratio,n).join(' × ')]),opts,n=>size=n);
   element(body,'p','Доступные форматы зависят от кодеков устройства. При записи оставьте студию открытой. GIF сохранится без звука, до 420 пикселей.');
   const sound=p.clips.some(c=>assets.get(c.asset)?.audio&&c.volume>0);
   const formats=encoder.formats(sound);
   for(const fmt of ['mp4','webm','gif','png']){
     const btn=item(body,fmt==='png'?'PNG · текущий кадр':fmt.toUpperCase(),()=>busy('Экспорт '+fmt.toUpperCase(),async(signal,progress)=>{
       const canvas=document.createElement('canvas');
       [canvas.width,canvas.height]=C.layout(p.ratio,fmt==='gif'?540:size);
       const renderer=R.renderer(canvas,p,assets);
       try{
         const audio=sound&&['mp4','webm'].includes(fmt)?await C.mix(p,assets):null;
         if(fmt==='png')await renderer.frame(time);
         progress('Не сворачивайте окно. Для записи видео требуется время воспроизведения.');
         const blob=await encoder.render({format:fmt,canvas,audio,duration:duration(p),signal,onProgress:progress,
            draw:(t,live)=>renderer.frame(t,live?'live':'still')});
         signal.throwIfAborted();await save(blob,fmt,signal);
       }finally{renderer.pause();seek(time)}
     }),fmt===formats.find(f=>f==='mp4'||f==='webm')?'wide hot':'wide');
     btn.disabled=!formats.includes(fmt);
   }
 }
 on('Undo',()=>historyStep(undo,redo));on('Redo',()=>historyStep(redo,undo));
 on('Template',templates);on('Project',projectMenu);on('Export',exportMenu);
 on('Title',()=>addTitle(4));on('Sub',subsMenu);
 on('Add',()=>$('Media').click());on('Pick',()=>$('Media').click());
 on('Play',play);on('Canvas',play);
 on('Split',()=>mutate((q,c)=>C.split(q,c,time)));
 on('Join',()=>{mutate((q,c)=>C.pack(q,c.lane));note('Убраны промежутки между клипами выбранной дорожки.')});
 on('Copy',()=>{
   const c=selected(),next={...c,id:C.uid(),start:last(c.lane)};
   mutate(q=>q.clips.push(next),next.id,next.start);
 });
 on('Delete',()=>mutate(q=>q.clips=q.clips.filter(c=>c.id!==id),'',0));
 $('Media').onchange=safe(e=>{const files=[...e.target.files];e.target.value='';return addFiles(files)});
 $('File').onchange=safe(e=>{
   const file=e.target.files[0];e.target.value='';
   if(file)return busy('Открываем проект',async(signal,progress)=>restore(await F.unpack(file),signal,progress,true));
 });
 liveText($('Name'),'name');
 for(const [el,k] of [['Color','color'],['Ratio','ratio']]){
   $(el).onchange=safe(e=>mutate(q=>q[k]=e.target.value));
 }
 $('Seek').oninput=e=>{stop();seek(Number(e.target.value))};
 $('Zoom').onchange=()=>{stop();refresh()};
 async function close(){
   if(job){job.abort();return}
   if($('Sheet').open){$('Sheet').close();return}
   stop();
   try{await flush()}catch(e){error(e);if(!confirm('Не удалось сохранить черновик. Выйти без сохранения?'))return}
   ui.hidden=true;document.body.classList.remove('video382');
   if(!wasOpen)previousBack();
 }
 on('Exit',()=>{wasOpen=true;return close()});
 window.mangoBack375=()=>ui.hidden?previousBack():safe(close)();
 document.addEventListener('keydown',e=>{
   if(ui.hidden||job||$('Sheet').open||e.target.closest('input,textarea,select,button'))return;
   if(e.code==='Space'){e.preventDefault();safe(play)()}
   if(e.ctrlKey&&e.code==='KeyZ'){e.preventDefault();$('Undo').click()}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!ui.hidden){stop();flush().catch(error)}});
 window.addEventListener('beforeunload',e=>{if(saved!==revision||job){e.preventDefault();e.returnValue=''}});
 async function open(file,ratio){
   window.pauseMotion382();ui.hidden=false;document.body.classList.add('video382');window.scrollTo(0,0);
   if(!initiated){
     initiated=true;refresh();
     try{
       await busy('Открываем видеостудию',async(signal,progress)=>{
         const store=await F.storage(),raw=await store.load();
         if(raw)await restore(raw,signal,progress,false);
         storage=store;
       });
     }catch(e){status('Без автосохранения',true);error(e)}
   }else refresh();
   if(file)await addFiles([file],ratio);
 }
 window.openVideo382=(file,ratio)=>{wasOpen=true;return open(file,ratio)};
 document.getElementById('videoStudio382').onclick=safe(()=>window.openVideo382());
 if(location.hash==='#video')safe(()=>open())();
})();
