"""Build from approved files and release 30, checking the whole package in streaming mode."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED,ZIP_STORED
from io import BytesIO
import json,sys,re,hashlib,shutil
from .package import ROOT,PREFIX,MANIFEST,android,verified,digest

HERE=ROOT/'control28'
APK='Mango-Mobile-Bridge-0.9.apk'
MODEL='6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'
BASE='87d3e6b5c42ddf629b8f54352f103e9ca2b0377f162a4213ef73300b5c53fbe3'
UPDATE='desk20/launch.py desk20/index.html desk20/bundle.py public/desktop20.js control28/index.html control28/ui.js control28/host.py control28/hub.py control28/devices.html control28/devices.js control28/service.html'.split()
RESOURCES='artex.html artex31.js artex31.py windows31.py windows31.ps1 README31_RU.md'.split()
TESTS='artex31_test.py artex31_ui.py artex31_tab.py mango22_install.py'.split()
SOURCE='Mango-Web-Agent/'
def sha(f):
    with f.open('rb') as r:return hashlib.file_digest(r,'sha256').hexdigest()
def web_sources(src,az):
    replace=set(UPDATE+['control28/'+n for n in RESOURCES+['CenterActivity.java','build31.py','package31.py','link_web.py']]
                +['tests/'+n for n in TESTS]+['desk20/install22.py','public/index.html','public/tabagent.js'])
    blob=BytesIO()
    with ZipFile(blob,'w',ZIP_DEFLATED) as out:
        for n in src.namelist():
            assert n.startswith(SOURCE)
            rel=n[len(SOURCE):]
            if rel in replace or rel.startswith('native/android/'):continue
            b=src.read(n)
            if rel=='README.md':b=(HERE/'README31_RU.md').read_bytes()+b'\n\n---\n\n'+b
            out.writestr(n,b)
        for n in sorted(replace):out.writestr(SOURCE+n,(ROOT/n).read_bytes())
        with ZipFile(BytesIO(az)) as androidzip:
            for n in androidzip.namelist():out.writestr(SOURCE+'native/'+n,androidzip.read(n))
    with ZipFile(blob) as z:
        assert len(z.namelist())==len(set(z.namelist())) and not z.testzip()
        assert not any(n.endswith(('.jks','.pem','.env','.keystore','.key','.db','.apk','.exe')) for n in z.namelist())
    return blob.getvalue()
def build(art,work):
    kit=art/'Mango-30/Mango-30-Windows-x64.zip'
    folder=art/'Mango-31'
    folder.mkdir(exist_ok=True)
    dest=folder/'Mango-31-Windows-x64.zip'
    assert not dest.exists()
    az=android(work/'android')
    model=ROOT/'models/qwen.gguf'
    assert sha(model)==MODEL
    assert digest((HERE/APK).read_bytes())==sha(work/'result.apk')
    manifest={};seen=set()
    with verified(kit,BASE) as old, ZipFile(BytesIO(old.read(PREFIX+'Source/Mango-Web-Agent-30.zip'))) as src, ZipFile(dest,'x',ZIP_DEFLATED,compresslevel=4) as z:
        sources=web_sources(src,az)
        print('Web Agent source verified',len(sources),flush=True)
        def add(n,b):
            assert n.casefold() not in seen and re.fullmatch(r'[\w +@()\-./]+',n)
            assert all(p and not p.endswith((' ','.')) for p in n.split('/'))
            seen.add(n.casefold());manifest[n]=digest(b)
            z.writestr(PREFIX+n,b)
        prev=json.loads(old.read(PREFIX+MANIFEST))
        assert set(UPDATE)<=prev.keys()
        update=json.loads(old.read(PREFIX+'Web-Agent-Update/from25.json'))
        for k in update['replace']:
            update['check'][k]=prev['Web-Agent-Update/'+k if 'Web-Agent-Update/'+k in prev else k]
        update['check'].update((k,v) for k,v in prev.items() if k.startswith(('control28/','mobile26/')))
        def mapping(data):
            for name in ['public/tabagent.js','desk20/index.html']:
                if name not in data['replace']:data['replace'].append(name)
                data['check'][name]=digest(src.read(SOURCE+name))
            return json.dumps(data,indent=2).encode()
        add('Web-Agent-Update/from30.json',mapping(update))
        for n,h in prev.items():
            b=old.read(PREFIX+n)
            assert digest(b)==h,n
            if n in ['control28/Mango-Mobile-Bridge-0.8.apk','Source/Mango-Web-Agent-30.zip']:continue
            if n in UPDATE:b=(ROOT/n).read_bytes()
            if n=='install22.py':b=(ROOT/'desk20/install22.py').read_bytes()
            if n=='link_web.py':b=(HERE/n).read_bytes()
            if n=='Web-Agent-Update/public/index.html':b=(ROOT/'public/index.html').read_bytes()
            if n.startswith('Web-Agent-Update/from'):b=mapping(json.loads(b))
            if n=='Source/Android.zip':b=az
            if n=='Source/tests/mango22_install.py':b=(ROOT/'tests/mango22_install.py').read_bytes()
            if n=='README_RU.md':b=(HERE/'README31_RU.md').read_bytes()+b'\n\n---\n\n'+b
            if n=='Start-Control-Deck.cmd':add('Start-Artex.cmd',b.replace(b' --deck',b' --artex'))
            add(n,b)
        add('Web-Agent-Update/public/tabagent.js',(ROOT/'public/tabagent.js').read_bytes())
        add('Source/Mango-Web-Agent-31.zip',sources)
        for f in TESTS[:-1]:add('Source/tests/'+f,(ROOT/'tests'/f).read_bytes())
        for f in RESOURCES+[APK]:add('control28/'+f,(HERE/f).read_bytes())
        add('voice23/libvosk.so',(work/'voice23/libvosk.so').read_bytes())
        add('models/Apache-2.0.txt',Path('/usr/share/common-licenses/Apache-2.0').read_bytes())
        assert 'models/qwen.gguf' not in seen
        manifest['models/qwen.gguf']=MODEL
        z.write(model,PREFIX+'models/qwen.gguf',compress_type=ZIP_STORED)
        z.writestr(PREFIX+MANIFEST,json.dumps(manifest,sort_keys=True,indent=2))
    with ZipFile(dest) as z:
        assert len(z.namelist())==len(manifest)+1 and not z.testzip()
        for n,h in manifest.items():
            with z.open(PREFIX+n) as data:assert hashlib.file_digest(data,'sha256').hexdigest()==h,n
        assert z.read(PREFIX+'control28/'+APK)==(work/'result.apk').read_bytes()
    print('Verified ZIP',len(manifest),dest.stat().st_size,sha(dest),flush=True)
    (folder/'Mango-Web-Agent-31.zip').write_bytes(sources)
    (folder/'Mango-Mobile-Bridge-0.9-Source.zip').write_bytes(az)
    for name in [APK,'README31_RU.md']:shutil.copyfile(HERE/name,folder/name)
    for name in ['Artex.png','Artex-mobile.png']:shutil.copyfile(work/name,folder/name)

if __name__=='__main__':build(*map(Path,sys.argv[1:]))
