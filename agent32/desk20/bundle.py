"""Reproduce the portable distribution from the unmodified v0.8.7 release and Mango Devices."""
from pathlib import Path
import hashlib
import json
import struct
import zipfile

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT/'work'/'desk20'
HERE = ROOT/'desk20'
PUBLIC = ROOT/'public'
VERSION = '0.8.7'
DIGEST = '7858468503f4f7d036b670b698b83aecca5083373497506f6702df4d9b3bee1a'
SELECTED = ('rust-explorer.exe', 'Task manager.exe', 'photoview.exe', 'wintools.exe',
            'rust-settings.exe', 'rs-wallpaper.exe', 'topbar.exe', 'wiztree.exe', 'oxid-settings.exe')


def components():
    """Read the name and byte slices in the PAYLOAD table defined by upstream build.rs.
    The coordinates apply only to this immutable release (verified before reading)."""
    src = (WORK/'WinRust.exe').read_bytes()
    if hashlib.sha256(src).hexdigest() != DIGEST:
        raise ValueError('Wrong upstream release')
    project = WORK/('WinRust-'+VERSION)
    expected = [s.split('=')[0].strip() for s in (project/'payload.txt').read_text().splitlines()
                if s.strip() and not s.startswith('#')]
    def segment(pointer, size):
        start = pointer - 0x14009F000 + 0x9D800
        if not (0 < size and 0 <= start < start + size <= len(src)):
            raise ValueError('Invalid release layout')
        return src[start:start+size]
    parts = {}
    for i, name in enumerate(expected):
        a, n, b, length = struct.unpack_from('<4Q',src,32187440+i*32)
        if segment(a,n).decode() != name:
            raise ValueError('Unexpected release component')
        if name in SELECTED:
            data = segment(b,length)
            pe, = struct.unpack_from('<I',data,60)
            if not (data[:2]==b'MZ' and data[pe:pe+6]==b'PE\x00\x00\x64\x86'):
                raise ValueError('Windows x64 image expected')
            parts[name] = data
    if set(parts) != set(SELECTED):
        raise ValueError('Incomplete distribution')
    return parts


def manifest(parts):
    return dict(version=VERSION, release='https://github.com/The-Rustceeans/WinRust/releases/tag/v'+VERSION,
                sha256=DIGEST, files={key:hashlib.sha256(value).hexdigest() for key,value in parts.items()})


def js():
    s = (HERE/'desktop.js').read_text(encoding='utf8')
    s = s.replace('// VAULT_MODULE',(HERE/'vault.js').read_text(encoding='utf8'))
    s = s.replace('// SYNC_MODULE',(HERE/'sync21.js').read_text(encoding='utf8'))
    project_data=(HERE/'projects22.json').read_text(encoding='utf8')
    panel=(HERE/'work22.js').read_text(encoding='utf8').replace('PROJECTS_HERE',project_data)
    s = s.replace('// WORK_MODULE',panel)
    s=s.replace('// LAB_MODULE',(HERE/'vendor23.js').read_text(encoding='utf8')+'\n'+(HERE/'lab23.js').read_text(encoding='utf8')+'\n'+(HERE/'hub24.js').read_text(encoding='utf8')+'\n'+(HERE/'media25.js').read_text(encoding='utf8'))
    css = (HERE/'desktop.css').read_text(encoding='utf8')
    (PUBLIC/'desktop20.js').write_text(s.replace('STYLES_HERE',json.dumps(css,ensure_ascii=False)),encoding='utf8')


def build():
    js()
    parts = components()
    checksum = manifest(parts)
    if json.loads((HERE/'components.json').read_text()) != checksum:
        raise ValueError('Component hash mismatch')
    target = PUBLIC/'Mango-Desktop-building.zip'
    base = 'Mango-Desktop/'
    with zipfile.ZipFile(PUBLIC/'Mango-Devices.zip') as kit, zipfile.ZipFile(
            target, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for member in kit.namelist():
            path = member.removeprefix('Mango-Devices/')
            if path in ('Start-Mango.cmd','README_RU.md','WINDOWS_RU.md'):
                path = 'device19/'+path
            if path not in ('device19/Start-Mango.cmd','device19/engine.py'):
                z.writestr(base+path,kit.read(member))
        z.write(ROOT/'device19/engine.py',base+'device19/engine.py')
        for name,data in parts.items():
            z.writestr(base+'desk20/native/'+name,data)
        for name in ['browser.py','offline.py','bundle.py','launch.py','__init__.py','components.json','desktop.css',
                     'requirements-media25.txt','GPL-3.0.txt','media25-lock.json','media25.py','media25.js','torrent25.py','video25.py','LICENSE-libtorrent.txt','MEDIA25_RU.md','hub24.py','hub24.js','feeds24.py','channels24.py','downloads24.py','lab23.py','watch23.py','voice23.py','voice23.json','reader23.py','ijson23.zip','LICENSE23.txt',
                     'lab23.js','vendor23.js','desktop.js','work22.js','projects22.json','vault.js','sync21.js','telegram_link.py','sync21.py','sync_deps.py','telegram-libs.zip',
                     'index.html','LICENSE-WinRust.txt','LICENSE-PDF.txt','README_RU.md']:
            z.write(HERE/name,base+'desk20/'+name)
        for name in ['Start-Mango.cmd','Connect-Telegram.cmd','Check-Mango.cmd','Install-Mango.cmd','Find-Duplicates.cmd','duplicates23.py','Setup-QMD.cmd','setup_qmd23.py','qmd23-lock.json','install22.py','README_RU.md']:
            z.write(HERE/name,base+name)
        for name in ['desktop20.js','zip93.js','pdf.min.mjs','pdf.worker.min.mjs']:
            z.write(PUBLIC/name,base+'public/'+name)
        for name in ('__init__.py','host.py','lan.py','index.html','ui.js','hub.py','usb.py','devices.html','devices.js','service.html','service.js','service.py','artex30.json','artex31.py','artex31.js','artex.html','windows31.py','windows31.ps1','sha256.js','LICENSE-sha256.txt'):
            z.write(ROOT/'control28'/name,base+'control28/'+name)
        for name in ('__init__.py','errors.py','features.py','server.py','support.py','recognition.py'):
            z.write(ROOT/'mobile26'/name,base+'mobile26/'+name)
        files = {name.removeprefix(base): hashlib.sha256(z.read(name)).hexdigest()
                 for name in z.namelist() if not name.endswith('/')}
        z.writestr(base+'MANIFEST22.json',json.dumps(files,sort_keys=True,indent=2))
    with zipfile.ZipFile(target) as z:
        assert z.testzip() is None and len(set(z.namelist())) == len(z.namelist())
        for name,digest in checksum['files'].items():
            assert hashlib.sha256(z.read(base+'desk20/native/'+name)).hexdigest()==digest
        print('ZIP',len(z.namelist()),target.stat().st_size)
    target.replace(PUBLIC/'Mango-Desktop.zip')


if __name__=='__main__':
    build()
