"""Exercise scratch-file cleanup only against an isolated test temp directory."""
import os
from pathlib import Path
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import desk378
import space379


class Space379(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.workspace = desk378.Workspace(self.root / 'profile')
        self.old = time.time() - 48 * 3600
        fake = patch.object(space379.tempfile, 'gettempdir', return_value=str(self.root))
        fake.start()
        self.addCleanup(fake.stop)

    def scratch(self, prefix='av', file='sample.bin', old=True):
        path = self.root / ('mango-' + prefix + '-1234_a9x') / file
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(b'1234')
        if old:
            for item in (path, path.parent):
                os.utime(item, (self.old, self.old))
        return path

    def preview(self):
        return space379.cache(self.workspace, {'action': 'cachePreview'})['items']

    def clean(self, ids):
        return space379.cache(self.workspace, {'action': 'cacheClean', 'ids': ids})

    def test_specific_one_time_selection(self):
        sample = self.scratch()
        keep = self.scratch('solid', 'part.stl')
        obj = self.scratch('solid', 'part.obj')
        snapshot = self.preview()
        self.assertEqual(len(snapshot), 3)
        self.assertTrue(all(i['size'] == 4 for i in snapshot))
        chosen = [i['id'] for i in snapshot if not i['name'].endswith('stl')]
        self.assertTrue(all(f.exists() for f in (sample, keep, obj)))
        self.assertEqual(self.clean(chosen), {'count': 2, 'bytes': 8})
        self.assertTrue(keep.exists())
        self.assertFalse(sample.exists() or obj.exists())
        with self.assertRaises(ValueError):
            self.clean(chosen)

    def test_source_and_recent_files_excluded(self):
        files = [self.scratch('solid', 'part.glb', old=False), self.scratch('av', 'invoice.pdf'),
                 self.scratch(), self.scratch('other'), self.scratch('island', 'status.json')]
        self.assertEqual(self.preview(), [])
        self.assertTrue(all(f.read_bytes() == b'1234' for f in files))

    def test_no_cross_profile_unlisted_or_partial_deletion(self):
        target = self.scratch()
        token = self.preview()[0]['id']
        other = desk378.Workspace(self.root / 'other')
        with self.assertRaises(ValueError):
            space379.cache(other, {'action': 'cacheClean', 'ids': [token]})
        for bad in ([token, token], [token, str(target)], [], 'x', [1], [{}]):
            with self.assertRaises(ValueError):
                self.clean(bad)
        self.assertTrue(target.exists())

    def test_content_check_despite_identical_size_and_timestamp(self):
        target = self.scratch()
        token = self.preview()[0]['id']
        target.write_bytes(b'4321')
        os.utime(target, (self.old, self.old))
        self.assertEqual(self.clean([token])['count'], 0)
        self.assertEqual(target.read_bytes(), b'4321')

    def test_changed_replaced_expired_and_superseded(self):
        target = self.scratch()
        token = self.preview()[0]['id']
        target.write_bytes(b'new')
        self.assertEqual(self.clean([token])['count'], 0)
        self.assertEqual(target.read_bytes(), b'new')
        target = self.scratch()
        token = self.preview()[0]['id']
        target.rename(self.root / 'moved')
        self.scratch()
        self.assertEqual(self.clean([token])['count'], 0)
        token = self.preview()[0]['id']
        self.preview()
        with self.assertRaises(ValueError):
            self.clean([token])
        token = self.preview()[0]['id']
        with patch.object(space379.time, 'monotonic', return_value=time.monotonic()+400):
            with self.assertRaises(ValueError):
                self.clean([token])
        self.assertTrue(target.exists())

    @unittest.skipIf(os.name == 'nt', 'Link privileges vary on Windows')
    def test_file_and_folder_links_excluded(self):
        target = self.scratch()
        other = self.root / 'other'
        target.rename(other)
        target.symlink_to(other)
        os.utime(target.parent, (self.old, self.old))
        self.assertFalse(self.preview())
        target.unlink()
        os.link(other, target)
        os.utime(target.parent, (self.old, self.old))
        self.assertFalse(self.preview())
        real = self.root / 'real'
        target.parent.rename(real)
        target.parent.symlink_to(real)
        self.assertFalse(self.preview())
        self.assertTrue(other.exists())


if __name__ == '__main__':
    unittest.main()
