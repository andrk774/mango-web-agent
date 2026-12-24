import {assemble} from './bench.js';
import {pendulum} from './maths.js';
import {defaults,phase,span,turn,readState} from './bench-state.js';
import evidence from './evidence.json';
import tables from './tables.json';
import {sha} from './ocr.js';
export function diagnostics(){
 const results=[];
 function test(name,fn){
  try{const detail=fn();if(!detail)throw Error('Значение вне контрольного диапазона');results.push({name,pass:true,detail})}
  catch(e){results.push({name,pass:false,detail:e.message})}
 }
 test('Quiver',()=>{
  let ok=true;
  for(let n=1;n<=3;n++){
   const {parts}=assemble(n,105,[]);
   ok=ok&&parts.length===32+n&&parts.every((p,i)=>p.parent<i&&p.dims.every(Number.isFinite));
   for(const p of parts)p.geo.dispose()
  }
  return ok&&'1–3 кассеты · 33–35 деталей · связи в порядке'
 });
 test('Soft Quadrotor',()=>Math.abs(span([1,60],105)-230)<1e-8&&span([1,85],105)<230&&'Сгиб 60° · размах 230 мм');
 test('Single Propeller',()=>phase(0,7)===0&&phase(3,.25)===270&&phase(6,8)===0&&'3 об/с · за 0,25 с поворот 270°');
 test('Learning to Throw',()=>{
  const arr=pendulum(40,.33);
  return arr.length===1921&&arr.every((v,i)=>Number.isFinite(v.angle)&&(!i||v.energy<=arr[i-1].energy+1e-10))&&'Закреплённый маятник · энергия убывает'
 });
 test('Phantom Twist',()=>turn(0,90)===0&&Math.abs(turn(3,10)-10.8)<1e-8&&Math.abs(turn(6,90)-194.4)<1e-8&&'3 об/с · за 10 мс метка проходит 10,8°');
 return results
}
const elem=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};
export function installCheck($,root,bench,download,mode){
 const dialog=document.createElement('dialog');
 dialog.className='wide';dialog.id='checkDialog';dialog.setAttribute('aria-labelledby','checkTitle');
 dialog.innerHTML='<h2 id="checkTitle">Проверка на этом устройстве <button id="closeCheck" aria-label="Закрыть">×</button></h2>'+
 '<p id="checkSummary" role="status"></p><div id="results"></div><p id="deviceResults"></p>'+
 '<div class="row wrap"><button id="repeatCheck">Повторить</button><button id="sendCheck" class="dark">Отчёт JSON ↓</button></div>'+
 '<details><summary>Сверить свои STEP, F3D и F3Z</summary><p>Выберите до восьми исходников Single Propeller. Сверка по SHA-256 с файлами автора. Содержимое остаётся на устройстве. Совпадение файла не подтверждает совместимость оборудования.</p>'+
 '<input id="checkFiles" type="file" multiple accept=".step,.stp,.f3d,.f3z"><ol id="fileResults"></ol></details>'+
 '<details id="versions"><summary>Детали и версии · Single Propeller</summary>'+
 '<p>Ведомость разделяет файлы, объекты CAD и предполагаемые покупные части. Артикулы и количества для заказа неизвестны.</p>'+
 '<label>Файл STEP <select id="cadRevision"></select></label><p id="cadInfo"></p>'+
 '<p>Для каждой из четырёх пар приведены по две ревизии ArduPilot и moteus. Совместимость всех 16 сочетаний пока не подтверждена.</p>'+
 '<div class="row wrap"><button id="partsList">Детали CSV ↓</button><button id="compatList">Версии CSV ↓</button></div></details>'+
 '<details><summary>Источники и ограничения</summary><p>Проверяются учебные модели Mango. Здесь нет управления летательным аппаратом и проверки лётной годности. У Quiver остались замечания KiCad. Для CAD Joshua Bird лицензия и совместимость версий не подтверждены. Для Learning to Throw использованы материалы статьи. Phantom Twist представлен независимым примером оптики.</p><button id="sourceManifest">Скачать сведения о версиях</button></details>'+
 '<p>Отчёт содержит результаты проверок и версию браузера. Вы отправляете его самостоятельно. Для проверки автономности отключите сеть и откройте сохранённый HTML заново.</p>';
 root.append(dialog);
 let report,matching=[];
 const run=()=>{
  bench.pause();
  const checks=diagnostics(),ok=checks.filter(x=>x.pass).length;
  $('results').replaceChildren();
  for(const result of checks){
   const block=elem('section','');block.className=result.pass?'pass':'fail';
   block.append(elem('b',(result.pass?'✓ ':'! ')+result.name),elem('span',result.detail));$('results').append(block)
  }
  let saved=false,rendered=false,shaAvailable=!!globalThis.crypto?.subtle;
  try{const state=readState(JSON.parse(bench.snapshot()));saved=!!state;rendered=bench.meshes.length===32+state.values[0]&&bench.meshes.every(m=>m.position.toArray().every(Number.isFinite))}catch{}
  const remoteRequests=performance.getEntriesByType('resource').filter(r=>/^https?:/i.test(r.name)).length;
  report={version:evidence.version,at:new Date().toISOString(),mode,checks,localFile:location.protocol==='file:',browser:navigator.userAgent,standStateValid:saved,
   positionsValid:rendered,onlineHint:navigator.onLine,cryptoAvailable:shaAvailable,observedHttpResources:remoteRequests};
  $('checkSummary').textContent=ok+' из 5 · '+mode+' · Forma '+report.version;
  $('deviceResults').textContent=[saved?'Параметры читаются':'Ошибка параметров',rendered?'Координаты корректны':'Проверьте сцену',shaAvailable?'SHA-256 доступен':'SHA-256 недоступен','HTTP-ресурсов в журнале браузера — '+remoteRequests].join(' · ')
 };
 $('selfTest').onclick=()=>{run();dialog.showModal()};
 $('repeatCheck').onclick=run;
 $('closeCheck').onclick=()=>dialog.close();
 $('sendCheck').onclick=()=>download(JSON.stringify({...report,matching},null,2),'Forma-check-1.3.1.json');
 $('partsList').onclick=()=>download(tables.Components,'Components.csv');
 $('compatList').onclick=()=>download(tables.Compatibility,'Compatibility.csv');
 const picker=$('cadRevision');
 evidence.cad.forEach(row=>picker.add(new Option(row.step,row.step)));
 const describe=()=>{
  const row=evidence.cad[picker.selectedIndex];
  $('cadInfo').textContent=row.fusion+(row.fusionVersion?' · v'+row.fusionVersion:'')+' → '+row.step+
    ' · '+row.stepTimestamp.slice(0,10)+'. Объектов сетки — '+row.meshes+'. Экспорт из точной ревизии не подтверждён.'
 };
 picker.onchange=describe;describe();
 $('sourceManifest').onclick=()=>download(JSON.stringify(evidence,null,2),'Forma-sources-1.3.1.json');
 $('checkFiles').onchange=async e=>{
  const files=Array.from(e.target.files);e.target.value='';
  if(!files.length)return;
  $('fileResults').replaceChildren();matching=[];
  if(files.length>8)return $('fileResults').append(elem('li','Выберите до восьми файлов.'));
  $('checkFiles').disabled=$('sendCheck').disabled=true;
  try{
   for(const f of files){
    const item=elem('li',f.name+' · проверяю…');$('fileResults').append(item);
    try{
     if(f.size>32*1024**2)throw Error('Лимит 32 МиБ на файл');
     const h=await sha(await f.arrayBuffer());
     const hit=evidence.cad.find(x=>[x.stepSHA256,x.fusionSHA256].includes(h));
     const known=hit?(hit.stepSHA256===h?hit.step:hit.fusion):null;
     matching.push({known,matched:!!hit});item.textContent=f.name+' · '+(known?'совпадает с '+known:'другая версия или неизвестный файл')
    }catch(err){item.textContent=f.name+' · '+err.message;matching.push({error:true})}
   }
  }finally{$('checkFiles').disabled=$('sendCheck').disabled=false}
 }
}
