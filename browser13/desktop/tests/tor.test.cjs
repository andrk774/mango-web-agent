'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {EventEmitter}=require('node:events');
const {locate,detect,createLauncher,launch}=require('../tor.cjs');
function fixture(t,platform='win32'){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'mango-tor-test-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const root=path.join(home,'Desktop',platform==='linux'?'tor-browser':'Tor Browser');
  const app={getPath:key=>key==='desktop'?path.join(home,'Desktop'):home};
  const files=platform==='linux'?['Browser/firefox','Browser/start-tor-browser','Browser/TorBrowser/Tor/tor']:
    ['Browser/firefox.exe','Browser/TorBrowser/Tor/tor.exe'];
  for(const name of files){
    fs.mkdirSync(path.dirname(path.join(root,name)),{recursive:true});
    fs.writeFileSync(path.join(root,name),'test stub',{mode:0o700});
  }
  return {root,home,app,settings:path.join(home,'tor-browser-location.json')};
}
test('Windows and Linux find Tor Browser only with companion components',t=>{
  for(const platform of ['win32','linux']){
    const {root,app,settings}=fixture(t,platform);
    const target=detect(app,settings,platform);
    assert.ok(target);assert.equal(target.root,root);
    assert.equal(locate(path.join(root,'Browser'),platform).program,target.program);
    fs.renameSync(path.join(root,'Browser/TorBrowser'),path.join(root,'old'));
    assert.equal(detect(app,settings,platform),null);
    assert.equal(locate(root,platform),null);
  }
});
test('Native confirmation gates the launch. No URL, extra arguments or shell',async t=>{
  const {home,app}=fixture(t);
  let response=0,events=[];
  const dialog={showMessageBox:async()=>({response})};
  const shell={openExternal:url=>events.push(url)};
  const manage=createLauncher({app,dialog,shell},{},home,'win32',
    (target,os,shell)=>launch(target,os,shell,(file,args,opts)=>{
      assert.ok(file.endsWith(path.join('Browser','firefox.exe')));
      assert.deepEqual(args,[]);assert.equal(opts.shell,false);
      events.push('launch');
      const child=new EventEmitter();child.unref=()=>{};
      queueMicrotask(()=>child.emit('spawn'));return child;
    }));
  assert.equal((await manage('status')).found,true);
  assert.equal((await manage('start')).started,false);
  await assert.rejects(()=>manage({action:'start',url:'https://example.com/'}));
  assert.deepEqual(events,[]);
  response=1;
  assert.equal((await manage('start')).started,true);
  assert.deepEqual(events,['launch']);
  await manage('download');assert.deepEqual(events,['launch','https://www.torproject.org/download/']);
});
test('A moved installation never falls back to a regular browser or a different program',async t=>{
  const {home,app,root}=fixture(t);
  const custom=path.join(home,'chosen');
  fs.cpSync(root,custom,{recursive:true});
  const dialog={showOpenDialog:async()=>({canceled:false,filePaths:[custom]})};
  const manage=createLauncher({app,dialog,shell:{openExternal:assert.fail}},{},home,'win32',assert.fail);
  assert.equal((await manage('choose')).path,path.join(custom,'Browser/firefox.exe'));
  fs.renameSync(custom,custom+'.old');
  assert.equal((await manage('status')).found,false);
  await assert.rejects(()=>manage('start'),/не найден/);
  await assert.rejects(()=>manage('choose'),/не найдены/);
  const reset=await manage('forget');
  assert.equal(reset.saved,false);
  assert.equal(reset.path,path.join(root,'Browser/firefox.exe'));
});
test('Changed files and redirected executables are rejected',async t=>{
  const {root}=fixture(t);
  const target=locate(root,'win32');
  fs.renameSync(target.program,target.program+'.old');
  if(process.platform!=='win32')fs.symlinkSync(target.program+'.old',target.program);
  await assert.rejects(()=>launch(target,'win32',{},assert.fail),/изменилась/);
  assert.equal(locate('https://example.org','linux'),null);
});
const {release,download}=require('../tor-release.cjs');
const {createHash}=require('node:crypto');
const sample=Buffer.from('Mango Tor Browser download test');
const opts={...release('linux','x64'),size:sample.length,digest:createHash('sha256').update(sample).digest('hex')};
const meta=(pkg,extra={})=>Response.json({version:pkg.version,binary:pkg.binary,...extra});
test('Only current desktop x64 releases are eligible. No redirects or cookies',async t=>{
  const {home}=fixture(t);
  for(const platform of ['win32','linux'])assert.ok(release(platform,'x64').binary.startsWith('https://dist.torproject.org/torbrowser/'));
  for(const platform of ['darwin','android'])assert.equal(release(platform,'x64'),null);
  assert.equal(release('linux','arm64'),null);
  const calls=[],progress=[];
  const output=await download(opts,home,(url,config)=>{
    calls.push(url);
    assert.equal(config.redirect,'error');
    assert.equal(config.credentials,'omit');
    return url===opts.manifest?meta(opts):new Response(sample);
  },new AbortController().signal,n=>progress.push(n));
  assert.deepEqual(calls,[opts.manifest,opts.binary]);
  assert.equal(progress.at(-1),100);
  assert.deepEqual(fs.readFileSync(output),sample);
  await assert.rejects(()=>download(opts,home,assert.fail,new AbortController().signal),/уже есть/);
});
test('Changing the version or URL stops before any binary download',async t=>{
  const {home}=fixture(t);
  for(const change of [{version:'17.0'},{binary:'https://example.org/download'}]){
    await assert.rejects(()=>download(opts,home,url=>{
      assert.equal(url,opts.manifest);return meta(opts,change);
    },new AbortController().signal),/Выпуск изменился/);
  }
  assert.deepEqual(fs.readdirSync(home),['Desktop']);
});
test('Wrong size, incorrect SHA-256, HTTP errors and interruption leave no partial file',async t=>{
  const {home}=fixture(t);
  for(const data of [sample.subarray(0,1),Buffer.alloc(sample.length,1),Buffer.alloc(sample.length+1),null]){
    const get=url=>url===opts.manifest?meta(opts):data?new Response(data):new Response('',{status:503});
    await assert.rejects(()=>download(opts,home,get,new AbortController().signal),/размер|HTTP 503/);
  }
  const ctl=new AbortController();
  await assert.rejects(()=>download(opts,home,url=>url===opts.manifest?meta(opts):new Response(sample),
    ctl.signal,()=>ctl.abort()),{name:'AbortError'});
  assert.deepEqual(fs.readdirSync(home),['Desktop']);
});
test('A file created during the transfer is never overwritten',async t=>{
  const {home}=fixture(t);
  const dest=path.join(home,opts.name);
  await assert.rejects(()=>download(opts,home,url=>{
    if(url===opts.manifest)return meta(opts);
    fs.writeFileSync(dest,'keep me');
    return new Response(sample);
  },new AbortController().signal),{code:'EEXIST'});
  assert.equal(fs.readFileSync(dest,'utf8'),'keep me');
  assert.equal(fs.readdirSync(home).length,2);
});
test('Cancel button interrupts a pending request and allows a retry',async t=>{
  const {home,app}=fixture(t);
  const dialog={showOpenDialog:async()=>({canceled:false,filePaths:[home]})};
  const begun=Promise.withResolvers();
  const net={fetch:(url,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    begun.resolve();
  })};
  const manage=createLauncher({app,dialog,shell:{showItemInFolder:assert.fail},net},{},home,'win32',assert.fail);
  if(!release('win32'))return t.skip('x64 only');
  const pending=manage('get');await begun.promise;
  assert.ok(manage.downloading());
  await assert.rejects(()=>manage('start'),/Дождитесь/);
  await manage('cancel');
  assert.match((await pending).message,/отменена/);
  assert.equal(manage.downloading(),false);
  assert.equal((await manage('status')).found,true);
});
test('Early launcher failure is not reported as an opened browser',async t=>{
  const {root}=fixture(t,'linux');
  let released=false;
  const failed=()=>{const child=new EventEmitter();child.unref=()=>{released=true;};
    queueMicrotask(()=>{child.emit('spawn');child.emit('exit',1);});return child;};
  await assert.rejects(()=>launch(locate(root,'linux'),'linux',{},failed),/не открылся/);
  assert.ok(released);
});
