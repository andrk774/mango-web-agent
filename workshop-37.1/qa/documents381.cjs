// In-memory directory records only. No macro body, embedded program, Office process or network.
'use strict';
const assert=require('node:assert/strict');
if(!globalThis.crypto)globalThis.crypto=require('node:crypto').webcrypto;
globalThis.fetch=()=>assert.fail('Unexpected network request');
require('../app/guard-core376.js');
require('../app/documents381.js');
require('../app/guard-zip376.js');

function directory(name,cycle=false){
 const bytes=Buffer.alloc(3*512);
 bytes.set([208,207,17,224,161,177,26,225]);
 bytes.writeUInt16LE(0xfffe,28);bytes.writeUInt16LE(9,30);
 bytes.writeUInt32LE(1,44);bytes.writeUInt32LE(1,48);
 bytes.writeUInt32LE(0,76);bytes.writeUInt32LE(cycle?1:0xfffffffe,516);
 for(const [i,label] of ['Root Entry',name].entries()){
  const offset=1024+i*128;
  bytes.write(label,offset,'utf16le');
  bytes.writeUInt16LE((label.length+1)*2,offset+64);
  bytes[offset+66]=i===0?5:1;
 }
 return bytes;
}
async function check(name,bytes){
 const blob=new Blob([bytes]);blob.name=name;
 return MangoGuardCore376.scan(blob);
}

(async()=>{
 for(const [ext,storage,code] of [['doc','Macros','vba'],['xls','_VBA_PROJECT_CUR','vba'],
  ['ppt','VBA','vba'],['doc','ObjectPool','embedded'],['docx','EncryptedPackage','protected']]){
  const r=await check('sample.'+ext,directory(storage));
  assert.equal(r.document.format,'ole');
  assert.equal(r.document.text,'');
  assert.equal(r.document.complete,false);
  assert(r.document.findings.some(x=>x.code===code));
  assert.notEqual(r.level,'info');
  if(code==='vba')assert.equal(r.level,'high');
 }
 const cyclic=await check('old.xls',directory('Workbook',true));
 assert(cyclic.document.findings.some(x=>x.code==='incomplete'));
 assert(!cyclic.document.findings.some(x=>x.code==='vba'));
 for(const name of ['old.doc','test.docm','sheet.xlsb','demo.pptm','book.xlsx']){
  const bad=await check(name,Buffer.from('unreadable'));
  assert(!bad.document.complete);
  assert.notEqual(bad.level,'info');
 }
 const ordinary=await check('memo.txt',Buffer.from('No content'));
 assert.equal(ordinary.document,undefined);
 const doc=MangoDocuments381.cleanWord('Остатки < 200 & протокол');
 assert.equal(doc.type,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
 assert.throws(()=>MangoDocuments381.cleanWord(''));
 assert.throws(()=>MangoDocuments381.cleanWord('x'.repeat(180001)));
 assert.throws(()=>MangoDocuments381.cleanWord('x\t'.repeat(90000)),/TXT/);
 assert(MangoDocuments381.cleanWord('\t'.repeat(16383)+'120').size<200000);
 console.log('PASS 381 VBA, embedded and encrypted storage markers, bounded directory walk, unsupported and ordinary files, output limits');
})().catch(e=>{console.error(e);process.exitCode=1});
