import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export const forms=[
 ['robot','Робот','Оранжевый робот с голубыми глазами и короткими ногами','<rect x="5" y="4" width="22" height="13" rx="5" fill="#ff7543"/><rect x="8" y="7" width="16" height="7" rx="3" fill="#28313e"/><path stroke="#8cffff" d="M13 9v3m6-3v3"/><rect x="9" y="18" width="14" height="9" rx="2" fill="#ff7543"/><path d="M6 19v7m20-7v7M11 27v3m10-3v3"/>'],
 ['box','Ящик','Синий контейнер с защитными уголками','<path fill="#6a9fdf" d="M3 10l13-7 13 7v14l-13 6-13-6z"/><path d="M3 10l13 6 13-6M16 30V16M9 7l13 6v7l-3 1v-7L6 9" fill="#b5dbfc"/>'],
 ['barrel','Бочка','Красная металлическая бочка','<path fill="#f77753" d="M7 7v19c0 6 18 6 18 0V7z"/><ellipse cx="16" cy="7" rx="9" ry="4" fill="#ef947e"/><path d="M6 13q10 5 20 0M6 21q10 5 20 0"/>'],
 ['vase','Ваза','Белая керамическая ваза с узким горлом','<path fill="#ded5ed" d="M11 3h10c-4 9 5 11 5 18s-5 9-10 9S6 28 6 21 15 12 11 3Z"/><path d="M7 18h18M6 21h20"/>'],
 ['tree','Ель','Зелёная ель из трёх ярусов','<path fill="#87c9a6" d="M16 2l8 12h-4l6 7h-4l6 6H4l6-6H6l6-7H8z"/><path d="M16 27v4"/>'],
 ['crystal','Кристалл','Фиолетовый кристалл с тремя вершинами','<path fill="#b89afd" d="M5 11l9 7V6l5-5 5 7-2 11 6-6-1 10-11 8-10-9z"/><path d="M14 18l2 13 6-12M14 6l4 5 6-3m-6 3-2 20"/>']
];
export function parse(text){
 const id=[['robot',/робот|дроид|robot|bot|android/i],['box',/ящик|контейнер|куб|бокс|box|crate|container|cube/i],['barrel',/бочк|бочка|бак|barrel|drum/i],['vase',/ваз|бутыл|сосуд|vase|bottle/i],['tree',/дерев|елк|ёлк|сосн|ель|tree|pine/i],['crystal',/кристалл|алмаз|crystal|gem/i]].find(s=>s[1].test(text))?.[0];
 if(!id)throw Error('Быстрый режим знает шесть форм ниже. Для свободного описания выберите Shap-E.');
 let col=[[/оранж|orange/i,'#fa6222'],[/красн|red\b/i,'#da3842'],[/син(и|я|е)|blue/i,'#3676d3'],[/зелен|зелён|green/i,'#23916b'],[/желт|жёлт|yellow/i,'#f8af22'],[/фиолет|purple/i,'#8d61d3'],[/бел|white/i,'#efede6'],[/чёр|черн|black/i,'#252d3b']].find(s=>s[0].test(text));
 return {id,color:col?.[1],tall:/высок|tall/i.test(text),metal:/металл|metal|сталь|хром/i.test(text)};
}
export function build(id,color,tall=false,metallic=false){
 const root=new T.Group();
 const paint=(name,c,m=.1,r=.37)=>{const mat=new T.MeshStandardMaterial({color:c,metalness:m,roughness:r});mat.name=name;return mat};
 const main=paint('Shell',color||({box:'#3676d3',robot:'#fa6222',barrel:'#da3842',vase:'#efede6',tree:'#23916b',crystal:'#8d61d3'})[id],metallic?.75:.16,metallic?.26:.37);
 const dark=paint('Gasket','#242c38',.34),iron=paint('Titanium','#707e8a',.66,.28),light=paint('Ivory','#f6ecd5',.18),glass=paint('Visor','#0b1725',.38,.19),aqua=paint('Diode','#42f6ff',.1,.25);
 aqua.emissive.setHex(0x18eaff);aqua.emissiveIntensity=1.7;
 function part(g,m,x,y,z,rz=0,rx=0){
   const item=new T.Mesh(g,m);item.position.set(x,y,z);item.rotation.set(rx,0,rz);item.name=m.name+'_'+root.children.length;root.add(item);return item;
 }
 const box=(w,h,d,r,m,...a)=>part(new RoundedBoxGeometry(w,h,d,r>.09?4:2,r),m,...a);
 const cyl=(rt,rb,h,m,x,y,z,rz=0,rx=0,n=32)=>part(new T.CylinderGeometry(rt,rb,h,n),m,x,y,z,rz,rx);
 const ball=(r,m,x,y,z)=>part(new T.SphereGeometry(r,24,16),m,x,y,z);
 const pi=Math.PI;
 if(id==='robot'){
  box(1.22,1.09,.82,.25,main,0,1.24,0);
  box(1.06,.48,.71,.11,dark,0,.82,0);
  box(1.14,.74,.32,.16,light,0,1.23,.305);
  box(.95,.53,.16,.095,main,0,1.23,.422);
  box(.46,.29,.085,.045,dark,-.135,1.25,.51);
  for(let i=0;i<4;i++)box(.04,.145,.02,.009,i===3?iron:aqua,-.252+i*.078,1.25,.556);
  cyl(.091,.091,.08,iron,.259,1.25,.5,0,pi/2);
  cyl(.054,.054,.03,light,.259,1.25,.548,0,pi/2);
  for(let j=0;j<3;j++)box(.32,.041,.1,.017,dark,0,.77+.072*j,.35);
  cyl(.36,.36,.33,iron,0,1.81,0);
  box(1.94,1.255,1.35,.35,main,0,2.482,0);
  box(1.806,1.107,1.12,.285,light,0,2.451,.175);
  box(1.696,.993,1.064,.265,dark,0,2.452,.246);
  box(1.553,.865,.895,.24,glass,0,2.46,.385);
  for(const k of [-1,1]){
   box(.158,.354,.072,.078,aqua,k*.317,2.50,.836);
   box(.48,.08,.26,.03,dark,k*.46,3.08,0);
   cyl(.345,.345,.216,dark,k*.971,2.425,0,pi/2);
   cyl(.285,.285,.177,iron,k*1.039,2.425,0,pi/2);
   cyl(.234,.234,.13,main,k*1.117,2.425,0,pi/2);
   cyl(.143,.143,.04,light,k*1.18,2.425,0,pi/2);
   cyl(.086,.086,.045,dark,k*1.2,2.425,0,pi/2);
   ball(.233,dark,k*.628,1.517,-.01);
   box(.405,.474,.65,.155,main,k*.76,1.487,.01,k*.18);
   cyl(.149,.149,.32,iron,k*.838,1.184,.03,k*.18);
   box(.41,.505,.54,.124,main,k*.887,1,.088,k*.14);
   box(.403,.12,.53,.054,light,k*.908,.885,.088,k*.14);
   ball(.178,dark,k*.93,.676,.1);
   for(let a=-1;a<=1;a++)box(.102,.223,.225,.05,iron,k*.93+a*.102,.605,.17,k*.1);
   cyl(.176,.176,.47,iron,k*.35,.54,0);
   cyl(.222,.222,.16,dark,k*.35,.49,0);
   box(.57,.374,.79,.13,main,k*.35,.269,.08);
   box(.56,.2,.38,.08,light,k*.35,.216,.308);
   box(.615,.15,.87,.065,dark,k*.35,.074,.08);
   for(const j of [-1,1])cyl(.029,.029,.033,iron,.678*k,2.45+j*.386,.737,0,pi/2,10);
  }
  cyl(.079,.108,.136,dark,.704,3.099,-.149);
  cyl(.027,.027,.34,iron,.743,3.304,-.149,-.2);ball(.089,main,.778,3.49,-.149);
  box(.19,.034,.04,.015,aqua,0,2.259,.834);
  box(.94,.84,.42,.12,dark,0,1.3,-.49);
  for(let j=-1;j<=1;j++)box(.77,.065,.2,.023,iron,0,1.3+j*.158,-.63);
 }else if(id==='box'){
  box(2.45,1.95,1.85,.12,main,0,1,0);
  for(let k of [-1,1]){
   for(let j of [-1,1]){
    if(j===1){
    box(.24,2.08,1.99,.06,dark,k*1.049,1,0);
    box(2.6,.22,2.02,.045,iron,0,1+k*.896,0);
    box(.118,1.71,1.92,.03,iron,k*.674,1,0);}
    for(let v of [-1,1])box(.42,.4,.42,.074,dark,k*1.09,1+v*.859,j*.82);
    if(k===1){
    box(.73,.38,.12,.035,light,0,1,j*.929);
    for(let m=0;m<3;m++)box(.1,.287,.047,.01,dark,-.2+m*.2,1,j*.99,-.283);
    }
   }
  }
 }else if(id==='barrel'){
  cyl(.78,.78,2,main,0,1,0);
  for(const y of [.05,.56,1.44,1.95])cyl(.829,.829,.085,iron,0,y,0);
  cyl(.787,.787,.35,light,0,1,0);cyl(.11,.11,.085,dark,.43,2.03,.19);
 }else if(id==='tree'){
  cyl(.18,.24,.77,paint('Trunk','#774d35'),0,.36,0,0,0,10);
  for(let i=0;i<3;i++)cyl(0,1.1-i*.158,1.6,main,0,1.34+i*.61,0,0,0,10);
 }else if(id==='crystal'){
  for(const i of [-1,0,1]){const g=new T.OctahedronGeometry(1);g.scale(.499,i===0?1.59:1.02,.516);part(g,main,i*.62,i===0?1.34:.87,Math.abs(i)*.18,-i*.38)}
 }else{
  const arr=[[0,0],[.52,0],[.54,.07],[.61,.24],[.75,.52],[.81,.82],[.75,1.1],[.55,1.39],[.31,1.64],[.25,1.86],[.29,2.1],[.35,2.18],[.35,2.26],[.272,2.26],[.193,2.07],[.169,1.86],[.25,1.575],[.48,1.32],[.68,1.02],[.72,.82],[.64,.46],[.449,.14],[0,.14]];
  part(new T.LatheGeometry(arr.map(a=>new T.Vector2(...a)),64),main,0,0,0);
 }
 if(tall)root.scale.y=1.27;
 root.userData.main=main;return root;
}
