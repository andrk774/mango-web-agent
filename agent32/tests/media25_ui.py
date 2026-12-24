"""Exercise a real localhost player using a short local video in a temporary library."""
import base64,json,os,tempfile,threading,subprocess
from pathlib import Path
from unittest.mock import patch
from desk20_ui import ROOT,sync_playwright,portable,make,errors,expect
from desk20 import lab23,video25,torrent25
from desk20.sync21 import Sync

def exercise(browser,app,folder,src):
    p=make(browser)
    p.goto('http://'+app.authority+'/')
    box=p.locator('#desktop20')
    def el(name): return box.locator('#'+name)
    def click(name): el(name).click()
    box.locator('[data-go="hub24"]').first.click()
    click('hub-create')
    el('kind24').select_option('telegram')
    expect(el('mine25')).to_be_visible()
    el('kind24').select_option('tgpublic')
    expect(el('mine25')).to_be_hidden()
    click('hub-media')
    click('history25')
    item=dict(title='Учебное видео',titleUrl='https://www.youtube.com/watch?v=aqz-KE-bpKQ',time='2025-10-15T12:02:01Z')
    el('takeout25').set_input_files(dict(name='watch-history.json',mimeType='application/json',buffer=json.dumps([item]).encode()))
    expect(el('cards24')).to_contain_text(item['title'])
    click('card25-0')
    expect(el('url25')).to_have_value(item['titleUrl'])
    click('torrent25')
    lt=torrent25.engine()
    fs=lt.file_storage()
    fs.add_file(src.name,src.stat().st_size)
    doc=lt.create_torrent(fs,16384,lt.create_torrent.v1_only)
    lt.set_piece_hashes(doc,str(src.parent))
    raw=lt.bencode(doc.generate())
    el('file25').set_input_files(dict(name='sample.torrent',mimeType='application/x-bittorrent',buffer=raw))
    expect(el('pick25')).to_contain_text(src.name)
    click('none25');expect(el('size25')).to_contain_text('0 / 1')
    click('all25');click('addT25')
    expect(el('jobs25')).to_contain_text('В очереди')
    click('pause25-0');expect(el('jobs25')).to_contain_text('Пауза')
    click('forget25-0')
    click('video25')
    el('url25').fill('https://example.org/sample.mp4')
    click('addV25')
    expect(el('jobs25')).to_contain_text('В очереди')
    def copy(spec,dst,progress,stop):
        path=dst/src.name
        path.write_bytes(src.read_bytes())
        return [path]
    with patch.object(video25,'direct',side_effect=copy):
        assert app.lab.hub.media.step()
    click('refresh25')
    click('play25-0-0')
    node=el('player25').locator('video')
    node.evaluate('(v)=>{v.muted=true;return v.play()}')
    p.wait_for_timeout(990)
    t,w,h=node.evaluate('v=>[v.currentTime,v.videoWidth,v.videoHeight]')
    assert t>.2 and w and h,(t,w,h)
    print('PASS playback',t,w,h,flush=True)
    if os.environ.get('MANGO_TEST_SCREEN'):
        p.screenshot(path=os.environ['MANGO_TEST_SCREEN'])
    with p.expect_download() as download:
        el('jobs25').locator('a').first.click()
    assert download.value.path().read_bytes()==src.read_bytes()
    p.set_viewport_size(dict(width=390,height=844))
    assert el('hubPanel').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    p.close()
    print('PASS Takeout, torrent file picker, pause, forget, save, mobile',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as folder:
        d=Path(folder)
        if os.environ.get('MANGO_TEST_VIDEO'):
            src=Path(os.environ['MANGO_TEST_VIDEO']).resolve()
        else:
            src=d/'sample.webm'
            subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=green:s=384x216:d=3','-c:v','libvpx',str(src)],check=True)
        with portable(0,sync=Sync(d,background=False),lab=lab23.Lab(d,background=False)) as app:
            threading.Thread(target=app.serve_forever,daemon=True).start()
            try:
                browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
                exercise(browser,app,d,src)
                browser.close()
            finally:app.shutdown()
    assert not errors,errors
