"""Offline full editor regression. Requires Playwright, Chromium, FFmpeg and ffprobe."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import wave
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from ui373 import server


def run():
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        root = Path(temp)
        output = Path(os.environ.get('VID_SHOTS', temp))
        output.mkdir(exist_ok=True)
        work = root/'Кадры'
        work.mkdir()
        movie = root/'Монтаж.webm'
        subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=duration=2:size=320x180:rate=24',
                        '-c:v','libvpx','-deadline','realtime',str(movie)],check=True)
        img = root/'Цвет.png'
        subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i',
                        'color=c=green:s=128x128,drawbox=x=40:y=40:w=48:h=48:color=orange:t=fill',
                        '-frames:v','1','-threads','1',str(img)],check=True)
        audio = root/'Озвучка.wav'
        with wave.open(str(audio),'wb') as f:
            f.setparams((1,2,16000,0,'NONE','NONE'))
            f.writeframes(bytes(16000*2*2))
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                     args=['--disable-background-networking','--enable-unsafe-swiftshader'])
        errors = []
        for again in [False,True]:
            with server(work,root/'profile') as url:
                ctx = browser.new_context(viewport={'width':1366,'height':900},service_workers='block')
                def route(r):
                    if r.request.url.startswith((url.split('/hub37')[0]+'/', 'blob:', 'data:')):
                        return r.continue_()
                    errors.append(r.request.url)
                    r.abort()
                ctx.route('**/*',route)
                ctx.on('page',lambda page:page.on('pageerror',lambda e:errors.append(str(e))))
                h=ctx.new_page()
                h.goto(url)
                with h.expect_popup() as popup:
                    h.click('#home [data-video382]')
                p=popup.value
                p.set_default_timeout(7000)
                p.on('dialog',lambda d:d.accept())
                p.on('console',lambda m:print(m.type,m.text[:165]) if m.type=='error' else None)
                def state():
                    print('UI',p.inner_text('#vSave'),p.inner_text('#vMessage'),errors,flush=True)
                def dl(label,ext):
                    f=output/('studio.'+ext)
                    with p.expect_download(timeout=28000) as event:
                        p.locator('#vBody').get_by_text(label,exact=True).click()
                    event.value.save_as(f)
                    assert f.stat().st_size>200
                    return f
                def wait():
                    expect(p.locator('#vBusy')).to_be_hidden(timeout=65000)
                    state()
                def count(n):
                    expect(p.locator('.vclip')).to_have_count(n)
                def saved():
                    expect(p.locator('#vSave')).to_have_text('Сохранено',timeout=10000)
                try:
                    expect(p.locator('#vStudio')).to_be_visible()
                    wait()
                    if again:
                        saved()
                        count(4)
                        p.screenshot(path=output/'restored.png')
                        p.click('#vTemplate')
                        p.locator('#vBody .vexample').first.click()
                        count(6)
                        p.click('#vUndo')
                        count(4)
                        if os.getenv('MANGO_SPEECH_WAV'):
                            p.set_input_files('#vMedia',os.environ['MANGO_SPEECH_WAV'])
                            wait()
                            p.click('#vSub')
                            p.locator('#vBody').get_by_text('Распознать выбранный клип').click()
                            wait()
                            assert 'один' in p.inner_text('#vTracks').lower(),p.inner_text('#vTracks')
                            p.locator('#vInspect textarea').fill('Один, два, три')
                            p.locator('#vInspect textarea').blur()
                            saved()
                            assert 'Один, два, три' in p.inner_text('#vTracks')
                        print('PASS restart, recovery including media, templates, undo, caption editing')
                        break
                    p.screenshot(path=output/'empty.png')
                    p.set_input_files('#vMedia',[movie,img,audio])
                    wait()
                    count(3)
                    p.evaluate("""() => {const e=document.querySelector('#vSeek');e.value=.9;e.dispatchEvent(new Event('input'))}""")
                    p.click('#vSplit');count(4)
                    p.click('#vUndo');count(3)
                    p.click('#vRedo');count(4)
                    p.click('#vJoin')
                    p.click('#vUndo')
                    p.click('#vUndo')
                    count(3)
                    p.locator('.vclip').filter(has_text=img.name).click()
                    p.get_by_label('Дорожка',exact=True).select_option('1')
                    field=p.get_by_label('Начало, с',exact=True)
                    field.fill('0')
                    field.blur()
                    p.get_by_label('Маска',exact=True).select_option('circle')
                    p.get_by_label('Фильтр',exact=True).select_option('contrast')
                    p.get_by_text('Убрать фон по краям',exact=True).click()
                    p.get_by_label('Масштаб, ×',exact=True).fill('0.45')
                    p.get_by_label('Масштаб, ×',exact=True).blur()
                    saved()
                    p.click('#vTitle');count(4)
                    p.locator('#vInspect textarea').fill('Наш первый монтаж')
                    p.locator('#vInspect textarea').blur()
                    saved()
                    p.screenshot(path=output/'desktop.png',full_page=True)
                    for width in [320,360,412,768,1024,1366]:
                        p.set_viewport_size({'width':width,'height':855})
                        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
                        if width==360:p.screenshot(path=output/'phone.png',full_page=True)
                    p.click('#vPlay')
                    p.wait_for_timeout(400)
                    p.click('#vPlay')
                    assert float(p.input_value('#vSeek'))>0
                    p.click('#vProject')
                    archive=dl('Сохранить проект в файл','mango.zip')
                    with ZipFile(archive) as z:
                        assert z.testzip() is None
                        assert len(z.namelist())==4
                    p.click('#vDelete');count(3)
                    p.set_input_files('#vFile',archive)
                    wait()
                    count(4);saved()
                    for fmt in ['PNG · текущий кадр','GIF','WEBM','MP4']:
                        p.click('#vExport')
                        p.locator('#vBody select').select_option('1080' if fmt=='WEBM' else '540')
                        if p.locator('#vBody').get_by_text(fmt,exact=True).is_disabled():
                            print('Unsupported codec in this Chromium:',fmt)
                            p.click('#vClose')
                            continue
                        ext=fmt.lower()[:4].strip()
                        result=dl(fmt,ext)
                        wait()
                        tracks=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(result)]))['streams']
                        v=next(t for t in tracks if t['codec_type']=='video')
                        if ext in ('webm','mp4'):assert any(t['codec_type']=='audio' for t in tracks)
                        if fmt=='WEBM':assert (v['width'],v['height'])==(1920,1080)
                        print('PASS',ext,v['width'],v['height'],flush=True)
                    assert not errors,errors
                    p.close()
                except Exception:
                    state()
                    p.screenshot(path=output/'failure.png',full_page=True)
                    raise
                finally:
                    ctx.close()
        browser.close()
        assert not errors,errors


if __name__ == '__main__':
    run()
