import * as T from 'three';
import {V,size} from './geometry.js';
export const stringifyCSV=r=>'\ufeff'+r.map(row=>row.map(s=>'"'+String(s).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(';')).join('\r\n');
function parseCSV(s){
 const sep=(s.split(/\r?\n/)[0].includes(';')?';':',');
 let row=[],v='',q=false,table=[];
 for(let i=0;i<s.length;i++){
  const c=s[i];if(c==='"'){if(q&&s[i+1]==='"'){v+='"';i++}else q=!q}
  else if(!q&&(c===sep||c==='\n')){row.push(v.trim());v='';if(c==='\n'){if(row.some(Boolean))table.push(row);row=[]}}
  else v+=c
 }
 if(q)throw Error('Проверьте кавычки CSV.');
 return table
}
export function purchase(s){
 const [head,...rows]=parseCSV(s.trim()+'\n'),groups=new Map(),ids=new Set();
 if(!head?.includes('id')||!rows.length)throw Error('Загрузите CSV по образцу.');
 const items=rows.map((r,i)=>{
  const bad=field=>{throw Error('Строка '+(i+2)+' · '+field)};
  if(r.length!==head.length)bad('длина строки');
  const o=Object.fromEntries(head.map((k,j)=>[k,r[j]]));
  const {id,category,qty,currency,date,price,included_in,status}=o;
  if(!id||ids.has(id))bad('id');ids.add(id);
  if(!category||!/^[A-Z]{3}$/.test(currency))bad('category / currency');
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)bad('date');
  if(!/^[1-9]\d*$/.test(qty)||!Number.isSafeInteger(+qty))bad('qty');
  if(price!==''&&!/^\d+([.,]\d{1,2})?$/.test(price))bad('price');
  if(status&&status!=='quote'||included_in&&(price||status)||status==='quote'&&price)bad('status / included_in / price');
  const money=Math.round(Number(price.replace(',','.'))*100)*Number(qty);
  const label=included_in?'included':status==='quote'?'quote':price===''?'missing':money===0?'zero':'priced';
  const key=category+' · '+date+' · '+currency;
  if(!groups.has(key))groups.set(key,{n:0,count:0,sum:0,included:0,quote:0,missing:0,zero:0,priced:0});
  const g=groups.get(key);g.n++;g[label]++;
  if(['priced','zero'].includes(label)){g.count++;g.sum+=money;if(!Number.isSafeInteger(g.sum))bad('слишком большая сумма')}
  return {...o,label}
 });
 const byId=new Map(items.map(x=>[x.id,x]));
 for(const row of items){
  let p=row;const seen=new Set();
  while(p.included_in){if(seen.has(p.id)||!byId.has(p.included_in))throw Error('Не найден комплект или цикл · '+row.id);seen.add(p.id);p=byId.get(p.included_in)}
 }
 return {items,text:Array.from(groups,([k,g])=>k+' · '+(g.sum/100).toFixed(2)+' · цен '+g.count+'/'+g.n+' · без цены '+g.missing+' · нулевых '+g.zero+' · в комплекте '+g.included+' · по запросу '+g.quote).join('\n')}
}
export function identity(parts){
 const used=new Set();
 for(const p of parts){
  if(!p.uid||used.has(p.uid)){
   const a=p.geo.attributes.position.array;let hash=2166136261;
   for(let i=0;i<a.length;i++)hash=Math.imul(hash^Math.round(a[i]*10000),16777619);
   const base=p.role||('p-'+(hash>>>0).toString(36)+'-'+p.pos.map(v=>Math.round(v*1000)).join('_'));p.uid=base;
   if(used.has(base))p.uid=base+'-'+p.pos.map(v=>Math.round(v*10)).join('_');
   let n=2;const seed=p.uid;while(used.has(p.uid))p.uid=seed+'-'+n++
  }
  used.add(p.uid)
 }
}
export function sequence(parts){
 const depth=p=>p.parent<0?0:1+depth(parts[p.parent]);
 return parts.map((_,i)=>i).sort((i,j)=>depth(parts[j])-depth(parts[i])||i-j)
}
export function checkOrder(parts,order){
 return !!parts.length&&order.length===parts.length&&new Set(order).size===parts.length&&order.every((n,i)=>Number.isInteger(n)&&parts[n]&&(parts[n].parent<0||order.indexOf(parts[n].parent)>i))
}
export function collider(scene){
 const group=new T.Group();scene.add(group);
 let shown=false;
 function clear(){
  for(const m of group.children){m.geometry.dispose();m.material.dispose()}group.clear()
 }
 function refresh(parts){
  clear();if(!shown)return;
  parts.forEach(p=>{
   const d=p.dims,g=p.type==='ball'&&new Set(d).size===1?new T.SphereGeometry(d[0]/2,12,9):new T.BoxGeometry(...d.map(x=>Math.max(x,.1)));
   const o=new T.LineSegments(new T.EdgesGeometry(g),new T.LineBasicMaterial({color:0x078f94,depthTest:false,transparent:true,opacity:.8}));g.dispose();o.renderOrder=7;group.add(o)
  })
 }
 return {refresh,toggle(parts){shown=!shown;refresh(parts);return shown},sync(meshes,visible){
  group.visible=visible&&shown;if(!group.visible)return;
  group.children.forEach((o,i)=>{o.position.copy(meshes[i].position);o.quaternion.copy(meshes[i].quaternion);o.visible=meshes[i].visible})
 }}
}
export function measurement(scene,$){
 let active=false,start,marker,line;
 const remove=o=>{if(o){scene.remove(o);o.geometry.dispose();o.material.dispose()}};
 function stop(){remove(marker);remove(line);start=marker=line=null;active=false;$('measureResult').hidden=true}
 $('rulerOff').onclick=stop;
 return {stop,begin(){stop();active=true;$('measureResult').hidden=false;$('measured').textContent='Укажите две точки на поверхности'},pick(hit){
  if(!active)return false;
  const {point,face,object}=hit;
  if(!start){
   stop();active=true;$('measureResult').hidden=false;
   start=point;marker=new T.Points(new T.BufferGeometry().setFromPoints([point]),new T.PointsMaterial({color:0xff5319,size:8,sizeAttenuation:false,depthTest:false}));scene.add(marker);
   $('measured').textContent='Первая точка выбрана';return true
  }
  const tri=[face.a,face.b,face.c].map(i=>V().fromBufferAttribute(object.geometry.attributes.position,i).applyMatrix4(object.matrixWorld));
  line=new T.LineSegments(new T.BufferGeometry().setFromPoints([start,point,tri[0],tri[1],tri[1],tri[2],tri[2],tri[0]]),new T.LineBasicMaterial({color:0xf03e12,depthTest:false}));line.renderOrder=20;scene.add(line);
  $('measured').textContent='Длина '+start.distanceTo(point).toFixed(2)+' мм · рёбра '+tri.map((v,i)=>v.distanceTo(tri[(i+1)%3]).toFixed(2)).join(' / ')+' мм · '+new T.Triangle(...tri).getArea().toFixed(2)+' мм²';start=null;return true
 }}
}
export function shot(canvas,camera,download){
 const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;
 const ctx=c.getContext('2d');ctx.fillStyle='#eff3f6';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(canvas,0,0);
 const px=c.width*camera.zoom/(camera.right-camera.left),target=c.width*.25/px,n=10**Math.floor(Math.log10(target)),mm=[5,2,1].find(k=>k*n<=target)*n;
 const x=22,y=c.height-30;
 ctx.fillStyle='#122436';ctx.font='bold 16px sans-serif';ctx.fillText(Number(mm.toPrecision(4))+' мм',x,y-12);
 ctx.fillRect(x,y,px*mm,3);for(const k of [0,1])ctx.fillRect(x+k*mm*px,y-5,2,13);
 c.toBlob(b=>b&&download(b,'Mango-ortho.png'))
}
export function tracking(parts,meshes){
 const init=meshes.map(m=>m.quaternion.clone()),rows=[['секунды','ID','ось','угол от начала, °']];
 return {rows,log(t){
  parts.forEach((p,i)=>{
   if(p.joint!=='hinge'||rows.length>60000)return;
   const j=p.parent,delta=init[j].clone().multiply(meshes[j].quaternion.clone().invert()).multiply(meshes[i].quaternion).multiply(init[i].clone().invert());
   const degrees=360/Math.PI*Math.atan2(delta[p.axis.toLowerCase()],delta.w);
   rows.push([t.toFixed(5),p.uid,p.axis,((degrees+540)%360-180).toFixed(5)])
  })
 }}
}
