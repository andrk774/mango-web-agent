'use strict';
const sites = {
  youtube:'https://www.youtube.com/', telegram:'https://web.telegram.org/a/',
  photos:'https://photos.google.com/', github:'https://github.com/'
};
function webURL(value) {
  if (typeof value !== 'string' || value.length>8192 || /[\x00-\x1f]/.test(value)) return '';
  try {
    const u=new URL(value);
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : '';
  } catch { return ''; }
}
function address(input) {
  const v=String(input).trim();
  if (!v || v.length>4096) throw Error('Введите адрес или запрос до 4096 символов');
  if (/^https?:/i.test(v)) {
    const url=webURL(v);
    if (!url) throw Error('Проверьте адрес страницы');
    return url;
  }
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?([/?#]|$)/i.test(v)) return address('http://'+v);
  if (/^[\p{L}\p{N}.-]+\.[\p{L}\p{N}-]+(:\d+)?([/?#]|$)/u.test(v)) return address('https://'+v);
  if (/^[a-z][\w+.-]*:/i.test(v)) throw Error('Можно открыть только сайты HTTP и HTTPS');
  return 'https://www.google.com/search?q='+encodeURIComponent(v);
}
const aliases={youtube:'youtube','ютуб':'youtube','ютюб':'youtube','ютубе':'youtube','телеграм':'telegram','телеграмм':'telegram',telegram:'telegram','google фото':'photos','гугл фото':'photos','фото':'photos',github:'github','гитхаб':'github'};
function command(input) {
  const v=String(input).trim().replace(/[.!?]+$/,'').toLowerCase().replace(/ё/g,'е');
  if (/^(новая вкладка|открой (новую )?вкладку)$/.test(v)) return ['new'];
  if (/^закр(ой|ыть) (текущую )?вкладку$/.test(v)) return ['close'];
  if (/^(открой )?следующ(ая|ую) вкладк[ау]$/.test(v)) return ['next'];
  if (/^(открой )?предыдущ(ая|ую) вкладк[ау]$/.test(v)) return ['prev'];
  if(/^(?:открой )?закладки$/.test(v))return ['bookmarks'];
  if(/^(?:добавь в закладки|сохрани закладку)$/.test(v))return ['star'];
  if(v==='освободи память')return ['sleep'];
  if(v==='восстанови вкладку')return ['restore'];
  const workspace=v.match(/^(?:открой |переключи )?профиль (.+)$/);
  if(workspace)return ['profile',workspace[1]];
  const num=v.match(/^(?:открой |перейди на )?вкладк[ау] (?:номер )?(\d+|один|два|три|четыре|пять|шесть|семь|восемь|девять|десять)$/);
  if(num) return ['index', Number(num[1])||'ноль один два три четыре пять шесть семь восемь девять десять'.split(' ').indexOf(num[1])];
  if(/^(обнови|перезагрузи)( страницу| вкладку)?$/.test(v)) return ['reload'];
  if(/^(назад|вперед)$/.test(v)) return [v==='назад'?'back':'forward'];
  if(/^(сохрани страницу|добавь на полку|сохрани на полку)$/.test(v)) return ['clip'];
  if(/^(открой )?(полка|полку|база знаний|базу знаний)$/.test(v)) return ['shelf'];
  if(/^(открой )?(терминал|редактор|браузер)$/.test(v)) return [v.endsWith('терминал')?'terminal':v.endsWith('редактор')?'editor':'browser'];
  const find=v.match(/^найди (?:на полке|в базе) (.+)$/);
  if(find) return ['find',find[1]];
  const site=v.match(/^(?:открой|открыть|перейди на) (.+)$/);
  if(site){
    const s=site[1];
    if(Object.hasOwn(aliases,s))return ['open',sites[aliases[s]]];
    if(s.includes('.')||/^https?:\/\//.test(s)) return ['open',String(input).trim().replace(/^(открой|открыть|перейди на) /i,'')];
  }
  if(/^найди (?:в интернете|в сети) .+/.test(v))return ['open',v.replace(/^найди (в интернете|в сети) /,'')];
  return null;
}
function rank(notes,query='') {
  const words=query.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
  return notes.filter(n=>!n.deleted).map(n=>{
    const title=n.title.toLowerCase(), hay=(n.text+' '+n.url).toLowerCase();
    const score=words.reduce((s,w)=>s+(title.includes(w)?3:0)+(hay.includes(w)?1:0),0);
    return {n,score};
  }).filter(x=>!words.length||x.score).sort((a,b)=>b.score-a.score||b.n.time-a.n.time).map(x=>x.n);
}
function digest(raw){
  const lines=String(raw).slice(0,40000).split(/\n+|(?<=[.!?])\s+/).filter(s=>s.length>35);
  const words=s=>s.toLowerCase().match(/[\p{L}]{5,}/gu)||[];
  const freq=new Map();
  for(const w of lines.flatMap(words))freq.set(w,(freq.get(w)||0)+1);
  const chosen=[...new Set(lines)].map((s,i)=>({s,i,score:words(s).reduce((a,w)=>a+freq.get(w),0)/Math.sqrt(s.length)}))
    .sort((a,b)=>b.score-a.score).slice(0,4).sort((a,b)=>a.i-b.i);
  return chosen.map(x=>'• '+x.s.slice(0,450)).join('\n\n')||raw.slice(0,750);
}
function hotkey(input) {
  if(input.repeat||input.isAutoRepeat)return;
  const code=input.code||'';
  const key=(/^Key[A-Z]$|^Digit[0-9]$/.test(code)?code.at(-1):input.key||'').toLowerCase();
  const shift=input.shift||input.shiftKey,alt=input.alt||input.altKey;
  if((input.control||input.ctrlKey)&&!alt){
    if(key==='tab')return shift?'prev':'next';
    if(key==='t')return shift?'restore':'new';
    if(shift&&key==='b')return 'bookmarks';
    if(!shift)return ({l:'address',w:'close',r:'reload',s:'save',d:'clip','1':'1','2':'2','3':'3','4':'4','5':'5','6':'6','7':'7','8':'8','9':'9'})[key];
  }else if(alt)return ({arrowleft:'back',arrowright:'forward'})[key];
  else if(key==='f5')return 'reload';
}
module.exports={hotkey,sites,webURL,address,command,rank,digest};
