"""Review a suggested skill and save it in a throwaway Mango instance."""
from daily94_ui import server, base, ROOT, sync_playwright, expect
import tempfile

with tempfile.TemporaryDirectory() as tmp, server(tmp), sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=browser.new_page(viewport=dict(width=1450,height=960))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base+'?panel=skills#brain')
    expect(p.locator('#b10-total')).to_contain_text('50',timeout=16000)
    p.goto('about:blank')
    p.goto(base+'#brain')
    p.click('[data-b="tab"][data-item="skills"]',timeout=16000)
    expect(p.locator('#b10-total')).to_contain_text('50',timeout=3200)
    expect(p.locator('#b10-library article')).to_have_count(6)
    p.click('#b10-more')
    expect(p.locator('#b10-library article')).to_have_count(12)
    p.fill('#b10-skillquery','telegram')
    expect(p.locator('#b10-library article')).to_have_count(2)
    p.screenshot(path=str(ROOT/'work/mango-skills.png'))
    first=p.locator('#b10-library article').first
    assert 'tg-rich-digest' in first.locator('a').get_attribute('href')
    first.locator('button').click()
    expect(p.locator('#b10-name')).to_have_value('Дайджест канала')
    assert 'номера записей' in p.input_value('#b10-entrytext')
    def installed():
        return p.request.get(base+'api/brain/skills',headers={'X-Mango':'1'}).json()
    assert installed()==[]
    p.click('[data-b="write"]')
    p.locator('#b10-library [data-b="use"]').first.click(timeout=7000)
    assert len(installed())==1
    expect(p.locator('#b10-skill')).to_have_value(installed()[0]['id'])
    p.set_viewport_size(dict(width=390,height=840))
    p.click('[data-b="tab"][data-item="skills"]')
    p.select_option('#b10-topic',label='Браузер')
    p.fill('#b10-skillquery','devtools')
    expect(p.locator('#b10-library article')).to_have_count(1)
    p.wait_for_timeout(400)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    browser.close()
    print('50 source links, category, filter, preview, explicit save, use in chat, mobile layout OK')
