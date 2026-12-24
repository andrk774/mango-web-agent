"""Local end-to-end Web Agent test. No paid services or existing profiles."""
import os
import secrets
import tempfile
import time
from daily94_ui import server, base, sync_playwright, expect


def check_catalog(p):
    expect(p.locator('[data-h=total]')).to_have_text('Включено 80 из 80')
    p.fill('[data-h=q]','local-unique')
    expect(p.locator('.mh-item')).to_have_count(1)
    toggle=p.locator('.mh-item button').last
    toggle.click()
    expect(p.locator('[data-h=total]')).to_have_text('Включено 79 из 80')
    p.reload()
    p.click('[data-b="tab"][data-item="skills"]')
    expect(p.locator('[data-h=total]')).to_have_text('Включено 79 из 80')
    p.fill('[data-h=q]','local-unique')
    toggle.click()
    p.click('[data-h=add] summary')
    p.fill('[data-h=raw]','# Проверка <img>\nПокажи важные детали.')
    p.click('[data-h=parse]')
    expect(p.locator('[data-h=preview]')).to_be_visible()
    p.click('[data-h=save]')
    expect(p.locator('[data-h=total]')).to_have_text('Включено 81 из 81')
    assert not p.locator('.mh-item img').count()
    p.locator('.mh-item button').last.click()
    p.select_option('[data-h=cat]','')
    expect(p.locator('[data-h=total]')).to_have_text('Включено 80 из 80')


def web_checks(browser):
    p=browser.new_page(viewport={'width':1370,'height':860})
    p.set_default_timeout(8000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base+'?panel=skills#brain')
    if os.getenv('MANGO_SHOTS'):
        p.locator('[data-h=total]').wait_for()
        p.screenshot(path=os.environ['MANGO_SHOTS']+'/web.png')
    check_catalog(p)
    p.set_viewport_size({'width':390,'height':844})
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.click('[data-h=auto]')
    expect(p.locator('#b10-skill')).to_have_value('auto')
    p.fill('#b10-q','Проверь JSON: {"количество":2}')
    p.click('#b10-send')
    expect(p.locator('#b10-local')).to_contain_text('"количество": 2')
    p.fill('#b10-q','Убери дубликаты:\nяблоко\nгруша\nяблоко')
    p.click('#b10-send')
    assert p.locator('#b10-local').inner_text().endswith('яблоко\nгруша')
    url=base+'api/brain'
    headers={'X-Mango':'1'}
    def get(path):
        r=p.request.get(url+path,headers=headers)
        assert r.ok,(path,r.status,r.text()[:150])
        return r.json()
    def post(path,payload,status=200):
        r=p.request.post(url+path,data=payload,headers=headers)
        assert r.status==status,(path,r.status,r.text()[:200])
        return r.json()
    assert get('')['count']==0
    assert len(get('/hub')['skills'])==80
    assert get('/hub?q=local-json')['skills'][0]['tool']=='json'
    assert len(get('/openapi.json')['paths'])==3
    assert post('/tool',dict(skill='local-unique',text='A\nA\nB'))['output']=='A\nB'
    post('/tool',dict(skill='brief',text='test'),400)
    assert 'привет' in post('/prepare',dict(skill='brief',question='привет'))['prompt']
    post('/prepare',dict(skill='invalid',question='привет'),404)
    post('/github-skill',dict(url='https://raw.githubusercontent.com/owner/repo/main/SKILL.md'),403)
    def schedule(skill,**kw):
        return dict(nonce=secrets.token_hex(16),question='проверка',skill=skill,**kw)
    post('/jobs',schedule('hub:digest12'),400)
    post('/jobs',schedule('hub:invalid'),404)
    post('/access',{'name':'schedule','enabled':True})
    for skill,extra,expected in [('hub:brief',{},'Главное'),('',dict(inlineSkill={'name':'Тест','text':'Проверь источник.'}),'Тест')]:
        r=post('/jobs',schedule(skill,due=int(time.time()+600),**extra))
        row=get('/jobs/'+r['id'])
        assert row['instruction'] and row['skillName'].startswith(expected),row['skillName']
    assert not errors,errors
    p.close()
    print('Web catalogue, import, reload, mobile, routing, permissions, queue, OpenAPI OK')


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp,server(tmp),sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        web_checks(browser)
        browser.close()
