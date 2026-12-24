import {Fit} from './maths.js';
export function plot($,trace,hz,t){
 const c=$('optics'),ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);
 const exposures=['exA','exB'].map(k=>Math.min(90,Math.max(1,+$(k).value||1)));
 for(let j=0;j<2;j++){
  ctx.save();ctx.translate(170+320*j,140);ctx.fillStyle='#202e3e';ctx.beginPath();ctx.arc(0,0,119,0,Math.PI*2);ctx.fill();
  for(let i=0;i<64;i++){
   ctx.save();ctx.rotate(-2*Math.PI*hz*(t-exposures[j]*i/63000));ctx.fillStyle='rgba(255,175,82,.09375)';ctx.fillRect(29,-12,80,24);ctx.restore()
  }
  ctx.fillStyle='#ff7530';ctx.beginPath();ctx.arc(0,0,21,0,Math.PI*2);ctx.fill();ctx.restore()
 }
 $('opticalRead').textContent='Кадр '+t.toFixed(3)+' с   ·   '+exposures.map(ms=>(ms*hz*.36).toFixed(1)+'°').join('  /  ');
 const p=$('chart').getContext('2d');p.clearRect(0,0,660,180);
 for(const key of ['angle','linear']){
  p.beginPath();p.strokeStyle=key==='angle'?'#d55011':'#007972';p.lineWidth=3;
  trace.forEach(s=>p.lineTo(8+s.t*80,90-s[key]*1.45));p.stroke()
 }
}
export function fitting($,get,download){
 let fit;
 const show=()=>{const [a,b]=fit.run(0),s=fit.state;$('fitResult').textContent='Итерация '+s.iteration+' · '+a.toFixed(3)+'° · затухание '+b.toFixed(4)+' · RMS '+Math.sqrt(s.error).toFixed(4)+'°'};
 const msg=e=>$('fitResult').textContent=e.message;
 $('fromTrace').onclick=()=>{$('samples').value=get().filter((_,i)=>i>0&&i%120===0).map(s=>s.angle.toFixed(5)).join(' ');fit=null};
 $('samples').oninput=()=>fit=null;
 $('optimise').onclick=()=>{try{if(!fit)fit=new Fit($('samples').value.trim().split(/\s+/).map(Number));fit.run(100);show()}catch(e){msg(e)}};
 $('fitSave').onclick=()=>{if(fit)download(JSON.stringify(fit.snapshot()),'M05-fit.json');else msg(Error('Сначала выполните подбор.'))};
 $('fitOpen').onclick=()=>$('fitFile').click();
 $('fitFile').onchange=async e=>{
  try{const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>65536)throw Error('Нужен снимок M05');fit=new Fit(null,JSON.parse(await f.text()));$('samples').value=fit.state.target.join(' ');show()}
  catch(e){msg(e)}
 }
}
