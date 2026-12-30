"""Local-only unit tests, each with a new temporary home and project."""
from email.message import Message
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'app'))
import security380 as sec
from project import Project, dump, sha
from server import Workshop


class SecurityTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        folder = self.root/'project'
        folder.mkdir()
        env = patch.dict(os.environ, MANGO36_HOME=str(self.root/'profile'), MANGO_DEVICE_ONLY='1')
        env.start()
        self.addCleanup(env.stop)
        self.app = Workshop(Project(folder))
        self.addCleanup(self.app.sync.stop, True)
        state = self.send('init')
        self.addCleanup(self.app.hub37.close)
        self.ctx = dict(user=state['user'], epoch=state['epoch'])

    def send(self, op, **kw):
        return self.app.dispatch(self.app.key, 'hub', dump(dict(op=op, **kw)))

    def guard(self, action, **kw):
        return self.send('guard376', request=dict(action=action, **kw), **self.ctx)

    def change(self, key, enabled, **kw):
        return self.guard('access380', key=key, enabled=enabled, expected=not enabled, **kw)

    def test_singleton_headers(self):
        h = Message()
        host = '127.0.0.1:9876'
        def allowed():
            return sec.accepts(h, host, '/api/hub')
        h['Host'] = host
        h['Origin'] = 'http://' + host
        h['Content-Length'] = '20'
        self.assertFalse(allowed())
        h['Content-Type'] = 'application/json; charset=UTF-8'
        self.assertTrue(allowed())
        for key, value in [('Sec-Fetch-Site','cross-site'),('Transfer-Encoding','chunked'),('Content-Encoding','gzip')]:
            h[key] = value
            self.assertFalse(allowed())
            del h[key]
        h['Sec-Fetch-Site'] = 'same-origin'
        self.assertTrue(allowed())
        for key in list(h):
            h[key] = h[key]
            self.assertFalse(allowed())
            previous = h[key]
            del h[key]
            h[key] = previous

    def test_json_and_session(self):
        self.assertEqual(sec.request(b'{"op":"init"}'), dict(op='init'))
        for raw in [b'[]', b'{"op":"state","op":"init"}', b'{"op":"init","x":1e400}']:
            with self.assertRaises(ValueError):
                sec.request(raw)
        with self.assertRaises(ValueError):
            self.send('guard376', request={'action':'securityStatus'}, user='old', epoch=self.ctx['epoch'])
        for op in ('business','office','vault378','guard376'):
            with self.assertRaisesRegex(ValueError, 'Сеанс'):
                self.send(op, request={}, user=self.ctx['user'], epoch='old')

    def test_status(self):
        s = self.guard('securityStatus')
        self.assertEqual(s['policy'], dict(model=True, web=True))
        self.assertTrue(all(c['ok'] for c in s['checks'] if c['id'] in ('storage','offline')))
        self.assertIn('integrity', {c['id'] for c in s['checks']})

    def test_revoke_and_session_isolation(self):
        self.app.reader.active['test'] = True
        self.change('web', False, approved=True)
        self.assertFalse(self.app.reader.active)
        for op, data in [('tabgrant',{}), ('push',{}), ('artex',dict(op='win-list')), ('torrent',dict(op='grant'))]:
            with self.assertRaisesRegex(ValueError, 'доступ закрыт'):
                self.app.dispatch(self.app.key, op, dump(data))
        self.assertEqual(self.app.dispatch(self.app.key, 'tabdrop', b'{}'), {})
        other = self.root/'other'
        other.mkdir()
        sec.require(other, 'web')
        with self.assertRaises(ValueError):
            self.change('web', True, approved=1)
        with self.assertRaises(ValueError):
            self.change('web', False, approved=True)
        self.assertTrue(self.change('web', True, approved=True)['web'])
        self.app.require_feature('web')

    def test_model_policy(self):
        self.change('model', False, approved=True)
        for op, payload in [('artex',dict(op='answer')), ('inline',{}), ('academy',dict(op='explain'))]:
            with self.assertRaisesRegex(ValueError, 'доступ закрыт'):
                self.app.dispatch(self.app.key, op, dump(payload))
        with self.assertRaisesRegex(ValueError, 'доступ закрыт'):
            self.send('add', **self.ctx, query='пример', roles=[0,-1,-1], kind='chat')
        with self.assertRaisesRegex(ValueError, 'доступ закрыт'):
            self.app.gpu.route(None, '', None)
        self.assertTrue(any('отклонён' in x['title'] for x in self.guard('list')['history']))
        self.assertNotIn('пример',str(self.guard('list')))
        self.app.require_feature('web')
        self.change('model', True, approved=True)
        self.app.require_feature('model')

    def test_rules_history_and_optimistic_write(self):
        self.guard('rules',value='one.example',expected=sha(b''))
        self.guard('rules',value='two.example',expected=sha(b'one.example'))
        with self.assertRaises(ValueError):
            self.guard('rules',value='three.example',expected=sha(b'one.example'))
        current = self.guard('list')
        self.assertEqual((current['rules'],current['previous']), ('two.example','one.example'))
        self.guard('rules',value=current['previous'],expected=sha(b'two.example'))
        self.assertEqual(self.guard('list')['rules'],'one.example')


if __name__ == '__main__':
    unittest.main()
