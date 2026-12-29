"""Offline snapshot regression suite. Synthetic pages are routed in-process only."""
import asyncio
import io
import base64
import os
from pathlib import Path
import shutil
import sys
import tempfile
from html.parser import HTMLParser

from PIL import Image
from playwright.async_api import async_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import archive33


class Inspector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.photos = []

    def handle_starttag(self, tag, attrs):
        assert tag not in ('script', 'iframe', 'embed', 'button', 'input', 'textarea', 'form', 'svg', 'video', 'object', 'a'), tag
        assert not any(key.startswith('on') or key in ('href', 'srcset', 'action') for key, _ in attrs)
        if tag == 'img':
            url = dict(attrs)['src']
            assert url.startswith('data:image/jpeg;base64,')
            image = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1], validate=True)))
            assert image.format == 'JPEG' and max(image.size) <= 1280
            self.photos.append(image.size)


async def test(browser):
    png = io.BytesIO()
    Image.new('RGB', (1600, 800), '#0a4466').save(png, 'PNG')
    host = 'https://local.mango.invalid'
    html = """<!doctype html><html lang=ru><meta charset=utf-8><title>secret-in-title</title>
    <h1>Копия &amp; проверка</h1>
    <p>Текст <strong>с выделением</strong> внутри.</p>
    <p>&lt;script&gt;alert(2)&lt;/script&gt;</p>
    <blockquote>Официальное сообщение</blockquote><ul><li>Один</li><li>Два</li></ul>
    <a href='https://another.invalid/?secret'>Видимая ссылка</a>
    <img src='/pic.png?secret' alt='Река " onerror="oops'>
    <img src='https://other.mango.invalid/opaque.png'>
    <img hidden src='/hidden.png'><img src='/bad.png'>
    <input type=password value=secret1>
    <form><textarea>secret2</textarea><p>secret3</p><input value='secret4'></form>
    <div contenteditable><p>secret5</p></div>
    <div role=textbox><span>secret6</span></div>
    <select><option selected>secret7</option></select>
    <div style='visibility:hidden'>secret8</div><p hidden>secret9</p>
    <div aria-hidden=true>secret10</div><p style='opacity:0'>secret11</p>
    <details><summary>Открыть</summary><b>secret12</b></details>
    <iframe srcdoc='<div>secret13</div>'></iframe>
    <p style='-webkit-text-security:disc'>secret14</p>
    <script>
    // Page code cannot intercept the reader or inject its own data URL.
    window.getComputedStyle=()=>{throw Error('unexpected')};
    HTMLCanvasElement.prototype.toDataURL=()=>{window.intercepted=true;return 'data:,secret15'};
    </script>
    </html>"""
    ctx = await browser.new_context(service_workers='block')
    requests = []

    async def route(r):
        url = r.request.url
        requests.append(url)
        if url.startswith(host+'/doc'):
            await r.fulfill(content_type='text/html',body=html)
        elif url.startswith(host+'/pic') or 'opaque.png' in url or 'hidden.png' in url:
            await r.fulfill(content_type='image/png', body=png.getvalue())
        else:
            await r.abort()

    await ctx.route('**/*', route)
    page = await ctx.new_page()
    await page.goto(host+'/doc/secrets?secret=1#secret')
    await page.fill('input[type=password]', 'private-value')
    markup = await page.content()
    requests.clear()
    snapshot = await archive33.snapshot(page)
    assert not requests, requests
    assert markup == await page.content()
    assert not await page.evaluate('!!window.intercepted')
    body = snapshot.decode('utf-8')
    assert 'secret' not in body and 'private-value' not in body
    assert 'Видимая ссылка' in body and 'Копия &amp; проверка' in body
    assert 'Текст с выделением внутри.' in body and '&lt;script&gt;' in body
    assert 'local.mango.invalid' in body and 'Пропущено изображений' in body
    inspect = Inspector()
    inspect.feed(body)
    assert inspect.photos == [(1280,640)], inspect.photos
    with tempfile.TemporaryDirectory() as tmp:
        filename = Path(tmp)/'Страница.html'
        filename.write_bytes(snapshot)
        copy = await ctx.new_page()
        copy.on('request', lambda req: requests.append(req.url) if req.url.startswith(('http:', 'https:')) else None)
        await copy.set_content(filename.read_text(encoding="utf-8"))
        assert await copy.locator('img').evaluate('e=>e.complete && e.naturalWidth===1280')
        assert not requests, requests
        assert await copy.locator('h1').inner_text() == 'Копия & проверка'
        assert await copy.locator('script,iframe,form,input').count() == 0
        await copy.close()
    print('PASS archive, HTML escaping, isolated DOM, redactions, JPEG, no network, offline reload')

    await page.set_content('<main><textarea>secret</textarea><form>hidden</form></main>')
    try:
        await archive33.snapshot(page)
    except ValueError as err:
        assert 'нет доступного' in str(err)
    else:
        raise AssertionError('empty page exported')
    await page.set_content('<p>'+'м'*210000+'</p>')
    long = await archive33.snapshot(page)
    assert len(long) < archive33.MAX_BYTES and 'частично' in long.decode()
    assert 'м'*archive33.MAX_TEXT in long.decode()
    await page.set_content('<img width=8 height=8 src="/pic.png">'*45)
    limited = await archive33.snapshot(page)
    inspect = Inspector()
    inspect.feed(limited.decode())
    assert 0 < len(inspect.photos) <= archive33.MAX_IMAGES and len(limited)<=archive33.MAX_BYTES
    await page.close()
    try:
        await archive33.snapshot(page)
    except ValueError:
        pass
    else:
        raise AssertionError('closed page exported')
    await ctx.close()
    print('PASS empty page, text and image limits, closed page')


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv('CHROME_PATH') or shutil.which('chromium'),
                                            args=['--disable-background-networking'])
        try:
            await test(browser)
        finally:
            await browser.close()


if __name__=='__main__':
    asyncio.run(main())
