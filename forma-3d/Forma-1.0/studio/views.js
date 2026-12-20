import {zipSync,strToU8} from 'fflate';
import {download} from './mesh.js';
const $=id=>document.getElementById(id);
const sides={front:'Спереди',right:'Справа',back:'Сзади',left:'Слева',top:'Сверху',bottom:'Снизу',depth:'Глубина',mask:'Маска'};
const mattes={alpha:'Альфа-канал',plain:'Однотонный фон',none:'Весь кадр',u2netp:'U²-NetP'};
let report,capture;
export function setReport(data,render){
 capture=render;
 report=data;
 $('openReport').hidden=!report;
 $('viewGrid').replaceChildren();
 $('saveReport').onclick=null;
 $('resultViews').onclick=$('rawViews').onclick=null;
 if(!data)return;
}
function present(){
 const data=report;
 const final=capture();
 const files={...final,depth:data.depth,mask:data.mask};
 $('viewGrid').replaceChildren();
 function select(finished){
   $('viewGrid').classList.toggle('final',finished);
   $('rawViews').setAttribute('aria-pressed',String(!finished));
   $('resultViews').setAttribute('aria-pressed',String(finished));
   $('viewNote').textContent=(finished?'Шесть видов текущей модели. Скрытые стороны восстановлены приблизительно.':'Первичный прогноз до коррекции профиля и глубины. Снимок был только один.')+' Светлые участки карты ближе к камере.';
   for(const el of $('viewGrid').querySelectorAll('img[data-frame]')){
      el.src=(finished?final:data.frames)[el.dataset.frame];
   }
 }
 $('resultViews').onclick=()=>select(true);
 $('rawViews').onclick=()=>select(false);
 for(const [key,name] of Object.entries(sides)){
   const figure=document.createElement('figure');
   const img=new Image();img.alt=name;if(key in final)img.dataset.frame=key;else img.src=files[key];
   const caption=document.createElement('figcaption');caption.textContent=name;
   figure.append(img,caption);$('viewGrid').append(figure);
 }
 select(true);
 $('maskMethod').textContent=mattes[data.matte];
 $('profileResult').textContent=data.enclosure!=null?'Футляр · оценка глубины':data.roundBody?'Круглый профиль':'Свободная форма';
 $('usedDepth').textContent=data.depthApplied?'Глубина учтена':'Глубина только для просмотра';
 $('sideStatus').textContent=data.sideAccepted?'Боковой прогноз учтён':'Боковой прогноз отклонён';
 $('sideStatus').classList.toggle('uncertain',!data.sideAccepted);
 $('matchText').textContent=data.sideEmpty?'Не удалось построить поверхность сбоку':(data.matte==='none'?'Сходство с исходной сеткой':'Сходство с маской спереди')+' · '+Math.round(100*data.sideIoU)+' %';
 $('saveReport').onclick=()=>{
   const entries={};
   for(const [key,src] of Object.entries(files)){
      if(!src.startsWith('data:image/png;base64,'))continue;
      entries[key+'.png']=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));
   }
   for(const [key,src] of Object.entries(data.frames)){
      entries['prediction/'+key+'.png']=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));
   }
   const {frames,depth,mask,...metrics}=data;
   metrics.editorDepthPercent=Number($('zFactor').value);
   entries['report.json']=strToU8(JSON.stringify({type:'single-photo predictions',...metrics},null,2));
   download(zipSync(entries,{level:0}),'Forma-views.zip','application/zip');
 };
}
$('openReport').onclick=()=>{if(report){present();$('viewReport').showModal()}};
$('closeReport').onclick=()=>$('viewReport').close();

