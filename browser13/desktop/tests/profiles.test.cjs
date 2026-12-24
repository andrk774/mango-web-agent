'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Profiles}=require('../profiles.cjs');
const {command}=require('../core.cjs');
function dir(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'mango13-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));return home;
}
test('Личный профиль совместим с Mango Desktop, остальные изолированы',t=>{
  const home=dir(t),s=new Profiles(home);
  assert.equal(s.dir('personal'),home);
  assert.equal(s.partition('personal'),'persist:mango-sites');
  assert.equal(new Set(s.data.spaces.map(p=>s.partition(p.id))).size,4);
  assert.throws(()=>s.dir('../'));
  assert.throws(()=>s.named('личный',true));
  const id=s.named('Проект',true);
  s.select(id);s.idle(30);s.named('Дом');
  s.extensions([{path:'demo',enabled:false}]);
  const saved=new Profiles(home);
  assert.equal(saved.get().name,'Дом');assert.equal(saved.get().minutes,30);
  assert.equal(saved.get().extensions.length,1);
  assert.equal(saved.get('personal').extensions.length,0);
  assert.throws(()=>saved.idle(-1));
  assert.throws(()=>saved.select('outside'));
});
test('Общие и личные закладки по папкам',t=>{
  const home=dir(t),p=new Profiles(home);
  const item={title:'Тест',url:'https://example.org/test',folder:'Проект'};
  p.bookmark(item);
  const id=p.snapshot().marks[0].id;
  p.bookmark({...item,title:'Общая',shared:true});p.select('work');
  const q=new Profiles(home);
  assert.equal(q.snapshot().marks.length,1);
  assert.equal(q.snapshot().marks[0].folder,'Проект');
  assert.throws(()=>q.bookmark({...item,url:'file:///example'}));
  assert.throws(()=>q.remove(id));assert.throws(()=>q.bookmark({...item,id}));
  q.select('personal');assert.equal(q.snapshot().marks.length,2);
  q.remove(id);assert.equal(q.snapshot().marks.length,1);
});
test('Команды пространств',()=>{
  assert.deepEqual(command('Профиль Работа'),['profile','работа']);
  assert.deepEqual(command('Открой закладки'),['bookmarks']);
  assert.deepEqual(command('Освободи память'),['sleep']);
});
