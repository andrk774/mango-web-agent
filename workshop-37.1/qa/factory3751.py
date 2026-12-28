"""Hold real local factory responses until the editor is checked for lost updates."""
import os
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from ui373 import server


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        project = root / 'Мастерская'
        project.mkdir()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                     args=['--disable-background-networking'])
        with server(project, root / 'Профиль') as url:
            p = browser.new_page(service_workers='block')
            p.set_default_timeout(10000)
            errors = []
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.add_init_script("""{
                const fetchLocal = window.fetch;
                window.hold = {init: true, factoryList: true, factorySave: true};
                window.release = {};
                window.fetch = async (...args) => {
                    const op = args[0] === '/api/hub' && JSON.parse(args[1].body).op;
                    const result = await fetchLocal(...args);
                    if (hold[op]) {
                        delete hold[op];
                        await new Promise(resolve => release[op] = resolve);
                    }
                    return result;
                };
            }""")
            p.goto(url)
            p.wait_for_function('() => !!release.init')
            p.click('[data-page=factory]')
            expect(p.locator('#f3D')).to_be_enabled()
            p.click('#f3D')
            p.evaluate('release.init()')
            p.wait_for_function('() => !!release.factoryList')
            p.fill('#fBody', 'Кольцо 60×40×8')
            controls = ['#fNew', '#fTeams', '#fSave', '#fName', '#fCopy', '#fLimit', '#fAdd', '#fRun']
            # Attempt an actual edit whenever an old build leaves the field writable.
            lost = []
            if p.is_enabled('#fName'):
                p.fill('#fName', 'Начальная правка')
                lost.append('initial: ' + p.input_value('#fName'))
            enabled_at_start = [key for key in controls if p.is_enabled(key)]
            p.evaluate('release.factoryList()')
            expect(p.locator('#fName')).to_have_value('Деталь для Forma 3D')
            expect(p.locator('#fBody')).to_have_value('Кольцо 60×40×8')
            expect(p.locator('#fSteps article')).to_have_count(3)
            expect(p.locator('#fDelete')).to_be_disabled()

            p.fill('#fName', 'Моя команда')
            p.click('#fSave')
            p.wait_for_function('() => !!release.factorySave')
            controls += ['#f3D', '#fSteps input', '#fSteps button', '#fSteps select']
            enabled_at_save = [key for key in controls if p.is_enabled(key)]
            if p.is_enabled('#fName'):
                p.fill('#fName', 'Поздняя правка')
                lost.append('save: ' + p.input_value('#fName'))
            p.fill('#fBody', 'Корпус 80×40×25')
            p.evaluate('release.factorySave()')
            expect(p.locator('#fDelete')).to_be_enabled()
            expect(p.locator('#fName')).to_have_value('Моя команда')
            expect(p.locator('#fBody')).to_have_value('Корпус 80×40×25')
            assert not (lost or enabled_at_start or enabled_at_save), (lost, enabled_at_start, enabled_at_save)

            # A rejected save must retain the draft and release all editing controls.
            p.fill('#fName', '')
            p.click('#fSave')
            expect(p.locator('#alert')).to_have_class('err')
            expect(p.locator('#fName')).to_have_value('')
            for key in controls:
                expect(p.locator(key).first).to_be_enabled()
            p.fill('#fName', 'Исправленная команда')
            p.click('#fSave')
            expect(p.locator('#fTeams option:checked')).to_have_text('Исправленная команда')
            assert not errors, errors
            print('PASS factory · delayed profile, list, save, rejected save and retry')
        browser.close()


if __name__ == '__main__':
    run()
