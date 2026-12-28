"""Check text, mixed 2D/3D state and cancelled saves on a temporary profile."""
import json
import os
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright, expect
from ui373 import server


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        project = root/'Проект'
        project.mkdir()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
        errors = []
        with server(project,root/'Профиль') as url:
            p = browser.new_page(viewport={'width':375,'height':800})
            p.set_default_timeout(5000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(url)
            p.wait_for_selector('#home [data-motion]')
            editor = url.split('/hub37')[0]+'/motion374.html'
            p.goto(editor)
            text = 'Новый сценарий | Детали ещё не разложены по сценам.'
            p.click('[data-tab=story]')
            p.fill('#script',text)
            def save():
                p.click('#project')
                with p.expect_download() as download:
                    p.click('#save')
                return json.loads(Path(download.value.path()).read_text())
            def load(doc):
                p.set_input_files('#file',dict(name='пример.motion.json',mimeType='application/json',
                                               buffer=json.dumps(doc).encode()))
                expect(p.locator('#status')).to_contain_text('Проект открыт.')
            original=save()
            assert original.get('script')==text, 'Unbuilt script missing in project'
            assert len(original['scenes'])==4
            p.click('#project')
            p.click('#draft')
            expect(p.locator('#status')).to_contain_text('Черновик сохранён')
            p.fill('#script','Другой сценарий.')
            p.click('#project')
            p.click('#load')
            expect(p.locator('#status')).to_contain_text('Проект открыт.')
            expect(p.locator('#script')).to_have_value(text)
            p.click('#undo')
            expect(p.locator('#script')).to_have_value('Другой сценарий.')
            load(original)
            expect(p.locator('#script')).to_have_value(text)
            p.click('[data-tab=story]')
            p.click('#generate')
            expect(p.locator('#title')).to_have_value('Новый сценарий')
            # Old scene-only project files must still open.
            original.pop('script')
            load(original)
            expect(p.locator('#script')).to_have_value('\n'.join(s['title']+' | '+s['text'] for s in original['scenes']))
            frames=p.evaluate("""()=>{
                const c=document.createElement('canvas');c.width=c.height=30;
                const ctx=c.getContext('2d');
                return ['blue','red'].map(color=>{
                    ctx.fillStyle=color;ctx.fillRect(0,0,30,30);return c.toDataURL('image/png')
                });
            }""")
            p.set_input_files('#file',dict(name='рама.frames.json',mimeType='application/json',
                                           buffer=json.dumps({'frames':frames,'name':'Рама'}).encode()))
            expect(p.locator('#subject')).to_have_value('turntable')
            p.select_option('#subject','mountain')
            p.fill('#title','Другой ракурс')
            assert p.locator('#subject option[value=turntable]').count()==1
            retained=save()
            assert retained['frames']==frames
            load(retained)
            expect(p.locator('#discard3D')).to_be_visible()
            p.click('#discard3D')
            assert 'frames' not in save()
            p.click('#undo')
            p.select_option('#subject','turntable')
            restored=save()
            assert restored['frames']==frames and restored['scenes'][0]['title']=='Другой ракурс'
            p.click('#add')
            p.click('#prev')
            p.click('#delete')
            assert 'frames' not in save()
            p.click('#undo')
            assert save()['frames']==frames
            # Reject malformed script attachments without replacing the loaded project.
            broken=dict(restored,script=['Не строка'])
            p.set_input_files('#file',dict(name='повреждённый.motion.json',mimeType='application/json',
                                           buffer=json.dumps(broken).encode()))
            expect(p.locator('#status')).to_contain_text('Проверьте сценарий')
            expect(p.locator('#timeline button')).to_have_count(2)
            # Mobile bridge emulation. A cancelled system dialog never discards edits.
            p.add_init_script("""window.MangoMobile374={
                save:async(name,file)=>window.approveSave||false,
                close:()=>window.didClose=true
            }; window.confirm=()=>false""")
            p.goto(editor)
            p.fill('#title','Новое имя')
            p.click('#project')
            p.evaluate('window.mangoBack375()')
            assert not p.locator('#menu').is_visible()
            p.click('#project')
            p.click('#save')
            expect(p.locator('#status')).to_contain_text('отменено')
            p.evaluate('window.mangoBack375()')
            assert not p.evaluate('!!window.didClose')
            p.evaluate('window.approveSave=true')
            p.click('#project')
            p.click('#save')
            expect(p.locator('#status')).to_contain_text('Готово')
            p.evaluate('window.mangoBack375()')
            assert p.evaluate('window.didClose')
            # Exercise the APK's actual JavaScript bridge with asynchronous native callbacks.
            b=browser.new_page()
            b.on('pageerror',lambda e:errors.append(str(e)))
            b.evaluate("""()=>{
                window.StudioBridge={
                  speak:()=>{},cancelVoice:()=>setTimeout(()=>motionVoiceReady374(false),0),
                  voiceClear:()=>window.cleared=true,begin:()=>true,
                  append:()=>{window.abort.abort();return true},
                  abortSave:()=>window.disposed=true,finishSave:()=>{throw Error("Unexpected save")}
                };
            }""")
            b.add_script_tag(path=str(Path(__file__).resolve().parents[1]/'Source/mango-mail/assets/mobile-motion.js'))
            assert b.evaluate("""async()=>{
                const voice=new AbortController();
                const pending=MangoMobile374.speak("Текст",voice.signal);
                voice.abort();
                const speech=await pending.catch(e=>e.name);
                window.abort=new AbortController();
                const save=await MangoMobile374.save("Кадр.png",new Blob(["данные"]),abort.signal).catch(e=>e.name);
                return [speech,save,window.cleared,window.disposed];
            }""")==['AbortError','AbortError',True,True]
            b.close()
            assert not errors,errors
        browser.close()
        print('PASS unbuilt script, draft, undo, legacy JSON, temporary 2D switch, 3D deletion, back, cancelled save, Android speech and file cancellation')


if __name__=='__main__':
    run()
