"""Protocol tests for the 19 catalog entries. Network calls are replaced with fixtures."""
from pathlib import Path
import sys
import unittest
from unittest.mock import AsyncMock, patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from team11_test import Models
import team11 as team
from net import Problem


class Catalog(unittest.IsolatedAsyncioTestCase):
    setUp=Models.setUp

    async def test_catalog(self):
        self.assertEqual(len(team.registry),19)
        async def rpc(url,body=None,headers=None,**kwargs):
            if url.startswith('http://127.0.0.1:7860/'):
                self.assertEqual(body['override_settings']['sd_model_checkpoint'],'local-image')
                return {'images':['iVBORw0KGgo=']}
            if url.startswith('https:'):
                self.assertIn('FAKE_SECRET',str(headers))
                self.assertNotIn('FAKE_SECRET',str(body))
            else:
                self.assertFalse(headers)
            if 'anthropic.com' in url:
                return {'content':[dict(type='text',text='OK')]}
            if 'yandex.net' in url:
                return dict(result=dict(alternatives=[dict(message={'text':'OK'})]))
            return {'choices':[{'message':{'content':'OK'}}]}
        with (patch.object(team,'rpc',rpc),
              patch.object(team,'discover',AsyncMock(return_value=['local-image','studio-local'])),
              patch.object(team,'base',AsyncMock(return_value='OK')),
              patch.object(team.engines,'ask',AsyncMock(return_value='OK'))):
            for pid,(name,kind,model,url) in team.registry.items():
                online=kind in team.cloud
                mid=model or {'studio':'studio-local','image':'local-image','yandex':'gpt://folder/model'}.get(kind,'mock-model')
                request=team.Order(provider=pid,model=mid,prompt="Тест",credential='FAKE_SECRET' if online else '',online=online)
                job=await team.start(request)
                await team.running[job['id']]
                result=await team.result(job['id'])
                self.assertEqual(result['state'],'done',(pid,result))
                self.assertTrue(result['image'] if kind=='image' else result['text']=='OK')
        self.assertEqual(team.budget()['calls'],11)
        print('19 adapters passed with synthetic responses')

    async def test_discovery(self):
        keys={'credential':'FAKE_SECRET','online':True}
        for pid in team.LIST_PROVIDERS:
            with patch.object(team,'rpc',AsyncMock(return_value=dict(data=[
                {'id':'demo/chat'},{'id':'demo/chat'},{'id':'FAKE_SECRET'},{'id':'<script>'},None]))) as rpc:
                ids=await team.available(team.CatalogRequest(provider=pid,**keys))
                self.assertEqual(ids,dict(models=['demo/chat']))
                url=rpc.call_args.args[0]
                self.assertEqual(url.split('/')[2],team.registry[pid][3].split('/')[2])
                self.assertTrue(url.startswith('https://') and url.endswith('/models'))
                self.assertIn('FAKE_SECRET',str(rpc.call_args.kwargs['headers']))
        with patch.object(team,'rpc',AsyncMock()) as request:
            for pid in ['sd','studio','http://example.org','yandex','perplexity','kimi']:
                with self.assertRaises(Problem):
                    await team.available(team.CatalogRequest(provider=pid,credential='FAKE_SECRET',online=pid!='kimi'))
            request.assert_not_called()
        self.assertEqual(team.budget()['calls'],0)

if __name__=='__main__':
    unittest.main(defaultTest='Catalog')
