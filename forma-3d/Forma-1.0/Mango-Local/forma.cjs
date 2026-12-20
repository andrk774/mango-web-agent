'use strict';
// Each client processes up to four pending jobs sequentially. No browser session required.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const local=(...p)=>path.resolve(__dirname,...p), input=local('Input'), output=local('Output');
const engine=local('../engine');
const base=[local('../../../Mango-Forma'),local('../../../Mango-Forma-0.6-Offline-Windows-x64/Mango-Forma'),local('../Mango-Forma'),local('../../Mango-Forma'),local('../Mango-Forma-0.6-Offline-Windows-x64/Mango-Forma'),local('../../Mango-Forma-0.6-Offline-Windows-x64/Mango-Forma')].find(p=>fs.existsSync(path.join(p,'runtime/python.exe')));
const python=process.env.FORMA_PYTHON||(base&&path.join(base,'runtime/python.exe'));
const models=process.env.FORMA_MODEL_DIR||(base&&path.join(base,'engine/models'))||path.join(engine,'models');
const jobs=new Map(),waiting=[];
let running=null,closing=false;
function folder(dir){
 const info=fs.lstatSync(dir,{throwIfNoEntry:false});
 if(!info||info.isSymbolicLink()||!info.isDirectory())throw Error('Нужна обычная папка '+path.basename(dir));
}
function source(file){
 folder(input);
 if(!/^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,110}\.(png|webp|jpe?g)$/iu.test(file)||/^(con|prn|aux|nul|com\d|lpt\d)\./i.test(file))throw Error('Укажите только имя картинки из Input.');
 const p=path.join(input,file),info=fs.lstatSync(p,{throwIfNoEntry:false});
 if(!info?.isFile()||info.nlink!==1||info.size<1||info.size>12*1024**2)throw Error('Нужен файл из Input до 12 МБ без ссылок.');
 return p;
}
function status(){
 folder(input);folder(output);
 const files=fs.readdirSync(input).filter(name=>{try{return !!source(name)}catch{return false}}).slice(0,100);
 const config={engine:fs.existsSync(path.join(engine,'photo.py')),python:!!python&&path.isAbsolute(python)&&fs.existsSync(python),weights:fs.existsSync(path.join(models,'triposr-q8.pt'))||!!(process.env.FORMA_MODEL_ZIP&&fs.existsSync(process.env.FORMA_MODEL_ZIP))};
 return {configured:Object.values(config).every(Boolean),config,files,active:running?.id||null,queue:waiting.length};
}
const report=j=>({id:j.id,state:j.state,stage:j.stage,output:j.output,glb:j.glb,metrics:j.metrics});
function start(a){
 if(!status().configured)throw Error('Для расчёта нужны Forma-1.0, Python и локальные веса 0.6.');
 if(waiting.length>=4)throw Error('Очередь заполнена.');
 const pics=a.prompt?{}:{image:a.front};
 for(const side of ['right','back','left'])if(a[side]!==undefined)pics[side]=a[side];
 Object.values(pics).forEach(source);
 if(new Set(Object.values(pics)).size!==Object.keys(pics).length)throw Error('Для каждого ракурса нужен отдельный снимок.');
 const dir=fs.mkdtempSync(path.join(output,'forma-'));
 const j={id:path.basename(dir),dir,state:'queued',pics,prompt:a.prompt,quality:a.quality||'quick'};
 jobs.set(j.id,j);waiting.push(j);
 if(jobs.size>100)for(const [id,item] of jobs)if(!['running','queued'].includes(item.state)){jobs.delete(id);break}
 pump();return report(j);
}
function pump(){
 if(running||closing||!waiting.length)return;
 const j=running=waiting.shift();
 j.state='running';
 let ended=false;
 function finish(state,msg){
  if(ended)return;
  ended=true;j.state=state;j.stage=msg;j.proc=null;
  running=null;setImmediate(pump);
 }
 try{
  folder(output);folder(j.dir);
  const args=j.prompt?['--prompt']:Object.entries(j.pics).flatMap(([side,file])=>['--'+side,source(file)]);
  const multi=Object.keys(j.pics).length>1;
  const cmd=['-X','utf8','-u',local('worker.py'),j.dir,j.quality,...args];
  const p=j.proc=spawn(python,cmd,{cwd:engine,windowsHide:true,shell:false,stdio:['pipe','pipe','pipe'],env:{...process.env,FORMA_MODEL_DIR:models,CUDA_VISIBLE_DEVICES:'',PYTHONIOENCODING:'utf-8'}});
  p.stdin.on('error',()=>{});p.stdin.end(j.prompt||'');j.prompt=undefined;
  j.stage=args[0]==='--prompt'?'Подготовка текста':multi?'Сопоставление ракурсов':'Подготовка снимка';
  p.stdout.setEncoding('utf8');
  p.stdout.on('data',s=>{const line=s.trim().split('\n').at(-1);if(line)j.stage=line.slice(0,160)});
  p.stderr.resume();
  p.on('error',()=>finish('error','Проверьте интерпретатор Forma.'));
  p.on('close',code=>{
   if(j.stop)return finish('cancelled','Отменено');
   if(code!==0)return finish('error','Расчёт не завершён. Проверьте снимки, компоненты Forma и место на диске. Последний этап — '+j.stage);
   try{
    folder(j.dir);
    j.metrics=JSON.parse(fs.readFileSync(path.join(j.dir,'metrics.json'),'utf8'));
    if(!fs.statSync(path.join(j.dir,'model.glb')).isFile())throw Error('GLB');
    j.glb='Output/'+j.id+'/model.glb';
    j.output='Output/'+j.id+'/model.forma.json';
    finish('done','Готовы GLB и проект Forma.');
   }catch{finish('error','Нет подтверждённого результата.')}
  });
 }catch{finish('error','Не удалось открыть папку задания или исходное фото.')}
}
function job(id,cancel=false){
 const j=jobs.get(id);
 if(!j)throw Error('Задание отсутствует в этом сеансе. Проверьте папку Output.');
 if(cancel&&j.state==='queued'){waiting.splice(waiting.indexOf(j),1);j.state='cancelled'}
 if(cancel&&j.state==='running'){j.stop=true;j.proc?.kill()}
 return report(j);
}
function close(){closing=true;if(running)job(running.id,true)}
module.exports={status,start,job,close};
