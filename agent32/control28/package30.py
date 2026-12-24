"""Build a full portable kit, signed APK and matching Web Agent sources using allowlisted inputs."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from io import BytesIO
import json,sys,re
from .package import ROOT,PREFIX,MANIFEST,android,verified,digest

HERE=ROOT/'control28'
APK='Mango-Mobile-Bridge-0.8.apk'
RESOURCES='service.html service.js artex30.json sha256.js LICENSE-sha256.txt service.py README30_RU.md'.split()
UPDATE='desk20/launch.py desk20/desktop.js desk20/bundle.py public/desktop20.js control28/index.html control28/ui.js control28/host.py control28/hub.py control28/usb.py control28/devices.html control28/devices.js'.split()
TESTS='mango22_install.py service30_test.py service30_ui.py Service30Jvm.java'.split()

def web_sources(art,az):
    blob=BytesIO()
    new=['control28/'+f for f in RESOURCES+['CenterActivity.java','ServiceActivity.java','PhoneReport.java','ArtexService.java','build30.py','package30.py']]
    new+=['tests/'+f for f in TESTS]
    replace=set(UPDATE+new+['control28/link_web.py','public/index.html','desk20/install22.py'])
    with verified(art/'Mango-29/Mango-29-GitHub.zip','fda93d49068a671883ffb345d2d24660865f6d3b7c6371a4931b7aa3b79dab9c') as old,ZipFile(blob,'w',ZIP_DEFLATED) as out:
        prefix='Mango-Web-Agent/'
        for name in old.namelist():
            assert name.startswith(prefix)
            rel=name[len(prefix):]
            if rel in replace or rel.startswith('native/android/'):continue
            content=old.read(name)
            if rel=='README.md':
                content=('''# Mango 30 · Mobile Service

Откройте [инструкцию](control28/README30_RU.md). В папке native/android готовые исходники Bridge 0.8. Для локального Web Agent скопируйте из полного комплекта control28/engine, control28/Mango-Mobile-Bridge-0.8.apk и voice23 с сохранением путей. Для запуска из исходников требуются зависимости Python. Диагностика также доступна из Windows без отдельной установки. Этот снимок включает изменения к исходникам 29. Инструкции выпуска 29 оставлены в control28/GITHUB29.md как справочные.

''').encode()
            out.writestr(name,content)
        for n in sorted(replace):out.writestr(prefix+n,(ROOT/n).read_bytes())
        with ZipFile(BytesIO(az)) as z:
            for n in z.namelist():out.writestr(prefix+'native/'+n,z.read(n))
    with ZipFile(blob) as z:
        assert len(z.namelist())==len(set(z.namelist())) and not z.testzip()
        assert not any(n.endswith(('.jks','.pem','.env','.keystore','.key','.db','.apk','.exe')) for n in z.namelist())
        print('Checked Web Agent sources',len(z.namelist()),flush=True)
    return blob.getvalue()

def build(art,work):
    kit=art/'Mango-29/Mango-29-Windows-x64.zip'
    dest=work/'Mango-30-Windows-x64.zip'
    manifest={};seen=set()
    az=android(work/'android')
    sources=web_sources(art,az)
    with verified(kit,'19ede9fd92f5cc16b7de74f646f18123ff7c2bc023d966c28ceca6c7832211f5') as old, ZipFile(dest,'w',ZIP_DEFLATED,compresslevel=5) as z:
        def add(n,b):
            assert n.casefold() not in seen and re.fullmatch(r'[\w +@()\-./]+',n)
            assert all(p and not p.endswith((' ','.')) for p in n.split('/'))
            seen.add(n.casefold());manifest[n]=digest(b)
            z.writestr(PREFIX+n,b)
        prev=json.loads(old.read(PREFIX+MANIFEST))
        update=json.loads(old.read(PREFIX+'Web-Agent-Update/from25.json'))
        for k in update['replace']:
            update['check'][k]=prev['Web-Agent-Update/'+k if 'Web-Agent-Update/'+k in prev else k]
        update['check'].update((k,v) for k,v in prev.items() if k.startswith(('control28/','mobile26/')))
        for n,h in prev.items():
            b=old.read(PREFIX+n)
            assert digest(b)==h,n
            if n=='control28/Mango-Mobile-Bridge-0.7.apk':continue
            if n in UPDATE:b=(ROOT/n).read_bytes()
            if n=='install22.py':b=(ROOT/'desk20/install22.py').read_bytes()
            if n=='link_web.py':b=(HERE/n).read_bytes()
            if n=='Web-Agent-Update/public/index.html':b=(ROOT/'public/index.html').read_bytes()
            if n=='Source/Android.zip':b=az
            if n=='Source/tests/mango22_install.py':b=(ROOT/'tests/mango22_install.py').read_bytes()
            if n=='README_RU.md':b=(HERE/'README30_RU.md').read_bytes()+b'\n\n---\n\n'+b
            if n=='Start-Control-Deck.cmd':add('Start-Mobile-Service.cmd',b.replace(b' --deck',b' --service'))
            add(n,b)
        add('Web-Agent-Update/from29.json',json.dumps(update,indent=2).encode())
        add('Source/Mango-Web-Agent-30.zip',sources)
        for f in TESTS[1:]:add('Source/tests/'+f,(ROOT/'tests'/f).read_bytes())
        for f in RESOURCES+[APK]:add('control28/'+f,(HERE/f).read_bytes())
        with verified(work/'windows-tools.zip','89d108360a3bf2924d3bea837239edaccc22fd6ff5befd3787c4348a9fe4f09d') as tools:
            for f in ['fastboot.exe','AdbWinApi.dll','AdbWinUsbApi.dll','NOTICE.txt','source.properties']:
                add('control28/engine/platform-tools/'+f,tools.read('platform-tools/'+f))
        z.writestr(PREFIX+MANIFEST,json.dumps(manifest,sort_keys=True,indent=2))
    with ZipFile(dest) as z:
        assert len(z.namelist())==len(manifest)+1 and not z.testzip()
        for n,h in manifest.items():assert digest(z.read(PREFIX+n))==h
        assert z.read(PREFIX+'control28/'+APK)==(work/'result.apk').read_bytes()
        print('Verified ZIP',len(manifest),dest.stat().st_size,flush=True)

if __name__=='__main__':build(*map(Path,sys.argv[1:]))
