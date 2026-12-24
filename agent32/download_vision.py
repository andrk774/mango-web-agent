"""Optional local CLIP models for video analysis. No credentials, pinned files."""
from pathlib import Path
import argparse, hashlib, os, tempfile

ROOT=Path(__file__).resolve().parent/'vision-models'
REV='6b7c523703ae26e39be4b03774966f8571c7f523'
FILES={'onnx/text_model_quantized.onnx':(64504507,'73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a'),
       'onnx/vision_model_quantized.onnx':(89117001,'583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299'),
       'tokenizer.json':(2224119,'bc1f77d20440541dd073ebae6f6c401087c7d34e')}

def verify(path,spec):
    size,digest=spec
    if not path.is_file() or path.stat().st_size!=size:return False
    h=hashlib.sha256() if len(digest)==64 else hashlib.sha1(f'blob {size}\0'.encode())
    with path.open('rb') as f:
        while part:=f.read(1024*1024):h.update(part)
    return h.hexdigest()==digest
def fetch(name,spec):
    import requests  # Optional video dependencies are needed only for downloads.
    target=ROOT/Path(name).name
    for version in [REV,'main']:
        try:
            with requests.get(f'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/{version}/{name}',stream=True,timeout=55) as response:
                response.raise_for_status()
                with tempfile.TemporaryDirectory(dir=ROOT) as folder:
                    path=Path(folder)/'model'
                    with path.open('wb') as f:
                        for part in response.iter_content(1024*256):
                            if f.tell()+len(part)>spec[0]:raise ValueError('Unexpected size')
                            f.write(part)
                    if verify(path,spec):
                        path.replace(target)
                        return
        except (requests.RequestException,ValueError) as e:print(name,type(e).__name__,flush=True)
    raise SystemExit('Не удалось загрузить и проверить '+name)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--verify',action='store_true')
    check=p.parse_args().verify
    ROOT.mkdir(exist_ok=True)
    for name,spec in FILES.items():
        if not verify(ROOT/Path(name).name,spec):
            if check:raise SystemExit('Missing or invalid '+name)
            fetch(name,spec)
        print(name,'OK',flush=True)

