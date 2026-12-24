// One model for the 3D renderer, flat view and offline diagnostic.
export const defaults=[1,32,3,23,25];
export const ranges=[
 ['Quiver','Секции основания',1,3,1,' шт.','Модульность и ведомость деталей'],
 ['Soft Quadrotor','Сгиб звеньев',0,85,1,'°','Две поворотные консоли'],
 ['Single Propeller','Вращение диска',0,6,.25,' об/с','Диск с цветной меткой на оси'],
 ['Learning to Throw','Угол подвеса',0,55,1,'°','Затухание маятника на оси'],
 ['Phantom Twist','Выдержка камеры',1,90,1,' мс','Наложение восьми положений метки']
];
export const span=(v,l)=>2*(63+(l-1)*Math.cos(v[1]*Math.PI/180));
export const turn=(speed,ms)=>speed*360*(ms/1000);
export const phase=(speed,t)=>speed*t*360%360;
export const between=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const valid=v=>Array.isArray(v)&&v.length===5&&ranges.every(([, ,lo,hi,step],i)=>between(v[i],lo,hi)&&Number.isInteger((v[i]-lo)/step));
const exposures=v=>Array.isArray(v)&&v.length===2&&[0,1].every(i=>between(v[i],1,90));
const nameOK=s=>typeof s==='string'&&s.trim().length>0&&s.length<=40&&!/[\u0000-\u001f\u007f]/.test(s);
export function savedName(s,cases){
 if(!nameOK(s))throw Error('Имя варианта должно содержать от 1 до 40 знаков.');
 if(cases.some(c=>c.name===s.trim()))throw Error('Выберите другое имя.');
 return s.trim()
}
export function readState(x){
 const limits=c=>c&&valid(c.values)&&between(c.length,50,175)&&between(c.damping,0,2)&&between(c.t,0,8)&&exposures(c.exposures);
 const normalize=c=>({values:c.values,length:c.length??105,damping:c.damping??.33,t:c.t,exposures:c.exposures??[5,65]});
 if(!x||x.format!=='MangoBench1'||!limits(normalize(x)))throw Error('Повреждены параметры стенда.');
 const next={...normalize(x),reference:x.reference??null,refLength:x.refLength??105,refTime:x.refTime??null,refDamping:x.refDamping??null,
   slots:x.slots??[null,null,null],scenarios:[]};
 if((next.reference!==null&&!valid(next.reference))||!between(next.refLength,50,175)||
    (next.refTime!==null&&!between(next.refTime,0,8))||(next.refDamping!==null&&!between(next.refDamping,0,2)))
   throw Error('Повреждён замер A.');
 if(!Array.isArray(next.slots)||next.slots.length!==3||!next.slots.every(s=>s===null||typeof s==='string'&&s.length>0))throw Error('Повреждены кассеты.');
 const cases=x.scenarios??[];
 if(!Array.isArray(cases)||cases.length>20)throw Error('Неверный список сценариев.');
 for(const c of cases){
   if(!c||!limits({...c,exposures:c.exposures??[5,65]}))throw Error('Неверный сценарий.');
   next.scenarios.push({...normalize(c),name:savedName(c.name,next.scenarios)})
 }
 return next
}
export function csvLabel(name){
 return '"'+name.replace(/^(?=[\s\uFEFF]*[=+@-])/,"'").replaceAll('"','""')+'"'
}
