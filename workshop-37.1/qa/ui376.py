"""End-to-end offline Mango Guard regression path, using two separate browser sessions."""
import hashlib
import io
import json
import os
import tempfile
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from ui373 import server


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        project=root/'Проект'
        project.mkdir()
        (project/'sample.txt').write_text('first')
        shots=Path(os.getenv('MANGO_SHOTS',tmp))
        shots.mkdir(parents=True,exist_ok=True)
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                   args=['--disable-background-networking'])
        errors=[]
        test=b'unit test only'
        digest=hashlib.sha256(test).hexdigest()
        for again in (False, True):
            with server(project,root/'Профиль') as url:
                base=url.split('/hub37')[0]+'/'
                p=browser.new_page(viewport={'width':1280,'height':950},service_workers='block')
                p.set_default_timeout(12000)
                p.on('dialog',lambda d:d.accept())
                p.on('pageerror',lambda e:errors.append(str(e)))

                def route(r):
                    if r.request.url.startswith((base,'blob:','data:')):
                        return r.continue_()
                    errors.append(r.request.url);r.abort()

                p.route('**/*',route)
                p.goto(url)
                p.wait_for_function('()=>!!state37')
                panel=p.locator('#guard376')
                def selector(name):return '[data-g="'+name+'"]'
                def idle():p.wait_for_selector('#guard376:not([aria-busy])',state='attached')
                def go(name):
                    p.click(selector(name))
                    idle()
                def send(name,fn,value):
                    p.set_input_files(selector(name),dict(name=fn,mimeType='application/octet-stream',buffer=value))
                    idle()
                def save():
                    with p.expect_download() as out:go('restore')
                    return out.value.path().read_bytes()
                def shot(name):
                    p.evaluate('document.getElementById("guard376").scrollTop=0')
                    p.screenshot(path=shots/(name+'.png'))
                try:
                    p.click('#home [data-protect]');idle()
                    expect(panel).to_be_visible()
                    if again:
                        go('vault')
                        assert save()==test
                        go('rules');expect(panel).to_contain_text('Тестовая база')
                        go('journal');expect(panel).to_contain_text('Обновлена локальная база')
                        go('vault');go('remove');expect(panel).to_contain_text('Карантин пуст')
                        go('close')
                        print('PASS restart, profile persistence, verified quarantine export, release')
                        continue
                    p.fill(selector('message'),'Срочно! Отправьте код из СМС. https://support.example.invalid')
                    go('analyze');expect(panel.locator('.g-text-result .g-tag')).to_be_visible()
                    for width in (320,360,390,600,780,1080,1280):
                        p.set_viewport_size({'width':width,'height':950})
                        assert panel.evaluate('(g)=>g.scrollWidth<=g.clientWidth+1'),width
                    go('rules')
                    send('rulesFile','risk.json',json.dumps(dict(name='Тестовая база',hashes=[digest],domains=['example.invalid'])).encode())
                    expect(panel).to_contain_text('Тестовая база')
                    send('rulesFile','bad.json',b'{"hashes":["no"]}')
                    expect(panel.locator('.g-error')).to_be_visible()
                    go('scan');go('analyze')
                    expect(panel.locator('.g-text-result .g-high')).to_be_visible()
                    send('files','report.txt',test)
                    expect(panel).to_contain_text(digest)
                    expect(panel.locator('.g-high')).to_have_count(2)
                    shot('Check')
                    # No stale verdicts after a parallel rules update refreshes the page.
                    original=p.evaluate("async()=> (await hub('guard376',{request:{action:'list'}})).rules")
                    p.evaluate("async()=>hub('guard376',{request:{action:'rules',value:''}})")
                    go('journal');go('scan')
                    assert not panel.locator('.g-report').count()
                    p.evaluate("async value=>hub('guard376',{request:{action:'rules',value}})",original)
                    send('files','report.txt',test)
                    expect(panel.locator('.g-high')).to_be_visible()
                    go('isolate')
                    assert save()==test
                    shot('Vault')
                    go('projects');go('project')
                    with ZipFile(io.BytesIO(save())) as archive:
                        assert archive.read('files/sample.txt')==b'first'
                    (project/'sample.txt').write_text('second')
                    go('compare')
                    expect(panel).to_contain_text('Изменились · 1')
                    shot('Projects')
                    send('backupFiles','copy.txt',test)
                    send('compareFiles','copy.txt',test+b'2')
                    expect(panel).to_contain_text('Изменились · 1')
                    go('apps')
                    perm='android.permission.RECORD_AUDIO'
                    data=[dict(label='Example',packageName='com.example',requested=[perm],granted=[perm])]
                    send('appsFile','permissions.json',json.dumps(data).encode())
                    expect(panel).to_contain_text('Чувствительных прав · 1')
                    p.click('#guard376 summary')
                    expect(panel).to_contain_text('RECORD_AUDIO')
                    go('close')
                    print('PASS imports, blocked sites, custom hashes, attachments, backups and permissions')
                    p.click('[data-page=inbox]')
                    p.click('#pNew')
                    p.fill('#pTitle','Заказ')
                    p.fill('#pBody','https://sub.example.invalid/')
                    p.set_input_files('#pAttach',dict(name='same.txt',mimeType='text/plain',buffer=test))
                    p.click('#pSave')
                    p.click('#pRead summary')
                    expect(p.locator('#pRead')).to_contain_text('Карантин')
                    assert not p.locator('#pRead details pre').count()
                    p.click('#pRead button:has-text("Проверить вложение")');idle()
                    expect(panel).to_contain_text('Совпадает с записью')
                    go('close')
                    assert not p.locator('#pRead details[open]').count()
                    p.click('#pRead button:has-text("Проверить письмо")');idle()
                    expect(panel.locator('.g-high')).to_be_visible()
                    go('close')
                    print('PASS mail preview blocked by content, not filename, link checked offline')
                except Exception:
                    print('Reported',errors,p.locator('body').inner_text()[:520])
                    p.screenshot(path=shots/'guard-error.png')
                    raise
                finally:p.close()
        browser.close()
        assert not errors,errors


if __name__=='__main__':run()
