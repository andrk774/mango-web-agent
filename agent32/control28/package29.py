"""Release Mango 29 from clean local inputs. Build binaries first via build29.py."""
import hashlib,json,os,sys,re
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from .package import verified, android, digest, MANIFEST, ROOT, PREFIX

HERE=ROOT/'control28'
APP='Mango-Mobile-Bridge-0.7.apk'
OLD='Mango-Mobile-Bridge-0.6.apk'
REPLACED=['desk20/launch.py','desk20/desktop.js','desk20/bundle.py','desk20/voice23.py','public/desktop20.js']
UPDATE=['app.py','public/index.html','modules102.json']
PROBES=['public/'+n+'.js' for n in 'plus tripo11 media12 video team11 ui browser93'.split()]
CODE='__init__.py host.py usb.py hub.py lan.py index.html ui.js devices.html devices.js README29_RU.md'.split()
TESTS='control28_test.py control28_ui.py control29_test.py control29_ui.py mango22_install.py'.split()
def build(art,work,out):
    agent=art/'Mango-25/Mango-Web-Agent-25-Source.zip'
    old=art/'Mango-28/Mango-28-Windows-x64.zip'
    out.mkdir(exist_ok=True)
    manifest={}
    seen=set()
    dest=out/'Mango-29-Windows-x64.zip'
    with (verified(agent,'e3751dd107b31f169d06171120286f65f8b08f5414db011045bbd879eb8a9a0e') as web,
          verified(old,'5a06b4b05fb9ed63b6f77a289b615a0f835feab9b3727eddd65a9b3855eaf3d2') as kit,
          verified(work/'scrcpy.zip','c605b06a5875f54dcceecc499dcee0eca0e3102ecfacf738660c12dbcbdc78d4') as usb,
          ZipFile(dest,'x',ZIP_DEFLATED,compresslevel=6) as z):
        def emit(n,data):
            if (not re.fullmatch(r'[\w +@()\-./]+',n) or n.casefold() in seen or
                    any(not p or p.endswith((' ','.')) for p in n.split('/'))):raise ValueError(n)
            manifest[n]=digest(data)
            seen.add(n.casefold())
            z.writestr(PREFIX+n,data)
        oldfiles=json.loads(kit.read(PREFIX+MANIFEST))
        for n,h in oldfiles.items():
            b=kit.read(PREFIX+n)
            assert digest(b)==h
            if n.startswith(('Source/','Web-Agent-Update/')):continue
            if n in ('control28/'+OLD,'control28/README_RU.md'):continue
            if n in REPLACED:b=(ROOT/n).read_bytes()
            if n=='README_RU.md':b=(HERE/'README29_RU.md').read_bytes()+b'\n\n---\n\n'+b.split(b'\n\n---\n\n',1)[1]
            if n=='install22.py':b=(ROOT/'desk20/install22.py').read_bytes()
            if n=='link_web.py':b=(HERE/n).read_bytes()
            if n.startswith('control28/') and '/' not in n[10:]:continue
            if n.startswith('control28/engine/') and not n.startswith('control28/engine/licenses/'):
                f=work/'win'/Path(n).name
                if f.is_file():b=f.read_bytes()
            emit(n,b)
        print('Base and engine',len(manifest),flush=True)
        for n in CODE+[APP]:
            emit('control28/'+n,(HERE/n).read_bytes())
        for n in usb.namelist():
            if n.endswith(('/','.bat','.vbs')):continue
            emit('control28/engine/scrcpy/'+Path(n).name,usb.read(n))
        for n in UPDATE:
            emit('Web-Agent-Update/'+n,(ROOT/n).read_bytes())
        for version in ['25','28']:
            checks={n:digest(web.read('Mango-Web-Agent/'+n)) for n in REPLACED+UPDATE+PROBES}
            if version=='28':
                for n in REPLACED:
                    if n!='desk20/voice23.py':checks[n]=oldfiles[n]
                for n in ['app.py','public/index.html']:checks[n]=oldfiles['Web-Agent-Update/'+n]
                checks.update({n:h for n,h in oldfiles.items() if n.startswith(('control28/','mobile26/'))})
            emit('Web-Agent-Update/from'+version+'.json',json.dumps(dict(check=checks,replace=REPLACED+UPDATE),indent=2).encode())
        emit('Source/Android.zip',android(work/'Mango-Control-Deck-Source/android'))
        for n in TESTS:emit('Source/tests/'+n,(ROOT/'tests'/n).read_bytes())
        for need in ('control28/engine/scrcpy/adb.exe','control28/engine/scrcpy/scrcpy.exe','control28/engine/MangoControlDeck.exe','control28/host.py','control28/'+APP):
            assert need in manifest
        assert manifest['control28/engine/MangoControlDeck.exe']!=oldfiles['control28/engine/MangoControlDeck.exe']
        z.writestr(PREFIX+MANIFEST,json.dumps(manifest,sort_keys=True,indent=2))
    with ZipFile(dest) as z:
        assert len(z.namelist())==len(manifest)+1 and not z.testzip()
        assert all(digest(z.read(PREFIX+n))==h for n,h in manifest.items())
        print('Verified',len(manifest),'files, bytes',dest.stat().st_size,flush=True)

if __name__=='__main__':build(*map(Path,sys.argv[1:]))
