"""Build the Web Agent bundle and optional Windows package using locally verified inputs."""
from pathlib import Path
import sys,zipfile,hashlib
src=Path(__file__).resolve().parent
root=src.parent
work=root/'work/device19'
public=root/'public'


def build_js():
    js=(src/'core.js').read_text(encoding='utf-8').replace('STYLE_HERE',(src/'style.css').read_text(encoding='utf-8'))
    (public/'device19.js').write_text(js,encoding='utf-8')


def pack(runtime):
    wheels=sorted(work.glob('*.whl'))+sorted((work/'cpu').glob('*.whl'))
    assert wheels
    expected={line.split()[1]:line.split()[0] for line in (src/'wheels.sha256').read_text().splitlines()}
    assert {w.name:hashlib.sha256(w.read_bytes()).hexdigest() for w in wheels}==expected
    top='Mango-Devices/'
    with zipfile.ZipFile(public/'Mango-Devices.zip','w',zipfile.ZIP_DEFLATED,compresslevel=6) as output:
        for path in [*src.glob('*.py'),src/'index.html',src/'core.js',src/'style.css',src/'wheels.sha256',
                     public/'device19.js',public/'Mango-Live.zip',root/'LICENSE',root/'download_model.py']:
            output.write(path,top+str(path.relative_to(root)).replace('\\','/'))
        for f in ['build.py','core.js','actor.bundle.js','actor.cjs','actor.js','portable.js','style.css','layout.html','README_RU.md']:
            output.write(root/'live18'/f,top+'live18/'+f)
        for f in ['Start-Mango.cmd','README_RU.md','WINDOWS_RU.md']:
            output.write(src/f,top+f)
        output.writestr(top+'models/README.txt','Place trusted chat GGUF models here. Restart Mango or refresh Artex AI.')
        for w in wheels:
            with zipfile.ZipFile(w) as z:
                for item in z.namelist():
                    assert '..' not in item.split('/') and not item.startswith('/')
                    if not item.endswith('/'):
                        output.writestr(top+'vendor/'+item,z.read(item))
        with zipfile.ZipFile(runtime) as z:
            for f in z.namelist():
                if f.startswith('Mango-Forma/runtime/') and len(f.split('/'))==3 and f.split('/')[-1] and not f.endswith('._pth'):
                    output.writestr(top+'runtime/'+f.split('/')[-1],z.read(f))
        output.writestr(top+'runtime/python313._pth','python313.zip\n.\n..\n../vendor\n')
    with zipfile.ZipFile(public/'Mango-Devices.zip') as z:
        assert z.testzip() is None
        assert len(z.namelist())==len(set(z.namelist()))
        for file in ['runtime/python.exe','runtime/python313.dll','vendor/openrazer_win/__init__.py','vendor/openrgb/__init__.py','runtime/LICENSE.txt']:
            assert top+file in z.namelist()
        print('Portable:',len(z.namelist()),'files')


if __name__=='__main__':
    build_js()
    if len(sys.argv)==2:
        pack(sys.argv[1])
