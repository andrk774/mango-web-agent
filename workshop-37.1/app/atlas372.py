"""Bounded, read-only access to ZIM and PMTiles v3. No executable HTML or external URLs."""
import bisect
import bz2
import lzma
import struct
import zlib
from html.parser import HTMLParser

from project import check

M = 1024 * 1024


def read(f, pos, n, limit=16*M):
    check(0 <= pos and 0 <= n <= limit, 'Раздел архива вне допустимых границ')
    f.seek(pos)
    data = f.read(n)
    check(len(data) == n, 'Архив неполный')
    return data


def inflate(body, mode, limit):
    if mode == 'raw':
        check(len(body) <= limit)
        return body
    if mode == 'zstd':
        try:
            from backports import zstd
        except ImportError:
            try:
                from compression import zstd
            except ImportError:
                raise ValueError('Для Zstandard используйте комплектный Python Windows или backports.zstd')
        decoder = zstd.ZstdDecompressor(options={zstd.DecompressionParameter.window_log_max: 26})
    elif mode == 'xz':
        decoder = lzma.LZMADecompressor(memlimit=96*M)
    elif mode == 'bz2':
        decoder = bz2.BZ2Decompressor()
    else:
        check(mode == 'zip', 'Сжатие архива не поддерживается')
        decoder = zlib.decompressobj(47)
    raw = decoder.decompress(body, limit + 1)
    check(len(raw) <= limit and decoder.eof, 'Повреждённый или слишком большой блок архива')
    return raw


class Plain(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.muted = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script','style','head','svg','noscript','iframe'):
            self.muted += 1
        if not self.muted and tag in ('p','h1','h2','h3','li','tr','br','div'):
            self.parts.append('\n')

    def handle_endtag(self, tag):
        if tag in ('script','style','head','svg','noscript','iframe'):
            self.muted = max(0, self.muted - 1)

    def handle_data(self, s):
        if not self.muted:
            self.parts.append(s)


class Book:
    """Find entries by sorted namespace + URL. Scales without loading the entire index."""
    def __init__(self, f):
        self.f = f
        header = read(f, 0, 80)
        check(header[:4] == b'ZIM\x04' and header[4] in (5,6), 'Требуется обычный файл ZIM v5 или v6')
        self.n, self.blocks, self.urls, _, self.clusters, mime = struct.unpack_from('<IIQQQQ',header,24)
        self.end = struct.unpack_from('<Q',header,72)[0]
        f.seek(0,2)
        size = f.tell()
        check(0 < self.n and max(self.urls+self.n*8,self.clusters+self.blocks*8) <= self.end <= size)
        self.types = read(f,mime,min(size-mime,65536)).split(b'\0\0')[0].split(b'\0')

    def ptr(self, start, index):
        return int.from_bytes(read(self.f,start+8*index,8),'little')

    def entry(self, i):
        check(0 <= i < self.n)
        pos = self.ptr(self.urls,i)
        data = read(self.f,pos,min(4096,self.end-pos))
        mime, _, ns, _, a = struct.unpack_from('<HBBII',data)
        redirect = mime == 65535
        off = 12 if redirect else 16
        key, title, _ = data[off:].split(b'\0',2)
        return bytes([ns])+key, (title or key).decode('utf8','replace'), mime, a, int.from_bytes(data[12:16],'little')

    def find(self, query):
        q = query.strip().replace(' ','_').lstrip('/')
        seen = set()
        rows = []
        for ns in ('C','A'):
            for prefix in dict.fromkeys([q,q[:1].upper()+q[1:],q.lower(),q.replace('_',' ')]):
                key = (ns+prefix).encode()
                lo, hi = 0,self.n
                while lo < hi:
                    mid = (lo+hi)//2
                    if self.entry(mid)[0] < key:
                        lo = mid+1
                    else:
                        hi = mid
                for i in range(lo,min(lo+60,self.n)):
                    name,title,mime,_,_ = self.entry(i)
                    if not name.startswith(key):
                        break
                    if i in seen or (mime != 65535 and (mime >= len(self.types) or not self.types[mime].startswith(b'text/'))):
                        continue
                    seen.add(i)
                    rows.append(dict(index=i,title=title[:240]))
                    if len(rows) >= 32:
                        return rows
        return rows

    def article(self, idx):
        check(type(idx) is int)
        for _ in range(12):
            name,title,mime,cluster,item = self.entry(idx)
            check(name.startswith((b'A',b'C')))
            if mime != 65535:
                break
            idx = cluster
        check(mime < len(self.types) and self.types[mime].startswith((b'text/html',b'text/plain')), 'Выберите текстовую статью')
        check(cluster < self.blocks)
        start = self.ptr(self.clusters,cluster)
        stop = self.ptr(self.clusters,cluster+1) if cluster+1 < self.blocks else self.end
        header = read(self.f,start,1)[0]
        width = 8 if header & 16 else 4
        codec = {0:'raw',1:'raw',2:'zip',3:'bz2',4:'xz',5:'zstd'}.get(header & 15)
        data = inflate(read(self.f,start+1,stop-start-1,32*M),codec,64*M)
        def offset(i):
            return int.from_bytes(data[width*i:width*(i+1)],'little')
        a,b = offset(item),offset(item+1)
        check((item+2)*width <= offset(0) <= a <= b <= len(data) and b-a <= 4*M,'Статья повреждена или превышает 4 МиБ')
        body = data[a:b].decode('utf8','replace')
        if self.types[mime].startswith(b'text/html'):
            parser = Plain()
            parser.feed(body)
            parser.close()
            body = '\n'.join(' '.join(s.split()) for s in ''.join(parser.parts).splitlines() if s.strip())
        return dict(title=title[:240],body=body[:200000],cut=len(body)>200000)


def numbers(data):
    value = shift = 0
    for byte in data:
        value |= (byte & 127) << shift
        if byte < 128:
            yield value
            value = shift = 0
        else:
            shift += 7
            check(shift < 70)


def hilbert(z,x,y):
    check(all(type(v) is int for v in (z,x,y)) and 0 <= z <= 26 and 0 <= x < 1<<z and 0 <= y < 1<<z)
    key = (4**z-1)//3
    for k in reversed(range(z)):
        s = 1<<k
        rx,ry = int(bool(x&s)),int(bool(y&s))
        key += s*s*((3*rx)^ry)
        if not ry:
            if rx:
                x,y = s-1-x,s-1-y
            x,y = y,x
    return key


class Tiles:
    def __init__(self,f):
        self.f = f
        raw = read(f,0,127)
        check(raw[:8] == b'PMTiles\x03','Нужен PMTiles v3')
        self.root,self.size,_,_,self.leaf,self.leafsize,self.tiles,self.length = struct.unpack_from('<8Q',raw,8)
        self.compression = {1:'raw',2:'zip',4:'zstd'}
        self.metadata = raw[97]
        self.encoding = raw[98]
        self.kind = raw[99]
        check(self.kind in (1,2,3,4,5),'Формат карты не поддерживается')
        self.info = dict(min=raw[100],max=raw[101],zoom=raw[118],
                         lon=struct.unpack_from('<i',raw,119)[0]/1e7,
                         lat=struct.unpack_from('<i',raw,123)[0]/1e7,kind=self.kind)
        check(raw[100]<=raw[101]<=26)

    def tile(self,z,x,y):
        key = hilbert(z,x,y)
        off,size = self.root,self.size
        for _ in range(4):
            data = inflate(read(self.f,off,size,4*M),self.compression.get(self.metadata),8*M)
            it = numbers(data)
            count = next(it)
            check(0 < count <= 100000)
            ids = []
            total = 0
            for i in range(count):
                total += next(it)
                ids.append(total)
            i = bisect.bisect_right(ids,key)-1
            if i < 0:
                return b''
            runs = [next(it) for _ in ids]
            lengths = [next(it) for _ in ids]
            loc = 0
            for j in range(i+1):
                v = next(it)
                loc = loc+lengths[j-1] if j and v==0 else v-1
            size = lengths[i]
            check(loc>=0)
            if not runs[i]:
                check(loc+size<=self.leafsize)
                off = self.leaf+loc
                continue
            if key >= ids[i]+runs[i]:
                return b''
            check(loc+size<=self.length)
            return inflate(read(self.f,self.tiles+loc,size,4*M),self.compression.get(self.encoding),8*M)
        raise ValueError('Слишком глубокий индекс карты')
