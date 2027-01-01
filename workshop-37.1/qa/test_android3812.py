"""Android mailbox regressions in Chromium, with a local bridge and no network."""
import json
import os
import shutil
from pathlib import Path
import unittest
from zipfile import ZipFile

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[1]
HOST = 'https://post.mango.invalid/'
NODE = 'a' * 32
BRIDGE = r"""
window.MangoPost = {
 selectProfile380() { return true },
 request(n, text) {
  const req = JSON.parse(text);
  const data = JSON.parse(localStorage.fixture || JSON.stringify({version:4,data:{
    nodes:[{id:'a'.repeat(32),label:'Профиль'}],acks:[],last:'',
    rows:[{kind:'draft',id:'123',title:'Тема',body:'Локальная заметка'},
          {kind:'draft',id:'123',node:'a'.repeat(32),title:'Другая',body:'На ПК'}]
  }}));
  if(req.op === 'load') return queueMicrotask(()=>receive(n,data));
  if(req.op !== 'save') throw Error('unexpected '+req.op);
  const finish=ok=>{
    if(!ok || req.version!==data.version) return receive(n,{error:'Сбой записи'});
    localStorage.fixture = JSON.stringify({version:++data.version,data:req.data});
    receive(n,{version:data.version})
  };
  if(window.hold)window.completeWrite=finish;
  else queueMicrotask(()=>finish(true))
 }
};
"""


@unittest.skipUnless(sync_playwright, 'Install Playwright to exercise the WebView assets')
class OfflineMail(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.addClassCleanup(cls.pw.stop)
        browser = os.getenv('CHROMIUM') or shutil.which('chromium') or cls.pw.chromium.executable_path
        if not Path(browser).is_file():
            raise unittest.SkipTest('Set CHROMIUM to a Chromium executable')
        cls.browser = cls.pw.chromium.launch(executable_path=browser, args=['--disable-background-networking'])
        cls.addClassCleanup(cls.browser.close)
        cls.apk = None
        if os.getenv('MANGO_DEVICE_APK'):
            cls.apk = ZipFile(os.environ['MANGO_DEVICE_APK'])
            cls.addClassCleanup(cls.apk.close)

    def setUp(self):
        p = self.p = self.browser.new_page(viewport={'width': 360, 'height': 810},
                                          service_workers='block', locale='ru')
        self.addCleanup(p.close)
        self.errors = []
        self.questions = []
        p.set_default_timeout(8000)

        def serve(route):
            url = route.request.url
            if not url.startswith(HOST):
                self.errors.append(url)
                return route.abort()
            name = url[len(HOST):]
            mime = {'html': 'text/html', 'js': 'text/javascript', 'css': 'text/css'}[name.rsplit('.', 1)[1]]
            path = ROOT / 'Source/mango-mail/assets' / name
            body = self.apk.read('assets/' + name) if self.apk else (
                path if path.is_file() else ROOT / 'app' / name).read_bytes()
            route.fulfill(body=body, content_type=mime + '; charset=utf-8')

        def confirm(dialog):
            self.questions.append(dialog.message)
            dialog.accept()

        p.route('**/*', serve)
        p.on('dialog', confirm)
        p.on('pageerror', lambda e: self.errors.append(str(e)))
        p.add_init_script(BRIDGE)
        p.goto(HOST + 'index.html')
        p.wait_for_selector('#rows article')

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def edit(self):
        self.p.locator('#rows').get_by_text('В редактор', exact=True).click()
        self.p.fill('#body', 'После правки')

    def test_resave_without_duplicates_or_cross_profile_edit(self):
        self.edit()
        self.p.click('#save')
        self.p.wait_for_selector('#compose', state='hidden')
        self.p.reload()
        self.p.wait_for_selector('#rows article')
        self.assertEqual(self.p.locator('#rows article').count(), 1)
        self.assertIn('После правки', self.p.inner_text('#rows'))
        self.assertEqual(self.p.evaluate('state.rows.find(r=>!r.node).id'), '123')
        self.p.select_option('#pc', NODE)
        self.p.click('#draft')
        self.assertIn('На ПК', self.p.inner_text('#rows'))

    def test_failed_save_retains_input_and_allows_retry(self):
        self.edit()
        self.p.evaluate('window.hold=true')
        self.p.click('#save')
        self.p.wait_for_function('!!window.completeWrite')
        self.assertTrue(self.p.evaluate('document.querySelector("#body").readOnly'))
        self.p.evaluate('completeWrite(false)')
        self.p.wait_for_function('document.querySelector("#composeError").textContent.includes("Сбой записи")')
        self.assertTrue(self.p.is_editable('#body'))
        self.assertEqual(self.p.input_value('#body'), 'После правки')
        self.assertEqual(self.p.evaluate('state.rows[0].body'), 'Локальная заметка')
        self.p.evaluate('window.hold=false')
        self.p.click('#save')
        self.p.wait_for_selector('#compose', state='hidden')
        self.assertEqual(self.p.evaluate('state.rows.length'), 2)

    def test_delete_one_legacy_draft_without_an_id(self):
        self.p.evaluate("""() => update(d => {
            delete d.rows[0].id;
            d.rows.push({kind:'draft', title:'Старое', body:'Сохранить меня'});
        })""")
        self.p.locator('#rows article').filter(has_text='Старое').get_by_text('Удалить').click()
        self.p.wait_for_function('version===6')
        self.assertEqual(self.p.locator('#rows article').count(), 1)
        self.assertIn('Локальная заметка', self.p.inner_text('#rows'))
        self.assertEqual(self.p.evaluate('state.rows.length'), 2)

    def test_library_actions_are_limited_to_selected_book(self):
        self.p.evaluate("""() => update(d => {
            d.books=[{node:'',title:'Первая',body:'Книга А'}, {node:'',title:'Вторая',body:'Книга Б'}]
        })""")
        self.p.click('#shelf')
        second = self.p.locator('#rows article').filter(has_text='Вторая')
        second.get_by_text('Прочитано').click()
        self.p.wait_for_function('version===6')
        self.assertEqual(self.p.evaluate('state.books.map(b=>!!b.done)'), [False, True])
        second.get_by_text('Снять с полки').click()
        self.p.wait_for_function('version===7')
        self.assertEqual(self.p.locator('#rows article').count(), 1)
        self.assertIn('Книга А', self.p.inner_text('#rows'))

    def test_interrupted_business_import(self):
        p = self.p
        p.click('[data-area=biz]')
        p.click('[data-btab=backup]')
        p.locator('#biz input[type=file]').set_input_files({
            'name':'copy.json', 'mimeType':'application/json',
            'buffer':json.dumps({'format':'Mango.Business.373',
                                 'data':{'cards':[], 'rules':[], 'texts':[]}}).encode()})
        p.evaluate("""() => {
            const original = MangoImport380;
            window.MangoImport380 = {...original, readJSON: (...args) => new Promise(resolve=>{
                window.finishRead = () => resolve(original.readJSON(...args))
            })};
            window.importResult = [...document.querySelectorAll('#biz button')]
                .find(b => b.textContent === 'Восстановить').onclick({});
        }""")
        p.wait_for_function('!!window.finishRead')
        p.select_option('#pc', NODE)
        p.select_option('#pc', '')
        p.evaluate('() => {finishRead();return importResult}')
        self.assertEqual(self.questions, [])
        self.assertEqual(p.evaluate('version'), 4)
        self.assertFalse(p.evaluate('!!state.business373'))


if __name__ == '__main__':
    unittest.main()
