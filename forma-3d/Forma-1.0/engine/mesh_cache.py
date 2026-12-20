"""Keep at most one raw CPU mesh in RAM. No persistent photo or prompt cache."""
import hashlib, json, time
from local_weights import HASHES, MODELS

MAX_BYTES=24*1024*1024
MAX_AGE=900
def key_for(kind,payload):
    if kind not in ('triposr','shap-e'):return None
    signature=[]
    for name in sorted(HASHES):
        if name.startswith('triposr-')!=(kind=='triposr'):continue
        try:
            f=(MODELS/name).stat()
            signature.append((name,f.st_size,f.st_mtime_ns))
        except OSError:return None
    h=hashlib.sha256()
    h.update(json.dumps([kind,signature,payload['grid'],payload.get('steps'),payload.get('seed'),
                         payload.get('cutout'),payload.get('adaptive',False),payload.get('openings',False),payload.get('wall',0)],
                        separators=(',',':')).encode('utf8'))
    h.update(payload['image'] if kind=='triposr' else payload['text'].encode('utf8'))
    if payload.get('novel'):
        for k,v in sorted(payload.get('guides',{}).items()):h.update(k.encode('ascii')+hashlib.sha256(v).digest())
        h.update(b'novel-v3-'+json.dumps([payload['novel'],payload.get('compare',False),payload.get('faceBudget',268000),
                    payload.get('upscale',False),payload.get('delight',False)]).encode('ascii'))
    if payload.get('recover'):h.update(b'mirror-v1')
    if payload.get('fusion')=='volume':
        h.update(b'volume-v1')
        for name,b in sorted(payload['views'].items()):
            h.update(name.encode('ascii')+hashlib.sha256(b).digest())
    return h.digest()

class LastMesh:
    def __init__(self):
        self.value=None
    def get(self,key):
        if self.value:
            identifier,when,data=self.value
            if identifier==key and time.monotonic()-when<MAX_AGE:return data
        self.value=None
        return None
    def save(self,key,path):
        if key is None:return
        try:
            if 0<path.stat().st_size<=MAX_BYTES:
                self.value=key,time.monotonic(),path.read_bytes()
        except OSError:pass

def save_raw(path,mesh):
    if not path or len(mesh['triangles'])>1200000:return
    try:stream=path.open('x',encoding='utf8')
    except OSError:return
    try:
        with stream as out:
            json.dump(mesh,out,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    except (OSError,ValueError):
        try:path.unlink(missing_ok=True)
        except OSError:pass

