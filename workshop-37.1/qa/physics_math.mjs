import assert from 'node:assert/strict';
import {scene,integrate,settings,Adaptive} from '../app/physics-kernel.js';
for (const kind of ['particles','cloth']) {
  for (let level=0;level<=3;level++) {
    const s=scene(kind,level);
    const fixed=s.state.slice(0,s.w*8);
    for(let tick=0;tick<60;tick++) {
      const p=settings(s,tick/120,6);
      const full=integrate(s.state,p);
      const combined=new Float32Array(full.length);
      for(let i=0;i<4;i++) {
        const a=Math.floor(i*s.h/4), b=Math.floor((i+1)*s.h/4), c=Math.max(0,a-1);
        combined.set(integrate(s.state.slice(c*s.w*8,(b+1)*s.w*8),p,a,b,c), a*s.w*8);
      }
      assert.deepEqual(combined,full); s.state=full;
    }
    if(s.cloth) assert.deepEqual(s.state.slice(0,s.w*8),fixed);
    const next=scene(kind,(level+1)%4,s);
    assert(next.state.every(Number.isFinite));
    if(s.cloth) assert.deepEqual(next.state.slice(-8),s.state.slice(-8));
    else assert.deepEqual(next.state.slice(0,80),s.state.slice(0,80));
  }
}
const a=new Adaptive();
let level=2;
for(let i=0;i<30;i++) level=a.update(level,35,60);
assert.equal(level,1);
for(let i=0;i<89;i++) level=a.update(level,3,16);
assert.equal(level,1);
assert.equal(a.update(level,3,16),2);
console.log('PASS 480 partition comparisons, pins, resize and adaptive quality');

import {stl} from '../app/physics-view.js';
const cloth=scene('cloth',1), mesh=new DataView(stl(cloth));
assert.equal(mesh.getUint32(80,true),720);
assert(mesh.getFloat32(92,true)>0.95); // first normal faces the Forma camera
console.log('PASS STL orientation in Forma');
