import {strict as assert} from 'node:assert';
import {readState,csvLabel,span,turn,phase,defaults} from './bench-state.js';
import {Fit,pendulum} from './maths.js';

const base={format:'MangoBench1',values:[...defaults],t:2};
const scene={name:'Вариант',values:[3,85,6,55,90],length:175,damping:2,t:8};
const legacy={...base,scenarios:[scene]};
const parsed=readState(legacy);
assert.deepEqual(parsed.exposures,[5,65]);
assert.deepEqual(parsed.scenarios[0].exposures,[5,65]);
assert.equal(parsed.refTime,null);
assert.equal(parsed.refDamping,null);
const valid={...legacy,reference:[...defaults],exposures:[1,90],refLength:50,refDamping:0,refTime:0};
assert.deepEqual(readState(JSON.parse(JSON.stringify(valid))),readState(valid));
const bad=[{format:'x'},{values:[2,3,3,1]},{values:[1,2,.3,0,8]},{values:[1,0,0,0,0]},
 {values:[1,0,0,0,91]},{values:[1,86,0,0,1]},{values:[4,1,0,0,1]},{length:Infinity},{damping:-1},
 {t:8.01},{refLength:49},{refLength:176},{reference:[1]},{refTime:-1},{refDamping:NaN},
 {exposures:[1]},{exposures:[1,91]},{slots:['ok',null]},{slots:[null,null,7]},
 {scenarios:[null]},{scenarios:[scene,{...scene,name:' Вариант '}]},
 {scenarios:[{...scene,name:'  '}]},{scenarios:[{...scene,name:'a\nb'}]},
 {scenarios:Array.from({length:21},(_,i)=>({...scene,name:String(i)}))}];
bad.forEach(x=>assert.throws(()=>readState({...valid,...x})));
assert.equal(csvLabel('  =1+1'),'"\'  =1+1"');
assert.equal(csvLabel('A "B"'),'"A ""B"""');
for(let l=50;l<=175;l++)for(let i=1;i<=85;i++)assert(span([0,i],l)<span([0,i-1],l));
for(let speed=0;speed<=6;speed+=.25){
 assert.equal(turn(speed,0),0);
 assert.equal(phase(speed,8),0);
 for(let ms=1;ms<=90;ms++)assert(Math.abs(turn(speed,ms)-speed*.36*ms)<1e-12);
}
const trace=pendulum(31,.4);
const target=Array.from({length:16},(_,i)=>trace[120*(i+1)].angle);
const fit=new Fit(target); fit.run(100);
const save=fit.snapshot();
assert.deepEqual(new Fit(null,save).snapshot(),save);
assert.throws(()=>new Fit(null,{...save,error:save.error+1}));
assert.throws(()=>new Fit(null,{...save,target:[55,...target.slice(1)]}));
console.log('PASS legacy state, zero reference, CSV labels,',bad.length,'invalid cases, 10710 folds, 2250 exposures, snapshot consistency');
