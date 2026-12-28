"""Replay the APK's static UI on a phone viewport, replacing only the Android bridge."""
import sys,zipfile,json,base64,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
assets=zipfile.ZipFile(sys.argv[1])
tmp=Path(os.getenv('TMPDIR','/tmp'))
host='https://post.mango.invalid/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--disable-dev-shm-usage','--no-sandbox'])
    p=b.new_page(viewport={'width':360,'height':810},locale='ru',service_workers='block')
    p.set_default_timeout(4500)
    errors=[];outside=[]
    def serve(r):
        if not r.request.url.startswith(host):
            outside.append(r.request.url)
            return r.abort()
        k=r.request.url.split('/')[-1]
        if 'assets/'+k not in assets.namelist():return r.fulfill(status=404)
        r.fulfill(body=assets.read('assets/'+k),content_type={'html':'text/html','js':'text/javascript','css':'text/css'}[k.split('.')[-1]]+'; charset=utf-8')
    p.route('**/*',serve)
    p.on('dialog',lambda d:d.accept())
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script('''window.MangoPost={openMotion:t=>window.scenario=t,request:(n,json)=>setTimeout(()=>{
      const v=JSON.parse(json),old=JSON.parse(localStorage.getItem("fixture")||'{"version":7,"data":{"nodes":[{"label":"Mango Demo","id":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}],"rows":[{"kind":"draft","body":"Текст 1.2","title":"Из версии 1.2","node":"","id":"123"}],"acks":[],"last":""}}')
      if(v.op==="load")return receive(n,old);
      if(v.op==="cache373")return receive(n,{ok:true});
      if(v.op!=="save"||v.version!==old.version)return receive(n,{error:"conflict"});
      localStorage.setItem("fixture",JSON.stringify({data:v.data,version:v.version+1}));receive(n,{version:v.version+1});
    },5),saveFile:(name,raw)=>{window.exported=raw;finishExport373(1)}}''')
    p.goto(host+'index.html')
    expect(p.locator('#rows')).to_contain_text('Из версии 1.2')
    def poll(expr):
        for i in range(90):
            if p.evaluate(expr):return
            p.wait_for_timeout(50)
        raise AssertionError(expr)
    def click(text): p.locator('#biz').get_by_role('button',name=text,exact=True).click()
    def put(key,text): p.fill('#mb-'+key,text)
    def biz():p.click('[data-area=biz]')
    def view(name):p.click('[data-btab='+name+']')
    def fits():
        for width in (320,390,470):
            p.set_viewport_size({'width':width,'height':810})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width,p.evaluate('document.documentElement.scrollWidth'))
    def screenshot(name):
        p.set_viewport_size({'width':390,'height':844})
        p.evaluate('document.getElementById("exportNotice").textContent="";window.scrollTo(0,0)')
        p.screenshot(path=tmp/('mobile-'+name+'.png'))
    try:
        if 'assets/motion374.html' in assets.namelist():
            p.click('#openMotion')
            assert p.evaluate("scenario===''")
        biz();fits();click('＋ Заявка')
        put('name','Алиса');put('service','Приём');put('amount','123,45');click('Сохранить')
        expect(p.locator('#biz')).to_contain_text('Нужен контакт')
        view('calendar');put('day','2025-06-01');click('Новая запись')
        put('name','Иван');put('contact','555');put('service','Осмотр');click('Сохранить')
        expect(p.locator('#biz')).to_contain_text('Пора напомнить')
        fits();click('Просмотрено');expect(p.locator('#biz')).not_to_contain_text('Пора напомнить')
        click('Новая запись');put('name','Мария');put('contact','123');put('service','Осмотр')
        put('start','2025-06-01T10:15');click('Сохранить')
        expect(p.locator('#bNotice')).to_contain_text('занято');click('Отмена')
        view('rules');click('После оплаты · задача');expect(p.locator('#biz')).to_contain_text('Выдать чек')
        view('clients');p.locator('button.mcard').filter(has_text='Алиса').click();click('Завершить продажу')
        expect(p.locator('#biz')).to_contain_text('Выполнено')
        screenshot('crm')
        view('sales');expect(p.locator('#biz')).to_contain_text('123,45');screenshot('sales')
        click('Скачать CSV');poll('!!window.exported')
        assert '123.45' in base64.b64decode(p.evaluate('exported')).decode()
        view('editor');put('title','Описание');put('body','На данный момент   готово');click('Упростить')
        assert p.input_value('#mb-body')=='сейчас готово'
        click('Сохранить текст');expect(p.locator('#biz button.mcard')).to_contain_text('Описание')
        # QR must not interrupt unsaved CRM work, even after switching to Mail.
        view('clients');click('＋ Заявка');put('name','Несохранённый клиент')
        p.click('[data-area=mail]')
        p.evaluate("""()=>{
          const base=MangoPost.request;
          MangoPost.request=(n,s)=>{
           const req=JSON.parse(s),node='a'.repeat(32);
           const res={join:{label:"Desktop"},status:{rights:{mail:true},generation:{mail:1}},
              exchange:req.probe?{node,account:"Mango Demo"}:{node,ack:[],items:[]},leave:{}};
           if(req.op in res)setTimeout(()=>receive(n,res[req.op]),5);else base(n,s)
          };
          scanned('mangobridge://hub/192.168.0.8/5301/'+'a'.repeat(64)+'/'+'B'.repeat(43))
        }""")
        expect(p.locator('#status')).to_contain_text('На связи')
        assert p.input_value('#pc')==''
        p.click('#leave');biz();assert p.input_value('#mb-name')=='Несохранённый клиент'
        click('Отмена');view('flows');click('Список задач')
        unchanged=p.evaluate('localStorage.getItem("fixture")')
        click('Проба без записи')
        assert p.input_value('#mb-flowOutput')=='TODO Обновить прайс\nTODO Проверить письма'
        assert p.evaluate('localStorage.getItem("fixture")')==unchanged
        click('Сохранить шаблон');expect(p.locator('#bNotice')).to_contain_text('Шаблон сохранён')
        click('Запустить');expect(p.locator('.flow-summary')).to_contain_text('Сохранено в истории')
        fits();screenshot('flows')
        p.fill('#mb-flowOutput','Проверено вручную');click('Сохранить правки')
        poll('JSON.parse(localStorage.fixture).data.business373.local.runs.length===2')
        click('В письмо');assert p.input_value('#body')=='Проверено вручную';p.click('#close')
        def flow_file(name,text):
            p.set_input_files('#biz input[type=file]',{'name':name,'mimeType':'text/plain','buffer':text.encode('utf-8')})
            expect(p.locator('#mb-flowInput')).to_have_value(text)
        flow_file('list.txt','TODO Провести встречу');click('Проба без записи')
        assert p.input_value('#mb-flowOutput')=='TODO Провести встречу'
        if 'assets/motion374.html' in assets.namelist():
            click('В анимацию')
            assert p.evaluate('scenario')=='TODO Провести встречу'
        flow_file('data.csv','Имя;Цена\nА;200\nБ');click('Проба без записи')
        expect(p.locator('#bNotice')).to_contain_text('проверьте количество полей')
        flow_file('data.csv','Имя;Цена\n"А; Б";200');click('Проба без записи')
        p.evaluate('window.exported=null');click('Скачать');poll('!!window.exported')
        assert json.loads(base64.b64decode(p.evaluate('exported')))==[{'Имя':'А; Б','Цена':'200'}]
        p.get_by_role('button',name='Удалить шаг 1').click()
        p.select_option('#mb-flowStep','json');click('Добавить шаг')
        put('flowInput','{"count":1,"count":3}');click('Проба без записи')
        expect(p.locator('#bNotice')).to_contain_text('повторяющиеся ключи')
        p.reload();p.wait_for_selector('#rows:not(:empty)');biz()
        if p.input_value('#pc'):p.select_option('#pc','')
        view('flows')
        p.locator('#biz .mcard').filter(has_text='Список задач').nth(1).click()
        assert p.input_value('#mb-flowOutput')=='Проверено вручную'
        for step in ['sort','voice','plain','links','count']:
            p.select_option('#mb-flowStep',step);click('Добавить шаг')
        expect(p.locator('#biz .flow-step')).to_have_count(8)
        expect(p.get_by_role('button',name='Добавить шаг')).to_be_disabled()
        p.select_option('#pc','a'*32);view('flows')
        expect(p.locator('#biz')).to_contain_text('Пока нет сохранённых шаблонов')
        p.select_option('#pc','')
        view('backup');p.evaluate('window.exported=null');click('Сохранить копию');poll('!!window.exported')
        blob=base64.b64decode(p.evaluate('exported'));assert len(json.loads(blob)['data']['cards'])==2
        def restore(raw):
            p.set_input_files('#biz input[type=file]',{'name':'CRM.json','mimeType':'application/json','buffer':raw});click('Восстановить')
        restore(blob);expect(p.locator('#bNotice')).to_contain_text('восстановлена')
        hostile=json.loads(blob);hostile['data']['flows'][0]['steps']=['other']
        restore(json.dumps(hostile).encode());expect(p.locator('#bNotice')).to_contain_text('Недопустимый шаг')
        corrupt=json.loads(blob);corrupt['data']['cards'][0]['cents']+=1
        restore(json.dumps(corrupt).encode());expect(p.locator('#bNotice')).to_contain_text('разные версии')
        p.select_option('#pc','a'*32);expect(p.locator('#biz')).not_to_contain_text('Алиса')
        view('backup');restore(blob);expect(p.locator('#bNotice')).to_contain_text('восстановлена')
        view('clients');p.locator('button.mcard').filter(has_text='Иван').click();click('Передать в Mango')
        body=p.input_value('#body');assert body.startswith('Mango CRM 37.3\n')
        assert json.loads(body.split('\n',1)[1])['item']['duration']==30
        p.click('#send');expect(p.locator('#rows')).to_contain_text('Ждёт связи')
        assert p.evaluate('mangoDelivery373().queued')==1
        p.evaluate('mangoCache373()');p.reload();p.wait_for_selector('#rows:not(:empty)');biz()
        expect(p.locator('#biz')).to_contain_text('Алиса');fits()
        p.select_option('#pc','');p.click('[data-area=mail]');p.click('#draft')
        expect(p.locator('#rows')).to_contain_text('Из версии 1.2')
        if 'assets/suite373.js' in assets.namelist():
            p.click('[data-area=suite]');p.wait_for_selector('#suite button');fits();screenshot('suite')
            for tool in ['prices','player','network','care','cache','geo']:
                if tool=='care' and 'assets/care373.js' not in assets.namelist():continue
                p.click('[data-tool='+tool+']')
                p.wait_for_selector('#suite .mx-pane:not([hidden]) > *')
                fits()
                if tool=='cache':
                    p.get_by_label('Кэш страниц Mango Почты').check()
                    p.get_by_text('Очистить выбранное',exact=True).click()
                    expect(p.locator('#suite')).to_contain_text('Готово. Очищено разделов')
                screenshot(tool)
            p.select_option('#pc','a'*32);expect(p.locator('#suite [data-tool=geo]')).to_have_attribute('aria-pressed','true')
            p.click('[data-area=mail]');p.click('#out')
            expect(p.locator('#rows')).to_contain_text('Ждёт связи')
        assert not errors and not outside,(errors,outside)
        print('OK: QR protects pending CRM, flow preview/templates/history, TXT/CSV/JSON, 8-step limit, invalid import, 1.2 migration, rules, CRM, reminders, overlap, revenue, CSV, text, export/restore, conflict, profile isolation, mail transfer, restart, widths 320–470, no external requests.')
    except Exception:
        print('Errors',errors,outside);print(p.locator('body').inner_text()[-1200:]);raise
    finally:b.close()
