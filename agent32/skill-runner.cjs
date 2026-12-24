'use strict';
// Only local text input on stdin. No generated code or network requests.
const {run}=require('./public/skills14.js');
const catalog=require('./public/skills14.json');
try{
  const {skill,text}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  const item=catalog.find(row=>row.id===skill&&row.tool);
  if(!item||typeof text!=='string')throw Error('Выберите локальный инструмент и передайте ему текст.');
  const output=run(item.tool,text);
  if(output.length>120000)throw Error('Слишком большой результат. Сократите входной текст.');
  process.stdout.write(JSON.stringify({name:item.name,output}));
}catch(e){process.stdout.write(JSON.stringify({error:e.message}));process.exitCode=1;}
