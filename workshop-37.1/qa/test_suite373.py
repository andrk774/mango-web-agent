"""Portable release checks, no external services and no existing profiles."""
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import suite373
import business372
import library371
from project import atomic, dump, uid, now


class Suite(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.card = dict(name='Контроль',service='Консультация',contact='123',
                         start='2027-01-15T10:30',duration=30,status='book',amount='120,55')
    def test_persistence_and_write_conflict(self):
        request = dict(action='save',key='mango373:prices:desktop',rev=0,value='{"catalog":[]}')
        self.assertEqual(suite373.store(self.root,request),{'rev':1})
        for change in [dict(value='stale'), dict(key='../a',rev=1),dict(value=1,rev=1)]:
            self.assertRaises(ValueError,suite373.store,self.root,{**request,**change})
        self.assertEqual(suite373.store(self.root,{'action':'load'})['items'][request['key']],request['value'])
        other=self.root/'other'
        other.mkdir()
        self.assertEqual(suite373.store(other,{'action':'load'})['items'],{})
    def test_old_crm_and_transfer_idempotence(self):
        call=lambda **d:business372.command(self.root,d)
        first=call(action='save',rev=0,id=None,item=self.card)
        packet=dict(item={**self.card,'start':'2027-01-16T12:00'},foreign=uid())
        self.assertFalse(call(action='previewCard',**packet)['existing'])
        saved=call(action='save',rev=1,**packet)
        self.assertTrue(call(action='previewCard',**packet)['existing'])
        self.assertRaises(ValueError,call,action='save',rev=2,**{**packet,'item':{**packet['item'],'status':'new'}})
        card=call(action='save',id=saved['saved'],rev=2,item={**packet['item'],'note':'Правка'})
        self.assertEqual(card['rows'][0]['foreign'],packet['foreign'])
        self.assertEqual(card['rows'][1]['id'],first['saved'])
        self.assertEqual(card['rows'][1]['cents'],12055)
        self.assertRaises(ValueError,call,action='save',rev=3,foreign=uid(),item=self.card)
        self.assertEqual(call(action='state')['rev'],3)
    def test_mail_aggregates(self):
        ctx=SimpleNamespace(root=self.root)
        self.assertEqual(suite373.delivery(ctx)['queued'],0)
        item=dict(at=now(),device='test',state='out',body='Не показывать',title='Не показывать')
        db=library371.storage(self.root)
        db['mail']=[item,dict(item,state='draft'),dict(item,device='')]
        p=self.root/'library371.json'
        atomic(p,dump(db))
        self.assertEqual(suite373.delivery(ctx)['queued'],1)
        item.update(state='sent',delivered=now())
        atomic(p,dump(db))
        final=suite373.delivery(ctx)
        self.assertEqual((final['delivered'],final['queued'],final['last']),(1,0,item['delivered']))
        self.assertNotIn('показывать',json.dumps(final,ensure_ascii=False))
    def test_no_write_on_bad_import(self):
        for item in [{**self.card,'duration':0},{**self.card,'amount':'NaN'}]:
            self.assertRaises(ValueError,business372.command,self.root,dict(action='previewCard',item=item,foreign=uid()))
        self.assertEqual(business372.command(self.root,dict(action='state'))['rows'],[])

if __name__=='__main__':unittest.main()
