// Orthographic preview of the same 3D state that goes to the STL encoder.
export function viewport(canvas) {
  const ctx=canvas.getContext('2d',{alpha:false});
  let yaw=-0.46, tilt=0.32, pointer=null;
  canvas.onpointerdown=e=>{
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if (pointer?.id!==e.pointerId) return;
    yaw+=(e.clientX-pointer.x)*0.009;
    tilt=Math.max(-0.2,Math.min(1.25,tilt+(e.clientY-pointer.y)*0.006));
    pointer.x=e.clientX; pointer.y=e.clientY;
  };
  canvas.onlostpointercapture=()=>{pointer=null;};
  canvas.onkeydown=e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft') {
      e.preventDefault(); yaw+=e.key==='ArrowRight'?0.14:-0.14;
    }
  };
  let previous='';
  return function draw(s) {
    const width=canvas.clientWidth,height=canvas.clientHeight,dpr=Math.min(1.6,devicePixelRatio);
    if (!width || !height) return;
    const tag=[width,height,dpr,yaw,tilt].join();
    if (tag===previous && draw.last===s.state) return;
    previous=tag; draw.last=s.state;
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)) {
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const scale=Math.min(width/5.5,height/4.85), cos=Math.cos(yaw), sin=Math.sin(yaw);
    const project=(x,y,z)=>[width/2+(x*cos-z*sin)*scale,
      height*0.50+scale*((1.55-y)*Math.cos(tilt)+(x*sin+z*cos)*Math.sin(tilt))];
    const bg=ctx.createRadialGradient(width*.5,height*.35,0,width*.5,height*.35,width*.72);
    bg.addColorStop(0,'#194c4b');bg.addColorStop(1,'#091f26');
    ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
    function line(a,b,color,size=1) {
      ctx.strokeStyle=color;ctx.lineWidth=size;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    }
    for (let i=-14;i<=14;i++) {
      const c=i===0?'#7ac2a966':'#88bfb724';
      line(project(-7,0,i/2),project(7,0,i/2),c);
      line(project(i/2,0,-7),project(i/2,0,7),c);
    }
    const {w,h,state:a}=s;
    if (!s.cloth) {
      const r=Math.max(1,scale*(s.level===3?.009:.012));
      for(let pass=0;pass<3;pass++) {
        ctx.fillStyle=['#59cdb6aa','#a0fbe6d0','#ffbc5c'][pass];
        for(let i=0;i<a.length;i+=8){
          if ((a[i+1]>1.9 ? 2 : a[i+5]>0 ? 1 : 0)!==pass) continue;
          const [x,y]=project(a[i],a[i+1],a[i+2]);
          ctx.fillRect(x-r,y-r,2*r,2*r);
        }
      }
      return;
    }
    const pts=Array.from({length:w*h},(_,i)=>project(a[8*i],a[8*i+1],a[8*i+2]));
    const pinL=project(-1.85,2.9,0),pinR=project(1.85,2.9,0);
    line(project(-1.85,0,0),pinL,'#77b9b8aa',2);
    line(project(1.85,0,0),pinR,'#77b9b8aa',2);
    line(pinL,pinR,'#d8efdf',3);
    for(let row=0;row<h-1;row++) {
      for(let col=0;col<w-1;col++) {
        const i=row*w+col;
        const slope=(a[8*i+10]-a[8*i+2])*(w-1)/3.2;
        const light=55-14*row/h+9*Math.cos(9*col/w)+16*Math.tanh(slope);
        ctx.beginPath();ctx.moveTo(...pts[i]);ctx.lineTo(...pts[i+1]);ctx.lineTo(...pts[i+w+1]);ctx.lineTo(...pts[i+w]);ctx.closePath();
        ctx.fillStyle=row===h-2?'#ffbc60':'hsl('+(166+15*row/h)+' 65% '+light+'%)';
        ctx.fill();ctx.strokeStyle='#123c3e77';ctx.lineWidth=.65;ctx.stroke();
      }
    }
    for(let i=0;i<w;i+=(w-1)/8) {
      ctx.fillStyle='#ffbe64';ctx.beginPath();ctx.arc(...pts[i],3,0,Math.PI*2);ctx.fill();
    }
  };
}

// Mesh positions are in millimeters, using Forma’s Y-up import axes.
export function stl(s) {
  const {w,h,state:a}=s;
  const count=s.cloth ? 2*(w-1)*(h-1) : 8*w*h;
  const buffer=new ArrayBuffer(84+count*50), view=new DataView(buffer);
  view.setUint32(80,count,true);
  let pos=84;
  function write(vector) {
    for(const f of vector) {
      if (!Number.isFinite(f)) throw Error('Повреждены координаты');
      view.setFloat32(pos,f,true); pos+=4;
    }
  }
  function face(p,q,r) {
    const [x,y,z]=q.map((v,i)=>v-p[i]),[u,v,t]=r.map((k,i)=>k-p[i]);
    const normal=[y*t-z*v,z*u-x*t,x*v-y*u], len=Math.hypot(...normal)||1;
    write(normal.map(f=>f/len)); write(p);write(q);write(r);pos+=2;
  }
  const point=i=>[a[i*8]*50,a[i*8+1]*50,a[i*8+2]*50];
  if (s.cloth) {
    for(let j=0;j<h-1;j++) for(let i=j*w;i<(j+1)*w-1;i++){
      face(point(i),point(i+w),point(i+1));
      face(point(i+w),point(i+w+1),point(i+1));
    }
  } else {
    for(let i=0;i<w*h;i++){
      const [x,y,z]=point(i), r=0.8;
      const ring=[[x+r,y,z],[x,y+r,z],[x-r,y,z],[x,y-r,z]];
      for(let j=0;j<4;j++){
        const p=ring[j], q=ring[(j+1)%4];
        face(p,q,[x,y,z+r]);face(q,p,[x,y,z-r]);
      }
    }
  }
  return buffer;
}
