'use strict';
(()=>{
 const $=id=>document.getElementById(id), M=MangoModels375, engine=MangoEngine375, mobile=window.MangoMobile374;
 const palette={'Медь':'#ff9046','Нефрит':'#44dfbb','Сталь':'#c1d4e5','Ирис':'#bca2ff'};
 const fmt=n=>n.toLocaleString('ru',{maximumFractionDigits:2});
 const status=(s,warning=false)=>{$('status').textContent=s;$('status').className=warning?'warn':''};
 const pressed=(b,v)=>b.setAttribute('aria-pressed',String(!!v));
 const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
 const checked=p=>p.watertight&&p.consistent_winding&&!p.non_manifold_edges&&!p.non_manifold_verts&&
                   !p.boundary_edges&&!p.degenerate_faces&&p.volume>0;
 let current,stl,part,spinning=false,busy=false,svg,quality,shade=palette['Медь'];
 let builtText='',changed='',unsaved=false;
 // A pending form is a different revision from the geometry rendered in the viewport.
 function refreshRevision(){
  if(busy)return;
  const params=[...$('fields').querySelectorAll('input')];
  const dimensions=params.some(f=>f.valueAsNumber!==current?.params?.[f.name]);
  changed=dimensions?'controls':$('description').value.trim()!==builtText?'command':'';
  $('pending').hidden=!changed;
  $('pendingText').textContent=dimensions?'Размеры изменены. На экране ещё прежняя деталь.':'Описание изменено. Постройте деталь перед сохранением.';
  $('apply').textContent=dimensions?'Применить':'Построить';
  $('description').disabled=$('create').disabled=dimensions;
  for(const f of params)f.disabled=changed==='command';
  $('controls').querySelector('button').disabled=!dimensions||!current;
  for(const id of ['motion','export','blueprint','repair','save'])$(id).disabled=!!changed||!current;
  if(current?.asset)$('save').disabled=true;
 }
 $('description').oninput=$('fields').oninput=refreshRevision;
 $('apply').onclick=()=>{
  if(changed)$(changed).querySelector('button').click();
 };
 $('discard').onclick=()=>{
  $('description').value=builtText;
  if(current)fields(current);
  refreshRevision();status('Ввод отменён. Сохранены последние применённые размеры.');
 };
 function allowReplace(question='Открыть другую деталь?'){
  if(!changed&&!unsaved)return true;
  const warning=changed?'Есть неприменённый ввод.':unsaved==='browser'?
   'Убедитесь, что файл проекта скачан.':'Изменения детали не сохранены.';
  return confirm(warning+' '+question);
 }
 const view=MangoRender375.mount($('stage'),()=>perf.disableGPU());
 const perf=window.MangoPerf375.mount($('perf'),s=>{
  quality=s;
  view.configure(s);
  $('engine').textContent='SCULTA　/　'+(s.backend==='cpu'?'CPU':'WEBGL 2')+(s.saving?' · ЭКО':'');
 });
 const action=fn=>async e=>{
  e?.preventDefault();
  if(busy)return;
  busy=true;
  document.body.setAttribute('aria-busy','true');
  const controls=[...document.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')]
    .filter(b=>!b.closest('#perf'));
  controls.forEach(b=>b.disabled=true);
  try{await fn(e)}
  catch(err){status(err.message||'Не удалось выполнить действие.',true)}
  finally{
   controls.forEach(b=>b.disabled=false);
   busy=false;
   document.body.removeAttribute('aria-busy');
   refreshRevision();
  }
 };
 function tab(name){
  for(const b of $('tabs').children){
   const active=b.dataset.tab===name;
   pressed(b,active);$(b.dataset.tab).hidden=!active;
  }
 }
 for(const b of $('tabs').children)b.onclick=()=>tab(b.dataset.tab);
 function color(hex){
  shade=hex;view.color(hex);
  for(const b of $('colors').children)pressed(b,b.dataset.hex===shade);
 }
 for(const [name,hex] of Object.entries(palette)){
  const b=node('button','');b.style.backgroundColor=hex;b.title=name;b.setAttribute('aria-label',name);
  b.dataset.hex=hex;b.onclick=()=>{if(shade!==hex)unsaved=true;color(hex)};$('colors').append(b);
 }
 color(shade);
 const preset=id=>M.presets.find(p=>p.id===id);
 function fields(model){
  $('controls').hidden=!!model.asset;$('importNote').hidden=!model.asset;
  $('fields').replaceChildren();
  for(const f of preset(model.id)?.fields||[]){
   const label=node('label',f.label+(f.unit==='шт'?' · шт':'')),input=document.createElement('input');
   Object.assign(input,{type:'number',name:f.key,value:model.params[f.key],required:true,step:'any',inputMode:'decimal'});
   input.title=f.min+' – '+f.max+' '+f.unit;label.append(input);$('fields').append(label);
  }
  for(const b of $('presets').children)pressed(b,b.dataset.id===model.id);
 }
 function mass(){
  const value=$('density').valueAsNumber;
  $('weight').textContent=!part||!checked(part)?'Для оценки массы нужна замкнутая сетка.':
   !$('density').validity.valid||!Number.isFinite(value)?'Введите плотность от 0,01 до 30.':
   'При заполнении 100% · '+fmt(part.volume*value/1000)+' г без поддержек.';
 }
 $('density').oninput=mass;
 function inspect(result,before){
  const list=$('checklist');list.replaceChildren();
  function add(ok,label){const p=node('div',(ok?'✓ ':'⚠ ')+label);if(!ok)p.className='warn';list.append(p)}
  add(part.watertight,'Открытых рёбер · '+part.boundary_edges);
  add(part.consistent_winding,part.consistent_winding?'Ориентация граней согласована':'Проверьте ориентацию граней');
  const defects=part.non_manifold_edges+(part.non_manifold_verts||0)+part.degenerate_faces;
  add(!defects,'Дефекты рёбер, вершин и граней · '+defects);
  add(part.components===1,'Отдельных частей · '+part.components);
  if(result.approximate)add(false,'Движок скорректировал положение при вырезании.');
  for(const c of current.checks||[])add(c.ok,c.text);
  for(const f of result.findings)add(false,f.message);
  $('repair').textContent=current.repair?'Отменить ремонт':'Исправить сетку';
  $('repaired').textContent=before?'Открытых рёбер до ремонта · '+before.boundary_edges+', после · '+part.boundary_edges+
    '. Проверьте отверстия перед печатью.':current.repair?'В проекте включён ремонт сетки. Проверьте отверстия перед печатью.':'Ремонт может закрыть открытые отверстия. Исходный файл не изменится.';
  mass();
 }
 async function build(model,description,{repairing=false,edited=false}={}){
  if(model.unsupported)throw Error(model.warnings[0]||'Уточните описание детали.');
  status('Строю геометрию…');
  const result=await engine.request(model),mesh=MangoRender375.geometry(result.bytes,result.part);
  const old=repairing&&model.repair?part:null;
  current=model;stl=result.bytes;part=result.part;
  if(description!==undefined)$('description').value=description;
  builtText=$('description').value.trim();
  unsaved=edited;
  $('description').placeholder='Опишите новую деталь и её размеры';
  $('title').textContent=model.name;
  $('size').textContent=part.size.map(fmt).join(' × ')+' мм   ·   '+fmt(part.tris)+' треуг.';
  fields(model);inspect(result,old);
  $('adjust').textContent=(model.warnings||[]).join('\n');
  view.set(mesh);
  if(!checked(part)||model.repair||repairing)tab('inspect');
  else tab('edit');
  if(!checked(part))status('Сетка требует проверки. Откройте вкладку «Проверка».',true);
  else if(model.warnings?.length)status('Проверьте изменения в параметрах. '+model.warnings[0],true);
  else status('Сетка замкнута · объём '+fmt(part.volume/1000)+' см³. Вращайте модель мышью или пальцем.');
 }
 for(const p of M.presets){
  const b=node('button',p.name);b.dataset.id=p.id;b.onclick=action(()=>allowReplace('Открыть другой шаблон?')&&build(M.build(p.id),p.example));$('presets').append(b);
 }
 $('command').onsubmit=action(()=>{
  const text=$('description').value.trim();
  if(!text)throw Error('Опишите деталь или выберите пример.');
  if(current&&text===builtText)return;
  return build(M.parse(text,current?.id),text,{edited:true});
 });
 $('controls').onsubmit=action(()=>{
  if(changed!=='controls')return;
  // Read fields explicitly because a busy form excludes disabled controls from FormData.
  const params=Object.fromEntries([...$('fields').querySelectorAll('input')].map(f=>[f.name,f.valueAsNumber]));
  if(Object.values(params).some(v=>!Number.isFinite(v)))throw Error('Заполните все размеры.');
  return build(M.build(current.id,params),'',{edited:true});
 });
 $('repair').onclick=action(()=>build({...current,repair:!current.repair},undefined,{repairing:true,edited:true}));
 $('spin').onclick=()=>{spinning=!spinning;pressed($('spin'),spinning);view.spin(spinning)};
 $('iso').onclick=$('home').onclick=()=>view.view();
 $('top').onclick=()=>view.view(0,Math.PI/2);
 $('front').onclick=()=>view.view(0,0);
 $('plus').onclick=()=>view.zoom(1.15);
 $('minus').onclick=()=>view.zoom(1/1.15);
 $('back').textContent=mobile?'В почту':'В центр';
 let closeEditor=()=>mobile?mobile.close():location.assign('hub37.html');
 window.mangoBack375=$('back').onclick=()=>{
  if(busy)return;
  if($('sheet').open){$('sheet').close();return}
  if(!allowReplace('Закрыть Forma 3D?'))return;
  closeEditor();
 };
 const types={json:'application/json',svg:'image/svg+xml',obj:'model/obj',step:'model/step',stl:'model/stl',glb:'model/gltf-binary',png:'image/png'};
 async function download(name,value,source=''){
  const blob=new Blob([value],{type:types[name.split('.').pop()]});
  if(mobile){
   if(!await mobile.save(name,blob)){status('Сохранение отменено.');return false}
  }else{
   const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  status('Файл передан для сохранения · '+name+(source?' · '+source:''));
  return true;
 }
 const filename=()=> 'Mango-'+(current.id||'model');
 $('save').onclick=action(async()=>{
  if(await download(filename()+'.forma.json',JSON.stringify({
   version:'mango.forma.1',id:current.id,params:current.params,repair:!!current.repair,color:shade
  }))){
   // Anchor downloads report dispatch only. Android acknowledges completion separately.
   unsaved=unsaved&&!mobile?'browser':false;
  }
 });
 $('open').onclick=()=>{if(allowReplace())$('input').click()};
 $('input').onchange=action(async()=>{
  const file=$('input').files[0];$('input').value='';
  if(!file)return;
  const ext=file.name.split('.').pop().toLowerCase();
  if(ext==='json'&&file.size<=16384){
   let doc;
   try{doc=JSON.parse(await file.text())}catch{}
   const def=preset(doc?.id);
   if(!def||doc.version!=='mango.forma.1'||!def.fields.every(f=>Number.isFinite(doc.params?.[f.key])))
    throw Error('Выберите проект .forma.json с числовыми параметрами.');
   const model=M.build(def.id,doc.params);
   if(def.fields.some(f=>Math.abs(model.params[f.key]-doc.params[f.key])>1e-8)||
      (doc.repair!==undefined&&typeof doc.repair!=='boolean'))
    throw Error('В проекте недопустимые параметры. Текущая модель сохранена на экране.');
   await build({...model,repair:doc.repair===true},'');
   color(Object.values(palette).includes(doc.color)?doc.color:palette['Медь']);
  }else if(['obj','stl'].includes(ext)&&file.size>0&&file.size<=4194304){
   await build({name:file.name.slice(0,36),asset:{ext,bytes:new Uint8Array(await file.arrayBuffer())}},'');
  }else throw Error('Откройте .forma.json до 16 КиБ, STL или OBJ до 4 МиБ.');
 });
 const png=url=>Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
 $('export').onclick=action(async()=>{
  const format=$('format').value;
  status('Готовлю '+format.toUpperCase()+'…');
  const {bytes,source}=format==='png'?{bytes:png(view.capture(1024))}:await engine.output(current,stl,format);
  await download(filename()+'.'+format,bytes,source);
 });
 $('blueprint').onclick=action(async()=>{
  svg=(await engine.output(current,stl,'svg')).bytes;
  $('drawing').src='data:image/svg+xml;base64,'+encode64(svg);
  $('drawing').hidden=$('svg').hidden=false;$('notice').hidden=true;
  $('caption').textContent='Чертёж · '+current.name;$('sheet').showModal();
 });
 function encode64(bytes){
  const pieces=[];
  for(let i=0;i<bytes.length;i+=24576)pieces.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
  return pieces.join('');
 }
 $('close').onclick=()=>$('sheet').close();
 $('svg').onclick=action(async()=>{await download(filename()+'.svg',svg);$('sheet').close()});
 $('license').onclick=()=>{
  $('notice').textContent=scultaNotice;$('notice').hidden=false;
  $('drawing').hidden=$('svg').hidden=true;$('caption').textContent='Sculta 0.5.1';$('sheet').showModal();
 };
 $('motion').onclick=action(async()=>{
  if(!allowReplace('Перейти в анимацию? В неё попадут только кадры.'))return;
  const saving=quality.saving,n=saving?12:24,frames=[];
  const capture=view.turntable();
  view.spin(false);
  try{
   for(let i=0;i<n;i++){
    status('Вращение · кадр '+(i+1)+' из '+n);
    await new Promise(requestAnimationFrame);
    frames.push(capture(saving?256:360,2*Math.PI*i/n));
   }
   const data={name:current.name,frames,duration:5};
   while(data.frames.reduce((s,f)=>s+f.length,0)>4194304&&data.frames.length>2)
    data.frames=data.frames.filter((_,i)=>i%2===0);
   const json=JSON.stringify(data);
   try{
    if(location.protocol==='file:')throw Error('Перенос через файл');
    sessionStorage.setItem('mango.3d.frames375',json);
    location.assign('motion374.html#from=forma375');
   }catch{
    if(await download(filename()+'.frames.json',json))
     status('Откройте .frames.json в Студии анимации через «Проект».');
   }
  }finally{view.spin(spinning)}
 });
 if(window.parent!==window&&location.hash==='#insert'){
  $('back').textContent='Закрыть';
  closeEditor=()=>parent.postMessage({action:'closeSolid'},location.origin);
  $('motion').textContent='Вставить в Forma';
  $('motion').onclick=()=>{
   if(!stl||busy)return;
   const mesh=stl.slice().buffer;
   parent.postMessage({action:'importSolid',mesh},location.origin,[mesh]);
  };
 }
 const text=new URLSearchParams(location.hash.slice(1)).get('text')?.slice(0,1000);
 if(text)try{history.replaceState(null,'',location.pathname)}catch{}
 const sample=M.presets[0];
 $('description').placeholder=sample.example;
 action(async()=>{
  const model=text?M.parse(text):M.build(sample.id);
  if(model.unsupported){
   await build(M.build(sample.id),sample.example);
   $('description').value=text;
   status(model.warnings[0]+' На экране оставлен образец.',true);
  }else await build(model,text||sample.example,{edited:!!text});
 })();
})();
