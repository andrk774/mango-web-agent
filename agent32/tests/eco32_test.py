import os, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
import eco32, workspace6
from net import Problem

class Local(unittest.IsolatedAsyncioTestCase):
    async def test_store_without_network(self):
        with tempfile.TemporaryDirectory() as root,patch.dict(os.environ,MANGO_ECOSYSTEM_DIR=str(Path(root).resolve())):
            dest=Path(root)/'Web-Agent'
            dest.mkdir()
            self.assertTrue(workspace6.ready()['cloudbox'])
            response=await workspace6.remote('cloudbox','Заметки.md',b'test')
            self.assertTrue(response['queued'])
            self.assertEqual(await workspace6.remote('cloudbox','Заметки.md'),b'test')
            for name in ['Заметки.md','../oops','C:foo','AUX.txt','.cloudbox-sync.json']:
                with self.assertRaises(Problem):
                    await workspace6.remote('cloudbox',name,b'bad')
            self.assertEqual([p.name for p in dest.iterdir()],['Заметки.md'])
            self.assertEqual((dest/'Заметки.md').read_bytes(),b'test')

    async def test_profile_isolation(self):
        from local32 import profile
        with tempfile.TemporaryDirectory() as root:
            home=Path(root).resolve()
            for c in ('a','b'):
                name='Mango-'+c*20
                path=home/'Mango Ecosystem'/name
                (path/'Web-Agent').mkdir(parents=True)
                self.assertEqual(profile(home,name),path)
            with self.assertRaises(ValueError):
                profile(home,None)
            with self.assertRaises(ValueError):
                profile(home,'../bad')
