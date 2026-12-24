function parse(s){
 const root=[],stack=[root];let n=0;
 for(const [v] of s.matchAll(/"(?:[^"\\]|\\.)*"|\(|\)|[^\s()"]+/g)){
  if(++n>2200000||stack.length>90)throw Error('Слишком сложная схема.');
  if(v===')'){if(stack.length<2)throw Error('Лишняя скобка.');stack.pop();continue}
  const a=stack.at(-1);
  if(v==='('){const b=[];a.push(b);stack.push(b)}
  else a.push(v.startsWith('"')?v.slice(1,-1).replace(/\\(.)/g,'$1'):v)
 }
 if(stack.length!==1||root.length!==1||!['kicad_sch','kicad_pcb'].includes(root[0]?.[0]))throw Error('Нужен файл KiCad 6+.');
 return root[0]
}
const all=(a,k)=>a.filter(x=>Array.isArray(x)&&x[0]===k),get=(a,k)=>all(a,k)[0]||[],xy=a=>[+a[1],+a[2]],at=a=>xy(get(a,'at'));
const transform=(x,y,d=0,mx=1,my=1)=>{
 let t=-d*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
 return ([u,v])=>[x+mx*u*c-my*v*s,y+mx*u*s+my*v*c]
};
function drawing(root){
 const netNames=new Map(all(root,'net').map(([,id,name])=>[id,name])),parent=new Map(),labels=new Map();
 const key=pt=>pt.map(n=>Math.round(n*10000)).join(',');
 function find(k){
  let n=k;while(parent.has(n))n=parent.get(n);
  while(parent.has(k)){const t=parent.get(k);parent.set(k,n);k=t}return n
 }
 for(const a of all(root,'wire')){
  const points=all(get(a,'pts'),'xy').map(v=>key(xy(v)));
  for(const p of points){const x=find(points[0]),y=find(p);if(x!==y)parent.set(y,x)}
 }
 for(const a of root.filter(Array.isArray)){
  let name=['label','global_label','hierarchical_label'].includes(a[0])?a[1]:get(a,'lib_id')[1]?.match(/^power:(.+)$/)?.[1];
  if(name&&name!=='PWR_FLAG')labels.set(find(key(at(a))),name)
 }
 const links=all(root,'sheet').map(a=>{
  const value=attr=>all(a,'property').find(p=>p[1]?.toLowerCase().replace(/\s/g,'')===attr)?.[2]||'';
  const file=value('sheetfile').split(/[\\/]/).pop();
  return {file,title:value('sheetname')||file,id:get(a,'uuid')[1]||'',pins:all(a,'pin').map(p=>[p[1],labels.get(find(key(at(p))))])}
 }).filter(x=>x.file);
 const global=new Set(all(root,'global_label').map(l=>l[1]));
 for(const symbol of all(root,'symbol')){
  const n=get(symbol,'lib_id')[1]?.match(/^power:(.+)$/)?.[1];if(n)global.add(n)
 }
 let current='';
 const objects=[],refs=[],lines='#277863',red='#9c4430',blue='#274778';
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 function mark(points,color,text='',width=.22,r=0){
  if(!points.length||points.some(q=>!q.every(Number.isFinite)))return;
  if(objects.length>200000)throw Error('Слишком много графических объектов.');
  for(const [x,y] of points){minX=Math.min(x-r,minX);minY=Math.min(y-r,minY);maxX=Math.max(x+r,maxX);maxY=Math.max(y+r,maxY)}
  objects.push({points,color,text,width,r,net:current})
 }
 const lib=new Map(all(get(root,'lib_symbols'),'symbol').map(x=>[x[1],x]));
 function draw(a,f=q=>q){
  let k=a[0],start=xy(get(a,'start')),end=xy(get(a,'end'));
  const tag=get(a,'net');
  current=tag[2]||netNames.get(tag[1])||tag[1]||'';
  if(k==='wire')current=labels.get(find(key(xy(get(get(a,'pts'),'xy')))))||'';
  if(k==='junction')current=labels.get(find(key(at(a))))||'';
  if(['label','global_label','hierarchical_label'].includes(k))current=a[1];
  if(['wire','bus','polyline'].includes(k))mark(all(get(a,'pts'),'xy').map(x=>f(xy(x))),k==='wire'?lines:k==='bus'?blue:red);
  if(['rectangle','gr_rect','fp_rect'].includes(k)){
   let [x,y]=start,[u,v]=end;mark([start,[x,v],end,[u,y],start].map(f),red)
  }
  if(['fp_line','gr_line','segment','pin'].includes(k)){
   if(k==='pin'){
    const t=get(a,'at');if(!t.length)return;
    start=xy(t);end=transform(...start,-(+t[3]||0))([+get(a,'length')[1],0]);
   }
   mark([start,end].map(f),get(a,'layer')[1]==='B.Cu'?blue:red,'',+get(a,'width')[1]||.18)
  }
  if(['label','global_label','hierarchical_label','text'].includes(k))mark([f(at(a))],blue,String(a[1]).slice(0,120));
  if(['junction','via','pad','circle'].includes(k)){
   const pad=xy(get(a,'size'));mark([f(k==='circle'?xy(get(a,'center')):at(a))],k==='junction'?lines:red,'',.2,k==='circle'?+get(a,'radius')[1]||.5:Math.min(...pad)/2||.42)
  }
 }
 for(const a of root.filter(Array.isArray)){
  const k=a[0];draw(a);
  if(k==='sheet'){
   const [x,y]=at(a),[w,h]=xy(get(a,'size'));mark([[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]],blue);mark([[x,y-1]],blue,get(a,'property')[2])
  }
  if(k!=='symbol'&&k!=='footprint')continue;
  const [x,y]=at(a),mirror=get(a,'mirror')[1],unit=+get(a,'unit')[1]||1;
  const f=transform(x,y,+get(a,'at')[3]||0,mirror==='y'?-1:1,k==='footprint'||mirror==='x'?1:-1);
  if(k==='footprint')allChildren(a,f);
  else{
   let def=lib.get(get(a,'lib_id')[1]);
   if(def)for(const sub of all(def,'symbol')){
    const [,u,style]=sub[1].match(/_(\d+)_(\d+)$/)||[];
    if((!+u||+u===unit)&&+style!==2)allChildren(sub,f)
   }else mark([[x,y]],red,'?',.22,1)
  }
  current='';const names=[];
  for(const prop of all(a,'property').filter(p=>['Reference','Value'].includes(p[1]))){
   names[prop[1]==='Reference'?0:1]=prop[2];if(get(get(prop,'effects'),'hide')[1]==='yes'||get(prop,'hide')[1]==='yes')continue;
   const pt=at(prop),idx=objects.length;mark([k==='symbol'?pt:f(pt)],blue,prop[2]);
   if(prop[1]==='Reference'&&objects[idx])objects[idx].ref=refs.length
  }
  const instances=all(get(a,'instances'),'project').flatMap(p=>all(p,'path').map(v=>[v[1],get(v,'reference')[1]]));
  refs.push({x,y,label:names.join(' '),instances})
 }
 function allChildren(a,f){for(const sub of a)if(Array.isArray(sub))draw(sub,f)}
 if(!objects.length)throw Error('Нет поддерживаемой графики на листе.');
 return {objects,refs,links,global,uuid:get(root,'uuid')[1]||'',names:new Set(objects.map(o=>o.net).filter(Boolean)),bounds:[minX,minY,maxX,maxY],pcb:root[0]==='kicad_pcb',wires:all(root,root[0]==='kicad_pcb'?'segment':'wire').length}
}
export function board($,notice){
 const canvas=$('sheet');let doc,z=1,ox=0,oy=0,selected,drag;
 let docs=[],peer,missing=[],net='';
 const twin=$('twin'),match=(d,n)=>!!net&&!!n&&d.resolve(n)===net;
 function draw(){
  paint(canvas,doc,z,ox,oy,selected);
  if(peer){
   const [x,y,u,v]=peer.bounds,w=twin.clientWidth,h=twin.clientHeight,s=Math.min(w/(u-x+16),h/(v-y+16));
   paint(twin,peer,s,(w-s*(x+u))/2,(h-s*(y+v))/2)
  }
 }
 function paint(canvas,doc,z,ox,oy,selected){
  const ctx=canvas.getContext("2d");
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||!doc)return;
  canvas.width=w*2;canvas.height=h*2;ctx.setTransform(z*2,0,0,z*2,ox*2,oy*2);
  for(const {points,color,text,width,r,net:n,ref} of doc.objects){
   const hit=match(doc,n);ctx.globalAlpha=!net||hit?1:.32;
   const [x,y]=points[0];ctx.strokeStyle=ctx.fillStyle=hit?"#ef4800":color;ctx.beginPath();ctx.lineWidth=Math.max((hit?3:.7)/z,width);
   if(r>0){ctx.arc(x,y,r,0,2*Math.PI);r>.8?ctx.stroke():ctx.fill()}
   if(text){ctx.font='1.4px sans-serif';ctx.fillText(ref==null?text:doc.refs[ref].label.split(' ')[0],x,y)}
   else if(points.length>1){ctx.moveTo(x,y);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.stroke()}
  }
  ctx.globalAlpha=1;
  if(selected){ctx.strokeStyle='#ff8319';ctx.lineWidth=3/z;ctx.beginPath();ctx.arc(selected.x,selected.y,6,0,2*Math.PI);ctx.stroke()}
 }
 function fit(){
  if(!doc)return;
  const [x,y,u,v]=doc.bounds,w=canvas.clientWidth,h=canvas.clientHeight;
  z=Math.min(w/(u-x+16),h/(v-y+16));ox=(w-z*(x+u))/2;oy=(h-z*(y+v))/2;selected=null;draw()
 }
 function zoom(n,x=canvas.clientWidth/2,y=canvas.clientHeight/2){
  const next=Math.min(220,Math.max(.01,z*n));ox=x-(x-ox)*next/z;oy=y-(y-oy)*next/z;z=next;draw()
 }
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-.001*e.deltaY),e.offsetX,e.offsetY)};
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX-ox,e.clientY-oy]};
 canvas.onpointermove=e=>{if(drag){ox=e.clientX-drag[0];oy=e.clientY-drag[1];draw()}};
 canvas.onlostpointercapture=()=>drag=null;
 $('zh').onclick=fit;$('zi').onclick=()=>zoom(1.35);$('zo').onclick=()=>zoom(.74);
 function search(){
  const s=$('lookup').value.trim().toLowerCase();
  const exact=d=>d.refs.some(p=>p.label.toLowerCase().split(' ')[0]===s);
  const target=[doc,...docs].find(exact)||[doc,...docs].find(d=>d.refs.some(p=>p.label.toLowerCase().includes(s)));
  if(target&&target!==doc)show(target);
  const choices=doc.refs.filter(p=>p.label.toLowerCase().includes(s));
  selected=choices.find(p=>p.label.toLowerCase().split(' ')[0]===s)||choices[0];
  if(!selected||!s){fit();if(s)notice('Компонент не найден');return}
  z=14;ox=canvas.clientWidth/2-selected.x*z;oy=canvas.clientHeight/2-selected.y*z;draw();notice(selected.label)
 }
 $('find').onclick=search;$('lookup').onkeydown=e=>{if(e.key==='Enter')search()};
 new ResizeObserver(draw).observe(canvas);
 function show(d){
  doc=d;$('sheets').value=String(docs.indexOf(d));
  const count=a=>a.objects.reduce((n,o)=>n+Number(match(a,o.net)),0);
  const has=a=>a.names.has(net);
  peer=net&&docs.find(a=>a.pcb!==d.pcb&&has(a));twin.hidden=!peer;$('partner').disabled=!peer;
  $('sheetInfo').textContent=d.name+' · '+d.refs.length+(d.pcb?' корпусов · ':' символов · ')+d.wires+(d.pcb?' сегментов':' проводов')+(missing.length?' · Не загружено или цикл — '+missing.join(', '):'');
  $('netTitle').textContent=net?'Подсветка · '+net+' · '+count(doc)+(peer?' ↔ '+peer.name+' · '+count(peer):' · нет пары')+' · по именам сетей и путям листов':'';
  fit()
 }
 $('partner').onclick=()=>peer&&show(peer);
 $('sheets').onchange=e=>show(docs[+e.target.value]);
 $('nets').onchange=e=>{
  net=e.target.value;
  const has=a=>a.names.has(net);
  show(!net||has(doc)?doc:docs.find(has)||doc)
 };
 const open=(s,name)=>open.batch([[name,s]]);
 open.batch=list=>{
  const map=new Map(list.map(([name,s])=>[name,{name,...drawing(parse(s))}]));
  if(map.size!==list.length)throw Error('Файлы с одинаковыми именами. Выберите один проект.');
  const child=new Set([...map.values()].flatMap(d=>d.links.map(l=>l.file))),seen=new Set(),ancestors=new Set();
  const boardNets=new Set([...map.values()].filter(d=>d.pcb).flatMap(d=>[...d.names]));
  const next=[],notes=[],tree=document.createDocumentFragment();
  let total=0;
  function visit(name,depth,path='',ids='',aliases=new Map()){
   if(!map.has(name)||ancestors.has(name)){if(notes.length<60)notes.push(name);return}
   const raw=map.get(name);
   total+=raw.refs.length+raw.names.size+raw.links.length;
   if(next.length>=512||total>220000)throw Error('Слишком большое дерево листов.');
   seen.add(name);ancestors.add(name);
   const d={...raw,name:path?path+' · '+name:name};
   const idPath=ids||'/'+raw.uuid;
   if(ids)d.refs=raw.refs.map(ref=>{
    const number=ref.instances.find(([p])=>p===idPath)?.[1];
    return number?{...ref,label:number+' '+ref.label.split(' ').slice(1).join(' ')}:ref
   });
   d.resolve=n=>{
    if(!n||raw.pcb||raw.global.has(n))return n;
    if(aliases.has(n))return aliases.get(n);
    const scoped=path+'/'+n;
    if(boardNets.has(scoped))return scoped;
    return boardNets.has(n)?n:scoped
   };
   d.names=new Set([...raw.names].map(d.resolve));
   tree.append(new Option('· '.repeat(depth)+d.name,String(next.length)));next.push(d);
   for(const link of d.links){
    const pins=new Map(link.pins.filter(([,v])=>v).map(([k,v])=>[k,d.resolve(v)]));
    visit(link.file,depth+1,path+'/'+link.title,idPath+'/'+link.id,pins)
   }
   ancestors.delete(name)
  }
  for(const [name,d] of map)if(!child.has(name)&&!d.pcb)visit(name,0);
  for(const name of map.keys())if(!seen.has(name))visit(name,0);
  docs=next;missing=notes;net='';$('lookup').value='';$('sheets').replaceChildren(tree);
  const names=new Set(docs.flatMap(d=>[...d.names]));
  $('nets').replaceChildren(new Option('Все сети',''));
  const options=document.createDocumentFragment();
  for(const n of [...names].sort())options.append(new Option(n,n));
  $('nets').append(options);show(docs[0])
 };
 return open
}
export const sample='(kicad_sch (lib_symbols (symbol "Device:R" (symbol "R_1_1" (rectangle (start -4 1.5)(end 4 -1.5)) (pin passive line (at -7 0 0)(length 3))(pin passive line (at 7 0 180)(length 3))))) (symbol (lib_id "Device:R")(at 40 30 0)(property "Reference" "R1" (at 39 27))(property "Value" "10k" (at 39 34))) (wire (pts (xy 18 30)(xy 33 30))) (label "VCC" (at 18 30)) (wire (pts (xy 47 30)(xy 65 30)))(junction (at 55 30))(label "OUT" (at 65 30))(wire (pts (xy 55 30)(xy 55 42)))(label "SENSE" (at 55 42)))';
