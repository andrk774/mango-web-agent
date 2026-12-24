// Standalone numerical kernels. No UI, GPU, or third-party dependencies.
const check=(value,msg)=>{if(!value)throw Error(msg)};
export class ParamConverter{
 constructor(names,bounds,log=[],fixed={},mode='reject'){
  check(Array.isArray(names)&&names.length>0&&new Set(names).size===names.length&&names.every(x=>typeof x==='string'&&x.trim()),'Имена должны быть непустыми и уникальными');
  check(Array.isArray(bounds)&&names.length===bounds.length,'Размерность параметров');
  check(['reject','clamp','extend'].includes(mode),'Режим выхода за границы');
  check(new Set(log).size===log.length&&[...log,...Object.keys(fixed)].every(x=>names.includes(x)),'Неизвестные параметры');
  this.mode=mode;
  this.rows=names.map((name,i)=>{
   const pair=bounds[i];
   check(Array.isArray(pair)&&pair.length===2&&pair.every(Number.isFinite)&&pair[1]>pair[0]&&Number.isFinite(pair[1]-pair[0]),'Неверные границы '+name);
   const [lo,hi]=pair,L=log.includes(name);
   check(!L||lo>0&&Math.log(hi)>Math.log(lo),'Для логарифма нужен положительный интервал');
   const constant=Object.hasOwn(fixed,name)?fixed[name]:null;
   if(Object.hasOwn(fixed,name))check(constant&&typeof constant.unit==='string'&&constant.unit.trim()&&Number.isFinite(constant.value)&&constant.value>=lo&&constant.value<=hi,'Фиксированное значение и единицы '+name);
   return {name,lo,hi,L,constant}
  })
 }
 bound(x,lo,hi){
  check(Number.isFinite(x),'Нужно конечное число');
  if(this.mode==='reject')check(x>=lo-1e-12&&x<=hi+1e-12,'Выход за интервал');
  return this.mode==='extend'?x:Math.min(hi,Math.max(lo,x))
 }
 encode(full){
  check(full.length===this.rows.length,'Размерность входа');
  const out=[];
  this.rows.forEach(({lo,hi,L,constant},i)=>{
   const a=full[i];if(constant){check(a===constant.value,'Изменена константа');return}
   check(!L||a>0,'Логарифм неположительного числа');
   const x=this.bound(a,lo,hi);out.push(L?(Math.log(x)-Math.log(lo))/(Math.log(hi)-Math.log(lo)):(x-lo)/(hi-lo))
  });return out
 }
 decode(x){
  check(x.length===this.rows.filter(p=>!p.constant).length,'Размерность вектора');let i=0;
  return this.rows.map(({lo,hi,L,constant})=>{
   if(constant)return constant.value;
   const u=this.bound(x[i++],0,1);
   const a=u===0?lo:u===1?hi:L?Math.exp(Math.log(lo)+u*(Math.log(hi)-Math.log(lo))):lo+(hi-lo)*u;
   check(Number.isFinite(a)&&(!L||a>0),'Переполнение преобразования');return a
  })
 }
}
export function pendulum(deg,damping=.33,seconds=8,step=1/240){
 check([deg,damping,seconds,step].every(Number.isFinite)&&Math.abs(deg)<=180&&damping>=0&&damping<=2&&seconds>0&&step>=.0001&&step<=.01&&seconds/step<=100000,'Параметры маятника');
 const w2=9.81/.083,wd=Math.sqrt(w2-damping*damping),a0=deg*Math.PI/180;
 let a=a0,v=0;
 const acc=(x,u)=>-w2*Math.sin(x)-2*damping*u,arr=[];
 for(let i=0;i<=Math.round(seconds/step);i++){
  const t=i*step;
  const lin=a0*Math.exp(-damping*t)*(Math.cos(wd*t)+damping*Math.sin(wd*t)/wd);
  arr.push({t,angle:a*180/Math.PI,linear:lin*180/Math.PI,energy:.083**2*(.5*v*v+w2*(1-Math.cos(a)))});
  const h=step/2,k1=acc(a,v),v2=v+h*k1,k2=acc(a+h*v,v2),v3=v+h*k2,k3=acc(a+h*v2,v3),v4=v+step*k3,k4=acc(a+step*v3,v4);
  a+=step*(v+2*v2+2*v3+v4)/6;v+=step*(k1+2*k2+2*k3+k4)/6
 }
 return arr
}
export function preflight(method,format){
 check(method==='M05'&&format==='MangoFit1','У этого метода нет восстановления из выбранного формата. Нужен снимок M05 с состоянием генератора.')
}
function loss(converter,x,target){
 const [deg,b]=converter.decode(x),trace=pendulum(deg,b,8,1/120);
 return target.reduce((sum,a,i)=>sum+(trace[(i+1)*60].angle-a)**2,0)/16
}
export class Fit{
 constructor(target,saved){
  this.converter=new ParamConverter(['angle','damping','length'],[[0,55],[.01,2],[.01,1]],['damping'],{length:{value:.083,unit:'m'}});
  if(saved){
   preflight(saved.method,saved.format);
   check(Number.isInteger(saved.iteration)&&saved.iteration>=0&&saved.iteration<=1e7&&Number.isInteger(saved.seed)&&saved.seed>=0&&saved.seed<=4294967295&&Number.isFinite(saved.error)&&saved.error>=0&&Array.isArray(saved.x),'Повреждён снимок');
   this.converter.decode(saved.x);target=saved.target
  }
  check(Array.isArray(target)&&target.length===16&&target.every(a=>Number.isFinite(a)&&Math.abs(a)<=180),'Нужно 16 углов');
  if(saved){
   const expected=saved.iteration===0?1e8:loss(this.converter,saved.x,target);
   check(Math.abs(saved.error-expected)<=1e-8*Math.max(1,expected),'Ошибка снимка не соответствует данным.');
  }
  this.state=saved?structuredClone(saved):{format:'MangoFit1',method:'M05',target:target.slice(),iteration:0,seed:424242,x:[.5,.5],error:1e8}
 }
 random(){const s=this.state;s.seed=(Math.imul(1664525,s.seed)+1013904223)>>>0;return s.seed/4294967296}
 run(n){
  const s=this.state;
  check(Number.isSafeInteger(n)&&n>=0&&s.iteration+n<=1e7,'Неверное число итераций');
  for(let j=0;j<n;j++){
   const x=s.x.map(a=>s.iteration%5?Math.max(0,Math.min(1,a+(this.random()-.5)*.6/(1+s.iteration/100))):this.random());
   const mse=loss(this.converter,x,s.target);
   if(mse<s.error){s.error=mse;s.x=x}
   s.iteration++
  }
  return this.converter.decode(s.x)
 }
 snapshot(){return structuredClone(this.state)}
}
export function byVolume(parts,min){
 check(Number.isFinite(min)&&min>=0,'Минимальный объём должен быть неотрицательным.');
 return parts.filter(p=>p.dims.reduce((a,b)=>a*b,1)>=min)
}
