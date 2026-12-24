'use strict';
let vidCatalog=[];
function vidGroup(name){
 const n=name.toLowerCase();
 if(/authorize|connect|profile$|balance|credit|account_list|feedback/.test(n))return 'Аккаунт';
 if(/publish|upload|remove|post_draft|post_status|post_list|update_video|reply|compose/.test(n))return 'Публикации';
 if(/tiktok|instagram|ig_|bluesky|threads|twitch|x_my|x_trending/.test(n))return 'Соцсети';
 if(/audio|voice|music|image|edit|generate_video$|media|clips|motion|sound|broll|jobs?|models/.test(n))return 'Медиа';
 if(/analytic|audit|subscriber|performance|earnings|stats|insight|forecast|comment/.test(n))return 'Аналитика';
 if(/title|thumbnail|chapter|script|idea|preview|test/.test(n))return 'Оформление';
 return 'Исследования'
}
async function vidView(v){
 const s=await api('vidiq');if(v!==epoch)return;
 vidCatalog=[];
 main.innerHTML=mvTop('vidiq')+'<section id="vidiq-home"><div class="mv-box"><div class="mv-heading"><h2>Официальный vidIQ</h2><span class="mv-badge">'+(s.connected?'Доступ настроен':'Не подключён')+'</span></div>'+
 '<p>Бесплатная видеостудия работает отдельно. Для инструментов vidIQ нужен собственный аккаунт. Операции могут расходовать его кредиты.</p>'+
 (s.available?'<div class="row">'+(s.connected?cbq('list','Загрузить каталог','primary')+cbq('off','Отключить от Mango'):cbq('auth','Войти через vidIQ','primary')+(s.env?cbq('key','Использовать ключ сервера'):'')+linkBtn('https://app.vidiq.com/account/settings/mcp','Настройки MCP'))+'</div>':'<p>На сервере нужно установить mcp-requirements.txt.</p>')+
 '<small>'+esc(s.note||'Официальный набор функций определяется после входа. Доступ из чата не переносится. Учётные данные OAuth живут в памяти до отключения или перезапуска.')+'</small>'+
 '<p id="vq-msg" class="mv-msg" role="status"></p></div><section id="vq-tools"></section><section id="vq-form"></section><section id="vq-result"></section>'+
 '<p class="hint"><a download href="VIDEO_RU.md">Инструкция по видеостудии</a> · <a target="_blank" rel="noopener noreferrer" href="https://support.vidiq.com/en/articles/15082430-vidiq-mcp">Справка vidIQ</a></p></section>';
 if(!s.connected)$('vq-tools').innerHTML='<div class="mv-features"><div>'+icon('creator')+'<h3>Аналитика</h3><p>Закрытые показатели своих каналов требуют отдельного доступа YouTube.</p></div><div>'+icon('search')+'<h3>Исследования</h3><p>Тренды, поисковый спрос и конкуренты по данным vidIQ.</p></div><div>'+icon('studio')+'<h3>Медиа и публикации</h3><p>Доступность зависит от тарифа, клиента и разрешений.</p></div></div>'
}
function cbq(k,t,cls='small',n=''){return '<button type="button" class="'+cls+'" data-vq="'+k+'" data-idx="'+n+'">'+esc(t)+'</button>'}
function vidList(){
 const q=$('vq-search').value.toLowerCase(),cat=$('vq-group').value;
 $('vq-items').innerHTML=vidCatalog.map((t,n)=>{
  const group=vidGroup(t.name);
  if(cat&&cat!==group||!(t.name+' '+t.title+' '+t.description+' '+group).toLowerCase().includes(q))return '';
  return '<div class="vq-row"><div><b>'+esc(t.title||t.name.replace(/^vidiq_/,'').replaceAll('_',' '))+'</b><small>'+esc(group+' · '+t.name)+'</small></div>'+cbq('tool','Выбрать','small',n)+'</div>'
 }).join('')||'<p>Нет совпадений</p>'
}
function vidForm(t,n){
 const host=$('vq-form'),schema=t.schema||{},props=Object.entries(schema.properties||{});
 host.innerHTML='<div class="mv-box"><h3>'+esc(t.title||t.name)+'</h3><details><summary>Описание и параметры сервиса</summary><pre>'+esc(t.description+'\n\n'+JSON.stringify(schema,null,2))+'</pre></details>'+
 '<div id="vq-fields">'+props.map(([k,p],i)=>{
   let input='<input data-in="'+i+'" value="'+esc(p.default??'')+'">';
   if(p.enum||p.type==='boolean')input='<select data-in="'+i+'"><option value="">По умолчанию</option>'+(p.enum||[true,false]).map(v=>'<option value="'+esc(JSON.stringify(v))+'">'+esc(String(v))+'</option>').join('')+'</select>';
   else if(p.type==='array'||p.type==='object'||p.anyOf||p.oneOf||!p.type)input='<textarea data-in="'+i+'" placeholder="JSON"></textarea>';
   return '<label>'+esc(k)+(schema.required?.includes(k)?' *':'')+input+'<small>'+esc((p.description||'').slice(0,350))+'</small></label>'
 }).join('')+'</div><details><summary>Ввести весь запрос в JSON</summary><textarea id="vq-json" rows="5" placeholder="Если заполнено, заменяет поля выше"></textarea></details>'+
 '<small>Не вставляйте пароли и ключи. Указывайте только разрешённые материалы. Учтите, что параметры получит vidIQ.</small>'+cbq('review','Проверить запрос','primary',n)+'<div id="vq-preview"></div></div>';
 $('vq-result').innerHTML='';host.scrollIntoView({behavior:'smooth'})
}
function vidArgs(t){
 const raw=$('vq-json').value.trim();if(raw)return JSON.parse(raw);
 const args=Object.create(null);
 Object.entries(t.schema.properties||{}).forEach(([k,p],i)=>{
  const x=$('vq-fields').querySelector('[data-in="'+i+'"]'),v=x.value;
  if(!v)return;
  args[k]=x.tagName!=='INPUT'||['number','integer'].includes(p.type)?JSON.parse(v):v
 });
 return args
}
function vidDisplay(r){
 const host=$('vq-result'),data=JSON.stringify(r.data??r.items,null,2);
 host.innerHTML='<div class="mv-box"><h3>'+esc(r.error?'Сервис отклонил запрос':'Ответ vidIQ')+'</h3><div id="vq-media"></div><pre>'+esc(data.slice(0,60000))+'</pre>'+cbq('download','Сохранить JSON')+'</div>';
 host.querySelector('[data-vq=download]').onclick=()=>mvDownload(JSON.stringify(r,null,2),'vidIQ-result.json','application/json');
 const box=$('vq-media');
 for(const item of r.items){
  if(/^image\/(jpeg|png|webp)$/.test(item?.media)){const img=new Image();img.src='data:'+item.media+';base64,'+item.base64;box.append(img)}
  if(/^audio\/(mpeg|wav|ogg)$/.test(item?.media)){const audio=new Audio('data:'+item.media+';base64,'+item.base64);audio.controls=true;box.append(audio)}
 }
 const urls=JSON.stringify(r).match(/https:\/\/[^"\\\s<>]+/g)||[];
 for(const link of [...new Set(urls)].slice(0,16)){
  try{const url=new URL(link);if(url.protocol!=='https:'||url.username||url.password)continue;
   const a=document.createElement('a');a.href=link;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Открыть '+url.hostname+' ↗';box.append(a)
  }catch{}
 }
 host.scrollIntoView()
}
main.addEventListener('click',async e=>{
 const b=e.target.closest('[data-vq]');if(!b||b.disabled)return;
 const msg=$('vq-msg'),n=b.dataset.idx,k=b.dataset.vq;
 b.disabled=true;msg.textContent='';
 try{
  if(k==='auth'){
   const s=await api('vidiq/connect',{});
   if(b.isConnected&&s.url.startsWith('https://mcp.vidiq.com/mcp/authorize?'))location.assign(s.url)
  }
  if(k==='off'||k==='key'){await api('vidiq/'+(k==='off'?'disconnect':'env'),{});if(b.isConnected)await go('vidiq')}
  if(k==='list'){
   const d=await api('vidiq/tools',{});if(!b.isConnected)return;
   vidCatalog=d.tools;$('vq-form').innerHTML='';$('vq-result').innerHTML='';
   const groups=[...new Set(vidCatalog.map(x=>vidGroup(x.name)))];
   $('vq-tools').innerHTML='<div class="mv-box"><h3>Инструменты · '+vidCatalog.length+'</h3><div class="mv-pair"><input id="vq-search" type="search" aria-label="Поиск инструмента" placeholder="Поиск"><select id="vq-group" aria-label="Категория">'+opts({'':'Все категории',...Object.fromEntries(groups.map(g=>[g,g]))})+'</select></div><div id="vq-items"></div></div>';
   $('vq-search').oninput=vidList;$('vq-group').onchange=vidList;vidList()
  }
  if(k==='tool')vidForm(vidCatalog[n],n);
  if(k==='review'){
   const spec=vidCatalog[n],box=$('vq-preview');
   const d=await api('vidiq/review',{name:spec.name,arguments:vidArgs(spec)});
   if(!box.isConnected)return;
   box.innerHTML='<h3>Подтвердите операцию</h3><b>'+esc(d.name)+'</b><pre>'+esc(JSON.stringify(d.arguments,null,2))+'</pre><p>'+esc(d.credits||'Цена неизвестна. Сверьтесь с тарифом vidIQ.')+'</p>'+
    '<label class="row"><input id="vq-check" type="checkbox"> Подтверждаю именно это действие, аккаунт и параметры</label>'+
    (d.requires_budget?'<label class="row"><input type="checkbox" id="vq-pay"> Разрешаю расход кредитов vidIQ для этого запроса</label>':'')+'<div class="row">'+cbq('send','Выполнить один раз','primary')+cbq('cancel','Отмена')+'</div>';
   box.querySelector('[data-vq=send]').onclick=async ev=>{
    ev.stopPropagation();
    if(!$('vq-check').checked||d.requires_budget&&!$('vq-pay').checked)return notify('Подтвердите условия или отмените операцию.');
    const allow_cost=!!$('vq-pay')?.checked;box.textContent='Жду ответа vidIQ…';
    try{
     const result=await api('vidiq/run',{ticket:d.ticket,confirm:true,allow_cost});
     if(box.isConnected){box.textContent='';vidDisplay(result)}
    }catch(err){box.textContent=err.message}
   };
   box.scrollIntoView()
  }
  if(k==='cancel')$('vq-preview').innerHTML=''
 }catch(err){msg.textContent=err instanceof SyntaxError?'Проверьте JSON параметров.':err.message;notify(msg.textContent)}
 finally{b.disabled=false}
})

