"""Provider requests are mocked, including writes and OAuth. No real accounts."""
import base64
import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app, browser, connections93 as mod

TAB = 'a'*64
KEY = 'example-testing-local-only'
TG = '123456:offline_bot_credential_for_tests'
REDIRECT = 'https://example.org/agent/google-return.html'


class Connections(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        app.DB = Path(cls.tmp.name)/'empty.sqlite'
        cls.client = TestClient(app.app).__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None,None,None)
        cls.tmp.cleanup()

    def setUp(self):
        mod.tabs.clear()
        transport = patch('connections93.remote',new_callable=AsyncMock)
        self.http = transport.start()
        self.addCleanup(transport.stop)
        env = patch.dict(os.environ, MANGO_GOOGLE_CLIENT_ID='',MANGO_GOOGLE_CLIENT_SECRET='',MANGO_CLOUD_BACKUP='0',MANGO_GOOGLE_MEDIA_FILE='')
        env.start()
        self.addCleanup(env.stop)

    def post(self, op, status=200, tab=TAB, **payload):
        r = self.client.post('/agent/api/integrations/connect/'+op,headers={'X-Mango':'1'},
                             json=dict(tab=tab,**payload))
        self.assertEqual(r.status_code,status,r.text[:220])
        for v in [KEY,TG,TAB]:
            self.assertNotIn(v,r.text)
        return r.json()

    def account(self,k='google',scopes=None):
        tab=mod.tabs.setdefault(TAB,mod.Tab())
        a=mod.Account(KEY,'Test',time.monotonic()+500,scopes=list(mod.SCOPES) if scopes is None else scopes)
        tab.accounts[k]=a
        return a

    def test_bot(self):
        self.http.side_effect=[dict(id=5,username='x',is_bot=True),dict(id=75,type='private'),dict(message_id=44)]
        a=self.post('connect',service='telegram',token=TG,chat='75')
        self.assertIn('@x',a['accounts']['telegram']['label'])
        self.assertFalse(self.post('status',tab='b'*64)['accounts'])
        self.post('preview',400,kind='telegram',text='🍋'*2050)
        p=self.post('preview',kind='telegram',text='My draft')
        self.assertEqual(self.http.await_count,2)
        args=dict(ticket=p['ticket'],approved=True)
        self.post('send',400,**args,destination='99')
        self.post('send',400,**args,tab='b'*64)
        self.post('send',400,ticket=p['ticket'],approved=False)
        self.post('send',**args)
        self.post('send',400,**args)
        sent=self.http.await_args.kwargs['json']
        self.assertEqual((sent['chat_id'],sent['text']),('75','My draft'))
        self.assertEqual(self.http.await_count,3)

    def test_bot_rules(self):
        c=mod.Account(TG,'x',time.monotonic()+60,chat='75',alias='5')
        msg={'chat':{'id':75,'type':'private'},'from':{'id':75},'text':'/status','date':time.time()}
        with patch('app.listing',return_value=[]):
            self.assertIn('Mango',mod.bot_reply(c,msg,0))
            self.assertFalse(mod.bot_reply(c,dict(msg,**{'from':{'id':40}}),0))
            self.assertFalse(mod.bot_reply(c,dict(msg,forward_origin={'type':'user'}),0))
            self.assertFalse(mod.bot_reply(c,msg,time.time()+5))
            self.assertFalse(mod.bot_reply(c,dict(msg,text='/send private'),0))
        mod.tabs[TAB]=mod.Tab(accounts={'telegram':c})
        self.http.return_value={'url':'https://example.org'}
        self.post('listen',400,enabled=True,approved=True)
        self.assertFalse(c.listener)
        self.http.return_value={'url':''}
        self.assertTrue(self.post('listen',enabled=True,approved=True)['accounts']['telegram']['listening'])
        self.assertFalse(self.post('listen',enabled=False)['accounts']['telegram']['listening'])

    def test_session(self):
        c=self.account('github')
        ticket=self.post('preview',kind='issue',text='a',repo='abc/demo')['ticket']
        self.post('disconnect',service='github')
        self.account('github')
        self.post('send',400,ticket=ticket,approved=True)
        p=self.post('preview',kind='issue',text='b',repo='abc/demo')
        with patch('connections93.time.monotonic',return_value=time.monotonic()+121):
            mod.sweep()
        self.post('send',400,ticket=p['ticket'],approved=True)
        mod.tabs[TAB].accounts['github'].until=0
        self.assertFalse(self.post('status')['accounts'])
        self.http.assert_not_called()

    def test_google(self):
        self.post('oauth',400,redirect="http://example.org/agent/google-return.html",scopes=['drive'])
        d=self.post('oauth',client='fixture.apps.googleusercontent.com',secret=KEY,redirect=REDIRECT,scopes=['gmail','photos'])
        args=parse_qs(urlsplit(d['url']).query)
        self.assertEqual(args['code_challenge_method'],['S256'])
        self.assertNotIn('drive',args['scope'][0])
        state=args['state'][0]
        self.post('return',400,code='one',state='invalid')
        self.post('return',400,tab='c'*64,code='one',state=state)
        self.http.side_effect=[dict(scope=mod.GOOGLE+'gmail.send',access_token=KEY,expires_in=3600),
                               dict(email_verified=True,email='test@example.org')]
        a=self.post('return',code='one',state=state)
        self.assertEqual(a['accounts']['google']['scopes'],['gmail'])
        self.post('return',400,code='one',state=state)
        self.post('photos',400,view='select')
        self.post('read',400,view='calendar')
        self.assertEqual(self.http.await_count,2)

    def test_media_client(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ,MANGO_GOOGLE_MEDIA_FILE=folder+'/google.json'):
            f=Path(folder)/'google.json'
            client="demo-client.apps.googleusercontent.com"
            fixture=dict(client_id=client,client_secret=KEY,redirect_uris=[REDIRECT])
            f.write_text(json.dumps(dict(web=fixture)))
            f.chmod(0o644)
            self.assertFalse(self.post('status')['oauthConfigured'])
            f.chmod(0o600)
            result=self.post('status')
            self.assertTrue(result['oauthConfigured'])
            self.assertEqual(result['mediaRedirect'],REDIRECT)
            self.assertNotIn(client,str(result))
            self.post('oauth',400,redirect=REDIRECT.replace('example.org','example.com'),scopes=['photos'])
            self.post('oauth',400,redirect=REDIRECT,scopes=['gmail','photos'])
            self.post('oauth',400,redirect=REDIRECT,client=client,secret=KEY,scopes=['gmail'])
            def start():
                r=self.post('oauth',redirect=REDIRECT,scopes=['photos','youtube'])
                q=parse_qs(urlsplit(r['url']).query)
                self.assertEqual(q['client_id'],[client])
                self.assertEqual(q['scope'][0].split(),['openid','email',mod.GOOGLE+mod.SCOPES['photos'],mod.GOOGLE+mod.SCOPES['youtube']])
                return q['state'][0]
            denied=start()
            self.post('return',400,error=True,state=denied)
            self.post('return',400,state=denied,code='invalid')
            expired=start()
            mod.tabs[TAB].oauth['until']=0
            self.post('return',400,state=expired,code='expired')
            self.assertEqual(self.http.await_count,0)
            state=start()
            self.http.side_effect=[dict(scope=mod.GOOGLE+mod.SCOPES['photos']+' '+mod.GOOGLE+mod.SCOPES['youtube'],access_token=KEY,expires_in=3600),
                                   dict(email_verified=True,email='test@example.org')]
            a=self.post('return',code='one',state=state)
            self.assertEqual(a['accounts']['google']['scopes'],['photos','youtube'])
            self.assertEqual(self.http.await_args_list[0].kwargs['data']['client_secret'],KEY)
            self.post('return',400,state=state,code='one')

    def test_github(self):
        self.post('read',400,view='commits',repo='../x')
        self.post('preview',400,kind='issue',text='Test',repo='abc/test')
        self.http.side_effect=[[dict(number=1,title='test',user={}),dict(number=2,pull_request={})],
                               {'login':'tester'},{'number':7}]
        r=self.post('read',view='issues',repo='https://github.com/abc/test/')
        self.assertEqual(len(r['rows']),1)
        self.post('connect',service='github',token=KEY)
        ticket=self.post('preview',kind='issue',title='My bug',text='Test',repo='abc/test')['ticket']
        result=self.post('send',ticket=ticket,approved=True)
        self.assertEqual(result['url'],'https://github.com/abc/test/issues/7')
        self.assertEqual(self.http.await_args.args[0],'https://api.github.com/repos/abc/test/issues')

    def test_google_write(self):
        self.account()
        self.http.side_effect=[{'id':'x'},{'id':'y'},{'id':'z'},{'updates':{'updatedRows':2}}]
        self.post('preview',400,kind='gmail',text='x',email='two@example.org\nBcc: other@example.org')
        for kind in ['drive','docs','gmail','sheets']:
            p=self.post('preview',kind=kind,text='a\tb\nx\t=2+2',title='Monthly',email='to@example.com',
                        sheet='https://docs.google.com/spreadsheets/d/123456789abcd/edit',page="O'Brien")
            self.post('send',ticket=p['ticket'],approved=True)
            call=self.http.await_args
            if kind=='gmail':
                self.assertIn(b'To: to@example.com',base64.urlsafe_b64decode(call.kwargs['json']['raw']))
            if kind=='sheets':
                self.assertEqual(call.kwargs['params']['valueInputOption'],'RAW')
                self.assertEqual(call.kwargs['json']['values'],[['a','b'],['x','=2+2']])
                self.assertIn('%27O%27%27Brien%27%21A1',call.args[0])
        self.assertEqual(self.http.await_count,4)

    def test_google_read(self):
        self.account()
        self.http.side_effect=[{'files':[dict(name='Mango',id='a',modifiedTime='d',mimeType='text/plain')]},
            {'items':[{'start':{'date':'2026-01-01'},'end':{'date':'2026-01-02'}}]},
            {'range':'Sheet!A1:J20','values':[['A',2]]}]
        for view in ['drive','calendar','sheets']:
            self.assertEqual(len(self.post('read',view=view,sheet='123456789abcd')['rows']),1)
        self.account(scopes=['catalog'])
        self.post('preview',400,kind='drive',text='abc')

    def test_youtube(self):
        self.account(scopes=['photos'])
        self.post('read',400,view='liked')
        self.account(scopes=['youtube'])
        for view in ['subscriptions','liked','playlists']:
            self.http.return_value={'items':[{'id':'abc_123','snippet':{'title':'Mango','resourceId':{'channelId':'channel1'}}}],'nextPageToken':'next'}
            result=self.post('read',view=view,page='second')
            self.assertEqual(result['page'],'next')
            self.assertTrue(result['rows'][0]['url'].startswith('https://www.youtube.com/'))
            p=self.http.await_args.kwargs['params']
            self.assertEqual(p['pageToken'],'second')
            self.assertEqual(p.get('myRating') if view=='liked' else p.get('mine'),'like' if view=='liked' else 'true')

    def test_picker(self):
        self.account()
        self.http.side_effect=[{'id':'sid','pickerUri':'https://photospicker.google.com/picker'},
            {'mediaItemsSet':False},{'mediaItemsSet':True},
            {'mediaItems':[{'type':'PHOTO','mediaFile':{'baseUrl':'https://lh3.googleusercontent.com/example'}}],'nextPageToken':'2'},
            {'mediaItems':[{'type':'PHOTO','mediaFile':{'baseUrl':'https://example.org'}}]},'data:image/jpeg;base64,AAAA']
        self.post('photos',view='select')
        self.post('photos',400,view='list')
        result=self.post('photos',view='list')
        self.assertNotIn('googleusercontent.com',str(result))
        self.assertNotIn('imageKey',result['rows'][1])
        self.post('photos',400,view='image',key='external')
        self.post('photos',view='image',key=result['rows'][0]['imageKey'])
        self.assertEqual(self.http.await_args.args[0],'https://lh3.googleusercontent.com/example=w640-h640')

    def test_youtube_home(self):
        self.post('media-search',400,site='reddit',query='')
        self.account(scopes=['youtube'])
        self.http.return_value={'items':[{'id':'AbCDef01234','snippet':{'title':'A &amp; B'}},
                                         {'id':'bad','snippet':{}}], 'nextPageToken':'abc=='}
        data=self.post('media-search',site='youtube',query='')
        self.assertEqual([r['title'] for r in data['items']],['A & B'])
        self.assertEqual(data['nextPage'],'abc==')
        self.assertEqual(self.http.await_args.args[0],'https://www.googleapis.com/youtube/v3/videos')
        self.assertEqual(self.http.await_args.kwargs['params'],dict(chart='mostPopular',part='snippet',maxResults=12))
        self.post('media-search',site='youtube',query='topic',page='abc==')
        self.assertEqual(self.http.await_args.kwargs['params']['pageToken'],'abc==')
        self.post('media-search',400,site='youtube',query='topic',page='bad&x=0')
        self.assertEqual(self.http.await_count,2)

    def test_media_services(self):
        self.post('media-search',400,site='youtube',query='topic')
        self.account(scopes=['photos'])
        self.post('media-search',400,site='youtube',query='topic')
        self.post('media-search',400,site='reddit',query='topic',token=KEY)
        self.http.assert_not_called()
        self.account(scopes=['youtube'])
        self.http.return_value={'items':[{'id':{'videoId':'AbCDef01234'},'snippet':{'title':'Title'}}]}
        data=self.post('media-search',site='youtube',query='topic')
        self.assertEqual(data['items'][0]['url'],'https://www.youtube.com/watch?v=AbCDef01234')
        self.assertEqual(self.http.call_args.args[0],'https://www.googleapis.com/youtube/v3/search')
        self.http.return_value={'data':{'children':[{'kind':'t3','data':{'id':'test23','title':'Example'}}]}}
        data=self.post('media-search',site='reddit',query='topic',token=KEY,approved=True)
        self.assertEqual(data['items'][0]['title'],'Example')
        self.assertEqual(self.http.call_args.args,('https://oauth.reddit.com/search',KEY))
        self.assertNotIn(KEY,str(self.http.call_args.kwargs))

    def test_picker_wait(self):
        self.account(scopes=['photos'])
        self.http.side_effect=[
            {'id':'sid','pickerUri':'https://photospicker.google.com/start',
                'pollingConfig':{'pollInterval':'8.2s','timeoutIn':'90s'}},
            {'mediaItemsSet':False},{'mediaItemsSet':True},{'mediaItems':[]},
            {'id':'sid','pickerUri':'https://photospicker.google.com.example/start'}]
        session=self.post('photos',view='select')
        self.assertEqual((session['interval'],session['timeout']),(8.2,90))
        self.assertTrue(self.post('photos',view='pending')['waiting'])
        self.assertEqual(self.post('photos',view='pending')['rows'],[])
        self.post('photos',400,view='select')

    def test_errors(self):
        self.post('connect',400,token=KEY,service='telegram',chat='wrong')
        self.post('connect',400,token=KEY,service='google')
        self.post('connect',400,token=[KEY],service='github')
        self.post('read',400,tab=KEY,view='repos')
        self.http.assert_not_called()
        with self.assertRaises(mod.Problem):
            browser.verify_content(dict(text='#\nThis page is blocked\nYour organization doesn’t allow you to view this site'))
        browser.verify_content(dict(text='Article about This page is blocked'))

if __name__=='__main__':
    unittest.main()
