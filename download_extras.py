"""Optional Whisper Tiny and Tesseract data for Mango Web Agent, no API key."""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
import gzip,hashlib,shutil,sys,tarfile
TARGET=Path(__file__).resolve().parent/'models'
WHISPER='https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny.bin'
RUS='https://registry.npmjs.org/@tesseract.js-data/rus/-/rus-1.0.0.tgz'
def verify(p,digest):
    with p.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=digest:raise SystemExit('Invalid SHA-256 for '+p.name)
def install(name,url,digest):
    path=TARGET/name
    if '--verify' not in sys.argv and not path.exists():
        with TemporaryDirectory(dir=TARGET) as tmp:
            part=Path(tmp)/'download'
            with urlopen(url,timeout=240) as r,part.open('wb') as f:shutil.copyfileobj(r,f)
            if url==RUS:
                verify(part,'57b66bc5becf6ecfeb337c4eecf3d9770e17e3ea9f2c9c28e308c5cd04ce1be2')
                with tarfile.open(part,'r:gz') as tf:
                    data=tf.extractfile('package/4.0.0_best_int/rus.traineddata.gz')
                    part=Path(tmp)/name
                    part.write_bytes(gzip.decompress(data.read()))
            verify(part,digest);part.replace(path)
    if not path.is_file():raise SystemExit('Missing '+name)
    verify(path,digest);print(name,'SHA-256 OK')
if __name__=='__main__':
    TARGET.mkdir(exist_ok=True)
    install('ggml-tiny.bin',WHISPER,'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21')
    install('rus.traineddata',RUS,'eb9be824435f6bb0f993925acb85fd842c8418d6db7613c818e749e619a1ad6d')
    eng=Path('/usr/share/tesseract-ocr/5/tessdata/eng.traineddata')
    if '--verify' not in sys.argv and eng.exists() and not (TARGET/eng.name).exists():shutil.copyfile(eng,TARGET/eng.name)

