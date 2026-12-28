'use strict';
(async function(){
 const app='APP_NAME', ticket=location.hash.slice(1), forma=app==='Forma';
 history.replaceState(null,'',location.pathname);
 const badge=document.createElement('output');
 badge.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:5px;z-index:2147483647;max-width:80vw;color:#fff;background:#193d43;border:1px solid #89cbb2;border-radius:15px;padding:7px 12px;font:12px system-ui;pointer-events:none;opacity:.84;white-space:normal';
 const message=document.createElement('span');badge.append(message);
 const status=s=>{message.textContent='Mango ID · '+s};
 const mount=()=>{if(!badge.isConnected)document.body.append(badge)};
 badge.id='mangoDraft';status('Загружаю черновик');mount();
 const name='IDB_NAME@'+crypto.randomUUID(),store=forma?'local':'draft';
 const keys=forma?['data','date','auto']:['mango34-local'];
 async function call(action,body){
  const r=await fetch('/api/draft',{method:'POST',headers:{'X-Draft':ticket,'Content-Type':'application/json'},body:JSON.stringify({action,app,...body})});
  const v=await r.json();if(!r.ok)throw Error(v.error||'Нет доступа к базе');return v
 }
 try{
  const initial=await call('read');
  const db=await new Promise((ok,fail)=>{
   const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore(store);
   r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)
  });
  async function tx(mode,f){
   return new Promise((ok,fail)=>{
    const t=db.transaction(store,mode),req=f(t.objectStore(store));
    t.oncomplete=()=>ok(req.map(r=>r.result));t.onabort=()=>fail(t.error)
   })
  }
  async function snapshot(){
   const values=await tx('readonly',s=>keys.map(k=>s.get(k)));
   if(!forma)return values[0]??null;
   const obj=Object.fromEntries(keys.map((k,i)=>[k,values[i]]).filter(([,v])=>v!==undefined));
   const avatar=localStorage.getItem(name+'.avatar');if(avatar!==null)obj.avatar=avatar;
   return Object.keys(obj).length?obj:null
  }
  const seed=initial.value;
  if(seed){
   await tx('readwrite',s=>forma?keys.filter(k=>k in seed).map(k=>s.put(seed[k],k)):[s.put(seed,keys[0])]);
   if(forma&&typeof seed.avatar==='string')localStorage.setItem(name+'.avatar',seed.avatar)
  }
  let base=initial.rev,previous=JSON.stringify(await snapshot()),busy=false,pending,alert=false,dirty=false;
  startEditor(name);mount();
  if(forma){
   const dock=document.createElement('style');
   dock.textContent='#viewport #bar,#viewport #metrics{margin-bottom:36px}';
   document.head.append(dock);
   const open=document.createElement('button');
   open.id='mangoPhysics';open.textContent='Физика';
   open.style.cssText='pointer-events:auto;margin-left:9px;background:#ffc473;color:#15342f;font:600 12px system-ui;border:0;border-radius:11px;padding:4px 10px;cursor:pointer';
   const solid=open.cloneNode(false);
   solid.id='mangoSolid';solid.textContent='3D Pro';
   badge.append(open,solid);
   const dialog=document.createElement('dialog');
   dialog.id='mangoPhysicsWindow';
   dialog.style.cssText='padding:0;border:0;border-radius:18px;width:96vw;max-width:1400px;height:94dvh;max-height:94dvh;overflow:hidden;margin:auto;background:#f3f6f2;box-shadow:0 0 0 100vmax #05151eaa';
   const frame=document.createElement('iframe');
   frame.title='Стенд физики Forma 3D';frame.style.cssText='border:0;width:100%;height:100%;display:block';
   let reading=false,active;
   function editor(button){
    if(dialog.open)return;
    active=button;
    frame.title=button===solid?'Forma 3D Pro':'Стенд физики Forma 3D';
    frame.src=button===solid?'/forma375.html#insert':'/physics.html';
    dialog.append(frame);document.body.append(dialog);dialog.showModal();
   }
   open.onclick=()=>editor(open);
   solid.onclick=()=>editor(solid);
   dialog.onclose=()=>{frame.remove();dialog.remove();active.focus()};
   window.addEventListener('message',async event=>{
    if(!dialog.open || event.source!==frame.contentWindow || event.origin!==location.origin)return;
    const data=event.data;
    const pro=active===solid;
    if(data?.action===(pro?'closeSolid':'closePhysics')){dialog.close();return}
    if(pro&&data?.action!=='importSolid')return;
    if(data?.action==='physicsCores'&&!reading){
     reading=true;
     let cores=[];
     try{cores=(await call('cores')).cores}catch{}finally{reading=false}
     if(dialog.open)frame.contentWindow.postMessage({action:'cores',cores},location.origin);
    }
    if(data?.action===(pro?'importSolid':'importPhysics')){
     const mesh=data.mesh;
     if(!(mesh instanceof ArrayBuffer)||mesh.byteLength<134||mesh.byteLength>7*1024*1024||
        84+50*new DataView(mesh).getUint32(80,true)!==mesh.byteLength)return;
     const lab=document.querySelector('#robotLab');
     const robot=!!lab?.getClientRects().length;
     const input=robot?lab.shadowRoot?.querySelector('#models'):document.querySelector('#load');
     if(!input){window.alert('Откройте сохранённый STL через меню импорта Forma.');return}
     const question=robot?'Добавить деталь в сборку?':'Открыть деталь вместо текущей модели? Сначала сохраните нужные изменения.';
     if(!confirm(pro?question:robot?'Добавить снимок физики в сборку?':'Открыть снимок вместо текущей модели? Сначала сохраните нужные изменения.'))return;
     const transfer=new DataTransfer();
     transfer.items.add(new File([mesh],pro?'Mango-Forma-Pro.stl':'Mango-physics.stl',{type:'model/stl'}));
     dialog.close();
     if(robot)lab.shadowRoot.querySelector('#modelTab')?.click();
     input.files=transfer.files;
     input.dispatchEvent(new Event('change',{bubbles:true}));
    }
   });
  }
  const done=()=>status('Версия '+base+' · сохранено');
  done();
  async function tick(){
   mount();if(busy)return;busy=true;
   try{
    const value=await snapshot(),raw=JSON.stringify(value);
    if(!pending&&raw!==previous){
     dirty=true;
     if(new TextEncoder().encode(raw).length>2*1024*1024)throw Error('Больше 2 МиБ. Сохраните проект в файл.');
     pending={value,base,nonce:crypto.randomUUID().replaceAll('-','')}
    }
    if(pending){
     const r=await call('write',pending);
     previous=JSON.stringify(pending.value);pending=null;dirty=previous!==raw;
     if(r.conflict){status('Две версии · сверить в Мастерской');alert=true;return}
     base=r.rev;alert=false;done()
    }else{
     const r=await call('read',{since:base});
     if(r.rev!==base){if(!alert)status('Есть новая версия · откройте заново из Мастерской')}
     else if(!alert)done()
    }
   }catch(e){status(e.message||'Не удалось сохранить')}finally{busy=false}
  }
  setInterval(tick,1800);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)tick()});
  addEventListener('beforeunload',e=>{if(dirty||pending){e.preventDefault();e.returnValue=''}});
  addEventListener('pagehide',e=>{if(!e.persisted&&!dirty&&!pending){
   db.close();indexedDB.deleteDatabase(name);localStorage.removeItem(name+'.avatar')
  }})
 }catch(e){status(e.message||'Черновик недоступен')}
})();
