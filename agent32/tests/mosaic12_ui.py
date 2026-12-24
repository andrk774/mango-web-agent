"""Open a public demo in a fresh server after an actual API restart, only on opt-in."""
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright,expect
import personal93_test as fixture
fixture.port=3054
base='http://127.0.0.1:3054/agent/'
with tempfile.TemporaryDirectory(dir=fixture.ROOT/'work') as folder, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=browser.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def enter():
        p.goto(base+'#browser')
        p.click('[data-mx-open]',timeout=14000)
    with fixture.server(Path(folder)):
        enter()
        p.select_option('#mx-group','work')
        p.click('[data-mx="demo"]')
        expect(p.locator('#mx-grid img[src]')).to_have_count(1,timeout=30000)
        p.click('[data-mx="spaces"]')
        expect(p.locator('#mx-resume-latest')).not_to_be_checked()
        p.check('#mx-resume-latest')
        assert p.evaluate("JSON.parse(localStorage.getItem('mango.mosaic.1')).resumeLatest")
        p.goto('about:blank')
    with fixture.server(Path(folder)):
        enter()
        expect(p.locator('#mx-grid img[src]')).to_have_count(1,timeout=30000)
        p.reload()
        expect(p.locator('#mx-grid img[src]')).to_have_count(1,timeout=30000)
        listing=p.request.get(base+'api/mosaic',headers={'X-Mango':'1'}).json()
        assert len(listing['items'])==1 and listing['items'][0]['container']=='work'
        assert not errors,errors
    browser.close()
    print('Restart and reload restored one public demo, no duplicate pages.')
