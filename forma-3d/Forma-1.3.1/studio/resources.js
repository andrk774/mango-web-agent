// Offline catalogue. External pages are opened only by a separate, explicit link.
const site='https://www.tripo3d.ai/ru/', studio='https://studio.tripo3d.ai/ru/';
const bridge='https://www.tripo3d.ai/product-doc/studio/export-and-integration/export-dcc';
export const resources=[];
const add=(group,name,body,action='',button='',url='',keywords='')=>
 resources.push({group,name,body,action,button,url,keywords});
const tools='Инструменты', study='Обучение', apps='Плагины', programs='Программы', research='Исследования';
add(tools,'3D-конвертер','Откройте GLB, OBJ, STL или проект Forma. В экспорте выберите формат. Для переноса текстур лучше использовать GLB. Внешние материалы OBJ при загрузке не читаются.','export','Открыть экспорт',site+'3d-tools/convert','формат gltf');
add(tools,'3D-просмотр на ПК','Выберите модель до 128 МиБ. Поворачивайте мышью и меняйте масштаб колёсиком. Файл откроется вместо текущей модели, сохраните её заранее. На сайте Tripo доступен просмотрщик Orbit.','file','Выбрать модель',site+'3d-tools/tripo-orbit','открыть просмотрщик orbit');
add(tools,'3D-просмотр онлайн','Веб-просмотрщик Tripo работает на внешнем сайте. Для локальной работы достаточно кнопки «Открыть» в Forma. Модель из редактора на сайт не передаётся.','','',site+'3d-tools/3d-viewer','web viewer');
add(tools,'Цветной рельеф','Выберите PNG, JPEG или WebP. Яркость задаёт высоту, а само фото станет текстурой. Подходит для табличек и монет.','relief','Создать рельеф','https://www.tripo3d.ai/3d-relief-generator','создать 3d-рельеф барельеф');
add(tools,'Макет','Для макета из простых объектов выберите «Быстрые формы». Можно изменить цвет, высоту и материал. Сборки многопредметной сцены здесь нет.','shapes','Быстрые формы');
add(tools,'3D-печать','Задайте высоту в миллиметрах и проверьте замкнутость сетки и толщину стенок. Экспортируйте STL или 3MF без цвета. Слои и поддержки проверьте в слайсере.','print','Подготовить к печати',studio+'3d-printing','стл stl 3mf');
add(tools,'UV-развёртка','Подготовьте развёртку готовой модели. Для этого запустите Start-3D.cmd рядом с базой 0.6. Если модуль доступен, здесь откроется окно UV.','uv','Открыть UV',site+'features/smart-uv','smart uv сетка');
add(tools,'Локальный MCP','В Windows с Node.js 22+ запустите Mango-Local → Codex-Setup.cmd. Для другого клиента используйте T3-Setup.cmd. Проверьте forma_status. Для расчётов нужна база 0.6.','mcp','Скопировать запрос','','агент codex t3 code');
add(tools,'Tripo CLI','Командная строка Tripo Studio использует облачный сервис. Проверяйте тариф и расход кредитов перед запуском. Локальная автоматизация Forma доступна через MCP.','','',studio+'cli','терминал');
add(tools,'Tripo MCP','Облачная интеграция Tripo Studio для ИИ-агентов. Требует входа и может расходовать кредиты Studio. Локальный сервер Forma подключается отдельно.','','',studio+'mcp','агент codex');
for(const [name,format,tip] of [
 ['Blender','glb','В Blender откройте «Файл → Импорт → glTF 2.0». Проверьте масштаб и нормали.'],
 ['3ds Max','obj','Распакуйте ZIP и импортируйте OBJ. Оставьте MTL и карты в той же папке.'],
 ['Unity','unity','Распакуйте архив и перенесите папку MangoForma в Assets. Проверьте материалы.'],
 ['Unreal','glb','Откройте Import в Content Browser. Проверьте поддержку glTF и масштаб в вашей версии движка.'],
 ['Maya','obj','Распакуйте папку с MTL и PNG. При необходимости включите импорт OBJ в Plug-in Manager.'],
 ['Cocos','glb','Проверьте поддержку glTF в вашей версии Cocos Creator. При необходимости конвертируйте модель в FBX через Blender.'],
 ['Godot','glb','Поместите GLB в папку проекта и дождитесь импорта. Проверьте масштаб в сцене.'],
 ['ZBrush','obj','Распакуйте OBJ и загрузите через Tool → Import. Текстуру при необходимости подключите вручную.'],
 ['Metatailor','glb','Проверьте форматы импорта в своей версии. Если нужен FBX, преобразуйте GLB в Blender. В сводной таблице DCC Tripo этот плагин не указан.'],
 ['Roblox','gltf','Откройте импорт 3D в Roblox Studio. Проверьте поддержку glTF, масштаб и лимит треугольников.']
]){
 const label={glb:'GLB',gltf:'glTF',unity:'Unity ZIP',obj:'OBJ ZIP'}[format];
 add(apps,name,'Ручной перенос. '+tip,'format-'+format,'Экспорт · '+label,name==='Blender'?site+'integrations/blender':name==='Metatailor'?'':bridge,'dcc bridge '+label);
}
add(study,'Примеры Forma','Встроенные примеры доступны без подключения к сети. Сначала сохраните свой проект. Щелчок по примеру заменяет открытую модель.','examples','Показать примеры','','бесплатные 3d-модели образцы');
add(study,'Блог','Публикации команды Tripo, новости и разборы рабочих процессов.','','',site+'blog');
add(study,'Объявления','Обновления Tripo и объявления разработчиков.','','',site+'blog/category/announcements');
add(study,'Руководства','Для начала откройте «Создать». Чтобы сделать рельеф, перейдите на вкладку «Картинка». Для сохранения с материалами выберите GLB.','create','Начать в Forma',site+'tutorials');
add(study,'Документация','Инструкция к локальной сборке находится в README_RU.md. Для проверки компонентов запустите Check-3D.cmd. По ссылке доступна документация Tripo.','','',site+'product-doc/studio');
add(study,'Сравнения','Сопоставьте текущую модель с эталонным GLB или загрузите до 50 пар. Сравнение силуэта, нормалей и цвета выполняется на устройстве.','compare','Сравнить GLB',site+'compare','эталон качество');
add(study,'Сертификат','Сведения о сертификатах в Tripo Studio. Может потребоваться вход.','','',studio+'certificate');
add(study,'Бесплатные 3D-модели','В галерее Tripo проверяйте условия скачивания и лицензию каждой работы. В Forma также есть встроенные примеры.','','',studio+'3d-model-gallery','ассеты');
add(programs,'Реферальная программа','Войдите в Tripo и откройте Invite & earn. Проверьте условия награды, лимит и срок. Самоприглашения могут привести к отмене бонуса. Здесь нет вашего кода приглашения.','','',studio+'referral','приглашения бонусы кредиты invite earn');
add(programs,'Партнёрская программа','Для авторов и сообществ. Требуется одобрение заявки. Комиссия зависит от квалифицированных подписок и условий партнёрской площадки.','','',site+'affiliate','affiliate');
add(programs,'Для команд','Тарифы и общая рабочая область для команд Tripo.','','',site+'programs/team-program','программа для команд');
add(programs,'Для образования','Условия участия для студентов и преподавателей.','','',site+'education','образовательная программа');
add(programs,'Программа послов','Правила и заявка для представителей сообщества Tripo.','','','https://studio.tripo3d.ai/sitehost-pages/ambassador-program/','амбассадор');
add(research,'Исследования','Публикации и разработки Tripo. Доступность исходного кода и весов зависит от проекта.','','',site+'research');
add(research,'Геометрия','Проверьте сетку, разделите модель или сократите количество полигонов. Перед изменениями сохраните исходный файл.','model','Проверить сетку','','полигоны');
add(research,'Материалы','Настройте базовый цвет, текстуру и выраженность карты нормалей. Изменение освещения не меняет форму объекта.','properties','Открыть материалы','','pbr текстуры');
add(research,'Анимация','Посмотрите движение модели и откройте инструменты анимации.','motion','Открыть анимацию');

export function bindResources({openTool, setMode, renderer}){
 const $=id=>document.getElementById(id),dialog=$('resources'),trigger=$('resourcesOpen'),list=$('resList'),find=$('resFind');
 const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
 const norm=s=>s.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
 let scope='all',selected=null,buttons=[];
 const clear=()=>{find.value='';scope='all';selected=null;render()};
 function focusTarget(el){
  if(el){el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'})}
 }
 function run(action){
  if(action==='mcp'){
   const prompt='Вызови forma_status и покажи доступные локальные движки и входные изображения.';
   const box=make('textarea','');box.readOnly=true;box.value=prompt;box.setAttribute('aria-label','Запрос для агента');
   $('resCard').append(box);box.select();
   const btn=$('resButtons').querySelector('button');
   btn.onclick=()=>{box.focus();box.select()};
   btn.textContent='Выделить запрос';
   navigator.clipboard?.writeText(prompt).then(()=>{btn.textContent='Скопировано'}).catch(()=>{box.select()});
   return;
  }
  dialog.close();
  if(action==='file')return $('load').click();
  if(action==='compare')return $('cmpOpen').click();
  if(action==='uv')return $('uvOpen').click();
  if(action==='relief'||action==='shapes'){
   openTool('create');setMode(action==='relief'?'photo':'text');
   $('method').value=action==='relief'?'relief':'quick';$('method').onchange();focusTarget($('method'));return;
  }
  if(action==='examples'){openTool('create');focusTarget($('aiExamples').querySelector('button'));return}
  if(action.startsWith('format-')){
   openTool('export');$('format').value=action.slice(7);$('format').onchange();focusTarget($('format'));return;
  }
  openTool(action);focusTarget($(action).querySelector('button:not([hidden]):not(:disabled),select'));
 }
 function select(item){
  selected=item;
  for(const [data,b] of buttons)b.setAttribute('aria-pressed',String(data===item));
  const card=$('resCard'),bar=$('resButtons');
  card.replaceChildren();bar.replaceChildren();
  if(!item){
   card.append(make('h3','Нет совпадений'),make('p','Попробуйте поиск по формату файла, названию программы или действию.'));
   const reset=make('button','Сбросить поиск');reset.onclick=()=>{clear();find.focus()};bar.append(reset);return;
  }
  const isLocal=!!item.action && scope!=='tripo';
  card.append(make('small',isLocal?item.group===apps?'Ручной экспорт из Forma':'На устройстве':'Внешний сайт · Tripo'),make('h3',item.name),make('p',item.body));
  if(isLocal){
   const b=make('button',item.button);b.className='primary';b.onclick=()=>run(item.action);
   if(item.action==='uv'&&$('uvOpen').hidden){b.disabled=true;b.textContent='Нужен локальный движок'}
   bar.append(b);
  }
  if(item.url&&scope!=='local'){
   const link=make('a',item.group===apps?'DCC Bridge':'Открыть Tripo');
   Object.assign(link,{href:item.url,target:'_blank',rel:'noopener noreferrer',referrerPolicy:'no-referrer'});
   bar.append(link);
  }
 }
 function render(){
  for(const b of $('resFilters').children)b.setAttribute('aria-pressed',String(b.dataset.filter===scope));
  const query=norm(find.value).split(/\s+/);
  list.replaceChildren();buttons=[];
  for(const group of [tools,apps,study,programs,research]){
   const column=make('div','');column.append(make('h3',group));
   for(const item of resources){
    if(item.group!==group || (scope==='local'&&!item.action) || (scope==='tripo'&&!item.url))continue;
    const keywords=norm([item.group,item.name,item.keywords].join(' '));
    if(!query.every(w=>keywords.includes(w)))continue;
    const b=make('button',item.name);b.setAttribute('aria-label',item.name);b.setAttribute('aria-controls','resCard');
    if(!item.action||scope==='tripo')b.className='resOutside';
    b.onclick=()=>{select(item);$('resCard').scrollTop=0};
    column.append(b);buttons.push([item,b]);
   }
   if(column.childElementCount>1)list.append(column);
  }
  $('resCount').textContent='Найдено '+buttons.length+' из '+resources.length;
  select(buttons.find(([item])=>item===selected)?.[0]||buttons[0]?.[0]);
  list.scrollTop=0;
 }
 function capture(){
  const source=renderer.domElement,mini=document.createElement('canvas');
  mini.width=600;mini.height=322;
  const ratio=Math.min(600/source.width,322/source.height),w=source.width*ratio,h=source.height*ratio;
  mini.getContext('2d').drawImage(source,(600-w)/2,(322-h)/2,w,h);
  $('resPreview').src=mini.toDataURL();
  $('resCaption').textContent=$('title').textContent;
 }
 trigger.onclick=()=>{
  if(dialog.open)return;
  clear();trigger.setAttribute('aria-expanded','true');dialog.showModal();
  try{capture()}catch{$('resPreview').removeAttribute('src');$('resCaption').textContent='Forma 3D'}
  if(matchMedia('(min-width: 761px)').matches)find.focus({preventScroll:true});
 };
 find.oninput=render;
 find.onkeydown=e=>{if(['Enter','ArrowDown'].includes(e.key)&&buttons.length){e.preventDefault();buttons[0][1].focus()}};
 for(const b of $('resFilters').children)b.onclick=()=>{scope=b.dataset.filter;render()};
 $('resClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{trigger.setAttribute('aria-expanded','false');$('resPreview').removeAttribute('src')});
 dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
 });
}
