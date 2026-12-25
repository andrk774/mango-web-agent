'use strict';
const tips={
 form:'Введите название и нажмите Enter. Пустая строка покажет ошибку. Можно прервать сохранение и повторить.',
 file:'Выберите файл до 8 МиБ. Показывается контрольная сумма CRC32 без передачи по сети.',
 gesture:'Смахните карточку вправо, чтобы принять, или влево, чтобы отклонить. Для клавиатуры доступны стрелки и кнопки.'
};
const titles={form:'Новая коллекция',file:'Проверка файла',gesture:'Эскиз на согласовании'};
let demo='form',revision=0,log=[],last=null,previous='';
function record(label){
 log.unshift(label);log.length=Math.min(log.length,6);$('log').replaceChildren(...log.map(s=>node('div',s,'event')))
}
function status(state,msg='',n=0){
 const box=$('feedback');
 if(state==='progress'&&n>0&&box.querySelector('progress')){
  box.querySelector('progress').value=n;return
 }
 box.replaceChildren();$('scene').value=state;
 const label=$('scene').selectedOptions[0].textContent;$('badge').textContent=label;
 if(!n)record(label);
 for(const b of $('sample').querySelectorAll('input,button'))b.disabled=state==='progress';
 if(state==='progress'){
  const bar=node('progress');bar.max=100;bar.value=n||45;bar.setAttribute('aria-label','Ход выполнения');
  box.append(bar,button('Отменить',()=>{revision++;status('cancel')},'danger'))
 }else if(state!=='empty'){
  box.append(node('p',msg||{error:'Проверьте данные и попробуйте ещё раз.',cancel:'Действие отменено.',success:'Выполнено.'}[state]));
  box.append(button(state==='success'?'Вернуть':last?'Повторить':'К началу',()=>{
   if(state!=='success'&&last)return last();
   if($('value'))$('value').value=previous;
   if($('localFile'))$('localFile').value='';
   last=null;
   status('empty')
  }))
 }
}
async function run(callback){
 const r=++revision;last=()=>run(callback);status('progress');
 try{
  let result;
  for(let i=0;i<10;i++){
   if(r!==revision)return;
   result=await callback(i,r);
   if(r!==revision)return;
   status('progress','',(i+1)*10);
   await new Promise(resolve=>setTimeout(resolve,125))
  }
  if(r===revision)status('success',result)
 }catch(err){if(r===revision)status('error',err.message)}
}
function build(kind){
 revision++;last=null;previous='';demo=kind;$('caption').value=titles[kind];$('title').textContent=titles[kind];$('how').textContent=tips[kind];
 const panel=$('sample');panel.replaceChildren();
 if(kind==='form'){
  const entry=node('input');entry.id='value';entry.placeholder='Название';entry.maxLength=70;entry.setAttribute('aria-label','Название');
  const submit=()=>run(i=>{if(!entry.value.trim())throw Error('Укажите название.');if(!i)previous=entry.value;return 'Создана коллекция «'+entry.value.trim()+'».'});
  entry.onkeydown=e=>{if(e.key==='Enter')submit()};panel.append(entry,button('Создать',submit,'primary'))
 }else if(kind==='file'){
  const pick=node('input');pick.type='file';pick.id='localFile';pick.setAttribute('aria-label','Проверить файл');
  pick.onchange=()=>{
   const f=pick.files[0];if(!f)return;let crc;
   run(async (i,r)=>{
    if(f.size>8388608)throw Error('Лимит 8 МиБ. Выберите файл меньшего размера.');
    if(!i)crc=-1;
    const bytes=new Uint8Array(await f.slice(Math.floor(f.size*i/10),Math.floor(f.size*(i+1)/10)).arrayBuffer());
    if(r!==revision)return;
    for(const v of bytes){crc^=v;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
    return 'CRC32 · '+((crc^-1)>>>0).toString(16).padStart(8,'0')
   })
  };panel.append(pick)
 }else{
  const tile=node('div','←   Смахните карточку   →','tile');tile.tabIndex=0;tile.setAttribute('role','group');
  let p;const decide=yes=>{if($('scene').value!=='progress')run(()=>yes?'Эскиз принят.':'Эскиз отклонён.')};
  tile.onpointerdown=e=>{p=e.clientX;tile.setPointerCapture(e.pointerId)};
  tile.onpointerup=e=>{if(p!=null&&Math.abs(e.clientX-p)>42)decide(e.clientX>p);p=null};
  tile.onpointercancel=()=>p=null;
  tile.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();decide(e.key==='ArrowRight')}};
  const row=node('div','','row');row.append(button('Отклонить',()=>decide(false)),button('Принять',()=>decide(true),'primary'));panel.append(tile,row)
 }
 status('empty')
}
choices('samples',build);$('scene').onchange=()=>{revision++;last=null;status($('scene').value)};
$('caption').oninput=()=>$('title').textContent=$('caption').value;
click('reset',()=>build(demo));
click('spec',()=>txt('Artex-UI.json',JSON.stringify({version:1,demo,scene:$('scene').value,caption:$('caption').value},null,2)));
click('open',()=>$('config').click());
$('config').onchange=guard(async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 if(f.size>2048)throw Error('Слишком большой сценарий');
 const v=JSON.parse(await f.text());
 if(v.version!==1||typeof v.demo!=='string'||!Object.prototype.hasOwnProperty.call(tips,v.demo)||typeof v.caption!=='string'||v.caption.length>70||![...$('scene').options].some(o=>o.value===v.scene))throw Error('Некорректный сценарий Artex');
 $('samples').querySelector('[data-key="'+v.demo+'"]').click();$('caption').value=v.caption;$('caption').oninput();status(v.scene)
});
build(demo);
