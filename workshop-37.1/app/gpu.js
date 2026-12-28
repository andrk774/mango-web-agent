'use strict';
const $=id=>document.getElementById(id);
const token=location.hash.slice(1)||sessionStorage.workshop||'';
if(location.hash){sessionStorage.workshop=token;history.replaceState(null,'','/gpu.html')}
const text=(id,v)=>$(id).textContent=v;
const num=(v,u='')=>v==null?'—':Number(v).toLocaleString('ru',{maximumFractionDigits:1})+' '+u;
const space=m=>m==null?'—':m>=1024?num(m/1024,'ГиБ'):num(m,'МиБ');
const clock=t=>new Date(t).toLocaleTimeString('ru');
function create(tag,txt){const n=document.createElement(tag);n.textContent=txt;return n}
function pair(root,a,b,yes){const val=create('dd',b);if(yes)val.className='good';root.append(create('dt',a),val)}
function error(e){$('error').hidden=!e;text('error',e?e.message:'')}
async function request(route,d){
 const r=await fetch('/api/'+route,{method:'POST',headers:{'X-Workshop':token},body:JSON.stringify(d),signal:AbortSignal.timeout(22000)});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Нет доступа');return data
}
const api=(op,extra={})=>request('gpu',{op,...extra});
function click(id,fn){$(id).onclick=async e=>{
 const btn=e.currentTarget;btn.disabled=true;error(null);
 try{await fn()}catch(e){error(e)}finally{btn.disabled=false}
}}
let current,paused=false,busy=false,tracks=new Map(),saved=null,quality=null,diagnostics={},benching=false;
const perf375=MangoPerf375.mount($('perf375'),undefined,{poll:false});
const qualityText={
 normal:'Обычная детализация, сглаживание и стандартный выбор адаптера браузером.',
 auto:'При открытии редактор запрашивает производительный GPU. При нехватке VRAM, нагреве или высокой загрузке он снижает разрешение и отключает сглаживание.',
 fast:'Плотность рендера ограничена одним пикселем на экранную точку, сглаживание выключено. Браузер получает запрос на производительный GPU.'
};
function displayQuality(q){
 quality=q;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(q===b.dataset.mode)));text('quality',qualityText[q])
}
function graph(points){
 const canvas=$('plot'),w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio);
 canvas.width=w*dpr;canvas.height=h*dpr;
 const c=canvas.getContext('2d');c.scale(dpr,dpr);c.lineWidth=1;c.strokeStyle='#ffffff20';
 for(let i=0;i<=4;i++){c.beginPath();c.moveTo(0,i*(h-2)/4+1);c.lineTo(w,i*(h-2)/4+1);c.stroke()}
 if(!points.some(p=>p.load!=null)){c.fillStyle='#afcec8';c.font='14px system-ui';c.textAlign='center';c.fillText('Нет данных о загрузке',w/2,h/2-9);return}
 let prev=false;c.lineWidth=2.5;c.strokeStyle='#88f6bd';c.fillStyle='#bef8cf';c.beginPath();
 points.forEach((p,i)=>{
  if(p.load==null){prev=false;return}
  const x=w-5-(points.length-1-i)*(w-10)/29,y=4+(h-8)*(1-p.load/100);
  if(prev)c.lineTo(x,y);else c.moveTo(x,y);
  prev=true;if(i===points.length-1||!i)c.fillRect(x-2,y-2,4,4)
 });c.stroke()
}
function render(){
 if(!current)return;
 const g=current.cards.find(x=>x.id===$('card').value)||current.cards[0];
 const a=g||{},points=tracks.get(a.id)||[];
 perf375.sample({...a,ram:current.ram,ramTotal:current.ramTotal});
 text('name',a.name||'Доступен режим CPU');
 text('source',[a.source||'Локальная система',a.driver].filter(Boolean).join(' · '));
 text('stamp',clock(current.at));text('note',current.note||'');
 text('usage',num(a.load,'%'));text('vram',a.used==null?'—':space(a.used)+' / '+space(a.total));
 $('mem').hidden=!(a.total>0&&a.used!=null);$('mem').value=a.total?100*a.used/a.total:0;
 text('free',a.free!=null?'Свободно '+space(a.free):'Показатели VRAM недоступны');
 $('sensors').replaceChildren();
 for(const [label,key,unit] of [['Температура','temp','°C'],['Потребление','watts','Вт'],['Лимит мощности','powerLimit','Вт'],['Ядро','mhz','МГц'],['Память','memoryMHz','МГц']])pair($('sensors'),label,num(a[key],unit));
 text('interval',points.length?clock(points[0].at):'Последние замеры');graph(points);
 showCores($('cores'),current.cores);
 text('cpu',num(current.cpu,'%'));text('ram',space(current.ram));text('disk',space(current.disk));
 if(current.last)text('route','Последний запуск · '+current.last.name+' · '+current.last.device+' · '+clock(current.last.at));
 if(quality!==current.quality)displayQuality(current.quality);
 window.dispatchEvent(new Event('mangoGPU'));
}
async function refresh(){
 if(busy||paused||document.hidden)return;
 busy=true;
 try{
  current=await api('sample');
  const prev=$('card').value;
  $('card').replaceChildren(...current.cards.map(g=>new Option(g.name,g.id)));
  $('card').hidden=current.cards.length<2;
  if(current.cards.some(g=>g.id===prev))$('card').value=prev;
  for(const g of current.cards){
   const tr=tracks.get(g.id)||[];
   if(tr.at(-1)?.at!==current.at)tr.push({at:current.at,load:g.load});
   tracks.set(g.id,tr.slice(-30))
  }
  render();if(current.error)error(Error(current.error))
 }catch(e){text('stamp','Нет связи');error(e)}finally{busy=false}
}
$('card').onchange=render;window.addEventListener('resize',render);
click('pause',async()=>{paused=!paused;text('pause',paused?'Продолжить':'Пауза');text('refresh',paused?'Пауза экрана':'Каждые 4 с');if(!paused){tracks.clear();await refresh()}});
function checks(data){
 diagnostics=data;$('checks').replaceChildren();
 for(const [key,name] of Object.entries({cuda:'CUDA',vulkan:'Vulkan',opengl:'OpenGL',llama:'llama.cpp'})){
  const r=data[key];pair($('checks'),name,r?.detail||'Не проверено',r?.ok)
 }
}
click('diagnose',async()=>{text('diagnose','Проверяю…');try{checks(await api('diagnose'));await models()}finally{text('diagnose','Проверить')}});
async function models(){
 const budget=Number($('budget').value),data=await api('models',{budget});
 if(budget!==Number($('budget').value))return;
 const list=$('models');list.replaceChildren();
 for(const m of data.models){
  const entry=create('div','');entry.className='entry';
  const route=!data.runtime.ok?'Нет движка':m.reason||m.route+' · ОЗУ ≈ '+space(m.need);
  entry.append(create('strong',(m.index===data.selected?'✓ ':'')+m.name),create('span',space(m.mib)+' · '+route));
  list.append(entry)
 }
 text('plan',data.models.length?'План для контекста 2 048 токенов с резервом для ОС. Настройки, проверка SHA-256 и сравнение — в Центре.':'Добавьте GGUF в GPU-Models и обновите библиотеку в Центре.')
}
$('budget').onchange=()=>models().catch(error);
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{
 try{const mode=b.dataset.mode;await api('quality',{quality:mode});displayQuality(mode)}catch(e){error(e)}
});
click('forma',async()=>{const r=await request('sync',{op:'dbdraft',app:'Forma'});window.open(r.path,'_blank','noopener,noreferrer')});
async function historyData(op='history',opts={}){
 try{
  const r=await api(op,opts);saved=r;
  text('account','Профиль '+r.id+' · '+r.history.length+' из 720 замеров. '+(r.on?'Запись включена, шаг от 10 с.':'Запись остановлена.')+' На этом ПК.');
  text('record',r.on?'Остановить запись':'Начать запись');
  $('last').replaceChildren();
  for(const t of r.tests.slice(0,2)){
   const e=create('div',clock(t.at)+' · '+num(t.data.ms,'мс')+' · '+t.data.renderer.slice(0,55));e.className='entry';$('last').append(e)
  }
  $('record').hidden=false;$('csv').disabled=!r.history.length
 }catch(e){
  saved=null;$('record').hidden=true;$('csv').disabled=true;$('last').replaceChildren();
  text('account','Войдите в Mango ID в Мастерской, затем нажмите «Обновить». '+e.message);
  if(op!=='history')throw e
 }
}
click('record',()=>historyData('record',{on:!saved.on}));click('reload',()=>historyData());
click('csv',async()=>{
 const r=await api('history');
 const fields=['name','load','used','total','free','temp','mhz','memoryMHz','watts','powerLimit'];
 const cell=v=>{let s=String(v??'');if(typeof v==='string'&&/^\s*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const lines=['UTC;GPU;%;VRAM MiB;Total MiB;Free MiB;C;MHz;Memory MHz;W;Power limit W'];
 for(const t of r.history)for(const g of t.data)lines.push([t.at,...fields.map(k=>g[k])].map(cell).join(';'));
 const a=create('a','');a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv'}));
 a.download='Mango-GPU.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),8000)
});
function tools(s){
 checks(s.diagnostics);$('forma').disabled=!s.editors.includes('Forma');
 if($('forma').disabled)text('forma','Откройте через Start-GPU из комплекта для ПК');
 for(const [id,tool] of [['task','task'],['disktool','disk']]){
  const b=$(id);b.disabled=!s.windows||!s.tools[tool];
  click(id,async()=>{
   if(!confirm('Открыть WinRust 0.8.7 — '+b.textContent+'? Файл без подписи издателя. Программа может запросить права администратора и сохранить свои настройки.'))return;
   await api('winrust',{tool,confirm:true})
  })
 }
 text('win',(s.tools.task&&s.tools.disk?'Контрольные суммы совпали. ':'Проверьте комплект WinRust. ')+(s.windows?'Перед запуском закройте ненужные программы.':'Для запуска нужна Windows x64.'))
}
async function start(){
 await Promise.all([api('setup').then(tools),refresh(),historyData(),models()]);
 setInterval(()=>{if(!document.hidden&&!paused){refresh();models().catch(error)}},4000);
 setInterval(()=>{if(saved&&!document.hidden&&!paused)historyData()},16000)
}
start().catch(error);


const gl=$('preview').getContext('webgl2',{powerPreference:'high-performance',antialias:false,preserveDrawingBuffer:true,alpha:false});
let renderer='',program;
function setupBench(){
 if(!gl)throw Error('WebGL 2 недоступен в этом браузере');
 const ext=gl.getExtension('WEBGL_debug_renderer_info');
 renderer=String(gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)).slice(0,240);
 const software=/swiftshader|llvmpipe|software|lavapipe|warp|basic render/i.test(renderer);
 text('renderer',(software?'Программный рендер · ':'Рендерер браузера · ')+renderer);
 const vs='#version 300 es\nvoid main(){vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,0.,1.);}';
 const fs='#version 300 es\nprecision highp float;uniform float phase;out vec4 color;void main(){'+
 'vec2 uv=(gl_FragCoord.xy-vec2(256.,144.))/144.;float s=0.;'+
 'for(int i=0;i<24;i++){float k=float(i);vec2 p=uv+vec2(0.04*k-0.5,sin(phase+k*.085+uv.x*2.)*.45);'+
 'float dist=abs(length(p)-.56-.06*cos(atan(p.y,p.x)*4.+k*.1));s+=.0024/(.003+dist);}'+
 'vec3 c=mix(vec3(.05,.20,.18),mix(vec3(.34,.9,.69),vec3(1.,.65,.24),smoothstep(-.5,.55,uv.x)),clamp(s,0.,1.));color=vec4(c,1.);}';
 program=gl.createProgram();
 for(const [kind,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const shader=gl.createShader(kind);gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('Не удалось собрать шейдер');
  gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Ошибка программы WebGL');
 gl.useProgram(program);
 const phase=gl.getUniformLocation(program,'phase'),pixel=new Uint8Array(4);
 return i=>{
  if(gl.isContextLost())throw Error('Контекст рендера потерян. Откройте вкладку заново.');
  gl.uniform1f(phase,i/15);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.readPixels(256,144,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  if(gl.getError()!==gl.NO_ERROR||pixel[1]===0)throw Error('Проверка результата рендера не прошла')
 }
}
try{
 const draw=setupBench();draw(0);
 click('bench',async()=>{
  text('bench','Тест…');text('rate','Замер');const durations=[];const startTime=performance.now();
  try{
   for(let i=0;i<48;i++){
    if(document.hidden)throw Error('Тест прерван при скрытии вкладки');
    await new Promise(r=>setTimeout(r,5));
    const t=performance.now();draw(i+1);durations.push(performance.now()-t);
    text('result',(i+1)+' из 48');
    if(performance.now()-startTime>6500)break
   }
   if(durations.length<3)throw Error('Слишком мало кадров для замера');
   const ms=Math.max(.1,Math.round(durations.reduce((a,b)=>a+b,0)/durations.length*10)/10);
   text('rate',num(ms,'мс'));text('result','На проход · '+durations.length+' замеров');
   text('score','Среднее время отрисовки с чтением пикселя. Результат зависит от браузера и выбранного им адаптера.');
   if(saved)await historyData('test',{result:{ms,frames:durations.length,renderer}})
  }finally{text('bench','Запустить')}
 })
}catch(e){$('bench').disabled=true;text('rate','Нет теста');text('result',e.message)}

