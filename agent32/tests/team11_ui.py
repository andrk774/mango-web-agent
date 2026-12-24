import tempfile
from daily94_ui import base,server,sync_playwright,expect,ROOT

with tempfile.TemporaryDirectory() as tmp,server(tmp),sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport=dict(width=1450,height=920))
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.set_default_timeout(11500)
    p.goto(base+'#team11')
    try:
        p.wait_for_selector('#m11-task')
        print('UI ready',p.title(),flush=True)
        p.click('[data-section=models]')
        p.click('#m11-checklocal')
        expect(p.locator('[data-provider=qwen] summary')).to_contain_text('Есть ответ',timeout=120000)
        print('Local model check passed',flush=True)
        p.click('[data-provider=kimi] summary')
        assert 'moonshot.ai' in p.locator('[data-provider=kimi]').inner_text()
        p.screenshot(path=str(ROOT/'work/models11.png'))
        p.click('[data-section=memory]')
        p.fill('#m11-name','План');p.fill('#m11-context','Используй русский язык.')
        p.click('#m11-save');p.check('#m11-memo')
        p.select_option('#m11-mode','compare')
        p.fill('#m11-task','Назови одно преимущество тестов. Ответь одним предложением.')
        for width in [390,1450]:
            p.set_viewport_size(dict(width=width,height=930))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            p.wait_for_timeout(420)
            p.screenshot(path=str(ROOT/'work'/f'team11-{width}.png'))
        p.click('#m11-start')
        expect(p.locator("#m11-out pre")).to_have_count(2,timeout=160000)
        print('Two live Qwen answers',p.locator('#m11-out pre').all_text_contents(),flush=True)
        p.screenshot(path=str(ROOT/'work/compare11.png'),full_page=True)
        assert not errors,errors
        p.reload();expect(p.locator('#m11-project')).to_have_text('План')
    except Exception:
        print(errors,p.locator('body').inner_text()[:900],flush=True)
        p.screenshot(path=str(ROOT/'work/failed11.png'))
        raise
    b.close()
