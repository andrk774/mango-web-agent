'use strict';
// Values from Tor Project's signed sha256sums-signed-build.txt. Update only after
// verifying the signature against EF6E286DDA85EA2A4BA7DE684E2C6E8793298290.
const fs=require('node:fs'),path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const {Transform}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const version='16.0.4';
const packages={
  win32:['windows-x86_64','portable-'+version+'.exe',126601632,'ef457b65ffcaeff5f5b54ca8e9c0feaf69e225dc1c571f508c6bf31472982578'],
  linux:['linux-x86_64',version+'.tar.xz',150176148,'8c2a2a21b697264e5e6fdd9d0646429db14672d2c0d0b4dae3b5c93dca121855']
};
function release(os=process.platform,arch=process.arch){
  if(arch!=='x64'||!Object.hasOwn(packages,os))return null;
  const [platform,tail,size,digest]=packages[os];
  const name='tor-browser-'+platform+'-'+tail;
  return {version,name,size,digest,manifest:'https://aus1.torproject.org/torbrowser/update_3/release/download-'+platform+'.json',
    binary:'https://dist.torproject.org/torbrowser/'+version+'/'+name};
}
async function save(body,dest,pkg,signal,progress){
  const tmp=dest+'.'+randomUUID()+'.part';
  const hash=createHash('sha256');
  let total=0,last=-1;
  const meter=new Transform({transform(chunk,enc,done){
    total+=chunk.length;
    if(total>pkg.size)return done(Error('Превышен ожидаемый размер загрузки.'));
    hash.update(chunk);
    const n=Math.min(99,Math.floor(100*total/pkg.size));
    if(n!==last){progress(n);last=n;}
    done(null,chunk);
  }});
  const cleanup=()=>{try{fs.unlinkSync(tmp);}catch{}};
  process.once('exit',cleanup);
  try{
    await pipeline(body,meter,fs.createWriteStream(tmp,{flags:'wx',mode:0o600}),{signal});
    if(total!==pkg.size||hash.digest('hex')!==pkg.digest)throw Error('Не совпали размер или SHA-256. Файл не сохранён.');
    if(process.platform==='win32'){
      // Keep Windows' Internet zone checks on downloads saved by the app.
      await fs.promises.writeFile(tmp+':Zone.Identifier','[ZoneTransfer]\r\nZoneId=3\r\n');
    }
    signal.throwIfAborted();
    // Publish only a complete, verified file. Never replace an existing name.
    await fs.promises.link(tmp,dest);
    progress(100);
  }finally{
    process.removeListener('exit',cleanup);cleanup();
  }
}
async function download(pkg,dir,fetchFile,signal,progress=()=>{}){
  const dest=path.join(dir,pkg.name);
  if(fs.existsSync(dest))throw Error('Такой файл уже есть. Выберите другую папку.');
  const get=async url=>{
    const r=await fetchFile(url,{redirect:'error',cache:'no-store',credentials:'omit',signal});
    if(r.status!==200||!r.body)throw Error('Сервер Tor Project вернул HTTP '+r.status+'.');
    return r;
  };
  const meta=await get(pkg.manifest);
  const chunks=[];let size=0;
  for await(const chunk of meta.body){
    size+=chunk.length;
    if(size>8192)throw Error('Некорректное описание выпуска Tor Browser.');
    chunks.push(chunk);
  }
  const info=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(info.version!==pkg.version||info.binary!==pkg.binary){
    throw Error('Выпуск изменился. Скачайте актуальную версию с сайта Tor Project.');
  }
  const r=await get(pkg.binary);
  await save(r.body,dest,pkg,signal,progress);
  return dest;
}
module.exports={release,download};
