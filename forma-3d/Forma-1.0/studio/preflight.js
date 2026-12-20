// Estimates only. Score the foreground on transparent images, avoid judging the background.
export function advice(rgba,w,h,width,height){
 let opaque=0,visible=0,edge=0,light=0,dark=0,delta=0,pairs=0;
 let x0=w,x1=0,y0=h,y1=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(x+w*y)*4;
  if(rgba[i+3]<32)continue;
  visible++;
  if(rgba[i+3]<128)continue;
  opaque++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  if(!x||!y||x===w-1||y===h-1)edge++;
  const l=(rgba[i]*.2126+rgba[i+1]*.7152+rgba[i+2]*.0722);
  if(l>247)light++;
  if(l<9)dark++;
  for(const j of [x?i-4:-1,y?i-w*4:-1])if(j>=0&&rgba[j+3]>=128){
   delta+=Math.abs(l-(rgba[j]*.2126+rgba[j+1]*.7152+rgba[j+2]*.0722));pairs++;
  }
 }
 const tips=[],alpha=visible<w*h*.97;
 if(!opaque)tips.push('Почти всё изображение прозрачно. Выберите другой кадр.');
 else{
  if(alpha&&edge>2)tips.push('Предмет касается края. Проверьте, попал ли он в кадр целиком.');
  if(alpha&&Math.max((x1-x0+1)/w,(y1-y0+1)/h)<.48)tips.push('Предмет занимает мало места. Снимите его крупнее.');
  if(Math.max(width,height)<720)tips.push('Для мелких деталей лучше взять оригинал крупнее 720 пикселей.');
  if(dark/opaque>.65||light/opaque>.85)tips.push('Много очень '+(dark>light?'тёмных':'светлых')+' пикселей. Проверьте освещение и фон.');
  if(pairs&&delta/pairs<1.15)tips.push('Мало контрастных деталей. Проверьте резкость снимка.');
 }
 return {size:width+' × '+height,alpha,tips};
}
