/* Mango 37.3. Raster files only. No remote dependencies or uploads. */
(function(){
'use strict';
const limit=6000000,maxFile=16*1024*1024;
const bytes=n=>n<1024?n+' Б':(n<1048576?n/1024:n/1048576).toLocaleString('ru-RU',{maximumFractionDigits:1})+(n<1048576?' КБ':' МБ');
const fail=message=>{throw Error(message);};
function bounds(w,h){
  if(!w||!h||w>8192||h>8192||w*h>limit)fail('Выберите изображение до 6 Мп и до 8192 пикселей на сторону.');
  return [w,h];
}
// Read dimensions before decoding to reject oversized images and vector content.
function dimensions(buffer){
  const v=new DataView(buffer),n=v.byteLength;
  if(n>=24&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(12)===0x49484452)
    return bounds(v.getUint32(16),v.getUint32(20));
  if(n>=30&&v.getUint32(0)===0x52494646&&v.getUint32(8)===0x57454250){
    const code=v.getUint32(12);
    if(code===0x56503858){
      if(v.getUint8(20)&2)fail('Выберите статичное изображение WebP.');
      return bounds(1+(v.getUint32(24,true)&0xffffff),1+(v.getUint32(26,true)>>>8));
    }
    if(code===0x56503820)return bounds(v.getUint16(26,true)&0x3fff,v.getUint16(28,true)&0x3fff);
    if(code===0x5650384c){
      const bits=v.getUint32(21,true);
      return bounds((bits&0x3fff)+1,((bits>>>14)&0x3fff)+1);
    }
  }
  if(n>8&&v.getUint16(0)===0xffd8){
    let i=2;
    while(i+9<n&&v.getUint8(i)===255){
      i++;
      while(i+8<n&&v.getUint8(i)===255)i++;
      if(i+8>=n)break;
      const marker=v.getUint8(i++),length=v.getUint16(i);
      if(length<2||i+length>n)break;
      if([192,193,194].includes(marker))return bounds(v.getUint16(i+5),v.getUint16(i+3));
      if(marker===218||marker===217)break;
      i+=length;
    }
  }
  fail('Не удалось прочитать изображение. Откройте статичное фото PNG, JPEG или WebP.');
}
function save(name,blob){
  if(window.mangoSaveFile)return window.mangoSaveFile(name,blob,blob.type);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  return true;
}
window.mountCare373=function(container){
  const root=document.createElement('div');
  root.className='care373';
  container.replaceChildren(root);
  const get=k=>root.querySelector('[data-care="'+k+'"]');
  const button=(k,text)=>'<button type="button" data-care="'+k+'">'+text+'</button>';
  const slider=(k,title,min,max,value)=>'<label>'+title+' <output data-care="'+k+'Value">'+value+'</output>'+
    '<input data-care="'+k+'" type="range" min="'+min+'" max="'+max+'" value="'+value+'"></label>';
  root.innerHTML='<div class="c373-card"><div class="c373-line"><h2>Фото и оптимизация</h2>'+button('open','Выбрать фото')+
    '<input type="file" data-care="file" accept="image/png,image/jpeg,image/webp" hidden></div>'+
    '<p>PNG, JPEG или WebP · до 16 МБ и 6 Мп. Работаем с копией в памяти устройства, оригинал останется без изменений.</p>'+
    '<div data-care="meta"></div><div role="status" data-care="notice"></div></div>'+
    '<div data-care="tools" class="c373-grid" hidden><div class="c373-card">'+
    '<div class="c373-line c373-modes">'+button('pick','Пипетка')+button('erase','Стереть')+button('restore','Вернуть')+button('undo','Отменить')+'</div>'+
    '<div class="c373-stage"><div data-care="board"><canvas data-care="image" aria-label="Фотография для обработки"></canvas>'+
    '<canvas data-care="source" aria-hidden="true"></canvas><i data-care="edge"></i></div></div>'+
    '<small data-care="hint"></small>'+slider('split','Слева оригинал, %',0,100,0)+
    '<div class="c373-line">'+button('compare','До и после')+button('reset','Сбросить правки')+'</div></div>'+
    '<div class="c373-side"><div class="c373-card"><h2>Маска и детали</h2>'+
    '<div class="c373-line"><label class="c373-color">Цвет фона <input data-care="color" type="color" value="#ffffff"></label>'+button('remove','Убрать фон')+'</div>'+
    slider('tolerance','Допуск цвета',0,180,35)+slider('brush','Диаметр кисти, px',1,300,40)+slider('sharp','Резкость, %',0,100,0)+
    '<small>Удаляются все близкие оттенки. Если пропала часть объекта, закрасьте её кистью «Вернуть».</small></div>'+
    '<div class="c373-card"><h2>Размер и экспорт</h2><div class="c373-line"><label>Масштаб<select data-care="scale">'+
    [25,50,75,100,125,150,200].map(v=>'<option '+(v===100?'selected':'')+' value="'+v+'">'+v+' %</option>').join('')+
    '</select></label><label>Формат<select data-care="format"><option>PNG</option><option>WebP</option><option>JPEG</option></select></label></div>'+
    '<div data-care="lossy" hidden>'+slider('quality','Качество, %',20,100,82)+'</div>'+
    '<div data-care="estimate"></div><div class="c373-line">'+button('prepare','Проверить размер')+button('save','Сохранить PNG')+'</div>'+
    '<small data-care="size"></small></div></div></div>';
  const image=get('image'),source=get('source');
  const ctx=image.getContext('2d',{willReadFrequently:true});
  const src=source.getContext('2d',{willReadFrequently:true});
  let w=0,h=0,version=0,original=null,mode='pick',active,prepared,loading=0;
  let settings,history=[],strokes=[],pointCount=0;
  const value=k=>Number(get(k).value);
  const note=(s,error=false)=>{get('notice').textContent=s;get('notice').classList.toggle('c373-error',error);};
  const set=(k,v)=>{get(k).value=v;if(get(k+'Value'))get(k+'Value').textContent=v;};
  const split=n=>{
    set('split',n);
    source.style.clipPath='inset(0 '+(100-n)+'% 0 0)';
    get('edge').hidden=n===0||n===100;get('edge').style.left=n+'%';
    get('compare').textContent=n?'К правкам':'До и после';
  };
  function select(tool){
    mode=tool;
    for(const k of ['pick','erase','restore'])get(k).setAttribute('aria-pressed',String(k===mode));
    get('hint').textContent=mode==='pick'?'Коснитесь фона, чтобы убрать выбранный цвет.':mode==='erase'?'Проведите по фото, чтобы сделать область прозрачной.':'Проведите по фото, чтобы вернуть часть оригинала.';
    split(0);
  }
  const size=()=>[w,h].map(side=>Math.max(1,Math.round(side*value('scale')/100)));
  function invalidate(){
    version++;prepared=null;get('size').textContent='';
    get('undo').disabled=!history.length;
    const [x,y]=size(),format=get('format').value;
    const valid=x*y<=limit&&x<=8192&&y<=8192;
    get('save').disabled=get('prepare').disabled=!valid;
    get('lossy').hidden=format==='PNG';
    get('save').textContent='Сохранить '+format;
    get('estimate').textContent=x+' × '+y+' px · '+(valid?'RGBA '+bytes(4*x*y)+' · рабочая память ≈ '+bytes(16*w*h+8*x*y+original.size)+
      (format==='JPEG'?'. Прозрачность заменится белым.':''): 'Уменьшите масштаб до 6 Мп и 8192 px на сторону.');
  }
  function record(){
    history.push({...settings,count:strokes.length});
    if(history.length>40)history.shift();
  }
  function paint(stroke,from=0){
    const points=stroke.points;
    ctx.save();
    ctx.globalCompositeOperation=stroke.mode==='erase'?'destination-out':'source-over';
    ctx.strokeStyle=stroke.mode==='erase'?'#000':ctx.createPattern(source,'no-repeat');
    ctx.lineWidth=stroke.width;ctx.lineCap=ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(...points[from]);
    if(points.length===1)ctx.lineTo(points[0][0]+.001,points[0][1]);
    for(let i=from+1;i<points.length;i++)ctx.lineTo(...points[i]);
    ctx.stroke();ctx.restore();
  }
  function render(){
    const {key,tolerance,sharp}=settings;
    if(key===null&&!sharp){
      ctx.clearRect(0,0,w,h);ctx.drawImage(source,0,0);
    }else{
      const frame=src.getImageData(0,0,w,h);
      const data=frame.data,base=sharp?data.slice():data;
      const color=parseInt((key||'#000000').slice(1),16),r=color>>16,g=(color>>8)&255,b=color&255;
      for(let i=0;i<data.length;i+=4){
        if(key!==null){
          const distance=Math.hypot(base[i]-r,base[i+1]-g,base[i+2]-b);
          data[i+3]*=Math.max(0,Math.min(1,(distance-tolerance)/10));
        }
        if(sharp&&i>=4*w&&i<data.length-4*w&&i%(4*w)>0&&i%(4*w)<4*w-4){
          for(let j=i;j<i+3;j++)data[j]=base[j]+sharp/200*(4*base[j]-base[j-4]-base[j+4]-base[j-4*w]-base[j+4*w]);
        }
      }
      ctx.putImageData(frame,0,0);
    }
    for(const stroke of strokes)paint(stroke);
    invalidate();
  }
  function reset(){
    settings={key:null,tolerance:35,sharp:0};history=[];strokes=[];pointCount=0;active=null;
    set('tolerance',35);set('sharp',0);set('color','#ffffff');select('pick');render();note('');
  }
  get('reset').onclick=reset;
  get('undo').onclick=()=>{
    if(!history.length||active)return;
    const {count,...prior}=history.pop();
    strokes.length=count;
    pointCount=strokes.reduce((n,s)=>n+s.points.length,0);
    settings=prior;
    set('tolerance',prior.tolerance);set('sharp',prior.sharp);set('color',prior.key||'#ffffff');
    split(0);render();
  };
  for(const k of ['pick','erase','restore'])get(k).onclick=()=>select(k);
  for(const k of ['split','brush','quality','sharp','tolerance'])get(k).oninput=()=>{
    set(k,value(k));
    if(k==='split')split(value(k));
    if(k==='quality')invalidate();
  };
  for(const k of ['sharp','tolerance'])get(k).onchange=()=>{
    record();settings[k]=value(k);render();
  };
  get('scale').onchange=get('format').onchange=invalidate;
  get('compare').onclick=()=>split(value('split')?0:50);
  function remove(color){
    record();settings.key=color;set('color',color);split(0);render();
  }
  get('remove').onclick=()=>remove(get('color').value);
  function point(e){
    const box=image.getBoundingClientRect();
    return [(e.clientX-box.left)*w/box.width,(e.clientY-box.top)*h/box.height];
  }
  image.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||active||!original)return;
    split(0);
    const p=point(e);
    if(mode==='pick'){
      const rgba=src.getImageData(Math.floor(p[0]),Math.floor(p[1]),1,1).data;
      if(!rgba[3]){note('Выберите непрозрачную часть фона.');return;}
      remove('#'+[...rgba.slice(0,3)].map(n=>n.toString(16).padStart(2,'0')).join(''));
      return;
    }
    if(pointCount>=60000||strokes.length>=800){note('Достигнут предел мазков. Сохраните PNG и откройте его заново.',true);return;}
    image.setPointerCapture(e.pointerId);
    record();active={width:value('brush'),mode,points:[p]};
    strokes.push(active);pointCount++;paint(active);invalidate();
  };
  image.onpointermove=e=>{
    if(!e.isPrimary||!active||pointCount>=60000)return;
    active.points.push(point(e));pointCount++;
    paint(active,active.points.length-2);
  };
  image.onlostpointercapture=image.onpointerup=image.onpointercancel=e=>{if(e.isPrimary)active=null;};
  get('open').onclick=()=>get('file').click();
  get('file').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file)return;
    const ticket=++loading;
    let bitmap;
    try{
      if(file.size>maxFile)fail('Выберите изображение до 16 МБ.');
      const [x,y]=dimensions(await file.arrayBuffer());
      if(ticket!==loading)return;
      note('Подготовка '+x+' × '+y+' px · память ≈ '+bytes(file.size+x*y*24));
      bitmap=await createImageBitmap(file);
      if(ticket!==loading||!container.contains(root))return;
      [w,h]=bounds(bitmap.width,bitmap.height);
      source.width=image.width=w;source.height=image.height=h;
      src.drawImage(bitmap,0,0);
      get('board').style.width=(65*w/h)+'vh';
      original={name:file.name.replace(/\.[^.]+$/,'').slice(0,70)||'Mango',size:file.size};
      get('meta').textContent=file.name+' · '+w+' × '+h+' px · '+bytes(file.size);
      get('tools').hidden=false;
      set('scale',100);set('format','PNG');set('quality',82);set('brush',Math.max(1,Math.round(Math.min(w,h)/15)));
      reset();
    }catch(err){if(ticket===loading)note(err.message,true);}
    finally{bitmap?.close();}
  };
  let working=false;
  async function output(download){
    if(working||!original||active)return;
    working=true;
    const ticket=version;
    let canvas;
    try{
      const [x,y]=bounds(...size());
      const format=get('format').value.toLowerCase(),mime='image/'+format;
      if(!prepared){
        canvas=document.createElement('canvas');canvas.width=x;canvas.height=y;
        const c=canvas.getContext('2d');
        if(format==='jpeg'){c.fillStyle='white';c.fillRect(0,0,x,y);}
        c.imageSmoothingQuality='high';
        c.drawImage(image,0,0,x,y);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,value('quality')/100));
        if(ticket!==version||!container.contains(root))return;
        if(!blob||blob.type!==mime)fail('Формат недоступен. Выберите PNG.');
        prepared=blob;
      }
      const delta=prepared.size-original.size;
      get('size').textContent='Готовый файл · '+bytes(prepared.size)+' · '+(delta>0?'больше':'меньше')+' на '+bytes(Math.abs(delta));
      if(download){
        const ok=await save(original.name+'-'+x+'x'+y+'.'+format,prepared);
        if(ticket===version)note(ok?'Экспорт готов.':'Сохранение отменено.');
      }
    }catch(e){note(e.message,true);}
    finally{if(canvas)canvas.width=canvas.height=1;working=false;}
  }
  get('prepare').onclick=()=>output(false);
  get('save').onclick=()=>output(true);
  return ()=>{loading++;version++;source.width=source.height=image.width=image.height=1;prepared=null;strokes=[];active=null;original=null;root.remove();};
};
window.mountCare373.dimensions=dimensions;
})();
