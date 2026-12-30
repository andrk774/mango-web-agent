"""Exercise Business via ASGI without starting Mango, opening a port or using a real profile."""
import asyncio
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

from fastapi import FastAPI
import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import business322 as business

API = '/agent/api/business322'
STATIC = '/agent/biz322/'
BASE = 'http://127.0.0.1:57322'


def snapshot(markdown='Платёж за апрель'):
    return {'format': 'mango-business-322', 'docs': [], 'files': [{
        'id': 'a'*32, 'rev': 'b'*32, 'name': 'Счёт.md', 'markdown': markdown,
        'updated': 1713019932000, 'history': [], 'archived': False,
    }]}


class Business(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        location = tempfile.TemporaryDirectory()
        self.addCleanup(location.cleanup)
        root = Path(location.name)
        env = patch.dict(os.environ, {'MANGO_CLOUD_BACKUP': '0'})
        env.start()
        self.addCleanup(env.stop)
        self.path = root/'profile.sqlite3'
        self.db = sqlite3.connect(self.path, isolation_level=None)
        self.addCleanup(self.db.close)
        self.app = FastAPI()
        business.install(self.app, lambda: self.db)

    def client(self, peer='127.0.0.1', app=None):
        return httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app or self.app, client=(peer, 45001)),
            base_url=BASE, headers={'X-Mango':'1'}, trust_env=False,
        )

    async def test_restart_and_edit_conflicts(self):
        async with self.client() as c:
            first = await c.get(API)
            self.assertEqual(first.status_code, 200)
            self.assertEqual(first.json()['revision'], 0)
            self.assertEqual(first.json()['state'], business.EMPTY)
            self.assertIsInstance(first.json()['markitdown'], bool)
            for invalid in (None, '', '-1', '*', '1.5', '9'*16):
                headers = {} if invalid is None else {'If-Match': invalid}
                response = await c.post(API, json=snapshot(), headers=headers)
                self.assertEqual(response.status_code, 428)
            self.assertEqual((await c.get(API)).json()['revision'], 0)
            for revision in (0, 1):
                updates = [snapshot('Счёт № %s, версия %s' % (i, revision)) for i in (1, 2)]
                replies = await asyncio.gather(*[
                    c.post(API, headers={'If-Match': str(revision)}, json=body) for body in updates])
                codes = [r.status_code for r in replies]
                self.assertCountEqual(codes, [200, 409])
                pos = codes.index(200)
                self.assertEqual(replies[pos].json(), {'revision':revision+1})
                committed = updates[pos]
                self.assertEqual((await c.get(API)).json()['state'], committed)
        self.db.close()
        self.db = sqlite3.connect(self.path, isolation_level=None)
        self.addCleanup(self.db.close)
        async with self.client() as c:
            info = (await c.get(API)).json()
            self.assertEqual((info['revision'], info['state']), (2, committed))
            stale = await c.post(API, headers={'If-Match':'0'}, json=business.EMPTY)
            self.assertEqual(stale.status_code, 409)
            self.assertEqual((await c.get(API)).json(), info)

    async def test_invalid_data_and_write_failure_keep_previous_snapshot(self):
        async with self.client() as c:
            created = await c.post(API, headers={'If-Match':'0'}, json=snapshot())
            self.assertEqual(created.status_code, 200)
            before = (await c.get(API)).json()
            item = snapshot()['files'][0]
            invalid = [
                {}, [], {'format':'broken','docs':[],'files':[]},
                {**snapshot(), 'extra': []}, {**snapshot(), 'files': {}},
                {**snapshot(), 'files': [item, item]}, {**snapshot(), 'files': [item]*5001},
                {**snapshot(), 'files': [dict(item, markdown=22)]},
                {**snapshot(), 'files': [dict(item, id=None)]},
                {**snapshot(), 'docs': [dict(item, id='c'*32, items=[{}]*501)]},
            ]
            for body in [b'{', b'\xff', *(json.dumps(o).encode() for o in invalid)]:
                reply = await c.post(API, headers={'If-Match':'1'}, content=body)
                self.assertEqual(reply.status_code, 422)
            self.db.execute("""CREATE TRIGGER fail BEFORE UPDATE ON business322
                               BEGIN SELECT RAISE(ABORT,'write disabled'); END""")
            failed = await c.post(API, headers={'If-Match':'1'}, json=snapshot('изменено'))
            self.assertEqual(failed.status_code, 503)
            self.assertEqual((await c.get(API)).json(), before)
            self.db.execute('DROP TRIGGER fail')
            self.db.execute("UPDATE business322 SET body='bad-data'")
            self.assertEqual((await c.get(API)).status_code, 422)
            self.assertEqual(self.db.execute('SELECT body FROM business322').fetchone()[0], 'bad-data')

    async def test_schema_and_ledger_parity(self):
        line = dict(name='Бумага', unit='упак', qty='0.5', price='1 234,51 ₽', discount='17.26')
        document = dict(id='c'*32, rev='d'*32, history=[], archived=False, updated=1713019988000,
                        kind='invoice', direction='expense', supplier='Учебная мастерская', number='М-01',
                        date='2026-05-14', dueDate='2026-05-28', inn='9900000017', kpp='000001001',
                        bik='040000000', account='40702810600000000000', corrAccount='30101810800000000000',
                        items=[line], stock=True, vatIncluded=False, vatRate='20 %', declaredTotal='720,00',
                        paid='720', notes='Учебный счёт', source='a'*32)
        data = dict(snapshot(), docs=[document])
        async with self.client() as c:
            valid = await c.post(API, headers={'If-Match':'0'}, json=data)
            self.assertEqual(valid.status_code, 200)
            # One half of 1234.51 rounds to 617.26 before discount and VAT.
            errors = [dict(document, **{k:v}) for k,v in [
                ('id','short'), ('id','a'*32), ('rev','x'*32), ('history',['e'*32]*33), ('history',[0]),
                ('archived',0), ('stock',1), ('updated',True), ('updated',1.5), ('updated',8640000000000001),
                ('notes','a'*20001), ('source',None), ('number',''), ('direction','other'), ('date','2026-02-29'),
                ('dueDate','2026-05-13'), ('inn','9900000018'), ('kpp','123'), ('bik','123'),
                ('account','40702810600000000001'), ('corrAccount','30101810800000000001'),
                ('declaredTotal','719.99'), ('vatRate','101%'), ('paid','720.01'), ('items',[line]*501),
                ('items',[]), ('items',[None]),
            ]]
            for key,value in [('qty','0'), ('qty','0.0000001'), ('price','1e10'), ('unit',''), ('discount','620')]:
                errors.append(dict(document, items=[dict(line, **{key:value})]))
            invalid = [dict(data, docs=[obj]) for obj in errors]
            for field,value in [('name','🐝'*257), ('markdown','\ufeff'), ('markdown','x'*2000001),
                                ('name','\ud800'), ('other', float('nan'))]:
                invalid.append(dict(data, files=[dict(data['files'][0], **{field:value})]))
            for case,body in enumerate(invalid):
                with self.subTest(case=case):
                    failure = await c.post(API, headers={'If-Match':'1'}, content=json.dumps(body).encode())
                    self.assertEqual(failure.status_code, 422)
            self.assertEqual((await c.get(API)).json()['state'], data)
            # Contracts may have a declared amount without positions.
            contract = dict(document, kind='contract', items=[], stock=False, declaredTotal='2500.50')
            reply = await c.post(API, headers={'If-Match':'1'}, json=dict(data, docs=[contract]))
            self.assertEqual(reply.status_code, 200)

    async def test_streaming_limits(self):
        payload = json.dumps(snapshot(), ensure_ascii=False).encode('utf-8')
        async def stream(limit):
            yield payload
            count = limit-len(payload)
            while count > 0:
                piece = min(65536, count)
                yield b' '*piece
                count -= piece

        async with self.client() as c:
            good = await c.post(API, headers={'If-Match':'0'}, content=stream(business.MAX_BYTES))
            self.assertEqual(good.status_code, 200)
            extra = await c.post(API, headers={'If-Match':'1'}, content=stream(business.MAX_BYTES+1))
            self.assertEqual(extra.status_code, 413)
            info = (await c.get(API)).json()
            self.assertEqual((info['revision'],info['state']), (1,snapshot()))
            with patch.object(business, 'markitdown', return_value='ok') as convert:
                bad_ext = await c.post(API+'/convert/unknown', content=b'')
                self.assertEqual(bad_ext.status_code, 415)
                too_big = await c.post(API+'/convert/pdf', content=stream(business.MAX_FILE+1))
                self.assertEqual(too_big.status_code, 413)
                convert.assert_not_called()
                success = await c.post(API+'/convert/docx', content=b'fixture')
                self.assertEqual(success.json(), {'markdown':'ok'})
                convert.assert_called_once_with(b'fixture', 'docx')

    async def test_local_only(self):
        for headers,peer in [
            ({},'192.0.2.5'), ({'Host':'example.invalid'},'127.0.0.1'),
            ({'Origin':'https://example.invalid'},'127.0.0.1'), ({'Origin':'null'},'127.0.0.1'),
            ({'Forwarded':'for=127.0.0.1'},'127.0.0.1'), ({'X-Forwarded-For':'127.0.0.1'},'127.0.0.1')]:
            async with self.client(peer) as c:
                for route in (API, STATIC, STATIC+'index.html'):
                    self.assertEqual((await c.get(route, headers=headers)).status_code, 403)
                post = await c.post(API, headers={**headers, 'If-Match':'0'}, json=snapshot())
                self.assertEqual(post.status_code, 403)
                convert = await c.post(API+'/convert/pdf', headers=headers, content=b'')
                self.assertEqual(convert.status_code, 403)
        async with self.client() as c:
            with patch.dict(os.environ, {'MANGO_CLOUD_BACKUP':'1'}):
                self.assertEqual((await c.get(API)).status_code, 403)
                self.assertEqual((await c.get(STATIC)).status_code, 403)
            self.assertEqual((await c.get(API,headers={'Origin':BASE})).json()['revision'], 0)

    async def test_local_assets(self):
        async with self.client() as c:
            root = await c.get(STATIC)
            self.assertEqual(root.status_code, 200)
            self.assertEqual(root.content, (business.ASSETS/'index.html').read_bytes())
            self.assertIn('text/html', root.headers['Content-Type'])
            self.assertEqual((await c.get(STATIC+'missing.js')).status_code, 404)

        # The MIME table must not depend on Windows registry or Linux system defaults.
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)/'voice'
            folder.mkdir()
            cases = {'engine.js':'text/javascript', 'module.mjs':'text/javascript',
                     'theme.css':'text/css','kernel.wasm':'application/wasm',
                     'rus.traineddata.gz':'application/octet-stream','model.bin':'application/octet-stream'}
            for name in cases:
                (folder/name).write_bytes(b'local-data')
            fixture = FastAPI()
            with patch.object(business, 'ASSETS', Path(tmp)):
                business.install(fixture, lambda: self.db)
            async with self.client(app=fixture) as c:
                for name, mime in cases.items():
                    response = await c.get(STATIC+'voice/'+name)
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.headers['Content-Type'].split(';')[0], mime)
                    self.assertNotIn('Content-Encoding', response.headers)
                    self.assertEqual(response.content, b'local-data')


if __name__ == '__main__':
    unittest.main()
