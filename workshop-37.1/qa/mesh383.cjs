'use strict';
const assert=require('node:assert/strict');
const {randomBytes,webcrypto}=require('node:crypto');
globalThis.crypto??=webcrypto;
const {codec}=require('../app/mesh383.js');

async function run(){
  const code=randomBytes(32).toString('base64url');
  await assert.rejects(codec('short'));
  const a=await codec(code),b=await codec(code),c=await codec(code);
  const wire=await a.create('Тест 🚲','Путь A → B → C \0 👋');
  const packet=Buffer.from(wire,'base64');
  assert.equal(packet.readUInt32BE(0),0x4d4d5331);
  assert.equal(packet.readUInt32BE(28),4);
  assert.equal(packet.length,48+packet.readUInt32BE(44));
  const expected={name:'Тест 🚲',text:'Путь A → B → C \0 👋'};
  assert.deepEqual(await b.accept(wire),expected);
  assert.equal(await a.accept(wire),null);
  packet.writeUInt32BE(3,28);
  const relay=packet.toString('base64');
  assert.deepEqual(await c.accept(relay),expected);
  assert.equal(await b.accept(relay),null);
  const other=await codec(randomBytes(32).toString('base64url'));
  await assert.rejects(other.accept(wire));
  const d=await codec(code);
  for(const offset of [0,4,20,28,32,44,48,packet.length-1]){
    const changed=Buffer.from(packet);
    changed[offset]^=1;
    await assert.rejects(d.accept(changed.toString('base64')));
  }
  await assert.rejects(d.accept('not-a-frame!'));
  const now=Date.now;
  try{
    Date.now=()=>now()+121000;
    await assert.rejects(d.accept(wire));
    Date.now=()=>now()-31000;
    await assert.rejects(d.accept(wire));
  }finally{Date.now=now}
  assert.deepEqual(await d.accept(wire),expected);
  for(const [name,text] of [['x',' '],[' ','hi'],['😎'.repeat(17),'Hello'],
      ['ПК','ё'.repeat(2049)],['ПК','👍'.repeat(800)]])await assert.rejects(a.create(name,text));
  const max=await a.create('🙂'.repeat(16),'я'.repeat(2048));
  assert.equal((await b.accept(max)).text.length,2048);
  console.log('PASS MMS1 relay, authentication, replay, freshness and Java UTF limits');
}
run().catch(e=>{console.error(e);process.exitCode=1});
