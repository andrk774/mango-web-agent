// Only public offline tools and recovery assets. No account pages, API responses or jobs.
const name='mango-offline-32-1-1';
const url=file=>new URL(file,self.location).href;
const analysis=url('offline3211.html'), offline=url('router-offline.html'), recovery=url('offline.html'), script=url('reconnect93.js');
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const assets=await Promise.all([[analysis,'mango-local-3211'],[offline,'mango-offline-9'],[recovery,'mango-reconnect'],[script,'reconnect-title']].map(async ([key,mark])=>{
    const response=await fetch(key,{cache:'no-store',redirect:'error'});
    const type=response.headers.get('Content-Type')||'';
    if(!response.ok||!(key===script?type.includes('javascript'):type.startsWith('text/html'))||
      !(await response.clone().text()).includes(mark))throw Error('Invalid offline asset');
    return [key,response];
  }));
  const cache=await caches.open(name);
  await Promise.all(assets.map(([key,response])=>cache.put(key,response)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k==='mango-ui-v2'||(k.startsWith('mango-offline-')&&k!==name)).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const u=new URL(req.url);
  if(u.origin!==self.location.origin)return;
  if(u.href===analysis && req.mode==='navigate'){
    event.respondWith(caches.open(name).then(async cache=>await cache.match(analysis)||fetch(req)));
    return;
  }
  if(u.href===script){
    event.respondWith(caches.open(name).then(async c=>await c.match(script)||fetch(req)));
    return;
  }
  if(req.mode!=='navigate'||!['/agent/','/agent/router-offline.html'].includes(u.pathname))return;
  const local=u.pathname.endsWith('router-offline.html')||['routers','office9','android'].includes(u.searchParams.get('tool'));
  event.respondWith((async()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8500);
    try{
      const response=await fetch(req,{signal:controller.signal});
      if(![502,503,504].includes(response.status))return response;
    }catch{}finally{clearTimeout(timer)}
    const cache=await caches.open(name);
    return await cache.match(local?offline:recovery)||new Response('Mango временно недоступен. Обновите страницу.',{
      status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}
    });
  })());
});
