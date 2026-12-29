'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto').webcrypto;
const {File}=require('node:buffer');
let calls=0,mode='offline';
const env={AbortSignal,File,setTimeout,clearTimeout,btoa,atob,console,crypto,URL,TextEncoder,TextDecoder,
  key367:'test',fetch:async(url,options)=>{
   assert.equal(url,'/api/avscan');
   assert.equal(options.headers['X-Workshop'],'test');
   assert.equal(options.method,'POST');
   calls++;
   if(mode==='offline')throw Error();
   return {ok:true,json:async()=>({level:mode,reasons:['ClamAV · '+mode],engine:'ClamAV'})};
  }};
vm.createContext(env);
for(const n of ['guard-core376','av377'])vm.runInContext(fs.readFileSync(__dirname+'/../app/'+n+'.js','utf8'),env);
const av=env.MangoAV377;
(async()=>{
 const sample=new File(['benign'],'ordinary.txt');
 const r=await av.scan(sample);
 assert.equal(r.level,'unknown');
 assert.ok(r.hash);
 for(const val of ['invalid','__proto__','unknown','info','warn','high']){
  mode=val;
  const result=await av.scan(sample);
  assert.equal(result.level,['invalid','__proto__'].includes(mode)?'unknown':mode);
 }
 for(const val of ['info','unknown','offline']){
  mode=val;
  assert.equal((await av.scan(sample,{hashes:[r.hash]})).level,'high');
 }
 const n=calls;
 assert.equal((await av.scan({size:34*1024**2})).level,'unknown');
 assert.equal((await av.scan({size:5,arrayBuffer:()=>new ArrayBuffer(4)})).level,'unknown');
 assert.equal(n,calls);
 let reads=0;
 mode='info';
 await av.scan({name:'file',size:1,arrayBuffer:async()=>{reads++;return new ArrayBuffer(1)}});
 assert.equal(reads,1);
 let seen='',aborts=0;
 env.MangoPost={
  avBegin(i,size){seen='';return size<1000000},
  avAbort(){aborts++},
  avChunk(i,s){seen+=atob(s);return mode!=='fail'},
  avRun(i,op){
   av.receive(i+1,{level:'info',reasons:['wrong request'],engine:'ClamAV'});
   queueMicrotask(()=>av.receive(i,op==='scan'?{level:'high',engine:'ClamAV',reasons:['Mango.Test.Offline-377']}:{cancelled:true}));
   return true;
  }
 };
 await av.selftest();
 assert.equal(seen,'MANGO-CLAMAV-SELFTEST-377-F64EDD8F');
 const bytes=Buffer.alloc(122199,0xff);
 assert.equal((await av.scan(new File([bytes],'data.bin'))).level,'high');
 assert.equal(Buffer.compare(bytes,Buffer.from(seen,'latin1')),0);
 mode='fail';
 assert.equal((await av.scan(sample)).level,'unknown');
 assert.equal(aborts,1);
 assert.equal((await av.install()).cancelled,true);
 console.log('PASS 377 offline errors, severity, size and snapshot, chunk boundaries, abort and callback ID');
})().catch(err=>{console.error(err);process.exitCode=1});
