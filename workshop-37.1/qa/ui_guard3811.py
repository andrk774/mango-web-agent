"""Offline Hub regression. Only the ClamAV responses and latency are simulated."""
import os
import tempfile
from pathlib import Path
from time import time
from playwright.sync_api import sync_playwright, expect

from ui_documents381 import fixtures
from ui373 import server


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        project=root/'project'
        project.mkdir()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        with server(project,root/'profile') as url:
            page=browser.new_page(viewport={'width':390,'height':844},service_workers='block')
            page.set_default_timeout(8000)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('dialog',lambda d:d.accept())
            base=url.split('hub37')[0]
            verdict='info'
            now=int(time())
            engine={'engine':'ClamAV','ready':True,'full':True,'databases':['daily','bytecode','main'],
                    'dailyAt':now-8*86400,'reason':'Проверка возраста'}
            pending=[]
            def route(r):
                link=r.request.url
                if link==base+'api/avstatus':
                    return r.fulfill(json=engine)
                if link==base+'api/avscan':
                    if verdict=='defer':
                        pending.append(r)
                        return
                    return r.fulfill(json={'engine':'ClamAV','level':verdict,'reasons':['QA '+verdict]})
                if link.startswith((base,'blob:','data:')):
                    return r.continue_()
                errors.append(link)
                r.abort()
            page.route('**/*',route)
            page.goto(url)
            page.wait_for_function('()=>!!state37')
            page.click('#home [data-protect]')
            panel=page.locator('#guard376')
            def item(name):return panel.locator('[data-g="'+name+'"]')
            def idle():page.wait_for_selector('#guard376:not([aria-busy]) [data-g=scan]')
            def go(name):
                item(name).click()
                idle()
            file=dict(name='Отчёт.docx',mimeType='application/octet-stream',buffer=fixtures()['docx'])
            idle()
            expect(panel.locator('.g-engine-state')).to_contain_text('Обновите')
            go('security')
            expect(panel.locator('[data-check=av] .s380-warn')).to_have_count(1)
            engine['dailyAt']=now
            go('recheck380')
            expect(panel.locator('[data-check=av] .s380-ok')).to_have_count(1)
            engine['full']=False
            go('recheck380')
            expect(panel.locator('[data-check=av] .s380-warn')).to_have_count(1)
            engine['full']=True
            go('scan')
            for verdict in ['info','warn','unknown','high','info']:
                item('files').set_input_files(file)
                idle()
                for k in ['docText381','docWord381','docPreview381']:
                    expect(item(k)).to_have_count(int(verdict=='info'))
                expect(item('docReport381')).to_have_count(1)
                if verdict in ('unknown','warn'):
                    expect(panel.locator('.g-msg')).to_contain_text('Неполная проверка')
            # A rejected batch must not leave copies, hashes or previews of the previous selection.
            item('files').set_input_files([dict(file,name=f'{n}.docx') for n in range(33)])
            idle()
            expect(panel.locator('.g-msg')).to_contain_text('до 32 файлов')
            expect(item('docPreview381')).to_have_count(0)
            expect(item('docWord381')).to_have_count(0)
            expect(item('docReport381')).to_have_count(0)
            item('files').set_input_files(file)
            idle()
            expect(item('docPreview381')).to_have_count(1)
            verdict='defer'
            item('files').set_input_files([file,dict(file,name='Другой.docx')])
            stop=panel.get_by_text('Остановить после файла')
            expect(stop).to_be_visible()
            expect(item('docPreview381')).to_have_count(0)
            page.keyboard.press('Escape')
            expect(stop).to_be_visible()
            stop.click()
            page.wait_for_function("()=>document.querySelector('#guard376 .g-msg').innerText.includes('текущего')")
            assert len(pending)==1
            pending.pop().fulfill(json={'engine':'ClamAV','level':'info','reasons':['QA info']})
            idle()
            expect(panel.locator('.g-msg')).to_contain_text('1 из 2')
            expect(panel.locator('.g-msg')).to_contain_text('Остановлено')
            expect(item('docPreview381')).to_have_count(1)
            assert not errors and not pending,(errors,pending)
            browser.close()
            print('PASS 38.1.1 stale/incomplete status, scan failure, retry, old preview removed, stop after file')


if __name__=='__main__':
    run()
