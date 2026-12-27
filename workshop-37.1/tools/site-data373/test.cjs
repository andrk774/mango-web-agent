// No browser, extension profile or network is used. Only in-memory fakes.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(__dirname+'/'+name,'utf8');
const manifest=JSON.parse(read('manifest.json'));
assert.equal(manifest.manifest_version,3);
assert.deepEqual(manifest.permissions,['activeTab','scripting']);
assert(!manifest.host_permissions && !manifest.background && !manifest.content_scripts);
class Storage {
  constructor(values){this.entries=new Map(Object.entries(values));}
  get length(){return this.entries.size;}
  key(i){return [...this.entries.keys()][i];}
  getItem(k){return this.entries.get(k)??null;}
  removeItem(k){this.entries.delete(k);}
}
const target='https://store.example.org/help';
const localStorage=new Storage({theme:'dark',token:'opaque',cart:'private',account:'private',lang:'ru'});
const sessionStorage=new Storage({theme:'system',other:'keep'});
let body='abc';
const staticURL='https://store.example.org/files/logo.png';
const cache={
  keys:async()=>[{url:staticURL,method:'GET',headers:new Headers()}],
  match:async()=>{
    const res=new Response(body,{headers:{'Content-Type':'image/png'}});
    Object.defineProperty(res,'url',{value:staticURL});
    return res;
  }
};
const map=new Map([['assets-v1',cache],['auth-v1',cache],['pages',{keys:async()=>[]}],['other',cache]]);
const caches={keys:async()=>[...map.keys()],has:async n=>map.has(n),open:async n=>map.get(n),delete:async n=>map.delete(n)};
const ctx={URL,Blob,crypto:require('node:crypto').webcrypto,TextEncoder,location:new URL(target),localStorage,sessionStorage,caches,document:{visibilityState:'visible'},window:{}};
ctx.window.top=ctx.window;
const inspect=vm.runInNewContext(read('inspect.js')+'\ninspectSite',ctx);
(async()=>{
  for(const url of ['https://localhost:8010/','https://192.168.1.1/','http://store.example.org/','https://intranet/','https://home.lan/','https://a.mangoecosystem.ru/','https://[::1]/','https://my.local/','https://192.168.1.10.nip.io/']){
    ctx.location=new URL(url);
    assert((await inspect(ctx.location.href,'s')).error,url);
  }
  ctx.location=new URL(target);
  const scan=async selected=>inspect(target,'s',selected);
  const {items}=await scan();
  assert(!/opaque|private|dark|system|keep/.test(JSON.stringify(items)));
  const pick=(key,type='localStorage')=>items.find(i=>i.key===key&&i.type===type);
  const asset=pick('assets-v1','Cache Storage'),theme=pick('theme');
  assert(theme.stamp&&asset.stamp&&pick('theme','sessionStorage').stamp);
  assert(!pick('token').stamp&&!pick('cart').stamp&&!pick('pages','Cache Storage').stamp&&!pick('auth-v1','Cache Storage').stamp);
  assert((await scan([])).error);
  assert((await scan([pick('token')])).error);
  localStorage.entries.set('mango373:geo:desk','private');
  assert((await scan([theme])).error);localStorage.entries.delete('mango373:geo:desk');
  localStorage.entries.set('theme','auto');assert((await scan([theme,asset])).error);assert(map.has(asset.key));
  localStorage.entries.set('theme','dark');body='xyz';
  assert((await scan([theme,asset])).error);assert.equal(localStorage.getItem('theme'),'dark');
  body='abc';ctx.location=new URL(target+'#new');
  assert((await scan([asset])).error);ctx.location=new URL(target);
  ctx.document.visibilityState='hidden';assert((await scan([theme])).error);ctx.document.visibilityState='visible';
  assert.equal((await scan([theme,asset])).removed,2);
  assert(!map.has(asset.key)&&map.has('other')&&map.has('auth-v1'));
  assert.equal(localStorage.getItem('theme'),null);
  assert.equal(sessionStorage.getItem('theme'),'system');
  assert.equal(localStorage.getItem('lang'),'ru');
  assert.equal(localStorage.getItem('token'),'opaque');
  const controls=new Map();
  function element(){return {hidden:false,children:[],append(...a){this.children.push(...a);},replaceChildren(){this.children=[];},set id(s){controls.set(s,this);}};}
  for(const name of read('popup.html').matchAll(/id="(\w+)"/g))controls.set(name[1],element());
  const tab={id:10,url:target};
  let expectedId='doc1',attempts=0;
  const chrome={tabs:{query:async()=>[tab]},scripting:{executeScript:async action=>{
    assert.equal(action.world,'ISOLATED');assert.equal(action.target.tabId,10);
    if(action.args.length===3){
      attempts++;
      assert.deepEqual([...action.target.documentIds],['doc1']);
      if(expectedId!=='doc1')throw Error('Document no longer exists');
    }
    return [{frameId:0,documentId:expectedId,result:await inspect(...action.args)}];
  }}};
  const get=k=>controls.get(k);
  vm.runInNewContext(read('popup.js'),{document:{getElementById:get,createElement:element},chrome,URL,crypto:ctx.crypto,inspectSite:inspect});
  const choose=async()=>{
    await get('scan').onclick();
    assert(get('review').disabled);
    const i=(await scan()).items.findIndex(x=>x.key==='lang');
    const input=get('i'+i);assert.equal(input.checked,false);
    input.checked=true;input.onchange();get('review').onclick();
    assert.equal(get('confirm').hidden,false);
  };
  await choose();get('cancel').onclick();assert.equal(attempts,0);
  get('review').onclick();expectedId='doc2';await get('erase').onclick();
  assert.equal(localStorage.getItem('lang'),'ru');expectedId='doc1';
  await choose();tab.url=target+'?new';await get('erase').onclick();assert.equal(attempts,1);
  tab.url=target;await choose();await get('erase').onclick();assert.equal(attempts,2);
  assert.equal(localStorage.getItem('lang'),null);
  console.log('PASS · permissions, origins, safety locks, changes, document binding, cancellation and selection');
})().catch(e=>{console.error(e);process.exitCode=1;});
