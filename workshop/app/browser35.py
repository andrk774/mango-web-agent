"""Render a static, isolated copy of the selected page. No project JS runs."""
import shutil,sys,difflib,re
from urllib.parse import quote,unquote,urlsplit
from project import atomic,sha,check,redact
SIZES=[(390,844),(768,1024),(1440,900)]
BASE="http://localhost/"
CSP="default-src 'none'; style-src 'self' 'unsafe-inline'; form-action 'none'; frame-src 'none'; base-uri 'none'; object-src 'none'"
class Stopped(ValueError):pass
def alive(stop):
    if stop.is_set():raise Stopped('Остановлено')
def capture(project,t,bodies,dry,stop,progress,authorize,step_state):
    try:from playwright.sync_api import sync_playwright,Error
    except ImportError:raise ValueError('Для кадров установите локальный Playwright и браузер Chromium или Edge.')
    entry=t['route']
    url=BASE+quote(entry)
    check(not re.search(r'(?i)shadowrootmode|<frameset|<applet',bodies[entry]),'Непроверяемая область. Кадр не сохранён.')
    shots={};candidates={};targets=[];problems=[]
    def local(r):
        path=unquote(urlsplit(r.request.url).path[1:])
        if not r.request.url.startswith(BASE) or path not in bodies or (path!=entry and not path.lower().endswith('.css')):return r.abort()
        return r.fulfill(body=bodies[path].encode(),content_type=('text/html' if path==entry else 'text/css')+';charset=utf-8',headers={'Content-Security-Policy':CSP,'Cache-Control':'no-store','X-DNS-Prefetch-Control':'off'})
    with sync_playwright() as pw:
        options={'headless':True,'args':['--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--disable-extensions','--no-first-run']}
        exe=shutil.which('chromium') or shutil.which('google-chrome')
        if exe:options['executable_path']=exe
        elif sys.platform=='win32':options['channel']='msedge'
        try:browser=pw.chromium.launch(**options)
        except Error:raise ValueError('Нет доступного локального Chromium или Edge')
        try:
            for size_index,(w,h) in enumerate(SIZES):
                alive(stop)
                ctx=browser.new_context(viewport={'width':w,'height':h},service_workers='block',offline=True,accept_downloads=False)
                try:
                    ctx.route('**/*',local)
                    page=ctx.new_page();page.set_default_timeout(3500)
                    page.goto(url,wait_until='load',timeout=6000)
                    check(page.url==url and page.locator('body').count()==1,'Изменился адрес страницы')
                    page.evaluate("""() => {
                        document.addEventListener('click',e=>{if(e.target.closest('a,button[type=submit]'))e.preventDefault()},true)
                        document.addEventListener('submit',e=>e.preventDefault(),true)
                        const style=document.createElement('style')
                        style.textContent='*{animation:none!important;transition:none!important;background-image:none!important}*::before,*::after{content:none!important}input,textarea,select,[contenteditable],canvas,svg,img,object,iframe,video{visibility:hidden!important}input:not([type=password]):not([type=hidden]),textarea{visibility:visible!important;color:transparent!important;-webkit-text-fill-color:transparent!important}'
                        document.head.append(style)
                    }""")
                    check(not page.evaluate("""()=>Array.from(document.querySelectorAll('*')).some(e=>e.shadowRoot||e.matches('portal,fencedframe,applet,frame,template[shadowrootmode]'))"""),'Вложенная область не поддаётся проверке. Кадр заблокирован.')
                    options=page.evaluate("""() => Array.from(document.querySelectorAll('button,[role=button],a[href],input,textarea')).filter(e=>!e.closest('[data-private],[data-sensitive],[autocomplete=one-time-code],[autocomplete^=cc-]')&&e.offsetWidth&&e.type!=='password'&&e.type!=='file').slice(0,50).map(e=>({
                        role:e.getAttribute('role')||(e.matches('a')?'link':e.matches('button')?'button':e.type==='checkbox'?'checkbox':'textbox'),
                        name:(e.getAttribute('aria-label')||e.labels?.[0]?.innerText||e.innerText||e.placeholder||'').trim().slice(0,120)
                    }))""")
                    found=[];used=set()
                    for c in options:
                        role,name=c['role'],c['name']
                        if not name or re.search(r'(?i)passw|secret|парол|otp|token|cvv|bearer|authorization|@|(?:[0-9][ -]?){4}',name) or role not in ('button','link','textbox','checkbox') or redact(name)!=name or (role,name) in used:continue
                        used.add((role,name))
                        group=page.get_by_role(role,name=name,exact=True)
                        count=group.count()
                        for j in range(min(50,count)):
                            if len(found)>=50:break
                            node=group.nth(j)
                            if not node.is_visible() or not node.is_enabled():continue
                            identity=(role,name,j+1 if count>1 else 0)
                            if identity not in candidates:
                                candidates[identity]=dict(role=role,name=name,number=len(candidates)+1,**({'which':j+1} if count>1 else {}))
                            found.append((node,candidates[identity]))
                    for i,step in enumerate(t['steps']):
                        pos=size_index*len(t['steps'])+i
                        alive(stop);step_state(pos,'current')
                        loc=page.get_by_role(step['role'],name=step['name'],exact=True)
                        if 'which' in step:loc=loc.nth(step['which']-1)
                        if page.url!=url or loc.count()!=1 or not loc.is_visible() or not loc.is_enabled():
                            problems.append(f'{w} px · шаг {i+1} · '+('несколько совпадений, выберите номер' if loc.count()>1 else 'цель недоступна, выберите другую'))
                            for node,option in found:
                                if option['role']==step['role']:
                                    rating=difflib.SequenceMatcher(None,option['name'].casefold(),step['name'].casefold()).ratio()
                                    option['rank']=max(option.get('rank',0),round(100*rating))
                                    option['replace']=i
                            step_state(pos,'failed')
                            break
                        check(loc.evaluate("""e=>!e.matches('input:is([type=password],[type=file],[type=hidden]),[autocomplete*=password],[autocomplete^=cc-],[autocomplete=one-time-code]')"""),'Защищённое поле')
                        sig=sha(loc.evaluate('e=>e.outerHTML').encode())
                        targets.append([w,i,sig])
                        if dry:loc.evaluate("e=>{window.mango=window.mango||[]; window.mango.push(e)}")
                        else:
                            check(t.get('targets',[])[len(targets)-1:len(targets)]==targets[-1:],'Цель изменилась. Повторите подсветку.')
                            authorize(w,i,step,sig);alive(stop)
                            check(page.url==url and loc.count()==1 and loc.is_visible() and loc.is_enabled() and sig==sha(loc.evaluate('e=>e.outerHTML').encode()),'Цель изменилась')
                            if step['op']=='fill':loc.fill(step['value'])
                            else:loc.click(timeout=1800)
                            if step.get('expected'):
                                check(page.get_by_text(step['expected'],exact=True).first.is_visible(),'Не появился ожидаемый текст · шаг '+str(i+1))
                        check(page.url==url,'Адрес изменился')
                        step_state(pos,'done');progress(f'{w} px · шаг {i+1}')
                    if dry:
                        for node,option in found:node.evaluate("""(e,n)=>{
                            const r=e.getBoundingClientRect(),b=document.createElement('span')
                            const color=(window.mango||[]).includes(e)?'#b8470f':'#006457'
                            e.style.setProperty('outline','3px solid '+color,'important')
                            b.textContent=String(n)
                            b.style.cssText='position:fixed!important;z-index:2147483647!important;font:bold 13px sans-serif!important;color:white!important;padding:3px 5px!important;border-radius:5px!important;pointer-events:none!important'
                            b.style.backgroundColor=color;b.style.left=Math.max(0,r.left-10)+'px';b.style.top=Math.max(0,r.top-12)+'px'
                            document.body.append(b)
                        }""",option['number'])
                    page.evaluate(r"""() => {
                        const risk=/парол|secret|password|bearer|authorization|token|api.key|ключ|код\s*(?:подтверждения|[:=]|\d)|otp|pin\b|cvv|cvc|@|(?:\d[ -]?){4,}/i
                        for(const e of document.querySelectorAll('input,textarea,select,[contenteditable],img,canvas,svg,iframe,object,embed,video,audio,math,picture')){
                            e.style.setProperty('opacity','0','important')
                            e.style.setProperty('visibility','hidden','important')
                        }
                        const extra=document.createElement('style');
                        extra.textContent='html body *::before,html body *::after,html body *::marker {content:none!important}*{text-shadow:none!important}';
                        document.head.append(extra);
                        for(const section of document.querySelectorAll('input,select,textarea,[aria-secret],[data-private],[data-sensitive],[autocomplete],[role=textbox],[contenteditable]')){
                            section.style.setProperty('opacity','0','important')
                        }
                        const it=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
                        const hide=[];while(it.nextNode()) {
                            const n=it.currentNode,p=n.parentElement
                            if(!p||p.matches('style,script'))continue
                            const block=p.closest('p,pre,td,li,label,section,div,article')||p
                            if(risk.test(n.nodeValue)||risk.test(block.innerText)||risk.test(block.innerText?.replace(/\s/g,'')))hide.push(n)
                        }
                        for(const n of hide)n.nodeValue='••••••'
                    }""")
                    offset=page.evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)')
                    alive(stop)
                    check(page.url==url and page.evaluate("""()=>[...document.querySelectorAll('iframe,object,svg,canvas,audio,video,math,picture,embed,select,textarea,input,[contenteditable],[data-private],[data-sensitive]')].every(e=>getComputedStyle(e).opacity==='0')"""),'Не подтверждена маскировка. Кадр заблокирован.')
                    b=page.screenshot(animations='disabled',mask=[page.locator('input,textarea,select,[contenteditable],img,canvas,video,svg,iframe,object')],mask_color='#667880')
                    digest=sha(b);atomic(project.internal('frames/'+digest+'.png'),b)
                    shots[str(w)]=dict(height=h,hash=digest,overflow=offset)
                    progress(f'{w} × {h} · кадр')
                finally:ctx.close()
        except Error:raise ValueError('Страница не прошла проверку. Проверьте видимость цели и локальную разметку.')
        finally:browser.close()
    return dict(shots=shots,targets=targets,options=sorted(candidates.values(),key=lambda c:-c.get('rank',-1)),problems=problems)

