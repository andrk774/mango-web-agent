// Two RGBA texels per vertex. xyz + index-dependent bounce, then velocity + padding.
export const DT = 1 / 120;
const densities = {particles: [1024, 4096, 8192, 16384], cloth: [17, 25, 41, 57]};

export function scene(kind, level, old) {
  const cloth = kind === 'cloth', density = densities[kind][level];
  const w = cloth ? density : 128, h = cloth ? 1 + (w - 1) * 5 / 8 : density / w;
  const state = new Float32Array(8 * w * h);
  let seed = 371;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < w * h; i++) {
    const k = 8*i;
    if (!cloth) {
      const r = Math.sqrt(random()) * 1.5, a = random() * Math.PI * 2;
      state[k] = r * Math.cos(a);
      state[k+1] = 0.12 + random() * 2.8;
      state[k+2] = r * Math.sin(a);
      state[k+3] = 4.6 + random() * 2.8;
      state[k+4] = random() * 2 - 1;
      state[k+5] = random() * 1.8;
      state[k+6] = random() * 2 - 1;
      continue;
    }
    const u = i % w / (w - 1), v = Math.floor(i / w) / (h - 1);
    state[k] = (u - 0.5) * 3.2;
    state[k+1] = 2.9 - 2*v;
    state[k+2] = v * Math.sin(u * 16) * 0.06;
    if (!old?.cloth || v === 0) continue;
    // Preserve shape and momentum when changing cloth resolution.
    const x = u * (old.w-1), y = v * (old.h-1);
    const a = Math.floor(x), b = Math.floor(y), dx = x-a, dy = y-b;
    const sample = (i,j,c) => old.state[8*(Math.min(j,old.h-1)*old.w+Math.min(i,old.w-1))+c];
    for (let c=0; c<8; c++) {
      state[k+c] = (1-dy)*((1-dx)*sample(a,b,c) + dx*sample(a+1,b,c)) +
                    dy*((1-dx)*sample(a,b+1,c) + dx*sample(a+1,b+1,c));
    }
  }
  if (!cloth && old && !old.cloth) state.set(old.state.subarray(0,state.length));
  return {kind, cloth, w, h, state, level};
}

export function settings(s, t, wind) {
  return {w:s.w,h:s.h,cloth:s.cloth,rest:3.2/(s.w-1),
    gust:wind * (0.74 + 0.50*Math.sin(t*3.7) + 0.28*Math.sin(t*7.2))};
}

// Each stripe reads the previous frame, including one neighbor row on either side.
// Never update shared points in place. All workers must finish before the next step.
export function integrate(src, {w,h,cloth,rest,gust}, first=0, end=h, start=0) {
  const dst = new Float32Array((end-first)*w*8);
  const stiff = 1750 * ((w-1) / 24) ** 2;
  for (let i=first*w; i<end*w; i++) {
    const k=(i-start*w)*8, o=(i-first*w)*8;
    let x=src[k], y=src[k+1], z=src[k+2], vx=src[k+4], vy=src[k+5], vz=src[k+6];
    if (cloth && i>=w) {
      let ax=0, ay=-3.4, az=gust;
      for (let d=0; d<4; d++) {
        if ((d===0 && i%w===0) || (d===1 && i%w===w-1) || (d===3 && i>=w*(h-1))) continue;
        const j=k+8*(d===0?-1:d===1?1:d===2?-w:w);
        const dx=src[j]-x, dy=src[j+1]-y, dz=src[j+2]-z;
        const len=Math.max(1e-6,Math.sqrt(dx*dx+dy*dy+dz*dz));
        const f=stiff*(1-rest/len);
        ax+=f*dx; ay+=f*dy; az+=f*dz;
      }
      vx=(vx+DT*ax)*0.984; vy=(vy+DT*ay)*0.984; vz=(vz+DT*az)*0.984;
      x+=DT*vx; y+=DT*vy; z+=DT*vz;
    } else if (!cloth) {
      vx+=DT*(gust*0.12-1.7*x-0.35*z);
      vy-=DT*9.81;
      vz+=DT*(0.35*x-1.7*z);
      vx*=0.997; vz*=0.997;
      x+=DT*vx; y+=DT*vy; z+=DT*vz;
      if (y < 0.03) {
        y=0.03;
        vy = vy < -3 ? -vy*0.77 : src[k+3];
      }
    }
    dst[o]=x; dst[o+1]=y; dst[o+2]=z; dst[o+3]=src[k+3];
    dst[o+4]=vx; dst[o+5]=vy; dst[o+6]=vz;
  }
  return dst;
}

export class Pool {
  constructor(n) {
    this.lanes = [];
    try {
      for (let i=0; i<n; i++) {
        const worker = new Worker('./physics-worker.js', {type:'module'});
        this.lanes.push(worker);
        worker.onmessage = ({data}) => worker.resolve?.(data);
        worker.onerror = () => worker.reject?.(Error('Не удалось запустить поток CPU'));
      }
    } catch (e) { this.close(); throw e; }
  }
  close() {
    for (const worker of this.lanes) {
      worker.reject?.(Error('Остановлено'));
      worker.terminate();
    }
    this.lanes = [];
  }
  async step(src, params) {
    const {w,h,cloth} = params, count = Math.min(h, this.lanes.length);
    if (!count) throw Error('Потоки остановлены');
    const out = new Float32Array(src.length);
    const jobs = this.lanes.slice(0,count).map(async (worker,i) => {
      const first=Math.floor(i*h/count), end=Math.floor((i+1)*h/count);
      const start=cloth ? Math.max(0,first-1) : first;
      const part=src.slice(start*w*8,(end+Number(cloth))*w*8);
      let timer;
      try {
        const result = await new Promise((resolve,reject) => {
          worker.resolve=resolve; worker.reject=reject;
          timer=setTimeout(()=>reject(Error('Нет ответа от потока CPU')),5000);
          worker.postMessage({part,params,first,end,start}, [part.buffer]);
        });
        out.set(result,first*w*8);
      } finally { clearTimeout(timer); worker.reject=worker.resolve=null; }
    });
    await Promise.all(jobs);
    return out;
  }
}

export class Adaptive {
  reset() { this.frames=0; this.cost=0; this.elapsed=0; this.fast=0; }
  constructor() { this.reset(); }
  update(level, ms, interval) {
    this.cost+=ms; this.elapsed+=interval;
    if (++this.frames<30) return level;
    const slow=this.cost/30>21 || this.elapsed/30>43;
    const fast=this.cost/30<10 && this.elapsed/30<23;
    this.frames=this.cost=this.elapsed=0;
    this.fast=fast?this.fast+1:0;
    if (slow) return Math.max(0,level-1);
    if (this.fast>=3) { this.fast=0; return Math.min(3,level+1); }
    return level;
  }
}
