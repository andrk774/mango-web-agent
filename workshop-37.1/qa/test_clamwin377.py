"""Offline tests. Set MANGO_CLAM_QA to the staging root to run real ClamAV too."""
from contextlib import ExitStack
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from zipfile import ZipFile, ZIP_DEFLATED

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import clamwin377 as av

MARKER = b'-'.join((b'MANGO', b'CLAMAV', b'SELFTEST', b'377', b'F64EDD8F'))


class OfflineChecks(unittest.TestCase):
    def setUp(self):
        self.ctx = ExitStack()
        self.addCleanup(self.ctx.close)
        self.root = Path(self.ctx.enter_context(tempfile.TemporaryDirectory()))
        self.db = self.root / 'database'
        self.db.mkdir()
        pins = {}
        for name in ('bin/clamscan.exe', 'bin/libclamav.dll', 'certs/clamav.crt'):
            path = self.root / name
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(name.encode())
            pins[name] = sha256(name.encode()).hexdigest()
        self.ctx.enter_context(patch.multiple(
            av, ROOT=self.root, sys=SimpleNamespace(platform='win32'), PINNED=pins))
        self.run_process = self.ctx.enter_context(patch.object(av.subprocess, 'run'))
        self.run_process.return_value = SimpleNamespace(returncode=0, stdout=b'sample.bin: OK\r\n')
        self.add_pair('daily')

    def add_pair(self, name, delta=1):
        revision = av.DATABASES[name][0] + delta
        payload = f'ClamAV-VDB:date:{revision}:1:2:hash:sign:builder:1797143192'
        (self.db / (name + '.cvd')).write_bytes(payload.encode().ljust(512))
        (self.db / f'{name}-{revision}.cvd.sign').write_bytes(b'mock')

    def test_inventory(self):
        self.assertTrue(av.status()['ready'])
        self.assertFalse(av.status()['full'])
        self.add_pair('main')
        self.assertFalse(av.status()['full'])
        self.add_pair('bytecode')
        self.assertTrue(av.status()['full'])
        (self.db / 'user.ndb').write_text('no')
        self.assertFalse(av.status()['ready'])
        self.run_process.assert_not_called()

    def test_age_in_seconds_and_missing_daily(self):
        stamp = av.status()['dailyAt']
        for seconds, stale in [(-1, True), (0, False), (604800, False), (604801, True)]:
            with self.subTest(seconds=seconds), patch.object(av.time, 'time', return_value=stamp+seconds):
                self.assertEqual(av.status()['stale'], stale)
        for p in self.db.glob('daily*'):
            p.unlink()
        self.add_pair('main')
        state = av.status()
        self.assertTrue(state['ready'])
        self.assertFalse(state['full'])
        self.assertTrue(state['stale'])

    def test_missing_or_mismatched_signature(self):
        next(self.db.glob('*.sign')).unlink()
        self.assertEqual(av.scan(b'text')['level'], 'unknown')
        self.add_pair('daily', 0)
        self.assertFalse(av.status()['ready'])
        self.run_process.assert_not_called()

    def test_test_database_alone_is_insufficient(self):
        for p in self.db.iterdir():
            p.unlink()
        self.assertFalse(av.status()['ready'])
        self.assertEqual(av.scan(MARKER)['level'], 'unknown')
        self.run_process.assert_not_called()

    def test_foreign_dll_or_tampered_file(self):
        new = self.root / 'bin/unknown.dll'
        new.write_bytes(b'no')
        self.assertFalse(av.status()['ready'])
        new.unlink()
        (self.root / 'bin/clamscan.exe').write_bytes(b'no')
        self.assertEqual(av.scan(b'text')['level'], 'unknown')
        self.run_process.assert_not_called()

    def test_binary_snapshot_and_lifetime(self):
        data = b'test\x00\x1a\r\n\xff'
        seen = []
        def run(args, **kwargs):
            self.assertFalse(kwargs['shell'])
            self.assertIn('--fips-limits', args)
            self.assertNotIn('--remove', args)
            self.assertNotIn('PRIVATE', str(args))
            path = Path(args[-1])
            seen.append(path)
            self.assertEqual(path.read_bytes(), data)
            self.assertEqual(path.name, 'sample.bin')
            self.assertEqual(av.scan(data)['level'], 'unknown')  # busy
            return SimpleNamespace(returncode=0, stdout=b'sample.bin: OK\r\n')
        self.run_process.side_effect = run
        self.assertEqual(av.scan(data, '--remove PRIVATE')['level'], 'info')
        self.assertFalse(seen[0].parent.exists())

    def test_timeout_and_recovery(self):
        self.run_process.side_effect = subprocess.TimeoutExpired('clamscan', 150)
        self.assertEqual(av.scan(b'test')['level'], 'unknown')
        self.run_process.side_effect = None
        self.assertEqual(av.scan(b'test')['level'], 'info')

    def test_verdict_is_not_a_false_clean(self):
        for code, text, expected in [
                (1, b'sample.bin: Mango.Test.Offline-377.UNOFFICIAL FOUND', 'high'),
                (1, b'sample.bin: Heuristics.Encrypted.Zip FOUND', 'warn'),
                (1, b'sample.bin: Heuristics.Limits.Exceeded.MaxScanSize FOUND', 'warn'),
                (2, b'sample.bin: OK', 'unknown'), (0, b'', 'unknown'),
                (0, b'C:\\ERROR logs\\mango-av\\sample.bin: OK\r\n', 'info'),
                (0, b'other-sample.bin: OK', 'unknown'),
                (0, b'LibClamAV Error: C:\\tmp\\sample.bin: OK', 'unknown'),
                (0, b'error: problem\nsample.bin: OK', 'unknown'),
                (0, b'ERROR: problem\nsample.bin: OK', 'unknown')]:
            with self.subTest(code=code, text=text):
                self.run_process.return_value = SimpleNamespace(returncode=code, stdout=text)
                self.assertEqual(av.scan(b'test')['level'], expected)

    def test_bad_input_never_launches(self):
        with patch.object(av, 'MAX_BYTES', 4):
            for data in (b'', None, b'abcde'):
                self.assertEqual(av.scan(data)['level'], 'unknown')
        with patch.object(av, 'sys', SimpleNamespace(platform='linux')):
            self.assertFalse(av.status()['ready'])
        self.run_process.assert_not_called()


@unittest.skipUnless(os.environ.get('MANGO_CLAM_QA'), 'optional offline engine test')
class RealEngine(unittest.TestCase):
    def test_clean_and_compressed_control(self):
        base = Path(os.environ['MANGO_CLAM_QA']).resolve()
        with ExitStack() as ctx:
            ctx.enter_context(patch.object(av, 'ROOT', base / 'ClamAV'))
            if sys.platform == 'linux':
                # Only test code substitutes the pinned Linux distribution.
                deb = base / 'clamav-1.5.5.linux.x86_64.deb'
                av._verify(deb, 'fff17fb1f8917d1ea1308c9736dabe376077458aba000a5dadcce7193a8c538c')
                tmp = Path(ctx.enter_context(tempfile.TemporaryDirectory()))
                subprocess.run(['dpkg-deb', '-x', str(deb), str(tmp)], check=True)
                dist = tmp / 'usr/local'
                run = subprocess.run
                def invoke(args, **kwargs):
                    kwargs['env'] = {'LD_LIBRARY_PATH': str(dist / 'lib')}
                    return run([str(dist / 'bin/clamscan'), *args[1:]], **kwargs)
                ctx.enter_context(patch.object(av, 'sys', SimpleNamespace(platform='win32')))
                ctx.enter_context(patch.object(av.subprocess, 'run', invoke))
            self.assertTrue(av.status()['ready'])
            self.assertEqual(av.scan(b'A plain harmless note.')['level'], 'info')
            archive = BytesIO()
            with ZipFile(archive, 'w', ZIP_DEFLATED) as z:
                z.writestr('note.bin', b'\x00\x1a\r\n' + MARKER)
            result = av.scan(archive.getvalue(), '--remove')
            self.assertEqual(result['level'], 'high')
            self.assertIn('Mango.Test.Offline-377', result['reasons'][0])


if __name__ == '__main__':
    unittest.main()
