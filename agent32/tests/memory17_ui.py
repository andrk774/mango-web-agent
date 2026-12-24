"""No real vault or system accounts required."""
from daily94_ui import ROOT, server, base, sync_playwright, expect
import tempfile, zipfile, sys
from pathlib import Path

sys.path.insert(0,str(ROOT/'memory17'))
import mango_memory as mm
output=ROOT/'work'/'memory17'
output.mkdir(parents=True,exist_ok=True)
fixture=ROOT/'memory17'/'Vault'/'10 Projects'/'Mango-Forma.md'
def test_processor():
    with tempfile.TemporaryDirectory() as t:
        root=Path(t)
        inbox=root/'00 Inbox'
        inbox.mkdir()
        item=inbox/'Text.md'
        item.write_text('Тест\nПроверить файл',encoding='utf8')
        duplicate=inbox/'Duplicate.md'
        duplicate.write_bytes(item.read_bytes())
        assert mm.process(root)==(1,1,0)
        assert mm.process(root)==(0,2,0)
        duplicate.write_text('Текст 2',encoding='utf8')
        assert mm.process(root)==(1,1,0)
        assert len(list((root/'20 Memory'/'Review').glob('*.md')))==2
        assert item.read_text()=='Тест\nПроверить файл'
        assert mm.process(root,'empty',lambda _: '')==(0,0,2)

def check(p,local):
    p.set_input_files('#mv-import',[{'name':fixture.name,'mimeType':'text/markdown','buffer':fixture.read_bytes()},
                                    {'name':'other.md','mimeType':'text/markdown','buffer':b'PrivateUnselected <b>bold</b>'}])
    expect(p.locator('#mv-stats')).to_contain_text('2 заметок')
    expect(p.locator('#mv-list b')).to_have_count(0)
    p.fill('#mv-search','Астра')
    expect(p.locator('#mv-list input')).to_have_count(1)
    p.locator('#mv-list input').check()
    p.click('#mv-prepare')
    text=p.input_value('#mv-context')
    assert 'Астра' in text and 'PrivateUnselected' not in text
    p.fill('#mv-question','Как называется проект?')
    with p.expect_download() as d:p.click('#mv-download')
    assert 'Как называется проект?' in d.value.path().read_text()
    if not local:
        expect(p.locator('#mv-ask')).to_be_enabled(timeout=20000)
        p.once('dialog',lambda d:d.dismiss())
        p.click('#mv-ask')
        expect(p.locator('#mv-answer')).to_have_text('Передача отменена.',timeout=20000)
    for width in [360,1310]:
        p.set_viewport_size({'width':width,'height':850})
        p.wait_for_timeout(200)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if not local:p.screenshot(path=output/f'Memory-{width}.png',full_page=True)
    p.click('#mv-close')
    expect(p.locator('#mv-context')).to_have_value('')
    p.fill('#mv-title','Демонстрация')
    p.fill('#mv-draft','Новые идеи для Forma')
    with p.expect_download() as d:p.click('#mv-saveas')
    assert 'Новые идеи' in d.value.path().read_text()
    # Exercise the browser directory API through an isolated origin-private folder.
    if not local:
        p.evaluate("""async()=>{const root=await navigator.storage.getDirectory();
        window.showDirectoryPicker=async()=>({entries:root.entries.bind(root),requestPermission:async()=>'granted',name:'Test',getDirectoryHandle:root.getDirectoryHandle.bind(root)})}""")
        p.click('#mv-open')
        expect(p.locator('#mv-save')).to_be_enabled()
        p.click('#mv-save')
        expect(p.locator('#mv-msg')).to_contain_text('Записано и проверено')
        p.click('#mv-reload')
        expect(p.locator('#mv-list')).to_contain_text('Новые идеи')

if __name__=='__main__':
    test_processor()
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/chromium')
        errors=[]
        with server(tmp):
            p=b.new_page()
            p.on('pageerror',lambda e:errors.append(str(e)))
            calls=[]
            p.on('request',lambda r:calls.append(r.post_data or ''))
            p.goto(base+'#vault')
            check(p,False)
            assert not any('PrivateUnselected' in s or 'Астра' in s for s in calls)
            p.close()
        p=b.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        requests=[]
        p.on('request',lambda r:requests.append(r.url))
        with zipfile.ZipFile(ROOT/'public'/'Mango-Memory.zip') as z:
            p.set_content(z.read('Mango-Memory/Mango-Memory.html').decode())
        check(p,True)
        assert not errors and not requests,(errors,requests)
        b.close()
        print('PASS Web Agent + isolated HTML, read/write, selection, local processing')

