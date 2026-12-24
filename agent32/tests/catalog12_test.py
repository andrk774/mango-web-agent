"""Protocol tests for the 20 catalog entries. Network calls are replaced with fixtures."""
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

    async def test_local_diagnostics(self):
        async def local(url, **kw):
            self.assertTrue(url.startswith('http://127.0.0.1:'))
            if '7860' in url:
                return []
            return {'data':[{'id':'local-qwen'}]}
        with patch.object(team.engines, 'models', AsyncMock(side_effect=OSError('offline'))), \
             patch.object(team, 'rpc', local):
            result=await team.status()
            self.assertEqual(result['found'], {'ollama':[], 'studio':['local-qwen'], 'image':[]})
            self.assertEqual(result['engineStatus'], {'ollama':'unavailable','studio':'ready','image':'empty'})
        with patch.object(team, 'rpc', AsyncMock(return_value={'data':'invalid'})):
            self.assertEqual((await team.engine_status('studio'))[0],'invalid')
            self.assertEqual(await team.discover('image'),[])
        self.assertEqual(team.budget()['calls'],0)

    async def test_catalog(self):
        self.assertEqual(len(team.registry),20)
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
        self.assertEqual(team.budget()['calls'],12)
        print('20 adapters passed with synthetic responses')

    async def test_mozg(self):
        auth=dict(provider='mozg',credential='FAKE_SECRET',online=True)
        expected={'Authorization':'Bearer FAKE_SECRET'}
        model='mori/black-maximum'
        with patch.object(team,'rpc',AsyncMock(return_value={'data':[{'id':model}]})) as rpc:
            ids=await team.available(team.CatalogRequest(**auth))
            self.assertEqual(ids,{'models':[model]})
            rpc.assert_awaited_once_with('https://api.mozg.world/v1/models',headers=expected,timeout=12)
        response={'choices':[{'message':{'content':'Ответ FAKE_SECRET'}}],'usage':{'total_tokens':42}}
        with patch.object(team,'rpc',AsyncMock(return_value=response)) as rpc:
            for mid in ['FAKE_SECRET','mori_sk_fixture',model]:
                with self.assertRaises(Problem):
                    await team.start(team.Order(**dict(auth,online=mid!=model),model=mid,prompt='Тест'))
            rpc.assert_not_called()
            job=await team.start(team.Order(**auth,model=model,prompt='Тест',limit=256))
            await team.running[job['id']]
            result=await team.result(job['id'])
            self.assertEqual(result['text'],'Ответ [скрыто]')
            self.assertEqual(result['tokens'],42)
            url,body,headers=rpc.call_args.args
            self.assertEqual(url,'https://api.mozg.world/v1/chat/completions')
            self.assertEqual(headers,expected)
            self.assertEqual((body['model'],body['max_tokens']),(model,256))
            self.assertNotIn('FAKE_SECRET',str(body))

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
