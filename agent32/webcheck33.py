"""Read-only checks on the open Chromium tab. No clicks, navigation or remote requests."""
import asyncio
from collections import Counter
from contextlib import suppress

from playwright.async_api import Error as PlaywrightError


_KINDS = {"текст": "text", "кнопка": "buttons", "ссылка": "links",
          "поле": "fields", "заголовок": "headings"}


def _parse(scenario):
    if (not isinstance(scenario, str) or len(scenario) > 2000 or '\x00' in scenario
            or any(0xd800 <= ord(c) <= 0xdfff for c in scenario)):
        raise ValueError("Введите до 12 проверок по 160 символов.")
    result = []
    for raw in scenario.splitlines():
        label = raw.strip()
        if not label:
            continue
        if len(label) > 160 or len(result) >= 12:
            raise ValueError("Введите до 12 проверок по 160 символов.")
        prefix, separator, needle = label.partition(':')
        if not separator:
            prefix, needle = 'Текст', label
        kind = _KINDS.get(prefix.strip().lower())
        if not kind or not needle.strip():
            raise ValueError("Укажите текст или подпись после «Текст», «Кнопка», «Поле», "
                             "«Заголовок» или «Ссылка» и двоеточия.")
        result.append((label, kind, needle.strip()))
    return result


# Run in a separate JavaScript world so that page scripts cannot see the
# scenario via patched DOM functions. Only counters and matches are returned.
# Skip input values, editable text, frames and hidden elements. All matches
# are literal. No selectors, expressions or regular expressions from users.
_CHECK = r"""function (steps) {
 const doc = document, root = doc.documentElement;
 if (!root || !doc.body) return null;
 let partial = false, budget = 180000, nodes = 0;
 const clean = s => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
 function cut(s) {
   if (!s) return '';
   if (s.length > 1024) partial = true;
   return clean(s.slice(0,1024));
 }
 const skip = 'script,style,noscript,template,iframe,object,embed,canvas,[hidden],[inert],[aria-hidden="true"]';
 const privateText = 'textarea,select,option,input,[contenteditable],[role="textbox"],[role="combobox"],[role="searchbox"]';
 const visible = el => el.checkVisibility({visibilityProperty:true, opacityProperty:true}) &&
                       el.getClientRects().length && el.getBoundingClientRect().width > 0 &&
                       el.getBoundingClientRect().height > 0;
 const found = {buttons:[],links:[],fields:[],headings:[],images:[]};
 const snippets = new Map(), text = [];
 const labels = new Set();
 const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
 const range = doc.createRange();
 const append = (e, part) => {
   const before = snippets.get(e) || '';
   // Preserve one extra character for cut() to flag truncated names.
   if (before.length <= 1024) snippets.set(e,(before ? before+' '+part : part).slice(0,1025));
 };
 function describeParents(el, part) {
   for (let i=0; el && i<32; i++,el=el.parentElement) {
     if (labels.has(el) || el.id || el.tagName==='LABEL') append(el,part);
   }
 }
 for(let node=walk.nextNode(); node; node=walk.nextNode()) {
   if(++nodes>20000 || budget<=0) {partial=true;break}
   if(node.nodeType===Node.TEXT_NODE) {
     const e=node.parentElement;
     if (!e || e.closest(skip+','+privateText) || !visible(e)) continue;
     range.selectNodeContents(node);
     if (!range.getClientRects().length) continue;
     const part = clean(node.data.slice(0,budget));
     budget -= node.length;
     if(budget<0) partial=true;
     if(part) {text.push(part);describeParents(e,part)}
     continue;
   }
   const el=node;
   if (el.closest(skip) || el.parentElement?.closest(privateText) || !visible(el)) continue;
   let kind;
   if (el.matches('button,[role=button],input:is([type=submit],[type=button],[type=reset],[type=image])')) kind='buttons';
   else if (el.matches('a[href],[role=link]')) kind='links';
   else if (el.matches('input:not([type=hidden]),textarea,select,[role=textbox],[role=combobox],[role=searchbox]')) kind='fields';
   else if (el.matches('h1,h2,h3,h4,h5,h6,[role=heading]')) kind='headings';
   else if (el.matches('img')) {
     kind='images';
     const alt=cut(el.getAttribute('alt'));
     if (alt) describeParents(el.parentElement,alt);
   }
   if(!kind) continue;
   if(found[kind].length===1200) {partial=true;continue}
   found[kind].push(el); labels.add(el);
 }
 const label = el => {
   const attr = key => cut(el.getAttribute(key));
   const references=el.getAttribute('aria-labelledby') || '';
   const ids=references.slice(0,1024).trim().split(/\s+/);
   if(references.length>1024 || ids.length>12 || el.labels?.length>8) partial=true;
   const linked=ids.slice(0,12).map(id => snippets.get(doc.getElementById(id))).join(' ').trim();
   const external=el.labels ? Array.from(el.labels).slice(0,8).map(n=>snippets.get(n)).join(' ').trim() : '';
   // The caption attribute on action inputs is not a text field's live value.
   const caption=el.matches('input:is([type=submit],[type=button],[type=reset])') ? attr('value') : '';
   return cut(linked || attr('aria-label') || external || snippets.get(el) ||
              attr('alt') || caption || attr('title'));
 };
 function invalidLink(el) {
   const href=(el.getAttribute('href')||'').trim();
   if (!href || href==='#' || href.length>8192) return true;
   try {
     const dest=new URL(href,doc.baseURI);
     if(!['http:','https:','mailto:','tel:'].includes(dest.protocol)) return true;
     if(['mailto:','tel:'].includes(dest.protocol) && !dest.pathname) return true;
     if(dest.hash && dest.href.split('#')[0]===location.href.split('#')[0]) {
       const id=decodeURIComponent(dest.hash.slice(1));
       return !doc.getElementById(id) && !doc.getElementsByName(id).length && id.toLowerCase()!=='top';
     }
     return false;
   } catch {return true}
 }
 const issues={};
 function count(kind, elements, invalid) {
   const first=[];let bad=0;
   elements.forEach((e,i)=>{if(invalid(e)) {bad++;if(first.length<3)first.push(i+1)}});
   issues[kind]={total:elements.length,bad,first};
 }
 const names={text:[text.join(' ')]};
 for(const key of ['buttons','links','fields','headings']) {
   const list=found[key].map(label);
   if(key!=='headings') count(key,list,s=>!s);
   names[key]=list.map((s,i)=>s || (key==='fields' ? cut(found.fields[i].getAttribute('placeholder')) : ''));
 }
 count('href',found.links,invalidLink);
 // Empty alt is allowed for decorative images. Missing alt is a review item.
 count('alt',found.images,e=>!e.hasAttribute('alt') && !e.matches('[role=none],[role=presentation]'));
 count('broken',found.images,e=>e.complete && !e.naturalWidth);
 const h1=found.headings.filter(e=>e.localName==='h1' && label(e)).length;
 const viewport = doc.querySelector('meta[name="viewport" i]')?.getAttribute('content') || '';
 const nav=performance.getEntriesByType('navigation')[0];
 let lcp=0;
 if (PerformanceObserver.supportedEntryTypes.includes('largest-contentful-paint')) {
   const observer=new PerformanceObserver(()=>{});
   observer.observe({type:'largest-contentful-paint', buffered:true});
   lcp=observer.takeRecords().at(-1)?.startTime || 0;
   observer.disconnect();
 }
 return {
   title:!!doc.title.trim(), lang:!!root.lang.trim(), h1, issues, partial,
   viewport:/width\s*=\s*device-width/i.test(viewport),
   width:root.clientWidth, overflow:Math.max(0,root.scrollWidth-root.clientWidth),
   load:Math.round(nav?.loadEventEnd || 0), lcp:Math.round(lcp),
   matches:steps.map(([kind,needle])=>names[kind].some(s=>s.includes(clean(needle))))
 };
}"""


async def _measure(page, steps):
    cdp = await page.context.new_cdp_session(page)
    try:
        frame = (await cdp.send('Page.getFrameTree'))['frameTree']['frame']
        world = await cdp.send('Page.createIsolatedWorld', {
            'frameId': frame['id'], 'worldName': 'MangoReadOnlyCheck33',
        })
        result = await cdp.send('Runtime.callFunctionOn', {
            'executionContextId': world['executionContextId'],
            'functionDeclaration': _CHECK,
            'arguments': [{'value': [[kind, query] for _, kind, query in steps]}],
            'returnByValue': True,
            'silent': True,
        })
        return result.get('result', {}).get('value')
    finally:
        with suppress(PlaywrightError):
            await cdp.detach()


async def audit(page, scenario=''):
    """Inspect the main document in-place. The caller owns the public tab lock."""
    steps = _parse(scenario)
    url = page.url
    try:
        data = await asyncio.wait_for(_measure(page, steps), timeout=7)
    except (PlaywrightError, asyncio.TimeoutError) as exc:
        raise ValueError("Проверка недоступна. Дождитесь загрузки страницы и повторите.") from exc
    if not data or page.url != url:
        raise ValueError("Страница изменилась или недоступна. Обновите вкладку.")
    checks, matches = [], []
    partial = data['partial']

    def row(name, status, detail):
        checks.append(dict(name=name, status=status, detail=detail))

    for key, name, hint in [
        ('title', 'Название вкладки', 'Заполните title.'),
        ('lang', 'Язык документа', 'Укажите lang у элемента html.'),
        ('viewport', 'Мобильный экран', 'Проверьте width=device-width в настройках viewport.'),
    ]:
        present = data[key]
        row(name, 'pass' if present else 'warn', 'Указано.' if present else hint)
    n = data['h1']
    row('Основной заголовок', 'warn' if n > 1 else 'skip' if partial else 'pass' if n else 'warn',
        f'Видимых H1 с подписью — {n}.')
    width, extra = data['width'], data['overflow']
    row('Ширина страницы', 'warn' if extra > 1 else 'pass',
        f'При ширине {width} пикс. выход за край составляет {extra} пикс.')
    for key, name, issue in [
        ('buttons', 'Кнопки', 'Без названия'),
        ('fields', 'Поля ввода', 'Без постоянной подписи'),
        ('links', 'Подписи ссылок', 'Без названия'),
        ('href', 'Адреса ссылок и якоря', 'Требуют проверки'),
        ('alt', 'Описание изображений', 'Без атрибута alt'),
        ('broken', 'Загрузка изображений', 'Без данных после загрузки'),
    ]:
        stats = data['issues'][key]
        total, bad = stats['total'], stats['bad']
        status = 'warn' if bad else 'skip' if not total or partial else 'pass'
        detail = f'{issue} — {bad} из {total}.' if total else 'Видимых элементов нет.'
        if bad:
            detail += ' Порядковые номера — ' + ', '.join(map(str, stats['first'])) + '.'
        if key == 'href':
            detail += ' Без перехода по ссылкам.'
        row(name, status, detail)
    for key, name in [('load', 'Загрузка вкладки'), ('lcp', 'Отрисовка крупного элемента · LCP')]:
        ms = data[key]
        status = 'skip' if not ms else 'warn' if key == 'lcp' and ms > 2500 else 'pass'
        detail = f'{ms} мс в этом браузере, один замер.' if ms else 'Замер пока недоступен.'
        row(name, status, detail)
    for (name, _, _), ok in zip(steps, data['matches']):
        status = 'pass' if ok else 'skip' if partial else 'fail'
        detail = {'pass': 'Найдено на странице.', 'skip': 'Неполная проверка.',
                  'fail': 'Не найдено в видимой части документа.'}[status]
        matches.append(dict(name=name, status=status, detail=detail))
    counts = Counter(item['status'] for item in checks + matches)
    return dict(checks=checks, steps=matches, partial=partial,
                summary={key: counts[key] for key in ('pass', 'warn', 'fail', 'skip')})
