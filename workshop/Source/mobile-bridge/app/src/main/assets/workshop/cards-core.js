/* Local, deterministic grading. The model is never consulted for a score. */
(function(root){
'use strict';
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
const check=(v,m='Проверьте структуру карточек')=>{if(!v)throw Error(m)};
const id=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const str=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[\u0000-\u0008\u000b-\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(v);
const keys=(obj,k)=>obj&&typeof obj==='object'&&Object.keys(obj).sort().join(' ')==k;
const unique=list=>list.length===new Set(list).size;
const empty=()=>({decks:[],tries:[]});
const answer=(card,picks)=>card.correct.length ? picks.length===card.correct.length&&card.correct.every(k=>picks.includes(k)) : null;
function validate(data){
 check(keys(data,'decks tries')&&Array.isArray(data.decks)&&Array.isArray(data.tries));
 check(data.decks.length<=500&&data.tries.length<=15000&&new TextEncoder().encode(JSON.stringify(data)).length<=6*1024**2,'Превышен размер библиотеки');
 const revs=new Map(), choices=new Map(), attempts=new Set();
 for(const d of data.decks){
  check(keys(d,'cards id name parent root')&&id(d.id)&&!revs.has(d.id)&&id(d.root));
  check(d.parent===''?d.root===d.id:revs.get(d.parent)===d.root,'Не найдена предыдущая версия колоды');
  revs.set(d.id,d.root);check(str(d.name,100)&&Array.isArray(d.cards)&&d.cards.length>=1&&d.cards.length<=200,'В колоде должно быть от 1 до 200 карточек');
  for(const c of d.cards){
   const key=d.id+c.id;
   check(keys(c,'correct id note options prompt')&&id(c.id)&&!choices.has(key)&&str(c.prompt,4000)&&(c.note===''||str(c.note,2000)));
   check(Array.isArray(c.options)&&c.options.length>=2&&c.options.length<=12,'Укажите от 2 до 12 вариантов');
   const ids=c.options.map(o=>{check(keys(o,'id label')&&str(o.label,1000)&&id(o.id));return o.id});
   check(unique(ids)&&Array.isArray(c.correct)&&unique(c.correct)&&c.correct.every(x=>ids.includes(x)));
   choices.set(key,ids);
  }
 }
 for(const t of data.tries){
  check(keys(t,'at card id picks rev')&&id(t.id)&&!attempts.has(t.id)&&id(t.rev)&&id(t.card));
  check(Number.isSafeInteger(t.at)&&t.at>0&&t.at<4102444800000&&Array.isArray(t.picks)&&t.picks.length&&unique(t.picks)&&t.picks.every(x=>choices.get(t.rev+t.card)?.includes(x)));
  attempts.add(t.id);
 }
 return data;
}
function canonical(v){
 if(Array.isArray(v))return v.map(canonical);
 if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
 return v;
}
function merge(a,b){
 validate(a);validate(b);
 const out=empty();
 for(const field of ['decks','tries']){
  const rows=new Map();
  for(const row of [...a[field],...b[field]]){
   const prev=rows.get(row.id);
   if(prev&&prev!==row)check(JSON.stringify(canonical(prev))===JSON.stringify(canonical(row)),'Конфликт ID. Исходные данные сохранены.');
   rows.set(row.id,row);
  }
  out[field]=[...rows.values()];
 }
 return validate(out);
}
function subset(data,family){
 const decks=data.decks.filter(d=>d.root===family), ids=new Set(decks.map(d=>d.id));
 return {decks,tries:data.tries.filter(t=>ids.has(t.rev))};
}
function heads(data){
 const old=new Set(data.decks.map(d=>d.parent));
 return data.decks.filter(d=>!old.has(d.id));
}
function make(name,cards,prev){
 const rev=uid();
 return validate({decks:[{name,id:rev,parent:'',root:rev,cards}],tries:[]}).decks.map(d=>({...d,parent:prev?.id||'',root:prev?.root||rev}))[0];
}
function revise(name,cards,previous){
 const pool=previous.cards.slice();
 const updated=cards.map(c=>{
  const i=pool.findIndex(v=>v.prompt===c.prompt);
  if(i<0)return c;
  const before=pool.splice(i,1)[0],available=before.options.slice(),correct=[];
  const options=c.options.map(o=>{
   const j=available.findIndex(old=>old.label===o.label);
   const item=j<0?o:available.splice(j,1)[0];
   if(c.correct.includes(o.id))correct.push(item.id);
   return item;
  });
  return {...c,id:before.id,options,correct};
 });
 return make(name,updated,previous);
}
function parse(input,name){
 const raw=input.trim().replace(/\r\n?/g,'\n');
 if(/^\{/.test(raw))return validate(JSON.parse(raw));
 const chunks=raw.split(/^\s*---\s*$/m).map(x=>x.trim()).filter(Boolean);
 check(chunks.length>0,'Введите хотя бы один вопрос');
 const cards=chunks.map((block,i)=>{
  let prompt=[],options=[],correct=[],note=[];
  for(const s of block.split('\n')){
   const m=s.match(/^\s*(?:[-*]\s+)?\[(x|X| |)\]\s+(.+)$/);
   if(m){
    const o={id:uid(),label:m[2].trim()};
    options.push(o);if(m[1].trim())correct.push(o.id);
   }else if(s.trim().startsWith('>'))note.push(s.trim().slice(1).trim());
   else if(!options.length)prompt.push(s.replace(/^#{1,4}\s+/,''));
   else check(!s.trim(),'Карточка '+(i+1)+'. Перед пояснением поставьте >, перед вариантами — [ ] или [x].');
  }
  check(prompt.join('').trim()&&options.length>1,'Вопрос '+(i+1)+'. Добавьте текст и минимум два варианта с отметками [ ] или [x].');
  return {id:uid(),prompt:prompt.join('\n').trim(),options,correct,note:note.join('\n').trim()};
 });
 return {decks:[make(name,cards)],tries:[]};
}
function source(d){
 return d.cards.map(c=>[c.prompt,...c.options.map(o=>(c.correct.includes(o.id)?'[x] ':'[ ] ')+o.label),...c.note.split('\n').filter(Boolean).map(s=>'> '+s)].join('\n')).join('\n\n---\n\n');
}
function schedule(timeline,c,days){
 let streak=0,at=0;
 for(const t of timeline.slice().sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))){
  if(!c.correct.length)continue;
  streak=answer(c,t.picks)?streak+1:0;at=t.at;
 }
 return at?at+days[Math.min(Math.max(0,streak-1),days.length-1)]*86400000:0;
}
const demoText='Что вернёт Python?\n\nlen([2, 2, 5])\n[x] 3\n[ ] 2\n[ ] 5\n> len считает все элементы, включая повторяющиеся.\n---\nКакие типы в Python изменяемы?\n[x] list\n[ ] tuple\n[x] dict\n> Элементы списка и пары словаря можно менять после создания.\n---\nКакой оператор SQL отбирает строки до группировки?\n[ ] HAVING\n[x] WHERE\n[ ] ORDER BY\n> WHERE фильтрует строки до GROUP BY. HAVING работает с группами.\n---\nЧто выведет JavaScript?\n\nconsole.log(typeof 42)\n[ ] integer\n[x] number\n[ ] string\n> Значение 42 относится к типу number.\n---\nС чего начать разбор ошибки, которая возникает не всегда?\n[x] Сохранить условия запуска и шаги воспроизведения\n[ ] Скрыть сообщение об ошибке\n[ ] Удалить проверку\n> Нужны входные данные, версия и наблюдаемый результат.';
const api={uid,empty,answer,validate,merge,subset,heads,make,revise,parse,source,schedule,demoText,check};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MangoCards=api;
})(globalThis);
