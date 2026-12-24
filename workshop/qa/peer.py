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
        with socket.socket() as s:
            s.bind(('127.0.0.1',0));p=s.getsockname()[1]
        own.get_by_label('Адрес ПК').fill('127.0.0.1');own.get_by_label('Порт').fill(str(p));click(own,'Запустить синхронизацию')
        own.get_by_label('Устройство',exact=True).fill('Планшет')
        own.locator('dialog select').select_option('edit')
        own.locator('dialog input[type=checkbox]').first.check()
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
        wait("Object.keys(db.blobs).length===1")
        peer.locator('.card').filter(has_text='Выставка в парке').click()
        peer.get_by_label('План',exact=True).fill('Установить вывеску');click(peer,'Сохранить правки')
        wait('db.seq===1 && db.queue.length===0')
        assert api('state')['tasks'][task['id']]['plan']=='Установить вывеску'
        peer.wait_for_timeout(240)
        assert peer.evaluate('document.documentElement.scrollWidth')==390
        peer.evaluate('scrollTo(0,0)')
        peer.screenshot(path=q/'qa/sync-mobile.jpg',quality=88)
        click(peer,'‹ Все задачи');click(peer,'Приостановить обмен')
        peer.locator('.card').filter(has_text='Выставка в парке').click()
        peer.get_by_label('План',exact=True).fill('Несохранённый текст')
        peer.get_by_placeholder('Комментарий').fill('Из копии без сети');click(peer,'Добавить комментарий')
        wait("db.queue.length===1")
        assert peer.get_by_label('План',exact=True).input_value()=='Несохранённый текст'
        peer.get_by_label('План',exact=True).fill('Установить вывеску в парке');click(peer,'Сохранить правки')
        wait("db.queue.length===2")
        def card():return api('state')['tasks'][task['id']]
        api('save',**task,token=card()['token'],plan='Сегодня 🥭 Установить вывеску')
        peer.reload();wait('db?.seq===3 && !db.queue.length')
        assert card()['conflicts'] and card()['plan']=='Сегодня 🥭 Установить вывеску'
        assert list(api('state')['tasks'][task['id']]['comments'].values())==['Из копии без сети']
        own.get_by_role('button',name='Отозвать',exact=True).wait_for()
        own.screenshot(path=q/'qa/sync-desktop.jpg',quality=85)
        own.locator('#close').click();own.reload()
        own.locator('#list .task').filter(has_text='Выставка в парке').click()
        click(own,'Разобрать изменения с устройств')
        click(own,'Вставить объединённый текст')
        merged='Сегодня 🥭 Установить вывеску в парке'
        assert own.get_by_label('Свой вариант').input_value()==merged and card()['plan']!=merged
        assert own.evaluate('MangoDirect.suggest({field:"plan",base:"ABC",local:"AXC",other:"AYC"})') is None
        click(own,'Сохранить свой вариант')
        own.get_by_role('button',name='Вставить объединённый текст').wait_for(state='detached')
        assert card()['plan']==merged and not card()['conflicts']
        untouched=api('state')['tasks'][earlier['id']]
        assert not untouched['plan'] and not untouched['comments']
        print('Yjs Direct: offline edits and overlap, explicit merge, Unicode OK')
        click(own,'Mango ID')
        click(own,'Отозвать');peer.get_by_text('Доступ отозван',exact=False).wait_for()
        print('390px peer, cached source, edit, offline queue across reload, revoke OK')
        assert not net and not errors,(net,errors)
    except Exception:
        print('Errors',errors,net)
        for win in [own,peer]:print(win.locator('body').inner_text()[-260:].replace('mangobridge://','[code]')[:130])
        raise
    finally:
        browser.close();host.sync.stop(True);h.shutdown();k.shutdown();h.server_close();k.server_close()
