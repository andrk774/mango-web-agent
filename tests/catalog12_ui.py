"""Browser controls for provider discovery, confirmation and non-persistence."""
from daily94_ui import base,server,sync_playwright,expect
import json,tempfile

with tempfile.TemporaryDirectory() as tmp,server(tmp),sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport=dict(width=390,height=850))
    p.set_default_timeout(18000)
    seen=[]
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    prompts=[]
    def confirm(dialog):
        prompts.append(dialog.message)
        if len(prompts)>1 and 'mori/black-maximum' in dialog.message and seen.count('cancelled')==0:
            seen.append('cancelled')
            dialog.dismiss()
        else:
            dialog.accept()
    p.on('dialog',confirm)
    def mock(route):
        url=route.request.url
        if url.endswith('/status'):
            data=route.fetch().json()
            data.update(base=True,found=dict(ollama=[],studio=[],image=[]),
                        engineStatus=dict(ollama='unavailable',studio='empty',image='invalid'))
            return route.fulfill(json=data)
        if url.endswith('/available'):
            if route.request.post_data_json['provider']=='mozg':
                assert route.request.post_data_json==dict(provider='mozg',credential='mori_sk_fixture',online=True)
                return route.fulfill(json={'models':['mori/black-fast','mori/black-maximum','demo/chat']})
            assert route.request.post_data_json['provider']=='kimi'
            return route.fulfill(json={'models':['fixture-kimi','other-kimi']})
        if url.endswith('/run'):
            order=route.request.post_data_json
            assert not order['context']
            if order.get('structured'):
                assert order['provider']=='qwen' and not order['online']
                assert order['json_fields']=={'quantity':'integer'}
                seen.append('json')
                return route.fulfill(json={'id':'structured'})
            if order['provider']=='mozg':
                assert order['model']=='mori/black-maximum' and order['limit']==256 and order['online']
                assert order['credential']=='mori_sk_fixture'
            elif order['provider']=='kimi':
                assert order['credential']=='FAKE_SECRET' and order['model']=='fixture-kimi'
            else:
                assert 'credential' not in order
            seen.append(order['provider'])
            return route.fulfill(json={'id':'demo'})
        if url.endswith('/result/structured'):
            return route.fulfill(json={'text':'{"quantity":0}','state':'done'})
        if url.endswith('/result/demo'):
            return route.fulfill(json={'text':'Готово','state':'done'})
        return route.continue_()
    p.route('**/api/team11/**',mock)
    p.goto(base+'#team11')
    p.fill('#m11-task','Черновик первого проекта')
    p.click('#m11-draft')
    p.click('[data-section=memory]')
    p.fill('#m11-name','Второй')
    p.click('#m11-save')
    expect(p.locator('#m11-task')).to_have_value('')
    p.fill('#m11-task','Черновик второго проекта')
    p.click('#m11-draft')
    p.reload()
    expect(p.locator('#m11-task')).to_have_value('Черновик второго проекта')
    p.click('#m11-clearDraft')
    p.reload()
    expect(p.locator('#m11-task')).to_have_value('')
    p.click('[data-section=memory]')
    p.fill('#m11-name','Основной')
    p.click('#m11-save')
    expect(p.locator('#m11-task')).to_have_value('Черновик первого проекта')
    assert not seen
    p.select_option('#m11-mode','json')
    p.select_option('#m11-limit','1')
    p.fill('#m11-fields','quantity:integer')
    p.click('#m11-start')
    expect(p.locator('#m11-out pre')).to_have_text('{"quantity":0}')
    expect(p.locator('#m11-start')).to_be_enabled()
    assert seen==['json']
    p.select_option('#m11-mode','one')
    p.click('[data-section=models]')
    expect(p.locator('#m11-list details')).to_have_count(20)
    for pid,message in [('ollama','Сервис недоступен'),('studio','Нет доступных моделей'),('sd','Ошибка списка моделей')]:
        expect(p.locator('[data-provider='+pid+'] summary')).to_contain_text(message)
    p.click('[data-provider=kimi] summary')
    p.fill('[data-provider=kimi] [data-key]','FAKE_SECRET')
    p.click('[data-list=kimi]')
    p.select_option('[data-available=kimi]','fixture-kimi')
    p.click('[data-set=kimi]')
    assert 'FAKE_SECRET' not in p.evaluate('JSON.stringify(localStorage)')
    p.click('#m11-checklocal')
    expect(p.locator('#m11-checklocal')).to_be_enabled()
    assert 'kimi' not in seen
    p.click('#m11-checkall')
    expect(p.locator('[data-provider=kimi] summary')).to_contain_text('Есть ответ')
    assert 'kimi' in seen
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.reload()
    p.click('[data-section=models]')
    expect(p.locator('[data-provider=kimi] summary')).to_contain_text('Нужен ключ')
    p.goto('about:blank')
    p.goto(base+'#mozg')
    expect(p.locator('#m11-mozg')).to_be_visible()
    expect(p.locator('#m11-list details:visible')).to_have_count(1)
    expect(p.locator('#m11-mozg a').first).to_have_attribute('href','https://app.mozg.world/chat')
    p.click('.mz-links summary')
    expect(p.locator('.mz-plans div')).to_have_count(4)
    for width in [320,390,920,1370]:
        p.set_viewport_size(dict(width=width,height=1010))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    p.click('.mz-links summary')
    p.set_viewport_size(dict(width=390,height=850))
    detail=p.locator('[data-provider=mozg]')
    pick=p.locator('[data-mozg-model="mori/black-maximum"]')
    pick.click()
    expect(detail.locator('[data-model]')).to_have_value('mori/black-maximum')
    detail.locator('[data-model]').fill('mori_sk_fixture')
    detail.locator('[data-key]').fill('mori_sk_fixture')
    p.click('[data-set=mozg]')
    expect(p.locator('#m11-note')).to_contain_text('Ключ вводите отдельно')
    p.click('[data-list=mozg]')
    expect(p.locator('[data-mozg-model="mori/black-standard"]')).to_be_disabled()
    p.select_option('[data-available=mozg]','demo/chat')
    expect(detail.locator('[data-model]')).to_have_value('demo/chat')
    pick.click()
    expect(p.locator('[data-available=mozg]')).to_have_value('mori/black-maximum')
    p.click('[data-set=mozg]')
    expect(p.locator('[data-mozg-model="mori/black-standard"]')).to_be_disabled()
    expect(p.locator('[data-available=mozg]')).to_have_value('mori/black-maximum')
    p.click('[data-choose=mozg]')
    expect(p.locator('#m11-first')).to_have_value('mozg')
    expect(p.locator('#m11-local')).not_to_be_checked()
    p.fill('#m11-task','Короткий текст')
    p.select_option('#m11-tokens','256')
    p.click('#m11-start')
    assert seen[-1]=='cancelled' and 'mozg' not in seen,seen
    p.click('#m11-start')
    expect(p.locator('#m11-out pre')).to_have_text('Готово')
    assert seen.count('mozg')==1 and prompts[-1].count('mori/black-maximum')==1
    assert 'mori_sk_fixture' not in p.evaluate('JSON.stringify([localStorage,sessionStorage])')
    p.click('[data-section=mozg]')
    p.reload()
    expect(detail.locator('summary')).to_contain_text('Нужен ключ')
    expect(detail.locator('[data-model]')).to_have_value('mori/black-maximum')
    for method in ['button','url']:
        p.goto('about:blank')
        p.goto(base+'#browser')
        if method=='button':
            p.click('[data-br=mozg]')
        else:
            p.fill('#br-omni','https://app.mozg.world/chat')
            p.press('#br-omni','Enter')
        expect(p.locator('#m11-mozg')).to_be_visible()
    assert not errors,errors
    b.close()
print('Mock discovery, test all and session-only key OK')
