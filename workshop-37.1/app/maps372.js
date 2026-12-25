'use strict';
// Decode the geometry subset of vector tiles. Ignore unknown protobuf fields and external styles.
window.MangoMaps=(()=>{
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function check(ok){if(!ok)throw Error('Повреждена карта или превышен предел детализации')}
 function reader(b){
  let i=0;
  const v=()=>{let n=0;for(let p=0;p<70;p+=7){check(i<b.length);const x=b[i++];n+=(x&127)*2**p;if(x<128)return n}check(false)};
  const bytes=n=>{const start=i;i+=n;check(i<=b.length);return b.subarray(start,i)};
  const fields=cb=>{while(i<b.length){
   const k=v(),tag=Math.floor(k/8),type=k%8;
   check(tag>0&&[0,1,2,5].includes(type));
   cb(tag,type===0?v():bytes(type===2?v():type===1?8:4))
  }};
  return {fields,v,more:()=>i<b.length}
 }
 function vector(ctx,data,x,y){
  const utf=new TextDecoder(),layers=[];
  let budget=240000,labels=75;
  reader(data).fields((n,b)=>{
   if(n!==3)return;
   let name='',size=4096;const features=[],keys=[],values=[];
   reader(b).fields((k,v)=>{
    if(k===1)name=utf.decode(v);
    if(k===5)size=v;
    if(k===2){check(features.length<16000);features.push(v)}
    if(k===3)keys.push(utf.decode(v));
    if(k===4){let value='';reader(v).fields((i,f)=>{if(i===1)value=utf.decode(f)});values.push(value)}
   });
   check(size>=1&&size<=1e7&&layers.length<128);
   const order=/place|poi|label/.test(name)?4:/road|transport|boundary/.test(name)?3:/building/.test(name)?2:/water/.test(name)?1:0;
   layers.push({name,size,features,keys,values,order})
  });
  ctx.save();ctx.beginPath();ctx.rect(x,y,256,256);ctx.clip();
  try{
   for(const {name,size,features,keys,values} of layers.sort((a,b)=>a.order-b.order)){
    for(const feature of features){
     let kind=0,geom,tags,label='';
     reader(feature).fields((k,v)=>{if(k===3)kind=v;if(k===4)geom=v;if(k===2)tags=v});
     if(!kind||!geom)continue;
     if(tags&&kind===1){
      const t=reader(tags);
      while(t.more()){
       const key=keys[t.v()],value=values[t.v()];
       if(key==='name:ru'||key==='name_ru'||key==='name'&&!label)label=value||''
      }
     }
     let a=0,b=0;const r=reader(geom),delta=n=>n%2?-(n+1)/2:n/2;
     ctx.beginPath();
     while(r.more()){
      const word=r.v(),cmd=word%8,count=Math.floor(word/8);
      check([1,2,7].includes(cmd)&&count>0&&(budget-=count)>=0);
      if(cmd===7){ctx.closePath();continue}
      for(let i=0;i<count;i++){
       a+=delta(r.v());b+=delta(r.v());
       const px=x+a*256/size,py=y+b*256/size;
       if(kind===1){
        if(label&&labels-->0){ctx.fillStyle='#134238';ctx.font='bold 12px system-ui';ctx.fillText(label.slice(0,36),px,py)}
       }else if(cmd===1)ctx.moveTo(px,py);else ctx.lineTo(px,py)
      }
     }
     if(kind===3){
      ctx.fillStyle=/water|ocean/.test(name)?'#9fd5ee':/park|landuse|landcover|wood/.test(name)?'#badab2':/building/.test(name)?'#cfbea6':'#eee9d9';
      ctx.fill('evenodd')
     }
     if(kind===2){ctx.strokeStyle=/water/.test(name)?'#64aecf':/road|transport/.test(name)?'#df9651':'#90a89a';ctx.lineWidth=1.2;ctx.stroke()}
    }
   }
  }finally{ctx.restore()}
 }
 const project=([lon,lat])=>[(lon+180)/360,(1-Math.asinh(Math.tan(clamp(lat,-85.05112878,85.05112878)*Math.PI/180))/Math.PI)/2];
 const invert=([x,y])=>[x*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI];
 function parse(json){
  const lines=[],points=[],features=json.type==='FeatureCollection'?json.features:[json];
  check(features.length<=12000);
  let left=1,right=0,top=1,bottom=0,budget=150000;
  const point=v=>{
   check(--budget>=0&&Array.isArray(v)&&Number.isFinite(v[0])&&Number.isFinite(v[1])&&Math.abs(v[0])<=180&&Math.abs(v[1])<=90);
   const [x,y]=project(v);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);return [x,y]
  };
  for(const f of features){
   const g=f.geometry||f,coords=g.coordinates;
   if(g.type==='Point')points.push({xy:point(coords),name:String(f.properties?.name||f.properties?.title||'Точка').slice(0,70)});
   if(g.type==='MultiPoint')for(const c of coords)points.push({xy:point(c),name:''});
   if(g.type==='LineString')lines.push([coords.map(point),false]);
   if(['MultiLineString','Polygon'].includes(g.type))for(const c of coords)lines.push([c.map(point),g.type==='Polygon']);
   if(g.type==='MultiPolygon')for(const set of coords)for(const c of set)lines.push([c.map(point),true])
  }
  check(left<=right);
  return {points,lines,center:[(left+right)/2,(top+bottom)/2],zoom:clamp(Math.floor(Math.log2(1.3/Math.max(bottom-top,right-left,.00001))),0,17)}
 }
 async function open(box,row,api,values,share){
  const tiles=row.kind==='pmtiles';
  const meta=tiles?await api('map'):{min:0,max:20};
  const geo=tiles?'':new TextDecoder().decode(await api('preview',{},true));
  const layer=tiles?null:parse(JSON.parse(geo));
  let center=tiles?project([meta.lon,meta.lat]):layer.center,zoom=clamp(tiles?meta.zoom:layer.zoom,meta.min,meta.max);
  const controls=node('div','','row'),canvas=node('canvas'),status=node('p'),names=node('div','','o-places'),find=node('input');
  canvas.width=896;canvas.height=460;canvas.setAttribute('aria-label','Локальная карта. Нажмите, чтобы выбрать центр.');
  const ctx=canvas.getContext('2d'),cache=new Map();
  let turn=0,pins=values.pins;
  const xy=()=>invert(center).reverse().map(v=>v.toFixed(5)).join(', ');
  function list(){
   names.replaceChildren();
   const all=[...pins.map(p=>({...p,xy:project([p.lon,p.lat])})),...(layer?.points||[])].filter(p=>p.name&&p.name.toLowerCase().includes(find.value.toLowerCase()));
   for(const p of all.slice(0,60)){
    const btn=button(p.name,()=>{center=p.xy;return paint()});
    names.append(btn);
    if(p.id)names.append(button('Снять',async()=>{
     await api('unpin',{id:p.id});pins=pins.filter(q=>q.id!==p.id);list();await paint()
    },'plain'))
   }
  }
  async function paint(){
   const generation=++turn,size=256*2**zoom,ox=448-center[0]*size,oy=230-center[1]*size;
   const px=([x,y])=>[ox+x*size,oy+y*size];
   status.textContent=xy()+' · Масштаб '+zoom+(tiles?' · Чтение карты…':' · GeoJSON');
   ctx.fillStyle='#e6efe5';ctx.fillRect(0,0,896,460);ctx.strokeStyle='#d4e3d7';
   for(let x=ox%64;x<896;x+=64){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,460);ctx.stroke()}
   for(let y=oy%64;y<460;y+=64){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(896,y);ctx.stroke()}
   if(tiles){
    let count=0;
    for(let y=Math.max(0,Math.floor(-oy/256));y<Math.min(2**zoom,(460-oy)/256);y++){
     for(let x=Math.max(0,Math.floor(-ox/256));x<Math.min(2**zoom,(896-ox)/256);x++){
      if(turn!==generation||!canvas.isConnected)return;
      const key=[zoom,x,y].join('/');
      let raw=cache.get(key);
      if(!raw){
       raw=await api('tile',{x,y,z:zoom},true);
       if(cache.size>=22)cache.delete(cache.keys().next().value);
       if(raw.length<1024*1024)cache.set(key,raw)
      }
      if(!raw.length)continue;
      if(turn!==generation)return;
      const dx=x*256+ox,dy=y*256+oy;
      if(meta.kind===1)vector(ctx,raw,dx,dy);
      else{
       const pic=await createImageBitmap(new Blob([raw]));
       if(turn===generation)ctx.drawImage(pic,dx,dy,256,256);
       pic.close()
      }
      count++
     }
    }
    if(turn!==generation)return;
    status.textContent=xy()+' · Масштаб '+zoom+' · '+(count?'PMTiles · блоков '+count:'Нет данных в этой области')
   }else{
    for(const [coords,area] of layer.lines){
     ctx.beginPath();coords.forEach((c,i)=>i?ctx.lineTo(...px(c)):ctx.moveTo(...px(c)));
     if(area){ctx.fillStyle='#82c3ac80';ctx.fill('evenodd')}
     ctx.strokeStyle='#246c65';ctx.lineWidth=3;ctx.stroke()
    }
   }
   ctx.font='bold 16px system-ui';
   for(const p of [...(layer?.points||[]),...pins.map(p=>({...p,xy:project([p.lon,p.lat])}))]){
    const [x,y]=px(p.xy);
    if(x<0||x>896||y<0||y>460)continue;
    ctx.fillStyle=p.id?'#be5c27':'#065f52';ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();ctx.fillText(p.name,x+10,y-7)
   }
   ctx.lineWidth=2;ctx.strokeStyle='#7b3936';ctx.beginPath();ctx.moveTo(438,230);ctx.lineTo(458,230);ctx.moveTo(448,220);ctx.lineTo(448,240);ctx.stroke()
  }
  let start;
  canvas.onpointerdown=e=>{start=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};
  canvas.onpointerup=guard(async e=>{
   if(!start)return;
   const r=canvas.getBoundingClientRect(),dx=start[0]-e.clientX,dy=start[1]-e.clientY,move=Math.hypot(dx,dy)>4;
   const change=[(move?dx:e.clientX-r.left-r.width/2)*896/r.width,(move?dy:e.clientY-r.top-r.height/2)*460/r.height];
   start=null;center=center.map((v,i)=>clamp(v+change[i]/(256*2**zoom),0,1));await paint()
  });
  controls.append(button('−',()=>{zoom=Math.max(meta.min,zoom-1);return paint()}),button('+',()=>{zoom=Math.min(meta.max,zoom+1);return paint()}),
    button('Отметить центр',async()=>{
     const name=prompt('Название места');if(!name)return;
     const [lon,lat]=invert(center);await api('pin',{lat,lon,name});
     pins=(await api('state')).pins;list();await paint()
    }),button('Координаты',()=>share(xy())));
  if(geo&&geo.length<=11986)controls.append(button('Карта в Mango Почту',()=>MangoLocal.draftText('Маршрут · '+row.name,'Mango GeoJSON\n'+geo)));
  find.placeholder='Поиск по меткам и точкам GeoJSON';find.oninput=list;
  box.append(controls,canvas,status,find,names);list();await paint()
 }
 return {open,vector,parse}
})();
