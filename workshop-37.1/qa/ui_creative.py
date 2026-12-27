"""Browser acceptance for Creative. Requires local Chromium, Playwright, Pillow, PyMuPDF, ffmpeg and ffprobe."""
from pathlib import Path
import io,os,subprocess,sys,tempfile,struct,json,wave,math,shutil
from playwright.sync_api import sync_playwright,expect
from PIL import Image,ImageDraw,ImageFont
import fitz

root=Path(__file__).resolve().parents[1]
def inputs(t):
    img=Image.new('RGB',(970,500),'white')
    font=ImageFont.truetype(os.environ.get('MANGO_FONT','DejaVuSans.ttf'),72)
    ImageDraw.Draw(img).text((70,170),'MANGO TEST 123',font=font,fill='black')
    img.save(t/'scan.png')
    with wave.open(str(t/'test.wav'),'wb') as w:
        w.setparams((1,2,16000,0,'NONE','NONE'))
        w.writeframes(b''.join(struct.pack('<h',int(math.sin(n*.11)*(9000 if n>3000 else 8))) for n in range(24000)))
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x240:rate=20:duration=1.5','-i',str(t/'test.wav'),'-c:v','libvpx','-c:a','libopus',str(t/'clip.webm')],check=True)
    tags=[(256,4,8),(257,4,6),(258,3,16),(259,3,1),(262,3,32803),(273,4,134),(277,3,1),(278,4,6),(279,4,96),(33422,1,0x02010100)]
    (t/'tiny.dng').write_bytes(b'II*\x00\x08\x00\x00\x00'+struct.pack('<H',len(tags))+b''.join(struct.pack('<HHII',tag,typ,4 if typ==1 else 1,v) for tag,typ,v in tags)+bytes(4)+b'\x00\x7f'*48)

def run(t,pg,url):
    origin=url.split('/hub37')[0]
    errors=[]
    def route(r):
        if r.request.url.startswith((origin+'/','data:','blob:')):r.continue_()
        else:errors.append('external connection');r.abort()
    pg.route('**/*',route)
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.on('console',lambda m:print(m.text[:155],flush=True) if m.type=='error' else None)
    pg.on('dialog',lambda d:d.accept())
    pg.set_default_timeout(8000)
    def until(expression):
        for _ in range(100):
            if pg.evaluate(expression):return
            pg.wait_for_timeout(90)
        raise AssertionError(expression)
    def tap(i):pg.click('#cr'+i)
    def section(name):pg.click('[data-cr="'+name+'"]')
    def field(i):return pg.locator('#cr'+i)
    def file(i,fn):
        with pg.expect_file_chooser() as fc:tap(i)
        fc.value.set_files(t/fn)
    def get(i,fn):
        with pg.expect_download(timeout=90000) as dl:tap(i)
        dl.value.save_as(t/fn)
        assert (t/fn).stat().st_size>100
        return t/fn
    def log(msg):
        print('OK',msg,flush=True)
        assert not errors,errors
    def snap(name):
        if os.getenv('MANGO_IMAGES'):
            pg.screenshot(path=Path(os.environ['MANGO_IMAGES'])/(name+'.png'))
    pg.goto(url)
    pg.wait_for_selector('.card')
    pg.click('[data-page="creative"]')
    until("document.querySelector('#crArt').getContext('2d').getImageData(0,0,1,1).data[3]>0")
    snap('Studio')
    export=get('Out','cover.png')
    im=Image.open(export)
    assert im.size==(1440,960) and im.getpixel((12,12))!=im.getpixel((710,550))
    log('default design')
    tap('Type');field('Txt').fill('Проба <&/>');field('Txt').blur()
    tap('Undo');tap('Redo')
    field('Tool').select_option('curve')
    p=field('Art').bounding_box()
    pg.mouse.move(p['x']+40,p['y']+25);pg.mouse.down();pg.mouse.move(p['x']+100,p['y']+80,steps=10);pg.mouse.up()
    field('Format').select_option('SVG')
    svg=get('Out','test.svg').read_text()
    assert '&lt;&amp;/&gt;' in svg and 'Q' in svg
    tap('Plus');field('Template').select_option(label='Чистый лист')
    file('Photo','tiny.dng')
    expect(field('Layers')).to_contain_text('Фото')
    field('Format').select_option('PNG')
    im=Image.open(get('Out','dng.png'));assert 160<im.getpixel((720,480))[0]<210,im.getpixel((720,480))
    file('Photo','scan.png');expect(field('Count')).to_have_text('3 / 70')
    field('Format').select_option('PDF')
    assert len(fitz.open(get('Out','deck.pdf')))==2
    log('SVG, undo, curve, RAW, images and multi-page PDF')
    section('Board');field('Task').fill('Проверить сканы');tap('AddTask')
    pg.get_by_role('button',name='Начать',exact=True).click()
    assert 'В работе' in get('Report','tasks.csv').read_text()
    tap('Save');expect(field('Status')).to_have_text('Сохранено в профиле')
    pg.reload();pg.wait_for_selector('.card');pg.click('[data-page="creative"]');tap('Projects')
    expect(field('Open')).to_be_enabled();tap('Open');expect(field('Num')).to_have_text('1 / 2')
    section('Board');expect(field('Kanban')).to_contain_text('Проверить сканы')
    section('Flow');tap('Gen');expect(field('Accept')).to_be_enabled();tap('Accept')
    section('Flow');tap('Run');expect(field('Num')).to_have_text('4 / 4')
    tap('Projects');get('Json','example.mango-art');tap('Projects')
    tap('Depot');expect(pg.locator('#alert')).to_contain_text('Автономном центре')
    tap('Vault');pg.locator('.o-entry button').filter(has_text='В студию').first.click()
    expect(field('Layers')).to_contain_text('Фото')
    log('persistence, tasks, chain, library roundtrip')
    tap('Prev')
    section('Material');pg.wait_for_timeout(550);snap('PBR')
    edge=int(os.getenv('MANGO_TEST_EDGE','2048'))
    field('MapSize').select_option(str(edge))
    data=get('Glb','material.glb').read_bytes()
    assert struct.unpack_from('<4sII',data)==(b'glTF',2,len(data))
    size=struct.unpack_from('<I',data,12)[0]
    meta=json.loads(data[20:20+size])
    assert meta['accessors'][0]['count']==4 and meta['accessors'][3]['count']==6
    m=meta['materials'][0]
    assert m['normalTexture']['index']==1 and m['pbrMetallicRoughness']['metallicRoughnessTexture']['index']==2
    for img in meta['images']:
        view=meta['bufferViews'][img['bufferView']]
        start=28+size+view['byteOffset']
        im=Image.open(io.BytesIO(data[start:start+view['byteLength']]))
        assert im.size==(edge,edge);im.verify()
    log('GLB and three textures, side '+str(edge))
    section('Sound');file('Audio','test.wav')
    expect(field('Stats')).to_contain_text('Гц');tap('Process')
    with wave.open(str(get('Wav','result.wav'))) as wav:
        data=wav.readframes(wav.getnframes())
        assert max(struct.unpack('<%dh'%(len(data)//2),data))>23000
    log('audio, WAV')
    section('Film');file('AddFilm','clip.webm')
    expect(field('Clips')).to_contain_text('clip.webm')
    field('From').fill('0.2');field('From').blur()
    field('To').fill('1.3');field('To').blur()
    field('Caption').fill('Mango');field('Caption').blur()
    film=get('Record','movie.webm')
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',film]))['streams']
    assert set(v['codec_type'] for v in streams)=={'audio','video'}
    out=subprocess.check_output(['ffmpeg','-loglevel','error','-i',film,'-vn','-f','s16le','-ac','1','-'])
    assert len(out)>24000 and max(out)>128
    log('video trim, audio and WebM')
    section('Scan');file('Paper','scan.png');expect(field('Recognize')).to_be_enabled();tap('Recognize')
    expect(field('Progress')).to_contain_text('Готово',timeout=45000)
    assert 'MANGO' in field('Ocr').input_value()
    field('Search').fill('Mango');expect(field('Matches')).to_contain_text('Стр. 1')
    assert len(fitz.open(get('Pdf','scan.pdf')))==1
    tap('Office');expect(pg.locator('#office')).to_be_visible()
    log('OCR, search, PDF to office')
    pg.click('[data-page="creative"]')
    section('Scan');tap('Camera')
    until("document.querySelector('#crLive').videoWidth>0")
    tap('Shot');assert pg.evaluate("!document.querySelector('#crLive').srcObject")
    tap('Turn');tap('Bw');tap('Left');tap('Right')
    assert len(fitz.open(get('Pdf','two.pdf')))==2
    log('simulated camera, rotate, page ordering')
    pg.click('[data-page="creative"]')
    pg.set_viewport_size({'width':380,'height':860})
    for name in ('Design','Film','Sound','Material','Scan','Flow','Board'):
        section(name);assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        if name=='Design':snap('Mobile')
    log('mobile layout and no external requests')
    tap('Projects');file('Import','example.mango-art')
    expect(field('Num')).to_have_text('1 / 4')
    tap('Save')
    expect(field('Status')).to_have_text('Сохранено в профиле')
    log('file project import')
    if os.getenv('CREATIVE_MODEL'):
        section('Flow');field('Engine').select_option(index=1);tap('Gen')
        expect(field('Accept')).to_be_enabled(timeout=150000)
        print(field('AiState').inner_text()[:230]);tap('Accept');log('GGUF')

def main():
    with tempfile.TemporaryDirectory() as temp:
        t=Path(temp).resolve();(t/'project').mkdir();inputs(t)
        cmd=[os.getenv('MANGO_SERVER_PY',sys.executable),'-I','-B','app/server.py','--hub','--no-browser','--device-only','--project',str(t/'project')]
        if os.getenv('CREATIVE_MODEL'):cmd+=['--model',os.environ['CREATIVE_MODEL']]
        env=dict(os.environ,MANGO36_HOME=str(t/'home'),MANGO_DEVICE_ONLY='1');env.pop('MANGO_SHELF',None)
        proc=subprocess.Popen(cmd,cwd=root,env=env,stdout=subprocess.PIPE)
        try:
            url=proc.stdout.readline().decode().strip()
            assert 'hub37.html#' in url
            with sync_playwright() as pw:
                b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-background-networking','--disable-extensions','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
                pg=b.new_page(viewport={'width':1450,'height':1000},service_workers='block')
                try:run(t,pg,url)
                except Exception:
                    print('Notice',pg.locator('#alert').inner_text()[:180],pg.locator('#crProgress').text_content(),pg.locator('#crAiState').text_content()[:120]);raise
                finally:b.close()
        finally:
            proc.terminate();proc.wait(timeout=8)
if __name__=='__main__':main()
