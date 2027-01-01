'use strict';
(() => {
 const {check,clamp,end,duration,spans}=VideoCore382,canvas=()=>document.createElement('canvas');
 const wait=(node,event,ready)=>new Promise((resolve,reject)=>{
   if(ready())return resolve();
   const finish=()=>{
     clearTimeout(timer);node.removeEventListener(event,finish);node.removeEventListener('error',finish);
     if(ready())resolve();else reject(Error('Не удалось прочитать кадр. Проверьте формат видео.'));
   };
   const timer=setTimeout(finish,10000);
   node.addEventListener(event,finish);node.addEventListener('error',finish);
 });
 function video(url){
   const v=document.createElement('video');
   v.muted=true;v.playsInline=true;v.preload='auto';v.src=url;return v;
 }
 function dispose(a){
   if(!a)return;
   if(a.kind==='video')for(const v of a.views){v.pause();v.removeAttribute('src');v.load()}
   if(a.url)URL.revokeObjectURL(a.url);
 }
 async function loadMedia(file){
   const kind=file.type.split('/')[0];
   check(['video','image','audio'].includes(kind)&&!file.type.includes('svg'),'Выберите видео, звуковой файл или растровую картинку.');
   const a={file,kind,views:[],length:3};
   try{
     if(kind!=='audio'){
       a.url=URL.createObjectURL(file);
       if(kind==='video'){
         const v=video(a.url);a.views.push(v);
         await wait(v,'loadeddata',()=>v.readyState>=2&&v.videoWidth>0);
         if(v.duration===Infinity){
           v.currentTime=1e8;await wait(v,'durationchange',()=>Number.isFinite(v.duration));
           v.currentTime=0;await wait(v,'seeked',()=>!v.seeking);
         }
         a.length=v.duration;a.w=v.videoWidth;a.h=v.videoHeight;
       }else{
         const img=new Image();img.src=a.url;await img.decode();a.views.push(img);
         a.w=img.naturalWidth;a.h=img.naturalHeight;
       }
       check(a.w*a.h>0&&a.w*a.h<=32000000,'Выберите изображение или видео до 32 Мп.');
     }
     if(kind!=='image'){
       if(kind==='audio'){
         const probe=new Audio();probe.preload='metadata';probe.src=URL.createObjectURL(file);
         try{
           await wait(probe,'loadedmetadata',()=>probe.readyState>=1);
           if(Number.isFinite(probe.duration))a.length=probe.duration;
         }finally{URL.revokeObjectURL(probe.src);probe.removeAttribute('src');probe.load()}
       }
       check(a.length>=.05&&a.length<=600,'Допустимы исходники от 0,05 секунды до 10 минут.');
       try{
         const ac=new OfflineAudioContext(2,1,32000);
         a.audio=await ac.decodeAudioData(await file.arrayBuffer());
       }catch(e){if(kind==='audio')throw Error('Браузер не смог прочитать звук. Попробуйте WAV или MP3.')}
       if(kind==='audio')a.length=a.audio.duration;
     }
     return a;
   }catch(e){dispose(a);throw e}
 }
 // Transparent background by colour distance. WebGL is optional and never required to open a project.
 function keyer(){
   const surface=canvas(),gl=surface.getContext('webgl2',{premultipliedAlpha:false,preserveDrawingBuffer:true});
   check(gl,'WebGL 2 недоступен');
   const program=gl.createProgram();
   for(const [type,code] of [
     [gl.VERTEX_SHADER,'out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}'],
     [gl.FRAGMENT_SHADER,'precision highp float;in vec2 uv;uniform sampler2D src;uniform vec3 key;uniform float tolerance;out vec4 pixel;void main(){vec4 c=texture(src,uv);c.a*=smoothstep(tolerance*.65,tolerance,distance(c.rgb,key));pixel=c;}']]){
     const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+code);gl.compileShader(s);
     check(gl.getShaderParameter(s,gl.COMPILE_STATUS));gl.attachShader(program,s);gl.deleteShader(s);
   }
   gl.linkProgram(program);check(gl.getProgramParameter(program,gl.LINK_STATUS));gl.useProgram(program);
   const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   const color=gl.getUniformLocation(program,'key'),amount=gl.getUniformLocation(program,'tolerance');
   return (image,w,h,rgb,t)=>{
     if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;gl.viewport(0,0,w,h)}
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
     gl.uniform3fv(color,rgb.map(v=>v/255));gl.uniform1f(amount,t);
     gl.drawArrays(gl.TRIANGLES,0,3);check(!gl.isContextLost()&&gl.getError()===gl.NO_ERROR);
     return surface;
   };
 }
 let gpu,software=false;
 const work=canvas(),cpu=work.getContext('2d',{willReadFrequently:true});
 function key(image,c,w,h){
   const rgb=c.key.slice(1).match(/../g).map(v=>parseInt(v,16));
   if(!software){
     try{gpu??=keyer();return gpu(image,w,h,rgb,c.threshold)}catch{software=true}
   }
   work.width=w;work.height=h;cpu.drawImage(image,0,0,w,h);
   const pixels=cpu.getImageData(0,0,w,h),d=pixels.data,cut=c.threshold*255;
   for(let i=0;i<d.length;i+=4){
     const diff=Math.sqrt((d[i]-rgb[0])**2+(d[i+1]-rgb[1])**2+(d[i+2]-rgb[2])**2);
     const x=clamp((diff/cut-.65)/.35,0,1);d[i+3]*=x*x*(3-2*x);
   }
   cpu.putImageData(pixels,0,0);return work;
 }
 function autoKey(a){
   const s=canvas();s.width=s.height=12;
   const g=s.getContext('2d');g.drawImage(a.views[0],0,0,12,12);
   const data=g.getImageData(0,0,12,12).data,colors=new Map();
   for(let i=0;i<144;i++){
     if(i>=12&&i<132&&i%12!==0&&i%12!==11)continue;
     const rgb=Array.from(data.slice(i*4,i*4+3)),id=rgb.map(n=>n>>4).join('-');
     const group=colors.get(id)||[];group.push(rgb);colors.set(id,group);
   }
   const best=[...colors.values()].sort((a,b)=>b.length-a.length)[0];
   return '#'+[0,1,2].map(j=>Math.round(best.reduce((s,c)=>s+c[j],0)/best.length).toString(16).padStart(2,'0')).join('');
 }
 function picture(g,c,a,image,w,h){
   const scale=(c.fit==='cover'?Math.max:Math.min)(w/a.w,h/a.h)*c.zoom;
   const x=a.w*scale,y=a.h*scale;
   g.translate(w*(.5+c.x/100),h*(.5+c.y/100));
   const mx=Math.min(w,x)/2,my=Math.min(h,y)/2;
   if(c.mask!=='none'){
     g.beginPath();
     if(c.mask==='circle')g.arc(0,0,Math.min(mx,my),0,Math.PI*2);
     if(c.mask==='diamond'){g.moveTo(0,-my);g.lineTo(mx,0);g.lineTo(0,my);g.lineTo(-mx,0);g.closePath()}
     if(c.mask==='round'){
       const r=Math.min(mx,my)*.18;g.moveTo(-mx+r,-my);
       g.arcTo(mx,-my,mx,my,r);g.arcTo(mx,my,-mx,my,r);g.arcTo(-mx,my,-mx,-my,r);g.arcTo(-mx,-my,mx,-my,r);g.closePath();
     }
     g.clip();
   }
   if(c.key){
     const k=Math.min(1,Math.max(w,h)/Math.max(a.w,a.h));
     image=key(image,c,Math.max(1,Math.round(a.w*k)),Math.max(1,Math.round(a.h*k)));
   }
   g.filter=({mono:'grayscale(1)',sepia:'sepia(.9)',bright:'brightness(1.3)',blur:'blur('+Math.max(w,h)/95+'px)',cool:'hue-rotate(165deg)',contrast:'contrast(1.4) saturate(1.3)'})[c.effect]||'none';
   g.drawImage(image,-x/2,-y/2,x,y);
 }
 function title(g,c,w,h,age){
   const list=c.style==='list',paper=['paper','red'].includes(c.style),size=c.font*Math.min(w,h)/100;
   g.translate(w*(.5+c.x/100),h*(.5+c.y/100));g.textBaseline='middle';g.textAlign='center';
   g.font='800 '+size+'px '+(paper?'Georgia,serif':'system-ui,sans-serif');
   const lines=[];
   for(const row of c.text.split('\n')){
     let line='';
     for(const word of row.split(' ')){
       if(line&&g.measureText(line+' '+word).width>w*.78){lines.push(line);line=''}
       line+=(line?' ':'')+word;
     }
     lines.push(line);
   }
   const step=size*(list?1.88:1.38),half=(lines.length-1)*step/2;
   if(c.lane===5){
     // A translation can wrap onto more lines than the saved source cue.
     // Fit the painted block without rewriting its font, position or SRT.
     const extent=half+size*.75+(paper?w*.46*Math.sin(.035):0);
     const scale=Math.min(1,h*.48/extent),padding=extent*scale+h*.02;
     const y=h*(.5+c.y/100);
     g.translate(0,clamp(y,padding,Math.max(padding,h-padding))-y);
     if(scale<1)g.scale(scale,scale);
   }
   g.translate(0,-half);
   lines.forEach((line,i)=>{
     const width=list?w*.86:Math.min(w*.92,g.measureText(line).width+size*.8);
     if(list&&age<i*.28)return;
     g.save();g.translate(0,i*step);
     if(paper)g.rotate((i%2?1:-1)*.035);
     if(c.style!=='plain'){
       g.fillStyle=paper?(c.style==='red'?'#b12e21':'#fff2d9'):list?'#fff':'rgba(6,7,13,.76)';
       g.fillRect(-width/2,-size*.61,width,size*1.28);
       if(list){
         g.fillStyle='#ff6621';g.fillRect(-width/2,-size*.61,size*1.3,size*1.28);
         g.fillStyle='white';g.fillText(String(i+1),-width/2+size*.65,0);g.translate(size*.65,0);
       }
     }else{g.shadowColor='#000';g.shadowBlur=size*.16}
     g.fillStyle=c.ink;g.fillText(line,0,0,Math.max(1,width-(list?2:.4)*size));g.restore();
   });
 }
 function renderer(surface,project,assets){
   const g=surface.getContext('2d',{alpha:false}),w=surface.width,h=surface.height,active=new Map();
   let revision=0;
   const ranges=spans(project);
   const layers=[...project.clips].sort((a,b)=>a.lane-b.lane);
   function frame(t,mode='still'){
     t=clamp(t,0,Math.max(0,duration(project)-.0005));
     const current=++revision,live=mode==='live',items=[],waiting=[],used=new Map();
     for(const c of layers){
       if(c.start>t||t>=end(c)||c.lane===2||c.lane===3)continue;
       const a=assets.get(c.asset);let image=a?.views[0];
       if(a?.kind==='video'){
         if(used.has(image)||(c.lane===1&&active.has(a.views[1])))image=a.views[1]??=video(a.url);
         used.set(image,c.id);
         const pos=clamp(c.offset+(t-c.start)*c.speed,0,a.length-.001);
         if(!live)image.pause();
         // Seeking even to the current frame clears HAVE_CURRENT_DATA. Never
         // paint that gap into the preview or the recording. A second layer
         // loaded at t=0 emits loadeddata without necessarily emitting seeked.
         const exact=!live||image.paused||active.get(image)!==c.id;
         const distance=Math.abs(image.currentTime-pos);
         if(distance>(exact ? .003 : .08*c.speed)){
           // For large jumps Chromium may emit seeked while the compositor still
           // displays the previous frame. Bound this wait for paused decoders.
           if(!live&&distance>.45&&!document.hidden&&image.requestVideoFrameCallback&&image.cancelVideoFrameCallback){
             waiting.push(new Promise(resolve=>{
               const handle=image.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve()});
               const timer=setTimeout(()=>{image.cancelVideoFrameCallback(handle); resolve()},24);
             }));
           }
           image.currentTime=pos;
         }
         if(image.seeking||image.readyState<2){
           const event=image.seeking?'seeked':image.readyState<1?'loadeddata':'canplay';
           waiting.push(wait(image,event,()=>!image.seeking&&image.readyState>=2));
         }
       }
       items.push({c,a,image});
     }
     for(const v of active.keys())if(!used.has(v)){v.pause();active.delete(v)}
     for(const [v,id] of used)active.set(v,id);
     function paint(){
       if(current!==revision)return;
       g.fillStyle=project.color;g.fillRect(0,0,w,h);
       for(const {c,a,image} of items){
         if(live&&a?.kind==='video'){
           if(image.playbackRate!==c.speed)image.playbackRate=c.speed;
           // When autoplay is denied the paused frame is sought explicitly on each tick.
           if(image.paused)image.play().catch(()=>{});
         }
         const span=ranges.get(c),age=t-span.start;
         g.save();g.globalAlpha=c.opacity;
         const ramp=Math.min(.6,(span.end-span.start)*.45),k=clamp(age/ramp,0,1);
         if(span.transition==='fade')g.globalAlpha*=Math.min(k,(span.end-t)/ramp);
         if(span.transition==='slide')g.translate(-w*(1-k)**3,0);
         if(span.transition==='wipe'){g.beginPath();g.rect(0,0,w*k,h);g.clip()}
         if(!c.asset)title(g,c,w,h,age);
         else if(a.kind!=='video'||image.readyState>=2)picture(g,c,a,image,w,h);
         g.restore();
       }
     }
     if(waiting.length)return Promise.all(waiting).then(paint);
     paint();
   }
   return {frame,pause(){revision++;for(const v of active.keys())v.pause();active.clear()}};
 }
 window.VideoRender382={renderer,loadMedia,dispose,autoKey,backend:()=>software?'CPU':gpu?'WebGL 2':'Авто'};
})();
