import {strict as assert} from 'node:assert';
import {ParamConverter as P,Fit,preflight,pendulum,byVolume} from './maths.js';
for(const args of [[['x'],[[1,1]]],[['x'],[[1,0]]],[['x'],[[0,1]],['x']],[['x','x'],[[0,1],[0,1]]],[['a'],[]],[['a'],[[1,2]],[],{a:{value:1}}]])assert.throws(()=>new P(...args));
const a=new P(['a','b','c'],[[1,2],[1,100],[0,1]],['b'],{c:{value:.5,unit:'mm'}});
const fit=new Fit(pond());
function pond(){let p=pendulum(38);return Array.from({length:16},(_,i)=>p[(i+1)*120].angle)}
for(let i=0;i<1002;i++){let s=i===0||i===1?[i,i]:[fit.random(),fit.random()];a.encode(a.decode(s)).forEach((x,j)=>assert(Math.abs(x-s[j])<1e-12))}
assert.throws(()=>a.encode([1,0,.5]));
assert.throws(()=>new P(['x'],[[0,4]]).encode([7]));
assert.equal(new P(['x'],[[0,4]],[],{},'clamp').encode([7])[0],1);
assert.equal(new P(['x'],[[0,4]],[],{},'extend').encode([7])[0],1.75);
assert.throws(()=>preflight('SobolBOCMAES','CSV'));
const run=new Fit(pond());run.run(170);const resume=new Fit(pond());resume.run(73);const snap=JSON.parse(JSON.stringify(resume.snapshot()));const restart=new Fit(null,snap);restart.run(97);
assert.deepEqual(run.snapshot(),restart.snapshot());
assert.deepEqual(byVolume([{dims:[1,2,3]}],7),[]);
const osc=pendulum(54,0),damped=pendulum(54,.3);
const drift=Math.max(...osc.map(v=>Math.abs(v.energy/osc[0].energy-1)));
assert(drift<1e-6);assert(damped.every((s,i)=>!i||s.energy<=damped[i-1].energy+1e-10));
console.log('1002 roundtrips, resume 73+97=170, energy drift',drift,'damped ratio',damped.at(-1).energy/damped[0].energy)
assert.throws(()=>new Fit(null,{...snap,format:undefined}));assert.throws(()=>run.run(-1))
