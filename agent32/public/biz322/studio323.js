/* Local product studio. No remote media, analytics, font or model downloads. */
(function(){
'use strict';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function canvas(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c;
}
const context=c=>c.getContext('2d',{willReadFrequently:true});
function sample(){
  const c=canvas(1000,1000),ctx=context(c);
  function gradient(x,y,u,v,...colors){
    const g=ctx.createLinearGradient(x,y,u,v);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function ellipse(x,y,w,h,fill){
    ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,2*Math.PI);ctx.fill();
  }
  ctx.fillStyle=gradient(0,0,450,1000,'#fff4dc','#f6e5cf','#dbb687');ctx.fillRect(0,0,1000,1000);
  const shade=ctx.createRadialGradient(520,580,10,520,580,420);
  shade.addColorStop(0,'#45260899');shade.addColorStop(1,'#45260800');
  ctx.save();ctx.translate(0,553);ctx.scale(1,.27);ellipse(520,580,420,420,shade);ctx.restore();
  ellipse(470,700,206,36,'#602e1940');
  ctx.beginPath();ctx.lineWidth=58;ctx.strokeStyle=gradient(655,368,811,581,'#18403e','#639488','#123630','#43645a');
  ctx.ellipse(709,503,113,116,0,0,2*Math.PI);ctx.stroke();
  ctx.fillStyle=gradient(234,0,690,0,'#18413b','#468679','#275a55','#1e514a','#13332e');
  ctx.beginPath();ctx.moveTo(227,351);ctx.lineTo(255,644);
  ctx.bezierCurveTo(262,755,648,755,662,644);ctx.lineTo(691,351);ctx.closePath();ctx.fill();
  ellipse(459,354,232,68,'#f2c680');ellipse(459,354,218,55,gradient(241,320,650,370,'#183c35','#18483f','#60927f'));
  ellipse(459,371,198,37,'#532d19');ellipse(459,373,190,32,'#301c13');
  ctx.save();ctx.translate(457,552);ctx.rotate(-.12);
  ctx.fillStyle='#f7ca83';ctx.beginPath();ctx.arc(0,0,48,Math.PI,Math.PI*2);ctx.fill();
  for(let i=0;i<3;i++){
    ctx.strokeStyle='#efc078';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(-60,9+i*16);
    ctx.bezierCurveTo(-31,-16+i*16,5,40+i*16,59,5+i*16);ctx.stroke();
  }
  ctx.restore();
  return c;
}
// Original regressor trained on simulated changes in lighting. See tests/studio323_train.py.
const lightModel=[[[0.183767,0.066546,-0.532561,-0.404728,0.283386,-0.883744,0.383021,0.75978,0.622483,-0.41798],[0.013418,-0.006042,0.22907,-0.632351,-0.473808,-0.257996,0.402789,-0.909139,0.246253,0.770456],[0.532498,0.334088,-0.629607,0.135931,-0.929248,-1.192369,0.698589,-0.205056,0.308452,-0.152212],[-0.303236,-0.031232,0.309177,0.164356,0.1174,-1.165685,1.013275,-0.850781,-1.035244,0.11923],[-0.332027,-0.228897,0.009843,-0.869923,-0.643788,-0.935886,0.65552,0.236846,-0.248667,-0.468755],[-0.174262,-0.283925,0.751635,-0.655027,-0.528325,-0.453933,0.39702,-1.215031,0.398182,-0.374047],[-0.404639,-0.314435,-0.084877,0.073866,0.200033,-0.057381,0.962896,-0.043815,-0.620163,-0.414184]],[0.454322,0.0628,-0.48678,-0.629779,0.798957,0.340871,0.015166,-0.642132,0.088573,0.410521],[[-0.185803,0.57068],[0.360107,0.708078],[0.436065,-1.042107],[0.165993,-0.976607],[-0.225387,0.994717],[0.421193,-0.403777],[-0.453803,-0.166103],[-0.102167,-0.767171],[0.525521,-0.141197],[0.114319,1.050877]],[0.468894,-0.283314]];

function estimate(image){
  const tiny=canvas(128,128),ctx=context(tiny);
  ctx.drawImage(image,0,0,128,128);
  const data=ctx.getImageData(0,0,128,128).data, lum=[];
  for(let i=0;i<data.length;i+=4)if(data[i+3]>100)lum.push(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]);
  if(lum.length<16)throw Error('Недостаточно видимых пикселей для автокоррекции.');
  lum.sort((a,b)=>a-b);
  const x=[.02,.10,.25,.50,.75,.90,.98].map(q=>lum[Math.floor(q*lum.length)]/127.5-1);
  const [w,b,v,o]=lightModel;
  const h=b.map((val,i)=>Math.tanh(x.reduce((n,y,k)=>n+y*w[k][i],val)));
  const y=o.map((val,i)=>h.reduce((n,z,k)=>n+z*v[k][i],val));
  return {light:clamp(Math.round(y[0]*51),-48,48),contrast:clamp(Math.round(y[1]*40),-35,35)};
}
// Cluster colors sampled on this photo. Border and central patch are the initial labels.
// Added brush labels replace the corresponding seed class. No strokes leave the editor.
function clusters(points){
  if(!points.length)throw Error('Отметьте видимую часть товара и фон.');
  const means=[points[0].slice()];
  const distance2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
  while(means.length<4){
    let max=256,seed;
    for(const p of points){
      let d=Infinity;
      for(const center of means)d=Math.min(d,distance2(p,center));
      if(d>max){max=d;seed=p}
    }
    if(!seed)break;
    means.push(seed.slice());
  }
  for(let iteration=0;iteration<6;iteration++){
    const sums=means.map(()=>[0,0,0,0]);
    for(const p of points){
      let k=0,best=Infinity;
      for(let j=0;j<means.length;j++){
        const d=distance2(p,means[j]);if(d<best){best=d;k=j}
      }
      for(let j=0;j<3;j++)sums[k][j]+=p[j];sums[k][3]++;
    }
    for(let i=0;i<sums.length;i++)if(sums[i][3])for(let j=0;j<3;j++)means[i][j]=sums[i][j]/sums[i][3];
  }
  return means;
}
// Joint bilateral filter for the matte, guided by the unedited RGB image.
// Samples from the opposite side of a pronounced colour edge have little weight.
// An isolated noisy pixel without colour support uses the local spatial average.
function refineMask(rgba,alpha,w,h){
  const out=new Uint8ClampedArray(alpha.length);
  const weights=[1,2,3,2,1];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=y*w+x,i=p*4;
    if(!rgba[i+3])continue;
    const a=alpha[p];
    if((a===0||a===255)&&x>0&&x+1<w&&y>0&&y+1<h&&
       alpha[p-1]===a&&alpha[p+1]===a&&alpha[p-w]===a&&alpha[p+w]===a&&
       alpha[p-w-1]===a&&alpha[p-w+1]===a&&alpha[p+w-1]===a&&alpha[p+w+1]===a){
      out[p]=a;continue;
    }
    let sum=0,total=0,spatial=0,mass=0;
    for(let dy=Math.max(-2,-y);dy<=2&&y+dy<h;dy++){
      for(let dx=Math.max(-2,-x);dx<=2&&x+dx<w;dx++){
        const q=p+dy*w+dx,j=q*4;
        if(!rgba[j+3])continue;
        const base=weights[dy+2]*weights[dx+2];
        const dr=rgba[j]-rgba[i],dg=rgba[j+1]-rgba[i+1],db=rgba[j+2]-rgba[i+2];
        const dist=(dr*dr+dg*dg+db*db)/3200;
        const weight=base/(1+dist*dist);
        sum+=weight*alpha[q];total+=weight;
        spatial+=base*alpha[q];mass+=base;
      }
    }
    // The centre contributes 9. Trust at least one matching neighbour before
    // retaining a sharp feature. Preserve lines, corners and the image boundary.
    const v=(total-9<2 && mass>=40 ? spatial/mass : sum/total)/255;
    out[p]=255*v*v*(3-2*v);
  }
  return out;
}
function mask(source,marks,bias,refine=false){
  const scale=Math.min(1,640/Math.max(source.width,source.height));
  const w=Math.max(1,Math.round(source.width*scale)),h=Math.max(1,Math.round(source.height*scale));
  const c=canvas(w,h),ctx=context(c);
  ctx.drawImage(source,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h),d=pixels.data;
  const samples=[[],[]];
  function take(k,x,y,manual=false){
    if(x<0||y<0||x>=w||y>=h)return;
    const i=(x+y*w)*4;
    if(d[i+3]<=50)return;
    if(!refine||manual){samples[k].push([d[i],d[i+1],d[i+2]]);return}
    // A single faulty pixel must not create a spurious automatic colour class.
    // Keep explicit user samples unfiltered.
    const channels=[[],[],[]];
    for(let y0=Math.max(0,y-1);y0<=y+1&&y0<h;y0++)for(let x0=Math.max(0,x-1);x0<=x+1&&x0<w;x0++){
      const j=(x0+y0*w)*4;
      if(d[j+3]>50)for(let n=0;n<3;n++)channels[n].push(d[j+n]);
    }
    samples[k].push(channels.map(c=>c.sort((a,b)=>a-b)[c.length>>1]));
  }
  for(const [k,x,y] of marks){
    for(let a=-3;a<=3;a+=2)for(let b=-3;b<=3;b+=2)take(k,Math.floor(x*w)+a,Math.floor(y*h)+b,true);
  }
  if(!samples[0].length)for(let i=0;i<200;i++){
    const x=Math.floor(i*w/200),y=Math.floor(i*h/200);
    take(0,x,0);take(0,x,h-1);take(0,0,y);take(0,w-1,y);
  }
  if(!samples[1].length)for(let x=0;x<24;x++)for(let y=0;y<24;y++)
    take(1,Math.floor(w*(.38+x*.01)),Math.floor(h*(.38+y*.01)));
  const [back,front]=samples.map(clusters);
  function distance(i,means){
    let best=Infinity;
    for(let n=0;n<means.length;n++){
      const m=means[n];
      const d0=d[i]-m[0],d1=d[i+1]-m[1],d2=d[i+2]-m[2];
      best=Math.min(best,d0*d0+d1*d1+d2*d2);
    }
    return Math.sqrt(best);
  }
  const alpha=new Uint8ClampedArray(w*h);
  for(let i=0;i<d.length;i+=4){
    const delta=distance(i,back)-distance(i,front)+bias;
    alpha[i/4]=clamp((delta+8)*13,0,255);
  }
  const matte=refine?refineMask(d,alpha,w,h):alpha;
  for(let i=0;i<d.length;i+=4){
    d[i]=d[i+1]=d[i+2]=255;d[i+3]=matte[i/4];
  }
  ctx.putImageData(pixels,0,0);
  return c;
}
const shapes={square:[1080,1080],portrait:[864,1080],story:[720,1280],landscape:[1280,720]};
const defaults={shape:'square',zoom:100,x:0,y:0,angle:0,flip:false,light:0,contrast:0,saturation:100,
  color:'#f1e6d3',caption:'',price:'',mark:'',layout:'lower',size:100,style:'ink',movement:'reveal',seconds:'5'};
const example={...defaults,caption:'Утренний свет',price:'1 490 ₽',mark:'Мастерская'};
const range=(name,label,min,max,step=1)=>`<label><span>${label}<output data-out="${name}"></output></span><input type="range" data-key="${name}" min="${min}" max="${max}" step="${step}"></label>`;
const button=(id,label,cls='')=>`<button type="button" data-st="${id}" class="${cls}">${label}</button>`;
function template(){
  return `<div class="st-layout"><section class="st-stage">
    <div class="split"><h2>Карточка товара</h2><span class="badge" data-st-role="dimensions"></span></div>
    <div class="st-board"><canvas role="img" aria-label="Предпросмотр карточки товара" data-st-role="screen"></canvas></div>
    <div class="split st-file"><small data-st-role="name">Учебный пример</small><small data-st-role="tool">Перетащите для кадрирования</small></div>
    <input type="file" accept="image/png,image/jpeg,image/webp" hidden data-st-role="file">
    <div class="row">${button('open','Выбрать фото','primary')}${button('sample','Пример')}${button('reset','Сбросить')}</div>
    <small>JPEG, PNG и WebP до 20 МиБ. Фото остаётся на устройстве.</small>
  </section>
  <section class="st-editor">
    <div class="st-tabs" role="group" aria-label="Инструменты">
    ${button('frame','Кадр')}${button('retouch','Свет и фон')}${button('type','Текст')}${button('motion','Видео')}</div>
    <div data-st-panel="frame">
      <label>Формат<select data-key="shape"><option value="square">Квадрат · 1:1</option><option value="portrait">Портрет · 4:5</option><option value="story">История · 9:16</option><option value="landscape">Альбом · 16:9</option></select></label>
      <div class="row">${button('rotate','↻ Поворот 90°')}${button('mirror','Отразить')}</div>
      ${range('zoom','Масштаб, %',35,260)}${range('x','По горизонтали',-100,100)}${range('y','По вертикали',-100,100)}
      <label class="st-color">Цвет подложки<input type="color" data-key="color"></label>
    </div>
    <div data-st-panel="retouch" hidden>
      <div class="row">${button('light','Автосвет','primary')}${button('neutral','Без коррекции')}</div>
      <small>Локальная модель подбирает яркость и контраст по распределению света на снимке.</small>
      ${range('light','Яркость',-80,80)}${range('contrast','Контраст',-60,80)}${range('saturation','Насыщенность, %',0,200)}
      <h3>Отделить товар от фона</h3>
      <small>Лучше всего работает с однотонным фоном и товаром по центру. Для уточнения выберите метку и коснитесь нужного цвета на фото.</small>
      <div class="row">${button('cut','Убрать фон')}${button('original','Вернуть фон')}</div>
      <div class="row">${button('object','Товар')}${button('back','Фон')}${button('move','Двигать')}</div>
      <small data-st-role="points"></small>
      ${range('bias','Сохранять больше товара',-80,80)}
      <label class="check"><input type="checkbox" data-st-role="refine">Уточнить края</label>
      <small>После удаления фона уменьшает мелкие пятна. Отключите, если теряются тонкие детали.</small>
      <label class="check"><input type="checkbox" data-st-role="alpha">Прозрачность в PNG</label>
    </div>
    <div data-st-panel="type" hidden>
      <label>Заголовок<input data-key="caption" maxlength="70" placeholder="Название товара"></label>
      <label>Цена или подпись<input data-key="price" maxlength="38" placeholder="1 490 ₽"></label>
      <label>Водяной знак<input data-key="mark" maxlength="44" placeholder="Ваша мастерская"></label>
      <label>Положение<select data-key="layout"><option value="lower">Внизу</option><option value="upper">Вверху</option></select></label>
      <label>Оформление<select data-key="style"><option value="ink">Графит и янтарь</option><option value="paper">Светлый фон</option><option value="green">Глубокая зелень</option></select></label>
      ${range('size','Размер надписи, %',65,140)}
    </div>
    <div data-st-panel="motion" hidden>
      <h3>Короткий ролик</h3>
      <label>Движение<select data-key="movement"><option value="reveal">Появление подписей</option><option value="slide">Панорама</option><option value="light">Световой блик</option></select></label>
      <label>Длительность<select data-key="seconds"><option value="3">3 секунды</option><option value="5">5 секунд</option><option value="8">8 секунд</option></select></label>
      <div class="row">${button('play','Смотреть')}${button('video','Сохранить WebM','primary')}</div>
      <small data-st-role="videoInfo">Ролик без звука из текущего фото и подписей. Оставьте экран открытым до завершения записи.</small>
    </div>
    <div class="st-export"><div class="split"><h3>Сохранить изображение</h3><span class="hint">На устройство</span></div>
      <div class="row">${button('png','PNG','primary')}${button('jpg','JPEG')}${button('preset','Сохранить стиль')}${button('load','Мой стиль')}</div>
      <small>Стиль хранит формат, цвет, коррекцию и оформление текста. Фото и надписи в него не входят.</small>
    </div>
  </section></div>
  <div class="st-status" role="status" aria-live="polite" data-st-role="status" hidden></div>
  <div class="st-record" data-st-role="record" hidden><progress class="progress" max="1"></progress>${button('cancel','Остановить')}</div>`;
}

const presetKeys=['shape','light','contrast','saturation','color','layout','style','size','movement','seconds'];
function validate(value){
  const p=value?.preset;
  const range=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
  const one=(x,vals)=>typeof x==='string'&&vals.includes(x);
  if(!p||Object.keys(value).length!==1||Object.keys(p).length!==presetKeys.length||
     !one(p.shape,Object.keys(shapes))||!one(p.layout,['upper','lower'])||
     !one(p.style,['ink','paper','green'])||!one(p.movement,['reveal','slide','light'])||
     !one(p.seconds,['3','5','8'])||typeof p.color!=='string'||!/^#[a-f0-9]{6}$/i.test(p.color)||
     !range(p.light,-80,80)||!range(p.contrast,-60,80)||!range(p.saturation,0,200)||!range(p.size,65,140))
    throw Error('Неверные настройки стиля фотостудии.');
  return true;
}
let dispose=()=>{};
function render(options={}){
  dispose();
  const A=window.Suite323,root=document.getElementById('studio323');
  if(!root)return;
  root.innerHTML=template();
  const el=q=>root.querySelector(q),all=q=>Array.from(root.querySelectorAll(q));
  const role=k=>el(`[data-st-role="${k}"]`),btn=k=>el(`[data-st="${k}"]`),key=k=>el(`[data-key="${k}"]`);
  const screen=role('screen'),ctx=screen.getContext('2d'),inputs=all('[data-key]');
  const offer=options?.title?{caption:String(options.title).slice(0,70),price:String(options.price||'').slice(0,38),mark:''}:null;
  let config={...example,...offer,bias:0},src=sample(),name='Учебный пример',photo=false,layer=src;
  let active=true,recording=null,busy=false,changed=false,grip,mode='move',cut=false,marks=[],trans=false,refine=false;
  let transform=null,frame=0,editFrame=0,heavy=false,stopRun=null;
  const supported=typeof MediaRecorder!=='undefined'&&typeof screen.captureStream==='function'&&
    ['video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  const status=(msg='',bad=false)=>{
    if(!active)return;
    const node=role('status');node.hidden=!msg;node.textContent=msg;node.classList.toggle('bad',bad);
    if(bad)A.error(Error(msg));
  };
  function dirty(v){
    changed=v;
    if(active)A.dirty(v||busy);
  }
  function lock(value){
    if(!active)return;
    busy=value;
    el('.st-layout').inert=busy;
    for(const input of all('.st-layout input,.st-layout button,.st-layout select'))input.disabled=busy;
    btn('video').disabled=busy||!supported;
    btn('load').disabled=busy||!A.data('studio')?.preset;
    role('record').hidden=!recording;
    A.dirty(changed||busy);
  }
  function updateTools(){
    for(const tool of ['move','object','back'])btn(tool).setAttribute('aria-pressed',String(mode===tool));
    btn('cut').setAttribute('aria-pressed',String(cut));
    btn('mirror').setAttribute('aria-pressed',String(config.flip));
    role('tool').textContent=mode==='move'?'Перетащите для кадрирования':mode==='object'?'Отметьте цвет товара':'Отметьте цвет фона';
    role('points').textContent=marks.length?'Меток товара · '+marks.filter(m=>m[0]).length+'   Фона · '+marks.filter(m=>!m[0]).length:'Автовыбор по краям и центру снимка';
    screen.classList.toggle('st-pick',mode!=='move');
  }
  function sync(){
    for(const input of inputs){
      const k=input.dataset.key;
      if(input.value!==String(config[k]))input.value=config[k];
      if(input.type==='range')el(`[data-out="${k}"]`).value=input.value;
    }
    role('alpha').checked=trans;
    role('refine').checked=refine;
    role('name').textContent=name;
    role('dimensions').textContent=shapes[config.shape].join(' × ');
    updateTools();
  }
  function rebuild(){
    const c=canvas(src.width,src.height),cx=context(c);
    cx.drawImage(src,0,0);
    if(config.light||config.contrast||config.saturation!==100){
      const pixels=cx.getImageData(0,0,c.width,c.height),d=pixels.data;
      const sat=config.saturation/100,contrast=1+config.contrast/100,off=127.5*(1-contrast)+config.light;
      for(let i=0;i<d.length;i+=4){
        const l=(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)*(1-sat);
        d[i]=(l+d[i]*sat)*contrast+off;
        d[i+1]=(l+d[i+1]*sat)*contrast+off;
        d[i+2]=(l+d[i+2]*sat)*contrast+off;
      }
      cx.putImageData(pixels,0,0);
    }
    if(cut){
      try{
        const alpha=mask(src,marks,config.bias,refine);
        cx.globalCompositeOperation='destination-in';cx.drawImage(alpha,0,0,c.width,c.height);
      }catch(ex){cut=refine=false;mode='move';status(ex.message+' Для прозрачного изображения используйте PNG.',true)}
    }
    layer=c;
  }
  function draw(time=null,opaque=false){
    const [w,h]=shapes[config.shape];
    if(screen.width!==w||screen.height!==h){screen.width=w;screen.height=h}
    ctx.clearRect(0,0,w,h);
    if(!trans||opaque){ctx.fillStyle=config.color;ctx.fillRect(0,0,w,h)}
    const motion=time!==null,kind=config.movement,t=motion?clamp(time,0,1):1;
    const zoom=motion?(kind==='slide'?1.16:1+.08*t):1;
    const center=w*(.5+config.x/200+(motion&&kind==='slide'?.15*(t-.5):0));
    const quarter=config.angle%180!==0;
    const scale=Math.max(w/(quarter?src.height:src.width),h/(quarter?src.width:src.height))*config.zoom/100*zoom;
    ctx.save();
    ctx.translate(center,h*(.5+config.y/200));
    ctx.rotate(config.angle*Math.PI/180);ctx.scale(config.flip?-scale:scale,scale);
    ctx.translate(-src.width/2,-src.height/2);
    transform=ctx.getTransform().inverse();
    ctx.drawImage(layer,0,0);
    ctx.restore();
    if(motion&&kind==='light'){
      const cx=w*(t*2.2-.6);
      const g=ctx.createLinearGradient(cx-w*.25,0,cx+w*.25,h*.12);
      g.addColorStop(0,'#ffffff00');g.addColorStop(.5,'#fff6df61');g.addColorStop(1,'#ffffff00');
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    }
    const ink=config.style==='paper'?'#122e28':'#ffffff',accent=config.style==='paper'?'#185844':'#ffd38c';
    const shade=config.style==='paper'?'#fffbf3f7':config.style==='ink'?'#0d1a23ed':'#0a3d33f5';
    const upper=config.layout==='upper',unit=Math.min(w,h),font=unit*config.size/100;
    const step=motion&&kind==='reveal'?1-Math.pow(1-clamp(t*3.5,0,1),3):1;
    ctx.save();ctx.globalAlpha=step;ctx.translate(0,(upper?-1:1)*(1-step)*h*.06);
    const title=config.caption.trim(),price=config.price.trim(),brand=config.mark.trim();
    const titleSize=.072*font,priceSize=.051*font;
    const fh=(title?titleSize*1.34:0)+(price?priceSize*1.36:0);
    if(fh){
      const grad=ctx.createLinearGradient(0,upper?0:h,0,upper?fh+unit*.17:h-fh-unit*.17);
      grad.addColorStop(0,shade);grad.addColorStop(.38,shade);grad.addColorStop(1,shade.slice(0,7)+'00');
      ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);ctx.textBaseline='middle';
      const y=upper?unit*.055:h-unit*.055-fh;
      if(title){
        ctx.fillStyle=ink;ctx.font=`bold ${titleSize}px system-ui`;ctx.fillText(title,w*.052,y+titleSize*.66,w*.89);
      }
      if(price){
        ctx.fillStyle=accent;ctx.font=`bold ${priceSize}px system-ui`;ctx.fillText(price,w*.052,y+fh-priceSize*.62,w*.89);
      }
    }
    ctx.restore();
    if(brand){
      const size=unit*.032,top=upper?h-size*3.2:size*1.2;
      ctx.font=`600 ${size}px system-ui`;ctx.textBaseline='middle';
      const length=Math.min(w*.70,ctx.measureText(brand).width);
      ctx.fillStyle=shade;ctx.fillRect(w*.052,top,length+size*1.5,size*1.95);
      ctx.fillStyle=ink;ctx.fillText(brand,w*.052+size*.75,top+size*.98,length);
    }
  }
  function refresh(recalc=false,modified=true){
    if(recalc)rebuild();
    sync();draw();
    if(modified)dirty(true);
  }
  function reset(toSample=false){
    if(toSample){
      src=sample();photo=false;name='Учебный пример';
      config={...example,...offer,bias:0};
    }else config={...defaults,bias:0};
    cut=trans=refine=false;marks=[];mode='move';layer=src;refresh(false,false);dirty(false);
  }
  async function open(file){
    if(!file||busy)return;
    if(!file.size||file.size>20*1024*1024)throw Error('Выберите непустое изображение до 20 МиБ.');
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)&&
       (file.type||!/\.(jpe?g|png|webp)$/i.test(file.name)))throw Error('Поддерживаются JPEG, PNG и WebP.');
    if(changed&&!confirm('Заменить фото и текущие изменения?'))return;
    lock(true);status('Открываем снимок…');
    const url=URL.createObjectURL(file);
    try{
      const img=new Image();img.src=url;
      try{await img.decode()}catch{throw Error('Браузер не смог прочитать изображение. Проверьте формат.')}
      if(!active)return;
      const w=img.naturalWidth,h=img.naturalHeight;
      if(!w||!h||w*h>50000000)throw Error('Уменьшите снимок до 50 мегапикселей.');
      const scale=Math.min(1,1600/Math.max(w,h));
      const c=canvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
      context(c).drawImage(img,0,0,c.width,c.height);
      const text=photo?{caption:config.caption,price:config.price,mark:config.mark}:offer;
      src=c;name=file.name;photo=true;reset();
      config={...config,...text};
      refresh(false,false);status('Снимок загружен. Отрегулируйте кадр или добавьте подпись.');
    }finally{URL.revokeObjectURL(url);lock(false)}
  }
  function readPreset(){
    const value=A.data('studio');
    validate(value);
    config={...config,...value.preset};refresh(true);
  }
  async function savePhoto(ext){
    mode='move';updateTools();lock(true);draw(null,ext==='jpg');
    try{
      const blob=await new Promise(ok=>screen.toBlob(ok,ext==='jpg'?'image/jpeg':'image/png',.93));
      if(!blob)throw Error('Не удалось создать изображение.');
      if(!active)return;
      await A.download('mango-card.'+ext,blob);
      if(active){if(!window.MangoBiz)dirty(false);status('Карточка подготовлена. Проверьте сохранение на устройстве.')}
    }finally{if(active){draw();lock(false)}}
  }

  async function animate(save){
    if(save&&!supported)throw Error('Запись WebM не поддерживается этим браузером.');
    const clips=[],duration=Number(config.seconds)*1000;
    let stream,rec,watchdog,resolveVideo,ok=false,fail=false;
    const stopped=new Promise(done=>{resolveVideo=done});
    try{
      if(save){
        stream=screen.captureStream(24);
        rec=new MediaRecorder(stream,{mimeType:supported,videoBitsPerSecond:3500000});
        rec.ondataavailable=e=>{if(e.data.size)clips.push(e.data)};
        rec.onerror=()=>{fail=true;resolveVideo();stopRun?.()};
        rec.onstop=()=>resolveVideo();
        rec.start();recording=rec;
      }else recording='preview';
      role('record').querySelector('progress').value=0;
      lock(true);status(save?'Идёт запись. Оставьте приложение открытым.':'Просмотр ролика');
      screen.scrollIntoView({block:'nearest'});
      await new Promise(done=>{
        const start=performance.now();
        stopRun=()=>{cancelAnimationFrame(frame);done()};
        watchdog=setTimeout(()=>{fail=true;stopRun?.()},duration+5000);
        function loop(now){
          const p=clamp((now-start)/duration,0,1);
          draw(p,true);
          role('record').querySelector('progress').value=p;
          if(p<1)frame=requestAnimationFrame(loop);
          else {ok=true;done()}
        }
        loop(start);
      });
      clearTimeout(watchdog);stopRun=null;
      if(rec&&rec.state!=='inactive'){
        rec.stop();
        await Promise.race([stopped,new Promise(resolve=>{watchdog=setTimeout(()=>{fail=true;resolve()},5000)})]);
      }
      if(!active)return;
      if(fail)throw Error('Браузер прервал запись. Попробуйте ещё раз с открытым экраном.');
      if(!ok)return status('Остановлено.');
      if(save){
        const blob=new Blob(clips,{type:'video/webm'});
        if(blob.size<256)throw Error('Не удалось записать доступные кадры. Попробуйте другой браузер.');
        await A.download('mango-card.webm',blob);
        if(active){if(!window.MangoBiz)dirty(false);status('Ролик подготовлен. Проверьте сохранение на устройстве.')}
      }else status('Просмотр завершён.');
    }finally{
      recording=null;stopRun=null;clearTimeout(watchdog);stream?.getTracks().forEach(t=>t.stop());
      if(active){draw();lock(false)}
    }
  }
  async function action(id){
    if(id==='cancel'){stopRun?.();return}
    if(busy||!active)return;
    if(editFrame)flush();
    status();
    if(['frame','retouch','type','motion'].includes(id)){
      for(const panel of all('[data-st-panel]'))panel.hidden=panel.dataset.stPanel!==id;
      for(const b of all('.st-tabs button'))b.setAttribute('aria-pressed',String(b.dataset.st===id));
      mode='move';updateTools();return;
    }
    switch(id){
      case 'open':role('file').click();return;
      case 'reset':case 'sample':
        if(!changed||confirm('Сбросить текущие изменения?'))reset(id==='sample');
        return;
      case 'rotate':config.angle=(config.angle+90)%360;break;
      case 'mirror':config.flip=!config.flip;break;
      case 'object':case 'back':case 'move':mode=id;updateTools();return;
      case 'original':case 'cut':
        cut=id==='cut';if(!cut)refine=false;marks=[];mode='move';config.bias=0;return refresh(true);
      case 'light':
        Object.assign(config,estimate(src));refresh(true);
        status('Подобраны яркость и контраст. При необходимости сдвиньте ползунки.');return;
      case 'neutral':
        Object.assign(config,{light:0,contrast:0,saturation:100});return refresh(true);
      case 'load':readPreset();return;
      case 'preset':
        lock(true);
        try{
          await A.save('studio',{preset:Object.fromEntries(presetKeys.map(k=>[k,config[k]]))});
          if(active)A.toast('Стиль сохранён.');
        }finally{lock(false)}
        return;
      case 'play':case 'video':return animate(id==='video');
      case 'png':case 'jpg':return savePhoto(id);
    }
    refresh();
  }
  const report=ex=>{if(active)status(ex.message||String(ex),true)};
  root.onclick=e=>{
    const b=e.target.closest('[data-st]');if(!b||b.disabled)return;
    action(b.dataset.st).catch(report);
  };
  function flush(){
    cancelAnimationFrame(editFrame);editFrame=0;
    if(active&&!busy)refresh(heavy);
    heavy=false;
  }
  root.oninput=e=>{
    const k=e.target.dataset.key;
    if(!k||busy)return;
    config[k]=e.target.type==='range'?Number(e.target.value):e.target.value;
    heavy=heavy||['light','contrast','saturation','bias'].includes(k);
    if(!editFrame)editFrame=requestAnimationFrame(flush);
    dirty(true);
  };
  role('refine').onchange=e=>{
    refine=e.target.checked;
    if(refine)cut=true;
    refresh(true);
  };
  role('alpha').onchange=e=>{trans=e.target.checked;refresh()};
  role('file').onchange=e=>{
    e.stopPropagation();
    const f=e.target.files[0];e.target.value='';
    open(f).catch(report);
  };
  root.ondragover=e=>{e.preventDefault();e.stopPropagation()};
  root.ondrop=e=>{e.preventDefault();e.stopPropagation();open(e.dataTransfer.files[0]).catch(report)};
  screen.onpointerdown=e=>{
    if(busy||!e.isPrimary)return;
    if(mode!=='move'){
      const box=screen.getBoundingClientRect();
      const p=transform.transformPoint({x:(e.clientX-box.left)*screen.width/box.width,y:(e.clientY-box.top)*screen.height/box.height});
      if(p.x<0||p.y<0||p.x>=src.width||p.y>=src.height)return status('Выберите точку на фотографии.');
      marks.push([mode==='object'?1:0,p.x/src.width,p.y/src.height]);
      if(marks.length>80)marks.shift();
      cut=true;refresh(true);return;
    }
    screen.setPointerCapture(e.pointerId);
    grip=[e.clientX,e.clientY,config.x,config.y];
  };
  screen.onpointermove=e=>{
    if(!grip||busy||!e.isPrimary)return;
    const box=screen.getBoundingClientRect();
    config.x=clamp(Math.round(grip[2]+200*(e.clientX-grip[0])/box.width),-100,100);
    config.y=clamp(Math.round(grip[3]+200*(e.clientY-grip[1])/box.height),-100,100);
    refresh();
  };
  screen.onlostpointercapture=screen.onpointercancel=screen.onpointerup=()=>{grip=null};
  const hidden=()=>{if(document.hidden)stopRun?.()};
  document.addEventListener('visibilitychange',hidden);
  dispose=()=>{
    active=false;stopRun?.();cancelAnimationFrame(frame);cancelAnimationFrame(editFrame);
    document.removeEventListener('visibilitychange',hidden);
    root.onclick=root.oninput=root.ondragover=root.ondrop=null;
    if(screen.parentNode&&root.contains(screen))root.replaceChildren();
    dispose=()=>{};
  };
  if(!supported)role('videoInfo').textContent='Сохранение WebM недоступно в этой версии браузера. Можно посмотреть ролик или выгрузить изображение.';
  lock(false);sync();draw();action('frame');
}
window.MangoStudio={render,destroy:()=>dispose(),validate};
})();
