/* Mango Video Studio — seconds on the timeline, source offsets in media seconds. */
'use strict';
(() => {
 const limit=180, bytes=120*1024**2, lanes=['Видео','Слой','Музыка','Голос','Титры','Субтитры'];
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), round=n=>Math.round(n*1000)/1000;
 const end=c=>round(c.start+c.len);
 const duration=p=>p.clips.reduce((a,c)=>Math.max(a,end(c)),0);
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
 const check=(v,msg='Проверьте файл проекта или значения клипа.')=>{if(!v)throw Error(msg)};
 const empty=()=>({version:382,name:'Мой монтаж',ratio:'16:9',color:'#10121b',clips:[]});
 const defaults={asset:'',lane:0,start:0,len:3,offset:0,speed:1,volume:1,x:0,y:0,zoom:1,fit:'cover',
   mask:'none',effect:'none',key:'',threshold:.3,transition:'cut',opacity:1,fade:0,text:'',font:7,ink:'#ffffff',style:'label'};
 const clip=(values={})=>({...defaults,id:uid(),...values});
 const layout=(ratio,res)=>{
   const short=Number(res);
   check([360,540,720,1080].includes(short));
   const wide=Math.round(short*16/9);
   return ratio==='9:16'?[short,wide]:ratio==='1:1'?[short,short]:[wide,short];
 };
 function validate(p,assets){
   const color=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
   check(p?.version===382&&['16:9','9:16','1:1'].includes(p.ratio)&&color(p.color));
   check(typeof p.name==='string'&&p.name.length<=72&&Array.isArray(p.clips)&&p.clips.length<=240);
   const ids=new Set();
   for(const c of p.clips){
     check(c&&typeof c.id==='string'&&/^[a-f0-9]{24}$/.test(c.id)&&!ids.has(c.id));
     ids.add(c.id);
     const num=(k,a,b)=>check(Number.isFinite(c[k])&&c[k]>=a&&c[k]<=b);
     num('lane',0,5);num('start',0,limit);num('len',.05,limit);num('offset',0,3600);
     num('speed',.25,4);num('volume',0,2);num('x',-100,100);num('y',-100,100);num('zoom',.1,6);
     num('font',2,24);num('threshold',.01,1);num('opacity',0,1);num('fade',0,5);
     check(Number.isInteger(c.lane)&&end(c)<=limit,'Монтаж ограничен тремя минутами.');
     check(typeof c.text==='string'&&c.text.length<=320&&color(c.ink)&&(c.key===''||color(c.key)));
     check(['none','circle','round','diamond'].includes(c.mask)&&['cover','contain'].includes(c.fit));
     check(['none','mono','sepia','bright','blur','cool','contrast'].includes(c.effect));
     check(['cut','fade','wipe','slide'].includes(c.transition)&&['label','paper','list','plain','red'].includes(c.style));
     if(c.lane>=4) check(c.asset==='');
     else {
       const a=assets.get(c.asset);
       check(a&&(c.lane<2?['image','video'].includes(a.kind):a.kind==='audio'),'Неверная дорожка или отсутствует файл.');
       check(a.kind==='image'||c.offset+c.len*c.speed<=a.length+.008,'Фрагмент выходит за пределы исходника.');
     }
   }
   for(let lane=0;lane<lanes.length;lane++){
     let t=0;
     for(const c of p.clips.filter(c=>c.lane===lane).sort((a,b)=>a.start-b.start)){
       check(c.start>=t-.0001,'На этой дорожке уже есть клип. Сдвиньте его или выберите другую дорожку.');
       t=end(c);
     }
   }
   return p;
 }
 function split(p,c,time){
   const at=round(time-c.start);
   check(at>=.05&&round(c.len-at)>=.05,'Установите курсор внутри клипа.');
   const other=clip({...c,id:uid(),start:round(c.start+at),len:round(c.len-at),offset:c.offset+at*c.speed,transition:'cut'});
   c.len=at;p.clips.push(other);return other;
 }
 function trim(c,time,left){
   const at=round(time-c.start);
   check(at>=.05&&round(c.len-at)>=.05,'Установите курсор внутри клипа.');
   if(left){c.start=round(time);c.offset+=at*c.speed;c.len=round(c.len-at)}
   else c.len=at;
 }
 function pack(p,lane){
   let pos=0;
   p.clips.filter(c=>c.lane===lane).sort((a,b)=>a.start-b.start).forEach(c=>{c.start=pos;pos=end(c)});
 }
 // A split is not a new transition. The source and timeline must both be
 // contiguous. Moving, trimming or setting a new effect breaks the span.
 function spans(p,audio=false){
   const ranges=new Map();
   let prev,span;
   for(const c of [...p.clips].sort((a,b)=>a.lane-b.lane||a.start-b.start)){
     const joined=prev&&c.lane===prev.lane&&c.asset===prev.asset&&c.speed===prev.speed&&
       c.start===end(prev)&&Math.abs(c.offset-prev.offset-prev.len*prev.speed)<.00001&&
       (audio?c.fade===prev.fade:c.transition==='cut'&&c.text===prev.text&&c.style===prev.style);
     if(!joined)span={start:c.start,transition:c.transition};
     span.end=end(c);
     ranges.set(c,span);prev=c;
   }
   return ranges;
 }
 // Only local audio buffers enter the mix. Preview, export and recognition share clip timing.
 async function mix(p,assets,rate=44100,only=null){
   const clips=p.clips.filter(c=>(!only||only===c.id)&&c.asset&&assets.get(c.asset)?.audio&&c.volume>0);
   if(!clips.length)return null;
   const ranges=spans(p,true);
   const context=new OfflineAudioContext(rate===16000?1:2,Math.ceil(duration(p)*rate),rate);
   for(const c of clips){
     const node=context.createBufferSource(),g=context.createGain(),v=g.gain;
     node.buffer=assets.get(c.asset).audio;node.playbackRate.value=c.speed;
     node.connect(g);g.connect(context.destination);
     const {start,end:until}=ranges.get(c),fade=Math.min(c.fade,(until-start)/2);
     v.setValueAtTime(fade?0:c.volume,start);
     if(fade){
       v.linearRampToValueAtTime(c.volume,start+fade);
       v.setValueAtTime(c.volume,until-fade);v.linearRampToValueAtTime(0,until);
     }
     node.start(c.start,c.offset);node.stop(end(c));
   }
   return context.startRendering();
 }
 window.VideoCore382={clamp,round,check,uid,limit,bytes,lanes,empty,clip,end,duration,layout,validate,split,trim,pack,spans,mix};
})();
