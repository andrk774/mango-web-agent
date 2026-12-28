"""Native Sculta conversion for owner sessions on Windows. No uploaded commands."""
import base64
import hashlib
import math
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import threading

ENGINE = Path(__file__).resolve().with_name('sculta.exe')
SHA256 = '94a038da7e9868b0b98cf42176a766965d8a6b55904fa8372da569d49391a947'
SLOTS = threading.BoundedSemaphore(1)


def convert(exe, data):
    fmt = data['format']
    if fmt not in ('obj', 'glb', 'step') or len(data['mesh']) > 6100000:
        raise ValueError('Недоступный формат или размер.')
    mesh = base64.b64decode(data['mesh'],validate=True)
    count = int.from_bytes(mesh[80:84], 'little')
    if not 1 <= count <= 90000 or len(mesh) != 84 + 50*count:
        raise ValueError('Повреждена сетка STL.')
    for values in struct.iter_unpack('<12f2x',memoryview(mesh)[84:]):
        if any(not math.isfinite(v) or abs(v)>1000000 for v in values):
            raise ValueError('Некорректная координата.')
    with tempfile.TemporaryDirectory(prefix='mango-solid-') as tmp:
        root = Path(tmp)
        (root/'part.stl').write_bytes(bytes(80)+mesh[80:])
        result = root/('part.'+fmt)
        subprocess.run([str(exe),'convert','--from-unit','mm','--to-unit','mm','part.stl',result.name],
                       cwd=root,timeout=20,check=True,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        if not 0 < result.stat().st_size <= 48*1024**2:
            raise ValueError('Недоступный размер.')
        return result.read_bytes()


def export(data):
    if sys.platform != 'win32' or not SLOTS.acquire(blocking=False):
        return {'wasm':True}
    try:
        if ENGINE.is_symlink() or hashlib.sha256(ENGINE.read_bytes()).hexdigest()!=SHA256:
            return {'wasm':True}
        return convert(ENGINE,data)
    finally:
        SLOTS.release()
