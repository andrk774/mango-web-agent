'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const api=require('../src/skills14.js'),catalog=require('../src/skills14.json');
test('Каталог содержит 72 инструкции и восемь локальных инструментов',()=>{
  assert.equal(catalog.length,80);
  assert.equal(new Set(catalog.map(s=>s.id)).size,80);
  assert.equal(catalog.filter(s=>!!s.tool).length,8);
  for(const s of catalog){
    assert(s.name&&s.text&&s.terms.length&&s.text.length<=700&&s.id.length<=46);
    assert.equal(api.resolve(catalog,s.id,'').id,s.id);
  }
  assert.equal(api.resolve(catalog,'auto','Кратко перескажи текст').id,'brief');
  assert.equal(api.resolve(catalog,'auto','извлеки ссылки: проверь JSON').tool,'links');
  assert.equal(api.resolve(catalog,'auto','Проверь JSON: {"key":1}').tool,'json');
  assert.equal(api.resolve(catalog,'auto','Привет!'),null);
  assert.equal(api.resolve(catalog,'off','код'),null);
});
test('Текстовые инструменты без модели, сырой JSON и многострочные данные',()=>{
  const input='{"x":1}',url='https://github.com/org/repo/tree/main';
  assert.equal(api.run('json',api.material(input,'')),'{\n  "x": 1\n}');
  assert.equal(api.material('Проверь JSON: '+input,''),input);
  assert.equal(api.material('Проверь JSON',input),input);
  assert.match(api.run('json','{'),/^Ошибка JSON/);
  assert.equal(api.run('unique','A\r\nA\nB'),'A\nB');
  assert.equal(api.run('links',url+' '+url+' https://u:p@example.org'),url);
  assert.equal(api.run('github',url+' '+url),'https://github.com/org/repo');
  assert.match(api.run('count','Яблоко груша'),/Слов — 2/);
  assert.match(api.run('csv','A;B\n1;"a;\nb"\n2;3'),/Строк данных — 2/);
  assert.equal(api.run('tasks','- [x] A\n- [ ] B'),'- [ ] B');
  assert.equal(api.run('outline','# Первый\nабзац\n## Второй'),'# Первый\n## Второй');
  assert.throws(()=>api.run('unknown','A'));
  assert.throws(()=>api.run('count','x'.repeat(60001)));
});
test('Импорт SKILL.md и двух видов спецификаций. Проверка адреса',()=>{
  const result=api.parse('---\nname: Перевод\ndescription: Тест\n---\nПереведи текст.');
  assert.equal(result[0].name,'Перевод');
  assert.equal(result[0].text,'Переведи текст.');
  const spec=api.parse('{"openapi":"3.0.0","paths":{"/docs":{"get":{"summary":"Справка"}}}}');
  assert.equal(spec[0].name,'GET /docs');
  const mcp=api.parse('{"result":{"tools":[{"name":"status","inputSchema":{"properties":{"id":{}}}}]}}');
  assert.match(mcp[0].text,/id/);
  assert.throws(()=>api.parse('not markdown'));
  assert.throws(()=>api.parse('{"command":"run"}'));
  assert.equal(api.github('https://github.com/org/repo/blob/main/a/SKILL.md'),'https://raw.githubusercontent.com/org/repo/main/a/SKILL.md');
  for(const val of ['https://example.org/org/repo/main/SKILL.md','https://github.com/org/repo/blob/main/app.js','https://github.com/org/repo/blob/main/SKILL.md?x=1'])assert.throws(()=>api.github(val));
});
test('Автоподбор не выполняет импорт, выбор и выключение остаются в профиле',()=>{
  const storage=new Map();const mock={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
  const create=id=>api.create(catalog,id,mock,assert.fail);
  const a=create('A');
  assert.equal(a.enabled().length,80);
  a.toggle('brief',false);assert(!create('A').lookup('Кратко'));
  assert.equal(create('B').lookup('Кратко').id,'brief');
  a.install(api.parse('# Привет\nОтветь добрым словом.'));
  assert(!a.lookup('Привет'));
  const added=a.all().at(-1);
  a.select(added.id);assert.equal(create('A').lookup('тест').name,'Привет');
  a.remove(added.id);assert.equal(create('A').selection(),'auto');
});
