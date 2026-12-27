"""Exercise the real workstation in a temporary profile, including a server restart."""
import os,sys,struct,tempfile,subprocess,json
from pathlib import Path
from contextlib import contextmanager
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
SHOTS=os.getenv('MANGO_SHOTS')

@contextmanager
def server(project,profile):
    env=dict(os.environ,MANGO36_HOME=str(profile),MANGO_DEVICE_ONLY='1')
    p=subprocess.Popen([sys.executable,'-I','-B','app/server.py','--hub','--no-browser',
                       '--device-only','--project',str(project)],cwd=ROOT,env=env,stdout=subprocess.PIPE)
    try:
        url=p.stdout.readline().decode().strip()
        assert '/hub37.html#' in url
        yield url
    finally:
        p.terminate();p.wait(timeout=10)
        p.stdout.close()

def shot(page,name):
    if SHOTS:page.screenshot(path=Path(SHOTS)/(name+'.png'),animations='disabled')

def make_trace(ng):
    data=b'\0'*12+b'\x08\x00\x45'+b'\0'*8+b'\x06'+b'\0'*10
    n=len(data)
    if not ng:
        return struct.pack('<IHHIIII',0xa1b2c3d4,2,4,0,0,65000,1)+struct.pack('<IIII',1764000000,0,n,n)+data
    def block(k,b):
        size=len(b)+12
        return struct.pack('<II',k,size)+b+struct.pack('<I',size)
    return (block(0x0a0d0d0a,struct.pack('<IHHq',0x1a2b3c4d,1,0,-1))+
            block(1,struct.pack('<HHI',1,0,65535))+
            block(6,struct.pack('<IIIII',0,400000,10,n,n)+data+b'\0\0'))

def run():
    with tempfile.TemporaryDirectory() as t,sync_playwright() as pw:
        base=Path(t).resolve()
        project=base/'Демо';project.mkdir()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--disable-background-networking'])
        errors=[]
        for again in [False,True]:
            with server(project,base/'profiles') as url:
                p=browser.new_page(viewport=dict(width=1280,height=900),service_workers='block')
                p.set_default_timeout(8000)
                def route(r):
                    if r.request.url.startswith((url.split('/hub37')[0]+'/', 'blob:', 'data:')):return r.continue_()
                    errors.append(r.request.url);r.abort()
                p.route('**/*',route)
                p.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
                p.on('pageerror',lambda e:errors.append(str(e)))
                p.on('dialog',lambda d:d.accept())
                p.goto(url)
                p.wait_for_function('()=>!!window.desktop373&&!!state37')
                p.click('[data-page="suite"]')
                tool=lambda v:p.click('[data-tool="'+v+'"]')
                el=lambda v:p.locator('[data-m3="'+v+'"]')
                expect(el('url')).to_be_visible()
                if again:
                    el('journal').click();expect(el('log')).to_contain_text('Справочник')
                    tool('prices');expect(el('catalog')).to_contain_text('Книга')
                    p.click('[data-page=business]');expect(p.locator('#bzRows')).to_contain_text('Проверка')
                    p.close();continue
                el('url').fill('https://example.org/');el('brand').fill('Справочник')
                el('journal').click()
                for k,v in [('source','Сохранённый ответ'),('query','Где искать?'),('answer','Справочник https://example.org/')]:el(k).fill(v)
                el('add').click()
                expect(el('log')).to_contain_text('Справочник')
                shot(p,'GeoRank')
                tool('prices');el('input').fill('sku;barcode;name;cost;price;qty\n01;0005;Книга;20;30;10')
                el('preview').click();el('confirm').click()
                expect(el('catalog')).to_contain_text('Книга')
                expect(p.locator('.mx-write')).to_be_empty()
                shot(p,'Catalog')
                tool('network')
                f=p.locator('.mx-card input[type=file]')
                for suffix in ['pcap','pcapng']:
                    f.set_input_files(dict(name='demo.'+suffix,mimeType='application/octet-stream',buffer=make_trace(suffix=='pcapng')))
                    expect(p.locator('.mx-summary')).to_contain_text('TCP')
                    expect(p.locator('.mx-summary')).to_contain_text('34 Б')
                    f.set_input_files(dict(name='short.'+suffix,mimeType='application/octet-stream',buffer=make_trace(suffix=='pcapng')[:-2]))
                    expect(p.locator('.mx-summary')).to_contain_text('Неполная')
                p.get_by_text('Показать пример',exact=True).click()
                expect(p.locator('.mx-summary')).to_contain_text('Повторов TCP по меткам CSV · 1')
                shot(p,'Delivery')
                for width in [320,390,768,1280]:
                    p.set_viewport_size(dict(width=width,height=900))
                    for item in ['player','care','prices','geo','network','cache']:
                        tool(item)
                        assert p.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"),(width,item)
                p.locator('.mx-choice input').first.check()
                p.get_by_text('Очистить выбранное',exact=True).click()
                tool('network');expect(p.locator('.mx-summary')).to_be_empty()
                p.click('#strip373');expect(p.locator('.mx-summary')).to_be_attached()
                packet='Mango CRM 37.3\n'+json.dumps(dict(id='b'*32,item=dict(name='Проверка',service='Приём',contact='123',status='book',duration=30,amount='155',start='2027-04-01T12:30')))
                p.evaluate('packet=>MangoBusiness.receive(packet)',packet)
                expect(p.locator('#bzName')).to_have_value('Проверка')
                p.click('#bzSave');expect(p.locator('#bzRows')).to_contain_text('Проверка')
                p.get_by_text('Карточка → в письмо',exact=True).click()
                expect(p.locator('#pTitle')).to_have_value('Mango CRM · Проверка')
                assert json.loads(p.locator('#pBody').input_value().split('\n',1)[1])['id']=='b'*32
                p.close()
        browser.close()
        assert not errors,errors
        print('PASS GeoRank, pricing, PCAP/PCAPNG, bad files, CSV, 24 responsive views, cache, mail, CRM, restart, no external requests')

if __name__=='__main__':run()
