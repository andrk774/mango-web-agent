// A profile-scoped capsule inside Mango. No background clipboard reads or system overlays.
(()=>{
'use strict';
const paths={
 pulse:'M2 12h5l3-9 4 18 3-9h5', down:'m6 9 6 6 6-6', close:'m6 6 12 12M6 18 18 6',
 play:'M7 4v16l13-8z',pause:'M8 5v14M16 5v14',prev:'M5 5v14M19 5 8 12l11 7z',next:'M19 5v14M5 5l11 7-11 7z',
 timer:'M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM10 2h4m-2 8v4l3 2',
 plus:'M5 12h14M12 5v14', copy:'M9 9h12v12H9zM15 6V3H3v12h3',volume:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q6 7 0 14',
 bell:'M4 17h16l-2-4v-3a6 6 0 0 0-12 0v3zM10 20q2 3 4 0',mic:'M4 9v6m4-9v12m4-15v18m4-14v10m4-8v6'
};
function el(tag,cls='',t=''){const x=document.createElement(tag);x.className=cls;x.textContent=t;return x}
function icon(name){
 const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
 s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');
 const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',paths[name]);s.append(p);return s
}
function btn(key,label,fn,svg='',compact=false){
 const b=el('button','d-button p379-button',compact?'':label);b.type='button';b.dataset.pro=key;
 if(svg)b.prepend(icon(svg));b.title=label;b.setAttribute('aria-label',label);
 b.onclick=fn;return b
}
function box(cls,...children){const r=el('div',cls);r.append(...children);return r}
const line=(...children)=>box('p379-row',...children);
const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function mount(root,{scene,side,go,guard,notify,mobile}){
 let page='files',mode='',live=true,player=null,owned=false,timerEnd=0,collapseTimer,flashed=0,hide=false;
 const log=[],clips=[],host=el('div'),body=el('div','p379-sheet'),bar=el('div','p379-pill'),
 wrap=box('p379-dock',bar,body,host),track=el('span','p379-track','Музыка'),meter=el('span','','Монитор'),
 focus=el('span','','Фокус'),bellCount=el('span','','0'),note=el('div','p379-note');
 scene.after(wrap);host.hidden=body.hidden=true;body.setAttribute('role','region');
 const tab=(key,name,ico,text)=>{
  const button=btn(key,name,()=>open(mode===key?'':key),ico,true);
  button.append(text);button.setAttribute('aria-expanded','false');return button
 };
 const music=tab('music','Музыка','mic',track),events=tab('events','Уведомления','bell',bellCount);
 const pulse=btn('monitor','Открыть монитор',()=>go('monitor'),'pulse',true);pulse.append(meter);
 const time=tab('time','Фокус и календарь','timer',focus),peek=btn('peek','Развернуть панель',reveal,'down',true);
 const mini=btn('toggle','Воспроизвести',toggle,'play',true);
 const copy=tab('clips','Буфер обмена','copy',el('span','p379-label','Буфер'));
 const buttons=[music,events,time,copy];
 const fold=btn('fold','Автоскрытие',()=>{hide=!hide;fold.setAttribute('aria-pressed',String(hide));open('');if(hide)wrap.classList.add('p379-small')},'down',true);
 fold.setAttribute('aria-pressed','false');
 bar.append(peek,pulse,music,mini,time,copy,events,fold);
 const seek=el('input','p379-seek'),duration=el('span','p379-length'),volume=el('input','p379-volume'),now=el('strong','p379-name');
 for(const [input,max,name] of [[seek,'1','Позиция трека'],[volume,'1','Громкость']]){
  input.type='range';input.min='0';input.max=max;input.step='.01';input.setAttribute('aria-label',name)
 }
 const play=btn('play','Воспроизвести',toggle,'play',true),file=el('input');
 file.type='file';file.accept='audio/*,.mp3,.ogg,.flac,.wav,.m4a,.opus';file.multiple=true;file.hidden=true;file.dataset.pro='input';
 const more=btn('add','Добавить музыку',()=>file.click(),'plus');
 function ensure(){
  if(!player){
   if(window.mangoPlayer379)player=window.mangoPlayer379;
   else{player=window.mountPlayer373(host);owned=true}
   for(const type of ['timeupdate','pause','play','volumechange','error','loadedmetadata','emptied'])player.audio.addEventListener(type,update);
  }
  return player
 }
 function toggle(){
  if(!ensure().count()){open('music');file.click();return}
  player.toggle()
 }
 function update(){
  if(!live)return;
  const p=player||window.mangoPlayer379,a=p?.audio,active=!!p?.count(),playing=active&&!a.paused;
  const title=active?p.title():'Музыка';if(track.textContent!==title)track.textContent=title;
  music.classList.toggle('p379-active',playing);
  const err=a?.error&&active;
  now.textContent=err?'Формат не поддерживается. Выберите другой файл.':active?title:'Добавьте трек с устройства';
  for(const b of [play,mini]){
   const label=playing?'Пауза':'Воспроизвести';
   if(b.title!==label){b.replaceChildren(icon(playing?'pause':'play'));b.title=label;b.setAttribute('aria-label',label)}
  }
  const size=Number.isFinite(a?.duration)?a.duration:0;
  seek.disabled=!size;seek.max=String(size||1);seek.value=String(a?.currentTime||0);
  duration.textContent=clock(a?.currentTime||0)+' / '+clock(size);
  volume.value=String(a?.volume??1);
 }
 seek.oninput=()=>{if(ensure().count()&&Number.isFinite(player.audio.duration))player.audio.currentTime=+seek.value};
 volume.oninput=()=>{ensure().audio.volume=+volume.value};
 file.onchange=async()=>{
  const files=Array.from(file.files).filter(f=>f.size>0&&(/^audio\//.test(f.type)||/\.(mp3|ogg|flac|wav|m4a|opus|aac)$/i.test(f.name)));
  file.value='';
  if(!files.length||files.length+ensure().count()>100){note.textContent='Выберите аудиофайлы. В очереди может быть до 100 треков.';return}
  try{
   const first=!player.count();await player.addMusic(files);
   if(!live)return;
   if(first&&player.count()&&page!=='vault')player.toggle();
   note.textContent='В очереди '+player.count();update()
  }catch{note.textContent='Не удалось открыть выбранные файлы.'}
 };
 function open(which){
  if(!live||page==='vault')return;
  mode=which;reveal();
  for(const b of buttons)b.setAttribute('aria-expanded',String(b.dataset.pro===mode));
  body.replaceChildren();body.hidden=!mode;note.textContent='';
  if(!mode)return;
  const title={music:'Плеер',events:'Уведомления',clips:'Буфер обмена',time:'Фокус и календарь'}[mode];
  body.setAttribute('aria-label',title);
  body.append(box('p379-row p379-head',el('strong','',title),btn('close','Закрыть',()=>open(''),'close',true)));
  if(mode==='music'){
   const p=ensure(),step=n=>{if(p.count()){p.step(n);update()}};
   body.append(now,line(seek,duration),line(btn('prev','Предыдущий',()=>step(-1),'prev',true),play,
    btn('next','Следующий',()=>step(1),'next',true),icon('volume'),volume),line(more,file),
    el('small','d-hint',owned?'Очередь закроется при выходе с рабочего стола.':'Общая очередь с разделом «Инструменты → Плеер».'));
   update()
  }else if(mode==='time'){
   const actions=line();
   for(const [key,label] of [['focus','Таймер'],['calendar','Календарь']]){
    const item=side.querySelector('[data-widget='+key+']');
    actions.append(btn(key,label,()=>{
     open('');if(side.hidden)go('files');
     const target=item&&!item.hidden?item:side;
     target.scrollIntoView({block:'center'});target.querySelector('button:not([disabled])')?.focus({preventScroll:true});
     if(!item||item.hidden)notify('Включите виджет «'+label+'» в настройках виджетов.')
    }))
   }
   body.append(el('p','d-hint',new Date().toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long'})),actions);
   const start=side.querySelector('[data-w=start]');
   if(start)body.append(btn('start',start.textContent+' · Фокус',()=>{start.click();open('time')},'timer'))
  }else if(mode==='events'){
   if(!log.length)body.append(el('p','d-hint','Новых уведомлений нет.'));
   else for(const text of log)body.append(el('p','p379-log',text));
   body.append(line(btn('guard','Защита',()=>{open('');guard()}),btn('clear','Очистить',()=>{log.length=0;bellCount.textContent='0';open('events')})))
  }else if(mode==='clips'){
   const input=el('textarea','d-in');input.maxLength=2000;input.rows=2;input.placeholder='Вставьте текст вручную';
   input.setAttribute('aria-label','Текст для буфера');
   body.append(el('small','d-hint','До 10 фрагментов в памяти. При выходе или открытии сейфа записи исчезнут. Не вставляйте пароли.'),input,
    line(btn('keep','Сохранить фрагмент',()=>{
     if(!input.value.trim()){input.focus();return}
     clips.unshift(input.value);clips.length=Math.min(10,clips.length);open('clips')
    }),btn('forget','Очистить',()=>{clips.length=0;open('clips')})));
   for(const text of clips)body.append(btn('copy',text.slice(0,76)+(text.length>76?'…':''),async()=>{
    input.value=text;input.focus();input.select();
    try{await navigator.clipboard.writeText(text);note.textContent='Скопировано.'}
    catch{note.textContent='Текст выделен. Используйте команду «Копировать».'}
   },'copy'))
  }
  body.append(note)
 }
 function reveal(){
  clearTimeout(collapseTimer);wrap.classList.remove('p379-small');
  if(hide&&!mode)collapseTimer=setTimeout(()=>{if(!wrap.matches(':focus-within')&&!mode)wrap.classList.add('p379-small')},4500)
 }
 function tick(){
  if(document.hidden||page==='vault')return;
  const left=Math.max(0,timerEnd-Date.now());
  focus.textContent=left?clock(Math.ceil(left/1000)):'Фокус';
  if(Date.now()>flashed)events.classList.remove('p379-flash')
 }
 const interval=setInterval(tick,1000);
 const outside=e=>{if(mode&&!wrap.contains(e.target))open('')};
 window.addEventListener('pointerdown',outside);wrap.addEventListener('focusout',reveal);
 update();
 return {
  switchPage(key){
   if(page!=='vault')open('');page=key;wrap.hidden=key==='vault';
   if(wrap.hidden){clips.length=0;log.length=0;bellCount.textContent='0';(player||window.mangoPlayer379)?.pause()}
   else{tick();update()}
  },
  indicator(data){meter.textContent=Number.isFinite(data?.cpu)?'ЦП '+Math.round(data.cpu)+'%':'Монитор'},
  focus(end){timerEnd=end;tick()},
  notice(text,bad){
   if(!live||!text||page==='vault'||log[0]?.endsWith(' · '+text))return;
   log.unshift(new Date().toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})+' · '+text);
   log.length=Math.min(log.length,15);bellCount.textContent=String(log.length);flashed=Date.now()+4000;
   events.classList.add('p379-flash');if(bad)reveal()
  },
  back(){if(!mode)return false;open('');return true},
  dispose(){
   live=false;clearInterval(interval);clearTimeout(collapseTimer);window.removeEventListener('pointerdown',outside);
   if(player)for(const type of ['timeupdate','pause','play','volumechange','error','loadedmetadata','emptied'])player.audio.removeEventListener(type,update);
   if(owned)player.destroy();clips.length=0;log.length=0;wrap.remove()
  }
 }
}
window.MangoPro379={mount,el,btn,box,line,icon};
})();
