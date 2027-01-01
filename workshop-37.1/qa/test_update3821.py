"""Offline 38.2 -> 38.2.1. Test the real stamped entry point with a synthetic tiny bundle."""
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from qa.test_update382 import cvd, snapshot, write
from tools.update3821 import portable
from tools.update3821.apply import engine


class SideBySide(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.old = self.root / 'Моя 38.2'
        self.new = self.root / 'Mango-38.2.1'
        self.bundle = self.root / portable.PREFIX
        entries = {name: name.encode() for name in engine.REQUIRED | engine.SEEDS if name != engine.INDEX}
        for key, revision in engine.MINIMUM.items():
            entries.update(cvd(key, revision))
        for name in (portable.VERIFIER, 'tools/update382/apply.py', 'tools/update382/engine.sha256',
                     'tools/update3821/apply.py', 'tools/update3821/Update-Mango-38.2.1.cmd',
                     'tools/update3821/README-RU.md'):
            entries[name] = (ROOT / name).read_bytes()
        pin = runpy.run_path(str(ROOT / portable.VERIFIER))['INDEX_PIN'].encode()
        entries[portable.VERIFIER] = entries[portable.VERIFIER].replace(pin, b'@MANGO3821-INDEX@')
        self.engine_hashes = {name: portable.sha(entries[name]) for name in engine.ENGINE}
        old_files = {name: portable.sha(data) for name, data in entries.items()
                     if '3821' not in name and '38.2.1' not in name}
        for name in old_files:
            write(self.old, name, entries[name])
        index = engine.release_index({name: ['old', digest] for name, digest in old_files.items()})
        write(self.old, engine.BASE_INDEX, index)
        self.base_hash = portable.sha(index)
        write(self.old, 'GPU-Models/данные.gguf', b'test model')
        write(self.old, 'demo/index.html', b'test project')
        write(self.old, 'app/video382/project.json', b'private')
        with patch.object(engine, 'ENGINE', self.engine_hashes), ZipFile(self.root / 'update.zip', 'x') as output:
            self.files, self.installer = portable.package(entries.items(), old_files, output)
        with ZipFile(self.root / 'update.zip') as output:
            output.extractall(self.root)
        self.before = snapshot(self.old)

    def install(self):
        module = runpy.run_path(str(self.bundle / 'apply.py'))
        shared = module['engine']
        shared.BASE_HASH = self.base_hash
        shared.ENGINE = self.engine_hashes
        return shared.install(self.old, self.bundle)

    def test_verified_side_by_side_and_backwards_isolation(self):
        import tools.update382.apply as prior
        self.assertEqual(prior.VERSION, '38.2')
        self.assertEqual(self.files['runtime-win64/python.exe'][0], 'old')
        self.assertTrue(all(self.files[name][0] == 'new' for name in engine.VIDEO | engine.ENGINE.keys()))
        self.assertEqual(self.install(), self.new)
        self.assertEqual(snapshot(self.old), self.before)
        self.assertEqual((self.new / engine.LINK).read_text(encoding='utf-8'), str(self.old / 'demo'))
        self.assertFalse((self.new / 'app/video382/project.json').exists())
        self.assertFalse((self.new / 'GPU-Models/данные.gguf').exists())
        verify = runpy.run_path(str(self.new / portable.VERIFIER))['verify']
        self.assertTrue(verify()['ok'])
        write(self.new, 'app/video382.js', b'changed')
        self.assertEqual(verify()['changed'], 1)
        after = snapshot(self.new)
        with self.assertRaises(FileExistsError):
            self.install()
        self.assertEqual(snapshot(self.new), after)
        self.assertEqual(prior.VERSION, '38.2')

    def test_no_partial_installation(self):
        for name in ('manifest.json', 'engine.py', 'payload/app/video-ru382.tar.gz',
                     'payload/ClamAV/database/main.cvd', 'payload/app/video382.js'):
            path = self.bundle / name
            data = path.read_bytes()
            path.write_bytes(data + b' ')
            with self.assertRaises(ValueError, msg=name):
                self.install()
            self.assertFalse(self.new.exists())
            self.assertFalse(list(self.root.glob('.mango-382-*')))
            self.assertEqual(snapshot(self.old), self.before)
            path.write_bytes(data)
        write(self.old, engine.BASE_INDEX, b'wrong release')
        with self.assertRaises(ValueError):
            self.install()
        self.assertFalse(self.new.exists())

    def test_newer_cvd_requires_verified_pair(self):
        daily = cvd('daily', engine.MINIMUM['daily'] + 1)
        for name, data in daily.items():
            write(self.old, name, data)
        before = snapshot(self.old)
        module = runpy.run_path(str(self.bundle / 'apply.py'))
        shared = module['engine']
        shared.BASE_HASH = self.base_hash
        shared.ENGINE = self.engine_hashes
        with patch.object(shared, 'scanner_accepts', return_value=True) as check:
            shared.install(self.old, self.bundle)
        check.assert_called_once()
        self.assertEqual(snapshot(self.old), before)
        for name, data in daily.items():
            self.assertEqual((self.new / name).read_bytes(), data)

    def test_no_forged_base(self):
        with self.assertRaises(ValueError):
            portable.from_base(self.root / 'update.zip')


if __name__ == '__main__':
    unittest.main()
