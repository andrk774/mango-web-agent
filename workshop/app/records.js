'use strict';
function databasePanel(names){
 const group=el('details','stack',el('summary','','Базы приложений · отдельный доступ'),
   sub('Только записи профиля. В выбранных разделах устройство увидит текущие и будущие данные. Редактор сможет их изменять и удалять, в том числе в подключённых базах.'));
 const inputs=names.map(name=>[name,input('','checkbox')]);
 group.append(el('div','perms',...inputs.map(([n,c])=>el('label','check',c,'База '+n))));
 return {choices:group,selected:()=>inputs.filter(([,c])=>c.checked).map(([name])=>name)}
}
const recordNonce=()=>crypto.randomUUID().replaceAll('-','');
async function records(app='Shared'){
 const [info,list]=await Promise.all([syncCall('dbinfo'),syncCall('dblist',{app})]);
 const selector=select(info.apps.map(a=>[a,a+' · '+(info.counts[a]||0)]),app);
 selector.onchange=act(()=>records(selector.value));
 const source=el('details','stack',el('summary','','Подключённые источники'),sub('Папка профиля для sources.json'),pre(info.folder),
  sub('Для работы с базами на этом ПК включите сверку источников. Поддерживаются отдельные таблицы. Источники подключаются по инструкции.'),
  btn(info.auto?'Остановить автосверку':'Включить автосверку',async()=>{await syncCall('dbauto',{on:!info.auto});return records(app)}),
  btn('Сверить сейчас',async()=>{await syncCall('dbrefresh');return records(app)}));
 for(const [name,r] of Object.entries(info.reports))source.append(panel(title(name),sub(r.error||[r.at,'Обновлено '+r.changed,'Конфликтов '+r.conflicts].join(' · '))));
 if(info.bridge?.error||info.bridge?.at)source.append(sub(info.bridge.error||'Второй ПК · '+info.bridge.at));
 const repairs=info.conflicts.map(c=>row(sub(c.app+' · '+c.key),btn('Сверить версии',()=>editRecord(c.app,c.key,c.id))));
 const body=el('div','stack');
 for(const v of list.rows.slice(0,500))body.append(row(btn(v.key,()=>editRecord(app,v.key)),tag(v.deleted?'Удалено':'Версия '+v.rev)));
 if(!body.children.length)body.append(sub('В этом разделе пока нет записей.'));
 popup('Базы приложений',row(btn('К профилю',account),tag(info.auto?'Автосверка включена':'Ручная сверка'),btn('Обновить',()=>records(app))),
  source,...(info.editors.length?[panel(title('Черновики редакторов'),sub('Откройте редактор отсюда. Снимки лаборатории Forma, персонаж и черновик Review сохраняются в Mango ID до 2 МиБ. Перед закрытием дождитесь номера новой версии.'),
  row(...info.editors.map(app=>btn('Открыть '+app,async()=>{const {path}=await syncCall('dbdraft',{app});window.open(path,'_blank','noopener,noreferrer')}))))]:[]),...(repairs.length?[panel(title('Нужна сверка'),...repairs)]:[]),
  grid(field('Раздел Mango ID',selector),btn('Новая запись',()=>editRecord(app,''),'primary')),
  sub('Новые заметки хранятся в общей базе профиля. Служебные записи программ имеют собственный формат.'),body,
  ...(list.rows.length>500?[sub('Показаны последние 500 записей.')]:[]))
}
async function editRecord(app,key,conflict,version){
 const src=key?await syncCall('dbread',{app,key}):{rev:0,value:{text:''},history:[]};
 const other=conflict||version?await syncCall('dbread',{app,key,conflict,version}):src;
 const name=input(key||'note/'),content=input(JSON.stringify(other.value,null,2),'area');
 name.disabled=!!key;content.rows=10;
 async function save(value){
   const k=name.value.trim();
   if(!key&&(!k.startsWith('note/')||k.length<6))throw Error('Укажите название после note/');
   if(value===null&&!confirm('Убрать эту запись на всех подключённых устройствах? Версию можно восстановить.'))return;
   const r=await syncCall('dbput',{app,key:k,value,base:src.rev,nonce:recordNonce(),resolve:conflict});
   await records(app);
   if(r.conflict)show('Другая версия сохранена для сверки')
 }
 popup(app+' · '+(conflict?'Сверка изменений':version?'Версия '+version:'Запись'),field('Ключ',name),
  ...(conflict?[title('Сейчас в базе'),pre(JSON.stringify(src.value,null,2))]:[]),
  field(conflict?'Вторая версия':'Содержимое JSON',content),
  row(btn(conflict?'Применить вторую версию':version?'Восстановить версию':'Сохранить запись',()=>save(JSON.parse(content.value)),'primary'),
      ...(conflict?[btn('Оставить текущую',()=>save(src.value))]:[]),btn('Назад',()=>records(app)),
      ...(!conflict&&src.value&&key?[btn('Удалить запись',()=>save(null),'danger')]:[])),
  ...(!conflict&&src.history.length?[el('details','stack',el('summary','','История'),...src.history.map(v=>btn(v.rev+' · '+v.at,()=>editRecord(app,key,null,v.rev))))]:[]))
}
