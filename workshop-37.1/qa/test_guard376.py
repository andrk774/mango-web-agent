"""Regression tests for the local vault. All accounts, projects and files are disposable."""
import base64
from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
import io
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import guard376 as guard
from project import Project, dump, sha


class GuardTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name).resolve()
        self.profile = self.base / 'Профиль'
        self.other = self.base / 'Другой'
        work = self.base / 'Мой проект'
        for folder in (self.profile, self.other, work):
            folder.mkdir()
        self.project = Project(work)

    def call(self, action, *, root=None, **args):
        return guard.command(root or self.profile, self.project, dict(action=action, **args))

    def put(self, data=b'file', kind='quarantine', name='letter.txt', **changes):
        payload = dict(kind=kind, name=name, data=base64.b64encode(data).decode(), hash=sha(data))
        payload.update(changes)
        return self.call('put', **payload)

    def test_quarantine_isolated_and_duplicates_by_kind(self):
        data = b'attachment'
        original = self.project.root / 'letter.txt'
        original.write_bytes(data)
        key = self.put(data)['id']
        self.assertEqual(self.put(data, name='copy.txt'), dict(existing=True, id=key))
        backup = self.put(data, kind='backup')['id']
        self.assertNotEqual(backup, key)
        saved = {item['id']:item for item in self.call('list')['items']}
        self.assertEqual(set(saved), {key, backup})
        self.assertEqual(saved[key]['kind'], 'quarantine')
        self.assertEqual(saved[backup]['kind'], 'backup')
        self.assertNotIn('body', saved[key])
        self.assertEqual(saved[key]['hash'], sha(data))
        self.assertEqual(self.call('get', id=key), data)
        self.assertEqual(original.read_bytes(), data)

    def test_duplicate_put_race(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda i:self.put(name=f'{i}.txt'), range(6)))
        self.assertEqual(len({item['id'] for item in results}), 1)
        self.assertEqual(sum(bool(item.get('existing')) for item in results), 5)
        self.assertEqual(len(self.call('list')['items']), 1)

    def test_profile_scope(self):
        key = self.put()['id']
        self.call('rules', value='example.org')
        self.call('event', entry=dict(level='high', title='Тест', at=7))
        self.assertEqual(self.call('list', root=self.other), dict(history=[], items=[], rules=''))
        for action in ('get','meta','compare','remove'):
            with self.assertRaises(ValueError):
                self.call(action, root=self.other, id=key, approved=True, hash=sha(b'file'))
        self.assertNotEqual(self.put(root=self.other)['id'], key)
        self.assertEqual(self.call('get', id=key), b'file')

    def test_session_must_match_for_hub(self):
        from server import Workshop
        with patch.dict(os.environ, {'MANGO36_HOME':str(self.base/'user'),'MANGO_DEVICE_ONLY':'1'}):
            app = Workshop(self.project)
            try:
                def send(**body):
                    return app.dispatch(app.key,'hub',dump(body))
                state = send(op='init')
                ctx = dict(user=state['user'], epoch=state['epoch'])
                def guarded(**overrides):
                    return send(op='guard376', request=dict(action='list'), **{**ctx,**overrides})
                self.assertEqual(guarded()['items'], [])
                for changes in (dict(user='unknown'),dict(epoch='invalid')):
                    with self.assertRaises(ValueError):
                        guarded(**changes)
            finally:
                if getattr(app,'hub37',None):
                    app.hub37.close()
                app.sync.stop(True)

    def test_quota_and_validation_are_atomic(self):
        with patch.object(guard, 'LIMIT', 4), patch.object(guard, 'QUOTA', 5):
            for rejected in (dict(data=b'12345'), dict(hash=sha(b'other')), dict(kind='project'),
                             dict(name=''), dict(meta=['x']*129)):
                with self.assertRaises(ValueError):
                    self.put(**rejected)
            with self.assertRaises(ValueError):
                self.call('put', name='x', kind='backup', data='!!!', hash=sha(b''))
            self.assertEqual(self.call('list')['items'], [])
            key = self.put(b'1234')['id']
            self.put(b'0', kind='backup')
            self.assertTrue(self.put(b'1234')['existing'])
            with self.assertRaises(ValueError):
                self.put(b'1')
            self.assertEqual(self.call('get',id=key), b'1234')
            self.assertEqual(len(self.call('list')['items']), 2)

    def test_remove_requires_true_and_matching_digest(self):
        key = self.put()['id']
        args = dict(id=key,hash=sha(b'file'))
        for approval in ({},dict(approved=False),dict(approved=1),dict(approved=True,hash=sha(b'old'))):
            with self.assertRaises(ValueError):
                self.call('remove', **{**args, **approval})
            self.assertEqual(self.call('get', id=key), b'file')
        self.call('remove', approved=True, **args)
        self.assertEqual(self.call('list')['items'], [])
        with self.assertRaises(ValueError):
            self.call('get', id=key)

    def test_integrity_checked_on_read(self):
        (self.project.root/'readme.txt').write_bytes(b'initial')
        key = self.call('project')['id']
        with closing(sqlite3.connect(self.profile/'guard376.sqlite3')) as db, db:
            db.execute('UPDATE items SET body=? WHERE id=?', (b'broke',key))
        for action in ('get','meta','compare'):
            with self.assertRaises(ValueError):
                self.call(action, id=key)
        self.assertEqual((self.project.root/'readme.txt').read_bytes(), b'initial')

    def test_project_manifest_archive_diff_and_exclusions(self):
        root = self.project.root
        with self.assertRaises(ValueError):
            self.call('project')
        for name in ('main.js', 'сводка.txt', 'removed.md', '.env', 'secret.txt', 'opaque.bin'):
            (root/name).write_bytes(name.encode())
        key = self.call('project')['id']
        raw = self.call('get',id=key)
        with ZipFile(io.BytesIO(raw)) as z:
            meta = json.loads(z.read('index.json'))
            self.assertEqual(meta,self.call('meta',id=key)['meta'])
            self.assertEqual(set(meta),{'main.js','сводка.txt','removed.md'})
            self.assertEqual(set(z.namelist()), {'index.json'} | {'files/'+n for n in meta})
            for name,h in meta.items():
                self.assertEqual(sha(z.read('files/'+name)),h)
        (root/'main.js').write_bytes(b'changed')
        (root/'removed.md').unlink()
        (root/'new.csv').write_bytes(b'a,b')
        self.assertEqual(self.call('compare',id=key),
                         dict(changed=['main.js'],added=['new.csv'],removed=['removed.md'],same=1))
        self.assertEqual(self.call('get',id=key),raw)
        self.assertEqual((root/'main.js').read_bytes(),b'changed')

    def test_rules_and_history(self):
        self.call('rules', value='example.org')
        with self.assertRaises(ValueError):
            self.call('rules', value='я'*(guard.MIB+1))
        self.assertEqual(self.call('list')['rules'], 'example.org')
        self.call('rules', value='')
        self.assertEqual(self.call('list')['rules'], '')
        for i in range(103):
            self.call('event',entry=dict(level='warn',title='Файл',at=i))
        good = dict(level='info', title='Событие', at=103)
        for changes in (dict(level='clean'),dict(at=False),dict(title='x'*201),dict(body='private')):
            with self.assertRaises(ValueError):
                self.call('event', entry={**good, **changes})
        history = self.call('list')['history']
        self.assertEqual([item['at'] for item in history],list(range(102,2,-1)))

    def test_no_links_to_other_profiles(self):
        self.put()
        db = 'guard376.sqlite3'
        try:
            (self.other/db).symlink_to(self.profile/db)
        except OSError as exc:
            self.skipTest(str(exc))
        with self.assertRaises(ValueError):
            self.call('list',root=self.other)


if __name__=='__main__':
    unittest.main()
