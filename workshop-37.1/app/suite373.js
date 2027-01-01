/* Workstation and WebView use the same offline parsers. No capture, packet payloads or remote requests. */
(()=>{
'use strict';
const MB=1024*1024;
const error=msg=>{throw Error(msg)};
const readable=v=>new Date(v).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'medium'});
function summary(){
 const stats={packets:0,bytes:0,protocols:{TCP:0,UDP:0,ICMP:0,other:0},first:null,last:null,retries:0};
 return {stats,add(time,size,protocol,retry=false){
   if(!Number.isSafeInteger(size)||size<1||size>16*MB||++stats.packets>350000)error('Проверьте размер пакетов. Предел 350 000 строк.');
   stats.bytes+=size;stats.protocols[Object.hasOwn(stats.protocols,protocol)?protocol:'other']++;
   if(retry)stats.retries++;
   if(time>0&&Number.isFinite(time)&&time<8640000000000000){
    stats.first=Math.min(stats.first??Infinity,time);stats.last=Math.max(stats.last??0,time)
   }
 },finish(){if(!stats.packets)error('Нет пакетов в записи');return stats}}
}
function parseCapture(buffer){
 if(!buffer.byteLength||buffer.byteLength>32*MB)error('Выберите запись до 32 МиБ');
 const view=new DataView(buffer),len=view.byteLength,result=summary();
 const valid=x=>{if(!x)error('Неполная или неподдерживаемая запись PCAP')};
 valid(len>=24);
 let little=true;
 const u16=i=>view.getUint16(i,little),u32=i=>view.getUint32(i,little);
 function protocol(off,n,link){
   const end=off+n;
   if(link===1){
     if(n<14)return;
     let type=view.getUint16(off+12);off+=14;
     for(let j=0;j<2&&(type===0x8100||type===0x88a8);j++){
       if(off+4>end)return;type=view.getUint16(off+2);off+=4
     }
     if(type!==0x0800&&type!==0x86dd)return
   }else if(link===113)off+=16;
   else if(link===276)off+=20;
   else if(![101,228,229].includes(link))return;
   if(off>=end)return;
   const v=view.getUint8(off)>>4;
   const proto=v===4&&off+20<=end?view.getUint8(off+9):v===6&&off+40<=end?view.getUint8(off+6):0;
   return ({6:'TCP',17:'UDP',1:'ICMP',58:'ICMP'})[proto]
 }
 const magic=view.getUint32(0);
 if(magic===0x0a0d0d0a){
   let interfaces=[];
   for(let p=0;p<len;){
     valid(p+12<=len);
     if(view.getUint32(p)===magic){
       const bom=view.getUint32(p+8);valid([0x1a2b3c4d,0x4d3c2b1a].includes(bom));little=bom===0x4d3c2b1a;interfaces=[]
     }
     const kind=u32(p),size=u32(p+4),next=p+size;
     valid(size>=12&&size%4===0&&next<=len&&u32(next-4)===size);
     if(kind===magic)valid(size>=28);
     if(kind===1){
       valid(size>=20&&interfaces.length<4096);
       let unit=.001,offset=0;
       for(let q=p+16;q+4<=next-4;){
         const type=u16(q),n=u16(q+2);if(!type)break;
         valid(q+4+n<=next-4);
         if(type===9&&n===1){const r=view.getUint8(q+4);unit=1000/(r>127?2**(r-128):10**r)}
         if(type===14&&n===8)offset=Number(view.getBigInt64(q+4,little))*1000;
         q+=4+Math.ceil(n/4)*4
       }
       interfaces.push({link:u16(p+8),unit,offset})
     }
     if(kind===6){
       valid(size>=32);
       const it=interfaces[u32(p+8)],cap=u32(p+20),bytes=u32(p+24);
       valid(it&&cap<=size-32&&cap<=bytes);
       result.add((u32(p+12)*4294967296+u32(p+16))*it.unit+it.offset,bytes,protocol(p+28,cap,it.link))
     }
     p=next
   }
 }else{
   valid([0xa1b2c3d4,0xd4c3b2a1,0xa1b23c4d,0x4d3cb2a1].includes(magic));
   little=magic===0xd4c3b2a1||magic===0x4d3cb2a1;
   const div=magic===0xa1b23c4d||magic===0x4d3cb2a1?1e6:1000;
   const link=u32(20)&65535;
   for(let p=24;p<len;){
     valid(p+16<=len);
     const cap=u32(p+8),bytes=u32(p+12);
     valid(cap<=bytes&&p+16+cap<=len);
     result.add(u32(p)*1000+u32(p+4)/div,bytes,protocol(p+16,cap,link));
     p+=16+cap
   }
 }
 return result.finish()
}
function parseCsv(raw){
 if(raw.length>8*MB)error('Выберите CSV до 8 МиБ');
 const lines=raw.trim().split(/\r?\n/),header=lines.shift(),sep=header.includes('\t')?'\t':header.includes(';')?';':',';
 function row(line){
   const values=[];let buf='',quote=false;
   for(let i=0;i<line.length;i++){
     const c=line[i];
     if(c==='"'){
       if(quote&&line[i+1]==='"'){buf+=c;i++}else quote=!quote
     }else if(c===sep&&!quote){values.push(buf.trim());buf=''}else buf+=c
   }
   if(quote)error('Незакрытая кавычка в CSV');
   values.push(buf.trim());return values
 }
 const keys=row(header.toLowerCase()),index=(...names)=>keys.findIndex(k=>names.includes(k));
 const size=index('frame.len','length','длина'),proto=index('_ws.col.protocol','protocol','протокол','ip.proto'),stamp=index('frame.time_epoch'),retry=index('tcp.analysis.retransmission');
 if(size<0||proto<0)error('В CSV нужны поля frame.len и _ws.col.Protocol или Length и Protocol.');
 const result=summary();
 for(const line of lines){
   if(!line.trim())continue;
   const data=row(line);
   if(data.length!==keys.length)error('Число полей CSV отличается от заголовка.');
   const p=data[proto].toUpperCase();
   result.add(Number(data[stamp])*1000,Number(data[size]),({'6':'TCP','17':'UDP','1':'ICMP','58':'ICMP',ICMPV6:'ICMP'})[p]||p,/^(1|true)$/i.test(data[retry]))
 }
 const s=result.finish();if(retry<0)delete s.retries;
 return s
}
function element(tag,text,cls){
 const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e
}
function action(label,fn){
 const b=element('button',label,'mx-action');b.type='button';b.onclick=fn;return b
}
function save(name,data){
 const text=JSON.stringify(data,null,2);
 if(window.mangoSaveFile)return window.mangoSaveFile(name,text,'application/json');
 const a=element('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function network(el,mobile,namespace){
 const box=element('div',null,'mx-grid');
 const status=element('div',null,'mx-card'),files=element('div',null,'mx-card');
 box.append(status,files);el.append(box);
 const cards=element('div',null,'mx-numbers'),ack=element('p'),log=element('div',null,'mx-log');
 status.append(element('h2','Доставка Mango'),cards,ack,log);
 if(!mobile){
   status.append(action('Открыть почту',()=>show('inbox')));
   if(state37.windows)status.append(action('Остров поверх окон',async e=>{
     try{await hub('island373');notice('Для закрытия панели дважды нажмите на неё. Для перемещения потяните мышью.')}
     catch(ex){notice(ex.message,true)}
   }))
 }
 const input=element('input');input.type='file';input.accept='.pcap,.pcapng,.csv,.tsv,.cap';
 input.setAttribute('aria-label','Загрузить запись трафика');
 const out=element('div',null,'mx-summary');out.setAttribute('role','status');
 const preview=action('Показать пример',()=>{clear();render(parseCsv('frame.len,_ws.col.Protocol,tcp.analysis.retransmission\n64,TCP,\n288,UDP,\n64,TCP,1'),true)});
 const exportBtn=action('Скачать отчёт',async()=>{
   if(stats)try{await save('Mango-network.json',{...stats,example,overlap:overlap().length})}catch(e){out.textContent=e.message}
 });
 let stats=null,example=false,ticket=0,report={};
 exportBtn.disabled=true;
 files.append(element('h2','Анализ записи'),element('p','Откройте локальный PCAP, PCAPNG или CSV из Wireshark. В отчёте останутся только время, объём и счётчики.'),input,out,preview,exportBtn);
 const help=element('details');
 help.append(element('summary','Какие поля CSV нужны'),element('p','Length и Protocol или frame.len и _ws.col.Protocol. Для сопоставления по времени добавьте frame.time_epoch, для подсчёта повторов — tcp.analysis.retransmission. Предел CSV 8 МиБ, записи 32 МиБ. Зашифрованное содержимое не читается.'));
 files.append(help);
 const hints=element('p');
 const overlap=()=>!stats?.first?[]:(report.recent||[]).filter(r=>[r.at,r.ack].some(t=>Date.parse(t)>=stats.first-999&&Date.parse(t)<=stats.last+999));
 const correlate=()=>{hints.textContent=stats?.first?'События в интервале (±1 с) у '+overlap().length+' из последних '+(report.recent?.length||0)+' писем. Совпадение по времени не доказывает доставку.':'Без абсолютного времени сопоставление с почтой недоступно.'};
 function render(v,demo=false){
   stats=v;example=demo;exportBtn.disabled=false;
   out.replaceChildren(element('b',(demo?'Пример · ':'')+v.packets+' пак. · '+v.bytes.toLocaleString('ru')+' Б'));
   if(v.first)out.append(element('p',readable(v.first)+' — '+readable(v.last)));
   for(const [name,n] of Object.entries(v.protocols)){
     if(!n)continue;
     const line=element('div',null,'mx-line'),bar=element('progress');
     bar.max=v.packets;bar.value=n;
     line.append(element('span',name==='other'?'Другие':name),bar,element('b',n));out.append(line)
   }
   if(v.retries!=null)out.append(element('p','Повторов TCP по меткам CSV · '+v.retries));
   correlate();out.append(hints)
 }
 const sessionKey='mango373:summary:'+namespace;
 try{const cached=JSON.parse(sessionStorage.getItem(sessionKey));if(cached)render(cached)}catch{}
 function clear(){ticket++;stats=null;exportBtn.disabled=true;input.value='';out.replaceChildren();try{sessionStorage.removeItem(sessionKey)}catch{}}
 input.onchange=async()=>{
   const file=input.files[0];if(!file)return;
   const pending=++ticket;stats=null;exportBtn.disabled=true;out.textContent='Читаем запись…';
   try{sessionStorage.removeItem(sessionKey)}catch{}
   try{
     const csv=/\.(csv|tsv)$/i.test(file.name);
     if(file.size>(csv?8:32)*MB)error('Слишком большой файл');
     const v=csv?parseCsv(await file.text()):parseCapture(await file.arrayBuffer());
     if(pending!==ticket)return;
     render(v);try{sessionStorage.setItem(sessionKey,JSON.stringify(v))}catch{}
   }catch(e){if(pending===ticket)out.textContent=e.message}
 };
 function update(){
   report=mobile?window.mangoDelivery373?.()||{}:state37.delivery;
   const online=mobile?report.online:state37.devices.filter(d=>d.rights.mail&&d.last<16).length;
   cards.replaceChildren(...[[online,'На связи'],[report.queued,'В очереди'],[report.delivered,'Доставлено']].map(([v,t])=>{
     const n=element('div');n.append(element('b',v??'—'),element('small',t));return n
   }));
   ack.textContent=report.last?'Последнее подтверждение · '+readable(report.last):report.delivered?'Время подтверждения не записано':'Подтверждений пока нет';
   log.replaceChildren(...(report.recent||[]).slice(0,5).map(m=>element('p',(m.ack?'✓ Доставлено':m.delivered||m.state==='sent'?'✓ Доставлено · отправлено':'◷ В очереди')+' · '+(m.ack||m.at?readable(m.ack||m.at):'Время неизвестно'))));
   if(report.queued)log.prepend(element('p',online?'Оставьте оба приложения открытыми до подтверждения.':'Проверьте общую сеть, Mango ID и право «Почта».'));
   if(stats)correlate()
 }
 update();return {clear,update}
}
function mount(root,platform,ns){
 const mobile=platform==='mobile';
 root.classList.add('mx-suite');root.replaceChildren();
 const hero=element('div',null,'mx-header'),title=element('h1','Инструменты');
 hero.append(element('span','MANGO   /   38.1.1 r3'),title);
 if(!mobile)hero.append(action('Forma 3D Pro',()=>openForma375()),action('Студия анимации',()=>openMotion374()));
 const tabs=element('div',null,'mx-tabs');tabs.setAttribute('aria-label','Инструменты Mango');
 const panels={},buttons={};
 const modes={geo:'GeoRank',prices:'Прайсы',player:'Плеер',network:'Диагностика',care:'Фото',cache:'Очистка'};
 root.append(hero,tabs);
 let player,net,timer,releasePhoto;
 for(const [id,label] of Object.entries(modes)){
   const panel=element('div',null,'mx-pane'),b=action(label,()=>open(id));
   b.dataset.tool=id;b.setAttribute('aria-pressed','false');panel.hidden=true;
   tabs.append(b);root.append(panel);panels[id]=panel;buttons[id]=b
 }
 function open(mode){
   if(!panels[mode])return;
   for(const id of Object.keys(panels)){
     panels[id].hidden=id!==mode;buttons[id].setAttribute('aria-pressed',String(id===mode))
   }
   const p=panels[mode];
   if(!p.firstChild){
     if(mode==='network'){
       net=network(p,mobile,ns);
       if(mobile)timer=setInterval(()=>{if(!document.hidden&&!p.hidden)net.update()},3500)
     }
     if(mode==='player')player=window.mountPlayer373(p);
     if(mode==='geo'||mode==='prices')window.mountMarket373(p,mode,ns);
     if(mode==="care")releasePhoto=window.mountCare373(p);
     if(mode==='cache')cache(p)
   }
   net?.update()
 }
 function cache(p){
   const box=element('div',null,'mx-card'),result=element('p');result.setAttribute('role','status');
   box.append(element('h2','Очистка временных данных'),element('p','Выберите, что освободить на этом устройстве. Профиль, письма, черновики, CRM, история цитирования и файлы останутся на месте.'));
   const rows=[];
   function add(text,clear){
     const l=element('label',null,'mx-choice'),c=element('input');c.type='checkbox';
     l.append(c,element('span',text));box.append(l);rows.push({c,text,clear})
   }
   add('Сводка и файл диагностики',()=>{
     if(net)net.clear();else sessionStorage.removeItem('mango373:summary:'+ns)
   });
   add('Очередь плеера, обложки и тексты в памяти',()=>{player?.destroy();player=null;panels.player.replaceChildren()});
   add('Временные данные фоторедактора',()=>{releasePhoto?.();releasePhoto=null;panels.care.replaceChildren()});
   if(mobile&&window.mangoCache373)add('Кэш страниц Mango Почты',()=>window.mangoCache373());
   const btn=action('Очистить выбранное',async()=>{
     const selected=rows.filter(r=>r.c.checked);
     if(!selected.length){result.textContent='Сначала выберите данные.';return}
     if(!confirm('Сбросить выбранные данные? Несохранённые правки в выбранных разделах будут потеряны.\n'+selected.map(r=>r.text).join('\n')))return;
     btn.disabled=true;
     try{for(const r of selected){await r.clear();r.c.checked=false}result.textContent='Готово. Очищено разделов · '+selected.length}
     catch(e){result.textContent='Очистка прервана. '+e.message}
     finally{btn.disabled=false}
   });
   box.append(btn,result);
   if(!mobile)box.append(element('p','Данные открытого сайта можно выбрать отдельно в расширении Mango для Chrome или Edge. Инструкция находится в папке tools/site-data373 в поставке Windows.'));
   p.append(box)
 }
 open('geo');
 return {open,update:()=>net?.update(),destroy(){releasePhoto?.();player?.destroy();clearInterval(timer);root.replaceChildren()}}
}
window.mountSuite373=mount;
window.mangoTrace373={parseCsv,parseCapture};
if(!document.getElementById('strip373'))return;
let active=null,busy=false,locked=false,opened=false,next='',pending=0,failed=false;
const strip=document.getElementById('strip373');
function sync(s){
 if(locked)return;
 const online=s.devices.filter(d=>d.rights.mail&&d.last<16).length;
 const d=s.delivery;
 strip.hidden=false;strip.classList.toggle('mx-live',online>0);
 strip.textContent=(online?'На связи · '+online:'На устройстве')+'   /   Очередь '+d.queued+'   /   '+(d.last?'✓ '+new Date(d.last).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'}):'Диагностика');
 strip.title='Открыть диагностику и историю подтверждений доставки';
 active?.update();
 if(opened&&!busy&&!active)navigate('suite')
}
async function navigate(page){
 opened=page==='suite';
 if(!opened||locked||!state37||busy)return;
 if(active){if(next)active.open(next);next='';return}
 busy=true;
 const root=document.getElementById('suite');
 try{
   const request=d=>hub('store373',{request:d});
   const store=await request({action:'load'});
   if(locked)return;
   let writes=Promise.resolve();
   const alert=element('div',null,'mx-write');alert.setAttribute('role','status');
   function failure(reason){
     failed=true;alert.replaceChildren(element('span','Изменения остались в окне. '+reason.message),
     action('Скачать правки',()=>save('Mango-edits.json',store.items)),
     action('Повторить',async()=>{
       try{
         const fresh=await request({action:'load'});
         if(fresh.rev!==store.rev)error('Данные изменились. Сохраните копию правок перед перезагрузкой.');
         failed=false;
         for(const [k,v] of Object.entries(store.items))window.mangoStore373.setItem(k,v)
       }catch(e){failure(e)}
     }))
   }
   window.mangoStore373={
     getItem:k=>store.items[k]??null,
     setItem(k,value){
       if(locked||failed||typeof value!=='string'||value.length>6*MB)error('Хранилище недоступно');
       store.items[k]=value;pending++;alert.textContent='Сохраняем на ПК…';
       writes=writes.then(async()=>{
         if(locked||failed)return;
         const out=await request({action:'save',key:k,value,rev:store.rev});
         store.rev=out.rev
       }).catch(failure).finally(()=>{pending--;if(!failed&&!pending)alert.textContent=''})
     }
   };
   active=mount(root,'desktop','desktop');root.prepend(alert);
   if(next)active.open(next);next=''
 }catch(e){
   root.replaceChildren(element('p','Не удалось открыть инструменты. '+e.message),action('Повторить',()=>navigate('suite')));
   opened=false
 }finally{busy=false}
}
window.desktop373={sync,navigate,lock(){locked=true;active?.destroy();strip.hidden=true}};
strip.onclick=()=>{next='network';show('suite')};
window.addEventListener('beforeunload',e=>{if(pending||failed){e.preventDefault();e.returnValue=true}});
})();
