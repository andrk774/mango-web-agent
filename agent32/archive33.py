"""Inert single-file copy of readable content in an already open Chromium tab."""
import asyncio
from contextlib import suppress
from datetime import datetime, timezone
from html import escape
import re

from playwright.async_api import Error as PlaywrightError


MAX_BYTES = 8 * 1024 * 1024
MAX_TEXT = 200_000
MAX_IMAGES = 40

# Do not clone live nodes into this document, request URLs, or include the
# current HTML. Only the main frame's rendered text and canvas-readable pixels
# cross the boundary. A separate world avoids invoking page-defined JS hooks.
_COLLECT = r"""({characters, pictures}) => {
 const parts = [];
 let left = characters, budget = 5 * 1024 * 1024;
 let tries = 0, skipped = 0, nodes = 0, limited = false;
 const omit = [
   'form','input','textarea','select','option','button','datalist','output',
   'script','noscript','style','template','object','iframe','embed','canvas',
   'svg','math','audio','video','[aria-hidden=true i]','[hidden]','[inert]',
   '[contenteditable]','[data-private]','[role=textbox]','[role=combobox]',
   '[role=searchbox]','[role=spinbutton]','[role=listbox]'
 ].join(',');
 let text = '', tag = 'p';
 function flush() {
   let value = tag==='pre' ? text : text.replace(/\s+/gu,' ').trim();
   if (value.trim()) parts.push([tag,value]);
   text = '';
 }
 function append(value) {
   if (left < value.length) limited = true;
   text += value.slice(0,left);
   left = Math.max(left - value.length, 0);
 }
 function image(el) {
   if (!el.complete || !el.naturalWidth || !el.naturalHeight ||
       ++tries > pictures || budget < 1024) { skipped++; return; }
   // Never read the original file or copy metadata, source URLs or SVG markup.
   // The browser enforces the canvas cross-origin rules.
   const scale = Math.min(1, 1280 / Math.max(el.naturalWidth,el.naturalHeight));
   const canvas = document.createElement('canvas');
   canvas.width = Math.max(1,Math.round(el.naturalWidth*scale));
   canvas.height = Math.max(1,Math.round(el.naturalHeight*scale));
   try {
     const ctx = canvas.getContext('2d');
     ctx.fillStyle = '#fff';
     ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(el,0,0,canvas.width,canvas.height);
     const jpeg = canvas.toDataURL('image/jpeg',0.85);
     if (jpeg.length > budget || !jpeg.startsWith('data:image/jpeg;base64,')) {
       skipped++; return;
     }
     flush();
     parts.push(['img',jpeg,el.alt.slice(0,160)]);
     budget -= jpeg.length;
   } catch (_) { skipped++; }
   finally { canvas.width = canvas.height = 0; }
 }
 const range = document.createRange();
 function visible(box) {
   return box.width > 0 && box.height > 0 && box.right+scrollX > 0 && box.bottom+scrollY > 0;
 }
 function visit(el,depth) {
   if (depth>80){limited = true;return}
   if (el.matches(omit) || el.isContentEditable) return;
   const css = getComputedStyle(el);
   if (css.display==='none' || css.visibility!=='visible' || css.opacity==='0' ||
       css.contentVisibility==='hidden' || (css.webkitTextSecurity && css.webkitTextSecurity!=='none') ||
       css.clipPath==='inset(100%)') return;
   if (el.localName==='img') {
     if (visible(el.getBoundingClientRect())) image(el);
     return;
   }
   if (el.localName==='br') {flush();return}
   const prev = tag;
   const block = !css.display.startsWith('inline') && css.display!=='contents';
   if (block) {
     flush();
     tag = /^(h[1-6]|pre|blockquote|li|figcaption)$/.test(el.localName) ? el.localName : 'p';
   }
   for (let child=el.firstChild;child;child=child.nextSibling) {
     if (++nodes>40000 || left===0 || parts.length>=8000) {limited=true;break}
     if (el.localName==='details' && !el.open && child.localName!=='summary') continue;
     if (child.nodeType===Node.TEXT_NODE) {
       range.selectNodeContents(child);
       if (visible(range.getBoundingClientRect())) append(child.substringData(0,left+1));
     } else if (child.nodeType===Node.ELEMENT_NODE) visit(child,depth+1);
   }
   if (block) {flush();tag=prev}
 }
 if (document.body && document.designMode!=='on') visit(document.body,0);
 flush();
 return {parts,skipped,limited,host:location.hostname.slice(0,255)};
}"""

_CSS = """body{margin:0;background:#f5f7f3;color:#183b34;font:18px/1.62 system-ui,sans-serif}
main{width:min(46rem,90%);margin:0 auto;padding:2rem 0 4rem;overflow-wrap:anywhere}
header,footer,figcaption{color:#47685e;font-size:14px}header,footer{padding:1rem 0}
header{border-bottom:1px solid #abbbb4}header b{color:#056952}footer{border-top:1px solid #abbbb4}
h1,h2,h3{line-height:1.25}figure{margin:1.5rem auto}img{display:block;max-width:100%;height:auto}
pre,blockquote{white-space:pre-wrap;margin:1rem 0;padding:1rem;background:#fff;border-left:4px solid #e4ae56}
.item{margin:.4rem 0 0 1.1rem;display:list-item}"""


def _render(data):
    chunks = []
    photos = total = 0
    title = ''
    for part in data['parts']:
        tag, value = part[:2]
        if tag == 'img':
            if photos >= MAX_IMAGES or not re.fullmatch(r'data:image/jpeg;base64,/9j/[a-zA-Z0-9+/]+={0,2}', value):
                continue
            photos += 1
            chunks.append(f'<figure><img src="{value}" alt="{escape(part[2][:160])}"></figure>')
            continue
        if tag not in ('h1','h2','h3','h4','h5','h6','li','pre','p','blockquote','figcaption'):
            continue
        total += len(value)
        if total > MAX_TEXT:
            raise ValueError('Слишком много текста для сохранения.')
        if tag == 'h1' and not title:
            title = value[:140]
        if tag == 'li':
            chunks.append(f'<p class="item">{escape(value)}</p>')
        else:
            chunks.append(f'<{tag}>{escape(value)}</{tag}>')
    if not chunks:
        raise ValueError('На странице нет доступного текста или изображений для сохранения.')
    stamp = datetime.now(timezone.utc).strftime('%d.%m.%Y %H:%M UTC')
    host = escape(data['host'] or 'Локальная страница')
    title = escape(title or 'Копия страницы')
    note = 'В копии нет форм, скриптов и встроенных окон.'
    if data['limited']:
        note += ' Страница сохранена частично из-за ограничения объёма.'
    if data['skipped']:
        note += f' Пропущено изображений — {int(data["skipped"])}.'
    # All markup here is generated locally. Only literal text and re-encoded
    # JPEG pixels are interpolated. CSP keeps the copy inert even on file://.
    result = f"""<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · Mango</title><style>{_CSS}</style></head><body><main>
<header><b>Mango · Автономная копия</b><br>{host} · {stamp}<br>{note}</header>
{''.join(chunks)}
<footer>Сохранено изображений — {photos}. Данные соответствуют моменту сохранения.</footer>
</main></body></html>""".encode('utf-8','replace')
    if len(result) > MAX_BYTES:
        raise ValueError('Копия страницы превышает 8 МиБ.')
    return result


async def _collect(page):
    session = await page.context.new_cdp_session(page)
    try:
        frame = (await session.send('Page.getFrameTree'))['frameTree']['frame']
        world = await session.send('Page.createIsolatedWorld', {'frameId': frame['id']})
        reply = await session.send('Runtime.evaluate', {
            'contextId': world['executionContextId'],
            'expression': f'({_COLLECT})({{characters:{MAX_TEXT},pictures:{MAX_IMAGES}}})',
            'returnByValue': True, 'timeout': 4000,
        })
        after = (await session.send('Page.getFrameTree'))['frameTree']['frame']
        if frame['loaderId'] != after['loaderId'] or frame['url'] != after['url']:
            raise ValueError('Страница изменилась. Сохраните копию ещё раз.')
        if 'exceptionDetails' in reply or 'value' not in reply['result']:
            raise ValueError('Не удалось прочитать страницу. Дождитесь её загрузки.')
        return reply['result']['value']
    finally:
        with suppress(PlaywrightError):
            await session.detach()


async def snapshot(page) -> bytes:
    """Return an offline HTML document, without navigating or fetching resources."""
    try:
        data = await asyncio.wait_for(_collect(page), timeout=7)
    except (PlaywrightError, asyncio.TimeoutError) as err:
        raise ValueError('Не удалось сохранить страницу. Проверьте, что вкладка открыта.') from err
    return _render(data)
