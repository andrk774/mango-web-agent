"""Test distribution, execution routing and adapters without running Windows tools."""
from pathlib import Path
from unittest.mock import patch,Mock
import hashlib,json,sys,tempfile,unittest,zipfile

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from desk20 import browser as backend
from desk20 import bundle


class DesktopTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scratch=tempfile.TemporaryDirectory()
        cls.home=Path(cls.scratch.name)
        with zipfile.ZipFile(ROOT/'public/Mango-Desktop.zip') as z:
            cls.names=z.namelist()
            for name in backend.HASHES:
                (cls.home/name).write_bytes(z.read('Mango-Desktop/desk20/native/'+name))

    @classmethod
    def tearDownClass(cls):
        cls.scratch.cleanup()

    def test_package(self):
        self.assertEqual(len(set(self.names)),len(self.names))
        self.assertEqual(set(backend.HASHES),set(bundle.SELECTED))
        self.assertNotIn('WinRust.exe',[Path(n).name for n in self.names])
        self.assertTrue(all(not n.endswith(('.sqlite','.env','.pyc','.log')) for n in self.names))
        for name in backend.HASHES:
            self.assertEqual(backend.verified(self.home,name).read_bytes()[:2],b'MZ')
        for path in ['Start-Mango.cmd','runtime/python.exe','desk20/launch.py','public/Mango-Live.zip',
                     'desk20/LICENSE-WinRust.txt','public/desktop20.js','public/zip93.js']:
            self.assertIn('Mango-Desktop/'+path,self.names)

    @unittest.skipUnless((bundle.WORK/'WinRust.exe').is_file(),'Optional original release')
    def test_release(self):
        self.assertEqual(bundle.manifest(bundle.components()),backend.MANIFEST)

    def test_refuse_mismatched_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'photoview.exe'
            p.write_bytes(b'unknown file')
            with self.assertRaises(ValueError):
                backend.verified(p.parent,p.name)

    def test_native_routes(self):
        self.assertEqual(len(backend.TOOLS),28)
        self.assertEqual(len(backend.SYSTEM),6)
        proc=Mock()
        proc.wait.return_value=0
        user=Mock()
        user.user32.MessageBoxW.return_value=6
        with patch.object(backend.sys,'platform','win32'),patch.object(backend.ctypes,'windll',user,create=True),\
             patch.object(backend,'assets_folder',return_value=self.home),\
             patch.object(backend.subprocess,'Popen',return_value=proc) as start,\
             patch.object(backend.os,'startfile',create=True) as system:
            for key,(file,*args) in backend.TOOLS.items():
                payload=dict(op='launch',key=key,confirm=True)
                self.assertEqual(backend.call(payload),dict(started=True))
                self.assertEqual(start.call_args.args[0],[str(self.home/file),*args])
                self.assertFalse(start.call_args.kwargs['shell'])
                if file=='topbar.exe':
                    self.assertEqual(args[0],'--preview')
            self.assertEqual(start.call_count,len(backend.TOOLS))
            user.user32.MessageBoxW.return_value=7
            self.assertTrue(backend.launch('disks')['cancelled'])
            self.assertEqual(start.call_count,len(backend.TOOLS))
            for key,value in backend.SYSTEM.items():
                backend.launch(key)
                system.assert_called_with(value)

    def test_scope(self):
        h={'host':'127.0.0.1:37820','origin':'http://127.0.0.1:37820','content-type':'application/json','x-mango':'1'}
        self.assertTrue(backend.allowed(h,'127.0.0.1'))
        self.assertFalse(backend.allowed(h,'192.168.0.2'))
        self.assertFalse(backend.allowed({**h,'origin':'https://example.org'},'127.0.0.1'))
        self.assertFalse(backend.allowed({**h,'x-forwarded-host':h['host']},'127.0.0.1'))
        self.assertFalse(backend.allowed({**h,'x-mango':''},'127.0.0.1'))

    def test_confirm(self):
        with patch.object(backend,'launch') as run:
            for req in [dict(op='launch',key='calc'),dict(op='launch',key='calc',args=[],confirm=True),
                        dict(op='launch',key='calc',confirm=1),dict(op='processes')]:
                self.assertEqual(backend.handle(json.dumps(req).encode())[0],400)
            run.assert_not_called()
        self.assertEqual(backend.handle(b' '*1300)[0],413)
        self.assertEqual(backend.handle(b'{"op":"launch","key":"missing","confirm":true}')[0],400)


if __name__=='__main__':
    unittest.main(verbosity=2)
