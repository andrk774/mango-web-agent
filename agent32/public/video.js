'use strict';
Object.assign(modes,{
 video:['Видеостудия','Видеостудия',''],
 creator:['Mango · автор','Студия автора',''],
 vidiq:['vidIQ','Подключение vidIQ','']
});
Object.assign(paths,{
 video:'M3 5h18v14H3z M10 9l5 3-5 3z',
 creator:'M3 19h18 M5 16v-5 M11 16V4 M17 16V8',
 vidiq:'M4 5l5 14 5-14 M19 6v12'
});
const mv={f:null,url:'',data:null,request:null,meta:null,start:0,end:0,query:'',answer:'',busy:false};
function releaseVideo(){
 if(mv.request)mv.request.abort();
 if($('mv-player'))$('mv-player').pause()
}
function mvb(op,label,cls='small',value=''){
 return '<button type="button" class="'+cls+'" data-mv="'+op+'" data-val="'+esc(value)+'">'+esc(label)+'</button>'
}
function mvTime(sec,ms=false){
 const total=Math.round(sec*1000),pad=n=>String(n).padStart(2,'0'),h=Math.floor(total/3600000);
 return ((h||ms)?pad(h)+':':'')+pad(Math.floor(total/60000)%60)+':'+pad(Math.floor(total/1000)%60)+(ms?','+String(total%1000).padStart(3,'0'):'')
}
function mvDownload(value,name,mime='text/plain;charset=utf-8'){
 const a=document.createElement('a');a.href=URL.createObjectURL(value instanceof Blob?value:new Blob([value],{type:mime}));
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function mvTop(k){
 return '<div class="mv-top"><div class="row"><div class="mv-logo">'+icon('video')+'</div><div><small>MANGO</small><h1>Видеостудия</h1></div></div><div class="mv-badge">'+(k==='vidiq'?'Внешний сервис':'Локально · без кредитов')+'</div></div>'+
 '<div class="mv-tabs">'+[['live','Запись и эфир'],['video','Разбор видео'],['creator','Студия автора'],['vidiq','vidIQ · опция']].map(([id,t])=>btn('mode',t,id,id===k?'on small':'small',id)).join('')+p6Button('open','Сцены и главы','timeline')+'</div>'
}
async function videoView(k,c,v){
 if(k==='vidiq')return vidView(v);
 if(k==='creator')return creatorView(c,v);
 const d=await api('video/status');if(v!==epoch)return;
 main.innerHTML=mvTop(k)+'<section id="mv-home"><div class="mv-heading"><h2>Video Understanding</h2><span class="muted">Анализ на этом сервере</span></div>'+
 '<input type="file" id="video-file" hidden accept=".mp4,.mov,.webm,.m4v,video/mp4,video/webm,video/quicktime">'+
 '<div class="mv-drop" id="mv-drop"><div class="mv-art"><div class="mv-frame">'+icon('video')+'</div><div class="mv-wave">'+[5,13,22,34,14,20,32,48,28,18,8,24,39,21,12,30,22,14,6].map(h=>'<i style="height:'+h+'px"></i>').join('')+'</div></div>'+
 '<h2>Добавьте видео для разбора</h2><p>MP4, MOV или WebM до 64 МБ. Анализируйте по 2 минуты за раз.</p><div class="row">'+mvb('open','Выбрать видео','primary')+mvb('demo','Попробовать пример','')+'</div></div>'+
 '<div id="mv-selected" hidden><div class="row mv-filebar"><b id="mv-name"></b><div class="grow"></div>'+mvb('open','Заменить')+mvb('forget','Убрать')+'</div>'+
 '<div class="mv-layout"><div><video id="mv-player" controls playsinline preload="metadata"></video><p class="hint" id="mv-meta"></p><div class="row" id="mv-export">'+mvb('frame','Кадр JPG')+mvb('clip','Фрагмент MP4')+mvb('audio','Звук MP3')+'</div></div>'+
 '<form id="mv-controls" class="mv-box"><h3>Интервал анализа</h3><div class="mv-pair">'+input3('Начало, с','start',0,'number','min="0" step="0.01" required')+input3('Конец, с','end',0,'number','min="0" step="0.01" required')+'</div><div class="row">'+mvb('from','Начать здесь')+mvb('to','Закончить здесь')+mvb('next','Далее →')+'</div>'+
 '<label>Кадров за интервал<select name="samples">'+opts({4:'4 · быстро',8:'8 · обзор',12:'12 · подробно',18:'18 · движение'},8)+'</select></label>'+
 (d.clip?flag3('Распознать сцены · CLIP','vision',true)+input3('Найти объект или действие','query',mv.query,'text','maxlength="130" placeholder="Например, a car on a road"'):'')+
 (d.ocr?flag3('Прочитать надписи · OCR','ocr',true):'')+(d.whisper?flag3('Расшифровать речь · Whisper','voice',true):'')+
 '<button class="primary" id="mv-analyse" type="submit">Разобрать видео '+icon('right')+'</button></form></div></div>'+
 '<p class="mv-msg" id="mv-msg" role="status"></p><div id="mv-results"></div>'+
 '<div class="mv-features">'+[['browser','Содержание','Кадры, надписи, смена сцен и поиск момента.'],['mic','Звук и речь','Громкость, расшифровка и субтитры SRT.'],['ai','Работа с ИИ','Ответы по таймкодам, главы, идеи и план ролика.']].map(([i,t,s])=>'<div>'+icon(i)+'<h3>'+t+'</h3><p>'+s+'</p></div>').join('')+'</div>'+
 '<p class="hint"><a href="VIDEO_RU.md" download>Инструкция по видеостудии</a> · Доступны '+esc(Object.keys(d).filter(x=>d[x]).map(x=>({ffmpeg:"FFmpeg",clip:"CLIP",ai:"ИИ",whisper:"Whisper",ocr:"OCR"})[x]).join(' · '))+'. Для анализа файл временно передаётся на ваш сервер Mango. Исходник удаляется после обработки. Внешние сервисы его не получают.</p></section>';
 const zone=$('mv-drop');
 zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')};zone.ondragleave=()=>zone.classList.remove('over');
 zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');chooseVideo(e.dataTransfer.files[0])};
 $('video-file').onchange=e=>chooseVideo(e.target.files[0]);
 $('mv-controls').onsubmit=e=>{e.preventDefault();mvOperate('inspect')};
 if(mv.f){showSource();if(mv.data)mvResults()}
}
function mvNotice(s){if($('mv-msg'))$('mv-msg').textContent=s}
function clearVideo(){
 mv.request?.abort();if(mv.url)URL.revokeObjectURL(mv.url);
 Object.assign(mv,{f:null,url:'',data:null,meta:null,start:0,end:0,query:'',answer:''});
 const player=$('mv-player');player.removeAttribute('src');player.load();$('mv-selected').hidden=true;$('mv-results').innerHTML='';$('mv-drop').hidden=false;$('video-file').value='';mvNotice('')
}
async function chooseVideo(file){
 if(!file||mv.busy)return;
 if(!file.size||file.size>64*1024*1024)return mvNotice('Выберите видео до 64 МБ.');
 clearVideo();mv.f=file;mv.url=URL.createObjectURL(file);showSource();await mvOperate('meta')
}
function showSource(){
 $('mv-drop').hidden=true;$('mv-selected').hidden=false;
 $('mv-name').textContent=mv.f.name+' · '+bytes(mv.f.size);
 const p=$('mv-player');if(p.src!==mv.url)p.src=mv.url;
 const f=$('mv-controls').elements;f.start.value=mv.start;f.end.value=mv.end;
 const m=mv.meta;
 if(m){
  $('mv-meta').textContent=m.width+' × '+m.height+' · '+mvTime(m.duration)+' · '+m.codec+' · '+(m.audio?'со звуком':'без звука');
  $('mv-export').querySelector('[data-mv=audio]').hidden=!m.audio;
  if(f.voice)f.voice.checked=m.audio
 }
}
async function mvOperate(op){
 if(mv.busy||!mv.f)return;
 const form=$('mv-controls'),fd=new FormData(form),p=$('mv-player');
 if(op==='frame'){fd.set('start',String(p.currentTime));fd.set('end','0')}
 for(const k of ['vision','ocr','voice'])fd.set(k,String(!!form.elements[k]?.checked));
 fd.set('operation',op);fd.set('file',mv.f);
 const ctrl=mv.request=new AbortController();mv.busy=true;
 const controls=[...$('mv-home').querySelectorAll('button,input,select')];controls.forEach(el=>el.disabled=true);
 mvNotice(op==='inspect'?'Извлекаю кадры и анализирую фрагмент…':'Читаю файл…');
 try{
  const response=await fetch('api/video/inspect',{method:'POST',headers:{'X-Mango':'1'},body:fd,signal:ctrl.signal});
  if(!response.ok){
   const error=await response.json().catch(()=>({}));
   throw Error(typeof error.detail==='string'?error.detail:'Проверьте размер, формат файла и начало фрагмента.')
  }
  if(op==='meta'){
   mv.meta=await response.json();mv.end=Math.min(120,Math.floor(mv.meta.duration*100)/100);showSource()
  }else if(op==='inspect'){
   const d=await response.json();mv.start=d.start;mv.end=d.end;mv.data=d;mv.answer='';mv.query=d.query;
   mvResults();$('mv-results').scrollIntoView({behavior:'smooth',block:'start'})
  }else mvDownload(await response.blob(),'Mango-'+op+'.'+({clip:'mp4',audio:'mp3',frame:'jpg'})[op]);
  mvNotice('')
 }catch(e){if(e.name!=='AbortError'){if(op==='meta')clearVideo();mvNotice(e.message)}}
 finally{mv.busy=false;mv.request=null;controls.forEach(el=>el.disabled=false)}
}
function mvText(){
 const d=mv.data;if(!d)return '';
 return d.frames.map(f=>mvTime(f.time)+' '+(f.labels.length?'Гипотеза CLIP — '+f.labels[0]:'')+(f.text?' · OCR '+f.text.slice(0,220):'')+(f.delta>=18?' · возможная смена сцены':'')).join('\n')+
 '\n'+d.speech.map(s=>mvTime(s.start)+' '+s.text).join('\n')
}
function mvResults(){
 const d=mv.data,rank=d.query?d.frames.filter(f=>f.similarity!=null).sort((a,b)=>b.similarity-a.similarity):[];
 const peak=d.levels.slice().sort((a,b)=>b.db-a.db)[0];
 $('mv-results').innerHTML='<div class="mv-heading"><h2>Разбор · '+mvTime(d.start)+' – '+mvTime(d.end)+'</h2><div class="row">'+mvb('md','Отчёт MD')+mvb('json','Данные JSON')+mvb('studio','В студию автора')+'</div></div>'+
 d.notes.map(t=>'<p class="hint">'+esc(t)+'</p>').join('')+
 (rank.length?'<div class="mv-rank row"><b>Ближайшие кадры к «'+esc(d.query)+'»</b>'+rank.slice(0,3).map(f=>mvb('seek',mvTime(f.time),'small',f.time)).join('')+'<small>Сходство не подтверждает наличие объекта.</small></div>':'')+
 '<div class="mv-frames">'+d.frames.map(f=>'<button data-mv="seek" data-val="'+f.time+'"><span class="mv-thumb"><img alt="Кадр '+mvTime(f.time)+'" src="data:image/jpeg;base64,'+f.image+'"><b>'+mvTime(f.time,true).slice(f.time>=3600?0:3,-1)+'</b></span><strong>'+esc(f.labels[0]||'Кадр')+'</strong><small>'+(f.delta>=18?'Смена кадра · ':'')+'Δ '+f.delta+'%</small>'+(f.text?'<span class="mv-ocr">'+esc(f.text.slice(0,200))+'</span>':'')+'</button>').join('')+'</div>'+
 '<p class="hint">CLIP предлагает наиболее похожее описание из ограниченного списка. Δ показывает среднее изменение цвета между выбранными кадрами. Короткие события между ними могут быть пропущены.</p>'+
 (peak?'<div class="mv-box"><h3>Громкость · максимум '+peak.db+' дБFS в '+mvTime(peak.time)+'</h3><div class="mv-levels" id="mv-levels" title="Нажмите, чтобы перейти к моменту">'+d.levels.map(l=>'<i style="height:'+Math.max(2,(90+l.db)*1.1)+'%"></i>').join('')+'</div></div>':'')+
 (d.speech.length?'<div class="mv-box"><div class="row"><h3>Распознанная речь</h3>'+mvb('srt','Скачать SRT')+'</div>'+d.speech.map(s=>'<p>'+mvb('seek',mvTime(s.start),'small',s.start)+' '+esc(s.text)+'</p>').join('')+'</div>':'')+
 '<div class="mv-box"><h3>Спросить о видео</h3><textarea id="mv-question" maxlength="600" rows="2" placeholder="Что меняется в кадре и когда?"></textarea><div class="row">'+mvb('ask','Ответить','primary small','question')+mvb('ask','Краткий обзор','small','summary')+mvb('ask','Главы','small','chapters')+mvb('ask','Момент для Shorts','small','short')+'</div><p class="hint">Текстовая модель получает расшифровку, надписи и гипотезы по выбранным кадрам. Проверяйте выводы по видео.</p><p class="pre" id="mv-answer">'+esc(mv.answer)+'</p></div>';
 if($('mv-levels'))$('mv-levels').onclick=e=>mvSeek(d.start+(e.clientX-e.currentTarget.getBoundingClientRect().left)/e.currentTarget.clientWidth*(d.end-d.start))
}
function mvSeek(t){
 const p=$('mv-player');p.currentTime=Number(t);p.pause();p.scrollIntoView({behavior:'smooth',block:'center'})
}
main.addEventListener('click',async e=>{
 const b=e.target.closest('[data-mv]');if(!b||b.disabled)return;
 const op=b.dataset.mv,v=b.dataset.val,f=$('mv-controls')?.elements,p=$('mv-player');
 try{
  if(op==='open')$('video-file').click();
  if(op==='demo'){
   const r=await fetch('video-demo.mp4');if(!r.ok)throw Error('Пример недоступен.');
   if(b.isConnected)await chooseVideo(new File([await r.blob()],'Mango Demo.mp4',{type:'video/mp4'}))
  }
  if(op==='forget')clearVideo();
  if(['clip','audio','frame'].includes(op))await mvOperate(op);
  if(op==='from')f.start.value=p.currentTime.toFixed(2);
  if(op==='to')f.end.value=p.currentTime.toFixed(2);
  if(op==='next'&&mv.meta){
   if(+f.end.value>=mv.meta.duration-.01)return notify('Вы дошли до конца ролика.');
   f.start.value=f.end.value;f.end.value=Math.floor(Math.min(+f.start.value+120,mv.meta.duration)*100)/100;mvSeek(f.start.value)
  }
  if(op==='seek')mvSeek(v);
  if(op==='md')mvDownload('# '+mv.f.name+'\n\n'+mvText()+'\n\n'+mv.answer,'Mango-video.md');
  if(op==='json')mvDownload(JSON.stringify(mv.data,(k,x)=>k==='image'?undefined:x,2),'Mango-video.json','application/json');
  if(op==='srt')mvDownload(mv.data.speech.map((s,i)=>(i+1)+'\n'+mvTime(s.start,true)+' --> '+mvTime(s.end,true)+'\n'+s.text+'\n').join('\n'),'Mango-video.srt');
  if(op==='studio')return go('creator',{evidence:mvText(),title:mv.f.name});
  if(op==='ask'){
   const box=$('mv-answer');b.disabled=true;box.textContent='Локальная модель анализирует данные…';
   try{
    const d=await api('video/assist',{task:v,question:$('mv-question').value,evidence:mvText().slice(0,10000)});
    if(box.isConnected)box.textContent=mv.answer=d.text
   }catch(err){box.textContent=err.message}finally{b.disabled=false}
  }
 }catch(err){notify(err.message)}
})

