"""Profile storage tests with no external accounts, services or binaries."""
import os
import secrets
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'app'))
from server import Workshop, Project, dump


class Creative(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        folder = Path(temp.name).resolve()
        env = patch.dict(os.environ, MANGO36_HOME=str(folder/'home'), MANGO_DEVICE_ONLY='1')
        env.start()
        self.addCleanup(env.stop)
        project = folder/'work'
        project.mkdir()
        self.app = Workshop(Project(project))
        self.addCleanup(self.app.sync.stop, True)
        self.start()
        self.data = dict(schema='mango-creative-1', pages=[{'layers': []}], tasks=[])

    def start(self):
        a = self.app.dispatch(self.app.key, 'hub', dump(dict(op='init')))
        self.session = dict(user=a['user'], epoch=a['epoch'])

    def call(self, action, **fields):
        msg = dict(op='creative', request=dict(action=action, **fields), **self.session)
        return self.app.dispatch(self.app.key, 'hub', dump(msg))

    def save(self, **kw):
        return self.call('save', project=self.data, name='Новый проект', **kw)['saved']

    def test_roundtrip_and_conflict(self):
        a = self.save()
        self.assertEqual(self.call('open', id=a['id'])['project'], self.data)
        self.data['tasks'] = [dict(text='Снять фильм', owner='', due='', stage=1)]
        b = self.save(id=a['id'], revision=a['revision'])
        self.assertNotEqual(a['revision'], b['revision'])
        with self.assertRaises(ValueError):
            self.save(id=a['id'], revision=a['revision'])
        self.assertEqual(self.call('open', id=a['id'])['project'], self.data)
        self.assertEqual(len(self.call('list')['items']), 1)

    def test_profile(self):
        old = self.save()
        self.app.sync.command(dict(op='register', name='Local', password=secrets.token_urlsafe(22), create=True))
        with self.assertRaises(ValueError):
            self.call('list')
        self.start()
        self.assertFalse(self.call('list')['items'])
        with self.assertRaises(ValueError):
            self.call('open', id=old['id'])
        self.assertNotEqual(old['id'],self.save()['id'])

    def test_input(self):
        for value in ('..', '/index.json', 'missing', 'a'*32, '../a', '1'*33):
            with self.assertRaises(ValueError):
                self.save(id=value)
        self.data['pages'] *= 25
        with self.assertRaises(ValueError):
            self.save()
        self.assertFalse(self.call('list')['items'])

    def test_space(self):
        with patch('creative372.shutil.disk_usage',return_value=type('Disk',(),{'free':4096})()):
            with self.assertRaises(ValueError):
                self.save()
        self.assertFalse(self.call('list')['items'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
