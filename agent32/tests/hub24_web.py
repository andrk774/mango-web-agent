"""Offline Web Agent run using a separate home and a throwaway database."""
import os, tempfile, time
from pathlib import Path
from desk20_ui import sync_playwright,make,server,base,expect,errors,ROOT

with sync_playwright() as pw,tempfile.TemporaryDirectory() as d:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    os.environ.update(HOME=d,MANGO_LOCAL_DESKTOP='1',MANGO_LAB_HOME=d+'/lab')
    os.environ.pop('MANGO_CLOUD_BACKUP',None)
    with server(d):
        p=make(b)
        p.set_default_timeout(12000)
        p.goto(base+'#desktop')
        one=p.locator('#desktop20').locator
        one('[data-go="hub24"]').first.click()
        one('#hub-create').click()
        one('#kind24').select_option('local')
        one('#address24').fill('Заметки')
        one('#raw24').fill('Mango Web Agent · тест полки')
        one('#add24').click()
        expect(one('#cards24')).to_contain_text('тест полки')
        one('#webShelf24-0').click()
        expect(one('#message')).to_contain_text('Заметка сохранена на полке')
        p.reload()
        one('[data-go="hub24"]').first.click()
        expect(one('#cards24')).to_contain_text('тест полки')
        p.route('https://**/*',lambda route:route.abort())
        p.goto(base+'#media/youtube/test')
        p.locator('#md-save25').click()
        expect(one('#url25')).to_have_value('https://www.youtube.com/watch?v=jNQXAC9IVRw')
        expect(one('#jobs25')).to_contain_text('Здесь появятся')
        p.close()
    b.close()
assert not errors,errors
print('PASS Web Agent desktop, collector and shelf')

