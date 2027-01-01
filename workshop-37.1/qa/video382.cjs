'use strict';
// node qa/video382.cjs [--browser]  (browser mode also needs Playwright).
// --emit is used by test_video382.py for independent ZIP and WAV validation.
const assert = require('node:assert/strict');
const path = require('node:path');
const app = path.resolve(__dirname, '..', 'app');
globalThis.window = globalThis;
globalThis.crypto ??= require('node:crypto').webcrypto;
globalThis.File ??= require('node:buffer').File;
require(path.join(app,'video-core382.js'));
require(path.join(app,'video-zip382.js'));
const C = VideoCore382, Z = VideoFiles382;
const nearly = (x,y) => assert.ok(Math.abs(x-y)<1e-8, x+' != '+y);

function fixture(){
  // Mono PCM with two constant levels. A seek into the second half can be
  // verified independently by decoding and rendering a slice in the browser.
  const pcm = Buffer.alloc(44+32000);
  pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length-8,4); pcm.write('WAVEfmt ',8);
  pcm.writeUInt32LE(16,16); pcm.writeUInt16LE(1,20); pcm.writeUInt16LE(1,22);
  pcm.writeUInt32LE(16000,24); pcm.writeUInt32LE(32000,28);
  pcm.writeUInt16LE(2,32); pcm.writeUInt16LE(16,34);
  pcm.write('data',36); pcm.writeUInt32LE(32000,40);
  for(let i=0;i<16000;i++)pcm.writeInt16LE(i<8000?8192:-8192,44+i*2);
  const file = new File([pcm],'Пример.wav',{type:'audio/wav'});
  const asset = C.uid(), assets = new Map([[asset,{file,kind:'audio',length:1}]]);
  const p = C.empty();
  p.name='Тест переноса'; p.ratio='9:16';
  const c=C.clip({asset,lane:3,start:.25,len:.5,speed:2});
  p.clips.push(c,C.clip({lane:4,text:'Текст',len:1}));
  C.split(p,c,.5);
  C.validate(p,assets);
  return {p,assets,snap:Z.snapshot(p,assets)};
}

function timeline(){
  assert.deepEqual(C.layout('16:9',1080),[1920,1080]);
  assert.deepEqual(C.layout('9:16','1080'),[1080,1920]);
  assert.deepEqual(C.layout('1:1',720),[720,720]);
  assert.throws(()=>C.layout('1:1',2160));
  const asset=C.uid(), assets=new Map([[asset,{kind:'video',length:8}]]);
  const p=C.empty(), c=C.clip({asset,start:1.125,len:3,offset:1,speed:2,transition:'fade'});
  const overlay=C.clip({asset,start:1.5,len:2,lane:1});
  p.clips.push(c,overlay);
  C.validate(p,assets);
  const original=structuredClone(p);
  for(const time of [c.start,c.start+.049,C.end(c)-.049,C.end(c),10]){
    assert.throws(()=>C.split(p,c,time));
    assert.throws(()=>C.trim(c,time,true));
    assert.throws(()=>C.trim(c,time,false));
  }
  assert.deepEqual(p,original);
  const tail=C.split(p,c,2.375);
  assert.notEqual(tail.id,c.id);
  assert.equal(tail.transition,'cut'); assert.equal(c.transition,'fade');
  assert.equal(C.end(c),tail.start);
  nearly(tail.offset,3.5); nearly(C.end(tail),4.125);
  for(const audio of [true,false]){
    const ranges=C.spans(p,audio);
    assert.equal(ranges.get(c),ranges.get(tail));
    nearly(ranges.get(c).end,4.125);
  }
  tail.transition='slide';
  const ranges=C.spans(p);
  assert.notEqual(ranges.get(c),ranges.get(tail));
  tail.transition='cut';
  C.trim(c,1.5,true); C.trim(tail,3.5,false);
  nearly(c.offset,1.75); nearly(c.len,.875);
  nearly(tail.offset,3.5); nearly(tail.len,1.125);
  C.validate(p,assets);
  const next={...tail,id:C.uid(),start:6};
  const separated=C.spans({...p,clips:[c,next]});
  assert.notEqual(separated.get(c),separated.get(next));
  p.clips.push(next);
  next.len=C.round(next.len*next.speed/.5); next.speed=.5;
  nearly(next.len*next.speed,tail.len*tail.speed);
  C.pack(p,0);
  assert.equal(c.start,0);
  assert.equal(tail.start,C.end(c));
  assert.equal(next.start,C.end(tail));
  assert.deepEqual(overlay,original.clips[1]);
  nearly(C.duration(C.validate(p,assets)),6.5);
  for(const bad of [{id:c.id},{start:0},{lane:2},{speed:0},{speed:4.01},{speed:NaN},
                    {offset:8},{asset:C.uid()},{transition:'unknown'},{mask:'unknown'},
                    {effect:'unknown'},{len:.049},{start:179},{lane:1.1}]){
    assert.throws(()=>C.validate({...p,clips:[c,overlay,tail,{...next,...bad}]},assets),JSON.stringify(bad));
  }
  const captions=Array.from({length:240},(_,i)=>C.clip({lane:5,len:.5,start:i*.5,text:'Да'}));
  C.validate({...p,clips:captions},assets);
  assert.throws(()=>C.validate({...p,clips:[...captions,C.clip({lane:5,start:120})]},assets));
  assert.throws(()=>C.validate({...p,clips:[C.clip({lane:5,start:180})]},assets));
}

async function archive(){
  const {p,assets,snap}=fixture();
  assert.equal(snap.files.length,1);
  const blob=await Z.pack(snap);
  const loaded=await Z.unpack(blob);
  assert.equal(loaded.doc,snap.doc);
  assert.deepEqual(await loaded.files[0].arrayBuffer(),await snap.files[0].arrayBuffer());
  assert.deepEqual(C.validate(Z.parse(loaded.doc).project,assets),p);
  const raw=Buffer.from(await blob.arrayBuffer()), end=raw.length-22;
  const dir=raw.readUInt32LE(end+16),second=raw.indexOf('media/1');
  assert.ok(dir>second && second>0);
  const corruptOffsets=[0,6,8,14,18,22,26,28,30,42,second,second+7,dir,dir+16,dir+34,dir+42,dir+46,
                        end,end+4,end+6,end+8,end+10,end+12,end+16,end+20];
  for(const i of corruptOffsets){
    const damaged=Buffer.from(raw); damaged[i]^=1;
    await assert.rejects(Z.unpack(new Blob([damaged])), 'Accepted damaged ZIP byte '+i+' (end '+end+', central '+dir+')');
  }
  for(const bad of [blob.slice(0,0),blob.slice(0,-1),new Blob([blob,'x'])])await assert.rejects(Z.unpack(bad));
  const doc=JSON.parse(snap.doc),a=doc.media[0];
  for(const media of [[a,a],[{...a,size:0}],[{...a,size:C.bytes+1}],[{...a,id:'../escape'}],
                      [{...a,name:'x'.repeat(181)}],[{...a,type:'x'.repeat(121)}]]){
    assert.throws(()=>Z.parse(JSON.stringify({...doc,media})));
  }
  const refs=new Map(), clips=[];
  for(let i=0;i<49;i++){
    const asset=C.uid();
    refs.set(asset,{file:snap.files[0]});
    clips.push(C.clip({asset,lane:2,start:i,len:1}));
  }
  assert.throws(()=>Z.snapshot({...p,clips},refs));
  // UTF-8 bytes, rather than JavaScript UTF-16 length, determine the limit.
  const huge={...p,clips:Array.from({length:240},(_,i)=>C.clip({lane:4,len:.5,start:i*.5,text:'\0'.repeat(320)}))};
  assert.throws(()=>Z.snapshot(huge,new Map()));
  assert.throws(()=>Z.parse(JSON.stringify({...doc,padding:'Я'.repeat(270000)})));
  return raw;
}

async function browserCheck(raw){
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
  try {
    const page=await browser.newPage(),external=[];
    const origin='https://mango-video.invalid/';
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(url===origin)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Test</title>'});
      external.push(url);return route.abort();
    });
    await page.goto(origin);
    for(const name of ['video-core382.js','video-zip382.js'])await page.addScriptTag({path:path.join(app,name)});
    const result=await page.evaluate(async encoded=>{
      const Z=VideoFiles382,C=VideoCore382;
      const zip=new File([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],'Перенос.zip');
      const imported=await Z.unpack(zip);
      const a=await Z.storage(),b=await Z.storage();
      await a.load();await b.load();
      await a.save(imported);
      let conflict=false;
      try{await b.save({doc:'stale',files:[]})}catch(e){conflict=e.message.includes('другом окне')}
      const reopened=await (await Z.storage()).load();
      const {project,media}=Z.parse(reopened.doc);
      const audio=await new OfflineAudioContext(1,16000,16000).decodeAudioData(await reopened.files[0].arrayBuffer());
      const assets=new Map([[media[0].id,{audio,kind:'audio',length:audio.duration}]]);
      C.validate(project,assets);
      const mixed=await C.mix(project,assets,16000);
      const samples=mixed.getChannelData(0);
      const solo=(await C.mix(project,assets,16000,project.clips[0].id)).getChannelData(0);
      const silent=await C.mix(project,assets,16000,project.clips[1].id);
      return {conflict,name:project.name,len:mixed.length,channels:mixed.numberOfChannels,
              samples:[samples[800],samples[6000],samples[10000],samples[14000]],
              solo:[solo[6000],solo[10000]],silent};
    },raw.toString('base64'));
    const {samples,solo,...properties}=result;
    assert.deepEqual(properties,{conflict:true,name:'Тест переноса',len:16000,channels:1,silent:null});
    // Some PCM decoders normalize positive integers by 32767 and negatives
    // by 32768. Allow one quantization step and still verify exact silence.
    const actual=[...samples,...solo];
    [0,.25,-.25,0,.25,0].forEach((wanted,i)=>{
      if(!wanted)assert.equal(actual[i],0);
      else assert.ok(Math.abs(actual[i]-wanted)<1/32768);
    });
    assert.deepEqual(external,[]);
  } finally {await browser.close()}
}

(async()=>{
  if(process.argv.includes('--emit')){
    const zip=await Z.pack(fixture().snap);
    process.stdout.write(Buffer.from(await zip.arrayBuffer()));
    return;
  }
  timeline();
  const bytes=await archive();
  console.log('PASS timeline, speed, split, trim, clone, limits, ZIP roundtrip and rejected corruption');
  if(process.argv.includes('--browser')){
    await browserCheck(bytes);
    console.log('PASS IndexedDB conflict, reopen, actual WAV decode, speed and split sample alignment, offline');
  }
})().catch(e=>{console.error(e);process.exitCode=1});
