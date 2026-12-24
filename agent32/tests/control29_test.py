"""Standalone and web host tests using TLS on loopback and a synthetic secondary phone."""
import base64,os,sys,time,unittest,threading,json
from pathlib import Path
from unittest.mock import patch,MagicMock
sys.path.insert(0,str(Path(__file__).resolve().parent))
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from control28_test import send,allow_test
from control28 import hub,usb,lan,host
from mobile26.errors import HTTPException

class HubTest(unittest.TestCase):
    def setUp(self):
        p=patch.object(lan,'private',allow_test);p.start();self.addCleanup(p.stop)
        self.deck=MagicMock()
        self.deck.summary.return_value=dict(running=True,connected=True,pages=[{'id':'home','title':'Пульт'}])
        self.center=hub.Center(self.deck);self.addCleanup(self.center.close)
        self.link=self.new()
        self.room=self.center.peers[self.link['token']]
        self.server=self.room.receiver
        self.code='007100'
        self.join=dict(token=self.room.invite,op='join',code=self.code,approved=True,name='Android test',scopes=list(hub.SCOPES))
        status,phone=send(self.server,self.join);self.assertEqual(status,200)
        self.phone=phone['token']
    def new(self):return self.center.request(dict(op='new',approved=True,ip='127.0.0.1'))
    def pc(self,op,**kw):
        return self.center.request(dict(token=self.link['token'],op=op,**kw))
    def allow(self,*scopes):
        return self.pc('allow',code=self.code,approved=True,scopes=list(scopes))
    def dev(self,op,expected=200,**kw):
        status,response=send(self.server,dict(token=self.phone,op=op,**kw))
        self.assertEqual(status,expected)
        return response
    def test_token_and_code(self):
        self.assertEqual(send(self.server,self.join)[0],403)
        self.assertEqual(send(self.server,dict(token=self.link['token'],op='status'))[0],403)
        self.assertEqual(self.pc('status')['state'],'ready')
        self.dev('status')
        self.dev('voice',403,text='громче',approved=True)
        for i in range(3):
            with self.assertRaises(HTTPException):self.pc('allow',code='182755',approved=True,scopes=['voice'])
        self.assertFalse(self.room.active)
    def test_separate_permissions(self):
        self.allow('clip')
        self.dev('text',text='Только в этот сеанс')
        b=self.new();other=self.center.peers[b['token']]
        self.assertNotIn('note',self.center.request(dict(op='status',token=b['token'])))
        self.assertEqual(send(other.receiver,dict(token=self.phone,op='status'))[0],403)
        self.assertEqual(self.pc('status')['note']['text'],'Только в этот сеанс')
        self.new();self.new()
        with self.assertRaises(HTTPException):self.new()
        self.allow()
        self.assertFalse(self.room.notes)
        self.dev('text',403,text='Тест')
        self.room.last_pc-=36
        self.assertFalse(self.room.current(self.server))
    def test_transfer_both(self):
        self.allow('file')
        raw=os.urandom(235771)
        for sender,receiver in [(self.pc,self.dev),(self.dev,self.pc)]:
            file=sender('put',name='../../тест.zip',size=len(raw))
            self.assertNotIn('/',file['name'])
            i=file['id']
            self.assertNotIn('incoming',receiver('status'))
            for off in range(0,len(raw),hub.CHUNK):
                sender('chunk',offset=off,id=i,data=base64.b64encode(raw[off:off+hub.CHUNK]).decode())
            self.assertEqual(receiver('status')['incoming'],file)
            back=b''.join(base64.b64decode(receiver('read',id=i,offset=off)['data']) for off in range(0,len(raw),hub.CHUNK))
            self.assertEqual(raw,back)
            receiver('drop',id=i)
        self.dev('put',413,name='x',size=hub.MAX+1)
        self.dev('put',400,name='CON.txt',size=30)
        f=self.dev('put',name='x',size=50)
        self.dev('chunk',409,id=f['id'],offset=1,data='AAAA')
        self.allow()
        self.assertFalse(self.room.files)
    def test_desktop_and_revoke(self):
        self.allow('screen')
        frame=base64.b64encode(b'\xff\xd8\xfftest\xff\xd9').decode()
        self.pc('frame',data=frame)
        self.assertNotIn('frame',self.dev('status'))
        self.assertEqual(self.dev('status',view=True)['frame'],frame)
        self.assertNotIn('frame',self.dev('status',view=True,known=1))
        self.dev('frame',403,data=frame)
        self.allow()
        self.assertNotIn('frame',self.dev('status',view=True))
        with self.assertRaises(HTTPException):self.pc('frame',data=frame)
    def test_commands(self):
        self.allow('voice')
        self.dev('voice',403,text='громче')
        self.dev('voice',approved=True,text='неизвестная команда')
        self.deck.call.assert_not_called()
        self.dev('voice',approved=True,text='АРТЕКС   Громче')
        self.deck.call.assert_called_once_with('volume?op=up',True)
        self.dev('voice',approved=True,text='открой пульт')
        self.deck.handle.assert_called_once_with({'cmd':'goto','id':'home'})
        self.allow()
        self.dev('voice',403,approved=True,text='тише')
    def test_speech_preview_never_executes(self):
        self.allow('voice')
        with patch('desk20.voice23.recognize',return_value={'text':'продолжить'}):
            r=self.dev('voice',approved=True,audio='AAAA')
            self.assertEqual(r['candidate'],'продолжить')
        self.deck.call.assert_not_called()
    @unittest.skipUnless(os.environ.get('MANGO_VOICE_DIR') and os.environ.get('D'),'optional synthetic speech fixture')
    def test_real_vosk(self):
        self.allow('voice')
        folder=Path(os.environ['D'])
        r=self.dev('voice',approved=True,audio=base64.b64encode((folder/'command.pcm').read_bytes()).decode())
        self.assertEqual(r['candidate'],(folder/'command.txt').read_text())
        self.deck.call.assert_not_called()
    def test_usb_filter(self):
        pairs=usb.devices('List of devices attached\nphone123 device model:Test_2 transport_id:1\n192.168.1.9:5555 device\nemulator-1111 device\nabc unauthorized\n--extra device\n')
        self.assertEqual([p['serial'] for p in pairs],['phone123','abc'])
        self.assertFalse(pairs[1]['ready'])
        u=usb.USB()
        with patch.object(u,'scan',return_value=pairs),patch('subprocess.Popen') as spawn:
            for options in [dict(serial='phone123'),dict(serial='abc',approved=True),dict(serial='input',approved=True)]:
                with self.assertRaises(HTTPException):u.request(dict(op='open',**options))
            spawn.assert_not_called()
            u.request(dict(op='open',serial='phone123',approved=True))
            self.assertIn('--no-control',spawn.call_args.args[0])
    def test_permissions_subset(self):
        second=self.new()
        peer=self.center.peers[second['token']]
        result=send(peer.receiver,{**self.join,'token':peer.invite,'scopes':['clip']})
        self.assertEqual(result[0],200)
        d=self.center.request(dict(token=peer.owner,op='allow',approved=True,code=self.code,scopes=['screen','voice','clip']))
        self.assertEqual(d['scopes'],['clip'])
        self.pc('stop')
        self.assertFalse(self.room.active)
        self.assertTrue(peer.active)

if __name__=='__main__':unittest.main()
