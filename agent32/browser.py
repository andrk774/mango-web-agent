import asyncio,time,os,base64,re,shutil,json
from urllib.parse import urlsplit
from cloud_guard import chromium_env
from playwright.async_api import async_playwright,Error as PWError
from devtools93 import Diagnostics
import mosaic93
from net import Problem,address,compact,norm
DEMO='https://demo.mango.example/'
SAMPLE="""<!doctype html><html lang=ru><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Мастерская Mango</title><style>body{background:#eff2ff;color:#1f2945;font:17px system-ui;margin:6vw}main{max-width:700px;background:white;padding:5vw;border-radius:25px;margin:auto}button,input{font:inherit;padding:13px;border-radius:10px;border:1px solid #d2daf1;max-width:90%;margin:4px}button{cursor:pointer;background:#4338ca;color:white}b{color:#5145e4}li{line-height:2}h1{font-size:2em}</style>
<main><b>MANGO / ДЕМО</b><h1>Мастерская Mango</h1><p>Учебная страница для проверки действий агента без отправки данных.</p>
<input id="search" type="search" placeholder="Поиск материалов"><button id="find">Найти</button>
<ul><li>Forma 3D — редактор моделей</li><li>Steel Warden — текстуры</li><li>Mango IDE — расширения</li></ul>
<button onclick="document.querySelector('section').hidden=false">Показать форматы</button>
<p>Пример для наблюдения · <span class="price">980 ₽</span></p>
<section hidden><h2>Экспорт</h2><p>Для 3D-моделей доступны GLB, OBJ и STL.</p></section></main>
<script>document.querySelector('#find').onclick=()=>document.querySelectorAll('li').forEach(l=>l.hidden=!l.textContent.toLowerCase().includes(document.querySelector('#search').value.toLowerCase()));</script></html>"""

# Find in visible page text only. Never search input values, editable regions or frames.
FIND_TEXT=r"""([needle,at])=>{
 const s=getSelection();
 if(!needle){s?.removeAllRanges();return {matches:0,index:-1}}
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 const hits=[];let node,count=0;
 const q=needle.toLowerCase();
 while((node=walker.nextNode()) && ++count<=30000 && hits.length<500){
   const el=node.parentElement;
   if(!el||el.isContentEditable||el.closest('script,style,noscript,textarea,input,select,option,iframe,template,[hidden],[inert],[aria-hidden=true]'))continue;
   const text=node.data.toLowerCase();
   if(!text.includes(q)||!el.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue;
   for(let i=text.indexOf(q);i>=0&&hits.length<500;i=text.indexOf(q,i+q.length)){
     if(i+q.length>node.length)break;
     const range=document.createRange();
     range.setStart(node,i);range.setEnd(node,i+q.length);
     if(range.getClientRects().length)hits.push(range);
   }
 }
 s.removeAllRanges();
 const index=hits.length?(at+hits.length)%hits.length:-1;
 if(index>=0){
   const r=hits[index];
   r.startContainer.parentElement.scrollIntoView({block:'center',behavior:'instant'});
   const rect=r.getBoundingClientRect();
   if(rect.top<0||rect.bottom>innerHeight)scrollBy({top:rect.top-innerHeight/2,behavior:'instant'});
   s.addRange(r);
 }
 return {matches:hits.length,index}
}"""

EXTRACT=r"""o=>{
 const root=document.body.cloneNode(true);
 const remove='script,style,noscript,svg,template,canvas,[hidden],[aria-hidden="true"],form input[type=password]';
 root.querySelectorAll(remove).forEach(el=>el.remove());
 if(o.exclude)root.querySelectorAll(o.exclude).forEach(el=>el.remove());
 const wrap=document.createElement('article');
 if(o.include){
   const nodes=root.querySelectorAll(o.include);if(!nodes.length)return {error:'Не найден элемент по CSS-селектору.'};
   [...nodes].slice(0,100).forEach(el=>wrap.append(el.cloneNode(true)))
 }else wrap.append(...Array.from(root.childNodes));
 let abs=x=>{try{let u=new URL(x,document.baseURI);return u.protocol==='https:'?u.href:''}catch{return ''}};
 const text=el=>(el?.textContent||'').replace(/\s+/g,' ').trim();
 const links=Array.from(wrap.querySelectorAll('a[href]')).slice(0,180).map(a=>({title:text(a).slice(0,180),url:abs(a.getAttribute('href'))}));
 const images=Array.from(wrap.querySelectorAll('img[src]')).slice(0,80).map(a=>({title:a.alt.slice(0,150),url:abs(a.getAttribute('src'))}));
 const video=Array.from(wrap.querySelectorAll('video[src],video source[src]')).slice(0,40).map(v=>abs(v.getAttribute('src')));const frames=Array.from(wrap.querySelectorAll('iframe[src]')).slice(0,30).map(a=>abs(a.getAttribute('src')));
 const meta=name=>(document.querySelector('meta[name="'+name+'"],meta[property="'+name+'"]')?.content||'').slice(0,640);
 const info={title:document.title.slice(0,320),description:meta('description')||meta('og:description'),lang:document.documentElement.lang.slice(0,20),author:meta('author'),published:meta('article:published_time'),heading:text(wrap.querySelector('h1')).slice(0,250),links,images,frames,video};
 info.fields={};
 const read=(e,s)=>text(e.matches(s)?e:e.querySelector(s)).slice(0,900);
 for(const [k,s] of Object.entries(o.columns)) info.fields[k]=read(wrap,s);
 const rows=o.row?Array.from(wrap.querySelectorAll(o.row)).slice(0,200):[];
 info.rows=rows.map(el=>Object.fromEntries(Object.entries(o.columns).map(([k,s])=>[k,read(el,s)])));
 for(const el of wrap.querySelectorAll('*'))for(const a of Array.from(el.attributes))if(!['href','alt','src','class'].includes(a.name))el.removeAttribute(a.name);
 if(o.format==='html')info.html=wrap.innerHTML.slice(0,85000);
 wrap.querySelectorAll('br').forEach(n=>n.replaceWith('\n'));
 for(const el of wrap.querySelectorAll('h1,h2,h3,h4,h5,h6,p,div,li,td,tr,nav,section,footer,article')){
   const tag=el.tagName.toLowerCase();el.prepend('\n'+(/^h\d$/.test(tag)?'#'.repeat(Number(tag[1]))+' ':tag==='li'?'- ':''));
   el.append('\n');
 }
 const tidy=()=>wrap.textContent.split('\n').map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n').slice(0,48000);
 info.text=tidy();
 if(o.format==='markdown'){
   for(const el of wrap.querySelectorAll('a[href]')){let u=abs(el.getAttribute('href'));if(u&&text(el))el.replaceWith('['+text(el)+']('+u+')')}
   info.markdown=tidy()
 }
 return info
}"""
CONTROLS=r"""()=>{
 const out=[];
 for(const el of document.querySelectorAll('a[href],button,input,textarea,select,[role=button]')){
   el.removeAttribute('data-mg-id');
   const r=el.getBoundingClientRect();
   // Keep visible controls usable after scrolling past a long list of links.
   const inView=r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
   if(out.length>=250 || (out.length>=100 && !inView && (out.length>=108 || el.tagName!=='BUTTON' || el.closest('form') ||
      !/^(show more|load more|показать ещё|показать еще|загрузить ещё)$/i.test(el.textContent.trim()))))continue;
   if(el.disabled||r.width<5||r.height<5||getComputedStyle(el).visibility==='hidden')continue;
   const tag=el.tagName.toLowerCase(),type=el.type||'';
   let t=el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.textContent||el.title||el.name||el.value||'';
   t=t.replace(/\s+/g,' ').trim().slice(0,110);
   const detail=[t,el.name,el.id,el.autocomplete,type].join(' ');
   if(/password|secret|token|парол|код подтверж|кредит|карты|card.number|credit|cvc|cvv|otp|pin.code|one.time|cc-|checkout|оплат|купить|order now|sign.in|log.in|удалить|submit order|войти|оформить|send money|заплат|выход|logout/i.test(detail))continue;
   if(el.closest('form')?.querySelector('[type=password],[type=file],[autocomplete^="cc-"]'))continue;
   if(tag==='input'&&!['search','text','button','submit','radio','checkbox'].includes(type))continue;
   if(tag==='a'&&!/^https:/.test(el.href))continue;
   const kind=tag==='textarea'||(tag==='input'&&['search','text'].includes(type))?'fill':tag==='select'?'select':'click';
   if(!t)t=kind==='fill'?'Текстовое поле':'Элемент';
   let id=String(out.length);el.setAttribute('data-mg-id',id);
   const reading=!el.closest('form') && ((tag==='a' && new URL(el.href).origin===location.origin && !el.hasAttribute('download')) ||
    (tag==='button' && (/^(показать|подробнее|читать|раскрыть|ещё|show|details|read more|expand|next)/i.test(t)||el.hasAttribute('aria-expanded'))));
   const target=tag==='a'?el.href:'';
   const search=type==='search'||(tag==='input'&&type==='text'&&/поиск|найти|искать|search|find|query/i.test(detail));
   const inline=tag==='button'&&!el.form;
   out.push({id,kind,reading,target,search,inline,label:t,options:kind==='select'?[...el.options].slice(0,40).map(v=>v.label.slice(0,80)):[],x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)});
 }
 return out
}"""

def verify_content(doc):
    text = " ".join(doc.get("text","").casefold().replace("’","'").split()).lstrip("# ")
    if len(text) < 650 and text.startswith("this page is blocked") and "your organization doesn't allow you to view this site" in text:
        raise Problem("Доступ к странице ограничен в этом браузере. Материалы не получены.")


class Browser:
    def __init__(self,net):
        self.net=net;self.slots=asyncio.Semaphore(3)
        self.engine=None;self.lock=asyncio.Lock();self.public_pool=mosaic93.PublicPool()
    async def start(self):
        async with self.lock:
            if self.engine and self.engine.is_connected():return
            if not hasattr(self,'pw'):self.pw=await async_playwright().start()
            self.engine=await self.pw.chromium.launch(executable_path=os.getenv('CHROME_PATH') or shutil.which('chromium'),headless=True,
                env=chromium_env(),handle_sigint=False,handle_sigterm=False,handle_sighup=False,
                args=['--disable-background-networking','--disable-extensions','--disable-sync','--disable-breakpad','--disable-dev-shm-usage'])
    async def close(self):
        # A process-group shutdown can close the driver before the browser
        # receives its disconnect event. Always release both resources.
        async with self.lock:
            engine, self.engine = self.engine, None
            driver = getattr(self, 'pw', None)
            if driver is not None:
                del self.pw

            async def finish(close):
                try:
                    await close()
                except Exception as err:
                    if 'Connection closed while reading from the driver' not in str(err):
                        raise

            try:
                if engine and engine.is_connected():
                    await finish(engine.close)
            finally:
                if driver is not None:
                    await finish(driver.stop)
    def page(self,cmd,profile):return Tab(self,cmd,profile)
    async def fetch(self,url,c,profile):
        async with self.slots:
            async with self.page(c,profile) as tab:
                await tab.goto(url)
                result=await tab.extract()
                if c.visual:result['shot']=(await tab.snap())['image']
                return result

class Tab:
    def __init__(self,b,cmd,profile):
        self.b=b;self.cmd=cmd;self.profile=profile;self.error='';self.visible=[];self.meta={};self.count=0;self.total=0;self.last=time.time();self.url=''
        self.lock=asyncio.Lock()
    async def __aenter__(self):
        try:return await self.open()
        except BaseException:
            await self.__aexit__()
            raise
    async def open(self):
        await self.b.start()
        self.mobile=self.profile.get('mobile',False)
        self.lang=self.profile.get('lang') or self.cmd.lang
        self.layout = getattr(self.cmd,'layout','') or ('phone' if self.mobile else 'desktop')
        self.mobile = self.layout=='phone'
        options=dict(accept_downloads=False,service_workers='block',locale=self.lang,timezone_id=self.profile.get('zone','UTC'),
            viewport=mosaic93.size(self.layout), is_mobile=self.mobile,has_touch=self.mobile,permissions=[],java_script_enabled=True)
        self.pooled = self.cmd.mode=='browser' and bool(getattr(self.cmd,'container',''))
        if self.pooled:
            # Don't leave a half-open shared page behind if a job is cancelled.
            pending=asyncio.create_task(self.b.public_pool.add(self,options))
            try:await asyncio.shield(pending)
            except asyncio.CancelledError:
                await pending
                raise
            await self.p.set_viewport_size(mosaic93.size(self.layout))
        else:
            pending=asyncio.create_task(self.b.engine.new_context(**options))
            try:self.ctx=await asyncio.shield(pending)
            except asyncio.CancelledError:
                self.ctx=await pending
                raise
            await self.ctx.route('**/*',self.route)
            await self.ctx.route_web_socket('**/*',lambda ws:ws.close())
            self.p=await self.ctx.new_page()
            self.ctx.on('page',lambda page:asyncio.create_task(page.close()) if page!=self.p else None)
        self.diagnostics=Diagnostics(self.p) if self.cmd.mode=='browser' else None
        self.p.set_default_timeout(5500)
        return self
    async def __aexit__(self,*a):
        if hasattr(self,'ctx'):
            if self.pooled:await self.b.public_pool.release(self)
            else:await self.ctx.close()
    async def route(self,route):
        req=route.request;doc=req.resource_type=='document'
        start=time.monotonic()
        tools=getattr(self,'diagnostics',None)
        entry=tools.resource(req) if tools else None
        try:
            if req.url==DEMO and (self.url==DEMO or (doc and self.cmd.mode=='browser')):
                self.url=DEMO
                if entry:
                    entry.update(status=200,size=len(SAMPLE.encode()))
                    tools.scripts=[block.partition('</script>')[0] for block in SAMPLE.split('<script>')[1:]]
                return await route.fulfill(status=200,content_type='text/html; charset=utf-8',body=SAMPLE)
            if req.method not in ('GET','HEAD') or req.resource_type not in ('document','script','stylesheet','image','font','xhr','fetch','manifest'):
                if doc:self.error='Отправка данных на этом сайте требует отдельного браузера.'
                return await route.abort()
            if doc and req.frame!=self.p.main_frame:return await route.abort()
            if doc and urlsplit(req.url).hostname in ('www.reddit.com','reddit.com') and 'js_challenge=' in req.url:
                raise Problem('Reddit запросил проверку браузера. Откройте сайт на своём устройстве.')
            if doc and self.cmd.navigate and hasattr(self,'origin_host') and req.url!=DEMO:
                if urlsplit(address(req.url)).hostname!=self.origin_host:raise Problem('Переход на другой сайт остановлен.')
            if self.count>=100 or self.total>15000000:return await route.abort()
            self.count+=1
            validators={}
            if doc and self.cmd.mode=='fetch' and self.count==1:
                if self.cmd.if_none_match:validators['If-None-Match']=self.cmd.if_none_match
                if self.cmd.if_modified_since:validators['If-Modified-Since']=self.cmd.if_modified_since
            # Modern sites ship application bundles larger than images and documents.
            limit=3500000 if doc else 1700000
            if self.cmd.mode=='browser' and req.resource_type=='script':
                limit=max(0, 15_000_000-self.total)
            args=(req.url,limit,self.lang,validators)
            network=self.b.net.reader if self.cmd.mode=='browser' else self.b.net
            if doc and self.cmd.navigate and hasattr(self,'origin_host'):
                rs=await network.read(*args,origin_host=self.origin_host)
            else:rs=await network.read(*args)
            if entry:
                entry.update(status=rs['status'],size=len(rs['body']))
                tools.record_source(req,rs,self.url)
            if doc and rs['status']==304:
                self.not_modified=True
                self.meta={k:v for k,v in rs['headers'].items() if k in ('etag','last-modified')}
                return await route.fulfill(status=200,content_type='text/html',body='<title>HTTP 304</title><p>HTTP 304</p>')
            if doc and self.cmd.navigate and hasattr(self,'origin_host'):
                if urlsplit(rs['url']).hostname!=self.origin_host:raise Problem('Перенаправление на другой сайт остановлено.')
            if self.total+len(rs['body'])>15_000_000:
                if doc:self.error='Страница превысила лимит загрузки вкладки.'
                return await route.abort()
            self.total+=len(rs['body'])
            if doc:
                self.meta={k:rs['headers'][k] for k in ('etag','last-modified') if k in rs['headers']}
                self.url=rs['url'];self.error=''
                typ=rs['headers'].get('content-type','').lower()
                if not any(s in typ for s in ['html','text/','json','xml']):raise Problem('Укажите веб-страницу вместо файла.')
                if rs['url']!=req.url and 'html' in typ:
                    import html
                    base=('<base href="'+html.escape(self.url,quote=True)+'">').encode()
                    body=rs['body']
                    match=re.search(br'<head\b[^>]*>',body,re.I)
                    offset=match.end() if match else 0
                    rs['body']=body[:offset]+base+body[offset:]
            await route.fulfill(status=rs['status'],headers=rs['headers'],body=rs['body'])
        except (PWError,Problem,ValueError,RuntimeError) as e:
            if entry:
                code=re.search(r' · HTTP (\d{3})$',str(e))
                entry['status']=int(code[1]) if code else 'Ошибка'
            if doc:self.error=str(e) if isinstance(e,Problem) else 'Страница недоступна.'
            try:await route.abort()
            except PWError:pass
        finally:
            if entry:
                if entry['status']=='…':entry['status']='Пропущен'
                entry['ms']=round((time.monotonic()-start)*1000)
    async def goto(self,url):
        self.url=DEMO if url==DEMO else address(url);self.total=0;self.count=0;self.error=''
        try:
            await self.p.goto(self.url,wait_until='domcontentloaded',timeout=25000)
            await self.p.wait_for_timeout(850)
        except PWError:raise Problem(self.error or 'Не удалось открыть страницу за 25 секунд.')
        if self.error:raise Problem(self.error)
        if self.cmd.mode=='browser' and urlsplit(self.url).hostname=='bsky.app':
            # The public client renders its initial feed asynchronously.
            try:await self.p.wait_for_function("()=>document.body?.innerText.trim().length>180",timeout=4600)
            except PWError:pass
        if self.error:raise Problem(self.error)
        self.origin_host=urlsplit(self.url).hostname
    async def extract(self):
        try:
            opts=self.cmd.model_dump(include={'include','exclude','row','columns','format'})
            d=await self.p.evaluate(EXTRACT,opts)
        except PWError:raise Problem('Проверьте CSS-селекторы или доступность страницы.')
        if 'error' in d:raise Problem(d['error'])
        verify_content(d)
        d['url']=self.url;d['headers']=self.meta
        if getattr(self,'not_modified',False):
            d.update(not_modified=True,title='HTTP 304',text='',markdown='',html='')
        for k in ['links','images']:d[k]=[v for v in d[k] if norm(v['url'])]
        d['frames']=[u for u in d['frames'] if norm(u)]
        d['video']=[u for u in d['video'] if norm(u)]
        if not d['text'] and not d['images'] and not d['video'] and not d.get('not_modified'):raise Problem('Сайт не вернул читаемого содержимого.')
        return d
    async def controls(self):
        self.visible=await self.p.evaluate(CONTROLS)
        return self.visible
    async def snap(self,live=False):
        await self.controls()
        shot=await self.p.screenshot(type='jpeg',quality=59 if live else 72,timeout=9500,animations='allow' if live else 'disabled')
        return {'url':self.url,'title':await self.p.title(),'image':base64.b64encode(shot).decode(),'controls':[{k:v for k,v in c.items() if k not in ('target','inline','search')} for c in self.visible],'viewport':self.p.viewport_size}
    async def pointer(self, event):
        """Use CSS pixels of the current remote viewport. A drag is atomic under the tab lock."""
        w,h=(self.p.viewport_size[k] for k in ('width','height'))
        def point(x,y):
            return min(w-1,int(x*w)),min(h-1,int(y*h))
        if event.page!=self.url:
            raise Problem('Страница изменилась. Дождитесь нового кадра.')
        x,y=point(event.x,event.y)
        mouse=self.p.mouse
        self.last=time.time()
        if event.op=='find':
            return await self.p.evaluate(FIND_TEXT,[event.value,event.match])
        if event.op=='inspect':
            if not self.diagnostics:raise Problem('Диагностика доступна только для обычной вкладки.')
            return await self.diagnostics.snapshot(self.p,x,y,event.scope,event.defaults,event.scripts)
        if event.op=='move':
            await mouse.move(x,y)
            return {}
        if event.op=='wheel':
            await mouse.move(x,y)
            await mouse.wheel(event.dx,event.dy)
            return {}
        if event.op=='navigate':
            dest=DEMO if event.destination==DEMO else address(event.destination)
            if urlsplit(dest).hostname in ('web.telegram.org','accounts.google.com','mail.google.com','photos.google.com','drive.google.com'):
                raise Problem('Для личного входа откройте сайт в отдельной вкладке устройства.')
            await self.goto(dest)
            return {}
        if event.op in ('reload','forward','back'):
            self.count=self.total=0
            fn={'reload':self.p.reload,'forward':self.p.go_forward,'back':self.p.go_back}[event.op]
            self.error=''
            await fn(wait_until='domcontentloaded',timeout=20000)
            return {}
        if event.op=='selection':
            return {'text':await self.p.evaluate("()=>String(window.getSelection()||'').slice(0,12000)")}
        # Avoid click-through on overlays, subframes, credentials and excluded controls.
        def target(cx,cy):
            return self.p.evaluate("""([x,y])=>{
                const e=document.elementFromPoint(x,y);
                if(!e||e.closest('iframe,object,embed,[contenteditable]:not([contenteditable=false]),[inert],[aria-disabled=true]'))return null;
                const control=e.closest('a[href],button,input,textarea,select,[role=button]');
                if(!control)return {id:'',text:''};
                if(!control.hasAttribute('data-mg-id') || control.disabled ||
                    control.closest('form')?.querySelector('input[type=password],input[type=file],[autocomplete^="cc-"]'))return null;
                return {id:control.getAttribute('data-mg-id'),text:control.type==='search'?control.value.slice(0,200):''};
            }""",[cx,cy])
        await self.controls()
        hit=await target(x,y)
        if hit is None:
            raise Problem('Элемент недоступен в режиме просмотра.')
        control=next((i for i in self.visible if i['id']==hit['id']),None)
        if event.op=='link':
            if not control or not control.get('target'):
                raise Problem('Нажмите на ссылку, чтобы открыть её в новой вкладке.')
            return {'link':address(control['target'])}
        if event.op=='drag':
            if event.end_x is None or event.end_y is None:
                raise Problem('Не хватает координат конца жеста.')
            ex,ey=point(event.end_x,event.end_y)
            if await target(ex,ey) is None or (control and control['kind']!='click'):
                raise Problem('Здесь нельзя перетаскивать элементы.')
            await mouse.move(x,y)
            await mouse.down()
            try:
                await mouse.move(ex,ey,steps=10)
            finally:
                await mouse.up()
            return {}
        if control and control['kind'] in ('fill','select'):
            return {'field':control,'text':hit['text']}
        if event.op=='field':
            raise Problem('Поле переместилось. Нажмите на него заново.')
        if event.op=='double' and control:
            return {}
        await mouse.click(x,y,click_count=2 if event.op=='double' else 1)
        return {'record':control['label']} if control else {}


    async def act(self,op,id='',value=''):
        self.last=time.time()
        if op in ('down','up'):await self.p.mouse.wheel(0,570 if op=='down' else -570)
        elif op=='back':await self.p.go_back(wait_until='domcontentloaded',timeout=20000)
        elif op=='snapshot':pass
        else:
            item=next((x for x in self.visible if x['id']==id),None)
            if not item or op!=item['kind']:raise Problem('Обновите снимок и выберите доступный элемент.')
            el=self.p.locator('[data-mg-id="'+id+'"]').first
            if op=='fill':
                if re.search(r'\d{6}|@|password|парол|token|api.key|secret',value,re.I):raise Problem('Только обычные поисковые фразы, без личных данных.')
                if not await el.evaluate("e=>['text','search','textarea'].includes(e.type) && !e.closest('form')?.querySelector('input[type=password]')"):raise Problem('Поле недоступно.')
                await el.fill(value)
            elif op=='select':await el.select_option(label=value)
            elif op=='click':await el.click(timeout=10000)
        await self.p.wait_for_timeout(600)
        if self.error:raise Problem(self.error)
    async def instruction(self,instruction,ai,use_ai):
        text=instruction.strip()
        options=await self.controls()
        wanted='fill' if re.match(r'^(введ|заполн|напечат|набери|fill|type)',text,re.I) else 'click'
        if re.fullmatch('вниз|вверх|scroll down|scroll up',text,re.I):
            return ('down' if text.lower() in ['вниз','scroll down'] else 'up','','')
        quoted=re.findall(r'["«“]([^"»”]+)["»”]',text)
        label=quoted[0] if quoted else re.sub(r'^(?:нажми(?:те)?|кликни|перейди|открой|click|open)\s+(?:(?:на|кнопку|ссылку)\s+)*','',text,flags=re.I).strip()
        val=''
        if wanted=='fill':
            val=quoted[-1] if quoted else re.sub(r'^\S+\s+','',text)
            if len(quoted)<2:label=''
        candidates=[o for o in options if o['kind']==wanted]
        for matching in [lambda s:s==label.lower(),lambda s:label.lower() in s]:
            matched=[c for c in candidates if matching(c['label'].lower())]
            if len(matched)==1:return (wanted,matched[0]['id'],val)
        if use_ai and candidates:
            ids='\n'.join(x['id']+' '+x['label'] for x in candidates[:55])
            ans=await ai.ask('Команда пользователя: '+text+'. Выбери номер только одного подходящего элемента из списка. Ответь только числом. Если не найден, ответь -1.',ids,12)
            opt=next((x for x in candidates if x['id']==ans.strip()),None)
            if opt:return (wanted,opt['id'],val)
        raise Problem('Не найден однозначный элемент. Укажите его название в кавычках или выберите вручную.')

