#!/usr/bin/env node
// Minimal MCP stdio server. JSON-RPC on stdout only. No network or package installation.
'use strict';
const skills=require('./skills14.json'), {run}=require('./skills14.js'), forma=require('./forma.cjs');
const config={mcpServers:{'mango-local':{command:process.execPath,args:[__filename]}}};
if(process.argv.includes('--config')){
 const spec=config.mcpServers['mango-local'];
 const env=Object.fromEntries(['FORMA_PYTHON','FORMA_MODEL_DIR','FORMA_MODEL_ZIP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 if(Object.keys(env).length)spec.env=env;
 console.log(JSON.stringify(config,null,2));process.exit(0);
}
const field=(description,maxLength=128,values)=>({type:'string',description,minLength:1,maxLength,...(values?{enum:values}:{})});
const filename=field('Имя снимка из папки Input');
const definitions=[],handlers=new Map();
function tool(name,description,properties,required,fn,readOnlyHint=true){
 definitions.push({name,description,inputSchema:{type:'object',additionalProperties:false,properties,required},annotations:{readOnlyHint,destructiveHint:false,openWorldHint:false}});
 handlers.set(name,fn);
}
tool('mango_skills','Поиск по локальному каталогу Mango. Возвращает идентификаторы навыков и тип.',{query:field('Часть имени, ID или категория')},[],({query=''})=>{
 const items=skills.filter(s=>[s.id,s.name,s.category,...s.terms||[]].join(' ').toLowerCase().includes(query.toLowerCase())).map(({id,name,category,tool})=>({id,name,category,kind:tool?'tool':'prompt'}));
 return {total:items.length,items};
});
tool('prepare_mango_skill','Получить инструкцию для вашей модели. Само обращение к ИИ не выполняется.',{skill:field('ID шаблона'),question:field('Задача',12000)},['skill','question'],({skill,question})=>{
 const item=skills.find(s=>s.id===skill&&!s.tool);if(!item)throw Error('Нужен ID шаблона из mango_skills.');
 return {instruction:item.text,question};
});
tool('mango_text_tool','Применить локальный инструмент к переданному тексту.',{skill:field('ID инструмента',64,skills.filter(s=>s.tool).map(s=>s.id)),text:field('Исходный текст',60000)},['skill','text'],({skill,text})=>{
 const item=skills.find(s=>s.id===skill&&s.tool);
 const output=run(item.tool,text);if(output.length>180000)throw Error('Сократите текст.');
 return {output};
});
tool('forma_status','Проверить наличие компонентов Forma и перечислить изображения из Input (до 100).',{},[],forma.status);
tool('forma_build','По 1–4 фото собрать модель GLB и проект Forma на CPU. Запускать только по запросу пользователя. Файлы сохраняются в Output. Получить результат через forma_job.',{front:filename,right:filename,back:filename,left:filename,quality:field('quick, fine или hd',8,['quick','fine','hd'])},['front'],forma.start,false);
tool('forma_text_to_3d','Создать проект Forma и GLB из текста на локальной Shap-E. Лучше описывать предмет на английском языке.',{prompt:field('Описание одного предмета',300),quality:field('quick, fine или hd',8,['quick','fine','hd'])},['prompt'],forma.start,false);
const jobFields={id:field('ID из forma_build или forma_text_to_3d')};
tool('forma_job','Состояние задания и метрики сетки. Проверяйте с интервалом 5–15 секунд.',jobFields,['id'],a=>forma.job(a.id));
tool('forma_cancel','Остановить задание текущего сеанса. Сохранённые файлы остаются на диске.',jobFields,['id'],a=>forma.job(a.id,true),false);
function call({name,arguments:a={}}){
 const def=definitions.find(t=>t.name===name);
 if(!def)throw Error('Неизвестный инструмент.');
 const {properties,required}=def.inputSchema;
 if(!a||typeof a!=='object'||Array.isArray(a)||required.some(k=>!Object.hasOwn(a,k)))throw Error('Проверьте обязательные параметры.');
 for(const [key,value] of Object.entries(a)){
  const d=properties[key];
  if(!Object.hasOwn(properties,key)||typeof value!=='string'||!value.trim()||value.length>d.maxLength||(d.enum&&!d.enum.includes(value)))throw Error('Проверьте параметры инструмента.');
 }
 return handlers.get(name)(a);
}
const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const send=(id,result,error)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result,error})+'\n');
function onLine(line){
 let msg;
 try{msg=JSON.parse(line)}catch{return send(null,undefined,{code:-32700,message:'Parse error'})}
 if(!msg||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return send(null,undefined,{code:-32600,message:'Invalid request'});
 const {method,params={},id}=msg;
 if(id===undefined)return;
 switch(method){
  case 'initialize':return send(id,{protocolVersion:versions.includes(params?.protocolVersion)?params.protocolVersion:versions[0],capabilities:{tools:{listChanged:false}},serverInfo:{name:'mango-local',version:'1.0.0'}});
  case 'ping':return send(id,{});
  case 'tools/list':return send(id,{tools:definitions});
  case 'tools/call':try{
   const out=call(params);
   return send(id,{content:[{type:'text',text:JSON.stringify(out)}],structuredContent:out});
  }catch(e){return send(id,{isError:true,content:[{type:'text',text:e.message.slice(0,280)}]})}
  default:return send(id,undefined,{code:-32601,message:'Method not found'});
 }
}
let buf='';
process.stdin.setEncoding('utf8');
process.stdin.on('data',s=>{
 buf+=s;
 let k;
 while((k=buf.indexOf('\n'))>=0){
  const line=buf.slice(0,k).trim();buf=buf.slice(k+1);
  if(line)onLine(line);
 }
 if(buf.length>1024*1024){forma.close();process.exit(1)}
});
process.stdin.on('end',forma.close);
for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>{forma.close();process.exit(0)});
process.on('exit',forma.close);
