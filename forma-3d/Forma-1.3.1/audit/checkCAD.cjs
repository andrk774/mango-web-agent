const fs=require('fs'),path=require('path'),vm=require("vm"),crypto=require('crypto');
const dir=process.env.LAB||'../studio/lab/vendor/';
const scope={WebAssembly,TextDecoder,TextEncoder,console,Uint8Array,Int8Array,Float32Array,Uint32Array,BigInt64Array,ArrayBuffer,globalThis:{},setTimeout,clearTimeout};
vm.runInNewContext(fs.readFileSync(path.join(dir,'occt-import-js.js'),'utf8'),scope);
scope.occtimportjs({wasmBinary:fs.readFileSync(path.join(dir,'occt-import-js.wasm'))}).then(m=>{
const rows=[];
for(const f of fs.readdirSync('.').filter(f=>f.endsWith('.step'))){
 const raw=fs.readFileSync(f),r=m.ReadStepFile(raw,null);if(!r.success||!r.meshes.length)throw Error(f);
 let min=[Infinity,Infinity,Infinity],max=min.map(x=>-x),parts=[];
 for(const mesh of r.meshes){
 const p=mesh.attributes.position.array,id=mesh.index.array;
 if(!p.length||!id.length||p.length%3||id.length%3||!p.every(Number.isFinite)||!id.every(v=>Number.isInteger(v)&&v>=0&&v*3<p.length))throw Error(f);
 const pts=[];
 for(let i=0;i<p.length;i+=3){
 const pt=p.slice(i,i+3);pts.push(pt.map(x=>x.toFixed(5)).join(','));
 for(let j=0;j<3;j++){min[j]=Math.min(min[j],pt[j]);max[j]=Math.max(max[j],pt[j])}
 }
 const uid=crypto.createHash('sha256').update(pts.sort().join('|')).digest('hex');parts.push(uid)
 }
 rows.push({file:f,dims:max.map((v,i)=>v-min[i]),parts:parts.sort(),sha256:crypto.createHash('sha256').update(raw).digest('hex')})
}
fs.writeFileSync('reports/occt.json',JSON.stringify(rows,null,2))
})
