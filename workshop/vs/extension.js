'use strict';
const vscode=require('vscode'),fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process'), http=require('node:http');
let child,ready,pending,root;
function ownEditor(){return vscode.workspace.getConfiguration('mango35').get('localEditor')===true}
function valid(uri){return uri.scheme==='file'||(ownEditor()&&uri.scheme==='vscode-remote')}
async function server(context){
 if(!vscode.workspace.isTrusted||(vscode.env.remoteName&&!ownEditor()))throw Error('Откройте доверенную локальную папку.');
 const folder=vscode.workspace.workspaceFolders?.[0]?.uri;
 if(!folder||!valid(folder))throw Error('Нужна локальная папка проекта.');
 if(ready&&root===folder.fsPath)return ready;
 if(child)child.kill();
 root=folder.fsPath;
 const opts=vscode.workspace.getConfiguration('mango35'),python=opts.get('python')||'',model=opts.get('model')||'';
 if((python&&!path.isAbsolute(python))||(model&&!path.isAbsolute(model)))throw Error('Укажите абсолютные пути в настройках Mango 36.');
 const args=['-I','-B',context.asAbsolutePath('app/server.py'),'--no-browser','--project',root,'--agent-port',String(opts.get('agentPort')||0)];
 if(model)args.push('--model',model);
 if(opts.get('deviceOnly')===true)args.push('--device-only');
 if(opts.get('idPort'))args.push('--port',String(opts.get('idPort')));
 const p=child=spawn(python||(process.platform==='win32'?'python.exe':'python3'),args,{cwd:context.extensionPath,windowsHide:true,stdio:['ignore','pipe','ignore']});
 ready=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{p.kill();reject(Error('Истекло время запуска Mango'))},20000);
  const fail=()=>{clearTimeout(timer);if(p===child){ready=undefined;child=undefined}reject(Error('Проверьте Python и не открыт ли проект в другом окне.'))};
  p.once('error',fail);p.once('exit',fail);
  let data='';
  p.stdout.on('data',v=>{data+=v;if(/^http:\/\/127\.0\.0\.1:\d+\/#[a-f0-9]{64}$/.test(data.trim())){clearTimeout(timer);resolve(new URL(data.trim()))}})
 });
 return ready
}
function request(u,op,d){
 const b=Buffer.isBuffer(d)?d:Buffer.from(JSON.stringify(d));
 return new Promise((res,rej)=>{
  const r=http.request({host:'127.0.0.1',port:u.port,method:'POST',path:'/api/'+op,headers:{Origin:u.origin,'X-Workshop':u.hash.slice(1),'Content-Length':b.length}},resp=>{
   const parts=[];resp.on('data',x=>parts.push(x));resp.on('end',()=>{try{const value=JSON.parse(Buffer.concat(parts));if(value.error)throw Error(value.error);res(value)}catch(e){rej(e)}})
  });r.on('error',rej);r.setTimeout(30000,()=>r.destroy(Error('Нет ответа от Mango')));r.end(b)
 })
}
function activate(ctx){
 function command(k,fn){ctx.subscriptions.push(vscode.commands.registerCommand('mango35.'+k,async()=>{
  try{await fn(await server(ctx))}catch(e){vscode.window.showErrorMessage(e.message)}
 }))}
 const open=u=>vscode.env.openExternal(vscode.Uri.parse(u.href));
 command('open',open);
 const crypto=require('node:crypto');
 const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
 const sync=(u,op,params={})=>request(u,'sync',{op,...params});
 async function accept(u,question,detail,doc,version,target,body){
  const name=path.basename(doc.fileName),folder=root;
  const current=()=>folder===root&&folder===vscode.workspace.workspaceFolders?.[0]?.uri.fsPath&&
    vscode.workspace.isTrusted&&doc===vscode.window.activeTextEditor?.document&&
    !doc.isClosed&&doc.version===version&&path.basename(doc.fileName)===name;
  const choice=await vscode.window.showInformationMessage(question,{modal:true,detail},'Передать','Через телефон');
  if(!current())return false;
  if(choice==='Передать')return true;
  if(choice!=='Через телефон')return false;
  const digest=hash(body);
  const r=await request(u,'idepermit',{target,name,digest});
  if(!current()||r.digest!==digest)throw Error('Документ изменился. Подтвердите новую версию.');
  return true
 }
 async function folders(u){
  const status=await sync(u,'status');
  if(!status.active){await open(u);throw Error('Войдите в Mango ID в открывшейся Мастерской и повторите команду.')}
  return sync(u,'library')
 }
 command('saveDraft',async u=>{
  const doc=vscode.window.activeTextEditor?.document;
  if(!doc||!valid(doc.uri)||doc.isUntitled)throw Error('Откройте текстовый файл в проекте.');
  const relative=path.relative(root,doc.fileName);
  if(path.isAbsolute(relative)||relative.split(path.sep).some(k=>k.startsWith('.')||/secret|token|credential|passwd|private.key|id_rsa/i.test(k)))throw Error('Проверьте путь и конфиденциальность документа.');
  const text=doc.getText(),version=doc.version,key='draft/'+path.basename(doc.fileName);
  if(Buffer.byteLength(JSON.stringify({text}))>2097152)throw Error('До 2 МиБ вместе с разметкой JSON');
  const app=await vscode.window.showQuickPick(['Mango-IDE','Mango-Code'],{title:'В какой базе сохранить версию?'});
  if(!app)return;
  const before=await sync(u,'dbread',{app,key});
  const detail=app+' · '+key+' · текущая версия '+before.rev+'\nУстройства с правом на эту базу получат текст. Не передавайте секреты. Одноимённые файлы используют общую историю.';
  if(!await accept(u,'Сохранить черновик в базе Mango ID?',detail,doc,version,app,text))return;
  if(doc.version!==version||doc.isClosed)throw Error('Документ изменился. Подтвердите новую версию.');
  const r=await sync(u,'dbput',{app,key,base:before.rev,nonce:crypto.randomBytes(16).toString('hex'),value:{text}});
  await vscode.window.showInformationMessage(r.conflict?'Две версии сохранены для сверки в Мастерской.':app+' · версия '+r.rev)
 });
 command('readDraft',async u=>{
  const app=await vscode.window.showQuickPick(['Mango-IDE','Mango-Code','Artex'],{title:'База Mango ID'});
  if(!app)return;
  const options=(await sync(u,'dblist',{app})).rows.filter(r=>!r.deleted&&r.key.startsWith('draft/'));
  if(!options.length)throw Error('Пока нет текстовых черновиков в этом разделе.');
  const entry=await vscode.window.showQuickPick(options.map(r=>({label:r.key,description:'Версия '+r.rev,rev:r.rev})),{title:'Открыть копию без выполнения'});
  if(!entry)return;
  const r=await sync(u,'dbread',{app,key:entry.label,version:entry.rev});
  if(typeof r.value?.text!=='string')throw Error('Запись не содержит текста.');
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({content:r.value.text,language:'plaintext'}))
 });
 command('shareFile',async u=>{
  const doc=vscode.window.activeTextEditor?.document;
  if(!doc||!valid(doc.uri)||doc.isUntitled)throw Error('Откройте текстовый файл в проекте.');
  const name='Mango-IDE/'+path.basename(doc.fileName),ver=doc.version;
  const bytes=Buffer.from(doc.getText(),'utf8');
  if(bytes.length>2097152)throw Error('До 2 МиБ текста');
  const data=await folders(u),base=data.items[name]?.[0]||'';
  const detail=path.join(data.path,name)+'\n'+(base?'Файл обновится с сохранением предыдущей версии. ':'')+'Получат устройства с доступом к Mango-IDE. Проверьте, что текст не содержит секретов.';
  if(!await accept(u,'Передать текущий текст через Mango ID?',detail,doc,ver,'file',bytes))return;
  if(doc.version!==ver||doc.isClosed)throw Error('Файл изменился. Проверьте текст ещё раз.');
  for(let offset=0;offset<bytes.length||!offset;offset+=1048576){
   const r=await sync(u,'publish',{name,base,hash:hash(bytes),offset,size:bytes.length,data:bytes.subarray(offset,offset+1048576).toString('base64')});
   if(r.ok){await vscode.window.showInformationMessage('Передано в '+name);return}
   if(r.offset!==offset+1048576)break
  }
  throw Error('Передача не завершена')
 });
 command('readFile',async u=>{
  const data=await folders(u);
  const files=Object.entries(data.items).filter(([k,v])=>v[1]<=2097152&&/\.(txt|md|py|js|ts|java|kt|rs|go|cpp|c|html|css|csv|jsonl?|xml|yaml|yml|mreview|mroute)$/i.test(k));
  if(!files.length)throw Error('В папках Mango ID ещё нет текстовых файлов до 2 МиБ.');
  const pick=await vscode.window.showQuickPick(files.map(([label,v])=>({label,description:v[1]+' Б',entry:v})),{title:'Открыть текст в новом документе без запуска'});
  if(!pick)return;
  const parts=[];
  for(let offset=0;offset<pick.entry[1];offset+=1048576)
   parts.push(Buffer.from((await sync(u,'fetch',{name:pick.label,offset})).data,'base64'));
  const bytes=Buffer.concat(parts);
  if(hash(bytes)!==pick.entry[0])throw Error('Файл изменился. Обновите список.');
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({content:new TextDecoder('utf-8',{fatal:true}).decode(bytes),language:'plaintext'}))
 });

 command('review',async u=>{
  const [f]=await vscode.window.showOpenDialog({canSelectMany:false,filters:{'Mango Review':['mreview']}})||[];
  if(!f)return;
  if((await fs.stat(f.fsPath)).size>128*1024*1024)throw Error('Предел 128 МиБ');
  const r=await request(u,'scan',await fs.readFile(f.fsPath));
  const selected=await vscode.window.showQuickPick(r.notes.map(n=>({id:n.id,label:n.title,description:n.page})),{canPickMany:true,title:'Выберите замечания. В папку сохранится весь исходный пакет.'});
  if(!selected?.length)return;
  await request(u,'import',{key:r.key,ids:selected.map(n=>n.id)});await open(u)
 });
 command('inline',async u=>{
  if(!vscode.workspace.getConfiguration('mango35').get('model'))throw Error('Задайте локальный файл GGUF в mango35.model и перезапустите расширение.');
  const editor=vscode.window.activeTextEditor;if(!editor||!valid(editor.document.uri))return;
  const doc=editor.document,pos=editor.selection.active,version=doc.version;
  const rel=path.relative(root,doc.fileName).split(path.sep).join('/');
  if(path.isAbsolute(rel)||rel.split('/').some(k=>k.startsWith('.')||/secret|token|credential|passwd|private.key|id_rsa/i.test(k)))throw Error('Файл за пределами проекта или содержит закрытые данные.');
  pending=undefined;
  const selected=!editor.selection.isEmpty;
  const src=selected?doc.getText(editor.selection):doc.getText().slice(0,doc.offsetAt(pos)).slice(-1400);
  if(!src.trim()||src.length>1400)throw Error('Выберите до 1400 символов кода.');
  const exact=()=>doc.version===version&&editor===vscode.window.activeTextEditor&&vscode.workspace.isTrusted&&pos.isEqual(editor.selection.active)&&(!selected||doc.getText(editor.selection)===src);
  if(selected&&!pos.isEqual(editor.selection.end))throw Error('Выделите фрагмент от начала к концу.');
  const ok=await accept(u,'Передать фрагмент локальной модели?',src,doc,version,'inline',src);
  if(!ok||!exact())return;
  const r=await request(u,'inline',{path:rel,src});
  if(!exact())return;
  if(selected)editor.selection=new vscode.Selection(pos,pos);
  const line=r.body.split('\n').find(x=>x.trim()&&!x.startsWith('\x60\x60\x60'));if(!line)return;
  pending={doc,version,pos,line};await vscode.commands.executeCommand('editor.action.inlineSuggest.trigger')
 });
 ctx.subscriptions.push(vscode.languages.registerInlineCompletionItemProvider(ownEditor()?[{scheme:'file'},{scheme:'vscode-remote'}]:{scheme:'file'},{provideInlineCompletionItems(doc,pos){
  const a=pending;if(!a||a.doc!==doc)return [];pending=undefined;
  if(a&&vscode.workspace.isTrusted&&doc===a.doc&&doc.version===a.version&&pos.isEqual(a.pos))return [new vscode.InlineCompletionItem(a.line,new vscode.Range(pos,pos))];
  return []
 }}))
}
function deactivate(){if(child)child.kill()}
module.exports={activate,deactivate}

