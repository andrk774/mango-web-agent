"""No network accounts. Project files and interpreters live in this test browser."""
from daily94_ui import base, server, sync_playwright, expect, ROOT
import os
import tempfile

with tempfile.TemporaryDirectory() as tmp, server(tmp), sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    p = browser.new_page(viewport=dict(width=1420,height=935))
    p.set_default_timeout(6500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base+'#browser')
    p.click('[data-terminal]')
    line=p.locator('#t11-line')
    out=p.locator('#t11-log')
    def cmd(text,expected=''):
        line.fill(text)
        line.press('Enter')
        if expected: expect(out).to_contain_text(expected,timeout=18000)
    cmd('mkdir demo')
    cmd('cd demo')
    cmd('edit main.py')
    p.fill('#t11-code','print("Привет, Mango!", 7*6)')
    p.press('#t11-code','Control+s')
    cmd('python main.py','Привет, Mango! 42')
    p.screenshot(path=str(ROOT/'work/studio11.png'))
    cmd('echo console.log(6*9) > app.js')
    cmd('js app.js','54')
    cmd('echo SELECT 20+43 > query.sql')
    cmd('sql query.sql','63')
    with p.expect_file_chooser() as picker:
        cmd('import')
    picker.value.set_files(dict(name='readme.txt',mimeType='text/plain',buffer=b'project-only-123'))
    expect(out).to_contain_text('Сохранено · /project/demo/readme.txt')
    cmd('cat readme.txt','project-only-123')
    with p.expect_download() as download:
        cmd('download readme.txt')
    assert download.value.path().read_text()=='project-only-123'
    p.once('dialog',lambda d:d.accept())
    cmd('remove readme.txt','Удалено')
    cmd('cd ../..','пределы')
    cmd('echo while(true){} > loop.js')
    cmd('js loop.js')
    p.click('#t11-stop')
    expect(out).to_contain_text('Остановлено')
    p.click('#t11-mango')
    cmd('health','Сервер доступен')
    # Simulate only the response of the model on the test server.
    sent=[]
    def create(route):
        sent.append(route.request.post_data_json)
        route.fulfill(json={'id':'test','state':'waiting'})
    p.route('**/api/brain/jobs',create)
    p.route('**/api/brain/jobs/test',lambda route:route.fulfill(json={'state':'done','answer':'Тестовый ответ'}))
    cmd('ai Объясни цикл','Тестовый ответ')
    assert len(sent)==1 and set(sent[0])=={'nonce','question'} and sent[0]['question']=='Объясни цикл'
    if os.getenv('MANGO_TEST_MODEL'):
        p.unroute('**/api/brain/jobs')
        p.unroute('**/api/brain/jobs/test')
        answers=[]
        p.on('response',lambda r:answers.append(r) if '/api/brain/jobs/' in r.url and r.request.method=='GET' else None)
        cmd('ai Сколько будет 6 умножить на 7? Ответь только числом.')
        for _ in range(180):
            p.wait_for_timeout(500)
            if answers and answers[-1].json()['state']=='done':
                break
        assert answers,out.inner_text()[-300:]
        value=answers[-1].json()['answer'].strip()
        assert value
        expect(out).to_contain_text(value)
        print('Local model in the terminal:',value[:100])
    cmd('tabs','Нет открытых')
    cmd('switch 7','Нет такой вкладки')
    p.keyboard.press('Escape')
    expect(line).to_be_hidden()
    p.keyboard.press('Control+Backquote')
    expect(line).to_be_visible()
    p.reload()
    p.click('[data-terminal]')
    cmd('python demo/main.py','Привет, Mango! 42')
    p.set_viewport_size(dict(width=390,height=780))
    p.wait_for_timeout(350)
    p.screenshot(path=str(ROOT/'work/studio11-mobile.png'))
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#t11').scrollWidth<=innerWidth")
    p.set_viewport_size(dict(width=1350,height=860))
    p.click('#t11-mango')
    p.click('[data-br=demo]')
    expect(p.locator('#screen')).to_be_visible(timeout=35000)
    expect(line).to_be_visible()
    cmd('tabs','1  ')
    line.press('ArrowUp')
    expect(line).to_have_value('tabs')
    cmd('new')
    expect(p.locator('#br-omni')).to_be_visible()
    cmd('switch 1')
    expect(p.locator('#screen')).to_be_visible(timeout=14000)
    p.once('dialog',lambda d:d.accept())
    cmd('close 1')
    expect(p.locator('#br-omni')).to_be_visible(timeout=14000)
    p.wait_for_timeout(250)
    assert not errors,errors
    browser.close()
print('Terminal modes, files, reload, Python/JS/SQL, cancel and phone OK')
