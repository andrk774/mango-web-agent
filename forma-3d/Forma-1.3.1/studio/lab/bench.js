// Original desktop demonstrator. Millimetres, degrees. No aircraft or flight controller model.
import * as T from 'three';
import {V,box,cyl,entry,palette as C,primitive} from './geometry.js';
import {pendulum} from './maths.js';
import {plot,fitting} from './experiment.js';
import {importFile,size} from './geometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {clone,save as serialize,load as deserialize} from './project.js';
const angle=Math.PI/180;
import {defaults,ranges,span,turn,phase as rotation,readState,csvLabel,savedName} from './bench-state.js';
export {defaults};
export function assemble(n,length,slots){
 const parts=[],arms=[],rotor=[],pendulum=[];
 function add(type,name,geo,pos,color,parent=-1,hinge,axis='Y'){
  const p=entry(type,name,pos,color,geo);p.role='M05-'+name+'-'+parts.filter(x=>x.name===name).length;p.parent=parent;p.anchor=parent<0;
  if(parent>=0)p.joint='lock';
  if(hinge){p.joint='hinge';p.pivot=hinge;p.axis=axis}
  return parts.push(p)-1
 }
 const base=add('plate','01 · Стол',box(270,13,152),[0,6.5,0],C.ink);
 for(let i=0;i<n;i++){
  const j=add('plate','01 · Кассета '+(i+1),box(76,7,128),[(i-(n-1)/2)*84,16.5,0],C.iron,base);
  const p=parts[j];p.role='slot'+i;
  if(slots[i])parts[j]={...slots[i],role:p.role,parent:0,joint:'lock',anchor:false,hidden:false,pos:p.pos,rot:[0,0,0]}
 }
 add('base','01 · Опора',cyl(44,16),[0,28,-29],C.amber,base);
 add('beam','01 · Стойка',box(38,158,35),[0,115,-29],C.ivory,base);
 for(const side of [-1,1]){
  add('beam','01 · Рейка',box(6,148,37),[side*15,113,-29],C.iron,base)
 }
 add('cube','01 · Траверса',box(108,33,100),[0,187,0],C.ink,base);
 add('pcb','01 · Индикатор',box(29,5,3),[0,189,51],C.teal,base);
 for(const side of [-1,1]){
  const pivot=[side*47,185,0];
  const a=add('joint','02 · Поворотная ось',cyl(17,51).rotateX(Math.PI/2),[side*47,185,48],C.amber,base,[side*47,185,48],'Z');
  const ids=[a];
  ids.push(add('beam','02 · Консоль',box(length,23,22),[side*(47+length/2),185,48],C.amber,a));
  ids.push(add('plate','02 · Вставка',box(length*.54,6,3),[side*(47+length/2),185,60],C.ink,a));
  for(const [x,r,len,col] of [[47,12,5,C.iron],[47,7,8,C.ink],[46+length,16,30,C.ink],[46+length,10,33,C.ivory],[46+length,5,35,C.amber]]){
   ids.push(add('joint','02 · Крышка',cyl(r,len).rotateX(Math.PI/2),[side*x,185,x===47?74:48],col,a))
  }
  parts[ids[1]].role='arm'+side;parts[a].role='axis'+side;arms.push({side,pivot,ids})
 }
 add('motor','03 · Узел диска',cyl(32,24),[0,215,0],C.iron,base);
 add('shaft','03 · Шпиндель',cyl(10,17),[0,235,0],C.ink,base);
 const rot=add('base','03 · Диск',cyl(84,7,96),[0,247,0],C.ink,base,[0,247,0]);rotor.push(rot);
 rotor.push(add('base','03 · Колпачок',cyl(17,10),[0,255,0],C.amber,rot));
 const mount=add('joint','04 · Ось подвеса',cyl(9,26).rotateX(Math.PI/2),[0,164,49],C.iron,base);
 const pivot=[0,164,55];
 const rod=add('shaft','04 · Подвес',cyl(2.5,83),[0,122.5,55],C.ink,mount,pivot,'Z');
 pendulum.push(rod,add('ball','04 · Груз',new T.SphereGeometry(15,32,24),[0,81,55],C.teal,rod));
 const stripe=add('plate','05 · Метка кадра',box(57,1.5,12),[50,251.3,0],C.ivory,rot);rotor.push(stripe);
 rotor.push(add('bolt','05 · Указатель',cyl(6,2),[-68,251.6,0],C.amber,rot));
 return {parts,rotor,pendulum,arms,stripe,pivot}
}
export function instrument($,scene,makeMesh,save,download,update){
 let cfg,meshes=[],ghosts=[],values=defaults.slice(),t=0,running=false,moving=true,reference;
 let refTime=null,refDamping=null,generation=0,refLength=105,length=105,slots=[null,null,null],scenarios=[],damping=.33,trace,traceKey;
 const exposures=()=>['exA','exB'].map(k=>Math.min(90,Math.max(1,+$(k).value||1)));
 const setExposures=([a,b])=>{$('exA').value=a;$('exB').value=b};
 const setMsg=x=>$('experimentMsg').textContent=x;
 function refreshExperiments(){
  $('damping').value=damping;
  const selected=$('slot').selectedIndex;
  $('slot').replaceChildren(...Array.from({length:values[0]},(_,i)=>new Option('Кассета '+(i+1),i)));
  $('slot').selectedIndex=Math.max(0,Math.min(values[0]-1,selected));
  $('cases').replaceChildren();
  for(const [idx,c] of scenarios.entries()){
   const row=document.createElement('div'),b=document.createElement('button'),del=document.createElement('button');
   row.className='row';b.textContent=c.name+' · '+span(c.values,c.length).toFixed(1)+' мм · '+(c.values[2]*c.values[4]*.36).toFixed(1)+'°';b.title=b.textContent;
   b.onclick=()=>{values=c.values.slice();length=c.length;damping=c.damping;t=c.t;setExposures(c.exposures);moving=false;controls();build();refreshExperiments()};
   del.textContent='×';del.onclick=()=>{scenarios.splice(idx,1);refreshExperiments()};row.append(b,del);$('cases').append(row)
  }
  plot($,trace,values[2],t)
 }
 $('experiments').onclick=()=>{moving=false;pose();refreshExperiments();$('experiment').showModal()};
 for(const id of ['exA','exB']){
  $(id).oninput=()=>plot($,trace,values[2],t);
  $(id).onchange=()=>{setExposures(exposures());plot($,trace,values[2],t)}
 }
 $('damping').onchange=()=>{damping=Math.max(0,Math.min(2,+$('damping').value||0));pose();refreshExperiments()};
 $('remember').onclick=()=>{
  if(scenarios.length>=20)return setMsg('Лимит 20 вариантов');
  const name=$('caseName').value.trim()||'Вариант '+(scenarios.length+1);
  try{savedName(name,scenarios)}catch(e){return setMsg(e.message)}
  scenarios.push({name,length,values:values.slice(),damping,t,exposures:exposures()});$('caseName').value='';setMsg('');refreshExperiments()
 };
 $('swap').onclick=()=>$('replacePart').click();
 $('unswap').onclick=()=>{slots[+$('slot').value]=null;build();setMsg('Восстановлена штатная кассета.')};
 function fitSlot(p){
  const k=Math.min(...[76,7,128].map((n,i)=>n/p.dims[i]));
  if(!(k>0&&Number.isFinite(k))||p.dims.some(x=>x<=0))throw Error('Кассета должна быть объёмной.');
  const out=clone([p])[0];out.dims=out.dims.map(x=>x*k);out.parent=-1;out.joint='free';out.role='';out.uid='';return [out,k]
 }
 $('replacePart').onchange=async e=>{
  try{
   const f=e.target.files[0];e.target.value='';if(!f)return;
   const loadId=++generation,slot=+$('slot').value;
   const parts=await importFile(f);
   if(loadId!==generation||!$('experiment').open||slot!==+$('slot').value)throw Error('Стенд изменился. Выберите файл повторно.');
   const gs=parts.map(p=>{const g=p.geo.index?p.geo.toNonIndexed():p.geo.clone();for(const name in g.attributes)if(!['normal','position'].includes(name))g.deleteAttribute(name);return g.translate(...p.pos)});
   const g=mergeGeometries(gs).center();if(g.attributes.position.count>750000)throw Error('До 250 тысяч треугольников на кассету.');
   const [o,k]=fitSlot(entry('mesh',f.name.slice(0,65),[0,0,0],C.teal,g));slots[slot]=o;build();
   $('slot').dispatchEvent(new Event('change',{bubbles:true}));setMsg('Масштаб × '+k.toPrecision(5)+' · '+o.dims.map(x=>x.toFixed(2)).join(' × ')+' мм')
  }catch(err){setMsg(err.message)}
 };
 $('series').onclick=()=>download('\ufeffСекунды;Угол нелинейный;Угол малого отклонения;Энергия Дж на кг\\n'.replace('\\n','\n')+trace.map(s=>[s.t,s.angle,s.linear,s.energy].join(';')).join('\n'),'M05-time.csv');
 fitting($,()=>trace,download);
 function build(){
  clear();
  cfg=assemble(values[0],length,slots);meshes=cfg.parts.map(p=>{
   const m=makeMesh(p),s=size(p.geo);m.scale.set(...p.dims.map((d,i)=>s.getComponent(i)?d/s.getComponent(i):1));return m
  });
  ghosts=Array.from({length:7},(_,i)=>{
   const mesh=new T.Mesh(meshes[cfg.stripe].geometry,new T.MeshBasicMaterial({color:0xffefdb,transparent:true,opacity:.2,depthWrite:false}));
   scene.add(mesh);return mesh
  });
  pose()
 }
 function clear(){
  generation++;
  for(const m of [...meshes,...ghosts]){scene.remove(m);m.material.dispose();m.geometry.dispose()}
  meshes=[];ghosts=[]
 }
 function pose(){
  if(!meshes.length)return;
  const [sections,fold,hz,a,exposure]=values;
  const transform=(id,degrees,k,pivot,m=meshes[id])=>{
   m.rotation.set(0,0,0);m.rotation[k]=degrees*angle;
   const p=V(...pivot);m.position.fromArray(cfg.parts[id].pos).sub(p).applyEuler(m.rotation).add(p)
  };
  for(const arm of cfg.arms)for(const i of arm.ids)transform(i,-arm.side*fold,'z',arm.pivot);
  const phase=rotation(hz,t);
  for(const i of cfg.rotor)transform(i,phase,'y',[0,0,0]);
  if(traceKey!==a+':'+damping){trace=pendulum(a,damping);traceKey=a+':'+damping}const swing=trace[Math.round(t*240)].angle;
  for(const i of cfg.pendulum)transform(i,swing,'z',cfg.pivot);
  const arc=turn(hz,exposure);
  ghosts.forEach((m,i)=>{m.visible=arc>1;transform(cfg.stripe,phase-arc*(i+1)/7,'y',[0,0,0],m)});
  $('meter').textContent='Подвес '+swing.toFixed(1)+'°   ·   Кадр '+t.toFixed(2)+' с';
  $('arc').textContent=arc.toFixed(1)+'°';
  $('span').textContent=Math.round(span(values,length))+' мм';
  $('benchCount').textContent=meshes.length+' дет.';
  $('benchTime').value=t;$('runBench').textContent=moving?'Ⅱ Пауза':'▶ Пуск';
  $('difference').textContent=reference?'Изменение к замеру A\nРазмах '+(span(values,length)-span(reference,refLength)).toFixed(1)+' мм\nУгол за кадр '+(arc-reference[2]*.36*reference[4]).toFixed(1)+'°':'Сохраните замер A и измените параметры для сравнения.';
  update()
 }
 function controls(){
  $('sliders').replaceChildren();
  ranges.forEach(([name,label,min,max,step,unit,hint],i)=>{
   const el=document.createElement('label'),b=document.createElement('b'),caption=document.createElement('div'),v=document.createElement('input');
   b.textContent='0'+(i+1)+'   '+name;el.title=hint;v.type='range';v.min=min;v.max=max;v.step=step;v.value=values[i];v.id='factor'+i;
   const write=()=>caption.textContent=label+' · '+values[i]+unit;write();v.oninput=()=>{values[i]=+v.value;write();if(!i)build();else pose()};
   el.append(b,caption,v);$('sliders').append(el)
  })
 }
 $('runBench').onclick=()=>{if(t>=8)t=0;moving=!moving;pose()};
 $('rewind').onclick=()=>{t=0;moving=false;pose()};
 $('benchTime').oninput=e=>{t=+e.target.value;moving=false;pose()};
 $('pin').onclick=()=>{reference=values.slice();refLength=length;refTime=t;refDamping=damping;pose()};
 $('restore').onclick=()=>{values=defaults.slice();length=105;damping=.33;reference=null;refLength=105;refTime=refDamping=null;setExposures([5,65]);slots=[null,null,null];t=0;moving=false;controls();build()};
 $('record').onclick=()=>{
  const rows=['Вариант;Секции;Сгиб (град);Обороты в секунду;Начальный угол;Выдержка (мс);Расчёт размаха (мм);Расчёт поворота (град);Длина (мм);Затухание (1/с);Время (с)'];
  for(const [id,v,l,d,time] of [['A',reference,refLength,refDamping??'',refTime??''],['B',values,length,damping,t],...scenarios.map(c=>[c.name,c.values,c.length,c.damping,c.t])])if(v)rows.push([csvLabel(id),...v,span(v,l).toFixed(2),(v[2]*.36*v[4]).toFixed(2),l,d,time].join(';'));
  download('\ufeff'+rows.join('\r\n'),'Mango-5.csv')
 };
 $('toEdit').onclick=()=>{
  const next=clone(cfg.parts);
  for(const p of next)if(p.role.startsWith('arm'))p.sourceFold=values[1];
  meshes.forEach((m,i)=>{next[i].pos=m.position.toArray();next[i].rot=m.rotation.toArray().slice(0,3).map(x=>x/angle)});
  save(next)
 };
 return {
  snapshot(){return JSON.stringify({format:'MangoBench1',values,reference,refLength,refTime,refDamping,t,damping,length,exposures:exposures(),scenarios,slots:slots.map(p=>p?serialize([p]):null)})},
  save(){download(this.snapshot(),'M05.lab.json')},
  link(parts,i){
   const chosen=parts[i],arm=chosen?.role?.startsWith('arm')?chosen:parts.find(p=>p.role==='arm1'&&p.parent===i||p.role==='arm-1'&&p.parent===i)||parts.find(p=>p.role==='arm1');
   if(!arm)throw Error('Сначала передайте M05 в конструктор.');
   const axis=parts[arm.parent],side=arm.role==='arm1'?1:-1;
   if(!axis?.role?.startsWith('axis'))throw Error('Восстановите связь консоли с осью.');
   // Both angles are stored in world coordinates. Count the initial fold just once.
   const len=arm.dims[0],a=-arm.rot[2]*side,b=-axis.rot[2]*side;
   const deg=Math.abs(a-b)<1e-6?a:arm.sourceFold==null?a:a+b-arm.sourceFold;
   if(len<50||len>175||deg<-.001||deg>85.001)throw Error('Длина по X от 50 до 175 мм, угол сгиба от 0° до 85°.');
   const next=slots.slice();
   for(const p of parts)if(/^slot[0-2]$/.test(p.role)&&p.type==='mesh')next[+p.role[4]]=fitSlot(p)[0];
   slots=next;length=len;values[1]=Math.min(85,Math.max(0,Math.round(deg)));moving=false
  },
  load(text){
   const x=readState(JSON.parse(text));
   const decoded=x.slots.map(v=>{
    if(v===null)return null;
    const list=deserialize(v);
    if(list.length!==1||list[0].type!=='mesh'||(list[0].geo.index?.count??list[0].geo.attributes.position.count)>750000)
     throw Error('Неверная сетка кассеты.');
    return fitSlot(list[0])[0]
   });
   slots=decoded;scenarios=x.scenarios;damping=x.damping;length=x.length;refLength=x.refLength;refTime=x.refTime;refDamping=x.refDamping;
   setExposures(x.exposures);values=x.values;reference=x.reference;t=x.t;moving=false;controls();if(running)build()
  },
  pause(){moving=false;pose()},
  open(){running=true;controls();build()},close(){running=false;clear()},tick(dt){
  if(running&&moving){t=Math.min(8,t+dt);if(t>=8)moving=false;pose()}
 },get meshes(){return meshes}}
}
