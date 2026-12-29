// Run with node qa/guard-core376.cjs. All inputs are inert, generated in memory.
'use strict';
const assert = require('node:assert/strict');
const { File } = require('node:buffer');
const { webcrypto, createHash } = require('node:crypto');
if (!globalThis.crypto) globalThis.crypto=webcrypto;
const checksum = data => createHash('sha256').update(data).digest('hex');
globalThis.fetch=()=>assert.fail('External requests are forbidden');
require('../app/guard-core376.js');
const {text, scan, parseRules, MAX_RULES_BYTES, MAX_BYTES}=globalThis.MangoGuardCore376;

const fingerprint = checksum('example');
const rules = parseRules(JSON.stringify({name:'Мой список',domains:['EXAMPLE.org.', 'почта.рф'],hashes:[fingerprint.toUpperCase()]}));
assert.equal(rules.domains[0],'example.org');
assert.match(rules.domains[1],/^xn--/);
assert.deepEqual(rules.hashes,[fingerprint]);
const list = parseRules('\ufeff# list\r\n' + fingerprint + ':7:Dummy\nexample.org\nEXAMPLE.ORG\n'+fingerprint);
assert.deepEqual(list.hashes,[fingerprint]);
assert.deepEqual(list.domains, ['example.org']);
for(const invalid of ['', ' ', '[]', '{}','{"links":["example.com"]}', '{"hashes":1}', 'example.com:8080',
  'https://example.org', 'invalid@site.ru', 'a..b.ru','.invalid.com', '# only', 'x/y.com', 'example.com/a',
  'a'.repeat(32)+':1:wrong','a'.repeat(40)+':1:wrong','{"domains":["example.ru"],"name":1}',
  '{"hashes":["example.ru"]}', '{"domains":["example.com",1]}','a'.repeat(MAX_RULES_BYTES+1), 'good.org\nbad']){
  assert.throws(()=>parseRules(invalid), Error, invalid.slice(0,100));
}
for (const sample of [
 'https://example.org/pay', 'См. https://Sub.Example.ORG./', 'поддомен.почта.рф', 'EXAMPLE.org',
 'web: https://example.org', 'Ссылка [здесь](https://example.org)', 'https://good.ru@bad.invalid/path'
])assert.equal(text(sample, rules).level,'high',sample);
for(const sample of ['Привет!', 'Никому не сообщайте код из SMS.', 'Не передавайте пароль посторонним.', 'Never send your password.', 'https://notexample.org', 'https://example.org.evil.test',
 'https://mango.test/example.org','Оплата заказа прошла успешно', 'https://mango.test/report?x=1']){
  assert.equal(text(sample,rules).level,'info',sample);
}
for(const sample of ['http://bank.test', 'https://192.0.2.55/login','https://аpple.test', 'https://bit.ly/a',
 'Пришлите код из SMS для оплаты', 'Скажите код из смс', 'Не волнуйтесь, сообщите пароль',
 'Ваша карта заблокирована. Перейдите по ссылке https://safe.test', 'Вы выиграли приз. Забрать https://safe.test', 'Send your verification code', 'Срочно! Счёт заблокирован. Войдите по ссылке',
 'file:///documents.txt', 'Вы выиграли приз! Сначала оплатите доставку.']){
  assert.ok(['high','warn'].includes(text(sample).level),sample);
}
for(const sample of ['',' '.repeat(5),'a'.repeat(65537)]) assert.equal(text(sample).level,'unknown');
assert.notEqual(text('https://example.org').level,'high');
assert.ok(!text('Срочно пришлите пароль 987654').reasons.join('').includes('987654'));

// Make a ZIP with one empty file, valid headers and empty CRC.
function archive(name,flags=0){
  const data = Buffer.from(name);
  const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20,4);local.writeUInt16LE(flags,6);local.writeUInt16LE(data.length,26);
  central.writeUInt32LE(0x02014b50);
  central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);
  central.writeUInt16LE(flags,8);central.writeUInt16LE(data.length,28);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(central.length+data.length,12);
  end.writeUInt32LE(local.length+data.length,16);
  return Buffer.concat([local,data,central,data,end]);
}
async function checks(){
  // Exercise matching and unsupported WebCrypto without packaging any scanner test string.
  const vm=require('node:vm');
  const scope={URL,TextDecoder,TextEncoder};
  vm.runInNewContext(require('node:fs').readFileSync(require.resolve('../app/guard-core376.js'),'utf8'),scope);
  const file=new File(['hello'],'example.txt');
  assert.equal((await scope.MangoGuardCore376.scan(file)).level,'unknown');
  scope.crypto={subtle:{digest:async()=>Buffer.from('275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f','hex')}};
  assert.equal((await scope.MangoGuardCore376.scan(file)).level,'high');
  const check=(name,data,db=rules)=>scan(new File([data],name),db);
  const positive = await check('notice.txt','example');
  assert.equal(positive.level,'high');
  assert.equal(positive.hash,fingerprint);
  assert.equal((await check('legit.txt','example',{})).level,'info');
  assert.equal((await check('письмо.eml','Visit https://example.org')).level,'high');
  assert.equal((await check('пример.txt',Buffer.from('\ufeffhttps://example.org','utf16le'))).level,'high');
  for(const name of ['check.pdf.exe','user.JpG.cmd ', 'x\u202eabc.exe'])assert.equal((await check(name,'sample')).level,'high',name);
  assert.equal((await check('image.png','MZ inert')).level,'high');
  assert.equal((await check('test.bat','hello')).level,'warn');
  assert.equal((await check('pic.jpg','not a photo')).level,'warn');
  assert.equal((await check('demo.txt','hello')).level,'info');
  assert.equal((await check('demo.php','hello')).hash, checksum('hello'));
  assert.notEqual((await check('doc.pdf','%PDF-1.5 /JavaScript')).level,'info');
  assert.notEqual((await check('demo.docm',archive('word/vbaProject.bin'))).level,'info');
  assert.equal((await check('back.zip',archive('../outside'))).level,'high');
  assert.equal((await check('back.zip',archive('doc.pdf.exe'))).level,'high');
  assert.notEqual((await check('protected.zip',archive('private.txt',1))).level,'info');
  assert.notEqual((await check('bad.zip','PK\x03\x04')).level,'info');
  assert.notEqual((await check('normal.zip',archive('notes/hello.txt'))).level,'high');
  const wrong=archive('ok.txt');
  wrong[30]=65;
  assert.notEqual((await check('different.zip',wrong)).level,'info');
  for(let n=0;n<=wrong.length;n++)await check('incomplete.zip',wrong.subarray(0,n));
  for(const file of [null, {},{size:1,arrayBuffer:()=>Promise.reject(Error('busy'))},{size:1,arrayBuffer:async()=>new ArrayBuffer(2)}]){
    assert.equal((await scan(file)).level,'unknown');
  }
  let opened=false;
  assert.equal((await scan({size:MAX_BYTES+1,arrayBuffer:()=>{opened=true}})).level,'unknown');
  assert.equal(opened,false);
  console.log('PASS Mango Guard · offline SHA-256, rules, phishing, filenames, content, ZIP metadata, size limits, read errors');
}
checks().catch(error=>{console.error(error);process.exitCode=1});
