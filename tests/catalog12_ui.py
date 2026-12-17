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
    p.on('dialog',lambda d:d.accept())
    def mock(route):
        url=route.request.url
        if url.endswith('/available'):
            assert route.request.post_data_json['provider']=='kimi'
            return route.fulfill(json={'models':['fixture-kimi','other-kimi']})
        if url.endswith('/run'):
            order=route.request.post_data_json
            assert not order['context']
            if order['provider']=='kimi':
                assert order['credential']=='FAKE_SECRET' and order['model']=='fixture-kimi'
            else:
                assert 'credential' not in order
            seen.append(order['provider'])
            return route.fulfill(json={'id':'demo'})
        if url.endswith('/result/demo'):
            return route.fulfill(json={'text':'Готово','state':'done'})
        return route.continue_()
    p.route('**/api/team11/**',mock)
    p.goto(base+'#team11')
    p.click('[data-section=models]')
    expect(p.locator('#m11-list details')).to_have_count(19)
    p.click('[data-provider=kimi] summary')
    p.fill('[data-provider=kimi] [data-key]','FAKE_SECRET')
    p.click('[data-list=kimi]')
    p.select_option('[data-available=kimi]','fixture-kimi')
    p.click('[data-set=kimi]')
    assert 'FAKE_SECRET' not in p.evaluate('JSON.stringify(localStorage)')
    p.click('#m11-checkall')
    expect(p.locator('[data-provider=kimi] summary')).to_contain_text('Есть ответ')
    assert 'kimi' in seen
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.reload()
    p.click('[data-section=models]')
    expect(p.locator('[data-provider=kimi] summary')).to_contain_text('Нужен ключ')
    assert not errors,errors
    b.close()
print('Mock discovery, test all and session-only key OK')
