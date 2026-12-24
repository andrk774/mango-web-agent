"""Real microphone path with a deterministic audio source and an isolated recording target."""
import os,sys,threading,wave,tempfile,shutil,json
from types import SimpleNamespace
from pathlib import Path
q=Path(__file__).resolve().parents[1];w=Path(os.environ['W'])
sys.path[:0]=[str(q/'app'),str(w),str(w/'tests')]
from control28_test import launch
from server import Workshop,Project,serve
from playwright.sync_api import sync_playwright
empty=SimpleNamespace(close=lambda:None)
with tempfile.TemporaryDirectory() as root,sync_playwright() as pw,launch.server(0,empty,empty) as web:
    d=Path(root);proj=d/'demo';shutil.copytree(q/'demo',proj)
    wav=d/'voice.wav'
    with wave.open(str(wav),'wb') as audio:
        audio.setparams((1,2,16000,0,'NONE',''))
        audio.writeframes(bytes(8000)+(w/'work/artex31/command.pcm').read_bytes()+bytes(110000))
    app=Workshop(Project(proj),web.server_port)
    app.dispatch(app.key,'create',b'{"title":"QA"}')
    srv=serve(app)
    for h in (srv,web):threading.Thread(target=h.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+str(wav)])
    page=b.new_page();page.set_default_timeout(16000)
    def click(label):page.get_by_role('button',name=label,exact=True).first.click()
    try:
        page.goto('http://'+srv.host+'/#'+app.key)
        click('Продиктовать комментарий')
        page.get_by_text('Проверьте расшифровку',exact=True).wait_for()
        note=page.locator('dialog textarea').input_value()
        print('Capture -> Web Agent -> Vosk:',repr(note))
        assert 'громче' in note.lower()
        assert not next(iter(app.p.load()['tasks'].values()))['comments']
        page.locator('dialog textarea').fill('Отредактированный текст');click('Вставить')
        assert not next(iter(app.p.load()['tasks'].values()))['comments']
        click('Добавить');page.get_by_text('Отредактированный текст',exact=True).first.wait_for()
        assert list(next(iter(app.p.load()['tasks'].values()))['comments'].values())==['Отредактированный текст']
        print('Voice preview and separate approval OK')
        target=b.new_page();target.route('**/*',lambda r:r.fulfill(body='<html><body><button>Go</button><button>Go</button><input type=password value="secret" placeholder="Hidden"><label>Email<input value="confidential data" /></label></body></html>',content_type='text/html'))
        target.goto('https://example.org/doc')
        target.add_script_tag(content=(q/'TabReview/recorder.js').read_text().replace("mode:'closed'","mode:'open'"))
        assert target.evaluate('recordHere(location.href)')
        target.locator('body button').nth(1).click()
        target.locator('input').first.click()
        target.locator('input').last.click()
        with target.expect_download() as down:target.get_by_role('button',name='Сохранить',exact=True).click()
        data=json.loads(down.value.path().read_text())
        assert len(data['steps'])==2 and data['steps'][0]['which']==2 and data['steps'][1]['value']=='Пример'
        assert all(x not in str(data) for x in ('secret','Hidden','confidential'))
        assert target.evaluate('recordHere(location.href)')
        target.evaluate("history.pushState({},'', '/new')")
        target.wait_for_timeout(300)
        assert target.evaluate('!globalThis.mangoEnd')
        print('Browser recorder, no passwords, duplicate, changed URL OK')
    except Exception:
        print(page.locator('body').inner_text()[-210:]);raise
    finally:
        b.close();web.shutdown();srv.shutdown();srv.server_close()
