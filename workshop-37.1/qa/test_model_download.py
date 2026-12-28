import hashlib,io,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
from model_download import download
DATA=b'GGUF'+b'a'*80
SHA=hashlib.sha256(DATA).hexdigest()
class Reply(io.BytesIO):
    def __init__(self,data,status=200,headers=None):super().__init__(data);self.status=status;self.headers=headers or {}
class Open:
    def __init__(self,reply):self.reply=reply;self.request=None
    def open(self,req,timeout):self.request=req;return self.reply
class Download(unittest.TestCase):
    def test_resume_and_atomic_verified_activation(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)/'small.gguf';part=p.with_name(p.name+'.'+SHA[:16]+'.part');part.write_bytes(DATA[:20])
            o=Open(Reply(DATA[20:],206,{'Content-Range':f'bytes 20-{len(DATA)-1}/{len(DATA)}'}))
            download('https://huggingface.co/test/model',p,len(DATA),SHA,opener=o)
            self.assertEqual(o.request.get_header('Range'),'bytes=20-');self.assertEqual(p.read_bytes(),DATA)
            self.assertFalse(part.exists());self.assertFalse(p.with_suffix('.gguf.download.lock').exists())
    def test_range_ignored_restarts_and_bad_hash_never_activates(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)/'small.gguf';p.with_name(p.name+'.'+SHA[:16]+'.part').write_bytes(DATA[:5])
            download('https://huggingface.co/test/model',p,len(DATA),SHA,opener=Open(Reply(DATA)))
            self.assertEqual(p.read_bytes(),DATA)
            q=Path(root)/'bad.gguf'
            with self.assertRaises(ValueError):download('https://huggingface.co/test/model',q,len(DATA),SHA,opener=Open(Reply(b'GGUF'+b'b'*80)))
            self.assertFalse(q.exists())
    def test_existing_lock_is_not_removed(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)/'small.gguf';lock=p.with_suffix('.gguf.download.lock');lock.write_text('other')
            with self.assertRaises(FileExistsError):download('https://huggingface.co/test/model',p,len(DATA),SHA)
            self.assertEqual(lock.read_text(),'other')
    def test_cancellation_retains_partial_and_never_activates(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)/'small.gguf';state={'stop':False}
            with self.assertRaises(InterruptedError):
                download('https://huggingface.co/test/model',p,len(DATA),SHA,opener=Open(Reply(DATA)),stop=lambda:state['stop'],progress=lambda *_:state.update(stop=True))
            self.assertFalse(p.exists())
            self.assertEqual(p.with_name(p.name+'.'+SHA[:16]+'.part').read_bytes(),DATA)
            download('https://huggingface.co/test/model',p,len(DATA),SHA,opener=Open(None))
            self.assertEqual(p.read_bytes(),DATA)
