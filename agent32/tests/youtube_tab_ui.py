"""Offline Google Activity facsimile in an isolated browser. No account, no traffic."""
import json
import zipfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://myactivity.google.com/product/youtube'
CARD = """<div aria-label='Карточка, на которой показаны ваши действия в сервисе "YouTube"'>
YouTube<br>Просмотрено видео <a href="https://www.youtube.com/watch?v=w8Abc_Xr0h4&list=XYZ">Python и CSS</a>
<br><a href="https://www.youtube.com/channel/demo">Канал 1</a><br>12:03 • Подробные сведения
<button onclick="window.wrong=true">Ещё</button></div>"""
FIXTURE = """<!doctype html><html lang="ru"><meta charset="utf-8"><body><h2>Вчера</h2>""" + CARD + """
<div aria-label="Карточка, запрос">Вы искали Python<br>11:08 • Подробные сведения</div>
<button onclick="window.wrong=true">Удалить</button><div id="next"></div>
<button id="load">Ещё</button>
<script>
document.getElementById('load').onclick = function() {
    this.remove();
    window.loads++;
    document.getElementById('next').innerHTML = """ + json.dumps("<h2>15 декабря</h2>"+CARD+"""
<div aria-label="Card showing your YouTube activity">YouTube<br>Watched <a href="https://www.youtube.com/watch?v=AbCDEFG1234">Новости</a>
<br><a href="https://www.youtube.com/@another">Канал 2</a></div>""") + """;
};
window.loads=0;window.wrong=false;
</script></body></html>"""


def test():
    with zipfile.ZipFile(ROOT/'public/Mango-YouTube.zip') as z:
        assert set(z.namelist()) == {"manifest.json","popup.html","popup.js","history.js","README.txt"}
        for name in z.namelist():
            assert z.read(name) == (ROOT/'youtube'/name).read_bytes()
        manifest = json.loads(z.read("manifest.json"))
        assert manifest["permissions"] == ["activeTab","scripting"]
        assert not {"host_permissions","content_scripts","externally_connectable"} & manifest.keys()
        script = z.read("history.js").decode()
        popup = z.read("popup.js").decode()
        html = z.read("popup.html").decode().replace('<script src="popup.js"></script>','')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
        p = browser.new_page(viewport={"width":780,"height":820})
        errors, external = [], []
        p.on("pageerror",lambda e: errors.append(str(e)))
        def page(route):
            if route.request.is_navigation_request() and route.request.url.startswith("https://myactivity.google.com/"):
                route.fulfill(body=FIXTURE,content_type="text/html")
            else:
                external.append(route.request.url)
                route.abort()
        p.route("**/*", page)
        # Expose only the test fixture's shadow tree to Playwright.
        p.add_init_script("""const original = Element.prototype.attachShadow;
          Element.prototype.attachShadow = function(){return original.call(this,{mode:'open'})}""")
        # Verify the popup's URL decisions against a fake active tab. Never
        # give the extension access to real browser data in integration tests.
        for url, expected in [(URL,'inject'),('https://myactivity.google.com/page?page=youtube_likes','none'),
                              ('https://myactivity.google.com.example/product/youtube','none'),
                              ('https://www.youtube.com/feed/history','replace')]:
            p.set_content(html)
            p.evaluate("""url=>{
              window.called='none';
              window.close=()=>{};
              chrome.tabs={query:async()=>[{id:11,url}],update:(id,v)=>{if(id===11 && v.url==='https://myactivity.google.com/product/youtube')window.called='replace'}};
              chrome.scripting={executeScript:async ({target,files})=>{
                if(target.tabId===11 && files[0]==='history.js')window.called='inject';
              }};
            }""",url)
            p.add_script_tag(content=popup)
            if expected=='replace':
                p.locator('button').click()
            assert p.evaluate("window.called")==expected
        p.goto("https://myactivity.google.com/page?page=youtube_likes")
        p.add_script_tag(content=script)
        panel = p.locator('#mango-history-panel')
        expect(panel).to_have_count(0)
        p.goto(URL)
        for _ in range(2):
            p.add_script_tag(content=script)
        expect(panel).to_have_count(1)
        btn = lambda text: panel.get_by_role('button',name=text, exact=True)
        note = panel.get_by_role("status")
        stats = panel.locator(".stats")
        task = panel.get_by_role("textbox")
        btn("На странице").click()
        expect(stats).to_contain_text('Просмотров 1 · действий 2')
        btn("Изучить всю историю").click()
        btn("Стоп").click()
        expect(note).to_contain_text('Остановлено')
        assert p.evaluate("window.loads===0 && !window.wrong")
        btn("Продолжить чтение").click()
        expect(note).to_contain_text('Доступные карточки прочитаны',timeout=7500)
        expect(stats).to_contain_text('Просмотров 3 · действий 4')
        expect(stats).to_contain_text('Вчера — 15 декабря')
        expect(panel.locator('ol').first).to_contain_text("Канал 1 · 2")
        assert p.evaluate("window.loads===1 && !window.wrong")
        task.fill("Найди видео про Python")
        expect(stats).to_contain_text('Совпадений 2')
        expect(panel.locator('a')).to_have_count(2)
        assert panel.locator('a').first.get_attribute("href") == 'https://www.youtube.com/watch?v=w8Abc_Xr0h4'
        panel.screenshot(path=str(ROOT/"work/youtube-tab.png"))
        task.fill("Частые слова")
        expect(panel.locator('ol').first).to_contain_text("python · 2")
        task.fill("По датам")
        expect(panel.locator('ol').first).to_contain_text("15 декабря · 2")
        task.fill('Топ 1 каналов')
        expect(panel.locator('ol').first.locator("li")).to_have_count(1)
        btn('Закрыть').click()
        expect(panel).to_have_count(0)
        p.add_script_tag(content=script)
        expect(stats).not_to_be_visible()
        p.evaluate("""document.body.replaceChildren();""")
        btn("На странице").click()
        expect(note).to_contain_text("Карточки не найдены")
        p.evaluate("history.pushState(null,'','/other')")
        expect(panel).to_have_count(0)
        assert not external and not errors,(external,errors)
        print("Offline YouTube panel: origin, single launch, RU+EN, dates, filters, repeated views, pause, close, no network OK")
        browser.close()


if __name__ == '__main__':
    test()
