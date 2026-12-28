// Orthographic inspection of Sculta's binary STL. Both rasterizers use the same Z-up camera.
'use strict';
const MangoRender375=(()=>{
 const {cos,sin,max,min,round,sqrt}=Math;
 function geometry(bytes,part){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const n=view.getUint32(80,true);
  if(84+n*50!==view.byteLength||n===0||n>90000)throw Error('Прочитать сетку STL не удалось.');
  const center=part.bbox_min.map((v,i)=>v+part.size[i]/2), mesh=new Float32Array(n*9);
  let radius=0;
  for(let i=0;i<n;i++)for(let j=0;j<9;j+=3){
   let d=0;
   for(let k=0;k<3;k++){
    const x=view.getFloat32(96+i*50+4*(j+k),true)-center[k];
    d+=x*x;mesh[9*i+j+k]=x;
   }
   radius=max(d,radius);
  }
  if(!(radius>0&&Number.isFinite(radius)))throw Error('Проверьте размеры модели.');
  for(let i=0;i<mesh.length;i++)mesh[i]/=sqrt(radius);
  return mesh;
 }

 // Camera basis: right, up, towards viewer. Backfaces remain visible on open parts.
 function project(mesh,vertices,yaw,pitch,color){
  const C=cos(yaw),S=sin(yaw),H=sin(pitch),L=cos(pitch);
  for(let i=0,k=0;i<mesh.length;i+=9,k+=18){
   for(let j=0;j<3;j++){
    const p=i+j*3,v=k+j*6,x=mesh[p],y=mesh[p+1],z=mesh[p+2],depth=S*x-C*y;
    vertices[v]=C*x+S*y;vertices[v+1]=L*z-H*depth;vertices[v+2]=L*depth+H*z;
   }
   const a=vertices[k+6]-vertices[k],b=vertices[k+7]-vertices[k+1],c=vertices[k+8]-vertices[k+2];
   const d=vertices[k+12]-vertices[k],e=vertices[k+13]-vertices[k+1],f=vertices[k+14]-vertices[k+2];
   let x=b*f-c*e,y=c*d-a*f,z=a*e-b*d;
   const norm=(z<0?-1:1)/(sqrt(x*x+y*y+z*z)||1);
   x*=norm;y*=norm;z*=norm;
   const key=max(0,.64*y-.47*x+.59*z), rim=(1-z)**3;
   const shine=max(0,-.32*x+.48*y+.816*z)**18*.49+max(0,.91*x+.36*y+.2*z)**12*.42;
   const light=.38+.63*key+.15*max(0,x);
   for(let h=0;h<3;h++){
    const value=min(1,light*color[h]+shine+rim*(.10+h*.036)+.032);
    vertices[k+3+h]=vertices[k+9+h]=vertices[k+15+h]=value;
   }
  }
 }
 function software(canvas){
  const ctx=canvas.getContext('2d');
  let image,buffer;
  return (v,scale)=>{
   const w=canvas.width,h=canvas.height;
   if(!image||image.width!==w||image.height!==h){
    image=ctx.createImageData(w,h);buffer=new Float32Array(w*h);
   }
   const pixels=image.data;
   pixels.fill(0);buffer.fill(-Infinity);
   for(let i=0;i<v.length;i+=18){
    const ax=w/2+v[i]*scale,ay=h/2-v[i+1]*scale,az=v[i+2];
    const bx=w/2+v[i+6]*scale,by=h/2-v[i+7]*scale,bz=v[i+8];
    const cx=w/2+v[i+12]*scale,cy=h/2-v[i+13]*scale,cz=v[i+14];
    const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if(Math.abs(area)<1e-7)continue;
    const x0=max(0,Math.floor(min(ax,bx,cx))),x1=min(w-1,Math.ceil(max(ax,bx,cx)));
    const y0=max(0,Math.floor(min(ay,by,cy))),y1=min(h-1,Math.ceil(max(ay,by,cy)));
    const r=round(v[i+3]*255),g=round(v[i+4]*255),b=round(v[i+5]*255);
    for(let y=y0;y<=y1;y++){
     let u=((by-cy)*(x0+.5-cx)+(cx-bx)*(y+.5-cy))/area;
     let t=((cy-ay)*(x0+.5-cx)+(ax-cx)*(y+.5-cy))/area;
     for(let x=x0;x<=x1;x++,u+=(by-cy)/area,t+=(cy-ay)/area){
      if(u<-.00001||t<-.00001||u+t>1.00001)continue;
      const idx=y*w+x,z=cz+u*(az-cz)+t*(bz-cz);
      if(z<buffer[idx])continue;
      buffer[idx]=z;
      const off=idx*4;
      const gradient=1.15-.32*y/h;
      pixels[off]=r*gradient;pixels[off+1]=g*gradient;pixels[off+2]=b*gradient;pixels[off+3]=255;
     }
    }
   }
   ctx.putImageData(image,0,0);
  };
 }
 function webgl(canvas,onLoss){
  const gl=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL 2 недоступен');
  canvas.addEventListener('webglcontextlost',onLoss,{once:true});
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,
    'layout(location=0) in vec3 p;layout(location=1) in vec3 c;uniform vec2 k;out vec3 v;void main(){v=c*(.99+.16*p.y*k.y);gl_Position=vec4(p.xy*k,-p.z*.9,1.);}'],
   [gl.FRAGMENT_SHADER,'precision highp float;in vec3 v;out vec4 o;void main(){o=vec4(v,1.);}']]){
   const shader=gl.createShader(type);
   gl.shaderSource(shader,'#version 300 es\n'+source);gl.compileShader(shader);
   gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('WebGL 2 недоступен');
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
  }
  gl.enable(gl.DEPTH_TEST);
  const k=gl.getUniformLocation(program,'k');
  return (v,s)=>{
   gl.viewport(0,0,canvas.width,canvas.height);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform2f(k,2*s/canvas.width,2*s/canvas.height);
   gl.bufferData(gl.ARRAY_BUFFER,v,gl.DYNAMIC_DRAW);
   gl.drawArrays(gl.TRIANGLES,0,v.length/6);
  };
 }
 function mount(stage,onLoss){
  const canvas=document.createElement('canvas'),gpu=document.createElement('canvas');
  stage.append(canvas,gpu);
  const drawCPU=software(canvas);
  const camera={yaw:.54,pitch:.61,zoom:1};
  let mesh,vertices,settings,drawGL,next,drag,spin=false,prev=0,color=[.96,.52,.21];
  function draw(){
   next=0;
   if(!mesh||!settings||!stage.clientWidth)return;
   const target=settings.backend==='gpu'?gpu:canvas;
   canvas.hidden=target===gpu;gpu.hidden=target!==gpu;
   const ratio=min(2,devicePixelRatio*({low:.65,medium:1.28,high:2}[settings.quality]));
   const w=max(1,round(stage.clientWidth*ratio)),h=max(1,round(stage.clientHeight*ratio));
   if(target.width!==w||target.height!==h){target.width=w;target.height=h}
   project(mesh,vertices,camera.yaw,camera.pitch,color);
   const scale=min(w,h)*.414*camera.zoom;
   if(target===gpu){
    try{drawGL??=webgl(gpu,onLoss);drawGL(vertices,scale)}catch{onLoss()}
   }else drawCPU(vertices,scale);
   if(spin){
    const now=performance.now();
    camera.yaw+=min(80,now-prev)*.00066;prev=now;
    refresh();
   }
  }
  function refresh(){if(!next)next=requestAnimationFrame(draw)}
  stage.onpointerdown=e=>{
   if(e.button!==0)return;
   stage.setPointerCapture(e.pointerId);
   drag={x:e.clientX,y:e.clientY,yaw:camera.yaw,pitch:camera.pitch};
  };
  stage.onpointermove=e=>{
   if(!drag)return;
   camera.yaw=drag.yaw+(drag.x-e.clientX)*.012;
   camera.pitch=min(Math.PI/2,max(-Math.PI/2,drag.pitch+(e.clientY-drag.y)*.012));refresh();
  };
  stage.onlostpointercapture=()=>{drag=null};
  new ResizeObserver(refresh).observe(stage);
  const zoom=n=>{camera.zoom=min(2.8,max(.45,camera.zoom*n));refresh()};
  stage.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.9:1.1)};
  function capture(size,yaw,pitch){
   const frame=document.createElement('canvas');
   frame.width=frame.height=size;
   project(mesh,vertices,yaw,pitch,color);
   software(frame)(vertices,.44*size);
   return frame.toDataURL('image/png');
  }
  return {
   set(m){mesh=m;vertices=new Float32Array(m.length*2);camera.zoom=1;refresh()},
   configure(s){settings=s;refresh()},zoom,
   spin(value){spin=value;refresh()},
   color(hex){color=hex.match(/[a-f0-9]{2}/ig).map(h=>parseInt(h,16)/255);refresh()},
   view(yaw=.54,pitch=.61){Object.assign(camera,{yaw,pitch,zoom:1});refresh()},
   // Offscreen CPU rendering fixes frame size and viewpoint regardless of preview settings.
   capture(size){return capture(size,camera.yaw,camera.pitch)},
   turntable(){
    const {yaw,pitch}=camera;
    return (size,angle)=>capture(size,yaw+angle,Math.abs(pitch)>1.35?.52:pitch);
   }
  };
 }
 return {geometry,mount};
})();
