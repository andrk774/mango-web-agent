import {sha,ready,enable,readPage,readImage} from './ocr.js';
import {bytes} from './geometry.js';
let library;
const moduleURL=key=>URL.createObjectURL(new Blob([bytes(window.labAssets[key])],{type:'text/javascript'}));
async function extract(file){
 if(file.size>16*1024*1024)throw Error('Документ до 16 МиБ.');
 if(/\.(png|jpe?g|webp)$/i.test(file.name))return [[1,await readImage(file)]];
 if(!/\.pdf$/i.test(file.name))return [[1,await file.text()]];
 if(!library){
  const url=moduleURL('pdf');
  try{library=await import(url);library.GlobalWorkerOptions.workerSrc=moduleURL('worker')}finally{URL.revokeObjectURL(url)}
 }
 const task=library.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useWorkerFetch:false});
 task.onPassword=()=>task.destroy();
 try{
  const pdf=await task.promise,pages=[];
  if(pdf.numPages>180)throw Error('Лимит PDF — 180 страниц.');
  for(let i=1;i<=pdf.numPages;i++){
   const p=await pdf.getPage(i);const content=await p.getTextContent();
   const plain=content.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('');pages.push([i,plain.trim()||!ready()?plain:await readPage(p)]);p.cleanup()
  }
  return pages
 }finally{await task.destroy()}
}
const words=s=>(s.toLowerCase().replaceAll('ё','е').match(/[\p{L}\d][\p{L}\d_.-]*/gu)||[]).map(w=>w.replace(/[.-]+$/,'').replace(/(иями|ами|ого|ая|ов|ам|ом|ое|ы|а|и|у|е|я|(?<!s)s)$/,'')).filter(w=>w.length>1&&!/^(как|что|по|для|на|из|вс|котор|the|of|in|and|to|an|is|it|или|где)$/.test(w));
const pairs=['масс mass weight вес','размер size dimension','цен стоимост стоимость смет cost price usd','лицензи license','шарнир joint hinge','плат pcb board','питани power','двигател мотор motor','провер check test испытани','сборк assembly','ошибк ошиб error fault','аккумулятор battery батаре','материал material','детал деталь part component'];
// A small local multinomial Naive Bayes model groups snippets for the reader.
const examples={
 'Параметры':'масса вес длина ширина размер высота габариты нагрузка испытания mass weight nominal length width height size test load dimensions',
 'Закупка':'смета стоимость поставщик цена покупка доставка доллар USD BOM supplier price cost budget order procurement',
 'Электрика':'плата схема питание ток напряжение батарея цепь аккумулятор electricity pcb schematic battery current voltage power circuit',
 'Механика':'шарнир деталь мотор крепление сборка винт корпус механика hinge screw motor bearing assembly body part housing mechanical',
 'Условия использования':'лицензия право распространение copyright permission license rights GPL Apache license MIT licensed'
};
const vocab=new Set(),training=Object.entries(examples).map(([name,text])=>{
 const tokens=words(text);tokens.forEach(t=>vocab.add(t));return {name,tokens}
});
function category(tokens){
 const matches=tokens.filter(t=>vocab.has(t));if(!matches.length)return 'Текст';
 let best=-Infinity,label='';
 for(const row of training){
  const score=matches.reduce((s,w)=>s+Math.log((1+row.tokens.filter(t=>t===w).length)/(row.tokens.length+vocab.size)),0);
  if(score>best){best=score;label=row.name}
 }
 return label
}
export function artex($,summary,notice){
 let docs=[];
 $('ocrLoad').onclick=()=>$('ocrPack').click();
 $('ocrPack').onchange=()=>enable($);
 function linked(item){
  const info=document.createElement('details'),caption=document.createElement('summary');
  caption.textContent='Источник · SHA-256 '+item.digest.slice(0,12)+'…';info.append(caption,document.createTextNode(item.digest));
  const visited=new Set();
  function next(d,box,depth){
   if(depth>6||visited.has(d.digest))return;visited.add(d.digest);
   const group=docs.filter(x=>x.digest===d.digest).map(x=>x.text).join('\n');
   const names=new Set();
   for(const m of group.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]|\]\(([^)\n]+)\)/g)){
    const path=m[1]||m[2];
    if(/^(https?:|data:|javascript:|file:)/i.test(path))continue;
    let name=path.split('/').pop().split('#')[0];try{name=decodeURIComponent(name)}catch{}
    if(!name||names.has(name)||names.size>40)continue;names.add(name);
    const source=docs.find(x=>x.name===name||x.name===name+'.md');
    const row=document.createElement('div');row.style.marginLeft='12px';box.append(row);
    if(!source){row.textContent=name+' · не загружен';continue}
    const b=document.createElement('button');b.textContent=source.name+' ↗';b.title=source.digest;
    b.onclick=()=>{const list=docs.filter(x=>x.digest===source.digest);$('answers').replaceChildren(linked(source));for(const d of list){const p=document.createElement('p');p.textContent=d.text;$('answers').append(p)}};
    row.append(b,document.createTextNode(' '+source.digest));next(source,row,depth+1)
   }
  }
  info.ontoggle=()=>{if(info.open&&!visited.size)next(item,info,0)};return info
 }
 function rank(q){
  const df=new Map(),terms=new Set(words(q));
  for(const row of pairs){const a=row.split(' ');if(a.some(v=>[...terms].some(t=>t.startsWith(v))))a.forEach(t=>terms.add(t))}
  const list=docs.map(d=>{
   const tokens=words(d.text),counts=new Map();
   for(const w of tokens){
    if(!counts.has(w))df.set(w,(df.get(w)||0)+1);
    counts.set(w,(counts.get(w)||0)+1)
   }
   return {...d,counts,n:tokens.length}
  });
  const avg=list.reduce((sum,d)=>sum+d.n,0)/list.length||1;
  for(const d of list){
   d.score=0;
   for(const [w,n] of d.counts){
    if(q&&!terms.has(w))continue;
    const f=df.get(w);
    d.score+=q?Math.log(1+(list.length-f+.5)/(f+.5))*2.2*n/(n+1.2*(.25+.75*d.n/avg)):Math.log(1+f)*Math.min(n,2)/Math.sqrt(d.n)
   }
  }
  return list.filter(d=>d.score>0).sort((a,b)=>b.score-a.score).slice(0,6)
 }
 function show(q){
  $('answers').replaceChildren();
  for(const item of rank(q)){
   const b=document.createElement('b'),p=document.createElement('p');
   b.textContent=category(words(item.text))+' · '+item.name+' · стр. '+item.page+' / фрагмент '+item.num;p.textContent=item.text;$('answers').append(b,linked(item),p)
  }
  if(!$('answers').childElementCount)$('answers').textContent=docs.length?'Совпадений нет. Уточните запрос.':'Загрузите документ для поиска или откройте проверку сборки.'
 }
 $('ask').onclick=()=>show($('query').value.trim().slice(0,120));
 $('query').onkeydown=e=>{if(e.key==='Enter')$('ask').click()};
 $('digest').onclick=()=>show('');
 $('forget').onclick=()=>{docs=[];$('docInfo').textContent='Документы удалены из памяти';show('')};
 $('review').onclick=()=>{$('answers').textContent=summary()};
 $('docs').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';$('docs').disabled=$('forget').disabled=true;
  try{
   for(const file of files){
    $('docInfo').textContent='Читаю '+file.name;
    if(file.size>16*1024**2)throw Error('Документ до 16 МиБ.');
    const digest=await sha(await file.arrayBuffer()),rows=[];
    for(const [page,text] of await extract(file)){
     for(let t of text.replace(/\r/g,'').split(/\n\s*\n|(?<=\.)\s+(?=[A-ZА-Я])/)){
      t=t.trim();if(!t)continue;
      for(let i=0;i<t.length;i+=580){
       if(rows.length+docs.length>=4000)throw Error('До 4000 фрагментов. Уменьшите документ.');
       rows.push({digest,name:file.name,page,num:rows.length+1,text:t.slice(i,i+580)})
      }
     }
    }
    if(!rows.length)throw Error('Нет текста. Для скана нужен OCR.');
    docs=docs.concat(rows)
   }
   show('')
  }catch(err){notice(err.message)}
  finally{$('docs').disabled=$('forget').disabled=false;$('docInfo').textContent='Фрагментов в памяти — '+docs.length}
 }
}
