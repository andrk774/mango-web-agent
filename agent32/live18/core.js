'use strict';
const live18=(()=>{
 const single=document.getElementById('mango-live');
 if(!single){
  modes.live=['Запись и эфир','Mango Live'];
  paths.live='M3 5h13v14H3z M16 10l6-4v12l-6-4z M7 10h4v4H7z'
 }
 let currentSession;
 const fmt=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(v=>String(v).padStart(2,'0')).join(':');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const clone=v=>JSON.parse(JSON.stringify(v));
 const stamp=()=>new Date().toISOString().slice(0,19).replaceAll(':','-');
 const uid=()=>crypto.getRandomValues(new Uint32Array(3)).join('-');
 const btn=(id,text,cl='')=>`<button class="${cl}" id="${id}">${text}</button>`;
 const options=(obj,cur)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}" ${String(cur)===k?'selected':''}>${esc(v)}</option>`).join('');
 const choose=(id,label,values,v)=>`<label>${label}<select id="${id}">${options(values,v)}</select></label>`;
 const check=(id,label,v)=>`<label class="check"><input id="${id}" type="checkbox" ${v?'checked':''}>${label}</label>`;
 const field=(id,label,v,kind='text',attr='')=>`<label>${label}<input id="${id}" type="${kind}" value="${esc(v)}" ${attr}></label>`;
 const range=(id,label,v,a,b)=>`<label><span>${label} <output>${v}</output></span><input id="${id}" type="range" value="${v}" min="${a}" max="${b}"></label>`;
 function mount(parent){
  if(currentSession)currentSession.stop();
  const host=document.createElement('div');host.id='live18';
  const root=host.attachShadow({mode:'open'});parent.replaceChildren(host);
  root.innerHTML=LAYOUT_HERE;
  const el=id=>root.getElementById(id);
  const ctrl=new AbortController(),signal=ctrl.signal;
  const msg=(s,bad=false)=>{el('notice').textContent=s;el('notice').className=bad?'err':''};
  const fail=e=>{
   const texts={NotAllowedError:'Доступ не предоставлен. Проверьте разрешение браузера и откройте студию в отдельной вкладке.',NotFoundError:'Браузер не нашёл устройство.',NotReadableError:'Устройство занято или недоступно.'};
   if(e?.name==='AbortError')return;
   const s=texts[e?.name]||e?.message||'Операция недоступна.';
   if(el('box').open)el('problem').textContent=s;else msg(s,true)
  };
  const guard=fn=>async e=>{try{await fn(e)}catch(err){fail(err)}};
  const click=(id,fn)=>el(id).onclick=guard(fn);
  function dialog(title,content){
   el('caption').textContent=title;el('content').innerHTML=content;el('problem').textContent='';
   if(!el('box').open)el('box').showModal()
  }
  const close=()=>el('box').close();
  click('close',close);
  el('content').oninput=e=>{const o=e.target.closest('label')?.querySelector('output');if(o)o.value=e.target.value};
  function request(title,label,value,fn){
   dialog(title,field('value',label,value,'text','maxlength="70"')+'<br>'+btn('ok','Готово','bright'));
   el('value').select();click('ok',()=>{const n=el('value').value.trim();if(!n)throw Error('Укажите название.');fn(n);close()});
   el('value').onkeydown=e=>{if(e.key==='Enter')el('ok').click()}
  }
  function download(blob,name){
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),90000)
  }
  function pick(accept,fn){
   const file=el('openFile');file.accept=accept;file.value='';file.onchange=guard(async()=>{if(file.files[0])await fn(file.files[0])});file.click()
  }
  const types={art:'Пейзаж',text:'Текст',clock:'Часы',count:'Отсчёт',color:'Заливка',screen:'Экран',mic:'Микрофон',camera:'Камера',media:'Медиафайл',image:'Изображение',forma:'Персонаж',scene:'Сцена'};
  const devices=['screen','mic','camera','image','media'];
  const sizes={'1280x720':'HD · 1280 × 720','1920x1080':'Full HD · 1920 × 1080','720x1280':'Вертикаль · 720 × 1280','1080x1920':'Вертикаль · 1080 × 1920','1080x1080':'Квадрат · 1080 × 1080','854x480':'SD · 854 × 480'};
  const cfg={size:'1280x720',fps:30,bitrate:5,format:'webm',duration:500,transition:'fade',toDisk:false};
  const layer=(type,x={})=>({type,name:types[type],id:uid(),source:uid(),show:true,lock:false,x:0,y:0,w:100,h:100,rotation:0,opacity:100,crop:0,mirror:false,fit:'contain',brightness:100,contrast:100,saturate:100,blur:0,chroma:0,color:'#fff6eb',text:'Ваш текст',font:9,shade:true,seconds:60,clip:'wave',hero:'2',...x});
  const scene=(name,layers=[])=>({name,layers,id:uid()});
  function initial(){
   const title=(t)=>layer('text',{name:'Заголовок',text:t,x:7,y:36,w:86,h:23,font:13,shade:false});
   const label=layer('text',{name:'Подпись',text:'M A N G O   /   L I V E',y:27,h:9,font:3.2,shade:false,color:'#ffd697'});
   return {version:1,config:{...cfg},scenes:[
    scene('Заставка',[layer('art'),label,title('Скоро начнём'),layer('clock',{x:36,y:65,w:28,h:9,font:4.3,shade:false})]),
    scene('Рабочий стол',[layer('color',{color:'#192232',name:'Фон'})]),
    scene('Перерыв',[layer('art'),title('Перерыв'),layer('count',{x:37,y:64,w:26,h:13,font:6,seconds:300})])
   ]}
  }
  const memoryKey='mango.live.workspace.v1', media=new Map(),timers=new Map(),undo=[];
  const validId=s=>typeof s==='string'&&/^[0-9-]{3,65}$/.test(s);
  const levels={x:[-100,100],y:[-100,100],w:[2,200],h:[2,200],rotation:[-180,180],opacity:[0,100],crop:[0,44],brightness:[0,200],contrast:[0,200],saturate:[0,200],blur:[0,20],chroma:[0,100],font:[1,40],seconds:[1,86400]};
  function parse(raw){
   const v=JSON.parse(raw);
   if(v.version!==1||!Array.isArray(v.scenes)||v.scenes.length<1||v.scenes.length>40)throw Error('Выберите проект Mango Live.');
   const c={...cfg},q=v.config||{};
   for(const [k,allowed] of Object.entries({size:Object.keys(sizes),fps:[24,30,60],bitrate:[2,5,8,12,20],duration:[200,500,1000,2000],transition:['cut','fade','wipe','black'],format:['webm','mp4']}))
    if(allowed.includes(q[k]))c[k]=q[k];
   c.toDisk=q.toDisk===true;
   const ids=new Set(),unique=k=>{if(!validId(k)||ids.has(k))throw Error('Неверный идентификатор в проекте.');ids.add(k);return k};
   const scenes=v.scenes.map(s=>{
    if(!Array.isArray(s.layers)||s.layers.length>50)throw Error('Максимум 50 источников на сцену.');
    return {name:String(s.name).slice(0,70),id:unique(s.id),layers:s.layers.map(l=>{
     if(!Object.hasOwn(types,l.type)||!validId(l.source))throw Error('Неизвестный источник.');
     const n=layer(l.type,{id:unique(l.id),source:l.source,name:String(l.name).slice(0,70),text:String(l.text).slice(0,380)});
     for(const [k,[a,b]] of Object.entries(levels))if(Number.isFinite(l[k]))n[k]=clamp(l[k],a,b);
     for(const k of ['lock','show','mirror','shade'])if(typeof l[k]==='boolean')n[k]=l[k];
     if(/^#[0-9a-f]{6}$/i.test(l.color))n.color=l.color;
     if(['cover','contain','stretch'].includes(l.fit))n.fit=l.fit;
     if(['wave','dance','bow','idle','run','walk'].includes(l.clip))n.clip=l.clip;
     if(['0','1','2','3'].includes(l.hero))n.hero=l.hero;
     return n
    })}
   });
   validateLinks(scenes);
   return {config:c,scenes,version:1}
  }
  function validateLinks(scenes){
   function walk(s,seen){
    if(seen.has(s.id)||seen.size>4)throw Error('Сцены не должны ссылаться на себя. Допустимо четыре уровня вложения.');
    const set=new Set(seen);set.add(s.id);
    for(const id of new Set(s.layers.filter(l=>l.type==='scene').map(l=>l.source))){
     const next=scenes.find(z=>z.id===id);if(!next)throw Error('Вложенная сцена не найдена.');walk(next,set)
    }
   }
   for(const s of scenes)walk(s,new Set())
  }
  let data=initial();
  try{const s=localStorage.getItem(memoryKey);if(s)data=parse(s)}catch{}
  let config=data.config,scenes=data.scenes,program=scenes[0],edit=program,studio=false,selected=edit.layers.at(-1),mix=null;
  let closed=false,raf,last=0,tick=performance.now(),frames=0,fps=0;
  function save(){try{localStorage.setItem(memoryKey,JSON.stringify(data))}catch{}}
  function before(){undo.push(JSON.stringify(data));if(undo.length>25)undo.shift();el('undo').disabled=false}
  function change(fn){before();fn();refresh()}
  function ensureRoom(s=edit){if(s.layers.length>=50)throw Error('До 50 источников на сцену.')}
  function reset(next,clearMedia=false){
   if(clearMedia)disconnectAll();
   const id=edit.id,pg=program.id;cache.clear();for(const [k,v] of actors)dropActor(k,v);
   data=next;scenes=data.scenes;config=data.config;
   program=scenes.find(s=>s.id===pg)||scenes[0];edit=studio?(scenes.find(s=>s.id===id)||program):program;
   selected=edit.layers.at(-1);mix=null;timers.clear();resize();refresh()
  }
  function addScene(s){
   if(scenes.length>=40)throw Error('До 40 сцен.');
   change(()=>{scenes.push(s);switchTo(s)})
  }
  click('new',()=>request('Новая сцена','Название','Сцена '+(scenes.length+1),n=>addScene(scene(n))));
  click('rename',()=>request('Имя сцены','Название',edit.name,n=>change(()=>edit.name=n)));
  click('copy',()=>addScene(scene((edit.name+' · копия').slice(0,70),edit.layers.map(l=>({...l,id:uid()})))));
  click('delScene',()=>{
   if(scenes.length===1)throw Error('Нужна хотя бы одна сцена.');
   if(scenes.some(s=>s.layers.some(l=>l.type==='scene'&&l.source===edit.id)))throw Error('Сначала уберите ссылки на эту сцену.');
   if(!confirm('Удалить сцену «'+edit.name+'»?'))return;
   change(()=>{scenes.splice(scenes.indexOf(edit),1);if(edit===program)program=scenes[0];edit=program;selected=edit.layers.at(-1);mix=null})
  });
  click('undo',()=>{if(undo.length&&!capturing())reset(parse(undo.pop()))});
  click('project',()=>{
   dialog('Проект студии',`<p>Сохраняются расположение, оформление, тексты и настройки. Файлы и устройства надо подключить заново. При открытии проекта текущие устройства отключатся.</p><div class="row">${btn('json','Скачать JSON','bright')}${btn('import','Открыть JSON')}${btn('reset','Сбросить проект')}</div>`);
   click('json',()=>download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'Mango-'+stamp()+'.live.json'));
   function load(v){if(capturing())throw Error('Остановите запись и буфер.');if(confirm('Заменить текущие сцены?')){before();close();reset(v,true)}}
   click('import',()=>pick('.json',async f=>{if(f.size>2e6)throw Error('Файл больше 2 МБ.');load(parse(await f.text()))}));
   click('reset',()=>load(initial()))
  });
  function activate(s){
   if(program===s)return;
   const from=program;program=s;
   mix=config.transition==='cut'?null:{from,start:performance.now(),kind:config.transition};
   for(const l of program.layers)if(l.type==='count')timers.delete(l.id);
   audioRoutes()
  }
  function switchTo(s){edit=s;selected=s.layers.at(-1);if(!studio)activate(s);refresh()}
  click('studio',()=>{studio=!studio;switchTo(program)});
  click('take',()=>{const old=program;activate(edit);switchTo(old)});
  el('transition').onchange=e=>{config.transition=e.target.value;save()};
  function move(n){
   if(!selected||selected.lock)return;
   const a=edit.layers,i=a.indexOf(selected);
   if(i+n>=0&&i+n<a.length)change(()=>{a.splice(i,1);a.splice(i+n,0,selected)})
  }
  click('up',()=>move(1));click('down',()=>move(-1));
  click('remove',()=>{if(selected&&!selected.lock)change(()=>{edit.layers.splice(edit.layers.indexOf(selected),1);selected=edit.layers.at(-1)})});
  function insert(l){ensureRoom();change(()=>{edit.layers.push(l);selected=l})}
  click('reuse',()=>{
   const list=scenes.flatMap(s=>s.layers.map(l=>[l,s])).filter(([l,s])=>s!==edit&&l.type!=='scene');
   if(!list.length)throw Error('В других сценах пока нет доступных источников.');
   dialog('Использовать источник',choose('item','Сцена и источник',list.map(([l,s])=>s.name+' / '+l.name),0)+'<br>'+btn('ok','Добавить','bright'));
   click('ok',()=>{const l=list[+el('item').value][0];insert({...l,id:uid(),lock:false});close()})
  });
  async function add(type){
   if(!type)return;
   ensureRoom();
   if(type==='scene'){
    const list=scenes.filter(s=>s!==edit);
    if(!list.length)throw Error('Создайте ещё одну сцену.');
    dialog('Вложенная сцена',choose('item','Сцена',list.map(s=>s.name),0)+'<br>'+btn('ok','Добавить','bright'));
    click('ok',()=>{const s=list[+el('item').value],l=layer('scene',{source:s.id,name:s.name});validateLinks(scenes.map(a=>a===edit?{...a,layers:[...a.layers,l]}:a));insert(l);close()});return
   }
   const l=layer(type);
   if(['camera','forma'].includes(type))Object.assign(l,{x:65,y:48,w:33,h:50});
   if(['text','clock','count'].includes(type))Object.assign(l,{x:10,y:40,w:80,h:20});
   if(devices.includes(type))return connect(l,true);
   if(type==='forma'&&!window.mangoActor18)throw Error('Модуль Forma недоступен.');
   insert(l);if(['text','count','color','forma'].includes(type))properties(l)
  }
  root.querySelectorAll('[data-add]').forEach(b=>b.onclick=guard(()=>add(b.dataset.add)));
  el('add').onchange=guard(e=>{const v=e.target.value;e.target.value='';return add(v)});
  function properties(l){
   if(!l||l.lock)return;
   const m=media.get(l.source),hasText=['text','clock','count'].includes(l.type);
   const visual=l.type!=='mic';
   let html='<div class="fields">'+field('name','Название',l.name,'text','maxlength="70"')+btn('fit','На весь кадр');
   if(l.type==='text')html+='<label class="wide">Надпись<textarea id="text" maxlength="380">'+esc(l.text)+'</textarea></label>';
   if(l.type==='count')html+=field('seconds','Секунд',l.seconds,'number','min=1 max=86400')+btn('restart','Сначала');
   if(hasText)html+=range('font','Размер текста',l.font,1,40)+check('shade','Подложка',l.shade);
   if(hasText||l.type==='color')html+=field('color','Цвет',l.color,'color');
   if(l.type==='forma')html+=choose('hero','Персонаж',['Мира','Рэй','Астра','Дана'],l.hero)+choose('clip','Движение',{wave:'Приветствие',idle:'Дыхание',dance:'Танец',bow:'Поклон',walk:'Ходьба',run:'Бег'},l.clip);
   if(visual){
    for(const [k,name] of Object.entries({x:'X, %',y:'Y, %',w:'Ширина, %',h:'Высота, %',rotation:'Поворот, °',opacity:'Видимость, %'}))html+=range(k,name,l[k],...levels[k]);
    html+=choose('fitMode','Пропорции',{contain:'Вместить',cover:'Заполнить',stretch:'Растянуть'},l.fit)+check('mirror','Отразить',l.mirror);
    if(!hasText&&l.type!=='color')for(const [k,name] of Object.entries({crop:'Обрезать края, %',brightness:'Яркость',contrast:'Контраст',saturate:'Насыщенность',blur:'Размытие',chroma:'Зелёный фон'}))html+=range(k,name,l[k],...levels[k])
   }
   html+='</div>';
   if(devices.includes(l.type))html+=btn('link',m?'Заменить источник':'Подключить','bright');
   if(l.type==='media'&&m)html+=btn('play',m.node.paused?'Воспроизвести':'Пауза')+btn('rewind','В начало')+check('loop','Повторять',m.node.loop);
   if(m?.gain)html+='<p>Мониторинг может создавать эхо. Используйте наушники.</p><div class="fields">'+range('pan','Баланс',Math.round(m.pan.pan.value*100),-100,100)+range('delay','Задержка, мс',Math.round(m.delay.delayTime.value*1000),0,1500)+check('monitor','Слушать',m.monitor.gain.value>0)+check('comp','Компрессор',m.compressor.ratio.value>1)+'</div>';
   dialog('Свойства источника',html+'<p>Позицию можно менять мышью прямо в кадре. Масштаб меняется колесом.</p>'+btn('done','Готово','bright'));
   before();
   const refreshProps=()=>{
    for(const k of Object.keys(levels))if(el(k))l[k]=clamp(+el(k).value,...levels[k]);
    for(const k of ['name','text','clip','hero','color'])if(el(k))l[k]=el(k).value;
    for(const k of ['mirror','shade'])if(el(k))l[k]=el(k).checked;
    if(el('fitMode'))l.fit=el('fitMode').value;
    if(el('loop'))m.node.loop=el('loop').checked;
    if(el('monitor')){m.monitor.gain.value=Number(el('monitor').checked);m.pan.pan.value=+el('pan').value/100;m.delay.delayTime.value=+el('delay').value/1000;m.compressor.ratio.value=el('comp').checked?5:1}
    refresh()
   };
   el('content').querySelectorAll('input,textarea,select').forEach(n=>n.oninput=refreshProps);
   el('fit').hidden=!visual;click('fit',()=>{Object.assign(l,{x:0,y:0,w:100,h:100,rotation:0,crop:0});refresh();close()});
   if(el('link'))click('link',()=>{close();return connect(l,false)});
   if(el('restart'))click('restart',()=>timers.delete(l.id));
   if(el('play')){
    click('play',async()=>{if(m.node.paused)await m.node.play();else m.node.pause();el('play').textContent=m.node.paused?'Воспроизвести':'Пауза'});
    click('rewind',()=>m.node.currentTime=0)
   }
   click('done',()=>{refreshProps();close()})
  }
  click('props',()=>properties(selected));
  function refresh(){
   if(closed)return;
   for(const [id,item] of media)if(!scenes.some(s=>s.layers.some(l=>l.source===id)))dispose(id,item);
   for(const [id,item] of actors)if(!scenes.some(s=>s.layers.some(l=>l.id===id)))dropActor(id,item);
   el('transition').value=config.transition;el('nextPane').hidden=el('take').hidden=!studio;
   el('studio').setAttribute('aria-pressed',studio);
   el('next').textContent=edit.name;el('current').textContent=program.name;
   el('take').disabled=edit===program;
   el('scenes').innerHTML=scenes.map((s,i)=>`<div class="item ${s===edit?'active':''} ${studio&&s===program?'onair':''}"><button data-index="${i}"><span class="num">${String(i+1).padStart(2,'0')}</span>${esc(s.name)}</button></div>`).join('');
   el('scenes').querySelectorAll('button').forEach(b=>b.onclick=()=>switchTo(scenes[+b.dataset.index]));
   el('sources').innerHTML=[...edit.layers].reverse().map(l=>{
    const missing=devices.includes(l.type)&&!media.has(l.source);
    return `<div class="item ${selected===l?'active':''} ${missing?'missing':''}" data-id="${l.id}"><button title="${esc(types[l.type])}">${missing?'＋ ':''}${esc(l.name||types[l.type])}</button><button class="${l.show?'':'dim'}" title="Показать или скрыть">${l.show?'◉':'○'}</button><button title="Блокировка">${l.lock?'◆':'◇'}</button></div>`
   }).join('')||'<div class="empty">Добавьте экран, камеру или файл на панели сверху.</div>';
   el('sources').querySelectorAll('.item').forEach(row=>{
    const l=edit.layers.find(x=>x.id===row.dataset.id),[name,show,lock]=row.children;
    name.onclick=guard(()=>{selected=l;refresh();if(devices.includes(l.type)&&!media.has(l.source))return connect(l,false)});
    show.onclick=()=>change(()=>l.show=!l.show);lock.onclick=()=>change(()=>l.lock=!l.lock)
   });
   el('tools').querySelectorAll('button').forEach(b=>b.disabled=!selected||selected.lock);
   el('undo').disabled=!undo.length||capturing();
   audioRoutes();mixer();save()
  }
  let audio,destination,master,muted=false;
  function initAudio(){
   if(!audio){
    audio=new AudioContext();destination=audio.createMediaStreamDestination();
    master=audio.createGain();master.gain.value=muted?0:1;
    const limit=audio.createDynamicsCompressor();limit.threshold.value=-3;limit.ratio.value=16;limit.attack.value=.002;
    master.connect(limit).connect(destination)
   }
   if(audio.state==='suspended')audio.resume().catch(fail)
  }
  function attach(item,source){
   const gain=audio.createGain(),analyser=audio.createAnalyser(),pan=audio.createStereoPanner(),delay=audio.createDelay(2),compressor=audio.createDynamicsCompressor(),monitor=audio.createGain();
   compressor.threshold.value=-22;compressor.ratio.value=1;monitor.gain.value=0;gain.gain.value=0;
   analyser.fftSize=1024;
   source.connect(compressor).connect(delay).connect(pan).connect(gain).connect(analyser);
   analyser.connect(master);analyser.connect(monitor).connect(audio.destination);
   Object.assign(item,{source,gain,analyser,pan,delay,compressor,monitor,volume:1,mute:false,samples:new Float32Array(analyser.fftSize)})
  }
  function dispose(id,item){
   if(media.get(id)===item)media.delete(id);
   item.stream?.getTracks().forEach(t=>t.stop());
   if(item.node?.pause){item.node.pause();item.node.srcObject=null;item.node.removeAttribute('src');item.node.load()}
   if(item.url)URL.revokeObjectURL(item.url);
   for(const k of ['source','gain','analyser','pan','delay','compressor','monitor'])item[k]?.disconnect()
  }
  let generation=0;
  function disconnectAll(){generation++;for(const [id,m] of media)dispose(id,m)}
  click('release',()=>{disconnectAll();refresh();msg('Камеры, микрофоны и файлы отключены.')});
  async function connect(l,isNew){
   const token=generation,target=edit;
   function install(m){
    if(closed||token!==generation||!scenes.includes(target)||(!isNew&&!target.layers.includes(l))){dispose(null,m);return}
    if(isNew&&target.layers.length>=50){dispose(null,m);throw Error('До 50 источников на сцену.')}
    before();
    if(media.has(l.source))dispose(l.source,media.get(l.source));
    media.set(l.source,m);
    if(isNew){target.layers.push(l);if(edit===target)selected=l}
    refresh();msg('Подключено · '+l.name+(m.gain?' · звук на выходе':''))
   }
   const video=()=>{const v=document.createElement('video');v.autoplay=true;v.playsInline=true;return v};
   initAudio();
   if(['media','image'].includes(l.type)){
    pick(l.type==='image'?'image/png,image/jpeg,image/webp,image/gif':'video/*,audio/*',async f=>{
     if(l.type==='image'&&!['image/jpeg','image/webp','image/gif','image/png'].includes(f.type))throw Error('Нужен PNG, JPEG, GIF или WebP.');
     const m={url:URL.createObjectURL(f)};
     try{
      if(l.type==='image'){m.node=new Image();m.node.src=m.url;await m.node.decode()}
      else{
       m.node=video();m.node.loop=true;m.node.src=m.url;attach(m,audio.createMediaElementSource(m.node));
       await m.node.play()
      }
      if(isNew)l.name=f.name.slice(0,65);
      install(m)
     }catch(e){dispose(null,m);throw e}
    });return
   }
   const d=navigator.mediaDevices;
   if(!d||l.type==='screen'&&!d.getDisplayMedia)throw Error('Захват недоступен. Откройте студию в отдельном окне настольного браузера.');
   const m={};
   try{
    m.stream=await (l.type==='screen'?d.getDisplayMedia({video:true,audio:true}):d.getUserMedia(l.type==='mic'?{audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}:{video:{width:{ideal:1280},height:{ideal:720}}}));
    if(token!==generation||closed){dispose(null,m);return}
    const videoTrack=m.stream.getVideoTracks()[0],sound=m.stream.getAudioTracks()[0];
    if(videoTrack){m.node=video();m.node.muted=true;m.node.srcObject=m.stream;await m.node.play()}
    if(sound)attach(m,audio.createMediaStreamSource(m.stream));
    const mainTrack=videoTrack||sound;
    if(!mainTrack||mainTrack.readyState!=='live')throw Error('Захват завершён.');
    mainTrack.onended=()=>{if(media.get(l.source)===m){dispose(l.source,m);refresh();msg('Захват завершён. Нажмите на название источника для подключения.')}};
    install(m)
   }catch(e){dispose(null,m);throw e}
  }
  function audioRoutes(){
   const active=new Set(),seen=new Set();
   function walk(s){
    if(!s||seen.has(s))return;seen.add(s);
    for(const l of s.layers)if(l.show){active.add(l.source);if(l.type==='scene')walk(scenes.find(a=>a.id===l.source))}
   }
   walk(program);
   for(const [id,m] of media)if(m.gain){
    m.live=active.has(id);m.gain.gain.setTargetAtTime(!m.live||m.mute?0:m.volume,audio.currentTime,.012)
   }
  }
  function mixer(){
   const box=el('mixer');box.replaceChildren();
   for(const [id,m] of media){
    if(!m.gain)continue;
    const l=scenes.flatMap(s=>s.layers).find(l=>l.source===id);
    const div=document.createElement('div');div.className='channel';
    div.innerHTML=`<div class="row"><b class="grow">${esc(l.name)}</b><small>${m.live?'На выходе':'Резерв'}</small><button aria-pressed="${m.mute}">${m.mute?'Выкл.':'Звук'}</button></div><div class="meter"></div><div class="row"><input class="grow" aria-label="Громкость" type="range" max="150" value="${Math.round(m.volume*100)}"><small>${Math.round(m.volume*100)}%</small></div>`;
    box.append(div);m.meter=div.querySelector('.meter');
    div.querySelector('input').oninput=e=>{m.volume=e.target.value/100;e.target.nextSibling.textContent=e.target.value+'%';audioRoutes()};
    div.querySelector('button').onclick=()=>{m.mute=!m.mute;audioRoutes();mixer()}
   }
   if(!box.children.length)box.innerHTML='<div class="empty">Здесь появятся дорожки микрофона, медиафайла и экрана со звуком. Мониторинг включается в свойствах.</div>'
  }
  click('master',()=>{muted=!muted;if(master)master.gain.value=muted?0:1;el('master').textContent=muted?'Звук выкл.':'Звук вкл.';el('master').setAttribute('aria-pressed',muted)});
  const actors=new Map(),cache=new Map(),canvas=()=>document.createElement('canvas'),output=el('program'),preview=el('preview'),keyCanvas=canvas();
  const dropActor=(k,a)=>{a.stop?.();actors.delete(k)};
  let width,height,art;
  function resize(){
   [width,height]=config.size.split('x').map(Number);
   for(const c of [output,preview]){c.width=width;c.height=height}
   cache.clear();art=null
  }
  function landscape(g){
   if(!art){
    art=canvas();art.width=width;art.height=height;
    const c=art.getContext('2d'),w=width,h=height;
    const sky=c.createLinearGradient(0,0,0,h);
    ['#101631','#353164','#a45985','#f59879','#ffe0a0'].forEach((v,i)=>sky.addColorStop(i*.25,v));c.fillStyle=sky;c.fillRect(0,0,w,h);
    const sun=c.createRadialGradient(.81*w,.65*h,0,.81*w,.65*h,.42*h);
    sun.addColorStop(0,'#ffefa1');sun.addColorStop(.42,'#fea35380');sun.addColorStop(1,'#ffb54900');
    c.fillStyle=sun;c.fillRect(0,0,w,h);c.fillStyle='#ffe099';c.beginPath();c.arc(.81*w,.65*h,.106*Math.min(w,h),0,2*Math.PI);c.fill();
    c.fillStyle='#fff8';for(let i=0;i<100;i++)c.fillRect(w*(.7181*i%1),h*(.4137*i%.47),1+i%3,1+i%3);
    ['#713d67','#462c5d','#242142','#15172f'].forEach((color,j)=>{
     c.fillStyle=color;c.beginPath();c.moveTo(0,h);
     for(let i=0;i<=240;i++){
      const x=i/240,y=.645+.077*j+.14*Math.sin(Math.PI*x)+.056*Math.cos(x*13+j*2)+.024*Math.sin(x*38+j)+.009*Math.cos(x*124);
      c.lineTo(x*w,y*h)
     }c.lineTo(w,h);c.fill()
    });
   }
   g.drawImage(art,0,0)
  }
  function textLayer(g,l,w,h,t){
   let str=l.text;
   if(l.type==='clock')str=new Date().toLocaleTimeString('ru-RU',{hour12:false});
   if(l.type==='count'){
    if(!timers.has(l.id))timers.set(l.id,t);
    str=fmt(Math.max(0,Math.ceil(l.seconds-(t-timers.get(l.id))/1000)))
   }
   if(l.shade){g.fillStyle='#0c0f20b3';g.fillRect(0,0,w,h)}
   const lines=str.split('\n').slice(0,12);
   let size=Math.min(height*l.font/100,h/lines.length*.84);
   g.font='700 '+size+'px system-ui,sans-serif';
   size*=Math.min(1,w*.96/Math.max(1,...lines.map(n=>g.measureText(n).width)));
   g.font='700 '+size+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=l.color;
   g.shadowColor='#10092e45';g.shadowBlur=size*.12;g.shadowOffsetY=size*.035;
   lines.forEach((v,i)=>g.fillText(v,w/2,h*.48+(i-(lines.length-1)/2)*size*1.12))
  }
  function drawMedia(g,l,n,w,h){
   if(!n)return;
   let a=n.videoWidth??n.naturalWidth??n.width,b=n.videoHeight??n.naturalHeight??n.height;
   if(!a||!b||n.readyState<2)return;
   if(l.chroma){
    const z=Math.min(1,960/a,720/b);keyCanvas.width=Math.round(z*a)||1;keyCanvas.height=Math.round(z*b)||1;
    const q=keyCanvas.getContext('2d',{willReadFrequently:true});a=keyCanvas.width;b=keyCanvas.height;q.drawImage(n,0,0,a,b);
    const img=q.getImageData(0,0,a,b),d=img.data;
    for(let j=0;j<d.length;j+=4){
     const k=d[j+1]-Math.max(d[j],d[j+2]);if(k>0)d[j+3]*=clamp((131-l.chroma*1.05-k)/25,0,1)
    }
    q.putImageData(img,0,0);n=keyCanvas
   }
   const r=l.crop/100,u=a*(1-2*r),v=b*(1-2*r),f=l.fit==='cover'?Math.max(w/u,h/v):Math.min(w/u,h/v);
   const dw=l.fit==='stretch'?w:u*f,dh=l.fit==='stretch'?h:v*f;
   g.drawImage(n,a*r,b*r,u,v,(w-dw)/2,(h-dh)/2,dw,dh)
  }
  function render(s,t){
   let entry=cache.get(s);
   if(!entry){if(cache.size>=10)cache.delete(cache.keys().next().value);const c=canvas();c.width=width;c.height=height;entry={c};cache.set(s,entry)}
   const {c}=entry;
   if(entry.time===t)return c;
   entry.time=t;
   const g=c.getContext('2d');
   g.clearRect(0,0,width,height);
   for(const l of s.layers){
    if(!l.show||l.type==='mic')continue;
    const w=l.w*width/100,h=l.h*height/100;
    g.save();
    try{
     g.translate(l.x*width/100+w/2,l.y*height/100+h/2);g.rotate(l.rotation*Math.PI/180);g.scale(l.mirror?-1:1,1);g.translate(-w/2,-h/2);g.beginPath();g.rect(0,0,w,h);g.clip();
     g.globalAlpha=l.opacity/100;
     if(l.brightness!==100||l.contrast!==100||l.saturate!==100||l.blur)g.filter='brightness('+l.brightness+'%) contrast('+l.contrast+'%) saturate('+l.saturate+'%) blur('+l.blur+'px)';
     if(l.type==='art'){g.scale(w/width,h/height);landscape(g)}
     else if(l.type==='color'){g.fillStyle=l.color;g.fillRect(0,0,w,h)}
     else if(['text','clock','count'].includes(l.type))textLayer(g,l,w,h,t);
     else if(l.type==='scene')drawMedia(g,l,render(scenes.find(v=>v.id===l.source),t),w,h);
     else if(l.type==='forma'){
      let a=actors.get(l.id);
      if(a&&a.hero!==l.hero){dropActor(l.id,a);a=null}
      if(!a){
       for(const [key,obj] of actors)if(actors.size>=3&&obj.lastUse!==t)dropActor(key,obj);
       if(actors.size>=3)throw Error('До трёх активных персонажей.');
       a=window.mangoActor18(l.hero);actors.set(l.id,a)
      }
      a.lastUse=t;drawMedia(g,l,a.frame(t,l.clip),w,h)
     }else drawMedia(g,l,media.get(l.source)?.node,w,h)
    }catch(e){l.show=false;msg('Источник «'+l.name+'» отключён. '+e.message,true);queueMicrotask(refresh)}
    finally{g.restore()}
   }
   return c
  }
  function draw(t){
   for(const s of cache.keys())if(!scenes.includes(s))cache.delete(s);
   const o=output.getContext('2d',{alpha:false}),now=render(program,t);
   o.fillStyle='black';o.fillRect(0,0,width,height);
   if(mix&&t-mix.start<config.duration){
    const k=clamp((t-mix.start)/config.duration,0,1);
    o.save();
    if(mix.kind==='black'){o.globalAlpha=Math.abs(2*k-1);o.drawImage(k<.5?render(mix.from,t):now,0,0)}
    else{
     o.drawImage(render(mix.from,t),0,0);
     if(mix.kind==='wipe'){o.beginPath();o.rect(0,0,k*width,height);o.clip()}else o.globalAlpha=k;
     o.drawImage(now,0,0)
    }
    o.restore()
   }else{mix=null;o.drawImage(now,0,0)}
   if(studio){const g=preview.getContext('2d',{alpha:false});g.fillStyle='#000';g.fillRect(0,0,width,height);g.drawImage(render(edit,t),0,0)}
   for(const m of media.values())if(m.analyser&&m.meter){
    m.analyser.getFloatTimeDomainData(m.samples);let peak=0;for(const v of m.samples)peak=Math.max(Math.abs(v),peak);
    m.meter.style.setProperty('--cut',clamp(-33*Math.log10(peak+.0001),0,100)+'%')
   }
  }
  function loop(t){
   if(closed)return;
   raf=requestAnimationFrame(loop);
   if(t-last<1000/config.fps-1)return;
   last=t;draw(t);frames++;
   if(t-tick>=900){
    fps=Math.round(frames*1000/(t-tick));tick=t;frames=0;
    el('stats').textContent=config.size.replace('x',' × ')+'   ·   '+fps+' кадр/с   ·   '+config.bitrate+' Мбит/с';
    el('clock').textContent=fmt(rec?elapsed(rec):0)
   }
  }
  for(const c of [preview,output]){
   let drag;
   const point=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100]};
   c.onpointerdown=e=>{
    if(studio!==(c===preview)||document.fullscreenElement)return;
    const [x,y]=point(e);
    const l=[...edit.layers].reverse().find(l=>l.type!=='mic'&&l.show&&!l.lock&&x>=l.x&&x<=l.x+l.w&&y>=l.y&&y<=l.y+l.h);
    if(!l)return;
    selected=l;drag={l,x:x-l.x,y:y-l.y};c.setPointerCapture(e.pointerId);refresh()
   };
   c.onpointermove=e=>{if(!drag)return;
    if(!drag.changed){before();drag.changed=true}
    const [x,y]=point(e);drag.l.x=clamp(Math.round(x-drag.x),-99,99);drag.l.y=clamp(Math.round(y-drag.y),-99,99)
   };
   c.onlostpointercapture=()=>{drag=null;save()};
   c.onwheel=e=>{
    if(!selected||selected.lock||studio!==(c===preview))return;
    e.preventDefault();const k=e.deltaY>0?.94:1.06;before();
    for(const [size,pos] of [['w','x'],['h','y']]){
     const v=clamp(selected[size]*k,2,200);selected[pos]=clamp(selected[pos]+(selected[size]-v)/2,-99,99);selected[size]=v
    }save()
   };
   c.ondblclick=()=>{if(studio===(c===preview))properties(selected)}
  }
  click('full',()=>output.requestFullscreen());
  click('still',()=>output.toBlob(b=>{if(b)download(b,'Mango-'+stamp()+'.png')}));
  function settings(){
   if(capturing())throw Error('Остановите запись и буфер перед сменой формата.');
   const vals=ns=>Object.fromEntries(ns.map(n=>[n,n]));
   dialog('Параметры видео','<div class="fields">'+choose('size','Кадр',sizes,config.size)+choose('fps','Кадров в секунду',vals([24,30,60]),config.fps)+choose('bitrate','Битрейт, Мбит/с',vals([2,5,8,12,20]),config.bitrate)+choose('format','Контейнер',{webm:'WebM',mp4:'MP4'},config.format)+choose('duration','Переход, мс',vals([200,500,1000,2000]),config.duration)+check('disk','Записывать сразу в файл',config.toDisk)+'</div><p>Для длинных сессий используйте прямую запись на диск в Chrome или Edge. В памяти запись ограничена 320 МиБ. Поддержка MP4 зависит от браузера.</p>'+btn('apply','Применить','bright'));
   el('disk').disabled=!window.showSaveFilePicker;if(el('disk').disabled)el('disk').checked=false;
   click('apply',()=>{
    if(el('disk').checked&&!window.showSaveFilePicker)throw Error('Прямая запись недоступна.');
    const format=el('format').value;codec(format);
    before();config.size=el('size').value;config.format=format;config.toDisk=el('disk').checked;
    for(const key of ['bitrate','duration','fps'])config[key]=+el(key).value;
    resize();save();close()
   })
  }
  click('setup',settings);
  let rec=null,opening=false,ring=null,outputStream,held=0;
  const records=new Set(),urls=new Set(),limit=320*1024**2;
  function capturing(){return !!(rec||ring||opening||records.size)}
  function codec(format){
   if(!window.MediaRecorder||!output.captureStream||!window.AudioContext)throw Error('Для записи откройте студию в настольном Chrome или Edge.');
   const mime=(format==='mp4'?['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4']:['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm']).find(v=>MediaRecorder.isTypeSupported(v));
   if(!mime)throw Error('Контейнер '+format+' недоступен. Выберите другой формат.');return mime
  }
  function elapsed(r){return ((r.pausedAt||performance.now())-r.start-r.paused)/1000}
  // Broadcast recording state only, never media or project details.
  let lights,obsRecording=false;
  try{lights=new BroadcastChannel('mango-live-record-19')}catch{}
  const studioId=uid();
  const announce=()=>lights?.postMessage({studioId,recording:!closed&&(obsRecording||rec?.recorder?.state==='recording')});
  const heartbeat=setInterval(announce,1500);
  function status(){
   if(!closed)announce();
   const r=rec?.recorder;
   el('rec').disabled=opening||r?.state==='inactive';
   el('rec').textContent=r?'■ Стоп':'● Записать';el('pause').hidden=!r;el('pause').textContent=r?.state==='paused'?'Продолжить':'Пауза';
   el('dot').classList.toggle('red',!!r);
   el('saveReplay').hidden=!ring;el('replay').textContent=ring?'Отключить буфер':'Буфер повтора';
   el('setup').disabled=el('undo').disabled=capturing();if(!undo.length)el('undo').disabled=true;
   if(!capturing()&&outputStream){outputStream.getVideoTracks().forEach(t=>t.stop());outputStream=null}
  }
  function result(blob,name){
   if(!blob.size){msg('Видеоданные не получены. Попробуйте другой формат.',true);return}
   const url=URL.createObjectURL(blob);urls.add(url);held+=blob.size;
   const row=document.createElement('div');row.className='line';
   row.innerHTML=`<b class="grow">${esc(name)}</b><small>${(blob.size/1048576).toFixed(1)} МиБ</small><button>Просмотр</button><a download="${name}" href="${url}">Скачать</a><button title="Убрать из памяти">×</button>`;
   const player=el('check');row.querySelector('button').onclick=()=>{player.hidden=false;player.src=url;player.play().catch(fail)};
   row.lastChild.onclick=()=>{if(!confirm('Убрать этот файл из памяти вкладки?'))return;
    if(player.src===url){player.pause();player.removeAttribute('src');player.load();player.hidden=true}
    urls.delete(url);held-=blob.size;URL.revokeObjectURL(url);row.remove();el('downloads').hidden=!urls.size
   };
   el('files').prepend(row);el('downloads').hidden=false;
   if(!closed){row.querySelector('a').click();msg('Запись готова. Если скачивание не началось, нажмите «Скачать» под микшером.')}
  }
  function recorder(short=false,writer=null){
   const mime=codec(config.format);initAudio();
   if(!outputStream){
    outputStream=output.captureStream(config.fps);
    outputStream.addTrack(destination.stream.getAudioTracks()[0])
   }
   const recorder=new MediaRecorder(outputStream,{mimeType:mime,videoBitsPerSecond:config.bitrate*1000000,audioBitsPerSecond:160000});
   const r={recorder,short,writer,start:performance.now(),paused:0,parts:[],size:0,chain:Promise.resolve(),name:'Mango-'+(short?'Replay-':'')+stamp()+'.'+config.format};
   const error=e=>{r.error=e;finish(r);if(short&&ring)stopRing();fail(e)};
   recorder.ondataavailable=e=>{
    if(!e.data.size||r.error)return;
    r.size+=e.data.size;
    if(writer)r.chain=r.chain.then(()=>writer.write(e.data)).catch(error);
    else{r.parts.push(e.data);if(!short&&r.size+held>=limit){r.limited=true;finish(r)}}
   };
   recorder.onerror=e=>error(e.error||Error('Ошибка кодирования.'));
   recorder.onstop=async()=>{
    try{
     await r.chain;
     if(writer){
      if(r.error)await writer.abort();else{await writer.close();msg('Запись сохранена на диск.')}
     }else if(!r.error&&(!short||r.keep)){
      result(new Blob(r.parts,{type:mime}),r.name);
      if(r.limited)msg('Запись завершена на пределе памяти. Скачайте файл и освободите память.',true)
     }
    }catch(e){fail(e)}
    finally{r.parts=[];records.delete(r);if(rec===r)rec=null;status()}
   };
   recorder.start(1000);records.add(r);return r
  }
  function finish(r){if(r&&r.recorder.state!=='inactive')r.recorder.stop();status()}
  click('rec',async()=>{
   if(rec){finish(rec);return}
   if(opening)return;
   codec(config.format);
   if(held>=limit&&!config.toDisk)throw Error('Скачайте и уберите старые записи или включите запись на диск.');
   initAudio();opening=true;status();let writer;
   try{
    if(config.toDisk){
     if(!window.showSaveFilePicker)throw Error('Отключите запись на диск в настройках.');
     const handle=await window.showSaveFilePicker({suggestedName:'Mango-'+stamp()+'.'+config.format});
     if(closed)return;
     writer=await handle.createWritable();
     if(closed){await writer.abort();return}
    }
    rec=recorder(false,writer);msg('Идёт запись выхода. Оставьте вкладку активной до остановки.')
   }catch(e){if(writer)await writer.abort();throw e}
   finally{opening=false;status()}
  });
  click('pause',()=>{
   if(!rec)return;
   if(rec.recorder.state==='recording'){rec.recorder.pause();rec.pausedAt=performance.now();msg('Запись приостановлена.')}
   else if(rec.recorder.state==='paused'){rec.recorder.resume();rec.paused+=performance.now()-rec.pausedAt;rec.pausedAt=0;msg('Запись продолжена.')}
   status()
  });
  function stopRing(){
   if(!ring)return;const prev=ring;ring=null;clearInterval(prev.timer);for(const r of prev.jobs)finish(r);status()
  }
  function rotate(){
   if(!ring)return;
   try{
    if(ring.jobs.length===2)finish(ring.jobs.shift());
    ring.jobs.push(recorder(true))
   }catch(e){stopRing();fail(e)}
  }
  click('replay',()=>{
   if(ring){stopRing();msg('Буфер очищен.');return}
   if(held>=limit)throw Error('Уберите старые записи.');
   ring={jobs:[],timer:setInterval(rotate,15000)};rotate();status();
   if(ring)msg('Буфер активен. После прогрева сохраняет последние 15–30 секунд.')
  });
  click('saveReplay',()=>{
   if(!ring)return;
   if(held>=limit)throw Error('Скачайте и уберите старые записи.');
   const r=ring.jobs[0];
   if(elapsed(r)<1)throw Error('Дайте буферу набрать одну секунду.');
   r.keep=true;finish(ring.jobs.shift());if(!ring.jobs.length)rotate()
  });
  click('guide',()=>dialog('Как начать запись',`<p>Выберите «Рабочий стол» → «Экран» и укажите вкладку, окно или монитор. Отметьте передачу звука в диалоге браузера, если она доступна. Добавьте микрофон и камеру. Перетащите слой мышью. Двойной щелчок откроет его свойства.</p><p>В режиме «Два окна» редактируйте отдельную сцену слева и нажмите «На выход». Изменения активной сцены видны сразу. Микшер записывает только открытые источники выходной сцены.</p><p>Alt + 1…9 выбирают сцену. Alt + Enter переключает выход. Alt + R запускает и останавливает запись. Alt + P ставит запись на паузу. Alt + S сохраняет кадр. Горячие клавиши действуют в активной вкладке.</p><p>Запись идёт на вашем устройстве. Перед закрытием скачайте нужные файлы. Для игр, многодорожечного звука, аппаратных кодеков и вещания используйте вкладку OBS Portable на ПК.</p>${single?'':'<a href="Mango-Live.zip" download>Скачать автономную студию</a>'}`));
  window.addEventListener('keydown',e=>{
   if(!e.altKey||e.repeat||el('box').open||el('localPane').hidden||root.activeElement?.matches('input,select,textarea'))return;
   const i=Number(e.code.match(/^Digit([1-9])$/)?.[1])-1;
   const k={KeyR:'rec',KeyP:'pause',KeyS:'still',Enter:'take'}[e.code];
   if(k&&!el(k).hidden){e.preventDefault();el(k).click()}
   else if(scenes[i]){e.preventDefault();switchTo(scenes[i])}
  },{signal});
  const pro=connectOBS({reportRecording:v=>{obsRecording=v;if(!closed)announce()},el,click,guard,esc,btn,options,single});
  function pane(local){
   if(!local&&capturing())throw Error('Завершите запись и отключите буфер перед сменой режима.');
   if(!local&&media.size){
    if(!confirm('Отключить локальные источники при переходе в OBS?'))return;
    disconnectAll();refresh()
   }
   if(local)pro.disconnect();
   el('localPane').hidden=!local;el('proPane').hidden=local;
   el('local').classList.toggle('sel',local);el('native').classList.toggle('sel',!local);
   if(!local){cancelAnimationFrame(raf);el('check').pause()}else{cancelAnimationFrame(raf);raf=requestAnimationFrame(loop)}
  }
  click('native',()=>pane(false));click('local',()=>pane(true));
  function dirty(){return capturing()||urls.size>0}
  window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=true}},{signal});
  const stop=()=>{
   if(closed)return;
   closed=true;clearInterval(heartbeat);announce();lights?.close();ctrl.abort();pro.disconnect();cancelAnimationFrame(raf);stopRing();finish(rec);disconnectAll();
   for(const [id,a] of actors)dropActor(id,a);
   el('check').pause();audio?.close();cache.clear();for(const url of urls)URL.revokeObjectURL(url);
   currentSession=null
  };
  window.addEventListener('pagehide',stop,{signal});
  currentSession={stop,dirty,capturing};
  resize();refresh();status();raf=requestAnimationFrame(loop);
  if(single&&location.hash==='#portable')pane(false);
  msg('Выберите сцену «Рабочий стол» и добавьте экран. Запись сохраняется на вашем устройстве.')
 }
 function allowLeave(){
  if(currentSession?.capturing()){alert('Сначала завершите запись и отключите буфер повтора.');return false}
  return !currentSession?.dirty()||confirm('При выходе временные записи исчезнут. Вы уже скачали нужные файлы?')
 }
 if(single){
  mount(single);
  window.addEventListener('pageshow',e=>{if(e.persisted&&!currentSession)mount(single)})
 }
 return {mount,allowLeave,leave:()=>currentSession?.stop()}
})();
