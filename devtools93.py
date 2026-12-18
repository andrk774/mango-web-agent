"""Bounded, read-only diagnostics for a public Mango tab. No logs on disk."""
from collections import deque
import re
from urllib.parse import urlsplit

# Fixed DOM operation. No expressions or selectors from the client.
ELEMENT = r"""([x,y]) => {
  let node=document.elementFromPoint(x,y) || document.body;
  if(!node)return null;
  const name=e=>{
    const safe=s=>/^[\w-]{1,40}$/.test(s)?s:'';
    const id=safe(e.id);
    return e.localName.slice(0,48)+(id?'#'+id:'')+
      Array.from(e.classList).slice(0,3).map(safe).filter(Boolean).map(v=>'.'+v).join('');
  };
  const parents=[];
  for(let p=node.parentElement;p&&parents.length<10;p=p.parentElement)parents.unshift(name(p));
  const box=node.getBoundingClientRect(), style=getComputedStyle(node);
  const keys=['display','position','width','height','box-sizing','margin','padding','border',
    'border-radius','gap','flex','align-items','justify-content','font-family','font-size',
    'font-weight','line-height','color','background-color','opacity','overflow','z-index'];
  const props=Object.fromEntries(keys.map(k=>[k,style.getPropertyValue(k).slice(0,140)]));
  const children=[];
  for(const child of Array.from(node.children).slice(0,60)){
    if(child.getClientRects().length)children.push(name(child));
    if(children.length===16)break;
  }
  return {name:name(node),parents,children,props,
    rect:[box.left,box.top,box.width,box.height].map(Math.round),
    viewport:[innerWidth,innerHeight],page:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
    load: Math.round(performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd||0)};
}"""

ERRORS = re.compile(r'\b(TypeError|SyntaxError|ReferenceError|RangeError|URIError|DOMException|Error)\b')


class Diagnostics:
    def __init__(self, page):
        self.scripts=[]
        self.network=deque(maxlen=100)
        self.console=deque(maxlen=60)
        page.on('console', self.console_event)
        page.on('pageerror',lambda err: self.error('exception',str(err),None))

    def error(self,kind,text,line):
        # Messages can contain form inputs, URLs or provider data. Return categories only.
        match=ERRORS.search(text[:256])
        category=match[0] if match else {
            'warning':'Предупреждение страницы', 'error':'Ошибка страницы',
            'exception':'Необработанное исключение','assert':'Проверка не пройдена'
        }.get(kind,'Сообщение страницы')
        self.console.append(dict(level=kind,category=category,line=line))

    def console_event(self,msg):
        if msg.type in ('warning','error','assert'):
            self.error(msg.type,msg.text,(msg.location.get('lineNumber',-1)+1) or None)

    def resource(self,req):
        host=urlsplit(req.url).hostname or ''
        row=dict(kind=req.resource_type,host=host[:140],status='…',size=None,ms=None)
        self.network.append(row)
        return row

    def record_source(self,req,response,main_url):
        if req.resource_type=='document':
            self.scripts.clear()
        elif (req.resource_type=='script' and len(self.scripts)<3
                and 'javascript' in response['headers'].get('content-type','').lower()
                and urlsplit(response['url']).netloc==urlsplit(main_url).netloc
                and not urlsplit(response['url']).query):
            source=public_script(response['body'])
            if source and source not in self.scripts:self.scripts.append(source)

    async def snapshot(self,page,x,y,scope,defaults,scripts):
        if scope=='overview':
            counts=await page.evaluate(OVERVIEW)
            # Keep only numbers and known keys, even on an untrusted page.
            if not isinstance(counts,dict):
                return dict(unavailable=True)
            keys=('links','buttons','fields','images','headings','noAlt','noName','small','checked','width','overflow','limited')
            return dict(overview={k:v if type(v:=counts.get(k)) is int and 0<=v<=100000 else 0 for k in keys})
        if scope in ('page','element'):
            data=await page.evaluate(MARKUP,dict(x=x,y=y,scope=scope,defaults=defaults))
            if not data or not data.get('html'):
                return dict(unavailable=True)
            return dict(source=data['html'],truncated=data['truncated'],scripts=self.scripts[:] if scripts else [])
        return dict(element=await page.evaluate(ELEMENT,[x,y]),network=list(self.network),
                    console=list(self.console))

# Serialize visible structure, never innerHTML, live form content, links, events
# or page state. Only small, non-textual defaults can be included on request.
MARKUP = r"""({x,y,scope,defaults})=>{
 const origin=scope==='page'?document.body:document.elementFromPoint(x,y);
 if(!origin||origin.closest('iframe,object,embed,[contenteditable],form:has(input[type="password"])'))return null;
 const allowed=new Set('main section article aside header nav footer div span p pre code small strong em b i h1 h2 h3 h4 h5 h6 ul ol li table thead tbody th tr td label button figure figcaption blockquote'.split(' '));
 const skip='script,style,noscript,template,iframe,embed,object,svg,canvas,[hidden],[aria-hidden="true"],[contenteditable],form:has(input[type="password"]),textarea,select';
 const props=['display','padding','gap','color','background-color','font-size','font-weight','border-radius','text-align','justify-content','align-items','flex-direction','line-height'];
 const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 let budget=60000,left=300,truncated=false;
 function visit(e,d,prev){
   if(d>14||left--<=0||budget<600){truncated=true;return ''}
   if(e.matches(skip)||!e.getClientRects().length)return '';
   const css=getComputedStyle(e);
   if(css.visibility!=='visible'||css.opacity==='0')return '';
   const spaces='  '.repeat(d);
   if(e.localName==='input'){
     if(e.type==='hidden')return '';
     if(defaults&&['checkbox','radio'].includes(e.type))return spaces+'<input disabled type="'+e.type+'"'+(e.defaultChecked?' checked':'')+'>';
     if(defaults&&e.type==='range'&&/^[0-9]{1,3}$/.test(e.defaultValue))return spaces+'<input disabled type="range" value="'+e.defaultValue+'">';
     return spaces+'<input disabled>';
   }
   const tag=allowed.has(e.localName)?e.localName:(e.localName==='body'?'main':'div');
   const rules=[];
   for(const k of props){
     const v=css.getPropertyValue(k);
     if(!v||v.length>52||!/^[a-z0-9.,%() -]+$/i.test(v)||['normal','0px','rgba(0, 0, 0, 0)','start','row'].includes(v))continue;
     if(prev&&['color','font-size','font-weight','text-align','line-height'].includes(k)&&prev.getPropertyValue(k)===v)continue;
     if(k==='display'&&['inline','block'].includes(v))continue;
     rules.push(k+': '+v);
   }
   const attrs=rules.length?' style="'+escape(rules.join('; '))+'"':'';
   budget-=attrs.length+spaces.length*2+34;
   const items=[];
   for(const c of e.childNodes){
     if(left<=0||budget<600){truncated=true;break}
     if(c.nodeType===1){const html=visit(c,d+1,css);if(html)items.push(html)}
     if(c.nodeType===3&&c.textContent.trim()){
       const raw=c.textContent.trim().replace(/\s+/g,' ').slice(0,180);
       const value=escape(raw.replace(/\S+@\S+|https?:\/\/\S+|[a-zA-Z0-9_-]{24,}|\d{6,}/g,'…'));
       items.push(spaces+'  '+value);budget-=value.length+spaces.length+2;left--;
     }
   }
   if(e.localName==='img')items.push(spaces+'  [Изображение]');
   return spaces+'<'+tag+attrs+'>'+ (items.length?'\n'+items.join('\n')+'\n'+spaces:'')+'</'+tag+'>';
 }
 const html=visit(origin,0,null);
 return {html,truncated};
}"""

# Plain source from small, public, same-origin JavaScript assets only.
# Never collect inline hydration data or JavaScript runtime values.
def public_script(raw):
    if not 0 < len(raw) <= 20000:
        return ''
    source=raw.decode('utf-8','replace').strip()
    if re.search(r'(?i)token|password|credential|authorization|\bcookie|localstorage|sessionstorage|secret|api[_-]?key|bearer |private[_-]?key|[a-z0-9_-]{40,}|\x00',source):
        return ''
    return source

# Current page only. No text, link destinations, screenshots or form data leave the page.
OVERVIEW = r'''()=>{
 const root=document.documentElement;
 const out={links:0,buttons:0,fields:0,images:0,headings:0,noAlt:0,noName:0,small:0,checked:0,
    width:root.clientWidth,overflow:Math.max(0,root.scrollWidth-root.clientWidth),limited:0};
 const nodes=document.querySelectorAll('a[href],button,[role=button],input:not([type=hidden]),select,textarea,img,h1,h2,h3,h4,h5,h6');
 out.limited=Number(nodes.length>3000);
 for(let i=0;i<Math.min(nodes.length,3000);i++){
   const el=nodes[i],r=el.getBoundingClientRect();
   if(!r.width||!r.height||getComputedStyle(el).visibility!=='visible'||el.closest('[hidden],[inert],[aria-hidden=true]'))continue;
   out.checked++;
   if(el.matches('img')){
     out.images++;
     if(!el.hasAttribute('alt'))out.noAlt++;
   }else if(el.matches('h1,h2,h3,h4,h5,h6'))out.headings++;
   else{
     if(el.matches('button,[role=button],input[type=button],input[type=submit],input[type=reset]'))out.buttons++;
     else if(el.matches('a'))out.links++;
     else out.fields++;
     if(r.width<24||r.height<24)out.small++;
     if(!el.matches('[aria-label],[aria-labelledby],[title],[alt],input[type=submit],input[type=reset]')&&
       !el.labels?.length&&!el.querySelector('img[alt],svg title')&&
       !(el.matches('button,a,[role=button]')&&el.textContent.trim()))out.noName++;
   }
 }
 return out;
}'''
