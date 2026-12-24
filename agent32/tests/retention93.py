"""Actual SQLite restart, bounded history, retention, archive recovery. No personal data."""
import sqlite3
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app as a
import backup7
from browser import DEMO

class History(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(a, 'DB', self.folder/'source.db'))
        a.init_db()
        for i in range(213):
            a.save('job',dict(id=str(i), created=a.now(), title='Старый ёж' if not i else f'Задача {i}',
                    mode='fetch', state='done', pinned=i==1, config={}), {'answer':f'Ответ {i}'})
        a.db.close()

    def api(self):
        client=self.enterContext(TestClient(a.app))
        client.headers['X-Mango']='1'
        return client

    def test_finish_preserves_old_results(self):
        c=self.api()
        jid=c.post('/agent/api/jobs',json={'mode':'fetch','urls':[DEMO]}).json()['id']
        for _ in range(200):
            job=c.get('/agent/api/jobs/'+jid).json()
            if job['state']=='done':break
            time.sleep(.05)
        self.assertEqual(job['state'],'done')
        old=c.get('/agent/api/jobs/0')
        self.assertEqual(old.status_code,200)
        self.assertEqual(old.json()['result']['answer'],'Ответ 0')

    def test_pages_pins_search_usage(self):
        c=self.api()
        rows=[]
        for page in range(5):
            response=c.post('/agent/api/history-page',json={'page':page})
            self.assertEqual(response.status_code,200)
            data=response.json()
            self.assertEqual(data['total'],213)
            self.assertLessEqual(len(data['jobs']),50)
            rows.extend(data['jobs'])
        self.assertEqual(rows[0]['id'],'1')
        self.assertEqual(len({r['id'] for r in rows}),213)
        self.assertNotIn('config',rows[-1])
        self.assertEqual(c.post('/agent/api/history-page',json={'query':'ЁЖ'}).json()['total'],1)
        self.assertEqual(c.get('/agent/api/usage').json()['runs'],213)
        self.assertEqual(c.post('/agent/api/library',json={'query':'Старый ёж'}).json()['matches'][0]['id'],'0')
        self.assertLessEqual(len(c.get('/agent/api/state').json()['jobs']),100)

    def test_expiry_and_restart_past_page_one(self):
        with sqlite3.connect(a.DB) as db:
            db.execute("UPDATE items SET body=json_set(body,'$.created',1) WHERE id IN ('0','1')")
            db.execute("UPDATE items SET body=json_set(body,'$.state','live') WHERE id='2'")
        c=self.api()
        self.assertEqual(c.get('/agent/api/jobs/0').status_code,404)
        self.assertEqual(c.get('/agent/api/jobs/1').status_code,200)
        self.assertEqual(c.get('/agent/api/jobs/2').json()['state'],'error')

    def test_manual_retention_survives_restart(self):
        with TestClient(a.app) as c:
            c.headers['X-Mango']='1'
            self.assertEqual(c.post('/agent/api/settings',json={'retention':0}).status_code,200)
            c.portal.call(lambda:a.db.execute("UPDATE items SET body=json_set(body,'$.created',1)"))
        with TestClient(a.app) as other:
            self.assertEqual(other.get('/agent/api/jobs/0',headers={'X-Mango':'1'}).status_code,200)

    def test_restore_only_to_new_path(self):
        c=self.api()
        backup=self.folder/'backup.zip'
        backup.write_bytes(c.get('/agent/api/backup').content)
        out=self.folder/'new.db'
        self.assertTrue(hasattr(backup7,'restore_file'))
        backup7.restore_file(backup,out)
        with sqlite3.connect(out) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM items WHERE kind="job"').fetchone()[0],213)
        with self.assertRaises(FileExistsError):
            backup7.restore_file(backup,out)
        backup.write_bytes(b'broken')
        with self.assertRaises(Exception):
            backup7.restore_file(backup,self.folder/'bad.db')
        self.assertFalse((self.folder/'bad.db').exists())

if __name__=='__main__':
    unittest.main()
