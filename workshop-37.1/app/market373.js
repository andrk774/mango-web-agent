/* Mango 37.3 — entirely local, imported documents never enter the live DOM. */
(function(){
'use strict';
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean = v => String(v ?? '').trim().normalize('NFC');
const fail = message => {throw new Error(message);};
const today = () => new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
function address(value,base){
  try{
    const u=new URL(value,base);
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password) return null;
    u.hash='';
    return u;
  }catch{return null;}
}
function siteURL(value){
  const s=clean(value);
  return (s && address(/^https?:\/\//i.test(s)?s:'https://'+s)) || fail('Укажите адрес страницы, например https://example.org/catalog/.');
}
const bots=['OAI-SearchBot','Claude-SearchBot','PerplexityBot','Googlebot'];
// Anchored wildcard matching without interpreting an imported regular expression.
function matchesPath(pattern,path){
  const exact=pattern.endsWith('$');
  const pieces=(exact?pattern.slice(0,-1):pattern).split('*');
  const start=pieces.shift();
  if(!path.startsWith(start)) return false;
  if(!pieces.length) return !exact||start===path;
  const tail=exact?pieces.pop():'';
  if(!path.endsWith(tail)) return false;
  let cursor=start.length;
  for(const part of pieces){
    const at=path.indexOf(part,cursor);
    if(at<0) return false;
    cursor=at+part.length;
  }
  return cursor<=path.length-tail.length;
}
const robotPath=path=>path.replace(/%[0-9a-f]{2}|[^\x00-\x7f]/giu,token=>{
  if(token[0]!=='%') return encodeURIComponent(token);
  const char=String.fromCharCode(parseInt(token.slice(1),16));
  return /[a-z0-9._~-]/i.test(char)?char:token.toUpperCase();
});
function robotRules(text){
  const groups=[];
  let group;
  for(const row of (text||'').split(/\r\n?|\n/)){
    const m=row.split('#')[0].match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
    if(!m) continue;
    const key=m[1].toLowerCase(),value=m[2];
    if(key==='user-agent'){
      if(!group || group.rules.length){
        group={agents:[],rules:[]}; groups.push(group);
      }
      if(value) group.agents.push(value.toLowerCase());
    }else if(group) group.rules.push({allow:key==='allow',pattern:robotPath(value),label:m[0].trim()});
  }
  return bots.map(bot=>{
    let selected=groups.filter(g=>g.agents.includes(bot.toLowerCase()));
    if(!selected.length) selected=groups.filter(g=>g.agents.includes('*'));
    const rules=selected.flatMap(g=>g.rules).filter(r=>r.pattern.startsWith('/'))
      .sort((a,b)=>b.pattern.length-a.pattern.length||Number(b.allow)-Number(a.allow));
    return path=>{
      if(!groups.some(g=>g.agents.length)) return {bot,allow:null,rule:'Нет правил robots.txt'};
      const match=rules.find(r=>matchesPath(r.pattern,robotPath(path)));
      return {bot,allow:!match||match.allow,rule:match?match.label:'Нет совпавшего запрета'};
    };
  });
}
function sitemap(text,base){
  if(!text) return null;
  if(/<!DOCTYPE/i.test(text)) fail('Карта сайта с DOCTYPE не поддерживается.');
  const xml=new DOMParser().parseFromString(text,'application/xml');
  if(xml.documentElement.localName!=='urlset'||xml.querySelector('parsererror'))
    fail('Нужен корректный sitemap.xml с корневым элементом urlset.');
  const paths=new Set();
  for(const node of xml.getElementsByTagNameNS('*','loc')){
    const u=address(clean(node.textContent),base);
    if(u&&u.host===base.host) paths.add(u.pathname);
  }
  return paths;
}
const labelPath=p=>{try{return decodeURI(p);}catch{return p;}};
function audit(entries,base){
  const docs=new Map(),targets=new Map(),titles=new Map();
  const robot=robotRules(entries.get('robots.txt')), map=sitemap(entries.get('sitemap.xml'),base);
  for(const [name,text] of entries){
    if(!/\.html?$/i.test(name)) continue;
    const path=new URL('/'+name.split('/').map(encodeURIComponent).join('/'),base).pathname;
    const canonical=path.replace(/\/index\.html?$/i,'/');
    const template=document.createElement('template');
    template.innerHTML=text;
    const d=template.content;
    const title=clean(d.querySelector('title')?.textContent).replace(/\s+/g,' ');
    const issues=[],outgoing=new Set();
    if(!title) issues.push('Нет title');
    else titles.set(title.toLowerCase(),(titles.get(title.toLowerCase())||0)+1);
    const meta=n=>clean(d.querySelector('meta[name="'+n+'" i]')?.getAttribute('content'));
    if(!meta('description')) issues.push('Нет описания');
    if(d.querySelectorAll('h1').length!==1 || !clean(d.querySelector('h1')?.textContent)) issues.push('Нужен один заголовок H1');
    if(!clean(d.querySelector('link[rel~="canonical" i]')?.getAttribute('href'))) issues.push('Нет canonical');
    if(/\b(noindex|none)\b/i.test(meta('robots'))) issues.push('Индексация запрещена в HTML');
    const page=new URL(canonical,base);
    const linkBase=address(d.querySelector('base[href]')?.getAttribute('href')||'',page)||page;
    for(const a of d.querySelectorAll('a[href]')){
      const u=address(a.getAttribute('href'),linkBase);
      if(u&&u.host===base.host&&!/\.(?!html?$)[^./]+$/i.test(u.pathname)) outgoing.add(u.pathname);
    }
    if(docs.has(canonical)) fail('Одинаковый путь у нескольких страниц: '+labelPath(canonical));
    const doc={path:canonical,title,issues,outgoing,broken:[],incoming:0,robots:robot.map(test=>test(canonical))};
    docs.set(canonical,doc); targets.set(path,doc); targets.set(canonical,doc);
  }
  if(!docs.size) fail('Добавьте хотя бы одну страницу .html или .htm.');
  const find=p=>targets.get(p)||targets.get(p+'/')||targets.get(p+'.html')||targets.get(p+'.htm');
  for(const doc of docs.values()){
    const linked=new Set();
    for(const path of doc.outgoing){
      const dst=find(path);
      if(!dst) doc.broken.push(labelPath(path));
      else if(dst!==doc) linked.add(dst);
    }
    linked.forEach(d=>d.incoming++);
    delete doc.outgoing;
  }
  const listed=new Set(),missing=[];
  if(map) for(const path of map){
    const found=find(path);
    if(found) listed.add(found); else missing.push(labelPath(path));
  }
  const pages=[...docs.values()];
  for(const doc of pages){
    doc.inMap=map?listed.has(doc):null;
    doc.duplicate=titles.get(doc.title.toLowerCase())>1;
    doc.orphan=!doc.incoming&&doc.path!=='/';
    if(doc.duplicate) doc.issues.push('Повторяется title');
    if(doc.orphan) doc.issues.push('Нет входящих ссылок');
    if(doc.inMap===false) doc.issues.push('Нет в sitemap.xml');
    doc.path=labelPath(doc.path);
  }
  return {site:base.origin,date:today(),map:map?map.size:null,missing,pages};
}
function parseCSV(input){
  const src=String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(src.length>1500000) fail('Размер CSV превышает 1,5 млн знаков.');
  const header=src.split('\n').find(line=>line.trim())||'';
  const sep=header.includes(';')?';':header.includes('\t')?'\t':',';
  const rows=[];
  let quoted=false,closed=false,field='',row=[];
  for(let i=0;i<=src.length;i++){
    const ch=src[i]??'\n';
    if(quoted){
      if(ch!=='"') field+=ch;
      else if(src[i+1]==='"'){field+='"';i++;}
      else {quoted=false;closed=true;}
    }else if(ch===sep||ch==='\n'){
      row.push(clean(field)); field=''; closed=false;
      if(ch==='\n'){
        if(row.some(Boolean)) rows.push(row);
        row=[];
        if(rows.length>1001) fail('За один раз можно импортировать до 1 000 строк.');
      }
    }else if(!field&&!closed&&ch==='"') quoted=true;
    else if((closed&&!/\s/.test(ch))||ch==='"') fail('Лишняя кавычка или символ после неё в CSV.');
    else field+=ch;
  }
  if(quoted||rows.length<2) fail('Проверьте кавычки, заголовок и строки данных CSV.');
  const keys=rows.shift().map(s=>s.toLowerCase().replace(/[\s_-]+/g,''));
  if(new Set(keys).size!==keys.length||keys.includes('')) fail('Нужны уникальные названия столбцов CSV.');
  return rows.map((r,i)=>{
    if(r.length!==keys.length) fail('Строка '+(i+2)+'. Число столбцов отличается от заголовка.');
    const data=new Map(keys.map((k,j)=>[k,r[j]]));
    return (...names)=>names.map(k=>data.get(k)).find(Boolean)||'';
  });
}
function csv(rows){
  return rows.map(cells=>cells.map(cell=>{
    const val=String(cell??'');
    const safe=typeof cell==='string'&&/^\s*[=+@-]/.test(val)?"'"+val:val;
    return '"'+safe.replace(/"/g,'""')+'"';
  }).join(';')).join('\r\n');
}
function citation(date,source,query,answer,links){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
    new Date(date).toISOString().slice(0,10)!==date) fail('Дата должна существовать и иметь формат ГГГГ-ММ-ДД.');
  if(!source||!query||(!answer&&!links)) fail('Заполните источник, вопрос и ответ или ссылки.');
  const urls=new Set();
  for(const token of links.split(/\s+/).filter(Boolean)){
    const u=address(token);
    if(!u) fail('Проверьте URL в списке ссылок: '+token.slice(0,120));
    urls.add(u.href);
  }
  const text=answer.replace(/https?:\/\/[^\s<>"«»]+/giu,raw=>{
    let token=raw.replace(/[.,;:!\]}]+$/,'');
    if(token.endsWith(')')&&!token.includes('(')) token=token.replace(/\)+$/,'');
    const u=address(token);
    if(u) urls.add(u.href);
    return ' ';
  });
  return {date,source,query,answer,urls:[...urls],text};
}
function metrics(row,brand,target){
  const word=brand.trim().replace(/\s+/g,' ').replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
  const match=word&&new RegExp('(?:^|[^\\p{L}\\p{N}_])'+word+'(?![\\p{L}\\p{N}_])','iu');
  return [match?match.test(row.text.replace(/\s+/g,' ')):null,
    row.urls.some(url=>address(url)?.hostname===target.hostname),row.urls.includes(target.href)];
}
const money=n=>(n/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';
const percent=(n,d)=>d?(n*100/d).toLocaleString('ru-RU',{maximumFractionDigits:1})+' %':'—';
function cents(v){
  if(!/^\d{1,9}([,.]\d{1,2})?$/.test(v)) fail('Проверьте сумму в рублях с точностью до копейки');
  return Math.round(Number(v.replace(',','.'))*100);
}
function priceRows(input,catalog){
  const identifiers=['sku','barcode'];
  const rows=parseCSV(input).map((pick,i)=>{
    const sku=pick('sku','артикул'),barcode=pick('barcode','ean','штрихкод');
    const row={i,sku,barcode,name:pick('name','наименование','название','товар')};
    try{
      if(!sku&&!barcode) fail('Нет артикула и штрихкода');
      const hits=catalog.filter(p=>(sku&&p.sku===sku)||(barcode&&p.barcode===barcode));
      if(hits.length>1) fail('Артикул и штрихкод ведут к разным товарам');
      const old=hits[0];
      if(old&&identifiers.some(k=>row[k]&&old[k]&&row[k]!==old[k])) fail('Один код совпал, второй отличается');
      row.old=old;
      const qty=pick('qty','количество','колво');
      if(qty&&!/^\d{1,5}$/.test(qty)) fail('Количество от 0 до 99 999');
      const cost=pick('cost','закупка','себестоимость','закупочнаяцена'),price=pick('price','цена','продажа','розничнаяцена');
      if(!price&&!cost&&!qty) fail('Нет цены, закупки или количества');
      if(!old&&(!price||!cost)) fail('Для нового товара укажите закупку и цену');
      row.next={sku:sku||old?.sku||'',barcode:barcode||old?.barcode||'',name:row.name||old?.name||'',
        cost:cost?cents(cost):old.cost,price:price?cents(price):old.price,qty:qty?Number(qty):old?.qty??1};
      if(!Number.isSafeInteger(row.next.price*row.next.qty)||!Number.isSafeInteger(row.next.cost*row.next.qty)) fail('Сумма слишком велика');
      row.same=old&&JSON.stringify(old)===JSON.stringify(row.next);
    }catch(e){row.issue=e.message;}
    return row;
  });
  for(const key of ['sku','barcode','old']){
    const seen=new Map();
    for(const row of rows) if(row[key]){
      const first=seen.get(row[key]);
      if(first) first.issue=row.issue='Несколько строк для одного кода или товара';
      else seen.set(row[key],row);
    }
  }
  return rows;
}
const box=(key,body)=>'<div class="m3-box" data-m3="'+key+'">'+body+'</div>';
const stat=(label,val)=>'<div><small>'+esc(label)+'</small><strong>'+esc(val)+'</strong></div>';
const tag=(label,tone='')=>'<span class="m3-tag '+tone+'">'+esc(label)+'</span>';
const btn=(key,text,main=false)=>'<button type="button" data-m3="'+key+'"'+(main?' class="m3-main"':'')+'>'+esc(text)+'</button>';
const field=(key,name,placeholder='',type='text')=>'<label>'+name+(type==='area'?'<textarea rows="3"':'<input type="'+type+'"')+' data-m3="'+key+'" placeholder="'+esc(placeholder)+'">'+(type==='area'?'</textarea>':'')+'</label>';
const file=(key,title,attrs)=>'<button type="button" data-file="'+key+'">'+title+'</button><input hidden type="file" data-m3="'+key+'" '+attrs+'>';
const csvfile=key=>file(key,'Открыть CSV','accept=".csv,.tsv,.txt,text/csv"');
const textFile=async f=>{
  if(f.size>2000000) fail('Файл больше 2 МБ. Разделите данные на части.');
  const s=await f.text();
  if(s.includes('\uFFFD')) fail('Сохраните файл в UTF-8.');
  return s;
};
const msg='Для сохранения откройте настройки хранилища и проверьте свободное место.';
window.mountMarket373=function(container,mode,namespace){
  if(!container || !['geo','prices'].includes(mode)) fail('Неизвестный раздел.');
  const root=document.createElement('div');
  root.className='market373';
  container.replaceChildren(root);
  const get=key=>root.querySelector('[data-m3="'+key+'"]');
  const value=key=>clean(get(key).value);
  const key='mango373:'+mode+':'+String(namespace??'');
  let store,last,state;
  try{
    store=window.mangoStore373||window.localStorage;
    last=store.getItem(key);
    state=last?JSON.parse(last):mode==='prices'?{catalog:[]}:{url:'',brand:'',rows:[]};
    if(!Array.isArray(mode==='prices'?state.catalog:state.rows)) fail(msg);
  }catch{
    root.textContent='Не удалось открыть локальные данные. '+msg;
    return;
  }
  function commit(next){
    if(!container.contains(root)) fail('Профиль изменился. Откройте раздел заново.');
    const data=JSON.stringify(next);
    if(store.getItem(key)!==last) fail('Данные изменились в другом окне. Откройте раздел заново.');
    try{store.setItem(key,data);}catch{fail('Изменения не сохранены. '+msg);}
    state=next; last=data;
  }
  const status=document.createElement('div');
  status.setAttribute('role','status');status.className='m3-msg';
  function note(message,error=false){
    status.textContent=message;
    status.classList.toggle('m3-error',error);
  }
  function on(key,action,event='click'){
    const el=get(key);
    el.addEventListener(event,async()=>{
      note('');
      try{await action(el);}catch(e){note(e.message,true);}
      finally{if(el.type==='file')el.value='';}
    });
  }
  async function save(name,content,mime='text/csv'){
    const data=mime==='text/csv'?'\uFEFF'+content:content;
    if(window.mangoSaveFile){
      if(await window.mangoSaveFile(name,data,mime)) note('Файл сохранён.');
      else note('Сохранение отменено.');
      return;
    }
    const a=document.createElement('a');
    const url=URL.createObjectURL(new Blob([data],{type:mime+';charset=utf-8'}));
    a.href=url;a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  root.addEventListener('click',e=>{
    const el=e.target.closest('[data-file]');
    if(el) get(el.dataset.file).click();
  });
  if(mode==='prices') prices(); else geo();
  root.prepend(status);
  function geo(){
    let result;
    const mobile=!!window.MangoPost;
    const columns=['Бренд','Домен','Точный URL'];
    root.innerHTML=box('target',
      '<h2>Видимость в ИИ-поиске</h2><p>Проверка сохранённой копии сайта и ваших ответов. Данные остаются на устройстве.</p>'+
      '<div class="m3-grid">'+field('url','Адрес страницы','https://example.org/services/')+field('brand','Бренд','Например, Манго')+'</div>'+
      '<div class="m3-row">'+btn('set','Применить к журналу')+'<small>Один журнал для всех запросов профиля</small></div>')+
      '<div class="m3-tabs">'+btn('site','Проверка сайта')+btn('journal','Журнал цитирований')+'</div>'+
      '<div data-m3="sitePanel">'+box('import',
        '<h2>Страницы сайта</h2><p>Укажите адрес выше, затем выберите HTML, robots.txt и sitemap.xml. До '+(mobile?128:200)+' файлов UTF-8 общим размером до 15 МБ, каждый до 2 МБ.</p>'+
        '<div class="m3-row">'+file('folder','Выбрать папку','multiple webkitdirectory')+file('pages','Выбрать файлы','multiple accept=".html,.htm,.xml,.txt"')+file('bundle','Открыть копию JSON','accept=".json,application/json"')+'</div>'+
        '<small>Отдельные файлы считаются корневыми. Чтобы перенести вложенные папки на телефон, проверьте папку на ПК и сохраните копию JSON.</small>'+
        '<details><summary>Вставить код одной страницы</summary>'+field('path','Путь в копии','index.html')+
        field('html','HTML','','area')+field('robots','robots.txt','User-agent: *','area')+
        field('sitemap','sitemap.xml','','area')+btn('inspect','Проверить код',true)+'</details>')+
        '<div data-m3="report"></div></div>'+
      '<div data-m3="journalPanel" hidden><div data-m3="metrics"></div>'+
      box('entry','<h2>Добавить ответ</h2><div class="m3-grid">'+field('date','Дата','','date')+field('source','Источник','Perplexity')+'</div>'+
        field('query','Вопрос','Где купить подарок?')+field('answer','Ответ','Вставьте текст вместе со ссылками','area')+
        field('urls','Дополнительные ссылки','https://example.org/','area')+
        '<div class="m3-row">'+btn('add','В журнал',true)+csvfile('importRows')+'</div>'+
        '<small>CSV UTF-8 · Дата;Источник;Вопрос;Ответ;Ссылки. Дату укажите в формате ГГГГ-ММ-ДД. Ссылки разделите пробелами.</small>')+
      box('entries','<div class="m3-row"><h2>История ответов</h2>'+btn('export','Скачать CSV')+'</div><div data-m3="log"></div>')+'</div>';
    if(mobile || !('webkitdirectory' in get('folder'))) root.querySelector('[data-file=folder]').hidden=true;
    get('date').value=today();
    get('url').value=state.url;
    get('brand').value=state.brand;
    const switchTo=active=>{
      for(const id of ['site','journal']){
        get(id+'Panel').hidden=id!==active;
        get(id).setAttribute('aria-pressed',String(active===id));
      }
    };
    switchTo('site');
    for(const id of ['site','journal'])on(id,()=>switchTo(id));
    const target=()=>({url:siteURL(value('url')).href,brand:value('brand')});
    function journal(){
      const target=state.url?siteURL(state.url):null;
      const scores=state.rows.map(row=>metrics(row,state.brand,target));
      const n=scores.length;
      get('metrics').innerHTML=n?'<div class="m3-stats">'+columns.map((k,i)=>stat(k,i===0&&!state.brand?'—':percent(scores.filter(s=>s[i]).length,n))).join('')+
        '</div><p>Выборка · '+n+' ответов для проверки '+esc(state.brand)+' · '+esc(state.url)+
        '. Упоминание ищем по полному слову в тексте. Поддомены считаем отдельно, фрагменты после # отбрасываем.</p>':'';
      get('export').disabled=!n;
      get('log').innerHTML=n?state.rows.map((row,i)=>'<details><summary>'+esc(row.date)+' · '+esc(row.source)+'<br>'+esc(row.query)+
        '<div class="m3-row">'+columns.map((k,j)=>tag(k+' '+(scores[i][j]===null?'—':scores[i][j]?'✓':'×'),scores[i][j]?'good':'')).join('')+'</div></summary>'+
        '<p class="m3-answer">'+esc(row.answer)+'</p>'+row.urls.map(u=>'<div>'+esc(u)+'</div>').join('')+
        '<button type="button" data-erase="'+i+'">Удалить запись</button></details>').join(''):'<p>Здесь будут сохранённые ответы и доли цитирования по вашей выборке.</p>';
    }
    function add(rows){
      const previous=new Set(state.rows.map(r=>JSON.stringify(r)));
      const fresh=rows.filter(row=>{
        const id=JSON.stringify(row);
        if(previous.has(id)) return false;
        previous.add(id);return true;
      });
      if(fresh.length+state.rows.length>1000) fail('В журнале можно хранить до 1 000 ответов.');
      commit({...target(),rows:[...fresh,...state.rows].sort((a,b)=>b.date.localeCompare(a.date))});
      journal();note('Добавлено '+fresh.length+' · пропущено повторов '+(rows.length-fresh.length));
    }
    journal();
    on('set',()=>{commit({...state,...target()});journal();switchTo('journal');note('Показатели пересчитаны.');});
    on('add',()=>{
      add([citation(...['date','source','query','answer','urls'].map(value))]);
      for(const id of ['query','answer','urls'])get(id).value='';
    });
    on('importRows',async el=>{
      if(!el.files.length)return;
      const rows=parseCSV(await textFile(el.files[0])).map((read,i)=>{
        try{return citation(read('дата','date'),read('источник','source'),read('вопрос','query','запрос'),read('ответ','answer'),read('ссылки','urls','url'));}
        catch(e){fail('Строка '+(i+2)+'. '+e.message);}
      });
      add(rows);
    },'change');
    get('log').addEventListener('click',e=>{
      const id=e.target.dataset.erase;
      if(id===undefined)return;
      if(e.target.dataset.confirm!=='yes'){
        e.target.dataset.confirm='yes';e.target.textContent='Подтвердить удаление';return;
      }
      try{commit({...state,rows:state.rows.filter((_,i)=>i!==Number(id))});journal();note('Запись удалена.');}
      catch(err){note(err.message,true);}
    });
    on('export',()=>save('mango-citations.csv',csv([['Дата','Источник','Вопрос','Ответ','Ссылки','Бренд для поиска','Адрес для поиска',...columns],
      ...state.rows.map(r=>[r.date,r.source,r.query,r.answer,r.urls.join(' '),state.brand,state.url,
        ...metrics(r,state.brand,siteURL(state.url)).map(v=>v===null?'—':v?'Да':'Нет')])])));
    function show(entries){
      const url=siteURL(value('url'));
      result=audit(entries,url);
      const p=result.pages;
      get('report').innerHTML='<div class="m3-stats">'+stat('Страницы',p.length)+stat('Битые ссылки',p.reduce((s,d)=>s+d.broken.length,0))+
        stat('Без входящих',p.filter(d=>d.orphan).length)+stat('Дубли title',p.filter(d=>d.duplicate).length)+'</div>'+
        box('reportDetail','<div class="m3-row"><h2>'+esc(result.site)+'</h2>'+btn('downloadReport','Отчёт JSON')+btn('saveBundle','Сохранить копию JSON')+'</div>'+
        '<p>Карта сайта · '+(result.map===null?'не проверено':'адресов '+result.map)+
        (result.missing.length?'. Нет в копии: '+esc(result.missing.join(', ')):'')+'</p>'+
        '<small>Сверены только сохранённые HTML и правила доступа. Ссылки без цели в копии могут работать на сервере. Индексация не проверяется.</small>'+
        p.map((page,i)=>'<details '+(i===0?'open':'')+'><summary>'+esc(page.path)+' · '+esc(page.title||'Без заголовка')+
          '<div class="m3-row">'+tag('Замечания · '+page.issues.length,page.issues.length?'review':'good')+
          (page.broken.length?tag('Битые ссылки · '+page.broken.length,'review'):'')+
          (page.robots.some(r=>r.allow===false)?tag('Есть запрет','review'):'')+'</div></summary>'+
          '<p>'+esc(page.issues.join(' · '))+'</p>'+(page.broken.length?'<p>Нет в копии · '+esc(page.broken.join(', '))+'</p>':'')+
          '<small>Входящих страниц · '+page.incoming+'</small>'+
          page.robots.map(r=>'<div class="m3-item"><div><b>'+r.bot+'</b><small>'+esc(r.rule)+'</small></div>'+
            tag(r.allow===null?'Не проверено':r.allow?'Разрешён':'Запрещён',r.allow===null?'':r.allow?'good':'review')+'</div>').join('')+'</details>').join(''));
      on('downloadReport',()=>save('mango-geo.json',JSON.stringify(result,null,2),'application/json'));
      on('saveBundle',()=>save('mango-site.json',JSON.stringify({site:url.href,files:[...entries]}),'application/json'));
      note('Готово · проверено страниц '+p.length);
    }
    let auditEpoch=0;
    on('bundle',async el=>{
      const f=el.files[0],epoch=++auditEpoch;
      if(!f)return;
      if(f.size>24000000)fail('Размер копии превышает 24 МБ.');
      let bundle;
      try{bundle=await MangoImport380.readJSON(f,24000000);}catch{fail('Не удалось прочитать JSON.');}
      if(epoch!==auditEpoch)return;
      if(!Array.isArray(bundle?.files)||bundle.files.length>200)fail('Нужен файл mango-site.json с исходными страницами.');
      const entries=new Map();
      for(const pair of bundle.files){
        if(!Array.isArray(pair)||pair.length!==2||pair.some(s=>typeof s!=='string')||pair[0].split('/').includes('..')||entries.has(pair[0]))
          fail('Проверьте структуру копии сайта.');
        entries.set(pair[0],pair[1]);
      }
      get('url').value=siteURL(bundle.site).href;
      show(entries);
    },'change');
    for(const id of ['folder','pages'])on(id,async el=>{
      const epoch=++auditEpoch, entries=new Map();
      const files=Array.from(el.files).filter(f=>/\.html?$/i.test(f.name)||['robots.txt','sitemap.xml'].includes(f.name));
      if(files.length>(mobile?128:200)||files.reduce((n,f)=>n+f.size,0)>15000000)fail('Слишком много файлов или их размер превышает 15 МБ.');
      for(const f of files){
        const name=f.webkitRelativePath?f.webkitRelativePath.split('/').slice(1).join('/'):f.name;
        if(entries.has(name))fail('Повтор имени '+name+'. Выберите корневую папку.');
        entries.set(name,await textFile(f));
        if(epoch!==auditEpoch)return;
      }
      show(entries);
    },'change');
    on('inspect',()=>{
      auditEpoch++;
      if(!value('html'))fail('Вставьте HTML страницы.');
      const path=value('path').replace(/^\/+/,'')||'index.html';
      if(!/\.html?$/i.test(path)||path.split('/').includes('..'))fail('Укажите путь к файлу HTML внутри копии.');
      show(new Map([[path,value('html')],['robots.txt',value('robots')],['sitemap.xml',value('sitemap')]]));
    });
  }
  function prices(){
    const header=['Артикул','Штрихкод','Название','Закупка','Цена','Количество'];
    const sample=header.join(';')+'\nA-01;0040201;Кофе;380,50;540;10\nB-02;0040202;Чай;150;260;25';
    root.innerHTML=box('upload',
      '<h2>Сопоставление прайсов</h2><p>Вставьте таблицу или откройте CSV в UTF-8. Первая загрузка создаст каталог. В следующих прайсах достаточно артикула или штрихкода и новых значений.</p>'+
      '<div class="m3-row">'+csvfile('priceFile')+btn('template','Образец CSV')+'</div>'+
      field('input','Данные прайса в рублях',sample,'area')+
      '<small>До 1 000 строк · разделители «;», запятая или табуляция. Пустые значения сохраняют прежние данные. Для нового товара укажите обе цены, количество по умолчанию равно 1.</small>'+
      btn('preview','Сравнить с каталогом',true))+
      '<div data-m3="pending"></div><div data-m3="totals"></div>'+
      box('list','<div class="m3-row"><h2>Мой каталог</h2>'+btn('export','Скачать CSV')+'</div>'+
        '<small>Валовая прибыль за весь объём до налогов, доставки и комиссий. Маржа считается от выручки, наценка от закупки.</small><div data-m3="catalog"></div>');
    const input=get('input');
    let proposal;
    const label=r=>esc(r.name||r.sku||r.barcode||'Без названия');
    const ids=r=>'<small>'+esc([r.sku&&'Артикул '+r.sku,r.barcode&&'Штрихкод '+r.barcode].filter(Boolean).join(' · '))+'</small>';
    const profit=r=>(r.price-r.cost)*r.qty;
    function render(){
      const list=state.catalog;
      const revenue=list.reduce((n,r)=>n+r.price*r.qty,0);
      const gain=list.reduce((n,r)=>n+profit(r),0);
      get('export').disabled=!list.length;
      get('totals').innerHTML=list.length?'<div class="m3-stats">'+stat('Товары',list.length)+stat('Выручка',money(revenue))+
        stat('Прибыль',money(gain))+stat('Маржа',percent(gain,revenue))+'</div>':'';
      get('catalog').innerHTML=list.length?list.map(r=>'<details><summary>'+label(r)+ids(r)+
        '<div class="m3-row">'+tag('Цена '+money(r.price))+tag('Прибыль '+money(profit(r)),profit(r)<0?'review':'good')+'</div></summary>'+
        '<p>Закупка '+money(r.cost)+' × '+r.qty+' шт. · Выручка '+money(r.price*r.qty)+'</p>'+
        '<p>Наценка '+percent(r.price-r.cost,r.cost)+' · Маржа '+percent(r.price-r.cost,r.price)+'</p>'+
        '<small>Описание для карточки</small><p>'+label(r)+' · '+money(r.price)+' за штуку. '+(r.qty?'В наличии '+r.qty+' шт.':'Нет в наличии.')+'</p></details>').join(''):
        '<p>После подтверждения здесь появятся цены и прибыль по каждому товару.</p>';
    }
    function reset(){proposal=null;get('pending').replaceChildren();}
    on('input',reset,'input');
    on('priceFile',async el=>{
      if(!el.files.length)return;
      reset();input.value=await textFile(el.files[0]);preview();
    },'change');
    on('template',()=>save('mango-sample.csv',sample));
    on('export',()=>save('mango-prices.csv',csv([[...header,'Валовая прибыль','Наценка','Маржа'],
      ...state.catalog.map(r=>[r.sku,r.barcode,r.name,r.cost/100,r.price/100,r.qty,profit(r)/100,
        percent(r.price-r.cost,r.cost),percent(r.price-r.cost,r.price)])])));
    function preview(){
      reset();
      const rows=priceRows(input.value,state.catalog);
      proposal={rows,text:input.value};
      const changed=rows.filter(r=>!r.issue&&!r.same);
      const conflicts=rows.filter(r=>r.issue).length;
      const diff=(r,key,format=x=>x)=>(r.old&&r.old[key]!==r.next[key]?esc(format(r.old[key]))+' → ':'')+esc(format(r.next[key]));
      get('pending').innerHTML=box('review','<h2>Проверка перед сохранением</h2><p>К применению · '+changed.length+
        ' &nbsp; На проверку · '+conflicts+' &nbsp; Без изменений · '+(rows.length-changed.length-conflicts)+'</p>'+
        (conflicts?'<p>Спорные строки исключены. Исправьте их в поле выше и повторите сравнение.</p>':'')+
        '<div class="m3-scroll">'+rows.map(r=>{
          const item=r.issue?r:r.next;
          const choice=r.issue||r.same?'':'<input type="checkbox" data-pick="'+r.i+'" checked>';
          return '<label class="m3-item">'+choice+'<div><b>'+(r.i+2)+' · '+label(item)+'</b>'+ids(item)+
            (r.issue?tag(r.issue,'review'):r.same?tag('Без изменений'):
             '<p>'+tag(r.old?'Обновить':'Добавить','good')+' '+(r.old?.name&&r.old.name!==item.name?'Было «'+esc(r.old.name)+'». ':'')+
             'Закупка '+diff(r,'cost',money)+' · Цена '+diff(r,'price',money)+' · Количество '+diff(r,'qty')+'</p>'+
             tag('Прибыль '+money(profit(item)),profit(item)<0?'review':'good'))+'</div></label>';
        }).join('')+'</div><div class="m3-row">'+btn('confirm','Подтвердить',true)+btn('cancel','Отмена')+'</div>');
      const selected=()=>Array.from(get('review').querySelectorAll('[data-pick]:checked'),el=>rows[Number(el.dataset.pick)]);
      function updateCount(){
        const n=selected().length;
        get('confirm').disabled=!n;
        get('confirm').textContent='Подтвердить · '+n;
      }
      updateCount();on('review',updateCount,'change');
      on('cancel',reset);
      on('confirm',()=>{
        if(!proposal||proposal.rows!==rows||proposal.text!==input.value)fail('Выполните сравнение заново.');
        const next=state.catalog.slice(),items=selected();
        if(!items.length)fail('Отметьте строки для применения.');
        for(const row of items){
          if(row.issue||row.same)fail('Сравните прайс заново.');
          if(row.old) next[next.indexOf(row.old)]=row.next;
          else next.push(row.next);
        }
        if(next.length>1000) fail('Допускается до 1 000 товаров в каталоге.');
        if(!Number.isSafeInteger(next.reduce((s,t)=>s+Math.max(t.cost,t.price)*t.qty,0)))fail('Суммы слишком велики для точного расчёта.');
        commit({catalog:next});
        reset();render();note('Сохранено строк · '+items.length+(conflicts?' · исключено спорных '+conflicts:''));
      });
    }
    on('preview',preview);render();
  }
};
})();
