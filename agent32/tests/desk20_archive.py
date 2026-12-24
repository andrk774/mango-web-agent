"""Exercise local file retention and the Telegram transfer UI without sending any data."""
import json
import tempfile
import threading
import zipfile
from pathlib import Path
from desk20_ui import sync_playwright, expect, portable, make, out, errors, server, base


def exercise(p, folder, reload=True):
    panel = p.locator('#desktop20')
    one = panel.locator
    def click(key):
        one('#' + key).click()
    def home():
        click('brand')
        one('.vaultLink').click()
    def count(n):
        expect(one('#vaultStats')).to_contain_text('Файлов · ' + str(n) + ' ·')
    def add(body):
        one('#vPicker').set_input_files({'name':'Заметка.txt','mimeType':'text/plain','buffer':body})
    home()
    count(0)
    add(b'archived')
    count(1)
    add(b'archived')
    expect(one('#message')).to_contain_text('Повторов пропущено · 1')
    count(1)
    add(b'changed')
    count(2)
    expect(one('#vList')).to_contain_text('Заметка (2).txt')
    click('vTelegram')
    one('#vExport').set_input_files(folder)
    expect(one('#vPending')).to_contain_text('Нет в папке · 1')
    expect(one('#vList')).not_to_contain_text('unrelated')
    expect(one('#vList')).not_to_contain_text('result.json')
    expect(one('#vList')).not_to_contain_text('private')
    expect(one('#vSave')).to_be_disabled()
    one('#vList input').first.check()
    click('vSave')
    count(3)
    if reload:
        p.reload()
        one('.vaultLink').click()
        count(3)
    one('#vSource').select_option(label='Telegram')
    expect(one('#vList input')).to_have_count(1)
    one('#vList [data-view]').first.click()
    expect(one('#reader')).to_contain_text('file123')
    click('dismiss')
    click('vAll')
    click('vSend')
    expect(one('#webTelegram')).to_have_attribute('href','https://web.telegram.org/a/')
    with p.expect_download() as f:
        click('saveShare')
    assert f.value.path().read_bytes()==b'file123'
    if not reload:
        return
    click('stopSend')
    one('#vSource').select_option('')
    click('vAll')
    with p.expect_download() as f:
        click('vZip')
    with zipfile.ZipFile(f.value.path()) as z:
        assert set(z.namelist())=={'Заметка.txt','Заметка (2).txt','files/one.txt'}
        assert z.read('Заметка.txt')==b'archived'
        assert z.read('Заметка (2).txt')==b'changed'
        assert z.read('files/one.txt')==b'file123'
    # Only the OS share chooser is simulated. No external application receives data.
    p.evaluate("""() => {
      Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files.length===1});
      Object.defineProperty(navigator,'share',{configurable:true,value:async ({files})=>{window.transfer=files[0]}});
    }""")
    click('vSend')
    expect(one('#systemShare')).to_be_enabled()
    p.screenshot(path=out/'Archive.png',full_page=True)
    click('systemShare')
    assert p.evaluate('transfer.name')=='Mango-Files.zip'
    assert p.evaluate('transfer.size')==f.value.path().stat().st_size
    p.evaluate('''() => {
      Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files.every(f=>f.type!=='application/zip')});
      Object.defineProperty(navigator,'share',{configurable:true,value:async ({files})=>{window.transfer=files[0];window.filenames=files.map(f=>f.name)}});
    }''')
    click('vSend')
    expect(one('#systemShare')).to_contain_text('по отдельности')
    click('systemShare')
    assert sorted(p.evaluate('filenames'))==sorted(['Заметка.txt','Заметка (2).txt','one.txt'])
    one('#vFilter').fill('one.txt')
    expect(one('#vSend')).to_be_disabled()
    click('vAll')
    click('vSend')
    click('systemShare')
    assert p.evaluate('transfer.name')=='one.txt'
    assert p.evaluate('transfer.text()')=='file123'
    p.evaluate("Object.defineProperty(navigator,'share',{value:()=>Promise.reject(new DOMException('test','AbortError'))})")
    click('systemShare')
    expect(one('#sending')).to_contain_text('отменён')
    p.set_viewport_size({'width':360,'height':800})
    for s in ['#canvas','#main','#body','#outgoing']:
        assert one(s).evaluate('e=>e.scrollWidth<=e.clientWidth+1'),s
    click('vUse')
    expect(one('#rows')).to_contain_text('files')
    one('[data-dir]').first.click()
    one('[data-check]').first.check()
    click('keep')
    expect(one('#message')).to_contain_text('Повторов пропущено · 1')
    home()
    count(3)
    click('vAll')
    click('vDelete')
    count(0)
    assert (folder/'files/one.txt').read_bytes()==b'file123'
    print('PASS retain + dedupe + collision + preview + Telegram JSON selection + ZIP + simulated share + narrow layout + delete',flush=True)


def run(b):
    with tempfile.TemporaryDirectory() as tmp,portable(0) as app:
        d=Path(tmp)/'Export'
        (d/'files').mkdir(parents=True)
        for name,value in [('one','file123'),('two','test'),('unrelated','private')]:
            (d/'files'/(name+'.txt')).write_text(value)
        obj={'chats':{'list':[{'messages':[{'text':'private','file':'files/one.txt'},{'file':'files/two.txt'},
            {'file':'files/missing.pdf'},{'file':'../other'},{'file':'files/one.txt'},{'file':'result.json'}]}]}}
        (d/'result.json').write_text(json.dumps(obj))
        threading.Thread(target=app.serve_forever,daemon=True).start()
        try:
            p=make(b)
            network=[]
            p.on('request',lambda r:network.append((r.url,r.post_data_buffer)))
            url='http://'+app.authority+'/'
            p.goto(url)
            exercise(p,d)
            assert all(u.startswith((url,'blob:','data:')) and not any(s in (data or b'') for s in [b'file123',b'private',b'archived']) for u,data in network)
            p.close()
        finally:
            app.shutdown()
        p=make(b)
        p.route(url,lambda r:r.fulfill(content_type='text/html',body='<!doctype html>'))
        p.goto(url)
        p.context.set_offline(True)
        p.set_content((out/'Mango-Desktop.html').read_text())
        exercise(p,d,False)
        p.close()
        print('PASS offline archive',flush=True)
        with server(tmp):
            p=make(b)
            p.goto(base+'#desktop')
            exercise(p,d,False)
            p.close()
            print('PASS Web Agent archive',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/chromium')
        run(b)
        b.close()
    assert not errors,errors

