"""Run against disposable, offline Chromium pages, without credentials or public sites."""
import asyncio
import json
import os
import shutil
import sys
from pathlib import Path

from playwright.async_api import async_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from webcheck33 import audit

GOOD = """<!doctype html><html lang="ru"><head><title>Доставка</title>
<meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body>
<h1 id="delivery">Сроки <span>доставки</span></h1>
<p>Заявки до <b>18 часов</b></p>
<form onsubmit="event.preventDefault();window.actions++">
<label for="mail">Электронная почта</label><input id="mail" value="PRIVATE_VALUE" name="mail">
<label>Контактный телефон <input type="text"></label>
<button><span hidden>HIDDEN_NAME</span>Отправить заявку</button>
<input type="submit" value="Добавить">
</form>
<span id="search-label">Поиск товаров</span>
<button aria-labelledby="search-label"><i>Искать</i></button>
<a href="#delivery">Условия</a>
<a href="https://example.org/no-visit"><img alt="Тарифы" width="10" height="10" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="></a>
<img alt="" width=9 height=9 src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
<div style="display:none"><button>Скрытая кнопка</button><h1>Скрытый</h1></div>
<div role="textbox" aria-label="Заметки">ENTRY_SECRET</div><div contenteditable>EDITABLE</div>
<div aria-hidden="true"><input><a href="#">HIDDEN_A</a><button>HIDDEN_B</button></div>
<div style="opacity:0">INVISIBLE</div>
<button hidden></button>
<script>
window.actions=0;
addEventListener('click',()=>actions++);
addEventListener('input',()=>actions++);
String.prototype.includes = () => {window.actions++;return false};
</script></body></html>"""

BAD = """<!doctype html><html><body>
<p style="width:1700px">Оформление заказа</p>
<input placeholder="Поиск товаров">
<input type=password value="PRIVATE_PASSWORD">
<textarea>SECRET_NOTES</textarea><select><option>SELECT_SECRET</option></select>
<button style="width:40px;height:20px"></button>
<a href="#" style="display:block;width:50px;height:14px"></a>
<a href="#missing">Потеряно</a><a href="/docs">Помощь</a>
<img src="data:image/png;base64,aabb" width=40 height=40>
</body></html>"""


def status(report, name):
    return next(row['status'] for row in report['checks'] if row['name']==name)


def validate(report):
    entries = report['checks'] + report['steps']
    assert len(entries) == sum(report['summary'].values())
    for key, count in report['summary'].items():
        assert count == sum(r['status']==key for r in entries)
    assert all(set(row)=={'status','name','detail'} for row in entries)


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv('CHROME_PATH') or shutil.which('chromium'),
                                           args=['--disable-background-networking'])
        try:
            page = await browser.new_page(viewport={'width':390,'height':840})
            requests = []
            async def block(route):
                if route.request.url=='https://demo.example.test/' and route.request.is_navigation_request():
                    return await route.fulfill(status=200,content_type='text/html; charset=utf-8',body=GOOD)
                requests.append(route.request.url)
                await route.abort()
            await page.route('**/*',block)
            await page.goto('https://demo.example.test/')
            before = await page.content()
            initial_url = page.url
            scenario = """Заголовок: СРОКИ доставки
         Кнопка: Отправить
         Кнопка: поиск товаров
         Ссылка: Тарифы
         Ссылка: условия
         Поле: почта
         Поле: телефон
         Заявки до 18 часов
         Кнопка: Добавить"""
            report = await audit(page,scenario)
            validate(report)
            assert not report['partial']
            assert all(step['status']=='pass' for step in report['steps']),report['steps']
            assert all(item['status']!='warn' for item in report['checks'] if 'LCP' not in item['name']),report['checks']
            assert status(report,'Кнопки') == status(report,'Поля ввода') == 'pass'
            assert 'PRIVATE_VALUE' not in json.dumps(report)
            forbidden = ['Скрытая кнопка', 'HIDDEN_NAME', 'HIDDEN_A', 'HIDDEN_B', 'INVISIBLE',
                         'EDITABLE','PRIVATE_VALUE','ENTRY_SECRET','.*', '");window.actions++;//']
            rejected = await audit(page,'\n'.join(forbidden))
            validate(rejected)
            assert all(step['status']=='fail' for step in rejected['steps']),rejected
            assert not requests and page.url==initial_url and before==await page.content()
            assert await page.evaluate('actions')==0
            for malformed in (None, 0, {}, 'Поле:', 'a'*161, 'q\n'*13, 'Щёлкни: Сюда','😀\x00','\ud800'):
                try:
                    await audit(page,malformed)
                except ValueError: pass
                else: raise AssertionError('Invalid scenario accepted')
            await page.set_content('<html><body><p>Пусто</p></body></html>')
            assert status(await audit(page),'Поля ввода')=='skip'
            await page.set_content(BAD)
            report=await audit(page,'Поле: Поиск\nPRIVATE_PASSWORD\nSECRET_NOTES\nSELECT_SECRET')
            validate(report)
            assert [s['status'] for s in report['steps']]==['pass','fail','fail','fail']
            for key in ['Кнопки','Поля ввода','Подписи ссылок','Адреса ссылок и якоря',
                        'Описание изображений','Загрузка изображений','Основной заголовок',
                        'Ширина страницы','Название вкладки','Язык документа','Мобильный экран']:
                assert status(report,key)=='warn', (key,report)
            await page.set_content('<button>'+'я'*1100+'Сохранить</button>')
            truncated=await audit(page,'Кнопка: Сохранить')
            assert truncated['partial'] and truncated['steps'][0]['status']=='skip'
            await page.set_content('<p>'+'я'*181000+'</p><a href="/">Доставка</a>')
            limited=await audit(page,'Ссылка: Доставка')
            assert limited['partial'] and limited['steps'][0]['status']=='skip'
            assert requests==[],requests
            await page.close()
            try: await audit(page)
            except ValueError: pass
            else: raise AssertionError('Expected closed-page error')
            print('PASS checks, literal scenarios, markup, overflow, privacy, report counts, partial and closed page')
        finally:
            await browser.close()


if __name__=='__main__':
    asyncio.run(main())
