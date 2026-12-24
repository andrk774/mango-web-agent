"""Mango 22. No external access or real personal files."""
import tempfile,threading
from pathlib import Path
from desk20_ui import sync_playwright,expect,portable,make,errors,ROOT

out=ROOT/'work/v22'
out.mkdir(exist_ok=True,parents=True)

def test(p):
    one=p.locator('#desktop20').locator
    def el(name):return one('#'+name)
    def click(name):el(name).click()
    def save(name):
        with p.expect_download() as dl:click(name)
        return dl.value.path().read_bytes()
    p.evaluate("""async()=>{await new Promise((resolve,reject)=>{
      const req=indexedDB.open('mango-desktop-files',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('files',{keyPath:'path'});
      req.onsuccess=()=>{req.result.close();resolve()};
      req.onerror=reject})}""")
    one('[data-go="work22"]').first.click()
    expect(el('repoGrid').locator('article')).to_have_count(58)
    p.screenshot(path=out/'GitHub.png',full_page=False)
    el('repoSearch').fill('rclone')
    expect(el('repoGrid').locator('article')).to_have_count(1)
    one('[data-star22]').first.click()
    assert b'https://github.com/rclone/rclone' in save('repoSave')
    click('repoBrain')
    expect(el('text')).to_have_value(__import__('re').compile('.*rclone.*',__import__('re').S))
    click('brand');one('.vaultLink').click()
    raw='План поездки\\n- [ ] Купить билет в Казань'.replace('\\n','\n').encode()
    el('vPicker').set_input_files(dict(name='План.md',mimeType='text/markdown',buffer=raw))
    expect(el('vaultStats')).to_contain_text('Файлов · 1')
    click('openTools')
    el('flowSource').select_option('both');el('flowQ').fill('Казань');el('flowAction').select_option('tasks')
    click('flowSave');click('flowRun')
    expect(el('excerpts')).to_have_value('[1] План.md\n- [ ] Купить билет в Казань')
    assert 'Казань' in save('flowMD').decode()
    p.screenshot(path=out/'Artex.png',full_page=True)
    click('work-safe')
    pw='Mango example password'
    el('new22').fill(pw);el('again22').fill(pw)
    blob=save('create22')
    assert blob.startswith(b'MANGO22A') and raw not in blob and 'План.md'.encode() not in blob
    one('#wTabs [data-go="vault"]').click();click('vAll');click('vDelete')
    expect(el('vaultStats')).to_contain_text('Файлов · 0')
    p.reload();one('.vaultLink').click();click('vSecurity')
    expect(el('recycle22')).to_contain_text('План.md')
    click('undo22-0')
    expect(el('recycle22')).to_contain_text('Нет удалённых')
    one('#wTabs [data-go="vault"]').click()
    expect(el('vaultStats')).to_contain_text('Файлов · 1')
    with p.expect_download() as dl:one('[data-vload]').first.click()
    assert dl.value.path().read_bytes()==raw
    click('vAll');click('vDelete')
    expect(el('vaultStats')).to_contain_text('Файлов · 0')
    click('vSecurity')
    def load(password,data):
        el('file22').set_input_files(dict(name='Backup.mango',mimeType='application/octet-stream',buffer=data))
        el('pass22').fill(password);click('restore22')
    load('wrong',blob)
    expect(el('backupState')).to_contain_text('Неверный пароль')
    load(pw,blob[:-1]+bytes([blob[-1]^1]))
    expect(el('restore22')).to_be_enabled()
    expect(el('backupState')).to_contain_text('Неверный пароль')
    load(pw,blob)
    expect(el('message')).to_contain_text('В архиве сохранено · 1')
    p.set_viewport_size({'width':360,'height':790})
    for key in ['safe','memory','github']:
        click('work-'+key);expect(el('wMain')).to_be_visible()
        if key=='safe':expect(el('create22')).to_be_visible()
        assert all(el(n).evaluate('e=>e.scrollWidth<=e.clientWidth+1') for n in ['canvas','main','body','wMain']),key
    el('repoStars').check()
    expect(el('repoGrid').locator('article')).to_have_count(1)
    p.screenshot(path=out/'Mobile22.png',full_page=True)
    print('PASS GitHub, favorites, Markdown, workflow, notes, trash, wrong password, damaged backup, restore, mobile')

if __name__=='__main__':
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as d:
        from desk20.sync21 import Sync
        with portable(0,sync=Sync(Path(d),background=False)) as app:
            threading.Thread(target=app.serve_forever,daemon=True).start()
            try:
                b=pw.chromium.launch(executable_path='/usr/bin/chromium')
                p=make(b);url='http://'+app.authority+'/'
                seen=[]
                p.on('request',lambda r:seen.append(r.url) if r.url.startswith('http') else None)
                p.goto(url);test(p)
                assert all(u.startswith(url) for u in seen)
                p.close();b.close()
            finally:app.shutdown()
    assert not errors,errors

