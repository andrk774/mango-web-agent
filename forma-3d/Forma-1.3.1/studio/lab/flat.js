import * as T from 'three';
import {instrument} from './bench.js';
import {installCheck} from './check.js';
import html from './lab.html';
import css from './lab.css';
import extras from './extras.html';
function download(data,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function startFlat(){
 const host=document.createElement('div');host.id='robotLab';document.body.replaceChildren(host);
 const root=host.attachShadow({mode:'open'}),$=id=>root.getElementById(id);
 const template=document.createElement('template');template.innerHTML=html;
 const ui=template.content.querySelector('#benchUI').content;
 root.innerHTML='<style>'+css+'</style><header><strong>Forma 3D</strong><b>Стенд ×5 · 2D</b><button id="open">Открыть</button><button id="save">Сохранить</button><input id="json" type="file" hidden accept=".json"></header>'+
 '<div id="flatGrid"><section id="flatScene"><canvas width="920" height="620" id="flatCanvas"></canvas><div id="flatNote" role="status">Плоский режим · для конструктора и KiCad нужен WebGL 2</div></section></div>'+extras;
 $('flatGrid').prepend(ui.querySelector('#benchLeft'));$('flatGrid').append(ui.querySelector('#benchRight'));$('flatScene').append(ui.querySelector('#transport'));
 $('toEdit').nextElementSibling.remove();$('toEdit').hidden=true;
 const close=document.createElement('button');close.textContent='×';close.ariaLabel='Закрыть';close.onclick=()=>$('experiment').close();$('experiment').querySelector('h2').append(close);
 const ctx=$('flatCanvas').getContext('2d'),scene=new T.Scene();
 function draw(){
  ctx.clearRect(0,0,920,620);ctx.save();
  ctx.strokeStyle='#dbE4e7';ctx.lineWidth=1;
  for(let i=0;i<920;i+=30){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,620);ctx.stroke()}
  for(let i=0;i<620;i+=30){ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(920,i);ctx.stroke()}
  ctx.translate(460,548);ctx.scale(1.8,-1.8);
  for(const m of scene.children){
   if(!m.visible)continue;
   const p=m.userData.part;if(!p)continue;
   const [w,h]=p.dims;
   ctx.save();ctx.translate(m.position.x,m.position.y);ctx.rotate(m.rotation.z);ctx.fillStyle=p.color;
   if(p.type==='ball'||p.type==='joint'){ctx.beginPath();ctx.arc(0,0,w/2,0,2*Math.PI);ctx.fill()}
   else ctx.fillRect(-w/2,-h/2,w,h);
   ctx.restore()
  }
  ctx.restore();
  ctx.save();ctx.translate(786,112);ctx.fillStyle='#263849';ctx.beginPath();ctx.arc(0,0,76,0,2*Math.PI);ctx.fill();
  const stripe=scene.children.find(m=>m.userData.part?.role?.startsWith('M05-05 · Метка'));
  for(const m of scene.children){
   if(!m.visible||m!==stripe&&!m.material.transparent)continue;
   ctx.save();ctx.rotate(-m.rotation.y);ctx.globalAlpha=m===stripe?1:.16;ctx.fillStyle='#ffae68';ctx.fillRect(14,-7,56,14);ctx.restore()
  }
  ctx.restore();
  ctx.font='600 21px system-ui';ctx.fillStyle='#566679';ctx.textAlign='center';ctx.fillText('Вид сверху',786,219);
  ctx.textAlign='left';ctx.fillText('Вид спереди',30,45);
 }
 const bench=instrument($,scene,p=>{const m=new T.Mesh(p.geo,new T.MeshBasicMaterial({color:p.color}));m.userData.part=p;m.position.fromArray(p.pos);scene.add(m);return m},()=>{},download,draw);
 installCheck($,root,bench,download,'2D');
 $('save').onclick=()=>bench.save();$('open').onclick=()=>$('json').click();
 $('json').onchange=async e=>{
  try{const f=e.target.files[0];e.target.value='';if(!f)return;
   if(f.size>180*1024**2)throw Error('Файл больше 180 МиБ.');
   bench.load(await f.text());$('flatNote').textContent='Открыт проект M05'
  }catch(err){$('flatNote').textContent='Откройте файл стенда M05 · '+err.message}
 };
 bench.open();
 let last=performance.now();
 function frame(now){if(!document.hidden)bench.tick(Math.max(0,Math.min(.05,(now-last)/1000)));last=now;requestAnimationFrame(frame)}
 requestAnimationFrame(frame)
}
