// Timeline math and file validation. All times are in seconds, key positions are normalized.
'use strict';
window.Motion374 = (() => {
 const ratios={'16:9':[960,540],'9:16':[540,960],'1:1':[864,864]};
 const motions={pan:'Панорама',draw:'Прорисовка',zoom:'Приближение',rise:'Появление',still:'Без движения'};
 const max=18, limit=120;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const duration=p=>p.scenes.reduce((n,s)=>n+s.seconds,0);
 const start=(p,i)=>duration({scenes:p.scenes.slice(0,i)});
 function at(p,t){
   let offset=0;
   for(const [i,s] of p.scenes.entries()){
     if(t<offset+s.seconds || i===p.scenes.length-1)
       return {i,s,offset,u:clamp((t-offset)/s.seconds,0,1)};
     offset+=s.seconds;
   }
 }
 function camera(keys,t){
   let a={t:0,x:0,y:0,z:1};
   for(const b of keys){
     if(t<b.t){
       const p=clamp((t-a.t)/(b.t-a.t),0,1),v=p*p*(3-2*p);
       return {x:a.x+(b.x-a.x)*v,y:a.y+(b.y-a.y)*v,z:a.z+(b.z-a.z)*v};
     }
     a=b;
   }
   return {...a};
 }
 function validate(p){
   const art=window.MangoArt374;
   function check(b){if(!b)throw Error('Проверьте формат проекта, сцены и длительность до 120 секунд.')}
   function str(v,len){check(typeof v==='string'&&v.length<=len);return v}
   function num(v,a,b){check(Number.isFinite(v)&&v>=a&&v<=b);return v}
   check(p&&p.version===1&&Object.hasOwn(ratios,p.ratio)&&Array.isArray(p.scenes)&&p.scenes.length>0&&p.scenes.length<=max);
   const result={version:1,ratio:p.ratio,name:str(p.name,64),transition:['fade','wipe','cut'].includes(p.transition)?p.transition:'cut',captions:p.captions!==false,
    scenes:p.scenes.map(s=>{
     check(s&&art.styles.some(a=>a.id===s.style)&&art.subjects.some(a=>a.id===s.subject)&&Object.hasOwn(motions,s.motion));
     check(Array.isArray(s.keys)&&s.keys.length<=32&&Array.isArray(s.values)&&s.values.length<=12);
     return {text:str(s.text,260),title:str(s.title,70),subject:s.subject,style:s.style,motion:s.motion,
       seconds:num(s.seconds,.4,120),seed:num(s.seed,0,2147483647),values:s.values.map(v=>num(v,-1000000,1000000)),
       keys:s.keys.map((k,i)=>{check(k&&(!i||k.t>s.keys[i-1].t));return {t:num(k.t,0,1),z:num(k.z,1,3),x:num(k.x,-1,1),y:num(k.y,-1,1)}})};
    })};
   check(duration(result)<=limit+.00001);
   return result;
 }
 function plan(input,style){
   const lines=input.split(/\n+/).flatMap(line=>line.includes('|')?[line]:line.split(/(?<=[.!?…])\s+(?=[А-ЯЁA-Z0-9])/u)).map(l=>l.trim()).filter(Boolean);
   if(!lines.length)throw Error('Введите текст для ролика.');
   if(lines.length>max||lines.some(t=>t.slice(t.indexOf('|')+1).trim().length>260))throw Error('Допустимо до 18 сцен, в каждой до 260 знаков. Разделите длинный текст.');
   const art=window.MangoArt374;
   return lines.map((line,i)=>{
     const pos=line.indexOf('|');
     const text=pos>0?line.slice(pos+1).trim():line;
     if(!text||pos>70)throw Error('Укажите короткий заголовок до 70 знаков и текст после черты.');
     const title=pos>0?line.slice(0,pos).trim():text.split(/\s+/).slice(0,5).join(' ').slice(0,55).replace(/[.,:;!?]+$/,'');
     const values=(text.replace(/\b\d{1,4}[:\/.]\d{1,2}(?:[.\/]\d{2,4})?\b/g, m=>m.split('.').length===2&&!m.includes(':')&&!m.includes('/')?m:'').match(/[-−+]?\d+(?:[.,]\d+)?/g)||[]).slice(0,12).map(v=>clamp(+v.replace(',','.').replace('−','-'),-1000000,1000000));
     let subject=art.suggest(text+' '+title);
     if(!art.subjects.some(a=>a.id===subject))subject='mountain';
     if(values.length>=2 && /%|₽|руб|рост |данные|показател|на график|выручк|температур|chart|profit/i.test(text))subject='chart';
     return {title,text,style:style||art.styles[0].id,subject,seed:107+i*523,keys:[],values,
       motion:['chart','diagram','board'].includes(subject)?'draw':['pan','draw','zoom','rise'][i%4],
       seconds:clamp(Math.ceil(text.length/14),3,16)};
   });
 }
 function caption(s,u){
   const words=s.text.trim().split(/\s+/),groups=[];
   for(let w of words){
     while(w.length>30){groups.push(w.slice(0,30));w=w.slice(30)}
     const i=groups.length-1;
     if(i<0||groups[i].length+w.length>31)groups.push(w);else groups[i]+=' '+w;
   }
   return groups[Math.min(groups.length-1,Math.floor(u*groups.length))]||'';
 }
 const layers=new WeakMap();
 function frame(ctx,p,time,editing=false){
   const {i,s,u}=at(p,time);
   shot(ctx,p,s,u);
   if(editing||!p.transition||p.transition==='cut'||i===p.scenes.length-1)return;
   const part=1-((1-u)*s.seconds)/Math.min(.38,s.seconds*.28);
   if(part<=0)return;
   const w=ctx.canvas.width,h=ctx.canvas.height;
   let layer=layers.get(ctx);
   if(!layer){
     layer=document.createElement('canvas');
     layers.set(ctx,layer);
   }
   if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h}
   shot(layer.getContext('2d'),p,p.scenes[i+1],0);
   const eased=part*part*(3-2*part);
   ctx.save();
   if(p.transition==='wipe'){
     ctx.beginPath();ctx.rect(0,0,w*eased,h);ctx.clip();
   }else ctx.globalAlpha=eased;
   ctx.drawImage(layer,0,0);
   ctx.restore();
 }
 function shot(ctx,p,s,u){
   const w=ctx.canvas.width,h=ctx.canvas.height;
   const cam=camera(s.keys,u);
   ctx.save();ctx.fillStyle='#18191f';ctx.fillRect(0,0,w,h);
   ctx.translate(-w*(cam.z-1)*(1+cam.x)/2,-h*(cam.z-1)*(1+cam.y)/2);
   ctx.scale(cam.z,cam.z);
   window.MangoArt374.draw(ctx,{...s,width:w,height:h},u);
   ctx.restore();
   ctx.save();
   const g=ctx.createLinearGradient(0,h*.44,0,h);
   g.addColorStop(0,'#08081500');g.addColorStop(1,'#05061bc9');
   ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
   const unit=Math.min(w,h),pad=w*.065;
   const rise=s.motion==='still'?1:1-Math.pow(1-Math.min(u*4,1),3);
   const line=s.title.trim(), show=p.captions && s.text.trim()!==line;
   const bottom=h-(show?.19:.12)*h;
   ctx.translate(0,unit*.055*(1-rise));ctx.globalAlpha=.7+.3*rise;
   ctx.fillStyle='#fff';ctx.textBaseline='alphabetic';
   ctx.shadowColor='#12152a55';ctx.shadowBlur=unit*.018;
   let fs=unit*.092,parts=[];
   while(fs>=unit*.041){
     ctx.font='bold '+fs+'px Arial, sans-serif';
     parts=[];
     for(const word of line.split(/\s+/)){
       const j=parts.length-1;
       if(j>=0&&ctx.measureText(parts[j]+' '+word).width<w-2*pad)parts[j]+=' '+word;else parts.push(word);
     }
     if(parts.length<=3&&parts.every(v=>ctx.measureText(v).width<=w-2*pad))break;
     fs*=.9;
   }
   const top=bottom-(parts.length-1)*fs*1.09;
   if(line){
     ctx.fillStyle='#ffb576';ctx.fillRect(pad,top-fs*1.15,unit*.09,unit*.009);
     ctx.fillStyle='white';
     parts.forEach((v,k)=>ctx.fillText(v,pad,top+k*fs*1.09,w-2*pad));
   }
   if(show){
     ctx.font='500 '+unit*.045+'px Arial, sans-serif';
     ctx.fillText(caption(s,u),pad,h*.902,w-2*pad);
   }
   ctx.restore();
 }
 return {ratios,motions,max,limit,clamp,duration,start,at,camera,validate,plan,caption,frame};
})();
