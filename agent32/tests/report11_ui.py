"""Check actual Chromium downloads and sandboxed preview with an offline Web A fixture."""
import json
from pathlib import Path
import tempfile
from playwright.sync_api import expect, sync_playwright
import channel93_test as fixture
from personal93_test import ROOT, base, server

def test():
    with tempfile.TemporaryDirectory(dir=ROOT/'work') as folder, server(Path(folder),fixture.__file__), sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        p=browser.new_page(viewport={'width':390,'height':810})
        errors=[]; downloads=[]; warnings=[]; requests=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('download',lambda d:downloads.append(d))
        p.on('console',lambda m:warnings.append(m.text[:180]) if 'download' in m.text.lower() else None)
        p.set_default_timeout(6000)
        p.route(base+'embedded-test',lambda r:r.fulfill(content_type='text/html',body=
            '<style>body{margin:0}iframe{width:100%;height:100%;border:0}</style>'
            '<iframe src="/agent/#personal-telegram" sandbox="allow-same-origin allow-scripts allow-forms" allow="clipboard-write \'none\'"></iframe>'))
        def transport(route):
            op=json.loads(route.request.post_data_json['request'])[1]
            requests.append(op)
            if op=='studyReport':return route.fulfill(status=503,json={'detail':'test'})
            return route.continue_()
        p.route('**/api/personal/telegram/view',transport)
        p.goto(base+'embedded-test')
        el=p.frame_locator('iframe').locator
        el('#pt-read').click(timeout=22000)
        el('#ch-allow').click()
        expect(el('#ch-answer')).to_contain_text('Обзор канала',timeout=22000)
        el('#ch-save').click()
        p.wait_for_timeout(700)
        print('Report requests',requests.count('studyReport'),'downloads',len(downloads),'label',el('#ch-saved').inner_text()[:150],flush=True)
        assert not requests.count('studyReport')
        expect(el('#ch-txt')).to_be_visible()
        assert 'Обзор канала' in el('#ch-txt').input_value()
        assert 'ЛИЧНЫЙ ЧАТ' not in el('#ch-txt').input_value()
        assert not downloads,downloads
        print('Embedded preview',warnings,flush=True)
        el('#ch-copy-file').click()
        expect(el('#ch-file-status')).to_contain_text('выделен')
        assert el('#ch-txt').evaluate('el=>el.selectionEnd===el.value.length')
        assert el('#pt-study').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        el('#ch-hide-file').click()
        el('#ch-deep').click()
        expect(el('#ch-detail')).to_contain_text('15 из 15',timeout=15500)
        el('#ch-save').click()
        if requests.count('studyReport'):
            expect(el('#ch-file-status')).to_contain_text('сводк')
        expect(el('#ch-txt')).to_be_visible()
        expect(el('#ch-save')).to_be_enabled()
        el('#ch-clear').click()
        expect(el('#ch-txt')).to_have_count(0)
        el('#pt-close').click()
        assert not errors,errors
        browser.close()
        print('Embedded fallback, text selection and revocation OK')

if __name__=='__main__':
    test()
