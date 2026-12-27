"""End-to-end journeys with a disposable project and browser. No external services."""
import json, os, re, subprocess, sys, tempfile, unittest
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]

class Journeys(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        base=Path(cls.tmp.name).resolve()
        (base/'project').mkdir()
        env=dict(os.environ,MANGO36_HOME=str(base/'local'),MANGO_DEVICE_ONLY='1')
        env.pop('MANGO_SHELF',None)
        app=subprocess.Popen([sys.executable,'-I','-B','app/server.py','--hub','--no-browser',
             '--device-only','--project',str(base/'project')],cwd=ROOT,env=env,stdout=subprocess.PIPE)
        cls.addClassCleanup(app.stdout.close)
        cls.addClassCleanup(app.wait,timeout=8)
        cls.addClassCleanup(app.terminate)
        cls.url=app.stdout.readline().decode().strip()
        assert '/hub37.html#' in cls.url
        pw=sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                      args=['--disable-background-networking','--disable-extensions'])
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.failures=[]
        self.dialogs=[]
        self.accept=True
        p=self.p=self.browser.new_page(viewport={'width':1280,'height':900},service_workers='block')
        self.addCleanup(p.close)
        def route(r):
            if r.request.url.startswith((self.url.split('/hub37')[0]+'/', 'blob:', 'data:')):
                return r.continue_()
            self.failures.append(r.request.url)
            r.abort()
        def dialog(d):
            self.dialogs.append(d.message)
            d.accept() if self.accept else d.dismiss()
        p.route('**/*',route)
        p.on('pageerror',lambda e:self.failures.append(str(e)))
        p.on('dialog',dialog)
        p.set_default_timeout(7000)
        p.goto(self.url)
        p.wait_for_function("() => !!window.MangoFlow && !!window.MangoBusiness && !!state37")
    def tearDown(self):
        self.assertEqual(self.failures,[])
    def go(self,name):
        self.p.locator('button[data-page="'+name+'"]').click()
        if name=='automation':expect(self.p.locator('#axExamples button').first).to_be_visible()
        if name=='business':expect(self.p.locator('#bzRows')).not_to_be_empty()
    def tab(self,value):self.p.locator('[data-ax="'+value+'"]').click()
    def test_factory_from_business(self):
        self.go('business')
        self.p.click('[data-bz="agent"]')
        self.p.click('#bzFactory')
        expect(self.p.locator('#fSteps article').first).to_be_visible(timeout=2500)
        n=self.p.locator('#fSteps article').count()
        self.p.click('#fAdd')
        expect(self.p.locator('#fSteps article')).to_have_count(n+1)
    def test_saving_recipe_does_not_lose_input(self):
        self.go('automation')
        p=self.p
        p.fill('#axBody','Только мой черновик')
        p.fill('#axName','Сценарий для проверки')
        p.click('#axSave')
        expect(p.locator('#axNote')).to_contain_text('Сохранены')
        self.accept=False
        p.locator('#axExamples button').nth(1).click()
        self.assertEqual(p.input_value('#axBody'),'Только мой черновик')
        self.assertTrue(self.dialogs)
    def test_trial_body_beyond_preview(self):
        self.go('automation')
        p=self.p
        p.fill('#axBody','TODO '+'ж'*2500)
        p.click('#axTest')
        expect(p.locator('#axOut')).to_contain_text('Тест пройден')
        self.assertTrue(len(p.locator('#axOut pre').inner_text())==2505 or 'сокращ' in p.locator('#axOut').inner_text())
    def test_hidden_edits_consistent_with_export(self):
        self.go('automation')
        self.tab('write')
        p=self.p
        p.fill('#axOriginal','\n'.join('В настоящее время '+str(i) for i in range(75)))
        p.click('#axReview')
        expect(p.locator('#axStats')).to_contain_text('75')
        p.locator('#axDiff input').first.uncheck()
        with p.expect_download() as d:p.click('#axWriteDownload')
        lines=d.value.path().read_text(encoding='utf-8-sig').splitlines()
        self.assertEqual(lines[0],'В настоящее время 0')
        self.assertEqual(lines[-1],'Сейчас 74')
        p.locator('#axDiff button').last.click()
        self.assertEqual(p.input_value('#axRevision').splitlines(),lines)
    def test_unsafe_import_preserves_crm_draft(self):
        self.go('business')
        p=self.p
        p.fill('#bzName','Несохранённая заявка')
        raw=json.dumps({'format':'Mango-Request/1','name':'Плохая дата','contact':'x','service':'y',
                        'start':'2031-02-31T12:00'}).encode()
        p.locator('#bzRequestFile').set_input_files({'name':'request.json','mimeType':'application/json','buffer':raw})
        expect(p.locator('#alert')).to_contain_text(re.compile('дат|врем|формат'))
        self.assertEqual(p.input_value('#bzName'),'Несохранённая заявка')
        self.assertEqual(self.dialogs,[])
    def test_import_from_factory_keeps_draft_on_cancel(self):
        self.go('automation')
        p=self.p
        p.fill('#axBody','Текст пользователя')
        self.go('factory')
        expect(p.locator('#fSteps article').first).to_be_visible()
        p.fill('#fBody','Другие данные')
        self.accept=False
        p.click('#fToFlow')
        self.assertTrue(self.dialogs)
        self.assertEqual(p.input_value('#axBody'),'Текст пользователя')
        expect(p.locator('#factory')).to_be_visible()
    def test_changed_recipe_does_not_show_old_test(self):
        self.go('automation')
        p=self.p
        p.click('#axTest')
        expect(p.locator('#axOut')).to_contain_text('Тест пройден')
        p.locator('#axExamples button').nth(1).click()
        expect(p.locator('#axName')).to_have_value('Проверка прайса')
        self.assertNotIn('Тест пройден',p.locator('#axOut').inner_text())
    def test_failed_retry_has_visible_reason_and_recovers(self):
        self.go('automation')
        p=self.p
        p.locator('#axExamples button').nth(1).click()
        p.fill('#axBody','A;B\n1;2;3')
        p.click('#axRun')
        expect(p.locator('#axOut')).to_contain_text('CSV')
        p.fill('#axBody','A;B\n001;2')
        p.click('#axRun')
        expect(p.locator('#axOut')).to_contain_text('Скачать JSON')
        self.assertIn('"001"',p.locator('#axOut pre').inner_text())
    def test_stale_csv_response_does_not_replace_new_report(self):
        self.go('business')
        p=self.p
        p.click('[data-bz="report"]')
        p.fill('#bzMonth','2026-06')
        def choose(name):
            csv=('дата;услуга;сумма\n2026-06-08;'+name+';350').encode()
            p.set_input_files('#bzCSV',{'name':name+'.csv','mimeType':'text/csv','buffer':csv})
            p.click('#bzImport')
        p.evaluate("""() => {
          const original=window.fetch;
          let first=true;
          window.fetch=async (url,o)=>{
            const res=await original(url,o);
            if(first && url==='/api/hub' && JSON.parse(o.body).request?.action==='report'){
              first=false;
              await new Promise(resolve=>window.releaseReport=resolve);
              const result=await res.json();
              return {ok:true,json:async()=>{setTimeout(()=>window.returnedReport=true,0);return result}};
            }
            return res
          }
        }""")
        choose('Старый')
        p.wait_for_function('() => !!window.releaseReport')
        choose('Новый')
        expect(p.locator('#bzTop')).to_contain_text('Новый')
        p.evaluate('releaseReport()')
        p.wait_for_function('() => !!window.returnedReport')
        self.assertIn('Новый',p.inner_text('#bzTop'))
    def test_trial_invalidated_by_edit_during_execution(self):
        self.go('automation')
        p=self.p
        p.click('#axTest')
        p.fill('#axBody','TODO Новый вариант')
        expect(p.locator('#axTest')).to_be_enabled()
        self.assertNotIn('Тест пройден',p.inner_text('#axOut'))
    def test_empty_factory_import_never_erases_draft(self):
        self.go('factory')
        p=self.p
        expect(p.locator('#fSteps article').first).to_be_visible()
        p.fill('#fQuery','Редакторская проверка')
        p.fill('#fBody','Мой текст')
        self.accept=False
        p.click('#fImport')
        self.assertEqual(p.input_value('#fQuery'),'Редакторская проверка')
        self.assertEqual(p.input_value('#fBody'),'Мой текст')
    def test_cancel_factory_import_preserves_both_fields(self):
        self.go('team')
        p=self.p
        p.fill('#query','Другое задание')
        p.fill('#material','Свежий материал')
        self.go('factory')
        expect(p.locator('#fSteps article').first).to_be_visible()
        p.fill('#fQuery','Исходное задание')
        p.fill('#fBody','Исходный материал')
        self.accept=False
        p.click('#fImport')
        self.assertEqual(p.input_value('#fQuery'),'Исходное задание')
        self.assertEqual(p.input_value('#fBody'),'Исходный материал')
        self.assertTrue(self.dialogs)
        self.accept=True
        p.click('#fImport')
        self.assertEqual(p.input_value('#fQuery'),'Другое задание')
        self.assertEqual(p.input_value('#fBody'),'Свежий материал')
    def test_invalid_team_timeout_not_silently_replaced(self):
        self.go('factory')
        p=self.p
        expect(p.locator('#fSteps article').first).to_be_visible()
        p.fill('#fLimit','0')
        p.click('#fAdd')
        self.assertEqual(p.input_value('#fLimit'),'0')
        p.click('#fSave')
        expect(p.locator('#alert')).to_contain_text('3600')
    def test_removal_of_required_step_can_be_cancelled(self):
        self.go('automation')
        p=self.p
        p.locator('#axExamples button').filter(has_text='Видеокарточка').click()
        buttons=p.locator('#axSteps button')
        expect(buttons).to_have_count(4)
        self.accept=False
        buttons.nth(2).click()
        self.assertEqual(buttons.count(),4)
        self.accept=True
        buttons.nth(2).click()
        self.assertEqual(buttons.count(),2)
        p.select_option('#axPick','png')
        p.click('#axAdd')
        p.select_option('#axPick','video')
        p.click('#axAdd')
        expect(buttons).to_have_count(4)
    def test_edit_after_save_survives_navigation(self):
        self.go('automation')
        p=self.p
        p.fill('#axName','Новый порядок')
        p.fill('#axBody','Черновик')
        self.go('business')
        self.go('automation')
        self.assertEqual(p.input_value('#axName'),'Новый порядок')
        self.assertEqual(p.input_value('#axBody'),'Черновик')

if __name__=='__main__':unittest.main()
