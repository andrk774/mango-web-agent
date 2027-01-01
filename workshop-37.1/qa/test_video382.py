"""Local profile storage and portable video project regression checks."""
import base64
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import wave
from zipfile import ZipFile, ZIP_STORED

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import video382 as store


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


class VideoDraft(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve() / 'Мой профиль'
        self.root.mkdir()
        self.folder = self.root / 'video382'

    def call(self, action, **fields):
        return store.request(self.root, dict(action=action, **fields))

    def put(self, raw, rev=0):
        key = digest(raw)
        self.call('put', key=key, rev=rev, data=base64.b64encode(raw).decode('ascii'))
        return key

    def save(self, keys, rev=0, title='Тест'):
        doc = json.dumps({'project': {'version': 382, 'name': title}, 'media': []}, ensure_ascii=False)
        return self.call('commit', rev=rev, doc=doc, chunks=keys)

    def test_order_deduplication_restart_and_profile_isolation(self):
        self.assertEqual(self.call('load'), {'chunks': [], 'rev': 0})
        first, tail = self.put(bytes(store.CHUNK)), self.put(b'first and last')
        self.assertEqual(self.put(b'first and last'), tail)
        with self.assertRaises(ValueError):
            self.call('get', key=first, rev=0)  # Staged only.
        keys = [first, tail, first]
        self.assertEqual(self.save(keys), {'rev': 1})
        data = self.call('load')
        self.assertEqual(data['chunks'], keys)
        self.assertEqual(json.loads(data['doc'])['project']['name'], 'Тест')
        self.assertEqual(self.call('get', rev=1, key=tail), b'first and last')
        other = self.root.parent / 'Второй профиль'
        other.mkdir()
        self.assertEqual(store.request(other, {'action': 'load'})['rev'], 0)
        with self.assertRaises(ValueError):
            store.request(other, {'action': 'get', 'key': tail, 'rev': 0})
        self.assertEqual({p.name for p in self.folder.iterdir()}, {first, tail, 'project.json'})

    def test_replacing_project_keeps_one_atomic_backup_with_media(self):
        first = self.put(b'first')
        self.save([first])
        original = self.call('load')
        second = self.put(b'second', 1)
        self.call('commit', rev=1, backup=True, doc='{"title":"second"}', chunks=[second])
        self.assertEqual(self.call('previous', rev=2), original)
        self.assertEqual(self.call('get', rev=2, previous=True, key=first), b'first')
        with self.assertRaises(ValueError):
            self.call('get', rev=2, key=first)
        self.save([second], 2, 'updated')
        updated = self.call('load')
        self.assertEqual(self.call('previous', rev=3), original)
        with self.assertRaises(ValueError):
            self.call('previous', rev=2)
        with patch.object(store, 'atomic', side_effect=OSError('no space')):
            with self.assertRaises(OSError):
                self.call('commit', rev=3, backup=True, doc='{}', chunks=[])
        self.assertEqual(self.call('previous', rev=3), original)
        self.assertEqual(self.call('load'), updated)
        self.call('commit', rev=3, backup=True, doc='{}', chunks=[])
        self.assertEqual(self.call('previous', rev=4), updated)
        self.assertEqual(self.call('get', rev=4, previous=True, key=second), b'second')
        self.assertFalse((self.folder / first).exists())

    def test_stale_writer_does_not_change_the_current_project(self):
        keep = self.put(b'keep')
        self.save([keep])
        stale = self.call('load')
        active = self.put(b'new', 1)
        self.save([keep, active], rev=1, title='Победитель')
        before = self.call('load')
        for action, fields in [('get', dict(key=keep)),
                               ('put', dict(key=keep, data='a2VlcA==')),
                               ('commit', dict(doc=stale['doc'], chunks=[]))]:
            with self.subTest(action=action), self.assertRaisesRegex(ValueError, 'вкладке'):
                self.call(action, rev=stale['rev'], **fields)
        self.assertEqual(self.call('load'), before)
        self.assertEqual(self.call('get', key=active, rev=2), b'new')

    def test_invalid_media_inputs_never_leave_partial_files(self):
        good = digest(b'x')
        for key, data in [(good, ''), (good, '!!!!'), (good, 'eQ=='), ('../a', 'eA=='),
                          (good.upper(), 'eA=='), (None, 'eA=='), (good, 3)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.call('put', rev=0, key=key, data=data)
        with self.assertRaises(ValueError):
            self.put(bytes(store.CHUNK + 1))
        with self.assertRaises(ValueError):
            self.save([], rev=False)
        self.assertFalse(list(self.folder.iterdir()))

    def test_commit_checks_aggregate_limits_before_cleanup(self):
        key = self.put(bytes(store.CHUNK))
        self.save([key])
        before = self.call('load')
        for doc, keys in [('{}', [key] * 129),
                          ('{}', [key] * (store.MAX // store.CHUNK + 1)),
                          ('Я' * (256 * 1024 + 1), []),
                          ('{}', ['../escape']), ('{}', [digest(b'absent')])]:
            with self.assertRaises((ValueError, FileNotFoundError)):
                self.call('commit', rev=1, doc=doc, chunks=keys)
            self.assertEqual(self.call('load'), before)
        self.assertTrue((self.folder / key).exists())

    def test_transaction_failure_reclaims_nothing_and_retry_is_safe(self):
        first = self.put(b'old')
        self.save([first])
        before = self.call('load')
        other = self.put(b'new', rev=1)
        unrelated = self.folder / 'notes.txt'
        unrelated.write_text('hello')
        with patch.object(store, 'atomic', side_effect=OSError('no space')):
            with self.assertRaises(OSError):
                self.save([other], rev=1)
        self.assertEqual(self.call('load'), before)
        self.assertEqual(self.call('get', key=first, rev=1), b'old')
        self.assertEqual(self.save([other], rev=1), {'rev': 2})
        self.assertFalse((self.folder / first).exists())
        self.assertEqual(unrelated.read_text(), 'hello')
        self.assertEqual(self.call('get', key=other, rev=2), b'new')

    def test_same_size_corruption_detected_before_commit_and_repaired_on_retry(self):
        first = self.put(b'original')
        self.save([first])
        before = self.call('load')
        next_key = self.put(b'new', rev=1)
        path = self.folder / next_key
        path.write_bytes(b'bad')
        with self.assertRaises(ValueError):
            self.save([next_key], rev=1)
        self.assertEqual(self.call('load'), before)
        self.assertEqual(self.call('get', rev=1, key=first), b'original')
        self.put(b'new', rev=1)
        self.save([next_key], rev=1)
        self.assertEqual(self.call('get', key=next_key, rev=2), b'new')
        path.write_bytes(b'bad')
        with self.assertRaises(ValueError):
            self.call('get', key=next_key, rev=2)

    @unittest.skipUnless(shutil.which('node'), 'Node.js is required to exercise the production JS exporter')
    def test_portable_zip_opens_with_independent_reader(self):
        js = Path(__file__).with_name('video382.cjs')
        archive = subprocess.check_output(['node', str(js), '--emit'], timeout=20)
        with ZipFile(io.BytesIO(archive)) as z:
            self.assertEqual(z.namelist(), ['project.json', 'media/1'])
            self.assertIsNone(z.testzip())
            self.assertTrue(all(info.compress_type == ZIP_STORED for info in z.infolist()))
            doc = z.read('project.json').decode()
            project = json.loads(doc)
            self.assertEqual(project['project']['version'], 382)
            self.assertEqual(project['media'][0]['name'], 'Пример.wav')
            pcm = z.read('media/1')
            self.assertEqual(project['media'][0]['size'], len(pcm))
            with wave.open(io.BytesIO(pcm)) as sound:
                self.assertEqual(sound.getnchannels(), 1)
                self.assertEqual(sound.getframerate(), 16000)
                self.assertEqual(sound.getnframes(), 16000)
            key = self.put(pcm)
            self.call('commit', rev=0, doc=doc, chunks=[key])
            self.assertEqual(self.call('load')['doc'], doc)
            self.assertEqual(self.call('get', rev=1, key=key), pcm)


if __name__ == '__main__':
    unittest.main()
