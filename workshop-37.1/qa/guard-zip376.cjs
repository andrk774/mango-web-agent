/* node qa/guard-zip376.cjs [--python] (Node 22+, optionally Python 3 for an independent ZIP reader). */
'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {crc32}=require('node:zlib');
require('../app/guard-zip376.js');
const {create,compare}=globalThis.MangoGuardZip376;
const file=(name,text='Привет',date=0)=>new File([text],name,{lastModified:date});
const hash=text=>createHash('sha256').update(text).digest('hex');
async function test(){
  const bytes=Uint8Array.from([0,255,9,15,0,244]);
  const items=[file('Офис №3.txt'),file('index.json','{}'),file('Схема 🎨.bin',bytes),file('empty','')];
  const {blob,manifest}=await create(items);
  assert.equal(blob.type,'application/zip');
  assert.deepEqual(manifest,[
    {name:'Офис №3.txt',size:12,hash:hash('Привет')},
    {name:'index.json',size:2,hash:hash('{}')},
    {name:'Схема 🎨.bin',size:6,hash:hash(bytes)},
    {name:'empty',size:0,hash:hash('')}
  ]);
  const buffer=Buffer.from(await blob.arrayBuffer());
  const eocd=buffer.length-22;
  assert.equal(buffer.readUInt32LE(eocd),0x06054b50);
  assert.equal(buffer.readUInt16LE(eocd+10),5);
  let offset=buffer.readUInt32LE(eocd+16);
  for(const entry of [...manifest, null]){
    assert.equal(buffer.readUInt32LE(offset),0x02014b50);
    assert.equal(buffer.readUInt16LE(offset+8),0x800);
    assert.equal(buffer.readUInt16LE(offset+10),0);
    const local=buffer.readUInt32LE(offset+42);
    assert.equal(buffer.readUInt32LE(local),0x04034b50);
    const length=buffer.readUInt16LE(offset+28),size=buffer.readUInt32LE(offset+24);
    const name=buffer.toString("utf8",offset+46,offset+46+length);
    assert.equal(name,entry?'files/'+entry.name:'index.json');
    assert.equal(buffer.toString('utf8',local+30,local+30+length),name);
    const data=buffer.subarray(local+30+length,local+30+length+size);
    assert.equal(buffer.readUInt32LE(offset+16),crc32(data));
    if(entry)assert.equal(hash(data),entry.hash);
    else assert.deepEqual(JSON.parse(data),manifest);
    offset+=46+length;
  }
  assert.equal(offset,eocd);
  if(process.argv.includes('--python')){
    const {spawnSync}=require('node:child_process');
    const read=spawnSync(process.env.PYTHON || (process.platform==='win32'?'python':'python3'),['-I','-B','-c',`
import base64,hashlib,io,json,sys,zipfile
archive=zipfile.ZipFile(io.BytesIO(base64.b64decode(sys.argv[1])))
assert archive.testzip() is None
manifest=json.loads(archive.read("index.json"))
assert set(archive.namelist())=={"files/"+x["name"] for x in manifest}|{"index.json"}
for entry in manifest:
      data=archive.read("files/"+entry["name"])
      assert len(data)==entry["size"] and hashlib.sha256(data).hexdigest()==entry["hash"]
print(json.dumps(manifest))
  `,buffer.toString('base64')],{timeout:10000});
    if(read.error)throw read.error;
    assert.equal(read.status,0,read.stderr.toString());
    assert.deepEqual(JSON.parse(read.stdout),manifest);
    console.log("PASS Python zipfile readback");
  }
  assert.deepEqual(await compare([file('first'),file('ОФИС №3.TXT','Привет',123456),file('index.json','[]'),items[3]],manifest),
    {added:['first'],changed:['index.json'],removed:['Схема 🎨.bin'],same:2});
  assert.equal((await compare([...items].reverse(),manifest)).same,4);
  assert.equal((await compare([],manifest)).removed.length,4);
  const oversized=new File([new Uint8Array(11*1024*1024)],'max.bin');
  const full=[oversized,...Array.from({length:127},(_,i)=>file('sample'+i,''))];
  const backup=await create(full);
  assert.equal(backup.manifest.length,128);
  assert.ok(backup.blob.size<=12*1024*1024);
  await assert.rejects(create([...full,file('too_many','')]));
  await assert.rejects(create([oversized,file('extra')]));
  await assert.rejects(compare([oversized,file('extra')],manifest));
  await assert.rejects(create([]));
  for(const name of ['', '.', '..', '../x', 'dir/name', 'dir\\name', 'C:abc', 'a|b', 'a\0b',
      'con', 'COM1.txt', 'lpt².js', 'AUX .dat', 'tail.', 'space ', 'a\u202ex', '\ud800', 'ф'.repeat(130)])
    await assert.rejects(create([file(name)]),Error,JSON.stringify(name));
  await assert.rejects(create([file('А.txt'),file('а.TXT')]));
  await assert.rejects(create([file('café'),file('cafe\u0301')]));
  await assert.rejects(compare(items,[manifest[0],manifest[0]]));
  await assert.rejects(compare(items,[{...manifest[0],hash:'wrong'}]));
  console.log('PASS ZIP · UTF-8, CRC, SHA-256, compare, size and count caps, unsafe names and duplicate names');
}
test().catch(err=>{console.error(err);process.exitCode=1});
