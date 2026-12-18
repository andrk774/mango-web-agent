"""Exercise Mango's public viewer against its offline demo only."""
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright, expect
from personal93_test import ROOT, server, base

with tempfile.TemporaryDirectory(dir=ROOT/'work') as temp, server(Path(temp)), sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=browser.new_page(viewport={'width':1320,'height':960})
    errors=[]
    p.on('pageerror',lambda exc:errors.append(str(exc)))
    p.goto(base+'#browser')
    p.click('[data-br=demo]')
    p.wait_for_selector('#screen',timeout=25000)
    p.locator('#dt-toggle').click(timeout=4000)
    expect(p.locator('#dt-output')).to_contain_text('body')
    p.click('[data-dt=overview]')
    expect(p.locator('#dt-output')).to_contain_text('Проверить подписи')
    for format in ['json','csv']:
        with p.expect_download(timeout=8000) as download:
            p.click('#dt-save-'+format)
        result=download.value
        assert result.suggested_filename=='Mango-UI.'+format
        report=Path(result.path()).read_text(encoding='utf-8-sig')
        assert 'http' not in report and '@' not in report
        if format=='json':
            import json
            counts=json.loads(report)
            assert counts['checked']>0 and counts['buttons']>0 and all(type(x)==int for x in counts.values())
        else:
            assert 'Кнопки' in report and 'Ширина окна' in report
    p.click('[data-dt=network]')
    expect(p.locator('#dt-output')).to_contain_text('200')
    expect(p.locator('#dt-output')).to_contain_text('document')
    p.click('[data-dt=console]')
    expect(p.locator('#dt-output')).to_contain_text('сообщений')
    p.click('#dt-pick')
    frame=p.locator('#screen')
    point=frame.evaluate('''im=>{const {viewport,controls}=current.screen,el=controls.find(c=>c.label==='Найти');
      return {x:(el.x+el.w/2)*im.clientWidth/viewport.width,y:(el.y+el.h/2)*im.clientHeight/viewport.height};}''')
    p.locator('#screen').click(position=point)
    expect(p.locator('#dt-output')).to_contain_text('button#find')
    expect(p.locator('#dt-tag')).to_be_visible()
    assert not p.locator('.br-overlay').count()
    p.click('[data-dt=styles]')
    expect(p.locator('#dt-output')).to_contain_text('font-size')
    frame.click(position=point,button='right')
    expect(p.locator('#dt-menu')).to_be_visible()
    p.click('[data-menu=ai]')
    expect(p.locator('#dt-html')).to_contain_text('<button')
    def test_reply(route):
        d=route.request.post_data_json
        assert '<button' in d['selected'] and 'script>' not in d['selected']
        route.fulfill(json={'model':'test','suggestion':'<p style="color: red; border-radius: 15px; padding: 11px">Макет</p><script>alert(1)</script><img src="https://example.org/">'})
    p.route('**/developer/complete',test_reply)
    p.click('#dt-create')
    expect(p.frame_locator('#dt-example iframe').locator('p')).to_have_text('Макет')
    assert not p.frame_locator('#dt-example iframe').locator('script,img').count()
    assert p.frame_locator('#dt-example iframe').locator('p').evaluate(
        'e=>[getComputedStyle(e).borderRadius,getComputedStyle(e).padding]')==['15px','11px']
    check=p.evaluate('''()=>refineLayout('<button>Тест</button>','Кнопка красная с белым текстом, радиус 12px, надпись «Продолжить»')''')
    assert check['applied']==4 and 'Продолжить' in check['html'] and 'background-color: red' in check['html']
    assert p.evaluate('''()=>refineLayout('<button>1</button><button>2</button>','синяя кнопка').applied===0''')
    p.fill('#dt-response','<p>Правка вручную</p>')
    p.click('#dt-preview')
    expect(p.frame_locator('#dt-example iframe').locator('p')).to_have_text('Правка вручную')
    p.click('[data-dt=styles]')
    p.set_viewport_size(dict(width=360,height=820))
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.click('#dt-refresh')
    expect(p.locator('#dt-output')).to_contain_text('background-color')
    p.click('#dt-close')
    expect(p.locator('#dt-panel')).to_be_hidden()
    frame.click(button='right')
    p.click('[data-menu=source]')
    expect(p.locator('#dt-html')).to_contain_text('Мастерская')
    assert '<script' not in p.inner_text('#dt-html')
    p.check('#dt-scripts')
    expect(p.locator('#dt-js')).to_contain_text('script-1.js')
    p.click('#dt-transfer')
    expect(p.locator('#src7')).to_have_value(__import__('re').compile(r'.*Мастерская.*',__import__('re').S))
    expect(p.locator('#code7')).to_contain_text('script-1.js')
    assert not p.locator('#auto7').is_checked()
    print('Source, context menu, AI handoff, isolated preview, multiple editor files OK')
    assert not errors, errors
    print("DevTools: demo, network, console, element picker, styles, mobile, close OK")
    browser.close()
