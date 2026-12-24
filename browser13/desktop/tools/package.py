"""Build the Windows portable archive from the official, checksum-pinned Electron ZIP."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib, json, os, sys, struct

root=Path(__file__).resolve().parents[1]
os.chdir(root)
runtime=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
out.mkdir(exist_ok=True,parents=True)
version=json.loads(Path('package.json').read_text())['devDependencies']['electron']
name=f'electron-v{version}-win32-x64.zip'
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
pinned=json.loads(Path('node_modules/electron/checksums.json').read_text())[name]
if digest(runtime)!=pinned:raise SystemExit('Electron checksum mismatch')
prefix='Mango Browser 13/'
model=Path('models/qwen.gguf')
model_hash='6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'
if not model.is_file() or digest(model)!=model_hash:raise SystemExit('Expected the original Qwen GGUF in models/qwen.gguf, see MODEL.md')
app=prefix+'resources/app/'
win=out/'Mango-Browser-13-Windows-x64-Offline.zip'
source=out/'Mango-Browser-13-Source.zip'
def portable(z,f):
    if f=='resources/default_app.asar':return
    dest='Mango Browser 13.exe' if f=='electron.exe' else f
    z.writestr(prefix+dest,engine.read(f))
files=['tor.cjs','tor-release.cjs','src/tor.js','src/tor.css','profiles.cjs','spaces.cjs','addons.cjs','model.cjs','MODEL.md','LICENSE-QWEN.txt','main.cjs','artex.cjs','browser.cjs','core.cjs','download.cjs','preload.cjs','library.cjs','LICENSE',
       'src/mango.svg','src/mango.png','src/index.html','package.json']
def licenses():
    for pkg in json.loads(Path('package-lock.json').read_text())['packages']:
        if not pkg:continue
        for item in Path(pkg).glob('*'):
            if item.name.lower().startswith(('license','licence','notice','copyright')) and item.is_file():
                yield item,prefix+'Notices/'+item.relative_to('node_modules').as_posix()
with ZipFile(win,'w',compression=ZIP_DEFLATED,compresslevel=5) as z,ZipFile(runtime) as engine:
    for f in engine.namelist():portable(z,f)
    for f in files+['dist/ui.js','dist/ui.css']:z.write(f,app+f)
    pty=Path('node_modules/node-pty')
    for f in [pty/'package.json',pty/'LICENSE',*(pty/'lib').rglob('*.js'),*(pty/'prebuilds/win32-x64').rglob('*')]:
        if f.is_file() and f.suffix!='.pdb' and '.test.' not in f.name:z.write(f,app+f.as_posix())
    for item,dest in licenses():z.write(item,dest)
    z.write(model,app+'models/qwen.gguf',compresslevel=1)
    z.writestr(prefix+'README-RU.txt',Path('README.md').read_text(encoding='utf-8').replace('\n','\r\n').encode('utf-8-sig'))
with ZipFile(source,'w',compression=ZIP_DEFLATED) as z:
    paths={Path(f) for f in files+['package-lock.json','README.md','.gitignore']}
    for d in ['src','tests','tools']:
        paths.update(p for p in Path(d).glob('*') if p.is_file())
    for p in sorted(paths):z.write(p,'desktop/'+p.as_posix())
def x64(data):
    assert data[:2]==b'MZ'
    pos=struct.unpack_from('<I',data,0x3c)[0]
    assert data[pos:pos+6]==b'PE\0\0\x64\x86'
with ZipFile(win) as z:
    assert z.testzip() is None
    assert len(z.namelist())==len(set(z.namelist()))
    x64(z.read(prefix+'Mango Browser 13.exe'))
    for f in ['conpty.node','conpty_console_list.node','pty.node']:
        x64(z.read(app+'node_modules/node-pty/prebuilds/win32-x64/'+f))
    for f in files+['dist/ui.js','dist/ui.css','node_modules/node-pty/lib/index.js']:
        assert z.read(app+f)==Path(f).read_bytes()
    assert not any(f.endswith(('.sqlite','.env','.log')) for f in z.namelist())
    assert [f for f in z.namelist() if f.endswith('.gguf')]==[app+'models/qwen.gguf']
    with z.open(app+'models/qwen.gguf') as weights:
        assert hashlib.file_digest(weights,'sha256').hexdigest()==model_hash
with ZipFile(source) as z:
    assert z.testzip() is None
    assert not any(f.endswith(('.sqlite','.env','.log','.gguf')) for f in z.namelist())
report=''.join(f'{digest(p)}  {p.name}\n' for p in (win,source))
(out/'SHA256SUMS.txt').write_text(report)
print(report)
