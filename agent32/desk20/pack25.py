"""Build a complete x64 bundle from the compact kit, previous tools and verified local wheels."""
from pathlib import Path
import sys
import json
import zipfile
import hashlib
from . import full23

HERE=Path(__file__).resolve().parent
BASE='Mango-Desktop/'

def digest(data):return hashlib.sha256(data).hexdigest()

def components(cache):
    for filename,doc in json.loads((HERE/'media25-lock.json').read_text()).items():
        file=cache/filename
        if digest(file.read_bytes())!=doc['sha256']: raise ValueError('Checksum mismatch '+filename)
        with zipfile.ZipFile(file) as z:
            for part in z.namelist():
                if part.endswith('/'):continue
                if filename.startswith(('yt_dlp','libtorrent-')):
                    if '.data/' in part: continue
                    target='media25lib/'+part
                elif part.endswith('.exe'):
                    target='media25bin/'+('deno.exe' if filename.startswith('deno-') else 'ffmpeg.exe')
                elif 'licenses/' in part:
                    target='media25lib/'+part
                else:
                    continue
                yield target,z.read(part)

def build(compact,previous,cache,dest):
    manifest={}
    required={'tools23/czkawka_cli.exe':full23.CZX['win']}
    for key,h in json.loads((HERE/'voice23.json').read_text()).items():
        if not key.endswith('.so'):required['voice23/'+key]=h
    if dest.exists():raise ValueError('Choose a new output path.')
    with zipfile.ZipFile(dest,'x',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        def write(name,data):
            if name in manifest or name.startswith('/') or '..' in Path(name).parts:
                raise ValueError(name)
            manifest[name]=digest(data)
            z.writestr(BASE+name,data)
        with zipfile.ZipFile(compact) as kit:
            for path,h in json.loads(kit.read(BASE+'MANIFEST22.json')).items():
                data=kit.read(BASE+path)
                if digest(data)!=h:raise ValueError(path)
                write(path,data)
        with zipfile.ZipFile(previous) as kit:
            for path,h in required.items():
                data=kit.read(BASE+path)
                if digest(data)!=h:raise ValueError(path)
                write(path,data)
        for name,data in components(cache):write(name,data)
        z.writestr(BASE+'MANIFEST22.json',json.dumps(manifest,sort_keys=True,indent=2))
    with zipfile.ZipFile(dest) as z:
        for name,h in manifest.items():
            if digest(z.read(BASE+name))!=h: raise ValueError(name)
        if len(z.namelist())!=len(manifest)+1: raise ValueError('Extra files')
        for name in ['media25bin/ffmpeg.exe','media25bin/deno.exe','media25lib/libtorrent/__init__.cp313-win_amd64.pyd']:
            if z.read(BASE+name)[:2]!=b'MZ':raise ValueError(name)
        for name in ['yt_dlp','yt_dlp_ejs']:
            if 'media25lib/'+name+'/__init__.py' not in manifest:raise ValueError(name)
        print('PASS Windows ZIP',len(manifest),'files',dest.stat().st_size,'bytes',flush=True)

if __name__=='__main__':
    build(*map(Path,sys.argv[1:]))
