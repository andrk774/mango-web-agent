import {printFile} from './files.js';
import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {OBJExporter} from 'three/examples/jsm/exporters/OBJExporter.js';
import {STLExporter} from 'three/examples/jsm/exporters/STLExporter.js';
import {zipSync,strToU8} from 'fflate';
export function canvas(w,h){
 let c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export function tex(c){
 let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
export function sized(img,n=1024){
 const k=Math.min(n/img.width,n/img.height,1),c=canvas(Math.max(1,Math.round(img.width*k)),Math.max(1,Math.round(img.height*k)));
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 return c;
}
export function imageForm(img,kind){
 const c=sized(img,kind==='relief'?152:180),w=c.width,h=c.height;
 if(w<3||h<3)throw Error('Слишком узкое изображение');
 const rgba=c.getContext('2d').getImageData(0,0,w,h).data,points=[],uv=[],faces=[];
 let geo;
 if(kind==='lathe'){
  const profile=[];
  for(let y=h-1;y>=0;y--){
    let lo=w,hi=-1;
    for(let x=0;x<w;x++){
     let i=(y*w+x)*4;
     if(rgba[i+3]>90&&Math.min(rgba[i],rgba[i+1],rgba[i+2])<236){lo=Math.min(lo,x);hi=x}
    }
    if(hi>=lo)profile.push(new T.Vector2((hi-lo+1)/h,2*(h-y-1)/h));
  }
  if(profile.length<3)throw Error('Не виден профиль. Используйте тёмный силуэт на белом или прозрачном фоне.');
  profile.unshift(new T.Vector2(0,profile[0].y));profile.push(new T.Vector2(0,profile.at(-1).y));
  geo=new T.LatheGeometry(profile,64);
 }else{
  for(let side=0;side<2;side++)for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   let s=j*w+i,k=4*s,v=(.21*rgba[k]+.72*rgba[k+1]+.07*rgba[k+2])/255*rgba[k+3]/255;
   points.push(2*(i/(w-1)-.5)*w/h,1-2*j/(h-1),side?-.12:.42*v);
   uv.push(i/(w-1),1-j/(h-1));
   if(j&&i){
    let d=s+side*w*h,a=d-w-1,b=d-w,c=d-1;
    faces.push(...(side?[a,b,c,c,b,d]:[a,c,b,c,d,b]));
   }
  }
  const edge=(a,b)=>{let n=w*h;faces.push(a,b,b+n,a,b+n,a+n)};
  for(let i=0;i<w-1;i++){edge(i,i+1);edge(w*h-i-1,w*h-i-2)}
  for(let j=0;j<h-1;j++){edge((j+1)*w-1,(j+2)*w-1);edge((j+1)*w,j*w)}
  geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(faces);geo.computeVertexNormals();
 }
 let mat=new T.MeshStandardMaterial({color:kind==='relief'?0xffffff:0x60a699,metalness:.08,roughness:.53,map:kind==='relief'?tex(sized(img)):null});
 mat.name='Surface';const root=new T.Group();root.add(new T.Mesh(geo,mat));root.userData.main=mat;return root;
}
const round=a=>Array.from(a,x=>Math.round(x*1e6)/1e6);
const items=root=>{const a=[];root.traverse(o=>{if(o.isMesh)a.push(o)});return a};
function baseImage(m){
 const img=m.map?.image;
 if(!img||m.map.flipY)return img;
 const c=canvas(img.width,img.height),ctx=c.getContext('2d');
 ctx.translate(0,c.height);ctx.scale(1,-1);ctx.drawImage(img,0,0);return c;
}
function saveData(root){
 root.updateMatrixWorld(true);
 const mats=[],parts=items(root).map(o=>{
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
  if(!mats.includes(o.material))mats.push(o.material);
  const p={mat:mats.indexOf(o.material),positions:round(g.attributes.position.array),normals:round(g.attributes.normal.array)};
  if(g.userData.weld)p.weld=g.userData.weld;
  if(g.index)p.triangles=Array.from(g.index.array);
  if(g.attributes.uv)p.uv=round(g.attributes.uv.array);
  if(o.material.vertexColors&&g.attributes.color)p.colors=Array.from(g.attributes.color.array,x=>Math.round(x*255));
  g.dispose();return p;
 });
 return {format:'forma/2',parts,generated:!!root.userData.generated,primary:mats.indexOf(root.userData.main),materials:mats.map(m=>({name:m.name,color:m.color.getHexString(),emissive:m.emissive.getHexString(),glow:m.emissiveIntensity,
 rough:m.roughness,metal:m.metalness,png:baseImage(m)?.toDataURL('image/png'),
 normalPng:m.normalMap?.channel===0?baseImage({map:m.normalMap}).toDataURL('image/png'):undefined,
 normalStrength:m.normalMap?[m.normalScale.x,m.normalScale.y]:undefined,
 inverseNormalY:m.normalMap?(m.normalScale.y<0||Object.is(m.normalScale.y,-0)):undefined}))};
}
function requireNum(a,limit,min=0,max=1){
 if(!Array.isArray(a)||a.length!==limit||!a.every(x=>Number.isFinite(x)&&x>=min&&x<=max))throw Error('Неверные числовые данные в файле модели');
}
async function normalImage(png,n){
 if(typeof png!=='string'||png.length>68000000||!png.startsWith('data:image/png;base64,'))throw Error('Неверная карта нормалей');
 const i=new Image();i.src=png;await i.decode();
 if(n&&(i.width!==n||i.height!==n)||i.width*i.height>16777216)throw Error('Неверный размер карты нормалей');
 const t=new T.CanvasTexture(sized(i,4096));
 t.colorSpace=T.NoColorSpace;
 return t;
}
export async function loadData(data){
 const ai=data?.format==='forma/1';
 if(!ai&&data?.format!=='forma/2')throw Error('Откройте файл .forma.json');
 const root=new T.Group(),materials=[];
 const mats=ai?[{color:'ffffff',metal:.04,rough:.65}]:data.materials;
 if(!Array.isArray(mats)||!mats.length||mats.length>48)throw Error('Неверные материалы');
 let maps=0;
 for(const d of mats){
  if(!/^[0-9a-f]{6}$/i.test(d.color)||!/^[0-9a-f]{6}$/i.test(d.emissive??'000000'))throw Error('Неверный цвет');
  requireNum([d.metal,d.rough],2);requireNum([d.glow??0],1,0,8);
  let m=new T.MeshStandardMaterial({color:'#'+d.color,metalness:d.metal,roughness:d.rough,emissive:'#'+(d.emissive||'000000'),emissiveIntensity:d.glow??0});
  m.name=['Shell','Gasket','Titanium','Ivory','Visor','Diode','Trunk','Surface'].includes(d.name)&&!materials.some(v=>v.name===d.name)?d.name:'Mat'+materials.length;materials.push(m);
  if(d.normalPng){
   if(++maps>12)throw Error('Слишком много текстур');
   requireNum(d.normalStrength,2,-10,10);
   m.normalMap=await normalImage(d.normalPng);
   m.normalScale.set(...d.normalStrength);
   if(!m.normalScale.y&&d.inverseNormalY===true)m.normalScale.y=-0;
  }
  if(d.png){
   if(++maps>12||typeof d.png!=='string'||!d.png.startsWith('data:image/png;base64,')||d.png.length>270000000)throw Error('Неверная текстура');
   const i=new Image();i.src=d.png;await i.decode();if(i.width*i.height>67108864)throw Error('Текстура больше 64 Мп');m.map=tex(sized(i,8192));
  }
 }
 const parts=ai?[{...data,mat:0}]:data.parts;
 if(!Array.isArray(parts)||!parts.length||parts.length>350)throw Error('Неверный список частей');
 let total=0;
 for(const p of parts){
  const n=p.positions?.length/3;
  if(!Number.isInteger(n)||n<3||(total+=n)>700000||!Number.isInteger(p.mat)||!materials[p.mat])throw Error('Неверная геометрия');
  requireNum(p.positions,n*3,-1000,1000);
  let g=new T.BufferGeometry(),m=materials[p.mat];
  g.setAttribute('position',new T.Float32BufferAttribute(p.positions,3));
  if(p.triangles){
   const len=p.triangles.length;requireNum(p.triangles,len,0,n-1);
   if(!len||len%3||!p.triangles.every(Number.isInteger))throw Error('Неверные грани');
   g.setIndex(p.triangles);
  }else if(n%3)throw Error('Не хватает индексов');
  if(p.colors){
   requireNum(p.colors,n*3,0,255);
   g.setAttribute('color',new T.Float32BufferAttribute(p.colors.map(v=>data.colorEncoding==='srgb'?(v<=10?v/3294.6:Math.pow((v/255+.055)/1.055,2.4)):v/255),3));m.vertexColors=true;
  }
  if(p.uv){requireNum(p.uv,n*2,-1000,1000);g.setAttribute('uv',new T.Float32BufferAttribute(p.uv,2))}
  else{
   g.computeBoundingBox();const b=g.boundingBox,v=new T.Vector3(),sz=b.getSize(new T.Vector3()),uv=[];
   for(let j=0;j<n;j++){v.fromBufferAttribute(g.attributes.position,j).sub(b.min);uv.push(v.x/(sz.x||1),v.y/(sz.y||1))}
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  }
  if(p.normals){requireNum(p.normals,n*3,-1.001,1.001);g.setAttribute('normal',new T.Float32BufferAttribute(p.normals,3))}
  else g.computeVertexNormals();
  if(ai&&p.atlas){
   const a=p.atlas,k=a.map?.length;
   if(!g.index||!Number.isInteger(k)||k<n||k>1500000||![1024,2048,4096,8192].includes(a.size))throw Error('Неверная UV-развёртка');
   requireNum(a.map,k,0,n-1);requireNum(a.uv,2*k,-0.001,1.001);
   requireNum(a.triangles,p.triangles.length,0,k-1);
   if(!a.map.every(Number.isInteger)||!a.triangles.every((u,j)=>Number.isInteger(u)&&a.map[u]===p.triangles[j]))throw Error('UV не соответствует сетке');
   if(typeof a.png!=='string'||a.png.length>(a.size===8192?270000000:a.size===4096?68000000:24000000)||!a.png.startsWith('data:image/png;base64,'))throw Error('Неверная карта цвета');
   const img=new Image();img.src=a.png;await img.decode();
   if(img.width!==a.size||img.height!==a.size)throw Error('Размер текстуры не совпадает');
   const split=new T.BufferGeometry();
   for(const field of ['position','normal']){
    const src=g.attributes[field].array,dst=new Float32Array(3*k);
    for(let j=0;j<k;j++)dst.set(src.subarray(3*a.map[j],3*a.map[j]+3),3*j);
    split.setAttribute(field,new T.BufferAttribute(dst,3));
   }
   split.setAttribute('uv',new T.Float32BufferAttribute(a.uv,2));split.setIndex(a.triangles);
   split.userData.weld=a.map;
   g.dispose();g=split;m.vertexColors=false;m.map=tex(sized(img,a.size));
   if(a.normal){
    // Use glTF image coordinates on both maps. The derivative tangent basis
    // needs the same Y convention that GLTFLoader uses on import.
    const uv=g.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
    const dim=a.normalSize??Math.min(2048,a.size);
    if(![1024,2048,4096].includes(dim)||dim>a.size)throw Error('Неверное разрешение нормалей');
    m.normalMap=await normalImage(a.normal,dim);
    m.normalMap.flipY=m.map.flipY=false;m.normalScale.set(.55,-.55);
    m.map.anisotropy=m.normalMap.anisotropy=4;
   }
  }else if(!ai&&p.weld){
   requireNum(p.weld,n,0,n-1);
   if(!p.weld.every(Number.isInteger)||!g.index)throw Error('Неверная карта швов');
   g.userData.weld=p.weld;
  }
  const part=new T.Mesh(g,m);part.name='Part_'+root.children.length;root.add(part);
 }
 root.userData.main=materials[ai?0:data.primary]||materials[0];root.userData.generated=(ai||data.generated===true)&&!root.children.some(o=>o.geometry.userData.weld);return root;
}
export function download(data,name,mime='application/octet-stream'){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type:mime}));
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function getPNG(c){return new Promise((res,rej)=>c.toBlob(async blob=>blob?res(new Uint8Array(await blob.arrayBuffer())):rej(Error('PNG не записан')),'image/png'))}
// One small tile per face for OBJ viewers without support for vertex RGB.
function bake(g){
 const geo=g.index?g.toNonIndexed():g.clone(),colors=geo.attributes.color;
 const count=colors.count/3,n=Math.ceil(Math.sqrt(count)),c=canvas(n*4,n*4),ctx=c.getContext('2d'),uv=[];
 const v=new T.Color(),tmp=new T.Color();
 for(let i=0;i<count;i++){
  const x=i%n,y=Math.floor(i/n);v.setRGB(0,0,0);
  for(let p=0;p<3;p++)v.add(tmp.fromBufferAttribute(colors,3*i+p));
  ctx.fillStyle='#'+v.multiplyScalar(1/3).getHexString();ctx.fillRect(x*4,y*4,4,4);
  uv.push((x+.375)/n,1-(y+.375)/n,(x+.625)/n,1-(y+.375)/n,(x+.5)/n,1-(y+.625)/n);
 }
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.deleteAttribute('color');
 return [geo,c];
}
// Merge only UV seam duplicates from this generator. Keep intentional parts separate.
function forExport(source,type){
 const weld=source.userData.weld;
 if(!weld||!['stl','3mf'].includes(type))return source.clone();
 const result=new T.BufferGeometry(),v=source.attributes.position.array;
 const positions=[],ids=new Map(),indices=[];
 for(const i of source.index.array){
  const key=weld[i];
  if(!ids.has(key)){
   ids.set(key,positions.length/3);positions.push(v[3*i],v[3*i+1],v[3*i+2]);
  }
  const j=ids.get(key);
  for(let d=0;d<3;d++)if(positions[3*j+d]!==v[3*i+d])throw Error('Карта швов повреждена');
  indices.push(j);
 }
 result.setAttribute('position',new T.Float32BufferAttribute(positions,3));result.setIndex(indices);
 result.computeVertexNormals();return result;
}
export async function exportModel(root,type){
 root.updateMatrixWorld(true);
 if(type==='json')return download(JSON.stringify(saveData(root)),'Mango.forma.json','application/json');
 const temp=new T.Group();
 let i=0;
 const copied=new Map();
 for(const o of items(root)){
  if(!copied.has(o.material))copied.set(o.material,o.material.clone());
  const copy=new T.Mesh(forExport(o.geometry,type).applyMatrix4(o.matrixWorld),copied.get(o.material));
  if(!o.material.vertexColors)copy.geometry.deleteAttribute('color');
  copy.name='Mesh_'+(++i);copy.material.wireframe=false;temp.add(copy);
 }
 try{
  if(type==='3mf')return download(printFile(temp.children),'Mango.3mf','model/3mf');
  if(type==='gltf'){
   const json=await new GLTFExporter().parseAsync(temp,{binary:false,onlyVisible:true,trs:true});
   return download(JSON.stringify(json),'Mango.gltf','model/gltf+json');
  }
  if(type==='glb'){
   const blob=await new GLTFExporter().parseAsync(temp,{binary:true,onlyVisible:true,trs:true});
   return download(blob,'Mango.glb','model/gltf-binary');
  }
  if(type==='stl')return download(new STLExporter().parse(temp,{binary:true}),'Mango.stl');
  const unity=type==='unity',prefix=unity?'Assets/MangoForma/':'MangoForma/';
  const files={},used=new Set();let mtl='';
  for(const o of temp.children){
   const m=o.material;
   let png=baseImage(m);
   if(m.vertexColors&&o.geometry.attributes.color&&!png){
    const [g,atlas]=bake(o.geometry);o.geometry.dispose();o.geometry=g;png=atlas;
   }
   if(used.has(m.name))continue;
   used.add(m.name);
   mtl+='newmtl '+m.name+'\nKd '+m.color.clone().convertLinearToSRGB().toArray().join(' ')+'\nKe '+m.emissive.toArray().join(' ')+'\nNs '+Math.round(1000*(1-m.roughness)**2)+'\nPm '+m.metalness+'\nPr '+m.roughness+'\n';
   if(png){files[prefix+m.name+'.png']=await getPNG(png);mtl+='map_Kd '+m.name+'.png\n'}
   mtl+='\n';
  }
  files[prefix+'Mango.mtl']=strToU8(mtl);
  files[prefix+'Mango.obj']=strToU8('mtllib Mango.mtl\n'+new OBJExporter().parse(temp));
  files['README_RU.txt']=strToU8('Forma 3D. Масштаб в метрах. Ось Y направлена вверх.\\nВ Unity перенесите папку MangoForma под Assets, сохраняя OBJ, MTL и PNG вместе. Используйте свободный каталог. При необходимости извлеките материалы через вкладку Materials и назначьте PNG для Base Map или Albedo.\\nДля OBJ цвет нейросетевой сетки усреднён по треугольникам, если нет своей карты. Полный цвет вершин и PBR сохраняются в GLB. Для GLB в Unity нужен совместимый импортёр, например glTFast.\\n'.replaceAll('\\n','\n'));
  download(zipSync(files,{level:4}),unity?'Mango-Unity.zip':'Mango-OBJ.zip','application/zip');
 }finally{for(const o of temp.children)o.geometry.dispose();for(const m of copied.values())m.dispose();}
}
