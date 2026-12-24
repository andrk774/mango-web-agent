"""No live credentials or outside traffic."""
import unittest
from unittest.mock import AsyncMock
import sys
from pathlib import Path
import json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app, availability12 as av, media12 as m
from net import Problem


class Lookup(unittest.IsolatedAsyncioTestCase):
    def test_urls(self):
        good="https://www.youtube.com/watch?v=AbCDef01234"
        self.assertEqual(m.canonical("youtube",good+'&feature=share'),good)
        self.assertEqual(m.canonical("youtube","https://youtube.com/shorts/AbCDef01234"),good)
        for bad in (good+'b',good.replace('.com','.com.example.org'),
                    good.replace('www.', 'who@www.'),good.replace('watch','redirect'),good+'&token=hidden'):
            self.assertFalse(m.canonical("youtube",bad))
        self.assertFalse(m.canonical("reddit","https://www.reddit.com/user/name"))
        self.assertEqual(m.canonical("reddit","https://www.reddit.com/r/foo/comments/abc456/demo"),
                         "https://www.reddit.com/comments/abc456/")
        self.assertFalse(av.matches('youtube_links',b'{"hits":[{"url":"https://www.google.com/"}]}',b''))
        self.assertFalse(av.matches('picker',b'{"name":"photospicker","version":"v1"}',b''))

    async def test_index_and_web(self):
        client=AsyncMock()
        item=dict(title='a',url='https://www.reddit.com/comments/test42/',created_at='2026-12-10T00:00:00Z')
        client.read.return_value={'body':json.dumps({'hits':[item,item,dict(item,url='https://other.net/')]}).encode()}
        data=await m.lookup(client,m.Search(site='reddit',method='links',query='A & B'))
        self.assertEqual(len(data['items']),1)
        self.assertEqual(client.read.await_args.kwargs['origin_host'],'hn.algolia.com')
        self.assertIn('A+%26+B',client.read.await_args.args[0])
        client.read.return_value={'status':202,'body':b'<html></html>'}
        with self.assertRaises(Problem):
            await m.lookup(client,m.Search(site='youtube',method='web',query='demo'))
        client.read.return_value={'body':b'<a class="result__a" href="https://www.youtube.com/watch?v=AbCDef01234">A</a>'}
        self.assertEqual(len((await m.lookup(client,m.Search(site='youtube',method='web',query='demo')))['items']),1)

    async def test_report_fallback_requires_consent(self):
        from recent6 import report,Topic
        net=AsyncMock()
        net.read.side_effect=Problem("HTTP 403")
        hit=dict(title='Mango',url='https://www.reddit.com/comments/test42/',created_at='2026-12-10T00:00:00Z')
        net.reader.read.return_value={'body':json.dumps({'hits':[hit]}).encode()}
        query=Topic(topic='Mango',sources=['reddit'])
        self.assertEqual((await report(net,query,1797033600))['total'],0)
        net.reader.read.assert_not_called()
        query.alternate=True
        result=await report(net,query,1797033600)
        self.assertEqual(result['total'],1)
        self.assertEqual(result['sections'][0]['directError'],'HTTP 403')
        self.assertIn("Hacker News",result['sections'][0]['name'])
        net.read.side_effect=Problem("Сетевой прокси (HTTP 403)")
        self.assertEqual((await report(net,query,1797033600))['total'],0)
        net.reader.read.assert_awaited_once()

    async def test_sky(self):
        client=AsyncMock()
        with self.assertRaises(Problem):
            await m.lookup(client,m.Search(site='bluesky',method='feed',query='https://example.com'))
        client.read.assert_not_awaited()
        client.read.return_value={'body':b'{"actors":[{"handle":"a.test"},{"handle":"foo/bad"}]}'}
        self.assertEqual(len((await m.lookup(client,m.Search(site='bluesky',method='actors',query='demo')))['items']),1)
        client.read.return_value={'body':json.dumps({'feed':[{'post':{'record':{'text':'Sample','createdAt':'2026-10-12'},
            'author':{'handle':'a.bsky.social'},'uri':'at://did:plc:example/app.bsky.feed.post/abcdef'}}]}).encode()}
        data=await m.lookup(client,m.Search(site='bluesky',method='feed',query='@a.bsky.social'))
        self.assertEqual(data['items'][0]['url'],'https://bsky.app/profile/a.bsky.social/post/abcdef')
        self.assertEqual(client.read.await_args.kwargs['origin_host'],'public.api.bsky.app')


if __name__=='__main__':
    unittest.main()
