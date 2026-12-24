// Decode only four full frames. The video never leaves the current tab.
function wait(video,type,action) {
 return new Promise((resolve,reject)=>{
  const stop=err=>{
   clearTimeout(timer);
   video.removeEventListener(type,ready);video.removeEventListener('error',bad);
   err?reject(err):resolve();
  };
  const ready=()=>stop(),bad=()=>stop(Error('Не удалось прочитать видео. Выберите MP4 или WebM с поддерживаемым кодеком.'));
  const timer=setTimeout(bad,15000);
  video.addEventListener(type,ready);video.addEventListener('error',bad);
  try{action()}catch(e){stop(e)}
 });
}
export async function turntable(file,reverse,progress){
 if(!file||!file.size||file.size>512*1024*1024)throw Error('Выберите видео до 512 МБ.');
 const url=URL.createObjectURL(file),video=document.createElement('video');
 video.muted=true;video.playsInline=true;video.preload='auto';
 try{
  await wait(video,'loadedmetadata',()=>video.src=url);
  if(!Number.isFinite(video.duration)||video.duration<1||video.duration>180)
   throw Error('Нужен один полный оборот длительностью от 1 до 180 секунд.');
  const w=video.videoWidth,h=video.videoHeight,scale=Math.min(1,1536/Math.max(w,h));
  if(!w||!h||w*h>33554432)throw Error('Выберите видео с разрешением до 32 Мп.');
  const frames={},canvas=document.createElement('canvas');
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext('2d',{alpha:false});
  const order=reverse?['front','left','back','right']:['front','right','back','left'];
  for(const [i,key] of order.entries()){
    progress(i+1);
    await wait(video,'seeked',()=>video.currentTime=i*video.duration/4);
    ctx.drawImage(video,0,0,canvas.width,canvas.height);
    const img=new Image();img.src=canvas.toDataURL('image/png');await img.decode();
    frames[key]=img;
  }
  return frames;
 }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}
