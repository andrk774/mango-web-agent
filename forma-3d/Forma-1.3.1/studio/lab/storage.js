export function recovery($,root,get,apply){
 let db,enabled=false,timer,ready=false;
 const info=s=>$('storeState').textContent=s;
 function open(){
  if(db)return db;
  db=new Promise((resolve,reject)=>{
   const req=indexedDB.open('MangoFormaRecovery',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('local');
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
  });return db
 }
 async function transact(op){
  const c=await open();
  return new Promise((resolve,reject)=>{
   const tx=c.transaction('local','readwrite'),r=op(tx.objectStore('local'));
   tx.oncomplete=()=>resolve(r?.result);tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error)
  })
 }
 const guard=fn=>async()=>{try{await fn()}catch(e){info('Хранилище недоступно · '+e.message);$('storageBtn').textContent='Черновик !'}};
 const refresh=async()=>{
  const stamp=await transact(s=>s.get('date'));enabled=!!await transact(s=>s.get('auto'));
  $('auto').checked=enabled;$('discard').disabled=$('recover').disabled=!stamp;
  info(stamp?'Снимок от '+new Date(stamp).toLocaleString():'Черновика пока нет');
  $('storageBtn').textContent=stamp?'Черновик ●':'Черновик'
 };
 const snapshot=guard(async()=>{
  const data=get();
  await transact(s=>{s.put(Date.now(),'date');return s.put(data,'data')});await refresh()
 });
 const changed=()=>{if(!ready||!enabled)return;clearTimeout(timer);timer=setTimeout(snapshot,850)};
 $('storageBtn').onclick=()=>{$('storage').showModal();guard(refresh)()};
 $('auto').onchange=guard(async()=>{clearTimeout(timer);await transact(s=>s.put($('auto').checked,'auto'));await refresh()});
 $('snapshot').onclick=snapshot;
 $('recover').onclick=guard(async()=>{clearTimeout(timer);const data=await transact(s=>s.get('data'));if(data){apply(data);$('storage').close()}});
 $('discard').onclick=guard(async()=>{clearTimeout(timer);enabled=false;await transact(s=>s.clear());await refresh()});
 root.addEventListener('change',e=>{if(e.target.closest('#benchLeft,#experiment,#transport'))changed()});
 root.addEventListener('click',e=>{if(e.composedPath().includes($('cases'))||['pin','restore','remember','unswap','rewind','toEdit','toBench'].includes(e.target.id))changed()});
 guard(async()=>{await refresh();ready=true})();
 return changed
}
