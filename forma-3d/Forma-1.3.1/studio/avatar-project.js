import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {duration} from './avatar-forge.js';
import {download,exportModel} from './mesh.js';
import {zipSync,strToU8} from 'fflate';
export const sections={
 body:['Тело',[
  ['height','Рост, см',172,150,205],['head','Голова',100,78,115],['legs','Длина ног',99,88,108],['shoulder','Плечи',100,83,125],['waist','Талия',100,85,120],['hips','Бёдра',100,85,115],['arm','Длина рук',100,85,117],['hand','Ладони',100,80,120],['foot','Обувь',100,80,115],['skin','Тон кожи','#efb08e']]],
 face:['Лицо',[
  ['faceWidth','Ширина лица',100,84,118],['jawWidth','Ширина челюсти',100,87,115],['nose','Рельеф носа',100,55,155],['cheeks','Объём щёк',100,40,175],['smile','Улыбка',52,0,100],['jaw','Открытие рта',0,0,100],['pucker','Губы',0,0,100],['lips','Помада','#a43b43'],['blush','Румянец',43,0,100],['freckles','Веснушки',true],['brow','Подъём бровей',12,0,100],
  ['eyeSize','Размер глаз',100,80,112],['gap','Расстояние',100,87,110],['iris','Радужка','#42b1ac'],['irisPattern','Узор радужки',3,1,9],['irisSize','Диаметр радужки',100,75,118],['pupil','Зрачок',64,30,92],['gaze','Живой взгляд',true],['lookX','Горизонталь',0,-100,100],['lookY','Вертикаль',0,-100,100],['blink','Закрыть глаза',0,0,100]]],
 hair:['Волосы',[
  ['style','Укладка','buns',{buns:'Два пучка',loose:'Распущенные',ribbon:'Контрастные пряди'}],['hair','Основной тон','#322337'],['streak','Акцент','#d26d5c'],['hairLength','Длина',39,21,88],['volume','Объём',104,100,118],['curl','Изгиб концов',41,0,100],['smooth','Сглаживание',48,0,100]]],
 outfit:['Одежда',[
  ['outfit','Комплект','hoodie',{hoodie:'Худи и брюки',knit:'Джемпер',jacket:'Куртка',skirt:'Куртка и юбка'}],['print','Ткань','solid',{solid:'Однотонная',plaid:'Клетка',stripes:'Полосы',dots:'Горошек'}],['fabric','Верх','#108a86'],['trim','Кант','#f8aa39'],['pants','Низ','#26344a'],['boots','Ботинки','#bd5343'],['glasses','Очки',false],['earrings','Серьги',true],['cape','Накидка',false],['capeColor','Цвет накидки','#b03542'],['hem','Ширина низа + см',75,0,150],['drop','Длина, см',65,32,95],['wind','Ветер',20,0,100],['stiffness','Жёсткость',43,0,100]]],
 pose:['Поза',[
  ['turn','Поворот головы',0,-55,55],['tilt','Наклон вбок',0,-31,31],['nod','Кивок',0,-25,27],['twist','Поворот корпуса',0,-43,43],['lean','Наклон корпуса',0,-15,40],['LeftArm','Левая рука',12,0,165],['RightArm','Правая рука',12,0,165],['elbow','Локти',9,0,110],['grip','Сжать пальцы',10,0,82],['spread','Стойка',4,0,41],['LeftLeg','Левая нога',0,-68,32],['RightLeg','Правая нога',0,-68,32],['knee','Колени',0,0,95],['strength','Амплитуда',94,0,120]]],
 export:['Экспорт',[]]
};
export const fields=Object.values(sections).flatMap(s=>s[1]);
export const defaults=Object.fromEntries(fields.map(([k,,v])=>[k,v]));
export const recipes=[
 {name:'Мира'},
 {name:'Рэй',nose:122,jawWidth:108,faceWidth:107,skin:'#bd7b55',hair:'#1e1d26',streak:'#727185',glasses:true,iris:'#8ab852',outfit:'jacket',head:91,fabric:'#da602e',trim:'#e1d9c0',pants:'#242434',boots:'#322937',shoulder:112,style:'loose',hairLength:22,earrings:false},
 {name:'Астра',style:'ribbon',streak:'#a2f8ff',hair:'#44349a',iris:'#9660b8',outfit:'skirt',fabric:'#464088',trim:'#c8e6ff',boots:'#4a3482',pants:'#282052',cape:true,capeColor:'#7f77dd',hairLength:61,blush:61,freckles:false},
 {name:'Дана',cheeks:135,nose:108,skin:'#935c49',hair:'#402424',streak:'#ffc165',iris:'#c87738',outfit:'knit',fabric:'#ba365b',trim:'#ffdea5',print:'stripes',boots:'#3f2438',glasses:true,smile:95,jaw:31,volume:109}
];
export function project(data={}){
 const p={...defaults,name:typeof data?.name==='string'?data.name.replace(/[\u0000-\u001f<>]/g,'').slice(0,46):'Мира',locks:{}};
 for(const [k,,v,a,b] of fields){
  const n=data?.[k];if(n===undefined)continue;
  if(typeof n!==typeof v||typeof v==='number'&&(!Number.isFinite(n)||n<a||n>b)||typeof v==='string'&&(a?!Object.hasOwn(a,n):!/^#[0-9a-f]{6}$/i.test(n)))throw Error('Проверьте параметр «'+k+'».');
  p[k]=n;
 }
 for(const [k,v] of Object.entries(data?.locks||{})){
  if(!/^(?:[0-9]|[12][0-9]|3[0-3])$/.test(k)||!v||!Number.isFinite(v.sweep)||abs(v.sweep)>70||!Number.isFinite(v.cut)||abs(v.cut)>78||typeof v.dye!=='boolean')throw Error('Некорректная прядь');
  p.locks[k]={sweep:v.sweep,cut:v.cut,dye:v.dye};
 }
 return p;
}
const abs=Math.abs;
export const pack=p=>JSON.stringify({format:'Mango.Character',version:1,character:p},null,2);
export function unpack(str){
 const obj=JSON.parse(str);if(obj?.format!=='Mango.Character'||obj.version!==1||typeof obj.character?.name!=='string')throw Error('Откройте файл .character.json от Forma.');
 return project(obj.character);
}
export function bake(actor){
 actor.scene.updateMatrixWorld(true);
 const group=new T.Group(),mats=new Map(),v=new T.Vector3(),maps=new Map();
 actor.scene.traverseVisible(o=>{
  if(!o.isMesh)return;
  const g=o.geometry.clone(),a=g.attributes.position;
  if(o.isSkinnedMesh){
   for(let i=0;i<a.count;i++){o.getVertexPosition(i,v);a.setXYZ(i,v.x,v.y,v.z)}
   g.deleteAttribute('skinIndex');g.deleteAttribute('skinWeight');g.computeVertexNormals();
  }
  if(!g.attributes.normal)g.computeVertexNormals();
  g.applyMatrix4(o.matrixWorld);
  if(o.matrixWorld.determinant()<0&&g.index){
   const ids=g.index.array;for(let i=0;i<ids.length;i+=3)[ids[i],ids[i+1]]=[ids[i+1],ids[i]];
  }
  if(!g.attributes.uv)g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(a.count*2),2));
  for(const key of Object.keys(g.attributes))if(!['position','normal','color','uv'].includes(key))g.deleteAttribute(key);
  if(g.attributes.color?.itemSize===4){
   const rgba=g.attributes.color,col=new Float32Array(a.count*3);
   for(let i=0;i<a.count;i++)col.set([rgba.getX(i),rgba.getY(i),rgba.getZ(i)],i*3);
   g.setAttribute('color',new T.BufferAttribute(col,3));
  }
  g.computeBoundingBox();g.computeBoundingSphere();
  if(!mats.has(o.material)){
   const m=o.material;
   let map=null;
   if(m.map){
    if(!maps.has(m.map)){const t=m.map.clone();t.needsUpdate=true;maps.set(m.map,t)}
    map=maps.get(m.map);
   }
   mats.set(m,new T.MeshStandardMaterial({color:m.color,map,roughness:m.roughness??.64,metalness:m.metalness??0,side:T.DoubleSide,vertexColors:m.vertexColors,name:m.name||'Detail_'+mats.size}));
  }
  const part=new T.Mesh(g,mats.get(o.material));part.name=o.name||part.material.name;group.add(part);
 });
 return group;
}
function animate(actor,clip){
 const samples=[],length=duration(clip),steps=Math.ceil(length*24);
 const rotations=Object.fromEntries(Object.keys(actor.bones).map(n=>[n,[]])),positions=[];
 for(let i=0;i<=steps;i++){
  const t=i*length/steps;samples.push(t);actor.update(t,clip);
  for(const [name,bone] of Object.entries(actor.bones))rotations[name].push(...bone.quaternion.toArray());
  positions.push(...actor.bones.Hips.position.toArray());
 }
 const tracks=[new T.VectorKeyframeTrack('Hips.position',samples,positions)];
 for(const [name,q] of Object.entries(rotations))tracks.push(new T.QuaternionKeyframeTrack(name+'.quaternion',samples,q));
 return new T.AnimationClip('Mango_'+clip,length,tracks);
}
export function pattern(p){
 const H=p.drop,W=30+p.hem*.3;
 const u=W/2;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -5 ${W+8} ${H+11}" width="${W+8}cm" height="${H+11}cm"><path stroke="#ffbd52" stroke-width=".6" fill="${p.capeColor}" fill-opacity=".65" d="M${u-15} 0h30L${W} ${H}H0Z"/><path stroke="#fffcf1" stroke-dasharray="1 .8" fill="none" stroke-width=".35" d="M${u-15} 1h30M1 ${H-1}H${W-1}"/><g fill="#a6b2c8" font-family="sans-serif" font-size="3" text-anchor="middle"><text x="${u}" y="-1">30 cm</text><text x="${u}" y="${H+4}">${W.toFixed(1)} × ${H} cm</text></g></svg>`;
}
export function note(p,clip){
 return ['---','tags: [mango, forma, character]','---','','# '+p.name,'','Mango Forma 3D · проект персонажа','',...fields.map(([k,label,v,choices])=>'- '+label+' — '+(typeof v==='string'&&choices?choices[p[k]]:typeof v==='boolean'?p[k]?'да':'нет':p[k])),'','Клип — '+clip+'.','', '## Исходник Forma','', '```json',pack(p),'```',''].join('\n');
}
export async function exportCharacter(op,actor,p,clip,draw){
 if(op==='project')return download(pack(p),'Mango.character.json','application/json');
 if(op==='md')return download(note(p,clip),'Mango-Forma.md','text/markdown');
 if(op==='svg')return download(pattern(p),'Mango-cape.svg','image/svg+xml');
 if(op==='csv')return download('\ufeffПараметр;Значение;Минимум;Максимум\r\n'+fields.filter(x=>typeof x[2]==='number').map(([k,title,,a,b])=>[title,p[k],a,b].join(';')).join('\r\n'),'Mango-measures.csv','text/csv');
 if(op==='png'){
  const c=draw();
  const blob=await new Promise(ok=>c.toBlob(ok));if(!blob)throw Error('Не удалось снять кадр.');
  return download(blob,'Mango-portrait.png','image/png');
 }
 if(op==='textures'){
  const textures={};
  for(const m of actor.mats.concat(actor.portrait.getObjectByName('Left eye').material)){
   if(!m.map)continue;
   const blob=await new Promise(ok=>m.map.image.toBlob(ok));textures[(m.name||'Iris')+'.png']=new Uint8Array(await blob.arrayBuffer());
  }
  textures['Colors.json']=strToU8(JSON.stringify(Object.fromEntries(Object.entries(p).filter(([,v])=>typeof v==='string'&&v.startsWith('#'))),null,2));
  return download(zipSync(textures),'Mango-materials.zip','application/zip');
 }
 if(op==='rig'){
  const anim=clip==='rest'?[]:[animate(actor,clip)];
  actor.update(0,clip);actor.scene.updateMatrixWorld(true);
  const data=await new GLTFExporter().parseAsync(actor.scene,{binary:true,onlyVisible:true,trs:true,animations:anim});
  return download(data,'Mango-'+clip+'.glb','model/gltf-binary');
 }
 const root=bake(actor);
 try{await exportModel(root,op)}finally{root.children.forEach(o=>{o.geometry.dispose();o.material.map?.dispose();o.material.dispose()})}
}

