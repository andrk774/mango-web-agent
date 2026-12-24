const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {webURL,address,command,rank,sites}=require('../core.cjs');
const {Shelf,Sync}=require('../library.cjs');
const artex=require('../artex.cjs');
test('Адреса, локальные сайты, поиск, только HTTP(S)',()=>{
  assert.equal(address('example.org'),'https://example.org/');
  assert.equal(address('localhost:4321'),'http://localhost:4321/');
  assert.equal(new URL(address('Поиск фото')).searchParams.get('q'),'Поиск фото');
  for(const v of ['file:///etc','javascript:1','data:text/html,x','https://user:pw@mango.local']){
    assert.equal(webURL(v),'');assert.throws(()=>address(v));
  }
  assert.equal(new URL(sites.telegram).hostname,'web.telegram.org');
  assert.equal(new URL(sites.photos).hostname,'photos.google.com');
  assert.equal(new URL(sites.youtube).hostname,'www.youtube.com');
});
test('Команды голоса и текста не выполняют команд оболочки',()=>{
  for(const [query,expected] of [['Открой Ютуб.',['open',sites.youtube]],['Вкладка два',['index',2]],['Открой Google Фото',['open',sites.photos]],['Предыдущая вкладка',['prev']],['Закрой вкладку',['close']],['Вперёд',['forward']],['Сохрани страницу',['clip']],['Открой https://host/CaseA',['open','https://host/CaseA']],['Запусти в терминале echo hello',null]])assert.deepEqual(command(query),expected);
});
test('Синхронизация, перезапуск, неверный пароль, удаление и конфликты',async t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'shelf-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const [d1,d2,dir]=['device1','device2','sync'].map(p=>{const name=path.join(folder,p);fs.mkdirSync(name);return name;});
  const a=new Shelf(d1),b=new Shelf(d2),x=new Sync(dir,'testing one two'),y=new Sync(dir,'testing one two');
  const note=a.put({title:'Заметка о море',text:'Море синее',url:'https://example.org/'});
  assert.equal(new Shelf(d1).device,a.device);
  assert.throws(()=>a.put({title:'Не сайт',url:'file:///a'}));
  await x.run(a);
  const file=path.join(dir,fs.readdirSync(dir)[0]);
  const bytes=fs.readFileSync(file);
  assert(!bytes.includes('Море синее'));
  await assert.rejects(()=>new Sync(dir,'another password').run(b),/Неверный пароль/);
  assert.deepEqual(b.items,[]);
  await y.run(b);assert.equal(rank(b.items,'СИНЕЕ')[0].id,note.id);
  b.put({...note,text:'Новое содержание'});
  a.put({title:'Независимая запись'});
  await y.run(b);await x.run(a);await y.run(b);
  assert.equal(a.items.length,2);assert.deepEqual(a.items,b.items);
  assert.equal(rank(a.items,'Новое')[0].id,note.id);
  a.put({id:note.id},true);await x.run(a);await y.run(b);
  assert.equal(rank(b.items).length,1);
  bytes[60]^=1;await assert.rejects(()=>x.decode(bytes));
});
test('Artex принимает ответы локальной модели и передаёт только выбранный материал',async t=>{
  const prev=global.fetch;t.after(()=>global.fetch=prev);
  global.fetch=async(url,opts)=>{
    assert.equal(opts.redirect,'error');
    if(url==='http://127.0.0.1:11434/api/tags')return Response.json({models:[{name:'qwen2.5:3b'},{name:'fake-cloud'}]});
    assert.equal(url,'http://127.0.0.1:11434/api/chat');
    assert.match(JSON.parse(opts.body).messages.at(-1).content,/материал/);
    return Response.json({message:{content:'Ответ модели'}});
  };
  assert.deepEqual(await artex.models(),['qwen2.5:3b']);
  await assert.rejects(()=>artex.ask('вопрос','','fake-cloud'));
  assert.equal(await artex.ask('вопрос','материал','qwen2.5:3b'),'Ответ модели');
  assert.match(artex.local('вопрос','текст',[]),/текст/);
});
test('Неполная загрузка модели не изменяет существующие файлы',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'model-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const {saveModel}=require('../download.cjs');
  const file=path.join(root,'model.gguf');
  await assert.rejects(()=>saveModel([Buffer.from('fragment')],file,()=>{}),/сумма/);
  assert.deepEqual(fs.readdirSync(root),[]);
  fs.writeFileSync(file,'old');
  await assert.rejects(()=>saveModel([],file,()=>{}),/имя файла/);
  assert.equal(fs.readFileSync(file,'utf8'),'old');
});
