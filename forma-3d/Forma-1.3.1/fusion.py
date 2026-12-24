from zipfile import ZipFile
from io import BytesIO
import re,ctypes as c,struct,zlib,json,hashlib
from pathlib import Path
def read93(z,m):
    if m.compress_type!=93:return z.read(m)
    if m.file_size>40000000:raise ValueError(m.filename)
    z.fp.seek(m.header_offset+26)
    n,e=struct.unpack('<HH',z.fp.read(4))
    z.fp.seek(n+e,1)
    data=z.fp.read(m.compress_size)
    lib=c.CDLL('libzstd.so.1')
    lib.ZSTD_decompress.argtypes=[c.c_void_p,c.c_size_t,c.c_void_p,c.c_size_t]
    lib.ZSTD_decompress.restype=c.c_size_t
    target=c.create_string_buffer(m.file_size)
    assert lib.ZSTD_decompress(target,m.file_size,data,len(data))==m.file_size
    assert zlib.crc32(target.raw)==m.CRC
    return target.raw
def entries(b):
    with ZipFile(BytesIO(b)) as z:
        for e in z.infolist():
            data=read93(z,e)
            if e.filename.endswith('.f3d'):yield from entries(data)
            elif data:yield e.filename,data
if __name__=='__main__':
 z=ZipFile('inputs/single.zip')
 for f in z.namelist():
    if not f.endswith(('.f3d','.f3z')):continue
    print(f); names=[]
    for n,b in entries(z.read(f)):
        if 'Manifest.dat' in n:print(n,b[:250])
        if 'BulkStream' in n or 'MetaStream' in n:
            s=re.findall(rb'[A-Za-z0-9_.:/?=+ -]{5,80}',b)+[x.replace(b'\x00',b'') for x in re.findall(rb'(?:[A-Za-z0-9_./:?=+ -]\x00){6,80}',b)]
            names.extend(i for i in s if re.search(b'(?i)(version|prop plate|^prop|^body|blade |bearing|motor |^m\\d|mount|^20[12]\\d-|^\\w+ v[0-9])',i))
    print(list(dict.fromkeys(names))[:24])
