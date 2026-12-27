import concurrent.futures
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'app'))
import business372 as biz
from server import Project, Workshop, dump


def card(start='2028-02-29T10:00',status='book',**fields):
    return dict(name='Ада',service='Дизайн',amount='1200,50',start=start,
                status=status,**{'contact':'a@example.test',**fields})


class Business(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()

    def run_cmd(self,action,**more):
        return biz.command(self.root,dict(action=action,**more))

    def test_transaction(self):
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            jobs=[pool.submit(self.run_cmd,'save',item=card(),rev=0) for _ in range(2)]
        self.assertEqual(sum(f.exception() is None for f in jobs),1)
        self.assertEqual(len(self.run_cmd('state')['rows']),1)
        for t in ('09:45','10:00','10:29'):
            with self.assertRaisesRegex(ValueError,'занято'):
                self.run_cmd('save',rev=1,item=card('2028-02-29T'+t))
        self.run_cmd('save',rev=1,item=card('2028-02-29T10:30'))
        self.run_cmd('save',rev=2,item=card(status='wait'))

    def test_lifecycle(self):
        data=self.run_cmd('save',rev=0,item=card())
        key=data['saved']
        self.assertEqual(data['rows'][0]['reminder'],'2028-02-29T09:00')
        self.run_cmd('ack',id=key,rev=1)
        edit=self.run_cmd('save',id=key,rev=2,item=card(note='тест'))
        self.assertTrue(edit['rows'][0]['ack'])
        move=self.run_cmd('save',id=key,rev=3,item=card('2028-03-01T00:15'))
        self.assertEqual(move['rows'][0]['reminder'],'2028-02-29T23:15')
        self.assertFalse(move['rows'][0]['ack'])
        cancel=self.run_cmd('save',id=key,rev=4,item=card(status='cancel'))
        self.assertEqual(cancel['rows'][0]['reminder'],'')
        self.run_cmd('save',rev=5,item=card('2028-03-01T00:15'))
        done=self.run_cmd('save',id=key,rev=6,item=card(status='done'))
        m=next(x for x in done['rows'] if x['id']==key)['completed'][:7]
        self.assertEqual(self.run_cmd('report',month=m)['totals'][m],dict(count=1,cents=120050))
        self.assertEqual(len(self.run_cmd('history',id=key)),6)
        with self.assertRaises(ValueError):
            self.run_cmd('delete',id=key,rev=7)
        self.run_cmd('delete',id=key,rev=7,approved=True)
        with self.assertRaises(ValueError):
            self.run_cmd('history',id=key)

    def test_invalid(self):
        for c in [card('2027-02-29T00:00'),card(duration=-1),card(duration=True),card(contact=' '),
                  card()|{'amount':'1e4'},card(status='bad')]:
            with self.assertRaises(ValueError):
                self.run_cmd('save',item=c,rev=0)
        self.assertEqual(self.run_cmd('state')['rev'],0)

    def test_simulation(self):
        rules=biz.DEFAULT+[dict(event='new',condition='all',action='task',value='Позвонить')]
        c=card('',status='new',contact='')
        v=self.run_cmd('simulate',rules=rules,item=c)
        self.assertEqual(v['trace'],[1,4])
        self.assertEqual(v['result']['status'],'contact')
        self.assertEqual(self.run_cmd('state')['rows'],[])
        with self.assertRaises(ValueError):
            self.run_cmd('rules',rev=0,rules=[dict(event='new',condition='all',action='shell')])
        self.run_cmd('rules',rev=0,rules=rules)
        row=self.run_cmd('save',rev=1,item=c)['rows'][0]
        self.assertEqual(row['tasks'],['Позвонить'])
        self.assertEqual(self.run_cmd('task',rev=2,id=row['id'],index=0)['rows'][0]['tasks'],[])

    def test_price_list_with_empty_lines_and_tabs(self):
        raw='\ufeff\nдата\tуслуга\tсумма\n\n2026-05-01\t"Зелёный; синий"\t3,30\n'
        v=self.run_cmd('report',month='2026-05',csv=raw)
        self.assertEqual(v['totals']['2026-05'],dict(count=1,cents=330))
        self.assertEqual(v['top'],[('Зелёный; синий',330)])

    def test_csv(self):
        raw='\ufeffдата;услуга;сумма\n2026-01-04;"A;B";1,01\n2025-12-01;B;200\n2026-01-02;"A;B";2,02'
        p=self.run_cmd('report',month='2026-01',csv=raw)
        self.assertEqual(p['top'],[('A;B',303)])
        self.assertEqual(p['totals']['2025-12']['cents'],20000)
        with self.assertRaises(ValueError):
            self.run_cmd('report',month='2026-01',csv=raw+'\n2026-01-02;C;=1+2')
        self.assertEqual(self.run_cmd('state')['rows'],[])

    def test_id_switch(self):
        with patch.dict(os.environ,MANGO36_HOME=str(self.root/'home'),MANGO_DEVICE_ONLY='1'):
            project=self.root/'project'
            project.mkdir()
            w=Workshop(Project(project))
            try:
                def session():
                    a=w.dispatch(w.key,'hub',dump(dict(op='init')))
                    return dict(op='business',user=a['user'],epoch=a['epoch'])
                def send(ctx,**req):
                    return w.dispatch(w.key,'hub',dump(dict(**ctx,request=req)))
                guest=session()
                self.assertEqual(send(guest,action='due')['count'],0)
                key=send(guest,action='save',rev=0,item=card('2021-02-03T17:30'))['saved']
                self.assertEqual(send(guest,action='due')['count'],1)
                w.sync.command(dict(op='register',name='Biz',password=os.urandom(22).hex(),create=True))
                with self.assertRaises(ValueError):
                    send(guest,action='history',id=key)
                local=session()
                self.assertEqual(send(local,action='state')['rows'],[])
                with self.assertRaises(ValueError):
                    send(local,action='history',id=key)
                self.assertNotEqual(key,send(local,action='save',rev=0,item=card())['saved'])
            finally:w.sync.stop(True)

    def test_slot_and_replay(self):
        a=self.run_cmd('save',item=card('2028-02-29T23:40'),rev=0)
        with self.assertRaisesRegex(ValueError,'занято'):
            self.run_cmd('save',item=card('2028-03-01T00:09'),rev=1)
        self.run_cmd('save',item=card('2028-03-01T00:10'),rev=1)
        with self.assertRaises(ValueError):
            self.run_cmd('save',id=a['saved'],rev=1,item=card(status='cancel'))
        self.assertEqual(len(self.run_cmd('state')['rows']),2)

    def test_guest_scope(self):
        with patch.dict(os.environ,MANGO36_HOME=str(self.root/'home'),MANGO_DEVICE_ONLY='1'):
            for i in [1,2]:
                root=self.root/str(i)
                root.mkdir()
                w=Workshop(Project(root))
                try:
                    send=lambda **d:w.dispatch(w.key,'hub',dump(d))
                    a=send(op='init')
                    session=dict(op='business',user=a['user'],epoch=a['epoch'])
                    self.assertEqual(send(**session,request=dict(action='state'))['rows'],[])
                    send(**session,request=dict(action='save',rev=0,item=card()))
                    with self.assertRaises(ValueError):
                        send(**(session|dict(user='different')),request=dict(action='state'))
                finally:w.sync.stop(True)

if __name__=='__main__':unittest.main()

