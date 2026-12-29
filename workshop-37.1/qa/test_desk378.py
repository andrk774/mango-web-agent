"""Mango workspace regression tests. No real folder chooser or personal data."""
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
import desk378 as desk


class Desktop378(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name).resolve()
        self.profile=self.root/'profile'
        self.project=self.root/'Документы'
        self.other=self.root/'another'
        for directory in (self.profile,self.project,self.other):directory.mkdir()
        self.work=desk.Workspace(self.profile)

    def call(self,action,**params):
        return self.work.command({'action':action,**params})

    def finish(self,ticket):
        for _ in range(300):
            state=self.call('selected',ticket=ticket)
            if not state.get('waiting'):return state
            time.sleep(0.01)
        self.fail('Selection thread did not finish')

    def grant(self,path=None):
        with patch.object(desk,'choose',return_value=str(path or self.project)):
            return self.finish(self.call('pick')['ticket'])

    def test_state_persistence_and_separate_profiles(self):
        for name in desk.LIMITS:
            original={'name':'Тест','nested':['A','B']}
            self.assertEqual(self.call('get',key=name),{'rev':0,'data':{}})
            self.assertEqual(self.call('put',key=name,data=original,rev=0),{'rev':1})
            with self.assertRaises(ValueError):self.call('put',key=name,data={},rev=0)
            req={'action':'get','key':name}
            self.assertEqual(desk.Workspace(self.profile).command(req),{'rev':1,'data':original})
            self.assertEqual(desk.Workspace(self.other).command(req),{'rev':0,'data':{}})
        self.assertEqual(self.call('put',key='board',data={},rev=1),{'rev':2})
        self.assertEqual(self.call('get',key='widgets')['rev'],1)

    def test_state_limits_and_reserved_names(self):
        for name in ['folders','../outside','vault378','profile',None]:
            with self.assertRaises(ValueError):self.call('get',key=name)
            with self.assertRaises(ValueError):self.call('put',key=name,data={},rev=0)
        for name,limit in desk.LIMITS.items():
            with self.assertRaises(ValueError):self.call('put',key=name,data={'x':'а'*(limit//2)},rev=0)
            with self.assertRaises(ValueError):self.call('put',key=name,data=[],rev=0)
            self.assertEqual(self.call('get',key=name)['rev'],0)

    def test_corrupt_settings_not_overwritten(self):
        path=self.profile/'desk378-board.json'
        for raw in (b'{bad',b'\xff'):
            path.write_bytes(raw)
            with self.assertRaises(ValueError):self.call('get',key='board')
            with self.assertRaises(ValueError):self.call('put',key='board',data={},rev=0)
            self.assertEqual(path.read_bytes(),raw)

    def test_reject_invalid_revision_and_bad_record_shapes(self):
        for revision in (False,0.0,-1,"0",None):
            with self.subTest(rev=revision),self.assertRaises(ValueError):
                self.call('put',key='board',rev=revision,data={})
        path=self.profile/'desk378-board.json'
        records=[
            [],{},dict(data={},rev=False),dict(data={},rev=-1),dict(data=[],rev=1),
            dict(rev=0,data={'x':'a'*(desk.LIMITS['board']+128)})
        ]
        for record in records:
            path.write_text(json.dumps(record),encoding='utf8')
            with self.assertRaises(ValueError):self.call('get',key='board')

    def test_invalid_folder_records_never_indexed(self):
        path=self.profile/'desk378-folders.json'
        key='7'*32
        for record in [
            {'bad':str(self.project)}, {key:'relative'},
            {key:'//server/share/test'}, {key:str(self.project/'..'/'another')},
            {key:123}, {str(i)*32:str(self.project) for i in range(9)},
        ]:
            path.write_text(json.dumps(dict(rev=1,data=record)),encoding='utf8')
            with patch.object(os,'scandir') as scan:
                with self.assertRaises(ValueError):self.call('list')
                scan.assert_not_called()

    def test_revocation_seen_by_second_process(self):
        sample=self.project/'copy.txt'
        sample.write_bytes(b'hello')
        entry=self.grant()['files'][0]
        secondary=desk.Workspace(self.profile)
        secondary.command({'action':'list'})
        self.assertEqual(secondary.command({'action':'read','id':entry['id']}),b'hello')
        self.call('detach',id=entry['folder'])
        with self.assertRaises(ValueError):secondary.command({'action':'read','id':entry['id']})

    def test_picker_wait_ticket_and_duplicate_folder(self):
        stop=threading.Event()
        def choose():
            if stop.wait(5):return str(self.project)
            raise TimeoutError()
        with patch.object(desk,'choose',side_effect=choose):
            ticket=self.call('pick')['ticket']
            try:
                self.assertEqual(self.call('selected',ticket=ticket),{'waiting':True})
                with self.assertRaises(ValueError):self.call('pick')
                with self.assertRaises(ValueError):self.call('selected',ticket='invalid')
            finally:stop.set()
            first=self.finish(ticket)
        self.assertEqual(len(first['folders']),1)
        with self.assertRaises(ValueError):self.call('selected',ticket=ticket)
        self.assertEqual(first,self.grant())

    def test_picker_cancel_error_and_denied_paths(self):
        with patch.object(desk,'choose',return_value=None):
            self.assertEqual(self.finish(self.call('pick')['ticket']),{'cancelled':True})
        with patch.object(desk,'choose',side_effect=PermissionError):
            with self.assertRaises(ValueError):self.finish(self.call('pick')['ticket'])
        source=self.project/'item.txt'
        source.write_text('normal')
        for value in [source,Path(self.root.anchor),self.root/'absent',Path('relative')]:
            with self.assertRaises((ValueError,OSError)):self.grant(value)
        self.assertEqual(self.call('list')['folders'],[])
        for name in ['selected','detach','read','attach']:
            with self.assertRaises(ValueError):self.call(name,id=str(source),path=str(self.project))

    def test_read_then_revoke(self):
        folder=self.project/'Входящие'
        folder.mkdir()
        sample=folder/'Заметки.txt'
        sample.write_bytes(b'abc\xff\x00')
        before=self.grant()
        self.assertEqual(len(before['files']),1)
        entry=before['files'][0]
        self.assertEqual(entry['path'],'Входящие/Заметки.txt')
        self.assertNotIn(str(self.root),json.dumps(before,ensure_ascii=False))
        self.assertEqual(self.call('read',id=entry['id']),sample.read_bytes())
        other=desk.Workspace(self.other)
        with self.assertRaises(ValueError):other.command({'action':'read','id':entry['id']})
        after=self.call('detach',id=entry['folder'])
        self.assertEqual(after,{'folders':[],'files':[]})
        with self.assertRaises(ValueError):self.call('read',id=entry['id'])
        self.assertEqual(sample.read_bytes(),b'abc\xff\x00')
        self.assertEqual(desk.Workspace(self.profile).command({'action':'list'}),after)

    def test_changed_removed_or_oversized_file(self):
        sample=self.project/'test.txt'
        sample.write_bytes(b'first')
        key=self.grant()['files'][0]['id']
        sample.write_bytes(b'changed')
        with self.assertRaises(ValueError):self.call('read',id=key)
        self.call('list')
        with patch.object(desk,'MAX_READ',7):self.assertEqual(self.call('read',id=key),b'changed')
        with patch.object(desk,'MAX_READ',6):
            with self.assertRaises(ValueError):self.call('read',id=key)
        sample.unlink()
        with self.assertRaises((ValueError,OSError)):self.call('read',id=key)
        self.project.rename(self.root/'moved')
        report=self.call('list')
        self.assertEqual(report['files'],[])
        self.assertFalse(report['folders'][0]['available'])
        with self.assertRaises(ValueError):self.call('read',id=key)

    def test_unreadable_folder(self):
        sample=self.project/'test.txt'
        sample.write_bytes(b'body')
        key=self.grant()['files'][0]['id']
        original=Path.open
        def read_denied(path,*args,**kwargs):
            if path==sample:raise PermissionError()
            return original(path,*args,**kwargs)
        with patch.object(Path,'open',read_denied):
            with self.assertRaises((OSError,ValueError)):self.call('read',id=key)
        with patch.object(os,'scandir',side_effect=PermissionError):
            result=self.call('list')
        self.assertTrue(result['folders'][0]['limited'])
        self.assertEqual(result['files'],[])
        with self.assertRaises(ValueError):self.call('read',id=key)

    def test_hidden_deep_and_bounded_results(self):
        for name in ['a','b','c','.hidden']:(self.project/name).write_bytes(b'body')
        deep=self.project
        for i in range(9):
            deep=deep/str(i)
            deep.mkdir()
        (deep/'below').write_bytes(b'deep')
        rows=self.grant()
        self.assertEqual({i['name'] for i in rows['files']},{'a','b','c'})
        self.assertTrue(rows['folders'][0]['limited'])
        with patch.object(desk,'MAX_FILES',2):
            rows=self.call('list')
            self.assertEqual(len(rows['files']),2)
            self.assertTrue(rows['folders'][0]['limited'])

    def test_eight_folders(self):
        for i in range(9):
            item=self.root/f'Folder {i}'
            item.mkdir()
            if i<8:self.assertEqual(len(self.grant(item)['folders']),i+1)
            else:
                with self.assertRaises(ValueError):self.grant(item)
        self.assertEqual(len(self.call('list')['folders']),8)

    def test_links_not_followed(self):
        outside=self.other/'original'
        outside.write_bytes(b'not indexed')
        try:
            (self.project/'shortcut').symlink_to(outside)
            (self.project/'folder').symlink_to(self.other,target_is_directory=True)
            os.link(outside,self.project/'linked')
        except (NotImplementedError,OSError):self.skipTest('links unavailable')
        self.assertEqual(self.grant()['files'],[])
        with self.assertRaises((OSError,ValueError)):self.grant(self.project/'folder')


if __name__=='__main__':unittest.main(verbosity=2)
