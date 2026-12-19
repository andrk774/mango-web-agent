import {icon} from './icons.js';
export function organizer({$,make,call,go,page,active,toast,shortButton,reset,canSwitch}){
  let data,markId,switching=false;
  async function change(action,value){
    data=await call('spaces',{action,value});draw();
  }
  function current(){
    return data.spaces.find(p=>p.id===data.active);
  }
  async function select(action,value){
    if(switching)return;
    $('profile').value=data.active;
    if(action==='select'&&value===data.active){page('browser');return;}
    if(!canSwitch())throw Error('Дождитесь ответа Artex или остановите генерацию.');
    if(!page('browser'))return;
    switching=true;$('profile').disabled=true;
    try{
      await change(action,value);
      const state=await call('init');
      $('markForm').reset();$('markForm').hidden=true;$('markSearch').value='';
      reset(state);draw();toast('Профиль «'+current().name+'»');
    }finally{switching=false;$('profile').disabled=false;}
  }
  function updateStar(){
    document.querySelector('#urlform [data-act=star]').classList.toggle('lit',!!data?.marks.some(m=>m.url===active()?.url));
  }
  function draw(){
    $('profile').replaceChildren();$('profiles').replaceChildren();
    $('spaceTitle').textContent=current().name;
    for(const p of data.spaces){
      $('profile').add(new Option(p.name,p.id,false,p.id===data.active));
      const btn=make('button',p.id===data.active?'chosen':'');
      const emblem=make('span','emblem');
      emblem.append(icon(({work:'file',dev:'code',creative:'spark'})[p.id]||'user'));
      btn.append(emblem,p.name);btn.onclick=()=>select('select',p.id);
      $('profiles').append(btn);
    }
    $('idle').value=String(data.minutes);
    $('addons').replaceChildren();
    data.extensions.forEach((ext,i)=>{
      const item=make('div','item row wrap'),desc=make('div');
      desc.append(make('strong','',ext.name),make('p','',ext.error||[ext.version,ext.enabled?'Включено':'Выключено'].join(' · ')));
      const btn=make('button','outline',ext.enabled?'Выключить':'Включить');
      btn.onclick=()=>change(ext.enabled?'disable':'enable',i);
      const forget=shortButton('Отключить и убрать из списка','trash',()=>change('forget',i));
      item.append(desc,btn,forget);$('addons').append(item);
    });
    $('favorites').replaceChildren();
    for(const m of data.marks.slice(0,5)){
      const btn=shortButton(m.url,'star',()=>go('new',m.url));
      btn.append(make('span','ellipsis',m.title));$('favorites').append(btn);
    }
    $('favorites').hidden=!data.marks.length;
    $('folders').replaceChildren(...[...new Set(data.marks.map(m=>m.folder))].map(f=>new Option(f,f)));
    groups();updateStar();
  }
  function groups(){
    const q=$('markSearch').value.toLowerCase().trim();
    const folders=new Map();
    for(const m of data.marks){
      if(![m.title,m.url,m.folder].join(' ').toLowerCase().includes(q))continue;
      if(!folders.has(m.folder))folders.set(m.folder,[]);
      folders.get(m.folder).push(m);
    }
    const list=$('groups');list.replaceChildren();
    if(!folders.size)list.append(make('p','',q?'Совпадений нет':'Нажмите звезду в строке адреса, чтобы сохранить первую ссылку.'));
    for(const [name,items] of folders){
      const section=make('details');section.open=true;
      section.append(make('summary','',name+' · '+items.length));
      for(const m of items){
        const row=make('div','card'),desc=make('div');
        desc.append(make('h3','ellipsis',m.title),make('p','ellipsis',(m.owner?'':'Все профили · ')+m.url));
        row.append(shortButton('Открыть','arrow',()=>go('new',m.url)),desc,
          shortButton('Изменить','edit',()=>edit(m)),
          shortButton('Удалить','trash',()=>{if(confirm('Удалить закладку «'+m.title+'»?'))change('remove',m.id);}));
        desc.onclick=()=>go('new',m.url);section.append(row);
      }
      list.append(section);
    }
  }
  function edit(m){
    if(!page('bookmarks'))return;
    markId=m?.id;
    $('markTitle').value=m?.title||'';
    $('markLink').value=m?.url||'';
    $('folder').value=m?.folder||'';
    $('share').checked=m?.owner===null;
    $('markForm').hidden=false;$('markTitle').focus();$('markTitle').select();
    $('bookmarks').scrollTop=0;
  }
  async function stats(){
    const info=await call('memory');
    $('usage').textContent=info.mb+' МиБ · загружено '+info.loaded+' из '+info.total;
  }
  $('idle').onchange=()=>change('idle',Number($('idle').value));
  $('markSearch').oninput=groups;
  $('cancelMark').onclick=()=>$('markForm').hidden=true;
  $('markForm').onsubmit=async e=>{
    e.preventDefault();
    const m={id:markId,title:$('markTitle').value,url:$('markLink').value,folder:$('folder').value,shared:$('share').checked};
    await change('bookmark',m);
    $('markSearch').value='';groups();$('markForm').hidden=true;toast('Закладка сохранена');
  };
  $('profile').onchange=()=>select('select',$('profile').value);
  $('profileForm').onsubmit=async e=>{
    e.preventDefault();
    const name=$('profileName').value;
    if(e.submitter?.value==='rename')await change('rename',name);
    else await select('create',name);
    $('profileName').value='';
  };
  return {
    init(value){data=value;draw();},
    expected(){return {profile:data.active,id:active().id,url:active().url};},
    updateStar,
    async act(action,value){
      switch(action){
        case 'spaces':if(page('spaces'))await stats();break;
        case 'profile':{
          const p=data.spaces.find(s=>s.name.toLowerCase().replaceAll('ё','е')===value);
          if(!p)throw Error('Такого профиля нет');
          return select('select',p.id);
        }
        case 'install':return change('install');
        case 'sleep':{
          const count=await call('sleep');await stats();
          toast('Выгружено вкладок — '+count);break;
        }
        case 'bookmarks':$('markForm').hidden=true;page('bookmarks');break;
        case 'addMark':edit(null);break;
        case 'star':{
          const t=active();
          edit(data.marks.find(m=>m.url===t.url)||(t.url?{title:t.title,url:t.url}:null));break;
        }
      }
    }
  };
}
