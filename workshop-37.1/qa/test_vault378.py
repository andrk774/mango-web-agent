"""Run with embedded Windows Python to exercise current-user DPAPI. Else use an opaque test store."""
import base64
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
import vault378 as vault


def encoded(n):
    return base64.b64encode(os.urandom(n)).decode('ascii')


class Vault(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name).resolve()/'profile'
        self.root.mkdir()
        self.header,self.proof,self.item,self.meta=encoded(76),encoded(32),encoded(764),encoded(108)
        self.key='11'*16
        if sys.platform!='win32':
            # Keep the protocol and SQLite coverage on CI without pretending to implement DPAPI.
            blobs={}
            def store(label,data,reading=False):
                if reading:
                    if (label,data) not in blobs:raise ValueError('Invalid test record')
                    return blobs[label,data]
                ref=os.urandom(32)
                blobs[label,ref]=data
                return ref
            mock=patch.multiple(vault,sys=SimpleNamespace(platform='win32'),_protect=store)
            mock.start()
            self.addCleanup(mock.stop)

    def call(self,action,**kwargs):
        return vault.command(self.root,{'action':action,**kwargs})

    def create(self):
        self.assertIsNone(self.call('header')['header'])
        self.call('create',header=self.header,proof=self.proof)

    def put(self):
        self.call('put',id=self.key,proof=self.proof,meta=self.meta,data=self.item)

    def test_create_reopen_remove(self):
        self.create()
        self.put()
        self.assertEqual(self.call('header'),{'header':self.header})
        self.assertEqual(self.call('list',proof=self.proof),{'items':[{'id':self.key,'meta':self.meta}]})
        self.assertEqual(self.call('get',id=self.key,proof=self.proof),{'data':self.item})
        data=(self.root/'vault378.sqlite3').read_bytes()
        for value in [self.proof,self.header,self.item,self.meta]:
            self.assertNotIn(base64.b64decode(value),data)
        self.call('remove',id=self.key,proof=self.proof,approved=True)
        self.assertEqual(self.call('list',proof=self.proof)['items'],[])

    def test_refuse_invalid_or_unapproved_operations(self):
        self.create()
        self.put()
        with self.assertRaises(ValueError):self.call('create',proof=self.proof,header=self.header)
        with self.assertRaises(ValueError):self.call('remove',proof=self.proof,id=self.key)
        with self.assertRaises(ValueError):self.call('get',proof=self.proof,id='header')
        with self.assertRaises(ValueError):self.call('put',proof=self.proof,id='22'*16,meta=self.meta,data='!bad')
        with self.assertRaises(ValueError):self.call('put',proof=self.proof,id='22'*16,meta=self.meta,data=encoded(4*1024*1024+29))
        for op in ('get','put','list','remove'):
            with self.assertRaises(ValueError):
                self.call(op,proof=encoded(32),approved=True,id=self.key,meta=self.meta,data=self.item)
        with self.assertRaises(sqlite3.IntegrityError):self.put()
        self.assertEqual(self.call('get',id=self.key,proof=self.proof)['data'],self.item)

    def test_corrupt_record_never_yields_plaintext(self):
        self.create()
        self.put()
        db=sqlite3.connect(self.root/'vault378.sqlite3')
        with db:db.execute('UPDATE records SET body=meta WHERE id=?',(self.key,))
        db.close()
        with self.assertRaises(ValueError):self.call('get',id=self.key,proof=self.proof)
        self.assertEqual(self.call('header')['header'],self.header)

    def test_different_profiles(self):
        self.create()
        self.put()
        self.root=self.root.parent/'another'
        self.root.mkdir()
        self.assertIsNone(self.call('header')['header'])
        with self.assertRaises(ValueError):self.call('get',id=self.key,proof=self.proof)


if __name__=='__main__':unittest.main(verbosity=2)
