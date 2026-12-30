"""Tools for a live, public Playwright tab. Observation never drives the user's page."""
import asyncio
import hashlib
import json
import re
from contextlib import suppress
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi.responses import Response
from playwright.async_api import Error as BrowserError
from pydantic import BaseModel, ConfigDict, Field

from net import Problem
from browser import verify_content
import archive33
import webcheck33

READER = (Path(__file__).parent / 'vendor/readability/Readability.js').read_text(encoding='utf-8')
SCHEDULES = {'quarter':'*/15 * * * *', 'hour':'0 * * * *', 'six':'0 */6 * * *', 'day':'0 9 * * *'}


class Request(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    page: str = Field(min_length=1, max_length=4096)
    action: Literal['read', 'archive', 'audit', 'preview', 'watch']
    scenario: str = Field(default='', max_length=2000)
    selector: str = Field(default='', max_length=180)
    mode: Literal['text', 'prices'] = 'text'
    period: Literal['quarter','hour','six','day'] = 'hour'
    revision: str = Field(default='', max_length=64)


# A fresh, inert document keeps custom element callbacks and downloads out of
# Readability. Neither page markup nor form values are included in the response.
_READER_JS = r"""() => {
  if (!document.body || document.getElementsByTagName('*').length>45000) return {limit:true};
  const copy=document.implementation.createHTMLDocument('');
  copy.title=document.title;
  const base=copy.createElement('base'); base.href=document.baseURI;copy.head.append(base);
  const body=copy.importNode(document.body,true);
  body.querySelectorAll('script,style,link,form,input,select,textarea,button,iframe,object,embed,template,svg,canvas,noscript,[hidden],[inert],[aria-hidden="true" i],[contenteditable],[data-private],[role=textbox],[role=searchbox]').forEach(e=>e.remove());
  copy.body.replaceWith(body);
  for (const m of document.head?.querySelectorAll('meta[name="author"],meta[property="article:published_time"]')||[])
    copy.head.append(copy.importNode(m,true));
  const flat=node=>{
    node.querySelectorAll('p,br,li,blockquote,pre,h1,h2,h3,h4,h5,h6,div,td,section,article').forEach(e=>e.after('\n'));
    return node.textContent.split(/\n+/).map(t=>t.replace(/\s+/gu,' ').trim()).filter(Boolean).join('\n\n');
  };
  const fallback=()=>flat((copy.querySelector('article, main, [role=main]')||body).cloneNode(true));
  let article;
  try { article=new Readability(copy.cloneNode(true),{charThreshold:120,maxElemsToParse:45000,serializer:flat}).parse(); } catch {}
  const text=article?.content?.trim()||fallback();
  const safe=s=>String(s||'').replace(/\s+/gu,' ').trim().slice(0,300);
  return {title:safe(article?.title||copy.title),author:safe(article?.byline),
          text:text.slice(0,120000),partial:text.length>120000,reader:!!article?.content};
}"""
_WATCH_JS = r"""selector => {
  const scope=document.body;
  if(!scope)return {missing:true};
  let roots;
  try {roots=selector?[...document.querySelectorAll(selector)]:[scope]} catch{return {invalid:true}}
  if(!roots.length)return {missing:true};
  if(roots.length>80)return {limit:true};
  const seen=new Set(), lines=[];
  const skip='script,style,noscript,template,svg,textarea,input,select,option,iframe,canvas,[contenteditable],[hidden],[aria-hidden="true" i],[inert],[data-private],[role=textbox],[role=searchbox]';
  let count=0,total=0,prev=null;
  for(const root of roots){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let n;
    while(n=walker.nextNode()){
      if(++count>30000)return {limit:true};
      if(seen.has(n))continue;
      seen.add(n);
      const el=n.parentElement;
      if(!el || el.closest(skip) || !el.checkVisibility({visibilityProperty:true,opacityProperty:true})) continue;
      const s=n.data.replace(/\s+/gu,' ').trim();
      if(!s)continue;
      total+=s.length+1;
      if(total>48000)return {limit:true};
      const section=el.closest('p,h1,h2,h3,h4,h5,h6,div,li,td,tr,section,header,footer,article,main')||root;
      if(section===prev)lines[lines.length-1]+=' '+s;else lines.push(s);
      prev=section;
    }
    prev=null;
  }
  return {text:lines.join('\n')};
}"""


async def _isolated(page, expression):
    """Evaluate only our own code in Chromium's isolated world."""
    session = await page.context.new_cdp_session(page)
    try:
        before = (await session.send('Page.getFrameTree'))['frameTree']['frame']
        context = await session.send('Page.createIsolatedWorld', {'frameId':before['id']})
        reply = await session.send('Runtime.evaluate', {
            'expression':expression, 'contextId':context['executionContextId'],
            'returnByValue':True, 'timeout':4500,
        })
        after = (await session.send('Page.getFrameTree'))['frameTree']['frame']
        if any(before[k]!=after[k] for k in ('url','loaderId')):
            raise Problem('Страница изменилась. Откройте инструмент ещё раз.')
        value = reply.get('result',{}).get('value')
        if not isinstance(value,dict):
            raise Problem('Не удалось прочитать страницу. Дождитесь загрузки и повторите.')
        if value.get('limit'):
            raise Problem('Слишком большой документ. Для наблюдения выберите один блок.')
        return value
    finally:
        with suppress(BrowserError):
            await session.detach()


async def read(page):
    script = '(()=>{\n'+READER+'\nreturn ('+_READER_JS+')();})()'
    result = await asyncio.wait_for(_isolated(page,script),8)
    if not result.get('text'):
        raise Problem('На странице нет доступного текста.')
    verify_content(result)
    return result


# Keep the displayed denomination. No currency conversion or provider calls.
_AMOUNT = r'(?:\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d{1,12})(?:[.,]\d{1,2})?'
_CURRENCY = r'(?:₽|€|\$|£|₸|₴|руб(?:лей|ля|ль|\.)?|р\.|RUB|USD|EUR|KZT|BYN|UAH|GBP)'
_PRICE = re.compile(r'(?<![\w.,])(?:'+_CURRENCY+r'\s*'+_AMOUNT+'|'+_AMOUNT+r'\s*'+_CURRENCY+r')(?!\w)', re.I)


def _price_key(value):
    """Exact denomination and minor units. Keep ambiguous symbols such as $ distinct."""
    if not _PRICE.fullmatch(value):
        return value
    amount = re.search(_AMOUNT,value)
    if not amount:
        return value
    code=(value[:amount.start()]+value[amount.end():]).strip().upper()
    if code.startswith('РУБ') or code=='Р.':
        code='RUB'
    code={'₽':'RUB','€':'EUR','£':'GBP','₸':'KZT','₴':'UAH'}.get(code,code)
    parts=re.split(r'[.,](?=\d{1,2}$)',amount.group())
    major=re.sub(r'\D','',parts[0]).lstrip('0') or '0'
    minor=parts[1].ljust(2,'0') if len(parts)>1 else '00'
    return code,major,minor


def align_prices(old, current):
    """Remove formatting-only differences from the comparison, preserving displayed values."""
    before=old.splitlines()
    after=current.splitlines()
    if len(before)!=len(after):
        return old
    return '\n'.join(b if a!=b and _price_key(a)==_price_key(b) else a
                     for a,b in zip(before,after))


async def observe(page, selector, mode):
    result = await asyncio.wait_for(_isolated(page,'('+_WATCH_JS+')('+json.dumps(selector)+')'),7)
    if result.get('invalid'):
        raise Problem('Проверьте CSS-селектор. Пример — .price')
    if not result.get('text'):
        raise Problem('Подходящий текст не найден. Проверьте выбранный блок.')
    verify_content(result)
    text = result['text']
    if mode=='prices':
        found = [re.sub(r'\s+', ' ', m.group()) for line in text.splitlines() for m in _PRICE.finditer(line)]
        if not found:
            raise Problem('Цена с валютой не найдена. Выберите блок с суммой и валютой или режим «Текст».')
        if len(found)>100:
            raise Problem('Слишком много цен. Уточните CSS-селектор.')
        text='\n'.join(found)
    return text


async def collect(browser, cmd, spec):
    """Scheduled checks get fresh, disposable browser contexts and no AI calls."""
    url=cmd.urls[0]
    cmd=cmd.model_copy(update={'mode':'browser','container':'','profile':''})
    profile={'zone':spec.get('display_zone','UTC')}
    async with browser.slots:
        async with browser.page(cmd,profile) as tab:
            await tab.goto(url)
            def changed_url():
                # Tab.url tracks network requests, but pushState/replaceState
                # can change the product URL without a new document request.
                return (tab.url!=url or tab.p.url.partition('#')[0]!=url.partition('#')[0])
            if changed_url():
                raise Problem('Переадресация. Откройте конечный адрес и создайте новое наблюдение.')
            text=await observe(tab.p,cmd.include,spec['mode'])
            if changed_url():
                raise Problem('Адрес изменился во время проверки.')
    title=cmd.name or url
    return {'docs':[dict(url=url,text=text,title=title,description='',index=0)],
            'sources':[dict(url=url,title=title,summary=text[:230])],
            'rows':[],'warnings':[]}


def changed_excerpt(left, right, pos):
    """Put the actual edit up front even on a long, mostly identical line."""
    a = left[pos] if pos < len(left) else ''
    b = right[pos] if pos < len(right) else ''
    offset = next((i for i,(x,y) in enumerate(zip(a,b)) if x != y), min(len(a),len(b)))
    def clip(line):
        lo,hi=max(0,offset-160),offset+280
        return ('…' if lo else '')+repr(line[lo:hi])+('…' if len(line)>hi else '')
    return (f'Первое изменение в строке {pos+1}, символ {offset+1}. Фрагмент.\n'
            f'− Было {clip(a)}\n+ Стало {clip(b)}')


def remember(previous, body, changes, timestamp):
    history=previous.get('history',[])
    if changes:
        history=[{'at':timestamp,'diff':changes[:2500],'short':len(changes)>2500}]+history[:11]
    return {'baseline':body,'history':history,'checked':timestamp}


async def handle(body, tab, current, create):
    page=tab.p
    def check():
        if not current() or tab.url!=body.page or page.is_closed():
            raise Problem('Вкладка закрыта или адрес изменился. Откройте страницу заново.')
    check()
    try:
        if body.action=='archive':
            data=await archive33.snapshot(page)
            check()
            return Response(content=data, media_type='text/html', headers={
                'Content-Disposition':'attachment; filename="Mango-Page.html"'})
        if body.action=='read':
            result=await read(page)
        elif body.action=='audit':
            result=await webcheck33.audit(page,body.scenario)
        else:
            text=await observe(page,body.selector,body.mode)
            revision=hashlib.sha256(json.dumps([body.page,body.mode,body.selector,text]).encode()).hexdigest()
            if body.action=='watch':
                check()
                if body.revision!=revision:
                    raise Problem('Данные изменились. Повторите предпросмотр.')
                return create(body,text,urlsplit(body.page).hostname)
            result={'preview':text[:1600],'partial':len(text)>1600,'revision':revision}
    except ValueError as exc:
        raise Problem(str(exc)) from exc
    except asyncio.TimeoutError as exc:
        raise Problem('Чтение заняло слишком много времени.') from exc
    check()
    return result
