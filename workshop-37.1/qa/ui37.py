import sys,os,subprocess,tempfile,threading,time,socket,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from docx import Document
from openpyxl import Workbook,load_workbook
from pptx import Presentation
from PIL import Image
import fitz
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'app'))
import speed37
art=Path(os.environ.get('HUB37_ART',os.environ['TMPDIR']))
td=Path(os.environ['TMPDIR'])
img=td/'a.png';Image.new('RGB',(20,20),'red').save(img)
f=td/'a.docx';w=Document();w.add_heading('Тема',1);w.add_paragraph('Текст');w.add_picture(str(img));w.add_table(1,1).cell(0,0).text='Ячейка';w.sections[0].header.paragraphs[0].text='Сверху';w.sections[0].footer.paragraphs[0].text='Снизу';w.save(f)
sheet=td/'a.xlsx';s=Workbook();s.active['A1']=10;s.active['B1']='=SUM(A1:A2)';s.active['A2']=2;s.save(sheet)
ppt=td/'a.pptx';p=Presentation();sl=p.slides.add_slide(p.slide_layouts[0]);sl.shapes.title.text='Заголовок';sl.shapes.add_picture(str(img),100,100);p.save(ppt)
pdf=td/'a.pdf';pf=fitz.open();pg=pf.new_page();pg.insert_text((40,50),'Sample sentence');pf.save(pdf);pf.close()
app=subprocess.Popen([sys.executable,'-I','-B','app/server.py','--hub','--no-browser','--project','demo'],cwd=root,stdout=subprocess.PIPE)
try:
    url=app.stdout.readline().decode().strip();assert '/hub37.html#' in url
    origin=url.split('/hub37')[0]
    with sync_playwright() as pw:
        br=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-background-networking','--disable-extensions'],downloads_path=str(td/'down'))
        pg=br.new_page(viewport=dict(width=1440,height=960),service_workers='block');pg.set_default_timeout(7500)
        errors=[];requests=[];bad=[]
        pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.on('response',lambda r:bad.append((r.url,r.status)) if r.status>=400 else None)
        def intercept(r):
            if r.request.url.startswith((origin+'/','data:','blob:')):return r.continue_()
            requests.append(r.request.url);return r.abort()
        pg.route('**/*',intercept)
        try:
            pg.goto(url);pg.wait_for_selector('.card')
            pg.wait_for_function('document.querySelector("#skill").options.length>=82')
            pg.screenshot(path=art/'Mango-37.png',full_page=True)
            for page in ('home','office','team','assist','code','speed'):
                pg.click('[data-page="'+page+'"]')
                for w in (320,390,900,1280):
                    pg.set_viewport_size(dict(width=w,height=880))
                    sw=pg.evaluate('document.documentElement.scrollWidth')
                    assert sw<=w,(page,w,sw)
            pg.click('[data-page="assist"]')
            pg.fill('#memoText','Проверка <private>скрытое значение</private>');pg.click('#remember')
            expect(pg.locator('#memories details')).to_have_count(1)
            assert 'скрытое значение' not in pg.inner_text('#memories')
            pg.click('#audit');expect(pg.locator('#advice')).to_contain_text('Подходящие навыки')
            pg.click('#memories summary');pg.locator('#memories button').first.click()
            assert pg.input_value('#memo')!=''
            pg.check('#keep')
            pg.click('[data-page="team"]')
            pg.fill('#query','Поиск');pg.fill('#material','Тест текста');pg.select_option('#kind','doc');pg.click('#add')
            expect(pg.locator('#jobs')).to_contain_text('готово')
            pg.evaluate("document.getElementById('skill').value=skills37.find(i=>i.tool==='count').id;skillInfo()")
            pg.click('#runTool');expect(pg.locator('#toolResult')).to_contain_text('Слов')
            print('Widths, local rules, 80 skills ready',flush=True)
            pg.click('[data-page="office"]')
            def check(file,value,which=0):
                pg.set_input_files('#file',str(file))
                expect(pg.locator('#docName')).to_have_text(file.name)
                expect(pg.locator('#saved')).to_have_text('Сохранено на ПК')
                if file!=pdf:
                    box=pg.locator('#fields textarea').nth(which);before=box.input_value();box.fill(value);pg.click('#undo')
                    assert box.input_value()==before
                    pg.click('#redo');assert box.input_value()==value
                else:
                    expect(pg.locator('#pageText')).to_contain_text('Sample');pg.fill('#annotation','Проверено');pg.click('#page')
                    pg.click('#rotate');pg.wait_for_timeout(300)
                pg.click('#review')
                with pg.expect_download() as e:pg.click('#exportDoc')
                out=td/('copy-'+file.name);e.value.save_as(out);return out
            dc=Document(check(f,'Обзор'))
            assert dc.paragraphs[0].text=='Обзор' and dc.paragraphs[0].style.name=='Heading 1' and len(dc.inline_shapes)==1 and dc.tables[0].cell(0,0).text=='Ячейка' and dc.sections[0].header.paragraphs[0].text=='Сверху' and dc.sections[0].footer.paragraphs[0].text=='Снизу'
            assert load_workbook(check(sheet,'=SUM(A1:A3)',1)).active['B1'].value=='=SUM(A1:A3)'
            dp=Presentation(check(ppt,'Слайд 1'))
            assert dp.slides[0].shapes.title.text=='Слайд 1' and len(dp.slides[0].shapes)==3
            print('DOCX XLSX PPTX roundtrip OK',flush=True)
            file=fitz.open(check(pdf,''));assert file[0].rotation==90 and file[0].get_images()
            print('PDF OK',flush=True)
            pg.reload();pg.click('[data-page="assist"]');expect(pg.locator('#memories details')).to_have_count(2)
            pg.click('[data-page="office"]');pg.locator('#drawer summary').click()
            pg.locator('#shelf .item').filter(has_text='a.docx').locator('button').first.click()
            expect(pg.locator('#fields textarea').first).to_have_value('Обзор')
            pg.click('#newDiagram');expect(pg.locator('#scheme')).to_be_visible()
            assert not errors and not requests and not bad,(errors,requests,bad)
            print('Restore, scheme, blocked WAN, no external attempts',flush=True)
            pg.click('[data-page="code"]');pg.click('#design');pg.click('#gitStatus')
            expect(pg.locator('#element')).to_contain_text('font')
            pg.click('[data-page="speed"]')
            ips=speed37.addresses()
            if ips:
                pg.on('dialog',lambda d:d.accept())
                pg.click('#startSpeed')
                expect(pg.locator('#qr')).to_be_visible()
                link=pg.inner_text('#url')
                assert link.startswith('http://'+ips[0]+':')
                jar=Path(os.environ['HUB37_BASE']).parent/'mango363/qa/zxing-3.5.3.jar'
                if jar.exists():
                    import base64
                    data=base64.b64decode(pg.get_attribute('#qr','src').split(',')[1])
                    subprocess.run(['javac','-proc:none','-cp',str(jar),'-d',str(td),'qa/Decode367.java'],check=True)
                    decoded=subprocess.check_output(['java','-cp',str(td)+os.pathsep+str(jar),'Decode367'],input=data)
                    assert link==decoded.decode()
                    print('ZXing decoded QR',flush=True)
                import http.client,json
                def post(target,key,body=b''):
                    addr=link.split('/')[2];client=http.client.HTTPConnection(addr,timeout=6)
                    client.request('POST','/'+target,body,{'X-Speed':key,'Origin':'http://'+addr})
                    r=client.getresponse();data=r.read();client.close()
                    return r.status,data
                code=link.split('#')[1]
                status,token=post('join',code)
                assert status==200
                key=json.loads(token)['key']
                assert post('join',code)[0]==403 and post('ping','wrong')[0]==403
                assert post('up',key,b'x'*1048576)[0]==200 and len(post('down',key)[1])==1048576
                assert post('finish',key,b'{"down":2,"up":3,"ping":1,"busy":2,"jitter":1}')[0]==200
                expect(pg.locator('#results .item')).to_have_count(5)
                print('Private IP QR and single use OK',flush=True)
            srv=speed37.Test('127.0.0.1',lambda:True);link=srv.status()['code']
            mob=br.new_page(viewport={'width':375,'height':840})
            mob.set_default_timeout(7000)
            mob.route('**/*',lambda r:r.continue_() if r.request.url.startswith(link.split('#')[0]) else r.abort())
            mob.goto(link);mob.click('#go')
            expect(mob.locator('#message')).to_have_text('Измерение завершено',timeout=20000)
            assert mob.locator('#numbers p').count()==5
            assert srv.result['up']>0 and srv.result['down']>0
            print('Speed browser OK, PC UI QR:',bool(ips),flush=True)
            br.close()
        except Exception:
            print(pg.inner_text('#alert'),errors,bad,requests,flush=True)
            pg.screenshot(path=td/'qa37.png')
            raise
finally:
    app.terminate();app.wait()
