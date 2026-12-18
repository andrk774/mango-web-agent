"""Offline adapters and queue lifecycle. No external API calls."""
import asyncio,sys,unittest,tempfile,os
from pathlib import Path
from unittest.mock import patch, AsyncMock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app
import team11 as team
from net import Problem

class Models(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        old=app.DB
        self.addCleanup(setattr,app,'DB',old)
        app.DB=Path(self.temp.name)/'fake.sqlite'
        app.init_db()
        self.addCleanup(app.db.close)
        self.kimi=team.Order(provider='kimi',prompt='Привет',model='kimi-k2.5',online=True,credential='FAKE_SECRET')
        self.permit=patch.object(team.brain10,'permit')
        self.permit.start()
        self.addCleanup(self.permit.stop)
        team.jobs.clear()
    async def test_remote(self):
        self.assertNotIn('FAKE_SECRET',str(self.kimi))
        with patch.object(team,'rpc',new=AsyncMock(return_value={'choices':[{'message':{'content':'ответ FAKE_SECRET'}}],'usage':{'total_tokens':17}})) as fn:
            job=await team.start(self.kimi)
            await team.running[job['id']]
        self.assertEqual(fn.call_args.args[0],'https://api.moonshot.ai/v1/chat/completions')
        self.assertNotIn('FAKE_SECRET',str(fn.call_args.args[1]))
        self.assertEqual(fn.call_args.args[1]['thinking']['type'],'disabled')
        self.assertEqual(fn.call_args.args[2]['Authorization'],'Bearer FAKE_SECRET')
        self.assertNotIn('FAKE_SECRET',str(await team.result(job['id'])))
        self.assertEqual(team.budget()['calls'],1)
        self.assertEqual(team.budget()['tokens'],17)
        self.assertNotIn('FAKE_SECRET',str(app.listing('usage11')))
    async def test_refusal(self):
        with self.assertRaises(Problem):
            await team.start(self.kimi.model_copy(update={'structured':True}))
        self.assertEqual(team.budget()['calls'],0)
        with patch.dict(os.environ,{'MANGO_TEAM_DAILY_CALLS':'0'}):
            with self.assertRaisesRegex(Problem,'лимит'):await team.start(self.kimi)
        for update in [{'online':False},{'provider':'qwen'},{'provider':'other'}]:
            with self.assertRaises(Problem):await team.start(self.kimi.model_copy(update=update))
        self.assertEqual(team.budget()['calls'],0)
    async def test_structured_local(self):
        with patch.object(app.ai,'ask',AsyncMock(return_value='{"count":0}')) as ask:
            result=await team.generate(team.Order(provider='qwen',prompt='JSON',structured=True))
            self.assertEqual(result['text'],'{"count":0}')
            self.assertTrue(ask.await_args.kwargs['structured'])
            self.assertEqual(await app.ai.fields(['count'],'Количество 0'),{'count':'0'})
        self.assertEqual(team.budget()['calls'],0)

    async def test_cancel(self):
        job=await team.start(team.Order(provider='qwen',prompt='тест'))
        key=job['id']
        await team.stop(key)
        await team.close()
        self.assertFalse(team.running)
        self.assertEqual((await team.result(key))['state'],'error')
    async def test_formats(self):
        body,h=team.build(self.kimi,'anthropic')
        self.assertIn('system',body)
        self.assertEqual(list(h)[0],'x-api-key')
        self.assertEqual(team.decode('anthropic',dict(content=[dict(type='text',text='OK')],usage={'input_tokens':8,'output_tokens':2})),('OK',10))
        body,h=team.build(self.kimi,'yandex')
        self.assertIn('modelUri',body)
        self.assertTrue(h['Authorization'].startswith('Api-Key '))
        self.assertEqual(team.decode('yandex',dict(result=dict(alternatives=[dict(message={'text':'Ответ'})],usage={'totalTokens':'5'}))),('Ответ',5))

if __name__=='__main__':unittest.main()
