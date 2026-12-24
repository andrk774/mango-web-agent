"""Build an importable archive from pure Python wheels, including license notices."""
from pathlib import Path
import zipfile
import hashlib

PINS={'telethon':'1.46.0','segno':'1.6.6','pyasn1':'0.6.5','pyaes':'1.6.1','rsa':'4.9.1'}

if __name__=='__main__':
    base=Path(__file__).resolve().parent
    deps=base.parent/'work/sync21/deps'
    with zipfile.ZipFile(base/'telegram-libs.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name,version in PINS.items():
            meta=deps/(name+'-'+version+'.dist-info')
            license_files=[f for f in meta.rglob('LICENSE*') if f.is_file()]
            assert license_files and (deps/name/'__init__.py').is_file()
            for f in sorted((deps/name).rglob('*.py'))+license_files+[meta/'METADATA']:
                item=zipfile.ZipInfo(f.relative_to(deps).as_posix())
                z.writestr(item,f.read_bytes(),compress_type=zipfile.ZIP_DEFLATED)
    print(hashlib.sha256((base/'telegram-libs.zip').read_bytes()).hexdigest())

