'use strict';
const create5={panel:'stats',stats:null,previous:null,source:'',drafts:[],raw:'',out:'',title:'',thumb:null};
const num5=v=>v==null?'—':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:2});
const pct5=n=>n==null?'—':num5(n)+'%';
const cb5=(op,text,cls='small',value='')=>'<button type="button" data-c5="'+op+'" data-key="'+esc(value)+'" class="'+cls+'">'+esc(text)+'</button>';
const tabs5={stats:'Аналитика',write:'Тексты и SEO',cover:'Обложки',compare:'Сравнение A/B',plan:'Контент-план'};
async function creatorView(c,v){
 if(c.evidence){create5.raw=c.evidence;create5.title=c.title||'';create5.out='';create5.panel='write'}
 main.innerHTML=mvTop('creator')+'<div id="creator-home"><div class="row" id="creator-menu"></div><p class="mv-msg" role="status" id="c5-status"></p><div id="c5-area"></div></div>';
 await panel5(create5.panel)
}
async function panel5(k){
 create5.panel=k;$('creator-menu').innerHTML=Object.entries(tabs5).map(([id,n])=>cb5('panel',n,k===id?'small primary':'small',id)).join('');
 $('c5-status').textContent='';
 const host=$('c5-area');
 if(k==='stats'){
  host.innerHTML='<div class="mv-box"><h2>Сравнение видео и каналов</h2><p>В YouTube Studio откройте расширенный режим аналитики. Экспортируйте таблицу по видео за один период, выберите ZIP или отдельный CSV.</p>'+
   '<div class="row"><input type="file" id="csv5" accept=".csv,.zip,text/csv,application/zip" hidden>'+cb5('upload','Загрузить CSV или ZIP','primary')+cb5('example','Демо-отчёт','')+'<a download href="video-example.csv">Образец CSV ↓</a></div>'+
   '<small>Столбцы «Название видео» и «Просмотры» обязательны. Для сравнения добавьте «Канал». Поддерживается до 5 000 строк, 4 МБ.</small>'+
   '<details><summary>Открытые ленты YouTube</summary><p>Введите до пяти ID каналов по одному в строке. Лента показывает только последние публикации. В этой среде YouTube может быть недоступен.</p><textarea id="feed-ids" rows="3" placeholder="UC…"></textarea>'+cb5('channels','Загрузить ленты')+'</details></div><section id="stats5"></section>';
  $('csv5').onchange=async e=>{try{if(e.target.files[0])await import5(e.target.files[0],false)}catch(err){notify(err.message)}finally{e.target.value=''}};
  host.insertAdjacentHTML('beforeend','<section id="periods7" class="mv-box"></section>');comparisons7($('periods7'),false);
  drawStats5()
 }
 if(k==='write'){
  host.innerHTML='<section class="mv-box"><h2>Помощник автора</h2><p>Укажите тему, вставьте расшифровку, комментарии или результаты разбора видео.</p>'+
    '<textarea id="raw5" rows="6" maxlength="12000" placeholder="Материал для локальной модели">'+esc(create5.raw)+'</textarea><div class="row">'+
    Object.entries({ideas:'Идеи',titles:'Заголовки',script:'Сценарий',description:'Описание',keywords:'Ключевые слова',comments:'Комментарии',short:'Shorts',chapters:'Главы'}).map(([val,t])=>cb5('ai',t,'small',val)).join('')+'</div>'+
    '<label>Черновик<textarea id="out5" maxlength="12000" rows="5">'+esc(create5.out)+'</textarea></label><div class="row">'+cb5('draft','В контент-план','primary small')+cb5('copy','Скопировать')+cb5('save','Скачать TXT')+'</div></section>'+
    '<section class="mv-box"><h3>Проверка заголовка</h3>'+input3('Заголовок','title5',create5.title,'text','id="title5" maxlength="180"')+input3('Основная фраза','key5','','text','id="key5" maxlength="90"')+'<div class="mv-seo" id="seo5"></div></section>';
  $('raw5').oninput=e=>create5.raw=e.target.value;$('out5').oninput=e=>create5.out=e.target.value;
  $('key5').oninput=$('title5').oninput=seo5;seo5()
 }
 if(k==='cover'){
  host.innerHTML='<section class="mv-box"><h2>Обложка YouTube</h2><p>Соберите обложку из своего изображения или кадра разобранного видео. Посмотрите, как она читается на телефоне.</p>'+
   '<div class="mv-layout"><div><canvas id="canvas5" width="1280" height="720"></canvas><div class="row"><canvas id="mini5" width="168" height="94"></canvas><small id="contrast5"></small></div></div><div class="mv-cover-grid"><label>Фон<input id="img5" type="file" accept="image/png,image/jpeg,image/webp"></label>'+
   (mv.data?'<label>Кадр<select id="pick5"><option value="">Выберите момент</option>'+mv.data.frames.map((x,i)=>'<option value="'+i+'">'+mvTime(x.time)+'</option>').join('')+'</select></label>':'')+
   '<label>Текст<textarea id="caption5" maxlength="68" rows="2">'+esc(create5.title.slice(0,68))+'</textarea></label><label>Цвет акцента<input id="accent5" type="color" value="#ffcc45"></label>'+
   '<label>Затемнение<input id="shade5" type="range" min="0" max="90" value="52"></label>'+cb5('png','Скачать PNG','primary')+'</div></div></section>';
  for(const k of ['caption5','accent5','shade5'])$(k).oninput=paint5;
  $('img5').onchange=async e=>{
   const f=e.target.files[0];if(!f)return;
   if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>12*1024**2)return notify('Выберите JPG, PNG или WebP до 12 МБ.');
   try{create5.thumb=await createImageBitmap(f);paint5()}catch{notify('Ошибка чтения изображения')}
  };
  if($('pick5'))$('pick5').onchange=async e=>{
   if(!e.target.value)return;
   const img=new Image();img.src='data:image/jpeg;base64,'+mv.data.frames[e.target.value].image;await img.decode();
   create5.thumb=img;paint5()
  };
  paint5()
 }
 if(k==='compare'){
  host.innerHTML='<form id="ab5" class="mv-box"><h2>Сравнение заголовков или обложек</h2><p>Введите фактические показы и клики двух вариантов за сопоставимый период. Результат показывает разницу CTR. Для вывода о влиянии обложки нужны независимые случайные группы.</p>'+
   ['A','B'].map(id=>'<h3>Вариант '+id+'</h3><div class="mv-pair">'+input3('Показы','shown'+id,'','number','required min="1" max="10000000000"')+input3('Клики','clicks'+id,'','number','required min="0" max="10000000000"')+'</div>').join('')+
   '<div class="row"><button type="submit" class="primary">Сравнить</button></div><output id="ab-result"></output></form>'+
   '<div class="mv-box"><h2>Оценка дохода по RPM</h2><p>RPM — доход с тысячи просмотров. Укажите свою ставку и используйте одну валюту.</p><div class="mv-pair">'+input3('Просмотры','n',create5.stats?.views||0,'number','id="n5" min="0"')+input3('RPM','rpm','','number','id="rpm5" min="0" step="any"')+'</div><output id="revenue5"></output></div>';
  $('ab5').onsubmit=e=>{
   e.preventDefault();const x=Object.fromEntries(new FormData(e.target)),a=+x.shownA,b=+x.shownB,u=+x.clicksA,w=+x.clicksB;
   const out=$('ab-result');
   if(u>a||w>b){out.textContent='Число кликов не может превышать число показов.';return}
   const p=u/a,q=w/b,d=q-p,margin=1.96*Math.sqrt(p*(1-p)/a+q*(1-q)/b);
   out.textContent='A · '+pct5(100*p)+'  /  B · '+pct5(100*q)+'  /  Разница B − A · '+num5(100*d)+' п. п. '+(Math.min(u,w,a-u,b-w)<10?'Слишком мало наблюдений для интервала.':'Приблизительный 95% интервал разницы от '+num5(100*(d-margin))+' до '+num5(100*(d+margin))+' п. п.')
  };
  $('n5').oninput=$('rpm5').oninput=()=>{$('revenue5').textContent=($('rpm5').value&&$('n5').value&&+$('n5').value>=0&&+$('rpm5').value>=0)?'Расчётный доход · '+num5(+$('n5').value*+$('rpm5').value/1000):''}
 }
 if(k==='plan'){
  create5.drafts=await api('creator/drafts');
  if(!host.isConnected||create5.panel!==k)return;
  drawPlan5()
 }
}
function seo5(){
 const t=create5.title=$('title5').value.trim(),key=$('key5').value.toLowerCase().trim(),stat=[];
 if(!t){$('seo5').textContent='Добавьте заголовок для проверки.';return}
 stat.push(t.length+' из 100 знаков',t.length>100?'Сократите до 100 знаков.':t.length>65?'Конец может не поместиться на узком экране.':'Короткий заголовок.');
 if(key)stat.push(t.toLowerCase().includes(key)?'Фраза встречается в заголовке.':'Основной фразы нет.');
 if(/([!?])\1{2}|[А-ЯA-Z]{8,}/.test(t))stat.push('Проверьте заглавные буквы и повторные восклицания.');
 $('seo5').textContent=stat.join(' · ')
}
async function import5(file,demo){
 const d=await binary('creator/csv',file);
 create5.previous=demo?null:(create5.source==='Свой отчёт'?create5.stats:null);create5.stats=d;create5.source=demo?'Демонстрационные данные':'Свой отчёт';
 drawStats5()
}
function drawStats5(){
 const d=create5.stats,prev=create5.previous,host=$('stats5');
 if(!d||!host)return;
 const max=Math.max(...d.rows.map(r=>r.views),1),stats=[['Просмотры',num5(d.views)],['Видео',num5(d.count)],['CTR показов',pct5(d.ctr)],['Время, ч',num5(d.hours)],['Подписчики',num5(d.subscriptions)],['От 2× медианы',d.outliers]];
 const warnings=[];
 if(d.skipped)warnings.push('Пропущено строк без корректных просмотров — '+d.skipped+'.');
 if(d.unavailable?.length)warnings.push('Нет данных для '+d.unavailable.join(', ')+'.');
 const retention=d.rows.filter(r=>r.retention!=null).sort((x,y)=>y.retention-x.retention);
 const weaker=d.rows.filter(r=>r.ctr!=null&&d.ctr!=null&&r.ctr<d.ctr&&r.impressions>0).sort((x,y)=>y.impressions-x.impressions);
 const opportunities=[];
 if(weaker.length)opportunities.push('Проверьте оформление «'+weaker[0].title+'». Среди видео с CTR ниже среднего здесь больше всего показов.');
 if(retention.length)opportunities.push('Изучите начало «'+retention[0].title+'». У этого ролика наибольший средний процент просмотра в выборке — '+pct5(retention[0].retention)+'.');
 host.innerHTML='<div class="mv-heading"><h2>'+esc(create5.source)+'</h2><div class="row">'+cb5('report','Скачать JSON')+cb5('clear','Очистить')+'</div></div>'+
 warnings.map(w=>'<small>'+esc(w)+'</small>').join('')+
 '<div class="metric5">'+stats.map(([t,n])=>'<div><small>'+t+'</small><b>'+n+'</b></div>').join('')+'</div>'+
 (prev?'<p class="hint">Разница с предыдущим CSV по всем просмотрам — '+num5(d.views-prev.views)+'. Сравнивайте одинаковые периоды и группы роликов.</p>':'')+
 '<section class="mv-box"><h3>Сравнение с медианой</h3>'+d.channels.map(c=>'<p><b>'+esc(c.name)+'</b> · '+num5(c.count)+' видео · '+num5(c.views)+' просмотров · медиана '+num5(c.median)+'</p>').join('')+
 '<div class="mv-table"><table><thead><tr><th>Ролик</th><th>Просмотры</th><th>×</th><th>CTR</th><th>Удержание</th><th>Реакции</th></tr></thead><tbody>'+d.rows.slice(0,100).map(r=>'<tr><td><b>'+esc(r.title)+'</b><small>'+esc(r.channel)+'</small><i style="width:'+Math.max(1,r.views/max*100)+'%"></i></td><td>'+num5(r.views)+'</td><td class="'+(r.ratio>=2?'hot5':'')+'">'+num5(r.ratio)+'</td><td>'+pct5(r.ctr)+'</td><td>'+pct5(r.retention)+'</td><td>'+pct5(r.engagement)+'</td></tr>').join('')+'</tbody></table></div>'+
 '<small>Показаны первые '+Math.min(d.count,100)+' видео. Множитель — просмотры относительно медианы своего канала. Реакции — сумма лайков и комментариев относительно просмотров. CTR взвешен по показам. Прочерк означает, что данных недостаточно.</small></section>'+
 '<div class="mv-box"><h3>Темы в заголовках</h3><div class="row">'+d.topics.slice(0,18).map(t=>cb5('topic',t.word+' · '+t.videos,'small',t.word)).join('')+'</div><small>Частота встречаемости в загруженных видео. Нажмите на тему для подготовки идей.</small>'+
 opportunities.map(t=>'<p>'+esc(t)+'</p>').join('')+'</div>'
}
function paint5(){
 const canvas=$('canvas5');if(!canvas)return;
 const ctx=canvas.getContext('2d'),img=create5.thumb,accent=$('accent5').value,t=$('caption5').value.trim();
 const bg=ctx.createLinearGradient(0,0,1000,620);bg.addColorStop(0,'#101939');bg.addColorStop(1,'#674fea');ctx.fillStyle=bg;ctx.fillRect(0,0,1280,720);
 if(img){
  const s=Math.max(1280/img.width,720/img.height);
  ctx.drawImage(img,(1280-img.width*s)/2,(720-img.height*s)/2,img.width*s,img.height*s)
 }else{
  ctx.lineWidth=32;ctx.strokeStyle=accent;
  for(let k=0;k<4;k++){ctx.beginPath();ctx.arc(1130,360,135+80*k,0,Math.PI*2);ctx.stroke()}
 }
 const shade=ctx.createLinearGradient(0,0,1280,0);shade.addColorStop(0,'rgba(0,0,0,'+(+$('shade5').value/100)+')');shade.addColorStop(1,'#0000');
 ctx.fillStyle=shade;ctx.fillRect(0,0,1280,720);
 const data=ctx.getImageData(70,320,530,60).data;
 let sum=0;
 for(let i=0;i<data.length;i+=4)sum+=(data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722);
 const light=Math.round(sum*4/(data.length*2.55));
 $('contrast5').textContent='Яркость фона под текстом · '+light+'%'+(light>65?' · Усильте затемнение':'');
 ctx.font='900 102px Arial';ctx.textBaseline='top';let words=(t||'MANGO').split(/\s+/),lines=[],line='';
 for(const w of words){if(line&&ctx.measureText(line+' '+w).width>1080){lines.push(line);line=''}line+=(line?' ':'')+w}lines.push(line);
 let y=(720-115*lines.length)/2;ctx.fillStyle=accent;ctx.fillRect(72,y-38,160,15);
 lines.forEach((s,i)=>{ctx.fillStyle=i===lines.length-1?accent:'white';ctx.fillText(s,70,y,1130);y+=115});
 $('mini5').getContext('2d').drawImage(canvas,0,0,168,94)
}
function drawPlan5(d={}){
 const posts=create5.drafts.slice().sort((a,b)=>(a.day||'9999').localeCompare(b.day||'9999'));
 const statuses={idea:'Идея',draft:'Черновик',ready:'Готово'};
 $('c5-area').innerHTML='<form class="mv-box" id="plan5">'+input3('Название','title',d.title||'','text','required maxlength="180"')+'<div class="mv-pair"><label>Площадка<select name="platform">'+opts(Object.fromEntries(['YouTube','Shorts','Instagram','TikTok','SocialNet'].map(x=>[x,x])),d.platform)+'</select></label>'+input3('Дата','day',d.day,'date')+'</div><label>Статус<select name="state">'+opts(statuses,d.state||'draft')+'</select></label><label>Описание или сценарий<textarea name="body" rows="5" maxlength="12000">'+esc(d.body)+'</textarea></label>'+input3('Теги','tags',d.tags,'text','maxlength="500"')+'<div class="row"><button class="primary" type="submit">Сохранить</button>'+cb5('blank','Новый')+cb5('export','Скачать план')+'</div><small>Сохранение в локальной базе Mango. Дата служит для планирования. Автопубликации нет.</small></form>'+
 posts.map(x=>'<section class="mv-box"><small>'+esc(x.day||'Без даты')+' · '+x.platform+' · '+statuses[x.state]+'</small><h3>'+esc(x.title)+'</h3><div class="row">'+cb5('edit','Открыть','small',x.id)+cb5('delete','Удалить','small',x.id)+'</div></section>').join('');
 $('plan5').onsubmit=async e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(e.target));if(!data.day)data.day=null;
  try{await api('creator/drafts'+(d.id?'/'+d.id:''),data);await panel5('plan');notify('Сохранено')}catch(err){notify(err.message)}
 }
}
main.addEventListener('click',async e=>{
 const b=e.target.closest('[data-c5]');if(!b||b.disabled)return;
 const k=b.dataset.c5,id=b.dataset.key;b.disabled=true;
 try{
  if(k==='panel')await panel5(id);
  if(k==='upload')$('csv5').click();
  if(k==='example'){
   const res=await fetch('video-example.csv');if(!res.ok)throw Error('Пример недоступен');
   await import5(new File([await res.blob()],'example.csv'),true)
  }
  if(k==='channels'){
   create5.stats=await api('creator/channels',{ids:lines($('feed-ids').value)});create5.previous=null;create5.source='Открытые ленты';drawStats5()
  }
  if(k==='clear'){create5.stats=create5.previous=null;$('stats5').innerHTML=''}
  if(k==='report')mvDownload(JSON.stringify(create5.stats,null,2),'Mango-analytics.json','application/json');
  if(k==='topic'){
   create5.raw='Тема '+id+'\n'+create5.stats.rows.filter(r=>r.title.toLowerCase().includes(id)).slice(0,20).map(r=>r.title+' · '+r.views+' просмотров').join('\n');create5.out='';await panel5('write')
  }
  if(k==='ai'){
   if(!create5.raw.trim())throw Error('Добавьте исходный материал.');
   const out=$('out5');out.placeholder='Анализирую…';out.readOnly=true;
   try{
    const d=await api('video/assist',{task:id,evidence:create5.raw.slice(0,11500)});
    if(out.isConnected)out.value=create5.out=d.text
   }finally{out.readOnly=false;out.placeholder=''}
  }
  if(k==='draft'){await panel5('plan');drawPlan5({title:create5.title,body:create5.out})}
  if(k==='copy')await copy(create5.out);
  if(k==='save')mvDownload(create5.out,'Mango-text.txt');
  if(k==='png')$('canvas5').toBlob(blob=>mvDownload(blob,'Mango-thumbnail.png'),'image/png');
  if(k==='edit'){drawPlan5(create5.drafts.find(x=>x.id===id));$('plan5').scrollIntoView()}
  if(k==='export')mvDownload(JSON.stringify(create5.drafts,null,2),'Mango-plan.json','application/json');
  if(k==='blank')drawPlan5();
  if(k==='delete'&&confirm('Удалить выбранный черновик?')){await api('creator/drafts/'+id,null,'DELETE');await panel5('plan')}
 }catch(err){notify(err.message);if($('c5-status'))$('c5-status').textContent=err.message}finally{b.disabled=false}
});

