"""Offline GPU Center Pro checks in Chromium, including a real WebGL 2 shader via SwiftShader."""
from pathlib import Path
import os
import re

from playwright.sync_api import expect, sync_playwright

APP = Path(__file__).resolve().parents[1] / 'app'
ORIGIN = 'https://perf.test'
HTML = """<!DOCTYPE html><html lang="ru"><meta charset="utf-8">
<link rel="stylesheet" href="perf375.css">
<div id="box"></div><script src="perf375.js"></script>
<script>
window.changes=[];
window.perf=MangoPerf375.mount(document.getElementById('box'), item=>changes.push(item));
</script></html>"""


def check(context):
    errors = []
    def intercept(route):
        url = route.request.url
        if url == ORIGIN + '/':
            route.fulfill(content_type='text/html', body=HTML)
        elif url in [ORIGIN + '/perf375.js', ORIGIN + '/perf375.css']:
            route.fulfill(path=APP / url.split('/')[-1])
        else:
            errors.append(url)
            route.abort()

    context.route('**/*', intercept)
    context.on('weberror', lambda e: errors.append(str(e.error)))
    page = context.new_page()
    page.goto(ORIGIN)
    for width in [216, 256, 315, 536, 595, 1280]:
        page.set_viewport_size(dict(width=width, height=680))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
    assert page.evaluate('changes.at(-1).backend') == 'cpu'  # SwiftShader
    backend = page.locator('.pfBackend')
    quality = page.locator('.pfQuality')
    saving = page.locator('.pfSave input')
    backend.select_option('gpu')
    quality.select_option('high')
    assert page.evaluate('changes.at(-1)') == {'backend': 'gpu', 'quality': 'high', 'saving': False}
    other = context.new_page()
    other.goto(ORIGIN)
    expect(other.locator('.pfQuality')).to_have_value('high')
    saving.check()
    expect(quality).to_be_disabled()
    expect(other.locator('.pfSave input')).to_be_checked()
    assert other.evaluate("changes.at(-1).quality") == 'low'
    saving.uncheck()
    expect(other.locator('.pfSave input')).not_to_be_checked()
    assert other.evaluate("changes.at(-1).quality") == 'high'
    other.close()
    page.bring_to_front()
    quality.select_option('auto')
    page.evaluate("perf.sample({ram:4096,ramTotal:8192,free:300,total:1024,temp:50})")
    expect(page.locator('.pfMemory')).to_contain_text('4 ГиБ из 8 ГиБ')
    expect(page.locator('.pfMemory')).to_contain_text('300 МиБ из 1 ГиБ')
    assert page.evaluate('changes.at(-1).quality') == 'low'
    page.evaluate("perf.sample({ram:4096,free:4096})")
    assert page.evaluate('changes.at(-1).quality') == 'medium'
    page.evaluate("perf.sample({temp:87})")
    assert page.evaluate('changes.at(-1).quality') == 'low'
    page.evaluate("perf.sample({ram:-1, free:null})")
    assert page.locator('.pfMemory').inner_text().count('нет данных') == 2
    page.locator('.pfTest').click()
    expect(page.locator('.pfResult')).to_contain_text(re.compile('CPU .*мс.*WebGL 2 .*мс'))
    print('Measured', page.locator('.pfResult').inner_text())
    backend.select_option('auto')
    assert page.evaluate("""() => {
        const t=JSON.parse(localStorage.getItem('mango.forma375.performance')).bench;
        return changes.at(-1).backend===(t.gpu<t.cpu?'gpu':'cpu');
    }""")
    backend.select_option('gpu')
    page.evaluate('perf.disableGPU()')
    assert page.evaluate('changes.at(-1).backend') == 'cpu'
    expect(page.locator('.pfNotice')).to_contain_text('недоступен')
    page.add_init_script("""
      window.StudioBridge={availableRamMiB:()=>506,totalRamMiB:()=>2048};
      const context=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...rest){
        return type==='webgl2'?null:context.call(this,type,...rest);
      };
    """)
    page.reload()
    expect(page.locator('.pfMemory')).to_contain_text('506 МиБ из 2 ГиБ')
    assert page.locator('.pfBackend option[value=gpu]').evaluate('e=>e.disabled')
    assert page.evaluate('changes.at(-1).backend') == 'cpu'
    assert page.evaluate('changes.at(-1).quality') == 'low'
    page.locator('.pfTest').click()
    expect(page.locator('.pfTest')).to_be_enabled()
    expect(page.locator('.pfResult')).to_contain_text('CPU')
    expect(page.locator('.pfResult')).not_to_contain_text('WebGL')
    page.evaluate("localStorage.setItem('mango.forma375.performance','[]')")
    page.reload()
    expect(backend).to_have_value('auto')
    expect(quality).to_have_value('auto')
    expect(page.locator('.pfResult')).to_be_empty()
    page.evaluate("perf.destroy()")
    assert not errors, errors
    print('PASS · six widths, two tabs, settings, memory, fallback, offline, simulated Android bridge')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                     args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                                           '--disable-dev-shm-usage'])
        try:
            check(browser.new_context(locale='ru'))
        finally:
            browser.close()
