from pathlib import Path
import sys,os,unittest,time,tempfile,threading,base64,json,hashlib,http.client,subprocess,shutil
from unittest.mock import patch
root=Path.cwd()
sys.path.insert(0,str(root/'app'))
import factory37,torrent37
from server import Workshop,Project,dump,serve
class Cases(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.dir=Path(tmp.name).resolve()
        env=patch.dict(os.environ,{'MANGO36_HOME':str(self.dir/'user'),'MANGO_DEVICE_ONLY':'0'})
        env.start();self.addCleanup(env.stop)
        project=self.dir/'work';project.mkdir()
        self.app=Workshop(Project(project));self.addCleanup(self.app.sync.stop,True)
        self.team=dict(name='Пример',agents=[dict(role='Шаг',skill='unique')])
        self.ctx={}
        v=self.hub('init');self.ctx=dict(user=v['user'],epoch=v['epoch'])
        self.session=self.tor('init')['session']
    def hub(self,op,**d):
        return self.app.dispatch(self.app.key,'hub',dump(dict(op=op,**self.ctx,**d)))
    def tor(self,op,**d):
        return self.app.dispatch(self.app.key,'torrent',dump(dict(op=op,session=getattr(self,'session',''),**d)))
    def test_teams(self):
        a=self.hub('factorySave',team=self.team)['teams'][0]
        self.assertRaises(ValueError,self.hub,'factorySave',team=self.team)
        self.assertRaises(ValueError,self.hub,'factorySave',team=self.team,id=a['id'],rev='old')
        self.team['name']='Вторая'
        b=self.hub('factorySave',team=self.team,id=a['id'],rev=a['rev'])['teams'][0]
        self.assertNotEqual(a['rev'],b['rev'])
        self.assertRaises(ValueError,self.hub,'factoryDelete',id=b['id'],rev=b['rev'])
        self.assertFalse(self.hub('factoryDelete',id=b['id'],rev=b['rev'],approved=True)['teams'])
    def test_queue(self):
        for n in (1,6):
            team=dict(name='Поиск',agents=[dict(role='Ответ',skill='unique',previous=True)]*n)
            key=self.hub('factoryRun',team=team,query='Локально',body='текст\nтекст\n<private>нет</private>',keep=True)['id']
            worker=self.app.hub37.worker
            if worker:worker.join(5)
            j=self.hub('state')['jobs'][0]
            self.assertEqual(j['status'],'готово')
            self.assertEqual(len(j['steps']),n)
            self.assertEqual(j['steps'][-1]['answer'],'текст\n[скрыто]')
            self.assertNotIn('нет',str(self.hub('rerun',id=key)))
            self.assertIn('текст',self.hub('memory')[0]['value'])
    def test_reject(self):
        for agents in ([],[dict(role='R',skill='unique')]*7,[dict(role='R',skill='shell')],[dict(role='R',model='missing.gguf',instruction='x')]):
            self.assertRaises(ValueError,self.hub,'factoryRun',team=dict(name='X',agents=agents),query='ok',body='x')
        self.assertRaises(ValueError,self.hub,'add',roles=[-1],query='X',kind='doc')
    def test_skills(self):
        for skill in factory37.RULES:self.assertTrue(factory37.local(dict(skill=skill),'Форма','- Собери\n# Форма\nhttps://github.com/example'))
        self.assertIn('Ошибка',factory37.local(dict(skill='json'),'','{"k":}'))
    def test_profiles(self):
        self.hub('factorySave',team=self.team)
        self.tor('submit',magnet='magnet:?xt=urn:btih:'+'1'*40)
        self.app.sync.command(dict(op='register',name='Test',password=os.urandom(20).hex(),create=True))
        self.assertRaises(ValueError,self.hub,'factoryList')
        self.assertRaises(ValueError,self.tor,'state')
        v=self.hub('init');self.ctx=dict(user=v['user'],epoch=v['epoch'])
        self.assertFalse(self.hub('factoryList')['teams'])
        self.assertFalse(self.tor('init')['rows'])
    def test_offline(self):
        self.app.offline=True;self.app.lan=True
        self.assertRaises(ValueError,self.tor,'enable',ip='192.168.2.3',port=0,confirm=True,public=True)
        self.assertFalse(self.tor('state')['online'])
        self.app.roles['guest']=('edit',time.monotonic()+10)
        self.assertRaises(ValueError,self.app.dispatch,'guest','torrent',dump(dict(op='init')))
    def test_gate(self):
        call=lambda **d:torrent37.gate(self.app,d)
        ticket=self.tor('grant')['code'];key=call(op='pair',token=ticket)['token']
        self.assertRaises(ValueError,call,op='pair',token=ticket)
        self.assertRaises(ValueError,call,op='enable',token=key)
        self.assertRaises(ValueError,call,op='resume',id='x',approve=True,token=key)
        self.assertFalse(call(op='state',token=key)['online'])
        self.tor('revoke');self.assertRaises(ValueError,call,op='state',token=key)
    def test_panel(self):
        srv=serve(self.app);threading.Thread(target=srv.serve_forever,daemon=True).start()
        self.addCleanup(srv.server_close);self.addCleanup(srv.shutdown)
        proc=subprocess.Popen([sys.executable,'-I','-B','app/agent_panel.py','--no-browser'],stdout=subprocess.PIPE)
        try:
            url=proc.stdout.readline().decode().strip()
            host=url.split('/')[2];connection=http.client.HTTPConnection(host,timeout=10)
            connection.request('GET','/agent/torrent/torrent.html')
            self.assertIn(b'Mango Torrent',connection.getresponse().read())
            payload=dump(dict(port=srv.server_port,op='pair',token=self.tor('grant')['code']))
            for expect in (403,200,400):
                origin='http://'+host if expect!=403 else 'null'
                connection.request('POST','/agent/api/torrent',payload,{'Origin':origin,'X-Mango':'1'})
                resp=connection.getresponse();resp.read();self.assertEqual(resp.status,expect)
            connection.close()
        finally:proc.terminate();proc.wait(timeout=10);proc.stdout.close()
    def test_abort(self):
        t=self.tor('begin',name='тест.txt',size=3)['upload']
        self.tor('chunk',offset=0,body='AQID',upload=t)
        self.tor('abort',upload=t)
        self.assertFalse(list(self.app.torrent37.root.glob('*.part')))
        self.assertRaises(ValueError,self.tor,'begin',name='../test',size=3)
        self.assertFalse(list(self.app.torrent37.root.glob('*.part')))
    def test_private_copy(self):
        raw=os.urandom(820000)
        up=self.tor('begin',name='data.txt',size=len(raw))['upload']
        self.tor('chunk',offset=0,body=base64.b64encode(raw).decode(),upload=up)
        k=self.tor('finish',upload=up)['id']
        self.assertFalse(self.tor('state')['online'])
        buf=self.tor('read',id=k,index=0,offset=380005)
        self.assertEqual(raw[380005:],base64.b64decode(buf['body']))
        (self.app.torrent37.folder(k)/'data.txt').write_bytes(b'X'*len(raw))
        self.assertRaises(ValueError,self.tor,'read',id=k,index=0,offset=0)
    def test_multifile(self):
        lt=torrent37.library()
        info={b'name':b'example',b'piece length':16384,b'pieces':hashlib.sha1(b'0123').digest(),b'files':[{b'path':[b'a'],b'length':1},{b'path':[b'b'],b'length':3}]}
        def meta():return base64.b64encode(lt.bencode({b'info':info,b'announce':b'https://example.invalid/'})).decode()
        k=self.tor('submit',body=meta())['id']
        self.assertNotIn(b'announce',base64.b64decode(self.tor('share',id=k)['body']))
        self.tor('select',id=k,selected=[1])
        self.assertEqual([f['selected'] for f in self.tor('files',id=k)['files']],[False,True])
        info[b'files'][0][b'path']=[b'..',b'bad']
        self.assertRaises(ValueError,self.tor,'submit',body=meta())
    def test_schedule(self):
        e=self.app.torrent37
        self.tor('settings',begin=22,end=5,down=80,up=0,slots=3)
        for hour,expected in [(22,True),(0,True),(4,True),(5,False),(14,False)]:
            with patch('torrent37.time.localtime') as p:p.return_value.tm_hour=hour;self.assertEqual(expected,e.allowed())
        self.assertRaises(ValueError,self.tor,'settings',up=5,down=-1,slots=3,begin=1,end=1)
        ids=[self.tor('submit',magnet='magnet:?xt=urn:btih:'+i*40)['id'] for i in ('1','2')]
        self.tor('first',id=ids[1]);self.assertEqual(self.tor('state')['rows'][0]['id'],ids[1])
if __name__=='__main__':unittest.main(verbosity=2)
