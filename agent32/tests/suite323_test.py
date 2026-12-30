"""Local Suite API integration tests. No live ports, real profiles or remote requests."""
import asyncio
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

import httpx
from fastapi import FastAPI

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import business322
import suite323

BASE = 'http://127.0.0.1:57323'
LEDGER = '/agent/api/business322'
SUITE = LEDGER + '/suite'
START = {'If-Match': '0'}


def document(title='Кресло'):
    return dict(id='a'*24, title=title, time=1750000000000)


def snapshot(title='Прайс'):
    state = suite323.empty()
    state['docs'] = {'items': [dict(document(title), version='1.1', body='Цена · 6 250 ₽')]}
    state['tables'] = {'items': [dict(document(), columns=['Товар', 'Цена'], rows=[['Кресло', '6250']])]}
    state['browser'] = {'items': [dict(document(), body='Гарантия 1 год')]}
    state['projects'] = {'items': [dict(document(), body='<h1>Кресло</h1>', versions=[])]}
    state['sales'] = {'ads': [], 'deals': []}
    return state


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode('utf-8')


class SuiteAPI(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.env = patch.dict(os.environ, {'MANGO_CLOUD_BACKUP': '0'})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.path = self.root/'local.sqlite'
        self.connect(self.path)
        self.app = FastAPI()
        business322.install(self.app, lambda: self.db)
        suite323.install(self.app, lambda: self.db)

    def connect(self, path):
        self.db = sqlite3.connect(path, isolation_level=None)
        self.addCleanup(self.db.close)

    def client(self, peer='127.0.0.1', mango=True):
        return httpx.AsyncClient(
            transport=httpx.ASGITransport(app=self.app, client=(peer, 49152)),
            base_url=BASE, headers={'X-Mango': '1'} if mango else {}, trust_env=False,
        )

    async def test_export_restore_other_profile_and_preserve_ledger(self):
        async with self.client() as c:
            initial = (await c.get(SUITE)).json()
            self.assertEqual(initial, {'state': suite323.empty(), 'revision': 0})
            ledger = dict(business322.EMPTY, files=[dict(
                id='c'*32, rev='d'*32, history=[], archived=False, updated=1750000000000,
                name='М-218.md', markdown='Старый счёт № М-218')])
            self.assertEqual((await c.post(LEDGER, headers=START, json=ledger)).status_code, 200)
            before = (await c.get(LEDGER)).json()
            self.assertEqual((await c.post(SUITE, headers=START, json=snapshot())).status_code, 200)
            self.db.close()
            self.connect(self.path)
            exported = (await c.get(SUITE)).json()
            self.assertEqual(exported, {'state': snapshot(), 'revision': 1})
            self.assertEqual((await c.get(LEDGER)).json(), before)

            # The UI writes only state to the JSON file, never the server's revision.
            backup = self.root/'Mango-Tools-323.json'
            backup.write_bytes(encode(exported['state']))
            self.assertNotIn('М-218', backup.read_text('utf-8'))
            self.db.close()
            self.connect(self.root/'other.sqlite')
            self.assertEqual((await c.get(SUITE)).json(), initial)
            restored = await c.post(SUITE, headers=START, content=backup.read_bytes())
            self.assertEqual(restored.json(), {'revision': 1})
            self.assertEqual((await c.get(SUITE)).json(), exported)
            self.assertEqual((await c.get(LEDGER)).json()['state'], business322.EMPTY)

    async def test_origin_peer_and_local_marker(self):
        async with self.client() as c:
            self.assertEqual((await c.get(SUITE, headers={'Origin': BASE})).status_code, 200)
            for blocked in [{'Origin': 'https://example.invalid'}, {'Origin': 'null'},
                            {'Origin': 'http://127.0.0.1:57324'}, {'Host': 'example.invalid'},
                            {'Forwarded': 'for=127.0.0.1'}, {'X-Forwarded-Host': 'localhost'},
                            {'X-Mango': '0'}]:
                with self.subTest(blocked=blocked):
                    self.assertEqual((await c.get(SUITE, headers=blocked)).status_code, 403)
                    r = await c.post(SUITE, headers={**START, **blocked}, json=snapshot())
                    self.assertEqual(r.status_code, 403)
            with patch.dict(os.environ, {'MANGO_CLOUD_BACKUP': '1'}):
                self.assertEqual((await c.get(SUITE)).status_code, 403)
            self.assertEqual((await c.get(SUITE)).json()['revision'], 0)
        for rejected in [self.client(peer='192.0.2.21'), self.client(mango=False)]:
            async with rejected as c:
                self.assertEqual((await c.get(SUITE)).status_code, 403)
                self.assertEqual((await c.post(SUITE, json=snapshot(), headers=START)).status_code, 403)

    async def test_concurrent_writers_and_missing_preconditions(self):
        async with self.client() as c:
            for tag in (None, '', '-1', '1.0', '*', '0'*16):
                r = await c.post(SUITE, headers={} if tag is None else {'If-Match': tag}, json=snapshot())
                self.assertEqual(r.status_code, 428)
            for rev in (0, 1):
                options = [snapshot('Проект А'), snapshot('Проект Б')]
                results = await asyncio.gather(*(
                    c.post(SUITE, headers={'If-Match': str(rev)}, json=s) for s in options))
                statuses = [r.status_code for r in results]
                self.assertCountEqual(statuses, [200, 409])
                winner = statuses.index(200)
                self.assertEqual(results[winner].json(), {'revision': rev+1})
                self.assertEqual((await c.get(SUITE)).json(), {'state': options[winner], 'revision': rev+1})

    async def test_invalid_snapshots_are_atomic(self):
        state = snapshot()
        missing = state.copy()
        del missing['browser']
        bad = [None, [], {}, missing, dict(state, format='mango-business-322'), dict(state, extra={}),
               dict(state, sales=[]), dict(state, studio=None), dict(state, browser={'items': None}),
               dict(state, docs={'items': [None]}), dict(state, projects={'items': [document()]}),
               dict(state, docs={'items': [dict(document(), body='x', id=5)]}),
               dict(state, tables={'items': [dict(document(), columns=['Товар'], rows='?')]}),
               dict(state, tables={'items': [dict(document(), columns=None, rows=[])]})]
        async with self.client() as c:
            self.assertEqual((await c.post(SUITE, headers=START, json=state)).status_code, 200)
            before = (await c.get(SUITE)).json()
            invalid = [b'\xff', b'{', b'NaN', *map(encode, bad)]
            invalid.append(encode(dict(state, docs={'items': [dict(document(), body='x')]*1001})))
            invalid.append(encode(state).replace(b'"time":1750000000000', b'"time":NaN'))
            invalid.append(encode(state).replace('Прайс'.encode(), b'\\ud800'))
            for i, raw in enumerate(invalid):
                with self.subTest(index=i):
                    response = await c.post(SUITE, headers={'If-Match': '1'}, content=raw)
                    self.assertEqual(response.status_code, 422)
            self.assertEqual((await c.get(SUITE)).json(), before)

    async def test_module_validation_and_compatible_empty_modules(self):
        sample = snapshot()
        preset = dict(shape='square', layout='lower', style='ink', movement='reveal', seconds='5',
                      color='#ffFa90', light=-20, contrast=25, saturation=120, size=110)
        q = dict(id='b'*24, price=560000, source='Мастерская', day='2024-02-29')
        ad = dict(id='a'*24, title='Кресло', category='', city='', condition='', delivery='',
                  details='', description='', price=630000, cost=500000, spend=0, views=0,
                  quotes=[q], status='listed')
        deal = dict(id='c'*24, ad=ad['id'], buyer='Пример', note='', contact='', day=q['day'],
                    next='', stage='lead', price=600000, cost=500000, fee=0)
        sample['sales'] = dict(ads=[ad], deals=[deal])
        sample['studio'] = {'preset': preset}
        doc = sample['docs']['items'][0]
        project = sample['projects']['items'][0]
        table = sample['tables']['items'][0]
        version = dict(title='До правки', body='Текст', time=1)
        project['versions'] = [version]
        # Fields whose JavaScript lengths count surrogate pairs twice.
        doc['title'] = '🥭'*80
        async with self.client() as c:
            for rev, value in enumerate((suite323.empty(), sample)):
                ok = await c.post(SUITE, json=value, headers={'If-Match': str(rev)})
                self.assertEqual(ok.status_code, 200)
            before = (await c.get(SUITE)).json()
            self.assertEqual(before, {'state': sample, 'revision': 2})
            bad = [
                dict(sample, sales={'ads': 'no', 'deals': []}),
                dict(sample, sales=dict(ads=[ad], deals=[dict(deal, ad='f'*24)])),
                dict(sample, docs={'items': [doc, doc]}),
                dict(sample, projects={'items': [dict(project, versions=[version]*9)]}),
                dict(sample, projects={'items': [dict(project, versions=[dict(version, body='')])]}),
            ]
            for key, value in [('status', 'other'), ('views', True), ('views', -1), ('cost', 0.5),
                               ('price', 0), ('title', '   '), ('quotes', [q, q]),
                               ('quotes', [dict(q, day='2026-02-29')])]:
                bad.append(dict(sample, sales=dict(ads=[dict(ad, **{key: value})], deals=[])))
            for key, value in [('stage', 'invalid'), ('day', None), ('next', 'today'),
                               ('id', q['id']), ('buyer', ''), ('price', -1), ('ad', [])]:
                bad.append(dict(sample, sales=dict(ads=[ad], deals=[dict(deal, **{key: value})])))
            for key, value in [('light', False), ('layout', 'auto'), ('color', '#fff'),
                               ('seconds', 5), ('contrast', -61), ('size', 141)]:
                bad.append(dict(sample, studio={'preset': dict(preset, **{key: value})}))
            for key, value in [('columns', ['Товар', ' товар ']), ('rows', [[1, 2]]),
                               ('columns', []), ('rows', [['Кресло']]), ('rows', [['', '']]*10001)]:
                bad.append(dict(sample, tables={'items': [dict(table, **{key: value})]}))
            for key, value in [('id', 'string'), ('time', 0), ('version', None), ('title', '🥭'*81),
                               ('time', True), ('title', '\ufeff'), ('body', 'x'*500001)]:
                bad.append(dict(sample, docs={'items': [dict(doc, **{key: value})]}))
            for i, invalid in enumerate(bad):
                with self.subTest(index=i):
                    response = await c.post(SUITE, headers={'If-Match': '2'}, json=invalid)
                    self.assertEqual(response.status_code, 422)
            self.assertEqual((await c.get(SUITE)).json(), before)

    async def test_streaming_byte_limit(self):
        state = snapshot()
        payload = encode(state)
        self.assertEqual(suite323.CAP, 8*1024**2)

        async def chunks(extra):
            yield payload
            yield b' '*(suite323.CAP-len(payload))
            if extra:
                yield b' '

        async with self.client() as c:
            oversized = await c.post(SUITE, headers=START, content=chunks(True))
            self.assertEqual(oversized.status_code, 413)
            self.assertEqual((await c.get(SUITE)).json()['revision'], 0)
            at_limit = await c.post(SUITE, headers=START, content=chunks(False))
            self.assertEqual(at_limit.status_code, 200)
            self.assertEqual((await c.get(SUITE)).json(), {'state': state, 'revision': 1})

    async def test_write_failure_and_corrupt_database(self):
        async with self.client() as c:
            self.assertEqual((await c.post(SUITE, headers=START, json=snapshot())).status_code, 200)
            before = (await c.get(SUITE)).json()
            self.db.execute("""CREATE TRIGGER no_write BEFORE UPDATE ON suite323
                               BEGIN SELECT RAISE(ABORT,'disk full'); END""")
            failed = await c.post(SUITE, headers={'If-Match': '1'}, json=snapshot('Изменено'))
            self.assertEqual(failed.status_code, 503)
            self.assertEqual((await c.get(SUITE)).json(), before)
            self.db.execute('DROP TRIGGER no_write')
            self.db.execute("UPDATE suite323 SET body='damaged'")
            self.assertEqual((await c.get(SUITE)).status_code, 422)
            self.assertEqual(self.db.execute('SELECT body,rev FROM suite323').fetchone(), ('damaged', 1))


if __name__=='__main__':
    unittest.main()
