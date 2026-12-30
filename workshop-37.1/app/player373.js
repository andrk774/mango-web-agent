/* Mango 37.3. Local File/Blob playback only. No media or track names leave the page. */
(() => {
  'use strict';
  const instances = new WeakMap();
  const styles = {line:'Линия', wave:'Волна', spectrum:'Спектр', glow:'Свечение', gradient:'Градиент', pulse:'Импульс'};
  const paths = {
    play:'M7 4v16l13-8z', pause:'M8 5v14M16 5v14',
    prev:'M5 5v14M19 5 8 12l11 7z', next:'M19 5v14M5 5l11 7-11 7z',
    zoom:'M4 13v7h7M20 11V4h-7M4 20 20 4', shrink:'M3 14h7v7M21 10h-7V3M3 21l7-7M14 10l7-7',
    repeat:'M4 11V8a3 3 0 0 1 3-3h13m-4-4 4 4-4 4M20 13v3a3 3 0 0 1-3 3H4m4-4-4 4 4 4',
    shuffle:'M3 6h2c6 0 8 12 14 12h2m-4-4 4 4-4 4M3 18h2c3 0 4-2 5-4M14 9c1-2 2-3 5-3h2m-4-4 4 4-4 4',
    plus:'M4 12h16M12 4v16', remove:'M6 6l12 12M18 6 6 18', up:'M12 20V4M5 11l7-7 7 7',
    note:'M9 17V5l11-2v12M9 17a3 3 0 1 1-3-3h3M20 15a3 3 0 1 1-3-3h3'
  };
  const icon = key => '<svg class="mp-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>';
  const clock = x => Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0');
  const stem = name => name.replace(/\.[^.]*$/, '').normalize('NFC').trim().toLowerCase();
  const imageType = f => /^(image\/(png|jpeg|gif|webp|avif|bmp))$/i.test(f.type) || /\.(jpe?g|png|gif|webp|avif|bmp)$/i.test(f.name);
  function cues(text) {
    const offset = Number(text.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] || 0)/1000;
    const result = [];
    for (const row of text.split(/\r?\n/)) {
      const stamps = /\[(\d{1,4}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g;
      const line = row.replace(stamps,'').trim();
      if (!line) continue;
      let m;
      while ((m=stamps.exec(row))) {
        result.push({time:Math.max(0,+m[1]*60 + +m[2] + Number('0.'+(m[3]||0)) + offset),line});
        if (result.length>=5000) return result.sort((a,b)=>a.time-b.time);
      }
    }
    return result.sort((a,b)=>a.time-b.time);
  }
  const key = 'mango.player373.style';

  window.mountPlayer373 = function mountPlayer373(container) {
    if (!container) return;
    if (instances.has(container)) return instances.get(container);
    const root=document.createElement('div');
    root.className='mp373';
    root.lang='ru';
    root.innerHTML = [
      '<div class="mp-top"><strong>'+icon('note')+'Моя музыка</strong><button type="button" data-act="files">'+icon('plus')+'Добавить</button></div>',
      '<input hidden multiple type="file" data-in="files" accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.opus,.aac,.webm,.lrc,.txt,image/*">',
      '<input hidden type="file" data-in="art" accept="image/*"><input hidden type="file" data-in="lyrics" accept=".lrc,.txt,text/plain,application/octet-stream">',
      '<div class="mp-body"><div class="mp-stage">',
      '<div data-panel="player"><div class="mp-rail" role="group" aria-label="Обложки треков"></div></div>',
      '<div data-panel="queue" hidden><div class="mp-items"></div></div>',
      '<div data-panel="lyrics" hidden><div class="mp-words"></div>',
      '<textarea hidden class="mp-draft" aria-label="Текст трека" placeholder="Вставьте текст или строки с метками [00:12.50]." maxlength="500000" spellcheck="false"></textarea>',
      '<div class="mp-tools"><button data-act="lyrics" type="button">Открыть LRC или TXT</button><button data-act="edit" type="button">Вставить текст</button></div></div>',
      '</div><div class="mp-player">',
      '<div class="mp-meta" aria-live="polite"><h2></h2><div class="mp-info"></div></div>',
      '<div class="mp-seek"><canvas aria-hidden="true"></canvas><input aria-label="Позиция воспроизведения" type="range" min="0" max="1" step="0.01" value="0" disabled></div>',
      '<div class="mp-clocks"><span>0:00</span><label>Стиль <select aria-label="Стиль шкалы"></select></label><span>−0:00</span></div>',
      '<div class="mp-controls"></div>',
      '<div class="mp-tabs" role="group" aria-label="Нижняя панель">',
      '<button type="button" data-tab="queue">Очередь</button><button type="button" data-tab="player">Плеер</button><button type="button" data-tab="lyrics">Текст</button></div>',
      '<div class="mp-foot"><button type="button" data-act="art">Обложка</button><span class="mp-status" role="status"></span></div>',
      '</div></div>'
    ].join('');
    container.appendChild(root);
    const $=s=>root.querySelector(s), act=k=>$('.mp-controls [data-act="'+k+'"]')||$('[data-act="'+k+'"]');
    const rail=$('.mp-rail'), list=$('.mp-items'), words=$('.mp-words'), draft=$('.mp-draft');
    const select=$('select'), seek=$('.mp-seek input'), canvas=$('canvas'), ctx=canvas.getContext('2d');
    const audio=document.createElement('audio');
    audio.preload='metadata';
    audio.hidden=true;
    root.appendChild(audio);
    const items=[];
    let index=-1, panel='player', zoom=false, repeat=0, original=null, serial=0, lyricIndex=-1;
    let destroyed=false, token=0, moving=false, frame=0, phase=0, stamp=0, drag=null;
    const current=()=>items[index];
    const duration=()=>Number.isFinite(audio.duration)?audio.duration:0;
    const status=s=>{$('.mp-status').textContent=s};
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const control=(id,title,ico=id)=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.act=id;
      button.setAttribute('aria-label',title);
      button.title=title;
      button.innerHTML=icon(ico);
      return button;
    };
    for (const [id,title] of [['shuffle','Перемешать'],['prev','Предыдущий трек'],['play','Воспроизвести'],['next','Следующий трек'],['repeat','Повтор']])
      $('.mp-controls').appendChild(control(id,title));
    for (const [id,name] of Object.entries(styles)) select.add(new Option(name,id));
    select.value='wave';
    try {
      const saved=(window.mangoStore373||localStorage).getItem(key);
      if (Object.hasOwn(styles,saved)) select.value=saved;
    } catch {}
    select.onchange=()=>{
      try { (window.mangoStore373||localStorage).setItem(key,select.value) } catch {}
      status(select.value==='spectrum'?'Декоративный спектр':current()?'Файлы на устройстве':'Выберите аудиофайлы');
      paint();
    };

    function paint() {
      const width=canvas.clientWidth, height=canvas.clientHeight;
      if (!ctx||!width||!height) return;
      const ratio=Math.min(devicePixelRatio||1,2);
      if (canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)) {
        canvas.width=Math.round(width*ratio);
        canvas.height=Math.round(height*ratio);
      }
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.clearRect(0,0,width,height);
      const mid=height/2, w=width-16, x=w*Math.min(1,Math.max(0,+seek.value/+seek.max));
      const mode=select.value, light='#fff6ed', dim='rgba(255,244,238,.31)';
      ctx.save();ctx.translate(8,mid);ctx.lineCap='round';
      function trace(color) {
        ctx.strokeStyle=color;ctx.lineWidth=mode==='line'?3:2.3;ctx.beginPath();
        if (mode==='spectrum') {
          const n=Math.max(10,Math.floor(w/6));
          ctx.lineWidth=3.3;
          for(let i=0;i<n;i++){
            const u=i*w/(n-1), r=2+14*Math.abs(Math.sin(i*3.87+phase*1.3)*Math.cos(i*.16-phase));
            ctx.moveTo(u,-r);ctx.lineTo(u,r);
          }
        } else if (mode==='wave'||mode==='pulse') {
          for (let j=0;j<=Math.ceil(w);j++){
            const a=j*2*Math.PI/64-phase;
            const v=mode==='wave'?Math.sin(a)*9:Math.sin(2*a)*Math.pow(Math.max(0,Math.cos(a/2)),8)*18;
            ctx.lineTo(j,v);
          }
        } else {
          if (mode==='gradient')ctx.lineWidth=6;
          ctx.moveTo(0,0);ctx.lineTo(w,0);
        }
        ctx.stroke();
      }
      trace(dim);
      ctx.save();ctx.beginPath();ctx.rect(-4,-mid,x+4,height);ctx.clip();
      let fill=light;
      if (mode==='gradient') {
        fill=ctx.createLinearGradient(0,0,w,0);
        fill.addColorStop(0,'#ffe6a8');fill.addColorStop(.48+.27*Math.sin(phase),'#fb8196');fill.addColorStop(1,'#d8b7ff');
      }
      trace(fill);
      ctx.restore();
      if (mode==='glow') {
        ctx.shadowColor='#ffbfd7';ctx.shadowBlur=14+6*Math.sin(phase);
        ctx.beginPath();ctx.arc(x,0,10+2*Math.sin(phase),0,Math.PI*2);ctx.fillStyle='rgba(255,172,203,.40)';ctx.fill();
      }
      ctx.beginPath();ctx.arc(x,0,6,0,Math.PI*2);ctx.fillStyle=light;ctx.fill();ctx.restore();
    }

    function tick(now) {
      frame=0;
      if (!moving||document.hidden||!root.isConnected||!root.getClientRects().length) {stamp=0;return}
      if (now-stamp>=32) {
        if (stamp&&!reduced.matches) phase=(phase+Math.min(now-stamp,80)*0.003)%(4*Math.PI);
        stamp=now;sync();
      }
      frame=requestAnimationFrame(tick);
    }
    function restart(){
      if(frame) cancelAnimationFrame(frame);
      stamp=0;frame=0;sync();
      if(moving&&!document.hidden&&!reduced.matches)frame=requestAnimationFrame(tick);
    }
    function sync() {
      const d=duration(), v=d?Math.min(d,audio.currentTime||0):0;
      seek.disabled=!d;seek.max=String(d||1);seek.value=String(v);
      const played=clock(v), remaining=d?'−'+clock(Math.max(0,Math.floor(d)-Math.floor(v))):'−0:00';
      if ($('.mp-clocks span').textContent!==played||$('.mp-clocks span:last-child').textContent!==remaining) {
        $('.mp-clocks span').textContent=played;
        $('.mp-clocks span:last-child').textContent=remaining;
        seek.setAttribute('aria-valuetext',played+' из '+clock(d));
      }
      if (panel==='lyrics'&&current()?.lines.length&&!current().editing) {
        const parts=current().lines;
        let lo=0,hi=parts.length;
        while(lo<hi){const mid=(lo+hi)>>1;if(parts[mid].time<=v)lo=mid+1;else hi=mid}
        const next=lo-1;
        if(next!==lyricIndex){
          words.children[lyricIndex]?.removeAttribute('aria-current');
          lyricIndex=next;
          const node=words.children[lyricIndex];
          if(node){node.setAttribute('aria-current','true');words.scrollTop=node.offsetTop-(words.clientHeight-node.offsetHeight)/2}
        }
      }
      paint();
    }
    seek.oninput=()=>{if(duration()){audio.currentTime=Math.min(duration(),+seek.value);sync()}};
    function playback(on){
      moving=on;
      const play=act('play');
      play.innerHTML=icon(on?'pause':'play');
      play.title=on?'Пауза':'Воспроизвести';
      play.setAttribute('aria-label',play.title);
      restart();
    }
    function play(){
      if(!current())return;
      const request=token;
      audio.play().catch(e=>{
        if(request===token&&e.name!=='AbortError')status(e.name==='NotAllowedError'?'Нажмите «Воспроизвести»':'Не удалось воспроизвести файл');
      });
    }
    function choose(n,start=true) {
      if(n<0||n>=items.length)return;
      if(n===index){if(start)play();return}
      token++;audio.pause();index=n;zoom=false;phase=0;
      audio.src=current().url;
      audio.load();refresh();
      if(start)play();
    }
    function step(delta) {
      let n=index+delta;
      if(repeat===1&&items.length>1)n=(n+items.length)%items.length;
      choose(n);
    }
    audio.onplaying=()=>playback(true);
    audio.onpause=()=>playback(false);
    audio.onwaiting=()=>{moving=false;restart()};
    audio.ontimeupdate=audio.ondurationchange=audio.onloadedmetadata=sync;
    audio.onerror=()=>{if(current()){playback(false);status('Формат аудио не поддерживается или файл недоступен')}};
    audio.onended=()=>{
      if(repeat===2||(repeat===1&&items.length===1)){audio.currentTime=0;play()}
      else if(index+1<items.length||repeat===1)step(1);
      else playback(false);
    };
    function cover(t){
      const art=document.createElement('div');
      art.className='mp-art';
      art.style.setProperty('--mp-hue',String((t?.id||0)*73%360));
      if(t?.image){
        const image=document.createElement('img');
        image.src=t.image;image.draggable=false;image.alt='';
        image.onerror=()=>{image.remove();if(t===current())status('Изображение не поддерживается')};
        art.appendChild(image);
      }
      return art;
    }
    function covers() {
      rail.dataset.zoom=String(zoom);
      rail.dataset.single=String(items.length<2);
      const old=new Map(Array.from(rail.children,n=>[n.dataset.id,n]));
      if(!current()){
        rail.replaceChildren();
        const open=control('files','Выбрать треки','plus');
        open.className='mp-open';open.append('Выбрать треки');
        rail.appendChild(open);return;
      }
      for (let delta=-1;delta<=1;delta++) {
        const t=items[index+delta];
        if(!t||(zoom&&delta))continue;
        const id=String(t.id);
        let slot=old.get(id);
        old.delete(id);
        if(!slot) {
          slot=document.createElement('div');
          slot.dataset.id=id;rail.appendChild(slot);
        }
        slot.className='mp-slot '+(delta===0?'mp-current':delta>0?'mp-next':'mp-prev');
        let btn=delta===0?control('zoom',zoom?'Уменьшить обложку':'Увеличить обложку',zoom?'shrink':'zoom')
                         :control(delta>0?'next':'prev','Включить '+t.title,'note');
        btn.className=delta?'mp-edge':'mp-zoom';
        slot.replaceChildren(cover(t),btn);
      }
      old.forEach(n=>n.remove());
    }
    rail.onkeydown=e=>{
      if(zoom&&e.key==='Escape'){e.preventDefault();zoom=false;covers();rail.querySelector('.mp-zoom')?.focus()}
      else if(!zoom&&['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();step(e.key==='ArrowRight'?1:-1);rail.querySelector('.mp-zoom')?.focus();
      }
    };
    let swallow=false;
    rail.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      swallow=false;
      if(!zoom&&items.length>1)drag={x:e.clientX,y:e.clientY,id:e.pointerId,track:current(),moved:false};
    };
    rail.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const x=e.clientX-drag.x,y=e.clientY-drag.y;
      if(!drag.moved){
        if(Math.max(Math.abs(x),Math.abs(y))<8)return;
        if(Math.abs(y)>=Math.abs(x)){drag=null;return}
        rail.setPointerCapture(e.pointerId);drag.moved=true;swallow=true;
      }
      rail.toggleAttribute('data-moving',true);
      const bound=rail.clientWidth*.65;
      const shift=items[index+(x>0?-1:1)]?x:x*.15;
      rail.style.setProperty('--mp-x',Math.max(-bound,Math.min(bound,shift))+'px');
    };
    function release(){
      rail.removeAttribute('data-moving');rail.style.removeProperty('--mp-x');drag=null;
    }
    rail.onpointerup=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const x=e.clientX-drag.x, commit=drag.moved&&drag.track===current()&&Math.abs(x)>Math.min(68,rail.clientWidth*.14);
      release();
      if(commit&&items[index+(x>0?-1:1)])step(x>0?-1:1);
    };
    rail.onlostpointercapture=e=>{if(e.target===rail&&drag?.id===e.pointerId)release()};
    rail.onpointercancel=e=>{if(drag?.id===e.pointerId)release()};
    rail.addEventListener('click',e=>{if(swallow&&e.detail){e.preventDefault();e.stopPropagation()}swallow=false},true);

    function queue(){
      list.replaceChildren();
      if(!items.length){ list.textContent='Здесь появятся добавленные треки.';return }
      const fragment=document.createDocumentFragment();
      items.forEach((t,i)=>{
        const row=document.createElement('div');
        row.className='mp-item';
        const entry=document.createElement('button');
        entry.type='button';entry.className='mp-pick';
        entry.dataset.index=i;entry.dataset.act='pick';
        entry.title=t.title;
        if(i===index)entry.setAttribute('aria-current','true');
        const label=document.createElement('span');
        label.textContent=t.title;
        entry.append(cover(t),label);
        const up=control('up','Поднять трек '+(i+1));
        up.dataset.index=i;up.disabled=!i;
        const del=control('remove','Убрать из очереди трек '+(i+1));
        del.dataset.index=i;
        row.append(entry,up,del);fragment.appendChild(row);
      });
      list.appendChild(fragment);
    }
    function lyrics(){
      lyricIndex=-1;
      const t=current();
      words.replaceChildren();
      words.hidden=Boolean(t?.editing);draft.hidden=!t?.editing;
      act('edit').textContent=t?.editing?'Готово':t?.text?'Изменить':'Вставить текст';
      if(!t){ words.textContent='Сначала добавьте трек.';return }
      if(t.editing){draft.value=t.draft;return}
      if(!t.lines.length){words.textContent=t.text||'Добавьте текст к этому треку. В LRC нажмите на строку, чтобы перейти к ней.';return}
      const frag=document.createDocumentFragment();
      t.lines.forEach(part=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=part.line;
        b.dataset.act='cue';b.dataset.time=part.time;
        b.title=clock(part.time);
        frag.appendChild(b);
      });
      words.appendChild(frag);
    }
    draft.oninput=()=>{if(current())current().draft=draft.value};
    function switchTab(name) {
      panel=name;
      for(const el of root.querySelectorAll('[data-panel]'))el.hidden=el.dataset.panel!==panel;
      for(const el of root.querySelectorAll('[data-tab]'))el.setAttribute('aria-pressed',String(el.dataset.tab===panel));
      if(panel==='lyrics')lyrics();
      if(panel==='queue')queue();
      if(panel==='player')covers();
      sync();
    }

    function refresh() {
      const t=current();
      $('.mp-meta h2').textContent=t?.title||'Слушайте свои треки';
      $('.mp-info').textContent=t?(index+1)+' из '+items.length+'  ·  '+t.file.name.split('.').pop().slice(-8).toUpperCase():'Аудио, обложки и тексты с устройства';
      $('.mp-meta h2').title=t?.title||'';
      act('shuffle').setAttribute('aria-pressed',String(Boolean(original)));
      act('repeat').setAttribute('aria-pressed',String(Boolean(repeat)));
      act('repeat').dataset.one=String(repeat===2);
      act('repeat').title=['Без повтора','Повтор очереди','Повтор трека'][repeat];
      act('repeat').setAttribute('aria-label',act('repeat').title);
      act('shuffle').disabled=items.length<2;
      act('prev').disabled=!t||items.length<2||(!index&&repeat!==1);
      act('next').disabled=!t||items.length<2||(index===items.length-1&&repeat!==1);
      for(const a of ['play','art','lyrics','edit','repeat'])act(a).disabled=!t;
      status(t?(select.value==='spectrum'?'Декоративный спектр':'Файлы на устройстве'):'Без загрузки в сеть');
      switchTab(panel);
    }
    function restoreOrder(){
      if(!original)return;
      const track=current();
      items.splice(0,items.length,...original);original=null;index=items.indexOf(track);
    }
    function shuffle(){
      if(original) restoreOrder();
      else{
        original=items.slice();
        const first=items.splice(index,1)[0];
        for(let i=items.length-1;i>0;i--){
          const n=Math.floor(Math.random()*(i+1));
          [items[i],items[n]]=[items[n],items[i]];
        }
        items.unshift(first);index=0;
      }
      refresh();
    }
    function dispose(t) {
      URL.revokeObjectURL(t.url);
      if(t.image)URL.revokeObjectURL(t.image);
    }
    function remove(i){
      if(!items[i])return;
      const was=current(), start=!audio.paused, deleted=items.splice(i,1)[0];
      original=null;
      if(was===deleted) {
        token++;audio.pause();audio.removeAttribute('src');audio.load();index=-1;zoom=false;
        if(items.length)choose(Math.min(items.length-1,i),start);
        else playback(false);
      }else index=items.indexOf(was);
      dispose(deleted);refresh();
    }
    function attachImage(t,file) {
      if(file.size>20*1024*1024)throw Error('Обложка должна быть до 20 МБ');
      if(t.image)URL.revokeObjectURL(t.image);
      t.image=URL.createObjectURL(file);
    }
    async function attachText(t,file) {
      if(file.size>1024*1024)throw Error('Текст должен быть до 1 МБ');
      const version=++t.version;
      const raw=await file.text();
      if(destroyed||!items.includes(t)||version!==t.version)return;
      if(raw.length>500000||raw.includes('\0'))throw Error('Нужен текст UTF-8 до 500 000 символов');
      t.text=raw.trim();t.lines=cues(t.text);t.editing=false;t.draft=t.text;
    }
    async function add(files,kind,target) {
      if(!files.length||destroyed)return;
      const added=[], extras=[];
      let warning='';
      for(const f of files){
        if(!f.size){warning='Пропущен пустой файл';continue}
        if(kind==='art'||kind==='lyrics'||imageType(f)||/\.(txt|lrc)$/i.test(f.name)){
          extras.push(f);continue;
        }
        if(!/^audio\//.test(f.type)&&!/\.(mp3|wav|ogg|opus|flac|m4a|aac|webm|oga|weba)$/i.test(f.name)){
          warning='Выберите аудио, изображение или LRC/TXT';continue;
        }
        added.push({id:++serial,file:f,url:URL.createObjectURL(f),title:f.name.replace(/\.[^.]+$/,'')||f.name,
                    image:null,text:'',draft:'',editing:false,lines:[],version:0});
      }
      if(added.length) {
        const first=!items.length;
        items.push(...added);
        if(original)original.push(...added);
        if(first)choose(0,false);
      }
      for(const file of extras){
        const match=t=>stem(t.file.name)===stem(file.name);
        const t=kind!=='files'?target:added.find(match)||items.find(match)||(added.length===1?added[0]:!added.length?target:null);
        if(!t||!items.includes(t)){warning='Укажите трек и загрузите обложку или текст отдельно';continue}
        try {
          if(imageType(file)&&kind!=='lyrics') attachImage(t,file);
          else if(kind!=='art'&&(/\.(txt|lrc)$/i.test(file.name)||file.type==='text/plain'))await attachText(t,file);
          else warning='Нужны JPG, PNG, WebP либо LRC/TXT';
        }catch(e){warning=e.message||'Не удалось прочитать файл'}
      }
      if(destroyed)return;
      refresh();
      if(warning)status(warning);
    }
    for(const input of root.querySelectorAll('[data-in]')){
      let target;
      input.onclick=()=>{target=current()};
      input.onchange=()=>{
        const files=Array.from(input.files||[]);
        input.value='';
        add(files,input.dataset.in,target||current()).catch(()=>status('Не удалось открыть файлы'));
      };
    }
    root.ondragover=e=>{if(Array.from(e.dataTransfer.types).includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy'}};
    root.ondrop=e=>{
      e.preventDefault();
      if(e.dataTransfer.files.length)add(Array.from(e.dataTransfer.files),'files',current()).catch(()=>status('Не удалось открыть файлы'));
    };
    root.onclick=e=>{
      const button=e.target.closest('button');
      if(!button||!root.contains(button)||button.disabled)return;
      if(button.dataset.tab){switchTab(button.dataset.tab);return}
      const a=button.dataset.act,i=Number(button.dataset.index),t=current();
      switch(a){
        case 'art':case 'lyrics':case 'files':$('[data-in="'+a+'"]').click();break;
        case 'play':if(!audio.paused)audio.pause();else play();break;
        case 'prev':step(-1);break;
        case 'next':step(1);break;
        case 'repeat':repeat=(repeat+1)%3;refresh();status(act('repeat').title);break;
        case 'shuffle':shuffle();break;
        case 'pick':choose(i);break;
        case 'up':
          if(i>0&&items[i]){
            original=null;[items[i-1],items[i]]=[items[i],items[i-1]];index=items.indexOf(t);refresh();
            list.children[i-1].querySelector('button').focus({preventScroll:true});
          }
          break;
        case 'remove':remove(i);break;
        case 'zoom':zoom=!zoom;covers();rail.querySelector('.mp-zoom').focus({preventScroll:true});break;
        case 'edit':
          if(!t)break;
          t.version++;
          if(t.editing){t.text=draft.value;t.draft=t.text;t.lines=cues(t.text)}
          else t.draft=t.text;
          t.editing=!t.editing;lyrics();sync();
          if(t.editing)draft.focus();
          else status('До закрытия страницы');
          break;
        case 'cue':
          if(duration()){audio.currentTime=Math.min(duration(),Number(button.dataset.time));sync()}
          break;
      }
    };
    document.addEventListener('visibilitychange',restart);
    const resize=new ResizeObserver(restart);
    resize.observe(canvas);
    reduced.addEventListener('change',restart);
    // The desktop capsule operates on the same queue and audio element.
    const api={
      audio, title:()=>current()?.title||'', count:()=>items.length, step,
      addMusic:files=>add(files,'files',current()),
      toggle(){if(audio.paused)play();else audio.pause()},
      pause(){audio.pause()},
      destroy(){
        if(destroyed)return;
        if(window.mangoPlayer379===api)delete window.mangoPlayer379;
        destroyed=true;token++;
        document.removeEventListener('visibilitychange',restart);
        reduced.removeEventListener('change',restart);resize.disconnect();
        if(frame)cancelAnimationFrame(frame);
        moving=false;audio.pause();audio.removeAttribute('src');audio.load();
        items.forEach(dispose);items.length=0;root.remove();instances.delete(container);
      }
    };
    instances.set(container,api);
    window.mangoPlayer379=api;
    refresh();
    return api;
  };
})();
