import {scene,settings,Pool,Adaptive,DT,integrate} from './physics-kernel.js';
import {Compute} from './physics-webgl.js';
import {viewport,stl} from './physics-view.js';

const $=id=>document.getElementById(id);
const put=(id,value)=>{$(id).textContent=value;};
const embedded=parent!==window;
const notify=(action,data={})=>parent.postMessage({action,...data},location.origin);
const count=Math.max(1,Math.min(8,navigator.hardwareConcurrency||2));
const number=(n,digits=2)=>n.toLocaleString('ru',{maximumFractionDigits:digits});
const draw=viewport($('scene')), adaptive=new Adaptive();
let simulation=scene('cloth',2), clock=0, debt=0, last=0, frames=0, cost=0, steps=0, elapsed=0;
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
let pool, compute, running=null, active=null, revision=0, rows=[];
function error(message='') {
  $('error').hidden=!message;put('error',message);
}
function glFailure(e) {
  compute=null; $('gl').disabled=true;
  $('engine').value='cpu';
  put('renderer','WebGL недоступен. Работает CPU. '+e.message);
}
try {
  compute=new Compute();
  put('gl',compute.label);
  put('renderer',compute.label+' · '+compute.name);
} catch (e) { glFailure(e); }
for (let i=1;i<=count;i++) $('threads').add(new Option(String(i),String(i)));
$('threads').value=String(Math.min(4,count));
function threads(){return Number($('threads').value);}
function resume() {
  put('pause',paused?'Продолжить':'Пауза');
  $('threads').disabled=!!running || $('engine').value==='gl';
  put('live',running?'Тестирование':paused?'Пауза':$('engine').value==='gl'?compute.label:'CPU · ×'+threads());
  last=debt=frames=cost=steps=elapsed=0;
  adaptive.reset();
}
function level() {return $('level').value==='auto'?simulation.level:Number($('level').value);}
function rebuild(kind,quality,carry) {
  simulation=scene(kind,quality,carry?simulation:null);
  if (!carry) clock=0;
  for(const k of ['particles','cloth']) $(k).setAttribute('aria-pressed',String(k===kind));
  put('size',simulation.cloth?simulation.w+' × '+simulation.h:number(simulation.w*simulation.h));
  draw(simulation);
}
function restart(kind=simulation.kind,carry=false) {
  revision++; resume(); error();
  rebuild(kind,level(),carry);
  put('fps','—');put('ms','—');
}
for (const k of ['particles','cloth']) $(k).onclick=()=>restart(k);
$('reset').onclick=()=>restart();
$('level').onchange=()=>restart(simulation.kind,true);
$('engine').onchange=$('threads').onchange=()=>{
  revision++;pool?.close();pool=null;resume();error();
  put('fps','—');put('ms','—');
};
$('wind').oninput=()=>put('force',$('wind').value+' / 8');
$('pause').onclick=()=>{revision++;paused=!paused; resume();};
function snapshot(){return stl(simulation);}
function download(name,data,mime) {
  const href=URL.createObjectURL(new Blob([data],{type:mime}));
  const a=document.createElement('a');a.href=href;a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
$('save').onclick=()=>download('Mango-'+simulation.kind+'.stl',snapshot(),'model/stl');
$('back').hidden=embedded;
$('close').hidden=$('send').hidden=!embedded;
$('close').onclick=()=>notify('closePhysics');
$('send').onclick=()=>notify('importPhysics',{mesh:snapshot()});
if (embedded) put('tip','Перенос в Forma требует подтверждения. Ткань экспортируется как открытая поверхность.');

async function advance(now) {
  if (running || document.hidden) return;
  if (paused) {draw(simulation);return;}
  const interval=last?Math.min(100,now-last):1000/60;
  last=now;
  debt=Math.min(4*DT,debt+interval/1000);
  const ticket=revision,s=simulation;
  const start=performance.now();
  while (debt>=DT) {
    const params=settings(s,clock,Number($('wind').value));
    let next;
    if ($('engine').value==='gl') {
      try { next=compute.step(s.state,params); }
      catch(e) {glFailure(e);resume();return;}
    } else {
      pool??=new Pool(threads());
      next=await pool.step(s.state,params);
    }
    if (ticket!==revision || running) return;
    s.state=next; debt-=DT; clock+=DT; steps++;
  }
  cost+=performance.now()-start;
  draw(s);
  if ($('level').value==='auto') {
    const quality=adaptive.update(s.level,performance.now()-start,interval);
    if (quality!==s.level) rebuild(s.kind,quality,true);
  }
  frames++; elapsed+=interval;
  if (elapsed>=550) {
    put('fps',number(frames*1000/elapsed,0)+' FPS');
    put('ms',steps?number(cost/steps)+' мс':'—');
    frames=elapsed=steps=cost=0;
  }
}
async function frame(now) {
  const id=revision;
  try {active=advance(now);await active;}
  catch(e) {
    if (id===revision) {paused=true;pool?.close();pool=null;resume();error(e.message);}
  } finally {active=null;requestAnimationFrame(frame);}
}
function renderResults() {
  $('results').replaceChildren();
  for(const kind of ['cloth','particles']) {
    const records=rows.filter(r=>r.kind===kind);
    if (!records.length) continue;
    const section=document.createElement('div');section.className='result';
    const title=document.createElement('strong');title.textContent=kind==='cloth'?'Ткань · 41 × 26':'Частицы · 8 192';
    section.append(title);
    const max=Math.max(...records.map(r=>r.time||0),0.001);
    for(const r of records) {
      const row=document.createElement('div');row.className='line';
      const score=document.createElement('b');score.textContent=r.reason||number(r.time,3)+' мс';
      row.append(r.name,score);section.append(row);
      if (!r.reason) {
        const bar=document.createElement('meter');bar.max=max;bar.value=r.time;
        bar.setAttribute('aria-label',r.name+' · мс'); if(r.backend==='gl') bar.className='other';
        section.append(bar);
      }
    }
    $('results').append(section);
  }
  $('csv').hidden=!rows.length;
}
$('csv').onclick=()=>{
  const records=rows.map(r=>[r.kind,r.name,r.time??'',r.diff??'',r.reason||'OK']);
  download('Mango-physics.csv','\ufeffscene;backend;ms_per_step;max_error;status\r\n'+records.map(a=>a.join(';')).join('\r\n'),'text/csv;charset=utf-8');
};
const tick=()=>new Promise(ok=>setTimeout(ok,0));
function check(job) {
  if (job.cancel || document.hidden) throw Error('Тест остановлен');
}
async function measure(job,kind,backend,n,ref) {
  const s=scene(kind,2);
  const params=i=>settings(s,i*DT,4);
  const worker=backend==='cpu'?new Pool(n):null;
  const step=(state,i)=>worker?worker.step(state,params(i)):compute.step(state,params(i));
  try {
    for (let i=0;i<2;i++) {check(job);s.state=await step(s.state,i);}
    const series=[];
    for(let j=0;j<4;j++) {
      await tick(); check(job);
      const start=performance.now();
      for(let i=0;i<6;i++) {check(job);s.state=await step(s.state,2+j*6+i);}
      series.push((performance.now()-start)/6);
    }
    series.sort((a,b)=>a-b);
    let diff=0;
    for (let i=0;i<ref.length;i++) diff=Math.max(diff,Math.abs(ref[i]-s.state[i]));
    if (!Number.isFinite(diff)||diff>0.002) return {diff,reason:'Расхождение результата'};
    return {time:(series[1]+series[2])/2,diff};
  } finally {worker?.close();}
}
$('run').onclick=async()=>{
  if (running) {running.cancel=true;return;}
  const job=running={cancel:false};
  revision++;error();resume();
  const controls=document.querySelectorAll('.controls button,.controls select,.controls input,.tabs button');
  controls.forEach(el=>el.disabled=true);
  put('run','Остановить');rows=[];renderResults();
  try {
    await active?.catch(()=>{});pool?.close();pool=null;
    const lanes=threads()===1?Math.min(4,count):threads();
    const devices=[['cpu',1,'CPU ×1']];
    if (lanes>1) devices.push(['cpu',lanes,'CPU ×'+lanes]);
    if (compute) devices.push(['gl',0,compute.label]);
    for (const kind of ['cloth','particles']) {
      const ref=scene(kind,2);
      for(let i=0;i<26;i++) ref.state=integrate(ref.state,settings(ref,i*DT,4));
      for (const [backend,n,name] of devices) {
        check(job);put('progress',(ref.cloth?'Ткань':'Частицы')+' · '+name+'…');
        await tick();
        let result;
        try { result=await measure(job,kind,backend,n,ref.state); }
        catch(e) {
          check(job); result={reason:'Ошибка расчёта'};
          if (backend==='gl') glFailure(e); else error(e.message);
        }
        check(job); rows.push({kind,backend,name,...result}); renderResults();
      }
    }
    const ok=rows.filter(r=>!r.reason).length;
    put('progress','Проверено '+ok+' из '+rows.length+' замеров. Время указано за один шаг.');
  } catch(e) {put('progress',e.message);}
  finally {
    running=null;controls.forEach(el=>el.disabled=false);put('run','Запустить тест');resume();
  }
};

let sampling=false;
async function monitor() {
  if (document.hidden||sampling) return;
  if (embedded) {notify('physicsCores');return;}
  sampling=true;
  try {
    const r=await fetch('/api/gpu',{method:'POST',headers:{'X-Workshop':sessionStorage.workshop||''},body:JSON.stringify({op:'cores'}),signal:AbortSignal.timeout(4000)});
    if (!r.ok) throw Error();
    showCores($('cores'),(await r.json()).cores);
  } catch {put('cores','Для просмотра загрузки откройте стенд через GPU Center.');}
  finally {sampling=false;}
}
if (embedded) addEventListener('message',e=>{
  if (e.source===parent && e.origin===location.origin && e.data?.action==='cores') showCores($('cores'),e.data.cores);
});
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && running) running.cancel=true;
  if (!document.hidden) {resume();monitor();}
});
addEventListener('pagehide',()=>{revision++;pool?.close();pool=null;if(running)running.cancel=true;});
restart();requestAnimationFrame(frame);monitor();setInterval(monitor,1250);
