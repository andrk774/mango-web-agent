"""Create the offline desktop distribution from verified Mango 25 and Deck kits."""
import hashlib
import io
import json
import os
import re
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED,ZipFile

ROOT=Path(__file__).resolve().parents[1]
PREFIX='Mango-Desktop/'
APK='Mango-Mobile-Bridge-0.6.apk'
MANIFEST='MANIFEST22.json'
OUT='Mango-28-Windows-x64.zip'

def digest(data):
    return hashlib.sha256(data).hexdigest()

def verified(file,sha):
    with file.open('rb') as src:
        if hashlib.file_digest(src,'sha256').hexdigest()!=sha:
            raise ValueError('Unexpected base archive ' + file.name)
    return ZipFile(file)

def android(root):
    target=io.BytesIO()
    with ZipFile(target,'w',ZIP_DEFLATED,compresslevel=8) as z:
        for f in sorted(root.rglob('*')):
            if not f.is_file():continue
            rel=f.relative_to(root).as_posix()
            if not (rel.startswith(('app/src/','gradle/wrapper/')) or rel in (
                'app/build.gradle.kts','gradlew','gradlew.bat','gradle.properties',
                'settings.gradle.kts','build.gradle.kts','gradle/libs.versions.toml')):continue
            if f.is_symlink() or f.suffix.lower() in ('.jks','.p12','.pem','.key','.keystore'):
                raise ValueError(rel)
            z.write(f,'android/'+rel)
    return target.getvalue()

def build(art,work,dest):
    desktop=art/'Mango-25/Mango-25-Windows-x64.zip'
    agent=art/'Mango-25/Mango-Web-Agent-25-Source.zip'
    deck=art/'Mango-Control-Deck/Mango-Control-Deck-1.0-Windows-x64.zip'
    manifest={}
    seen=set()
    replaces=['desk20/launch.py','public/desktop20.js','desk20/desktop.js','desk20/bundle.py']
    osfiles=replaces+['app.py','public/index.html']
    with (verified(desktop,'85a25840079cf4bed06767f8c6c64ff89667c0e7ac64c98ccc4b8eddb3d104d9') as old,
          verified(agent,'e3751dd107b31f169d06171120286f65f8b08f5414db011045bbd879eb8a9a0e') as web,
          verified(deck,'9c4deda69a46306e8d35a4655cee646112e97f681c49db83253bda5f1a616067') as engine,
          ZipFile(dest,'x',ZIP_DEFLATED,compresslevel=6) as z):
        def emit(name,data):
            if (name.casefold() in seen or not re.fullmatch(r'[\w +@()\-./]+',name)
                or any(not p or p.endswith((' ','.')) for p in name.split('/'))):
                raise ValueError(name)
            manifest[name]=digest(data)
            seen.add(name.casefold())
            z.writestr(PREFIX+name,data)
        readme=(ROOT/'control28/README_RU.md').read_bytes()
        previous=json.loads(old.read(PREFIX+MANIFEST))
        for name,h in previous.items():
            data=old.read(PREFIX+name)
            if digest(data)!=h:raise ValueError(name)
            if name in replaces:data=(ROOT/name).read_bytes()
            if name=='install22.py':data=(ROOT/'desk20/install22.py').read_bytes()
            if name=='README_RU.md':data=readme+b'\n\n---\n\n'+data
            emit(name,data)
        assert all(n in manifest for n in replaces)
        cmd=old.read(PREFIX+'Start-Mango.cmd')
        assert cmd.count(b'"desk20\\launch.py"')==1
        emit('Start-Control-Deck.cmd',cmd.replace(b'"desk20\\launch.py"',b'"desk20\\launch.py" --deck'))
        emit('Connect-Web-Agent.cmd',b'@echo off\r\nsetlocal DisableDelayedExpansion\r\ncd /d "%~dp0"\r\n"runtime\\python.exe" -B -X utf8 "link_web.py" "%~1"\r\npause\r\n')
        emit('link_web.py',(ROOT/'control28/link_web.py').read_bytes())
        for name in ['app.py','public/index.html']:
            emit('Web-Agent-Update/'+name,(ROOT/name).read_bytes())
        known={p:digest(web.read('Mango-Web-Agent/'+p)) for p in osfiles}
        emit('Web-Agent-Update/previous.json',json.dumps(known,indent=2).encode())
        for n in ['__init__.py','host.py','lan.py','index.html','ui.js',APK,'README_RU.md']:
            emit('control28/'+n,(ROOT/'control28'/n).read_bytes())
        for n in ['__init__.py','errors.py','features.py','server.py','support.py','recognition.py']:
            emit('mobile26/'+n,(ROOT/'mobile26'/n).read_bytes())
        for file in sorted((ROOT/'mobile26/web').glob('*')):
            if file.suffix in ('.js','.svg','.css','.html'):
                emit('mobile26/web/'+file.name,file.read_bytes())
        for name in engine.namelist():
            sub=name.removeprefix('Mango-Control-Deck/')
            if sub.endswith(('.apk','.cmd','README-RU.txt','/')):continue
            emit('control28/engine/'+sub,engine.read(name))
        print('Desktop, Web Agent extension, Android and native engine',len(manifest),flush=True)
        for file in sorted((work/'wincrypto').rglob('*')):
            if file.is_file() and not file.is_symlink() and '__pycache__' not in file.parts and 'bin' not in file.parts:
                emit('vendor/'+file.relative_to(work/'wincrypto').as_posix(),file.read_bytes())
        assert 'vendor/_cffi_backend.cp313-win_amd64.pyd' in manifest
        emit('Source/Android.zip',android(work/'Mango-Control-Deck-Source/android'))
        for test in ['control28_test.py','control28_ui.py']:
            emit('Source/tests/'+test,(ROOT/'tests'/test).read_bytes())
        z.writestr(PREFIX+MANIFEST,json.dumps(manifest,indent=2,sort_keys=True))
    with ZipFile(dest) as src:
        assert len(src.namelist())==len(manifest)+1 and src.testzip() is None
        assert json.loads(src.read(PREFIX+MANIFEST))==manifest
        assert all(digest(src.read(PREFIX+n))==h for n,h in manifest.items())
        diff=[n for n in previous if previous[n]!=manifest[n]]
        assert set(diff)<=set(replaces+['install22.py','README_RU.md'])
        print(len(manifest),'verified, base files',len(previous),'modified',diff)
        print(dest.stat().st_size, 'bytes, longest path',max(map(len,manifest)))
if __name__=='__main__':
    build(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3])/OUT)
