import * as T from 'three';
import {createAnimeSurface} from './humanoit/anime-surface.js';
import {createAnimeEyes} from './humanoit/anime-eyes.js';
import {createAnimeMouth} from './humanoit/anime-mouth.js';
import {irisPreview} from './humanoit/iris-fibres.js';
import {eyeMotion} from './humanoit/eye-motion.js';
import {refineFollowers,staggerEnd} from './humanoit/lock-refine.js';
import {clothBending} from './humanoit/cloth-bending.js';
import {addEdgeElastic} from './humanoit/edge-elastic.js';

const {PI,sin,cos,pow,sqrt,abs}=Math,tau=PI*2,rad=PI/180;
const V=(...p)=>new T.Vector3(...p);
function put(parent,obj,x=0,y=0,z=0){
 parent.add(obj);obj.position.set(x,y,z);return obj;
}
const mesh=(b,g,m,...p)=>put(b,new T.Mesh(g,m),...p);
function ball(b,m,x,y,z,rx,ry=rx,rz=rx,n=20){
 const a=mesh(b,new T.SphereGeometry(1,n,Math.max(8,n/2)),m,x,y,z);
 a.scale.set(rx,ry,rz);return a;
}
function curve(b,m,points,width,taper=0,flat=1){
 const path=new T.CatmullRomCurve3(points.map(p=>V(...p)));
 const steps=Math.max(12,points.length*2),sides=8;
 const geo=new T.TubeGeometry(path,steps,width,sides);
 if(taper||flat!==1){
  const pos=geo.attributes.position;
  for(let i=0;i<=steps;i++){
   const t=i/steps,c=path.getPointAt(t),k=1-taper*t**2.5;
   for(let j=0;j<=sides;j++){
    const id=i*(sides+1)+j;
    pos.setXYZ(id,c.x+(pos.getX(id)-c.x)*k,c.y+(pos.getY(id)-c.y)*k,c.z+(pos.getZ(id)-c.z)*k*flat);
   }
  }
  geo.computeVertexNormals();
 }
 return mesh(b,geo,m);
}
function surface(p,uv,tri){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(tri);g.computeVertexNormals();return g;
}
// Contours are specified from feet towards the head. A split UV seam permits textile patterns.
function loft(b,m,rings,n=36,pleat=0){
 const p=[],uv=[],tri=[];
 const height=rings.at(-1)[0]-rings[0][0]||1;
 for(let j=0;j<rings.length;j++){
  const [y,x,z,cz=0,cx=0]=rings[j];
  for(let i=0;i<=n;i++){
   const a=i/n*tau-PI,f=1+pleat*cos(a*20)*(1-j/(rings.length-1));
   p.push(cx+x*sin(a)*f,y,cz+z*cos(a)*f);uv.push(i/n,(y-rings[0][0])/height);
   const k=j*(n+1)+i;
   if(i<n&&j>0)tri.push(k-n-1,k-n,k,k-n,k+1,k);
  }
 }
 return mesh(b,surface(p,uv,tri),m);
}
function ring(b,m,x,y,z,rx,ry,thickness){
 const a=mesh(b,new T.TorusGeometry(rx,thickness,8,48),m,x,y,z);
 a.scale.y=ry/rx;return a;
}
export function clothMap(p){
 const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');
 ctx.fillStyle=p.fabric;ctx.fillRect(0,0,512,512);
 ctx.fillStyle=p.trim;
 if(p.print==='stripes')for(let i=0;i<512;i+=64)ctx.fillRect(0,i,512,15);
 if(p.print==='plaid'){
  ctx.globalAlpha=.35;
  for(let i=0;i<512;i+=64){ctx.fillRect(0,i,512,19);ctx.fillRect(i,0,19,512)}
 }
 if(p.print==='dots')for(let j=0;j<512;j+=48)for(let i=0;i<512;i+=32){ctx.beginPath();ctx.arc(i+(j%96?16:0),j,4,0,tau);ctx.fill()}
 ctx.globalAlpha=.055;ctx.fillStyle='white';for(let j=0;j<512;j+=3)ctx.fillRect(0,j,512,1);
 ctx.fillStyle='black';for(let i=0;i<512;i+=3)ctx.fillRect(i,0,1,512);return c;
}
function mapped(c){
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
function eyeMap(p){
 const c=document.createElement('canvas');c.width=c.height=384;
 const ctx=c.getContext('2d'),map=mapped(c);
 const im=new Image();
 function draw(){
  ctx.fillStyle='#fff8f3';ctx.fillRect(0,0,384,384);
  ctx.save();ctx.translate(192,192);ctx.scale(p.irisSize/100,p.irisSize/100);
  const circle=(x,y,r,col)=>{ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()};
  circle(0,0,88,'#251823');circle(0,0,82,p.iris);
  if(im.naturalWidth){
   ctx.globalCompositeOperation='multiply';ctx.drawImage(im,-82,-82,164,164);
   ctx.globalCompositeOperation='source-over';
  }
  ctx.beginPath();ctx.arc(0,0,82,0,tau);ctx.clip();
  const g=ctx.createLinearGradient(0,-80,0,80);
  g.addColorStop(0,'rgba(20,8,28,.95)');g.addColorStop(.54,'rgba(36,15,21,.05)');g.addColorStop(1,p.iris);
  ctx.fillStyle=g;ctx.fillRect(-88,-88,176,176);
  circle(0,-4,p.pupil*.58,'#1d1524');circle(-31,-33,17,'#ffffff');circle(36,33,8,'#fffadf');circle(-13,-9,4,'#ffffff');
  ctx.restore();map.needsUpdate=true;
 }
 im.onload=()=>{draw();map.userData.ready=true};im.src=irisPreview(p.irisPattern);draw();return map;
}
function hair(head,p,mat,shine,make){
 const baseY=.49,h=p.volume/100,rx=.409*h,rz=.485*h;
 const a=[],uv=[],ix=[],n=64,rows=26;
 for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
  const angle=i/n*tau-PI,front=T.MathUtils.smoothstep(cos(angle),.53,.88);
  const t=(j/rows)*(2.4-front*1.18);
  const f=1+.017*cos(angle*20)*sin(t);
  a.push(rx*sin(t)*sin(angle)*f,baseY+.57*cos(t)*h,rz*sin(t)*cos(angle)*f-.025);uv.push(i/n,1-j/rows);
  const k=j*(n+1)+i;if(j&&i<n)ix.push(k-n-1,k,k-n,k-n,k,k+1);
 }
 mesh(head,surface(a,uv,ix),mat);
 const locks=[];
 const accents=make('Пряди',p.streak,.4);
 function lock(pts,w,id,accent=false){
  const g=new T.CatmullRomCurve3(pts.map(x=>V(...x))).getPoints(11);
  const a=Float32Array.from(g.flatMap(v=>v.toArray()));
  const edit=p.locks[id]||{sweep:0,cut:0,dye:false};
  const guide=a.slice();
  for(let j=0;j<g.length;j++){
   const v=j/(g.length-1);
   a[j*3]+=edit.sweep*.002*v*v;
   a[j*3+1]+=edit.cut*.002*v*v;
  }
  refineFollowers(a,[0],guide,[[0,0,p.smooth]],a.length);
  const end=staggerEnd(a,0,g.length,id,26);
  for(let k=0;k<3;k++)a[a.length-3+k]=T.MathUtils.lerp(a[a.length-6+k],a[a.length-3+k],end-10);
  const coords=Array.from({length:12},(_,j)=>[...a.subarray(j*3,j*3+3)]);
  const piece=curve(head,edit.dye||accent?accents:mat,coords,w,.98,.81);
  piece.userData.lock=id;locks.push(piece);
  const line=coords.slice(1,10).map(([x,y,z],i)=>[x+.012,y,z+w*.8*(1-((i+1)/11)**2.5)]);
  curve(head,shine,line,w*.078,.92);
 }
 const length=p.hairLength/100;
 for(let i=0;i<24;i++){
  const a=.89+i*(tau-1.78)/23,dir=Math.sign(sin(a));
  const q=(r,y,d=0)=>[rx*r*sin(a)+dir*d,y,rz*r*cos(a)-.025];
  const len=length*(.6+.4*(1-Math.cos(a))*.5)*(.9+.095*cos(i*4));
  const endY=.34-len;
  const points=[q(.42,.992),q(.86,.81),q(1,.53),q(1.02,.34),q(1.04,.34-len*.57,.02),q(1.02,endY+.045,.06+p.curl*.0008),q(.94,endY,.02)];
  if(i===0||i===23){points[4][2]+=.045;points[5][2]+=.06}
  lock(points,.073,i,p.style==='ribbon'&&(i===1||i===22));
 }
 for(let i=0;i<10;i++){
  const side=i<6?-1:1,u=(i<6?i/5:(i-6)/3),sx=side*(.02+u*.35);
  lock([[.06,1.038,-.01],[.06+sx*.51,.95,.27],[sx*.88+.05,.8,.435-.15*u*u],[sx,.655,.463-.2*u*u],[sx+side*.058,.55+.11*sin(u*3.9)-.11*u*u,.436-.19*u*u]],.069,i+24,p.style==='ribbon'&&i===3)
 }
 if(p.style==='buns')for(const s of [-1,1]){
  ball(head,mat,.34*s,.86,-.21,.205,.218,.204);
  for(let i=0;i<4;i++)ring(head,shine,s*.34,.86,-.21+(i-1.5)*.035,.199,.212,.008);
  ring(head,accents,.32*s,.795,-.205,.18,.18,.026).rotation.x=1.35;
 }
 return locks;
}
// A pinned trapezoid, with length constraints derived from the flat pattern.
function cape(parent,material,p,base){
 const w=15,h=19,positions=[],uv=[],tri=[],elastic=[],flat=[];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=j*w+i,u=i/(w-1),v=j/(h-1),x=(u-.5)*(.3+v*p.hem*.003),y=base-v*p.drop*.01;
  positions.push(x,y,-.132-.12*v+.013*cos(6*PI*u));uv.push(u,1-v);flat.push(x,y);
  if(i)elastic.push([k-1,k,{strength:1,enabled:true,ratio:1}]);
  if(j)elastic.push([k-w,k,{strength:1,enabled:true,ratio:1}]);
  if(i&&j){tri.push(k,k-w,k-1,k-w,k-w-1,k-1);elastic.push([k-w-1,k,{strength:.35,enabled:true,ratio:1}],[k-w,k-1,{strength:.35,enabled:true,ratio:1}])}
 }
 const geo=surface(positions,uv,tri);mesh(parent,geo,material).frustumCulled=false;
 const pos=geo.attributes.position.array,prev=pos.slice(),rest=pos.slice(),ids=Array.from({length:w*h},(_,i)=>i),springs=[];
 addEdgeElastic({rest2d:flat,elastic},ids,ids.slice(0,w),springs);
 const bend=clothBending(rest.map(x=>x*1000),ids.map(x=>x*3),w);
 let acc=0,clock=0;
 return dt=>{
  acc=Math.min(acc+dt,.07);
  while(acc>=1/60){
   clock+=1/60;acc-=1/60;
   for(let i=w*3;i<pos.length;i+=3){
    const wind=.000035*p.wind*(.65+.4*sin(clock*3+pos[i]*12+pos[i+1]*5));
    for(let j=0;j<3;j++){
     const v=pos[i+j];pos[i+j]+=.96*(v-prev[i+j])+(j===0?wind*.27:j===1?-.00272:-wind);prev[i+j]=v;
    }
   }
   for(let pass=0;pass<5;pass++){
    for(const [a,b,l,k] of springs){
     const i=3*a,j=3*b,x=pos[j]-pos[i],y=pos[j+1]-pos[i+1],z=pos[j+2]-pos[i+2];
     const f=(1-l/Math.max(.00001,Math.hypot(x,y,z)))*(a<w?.96:.48)*Math.min(1,k/3);
     for(let d=0;d<3;d++){const shift=(pos[j+d]-pos[i+d])*f;if(a>=w)pos[i+d]+=shift;pos[j+d]-=shift}
    }
    bend(pos,1,p.stiffness*.0018);
    for(let i=w*3+2;i<pos.length;i+=3)pos[i]=Math.min(pos[i],-.126);
   }
  }
  geo.attributes.position.needsUpdate=true;geo.computeVertexNormals();
 };
}


export function forge(p){
 const scene=new T.Group();scene.name='Mango Forma';
 const bones={},rest={},mats=[];
 function joint(name,b,x,y,z=0){
  const bone=put(b,new T.Bone(),x,y,z);bone.name=name;bones[name]=bone;rest[name]=bone.position.clone();return bone;
 }
 function make(name,color,roughness=.68,metalness=0){
  const m=new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide});mats.push(m);return m;
 }
 const skin=make('Кожа',p.skin),hairMat=make('Волосы',p.hair,.54),line=make('Блики',p.hair);
 line.color.lerp(new T.Color(p.streak),.26);
 const jacket=make('Текстиль',0xffffff,.84);jacket.map=mapped(clothMap(p));
 const trim=make('Отделка',p.trim),denim=make('Брюки',p.pants),boots=make('Обувь',p.boots,.39),sole=make('Подошва','#faf0d7');
 const gold=make('Фурнитура','#f7bb58',.24,.64),zip=make('Молния','#30303d',.38,.25);
 const H=p.height*.01,headH=H*p.head/500;
 const hipsY=H*p.legs/200,body=H-hipsY-headH,waist=p.waist/100,wide=p.shoulder/100;
 const shoulder=body-.073,armL=p.arm*.00278,legL=(hipsY-.095)/2;
 const hips=joint('Hips',scene,0,hipsY),spine=joint('Spine',hips,0,body*.22),chest=joint('Chest',spine,0,body*.34);
 const neck=joint('Neck',chest,0,body*.44-.055);
 const head=joint('Head',neck,0,.055,.009);
 const shoulderY=shoulder-body*.56,hipsW=.088*p.hips/100;
 const topWidth=.158*wide,mid=.132*waist,collar=.077;
 loft(neck,skin,[[-.057,.06,.059],[.04,.049,.052],[.111,.059,.061]]);
 const tail=-(body*.56)-.042,band=Math.max(mid,hipsW+.103);
 loft(chest,jacket,[[tail,band*.99,.105],[tail+.023,band*1.01,.111],[tail+.063,band,.116],[tail+.162,mid,.095],[shoulderY-.076,topWidth*.95,.111,.009],[shoulderY-.014,topWidth*1.095,.095],[shoulderY+.026,topWidth*.92,.089],[shoulderY+.052,collar,.073],[shoulderY+.052,.035,.037]]);
 loft(chest,trim,[[tail-.005,band*1.01,.109],[tail+.024,band*1.018,.114]]);
 loft(chest,trim,[[shoulderY+.028,.085,.085],[shoulderY+.07,.081,.082],[shoulderY+.078,.053,.055]]);
 if(p.outfit!=='knit'){
  curve(chest,zip,[[0,tail,.105],[0,tail+.06,.119],[0,tail+.16,.099],[0,shoulderY-.076,.124],[0,shoulderY-.014,.101],[0,shoulderY+.062,.09]],.0047);
  ring(chest,gold,0,shoulderY+.04,.092,.01,.014,.0027);
  for(const s of [-1,1])curve(chest,trim,[[s*mid*.79,tail+.146,.07],[s*mid*.64,tail+.104,.089],[s*mid*.34,tail+.055,.116]],.005);
  ball(chest,trim,.082,shoulderY-.06,.103,.032,.032,.009);
  ball(chest,zip,.082,shoulderY-.06,.111,.023,.023,.004);
  ball(chest,gold,.082,shoulderY-.06,.115,.012,.012,.004);
 }
 if(p.outfit==='hoodie'){
  ball(chest,jacket,0,shoulderY,-.086,.148,.097,.082);
  for(const s of [-1,1]){curve(chest,sole,[[s*.044,shoulderY+.03,.081],[s*.04,shoulderY-.028,.112],[s*.051,shoulderY-.125,.132]],.003);ball(chest,gold,s*.051,shoulderY-.126,.132,.005,.012,.005)}
 }
 const skirt=p.outfit==='skirt';
 ball(hips,denim,0,-.014,0,hipsW+.066,.103,.09);
 if(skirt)loft(hips,denim,[[-.297,.262,.191],[-.289,.265,.194],[-.115,.205,.145],[-.055,band*.91,.098],[0,band*.89,.098],[.053,mid,.092]],120,.062);
 function sleeve(b,rings,m,a,c,len){
  const obj=loft(b,m,rings),g=obj.geometry;
  b.remove(obj);
  scene.updateMatrixWorld(true);
  const world=b.matrixWorld,idx=[],weights=[];
  for(let i=0;i<g.attributes.position.count;i++){
   const amount=T.MathUtils.smoothstep(-g.attributes.position.getY(i),len-.069,len+.069);
   weights.push(1-amount,amount,0,0);idx.push(0,1,0,0)
  }
  g.applyMatrix4(world);g.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  const sm=new T.SkinnedMesh(g,m);scene.add(sm);
  sm.bind(new T.Skeleton([a,c]));sm.name=a.name+'Cloth';sm.frustumCulled=false;
 }
 for(const s of [-1,1]){
  const side=s>0?'Left':'Right';
  const leg=joint(side+'UpLeg',hips,s*hipsW,0),knee=joint(side+'Leg',leg,0,-legL),foot=joint(side+'Foot',knee,0,-legL);
  sleeve(leg,[[-2*legL,.047,.049],[-1.65*legL,.054,.064,-.006],[-1.4*legL,.06,.072,-.009],[-1.08*legL,.054,.064],[-legL,.054,.063,.004],[-.94*legL,.058,.062,.006],[-.7*legL,.066,.078],[-.28*legL,.082,.092],[-.06,.077,.083],[0,.070,.077],[.037,.042,.052],[.04,0,0]],denim,leg,knee,legL);
  const sh=put(foot,new T.Group());sh.scale.setScalar(p.foot/100);
  loft(sh,boots,[[-.071,.065,.124,.044],[-.05,.067,.125,.044],[-.026,.064,.118,.047],[-.007,.059,.085,.013],[.038,.056,.064],[.083,.059,.064],[.086,.047,.055]]);
  loft(sh,sole,[[-.094,.001,.001,.046],[-.094,.062,.121,.046],[-.086,.068,.129,.046],[-.059,.068,.129,.046],[-.056,.06,.118,.046]]);
  loft(sh,trim,[[.046,.058,.067],[.06,.06,.068]]);
  for(let i=0;i<3;i++)curve(sh,sole,[[-.027,.036-i*.016,.056+i*.018],[0,.038-i*.016,.068+i*.018],[.027,.036-i*.016,.056+i*.018]],.0034);
  const arm=joint(side+'Arm',chest,s*(topWidth+.009),shoulderY),elbow=joint(side+'ForeArm',arm,0,-armL),hand=joint(side+'Hand',elbow,0,-armL*.85);
  sleeve(arm,[[-armL*1.85,.043,.044],[-armL*1.75,.047,.05],[-armL*1.6,.054,.063],[-armL*1.2,.059,.067],[-armL,.059,.064],[-armL*.88,.065,.067],[-armL*.48,.072,.072],[-.057,.073,.078],[-.012,.07,.076],[.02,.059,.066],[.041,.038,.044],[.048,0,0]],jacket,arm,elbow,armL);
  loft(elbow,trim,[[-armL*.85-.012,.043,.047],[-armL*.85+.034,.051,.054]]);
  loft(arm,trim,[[-armL*.55,.074,.074],[-armL*.49,.075,.076]]);
  const palm=put(hand,new T.Group());palm.scale.setScalar(p.hand/100);
  ball(palm,skin,0,-.042,0,.028,.067,.046);
  for(let j=0;j<4;j++){
   const f=joint(side+'Finger'+j,palm,0,-.078,.03-j*.019);
   const len=[.074,.081,.075,.061][j];
   ball(f,skin,0,-len*.45,0,.01,len*.61,.0098,12);
  }
  ball(palm,skin,-s*.007,-.043,.044,.014,.041,.013,14).rotation.x=-.52;
 }
 const portrait=put(head,new T.Group());portrait.scale.set(headH*p.faceWidth/100,headH,headH);
 const face=createAnimeSurface(skin,p);portrait.add(face.group);
 const eyes=createAnimeEyes(face.depth,{gap:p.gap/100,size:p.eyeSize/100});portrait.add(eyes.group);
 const mouth=createAnimeMouth(face.depth);portrait.add(mouth.group);
 const iris=eyeMap(p);
 for(const child of eyes.group.children){
  if(child.name.endsWith(' eye'))child.material.map=iris;
  if(child.name.endsWith(' brow'))child.material.color.set(p.hair);
 }
 const ch={smile:p.smile/100,jawOpen:p.jaw/100,pucker:p.pucker/100,browLeft:p.brow/100,browRight:p.brow/100};
 face.update(ch);mouth.update(ch);
 // Paint blush, freckles and a soft lip tint in vertex colours to preserve them in GLB.
 const g=face.head.geometry,colors=[],v=g.attributes.position,skinColor=skin.color.clone();
 face.head.material=make('Лицо','#ffffff');face.head.material.vertexColors=true;
 for(let j=0;j<v.count;j++){
  const x=abs(v.getX(j)),y=v.getY(j),z=v.getZ(j);
  const c=skinColor.clone();
  // Round the lighting normals independently from the analytic eye and lip sockets.
  const normal=g.attributes.normal,soft=V(v.getX(j)*1.32,y-.418,z).normalize();
  const blended=V().fromBufferAttribute(normal,j).lerp(soft,z>.13?.72:.29).normalize();
  normal.setXYZ(j,blended.x,blended.y,blended.z);
  if(z>.19){
   const blush=Math.exp(-(((x-.216)/.089)**2+((y-.288)/.049)**2));
   c.lerp(new T.Color('#db544a'),p.blush*.010*blush);
   if(p.freckles&&blush>.23&&(j*22637%101)<7)c.multiplyScalar(.77);
   c.lerp(new T.Color(p.lips),.58*Math.exp(-((x/.092)**2+((y-.149)/.022)**2)));
  }
  colors.push(c.r,c.g,c.b);
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 if(p.glasses){
  for(const s of [-1,1]){
   ring(portrait,zip,s*.186,.404,.437,.143,.124,.01);
   curve(portrait,zip,[[s*.323,.42,.437],[s*.363,.422,.37],[s*.372,.404,-.049]],.008);
  }
  curve(portrait,zip,[[-.045,.423,.438],[0,.44,.45],[.045,.423,.438]],.009);
 }
 if(p.earrings)for(const s of [-1,1])ring(portrait,gold,s*.358,.202,-.038,.036,.055,.009);
 const locks=hair(portrait,p,hairMat,line,make);
 const fabric=p.cape?cape(chest,make('Накидка',p.capeColor),p,shoulderY+.024):null;
 const gaze=eyeMotion(247);let lastEyes;
 function blink(dt,pointer,hold=false){
  if(!hold||!lastEyes)lastEyes=p.gaze?gaze(dt,pointer):{x:p.lookX/100,y:p.lookY/100,blink:0};
  const {x,y,blink}=lastEyes;
  eyes.update({...ch,lookX:x,lookY:y,blinkLeft:Math.max(p.blink/100,blink),blinkRight:Math.max(p.blink/100,blink)});
 }
 const lengths={height:p.height,head:headH,hipsY,armL,legL,shoulders:topWidth*2,waist:mid*2};
 blink(0,null);const update=(time,clip,opts=p)=>pose(bones,rest,time,clip,opts);
 update(0,'rest');scene.updateMatrixWorld(true);
 return {scene,bones,locks,lengths,blink,update,fabric,portrait,mats,iris};
}
export const motions={rest:'Поза',idle:'Дыхание',walk:'Ходьба',run:'Бег',wave:'Приветствие',bow:'Поклон',dance:'Танец'};
export const duration=k=>({rest:1,walk:1.2,run:.76,idle:4,wave:3,bow:3.5,dance:3})[k];
export function pose(bones,rest,time,clip,p){
 const a=tau*time/duration(clip),t=sin(a),v=cos(a),w=sin(a*2);
 const walk=clip==='walk',run=clip==='run',steps=run||walk,dance=clip==='dance',idle=clip==='idle',greet=clip==='wave',bow=clip==='bow'?(1-v)/2:0;
 const swing=p.strength*.01;
 bones.Hips.position.y=rest.Hips.y+(steps?(run?.045:.018)*(-cos(a*2)):dance?.026*w:0)*swing;
 bones.Hips.rotation.y=(steps?.127*t:dance?.23*t:0)*swing;
 bones.Spine.rotation.x=rad*p.lean+(.64*bow+(run?.17:0))*swing;
 bones.Spine.rotation.z=(dance?.14*t:0)*swing;
 bones.Chest.rotation.x=idle?.028*t*swing:0;
 bones.Chest.rotation.y=p.twist*rad+(steps?-.205*t:dance?-.29*t:0)*swing;
 bones.Neck.rotation.x=bow*.15;
 bones.Head.rotation.set(rad*p.nod+(idle?.043*v:0),p.turn*rad+(greet?.083*t:dance?.19*v:0),rad*p.tilt+(greet?.091*t:0));
 for(const s of [-1,1]){
  const side=s>0?'Left':'Right',get=n=>bones[side+n];
  const hello=s===-1&&greet;
  get('UpLeg').rotation.set(p[side+'Leg']*rad+(steps?s*t*(run?.88:.5):0)*swing,0,s*(p.spread*rad+(dance?.05*(1-v):0)));
  const knee=(steps?Math.max(0,-s*v)*(run?1.27:.73):dance?.17*(1+w):0)*swing;
  get('Leg').rotation.x=p.knee*rad+knee;
  get('Foot').rotation.x=-(p.knee*rad*.49+knee*.55);
  const arm=hello?Math.min(p[side+'Arm'],14)*rad:p[side+'Arm']*rad;
  get('Arm').rotation.set((steps?-s*t*(run?.79:.47):idle?.036*t:0)*swing,0,s*(arm+(hello?1.23:dance?.87+.54*s*t:idle?.018*v:0)*swing));
  get('ForeArm').rotation.set(-(p.elbow*rad+(run?1.16:steps?.26+.19*s*t:hello?.37:0)*swing),0,s*(hello?1.32+.26*sin(3*a):dance?.72:0)*swing);
  get('Hand').rotation.set(0,hello?1.3:0,hello?.25*w:0);
  for(let i=0;i<4;i++)get('Finger'+i).rotation.z=-s*p.grip*rad;
 }
}
export function disposeAvatar(root){
 const resources=new Set();
 root.traverse(o=>{if(!o.isMesh)return;resources.add(o.geometry);resources.add(o.material);if(o.skeleton)resources.add(o.skeleton);if(o.material.map)resources.add(o.material.map)});
 resources.forEach(r=>r.dispose());
}

