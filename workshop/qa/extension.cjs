'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ide35-')),base=path.join(folder,'extension'),project=path.join(folder,'demo');
fs.mkdirSync(project);process.env.MANGO36_HOME=path.join(folder,'profile');
require('node:child_process').execFileSync('unzip',['-q',path.join(process.env.F,'Mango-Workshop-36.4.vsix'),'-d',folder]);
let url,err,provider;const cmds={};
const vscode={workspace:{isTrusted:true,workspaceFolders:[{uri:{scheme:'file',fsPath:project}}],getConfiguration:()=>({get:k=>k==='python'?process.env.PY:''})},
 commands:{registerCommand:(k,cb)=>{cmds[k]=cb}},languages:{registerInlineCompletionItemProvider(filter,p){provider=p}},Uri:{parse:x=>new URL(x)},
 window:{showErrorMessage:m=>{err=m},showOpenDialog:async()=>[{fsPath:path.join(__dirname,'Example.mreview')}],showQuickPick:async a=>a},env:{openExternal:u=>{url=u}}};
const moduleApi=require('node:module'),load=moduleApi._load;
moduleApi._load=function(k,...rest){return k==='vscode'?vscode:load.call(this,k,...rest)};
const ext=require(path.join(base,'extension.js'));
(async()=>{
 try{
  ext.activate({subscriptions:[],extensionPath:base,asAbsolutePath:f=>path.join(base,f)});
  await cmds['mango35.review']();assert(!err,err);assert.equal(url.hostname,'127.0.0.1');
  const read=()=>JSON.parse(fs.readFileSync(path.join(project,'.mango35','state.json')));
  assert.equal(Object.keys(read().tasks).length,1);
  await cmds['mango35.review']();assert.equal(Object.keys(read().tasks).length,1);
  const pos={isEqual:x=>x===pos};
  const doc={uri:{scheme:'file'},version:1,fileName:path.join(project,'function.py'),getText:()=> 'def times(x):',offsetAt:()=>13};
  fs.writeFileSync(doc.fileName,doc.getText());
  const editor=vscode.window.activeTextEditor={document:doc,selection:{active:pos,isEmpty:true}};
  const login=await fetch(url.origin+'/api/sync',{method:'POST',headers:{Origin:url.origin,'X-Workshop':url.hash.slice(1)},body:JSON.stringify({op:'register',create:true,name:'Mango',password:require('node:crypto').randomBytes(20).toString('hex')})});
  assert((await login.json()).active);
  vscode.window.showInformationMessage=async()=> 'Передать';
  await cmds['mango35.shareFile']();assert(!err,err);
  const pick=vscode.window.showQuickPick;
  vscode.window.showQuickPick=async a=>a.find(e=>e.label==='Mango-IDE/function.py');
  let file;
  vscode.workspace.openTextDocument=async d=>d;
  vscode.window.showTextDocument=async d=>file=d;
  await cmds['mango35.readFile']();assert(!err,err);
  assert(file.content===doc.getText()&&file.language==='plaintext');
  for(const section of ['Mango-IDE','Mango-Code']){
   vscode.window.showQuickPick=async a=>typeof a[0]==='string'?section:a[0];
   await cmds['mango35.saveDraft']();assert(!err,err);
   file=null;await cmds['mango35.readDraft']();assert(!err,err);
   assert(file.content===doc.getText()&&file.language==='plaintext');
  }
  console.log('Mango-IDE and Mango-Code database drafts OK');
  const rpc=async(body,op='sync')=>{
   const r=await fetch(url.origin+'/api/'+op,{method:'POST',headers:{Origin:url.origin,'X-Workshop':url.hash.slice(1)},body:JSON.stringify(body)});
   const v=await r.json();if(!r.ok)throw Error(v.error);return v
  };
  const port=await new Promise(resolve=>{const s=require('node:net').createServer();s.listen(0,'127.0.0.1',()=>{const x=s.address().port;s.close(()=>resolve(x))})});
  await rpc({lan:true},'mode');
  await rpc({op:'start',ip:'127.0.0.1',port});
  const {code}=await rpc({op:'invite',role:'read',approve:true,label:'Test'});
  await rpc({op:'remote',action:'join',code});
  const phone=request=>rpc({op:'remote',action:'send',request});
  vscode.window.showInformationMessage=async()=> 'Через телефон';
  const record=()=>rpc({op:'dbread',key:'draft/function.py',app:'Mango-Code'});
  for(const mode of ['accept','changed','decline']){
   const base=(await record()).rev;
   doc.getText=()=>mode;doc.version++;
   const action=cmds['mango35.saveDraft']();let prompt;
   for(let j=0;j<45&&!prompt;j++){
    await new Promise(f=>setTimeout(f,100));prompt=(await phone({op:'approval'})).request
   }
   assert(prompt&&prompt.action.includes('Mango-Code')&&prompt.action.includes('function.py')&&prompt.left<=25,err);
   if(mode==='changed')doc.version++;
   const response={op:'answer',id:prompt.id,answer:mode!=='decline'};
   await phone(response);await action;
   await assert.rejects(phone(response));
   if(mode==='accept'){assert(!err,err);assert((await record()).rev>base)}
   else{assert(err);err=null;assert((await record()).rev===base)}
  }
  await rpc({op:'off'});
  doc.getText=()=> 'def times(x):';
  console.log('VSIX phone prompt, approval, stale document, rejection, replay OK');
  vscode.window.showQuickPick=pick;
  console.log('IDE send and receive using one local account OK');
  const opt=vscode.workspace.getConfiguration;
  vscode.workspace.getConfiguration=()=>({get:k=>k==='model'?'fixture':opt().get(k)});
  let calls=0;
  vscode.window.showInformationMessage=async(m,o)=>{assert.equal(o.detail,doc.getText());doc.version++;calls++;return 'Передать'};
  await cmds['mango35.inline']();assert.equal(calls,1);assert(!err,err);
  assert.deepEqual(provider.provideInlineCompletionItems(doc,pos),[]);
  vscode.workspace.isTrusted=false;
  await cmds['mango35.inline']();assert(err.includes('доверенную'));assert.equal(calls,1);
  console.log('Trust and stale preview OK');
  console.log('VSIX archive, launch, command import and repeat OK (simulated editor API)')
 }finally{ext.deactivate();setTimeout(()=>fs.rmSync(folder,{recursive:true,force:true}),500)}
})().catch(e=>{console.error(e);process.exitCode=1})
