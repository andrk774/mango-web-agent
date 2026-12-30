import hashlib,io,sys,tempfile,unittest,subprocess
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
from model_download import download,validate_url,Redirect,locked
from urllib.request import Request
DATA=b'GGUF'+b'a'*80
SHA=hashlib.sha256(DATA).hexdigest()
class Reply(io.BytesIO):
    def __init__(self,data,status=200,headers=None):super().__init__(data);self.status=status;self.headers=headers or {}
class Open:
    def __init__(self,reply):self.reply=reply;self.request=None
    def open(self,req,timeout):self.request=req;return self.reply
class Download(unittest.TestCase):
    def test_untrusted_direct_and_redirect_urls_are_rejected(self):
        for url in ['http://huggingface.co/model','https://user:password@huggingface.co/model','https://huggingface.co:8443/model','https://huggingface.co.example.org/model','https://127.0.0.1/model']:
            with self.subTest(url=url),self.assertRaises(ValueError):validate_url(url)
        with self.assertRaises(ValueError):
            Redirect().redirect_request(Request('https://huggingface.co/model'),None,302,'redirect',{},'https://127.0.0.1/model')
    def test_cancelled_complete_partial_is_not_activated(self):
        with tempfile.TemporaryDirectory() as root:
            target=Path(root)/'small.gguf'
            part=target.with_name(target.name+'.'+SHA[:16]+'.part');part.write_bytes(DATA)
            with self.assertRaises(InterruptedError):
                download('https://huggingface.co/test/model',target,len(DATA),SHA,opener=Open(None),stop=lambda:True)
            self.assertFalse(target.exists());self.assertEqual(part.read_bytes(),DATA)
    def test_resume_and_atomic_verified_activation(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)/'small.gguf';part=p.with_name(p.name+'.'+SHA[:16]+'.part');part.write_bytes(DATA[:20])
            o=Open(Reply(DATA[20:],206,{'Content-Range':f'bytes 20-{len(DATA)-1}/{len(DATA)}'}))
            download('https://huggingface.co/test/model',p,len(DATA),SHA,opener=o)
            self.assertEqual(o.request.get_header('Range'),'bytes=20-');self.assertEqual(p.read_bytes(),DATA)
            self.assertFalse(part.exists());self.assertTrue(p.with_suffix('.gguf.download.lock').exists())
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
    def test_active_os_lock_does_not_modify_partial(self):
        with tempfile.TemporaryDirectory() as root:
            target=Path(root)/'small.gguf';part=target.with_name(target.name+'.'+SHA[:16]+'.part');part.write_bytes(DATA[:5])
            with locked(target.with_suffix('.gguf.download.lock')):
                with self.assertRaises(FileExistsError):download('https://huggingface.co/test/model',target,len(DATA),SHA)
                self.assertEqual(part.read_bytes(),DATA[:5]);self.assertFalse(target.exists())
    def test_process_exit_releases_lock_and_resume_activates(self):
        with tempfile.TemporaryDirectory() as root:
            target=Path(root)/'small.gguf';part=target.with_name(target.name+'.'+SHA[:16]+'.part');part.write_bytes(DATA)
            script="import sys,os;from pathlib import Path;sys.path.insert(0,sys.argv[1]);from model_download import locked\nwith locked(Path(sys.argv[2])):os._exit(0)"
            subprocess.run([sys.executable,'-c',script,str(Path(__file__).resolve().parents[1]/'app'),str(target.with_suffix('.gguf.download.lock'))],check=True,timeout=10)
            download('https://huggingface.co/test/model',target,len(DATA),SHA,opener=Open(None))
            self.assertEqual(target.read_bytes(),DATA)
    def test_cancellation_retains_partial_and_never_activates(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)/'small.gguf';state={'stop':False}
            with self.assertRaises(InterruptedError):
                download('https://huggingface.co/test/model',p,len(DATA),SHA,opener=Open(Reply(DATA)),stop=lambda:state['stop'],progress=lambda *_:state.update(stop=True))
            self.assertFalse(p.exists())
            self.assertEqual(p.with_name(p.name+'.'+SHA[:16]+'.part').read_bytes(),DATA)
            download('https://huggingface.co/test/model',p,len(DATA),SHA,opener=Open(None))
            self.assertEqual(p.read_bytes(),DATA)


if __name__ == "__main__":
    unittest.main()
