'use strict';
window.center383Controller=window.MangoCenter383.mount($('center383'),{
 mobile:false,
 mesh:host=>window.MangoMesh383.mount(host,payload=>hub('mesh',payload)),
 open(key,value){
   switch(key){
     case 'mail': return show('inbox');
     case 'guard': return document.querySelector('#tabs [data-protect]').click();
     case 'motion': return openMotion374();
     case 'video': return openMotion374('',true);
     case 'forma': return openForma375();
     case 'desk': return show('desk378');
     case 'factory': return MangoFactory.openPage();
     case 'business':case 'team':case 'automation':case 'offline':
       return show(key);
     case 'draft':
       if($('query').value&&!confirm('Заменить текст текущего задания?'))return;
       $('query').value=value;
       $('query').dispatchEvent(new Event('input'));
       show('team');$('query').focus();return;
     default: throw Error('Неизвестный раздел.');
   }
 }
});
