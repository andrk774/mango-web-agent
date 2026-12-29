from pathlib import Path
import os,sys,secrets,socket,tempfile,shutil,threading
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
from playwright.sync_api import sync_playwright
from concurrent.futures import ThreadPoolExecutor

def launch(root):
    shutil.copytree(q/'demo',root,ignore=shutil.ignore_patterns('.mango35'))
    a=Workshop(Project(root))
    h=serve(a);threading.Thread(target=h.serve_forever,daemon=True).start()
    return a,h,'http://'+h.host+'/#'+a.key

with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
    d=Path(td);os.environ['MANGO36_HOME']=str(d/'accounts')
    host,h,first=launch(d/'home');copy,k,second=launch(d/'laptop')
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    own=browser.new_page(viewport=dict(width=1340,height=950),locale='ru')
    peer=browser.new_page(viewport=dict(width=390,height=844),locale='ru')
    errors=[];net=[]
    for win in [own,peer]:
        win.on('pageerror',lambda e:errors.append(str(e)))
        win.on('request',lambda r:net.append(r.url[:27]) if not r.url.startswith(('http://127.0.0.1:','data:')) else None)
        win.set_default_timeout(12500)
        win.on('dialog',lambda d:d.accept())
    def wait(expression):
        for _ in range(130):
            if peer.evaluate(expression):return
            peer.wait_for_timeout(100)
        raise AssertionError(expression)
    def click(w,name):w.get_by_role('button',name=name,exact=True).first.click()
    def api(action,**kw):return host.dispatch(host.key,action,dump(kw))
    try:
        earlier=api('create',title='Другая задача')
        task=api('create',title='Выставка в парке')
        api('save',**task,plan='Открыть вход',files=['index.html'],token=api('state')['tasks'][task['id']]['token'])
        import time
        def slow(route):
            time.sleep(.35)
            route.continue_()
        own.route('**/api/mode',slow)
        own.goto(first);click(own,'Mango ID');click(own,'Разрешить локальную сеть')
        own.get_by_label('Имя',exact=True).fill('Мастерская')
        own.get_by_label('Пароль',exact=True).fill(secrets.token_urlsafe(22))
        own.get_by_role('button',name='Выключить сеть',exact=True).wait_for()
        assert own.get_by_label('Имя',exact=True).input_value()=='Мастерская'
        assert len(own.get_by_label('Пароль',exact=True).input_value())>=12
        print('Account input during slow mode change retained')
        click(own,'Создать локальный профиль')
        click(own,'Базы приложений')
        click(own,'Новая запись')
        own.get_by_label('Ключ',exact=True).fill('note/QA')
        own.get_by_label('Содержимое JSON').fill('{"text":"Первый"}')
        click(own,'Сохранить запись')
        own.get_by_role('button',name='note/QA').wait_for()
        click(own,'К профилю')
        click(own,'Папки приложений')
        own.locator('dialog input[type=file]').set_input_files(dict(name='Readme.txt',mimeType='text/plain',buffer=b'From PC'))
        own.get_by_text('Readme.txt',exact=True).first.wait_for()
        click(own,'Использовать для приложений')
        own.get_by_text('Выбран профиль',exact=False).first.wait_for()
        click(own,'Сохранить отчёт Мастерской')
        own.locator('dialog').get_by_text('.html',exact=False).first.wait_for()
        click(own,'К профилю')
        with socket.socket() as s:
            s.bind(('127.0.0.1',0));p=s.getsockname()[1]
        own.get_by_label('Адрес ПК').fill('127.0.0.1');own.get_by_label('Порт').fill(str(p));click(own,'Запустить синхронизацию')
        own.get_by_label('Устройство',exact=True).fill('Планшет')
        own.locator('dialog select').select_option('edit')
        own.locator('dialog input[type=checkbox]').first.check()
        own.locator('dialog summary').filter(has_text='выбрать доступ').click()
        own.get_by_label('Все папки этого профиля').check()
        own.get_by_label('Разрешить подтверждать').check()
        own.get_by_label('Показывать GPU этого ПК').check()
        own.locator('dialog summary').filter(has_text='Базы приложений').click()
        own.get_by_label('База Shared',exact=True).check()
        click(own,'Создать QR')
        code=own.get_by_label('Код для второго ПК',exact=False).input_value()
        assert own.locator('img.qr').evaluate('e=>e.naturalWidth')>100
        if os.getenv('QR_CP'):
            import subprocess,base64
            gif=base64.b64decode(own.locator('img.qr').get_attribute('src').split(',',1)[1])
            decoded=subprocess.check_output([os.environ['J']+'/java','-Djava.awt.headless=true','--class-path',os.environ['QR_CP'],str(q/'qa/ReadQR.java')],input=gif).decode()
            assert decoded==code
            print('ZXing 3.5.3 decoded QR and Bridge validated private IP OK')
        peer.goto(second);click(peer,'Mango ID');click(peer,'Разрешить локальную сеть');click(peer,'Открыть проект с другого ПК')
        peer.get_by_placeholder('Вставьте код',exact=False).fill(code);click(peer,'Подключить проект')
        peer.get_by_text('Выставка в парке',exact=False).first.wait_for()
        peer.locator('#liveGPU').get_by_text('Замер ',exact=False).wait_for()
        print('Mobile GPU via explicit QR permission OK',flush=True)
        wait("Object.keys(db.blobs).length===1")
        wait("Object.keys(db.shared||{}).length===2")
        wait("Object.keys(db.records?.rows||{}).length===1")
        peer.locator('.sharedFolders summary').filter(has_text='Базы приложений').click()
        click(peer,'note/QA')
        peer.get_by_label('Содержимое JSON').fill('{"text":"С телефона"}')
        click(peer,'Сохранить запись')
        wait("Object.values(db.records.rows)[0].value.text==='С телефона'")
        assert host.sync.command(dict(op='dbread',app='Shared',key='note/QA'))['value']['text']=='С телефона'
        peer.locator('.sharedFolders summary').filter(has_text='Базы приложений').click()
        print('Two way row sync from browser to ledger and back OK',flush=True)
        peer.locator('.sharedFolders summary').filter(has_text='Папки приложений').click()
        peer.get_by_label('Папка приложения',exact=True).select_option('Shared')
        peer.get_by_text('Сохранить Readme.txt').wait_for()
        assert peer.evaluate("document.documentElement.scrollWidth<=390")
        root=Path(host.sync.command(dict(op='library'))['path'])
        click(peer,'Включить автосинхронизацию папок')
        peer.get_by_text('Остановить автосинхронизацию папок').wait_for()
        wait("session.mirror")
        click(peer,'Остановить автосинхронизацию папок')
        wait("!session.mirror")
        peer.locator('.sharedFolders input[type=file]').set_input_files(dict(name='Phone.txt',mimeType='text/plain',buffer=b'From phone'))
        wait("db.catalog['Shared/Phone.txt']!=null")
        assert (root/'Shared'/'Phone.txt').read_bytes()==b'From phone'
        peer.reload()
        # Reload finishes before the local cache has necessarily loaded.
        wait("!!db?.shared?.[db.catalog?.['Shared/Readme.txt']?.[0]]")
        with ThreadPoolExecutor() as pool:
            request=pool.submit(host.sync.approval,'Desktop · Verify file',threading.Event())
            peer.get_by_text('Desktop · Verify file').wait_for()
            click(peer,'Разрешить один раз')
            request.result(timeout=7)
        print('Account file UI, report, all scopes, PC and 390px client, cache, upload, direct confirmation OK')
        own.get_by_role('button',name='Отозвать',exact=True).wait_for()
        own.locator('#close').click()
        with own.expect_popup(timeout=8000) as view:
            click(own,'Artex')
        art=view.value
        art.set_default_timeout(6000)
        art.on('pageerror',lambda e:errors.append(str(e)))
        art.on('dialog',lambda d:d.accept())
        art.on('request',lambda r:net.append(r.url[:25]) if not r.url.startswith(('http://127.0.0.1:','data:')) else None)
        art.locator('#saveText').click()
        art.get_by_text('Сохранено · Artex/',exact=False).wait_for()
        art.locator('#files').select_option(index=1)
        art.get_by_text('Текст из Mango ID',exact=True).wait_for()
        art.locator('#writeDraft').click()
        art.get_by_text('Черновик Artex · версия',exact=False).wait_for()
        art.locator('#readDraft').click()
        art.get_by_text('Открыт черновик Artex',exact=False).wait_for()
        print('Artex database draft read and write OK')
        art.locator('[data-mode=drive]').click()
        art.locator('#task').fill('Найди STL')
        art.locator('#go').click();art.locator('#remote').click()
        peer.get_by_text('Разрешить один раз').wait_for()
        assert 'Artex' in peer.locator('#permit').inner_text() and 'STL' in peer.locator('#permit').inner_text()
        click(peer,'Разрешить один раз')
        art.locator("mark").first.wait_for(timeout=6000)
        assert art.locator('mark').count()>0
        print('Artex offline, file export/import, approved one step and searched for STL OK')
        art.locator('#task').fill('Найди GLB')
        art.locator('#go').click();art.locator('#remote').click()
        peer.get_by_text('Разрешить один раз').wait_for()
        art.locator('#query').fill('other')
        click(peer,'Разрешить один раз')
        art.get_by_text('Элемент изменился',exact=False).wait_for()
        assert art.locator('#query').input_value()=='other'
        print('Artex changed target correctly rejected')
        assert not errors and not net,(errors,net)
    except Exception:
        print('Errors',errors,net,flush=True)
        if 'art' in locals() and art.locator('#answer').count():print('Artex',art.locator('#info').inner_text(),art.locator('#answer').inner_text())
        for w in [own,peer]:print(w.locator('body').inner_text().split('mangobridge://')[0][-245:])
        raise
    finally:
        copy.sync.close_event.set();host.sync.close_event.set()
        browser.close();host.sync.stop(True);h.shutdown();k.shutdown();h.server_close();k.server_close()
