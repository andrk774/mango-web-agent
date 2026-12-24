"""Only local fixtures — no account data, no live Telegram or external model."""
import sys
from pathlib import Path
import unittest, time
from unittest.mock import AsyncMock, Mock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import knowledge11_test as fixture
import app, knowledge11, personal93, shelf95
from fastapi import HTTPException

class Background(unittest.IsolatedAsyncioTestCase):
    setUp = fixture.Knowledge.setUp
    tearDown = fixture.Knowledge.tearDown
    study = fixture.Knowledge.study

    async def start(self):
        s = await self.study()
        self.client = personal93.PrivateBrowser(Path(self.tmp.name))
        self.viewer = personal93.Viewer(None, Mock(is_closed=Mock(return_value=False)))
        self.viewer.study = s
        self.client.live["demo"] = self.viewer
        s.read = AsyncMock(return_value={"peer":s.peer})
        await s.perform(None,"studyBackground",dict(ticket=s.ticket, consent=True, enable=True))
        return s

    async def test_detached_refresh(self):
        s=await self.start()
        start=s.background_end
        s.touched=time.monotonic()-600
        s.read=AsyncMock(side_effect=[dict(edge=True,newest=True),fixture.batch([
            fixture.ROWS[-1],fixture.post(6,"Проект https://github.com/Example/Window")])])
        await self.client.background_step()
        await self.client.background_step()
        await s.task
        await self.client.background_step()
        self.assertEqual(s.read.await_count,2)
        self.assertEqual(s.watch["new"],1)
        self.assertIn("window",str(app.payload("shelf",s.knowledge["id"])))
        self.assertEqual(start,s.background_end)
        self.assertEqual(s.read.call_args.args[1],s.peer)
        self.assertEqual(s.read.call_args.kwargs["title"],s.title)
        s.background_end=time.monotonic()-1
        await self.client.background_step()
        self.assertIsNone(self.viewer.study)
        self.assertFalse(s.posts)

    async def test_signed_reattach_and_revoke(self):
        s=await self.start()
        old,view=s.ticket,self.viewer.view
        with patch.object(self.client,'verify',return_value=('demo','open',{})):
            out=await self.client.handle({})
        self.assertNotEqual(old,out["background"]["ticket"])
        self.assertNotEqual(view,out['view'])
        with self.assertRaises(HTTPException):
            await self.viewer.study_action('studyStatus',dict(ticket=old),None)
        await s.perform(None,'studyWatch',dict(ticket=s.ticket,enable=False))
        self.assertFalse(s.background())
        await self.client.background_step()
        s.read.assert_awaited_once()

    async def test_permits(self):
        s=await self.study(False)
        for consent in (False,True):
            with self.assertRaises(HTTPException):
                await s.perform(None,"studyBackground",dict(ticket=s.ticket,consent=consent,enable=True))
        self.assertFalse(s.background())
        self.assertFalse(app.listing('shelf'))

    async def test_rights_and_trash(self):
        s=await self.start()
        s.read=AsyncMock(side_effect=HTTPException(409,'scope'))
        await self.client.background_step()
        self.assertFalse(s.background())
        self.assertFalse(s.watch['active'])
        s=await self.start()
        card=app.get("shelf",s.knowledge["id"])
        app.save("shelf",dict(card,trashed=True))
        await self.client.background_step()
        self.assertFalse(s.watch['active'])
        s.read.assert_awaited_once()

    async def test_channel_skill_scope(self):
        import brain10
        from net import Problem
        s=await self.study()
        card=app.get('shelf',s.knowledge['id'])
        scope=dict(compareChannels=True,question='Что изменилось?',web='',sources=[])
        self.assertEqual(await brain10.sources(scope),[])
        scope['sources']=['shelf']
        with self.assertRaises(HTTPException):
            await brain10.sources(scope)
        with patch.object(brain10,'rules',return_value=dict(shelf=True)):
            refs=await brain10.sources(scope)
            self.assertIn('Обзор датчиков',refs[0]['excerpt'])
            self.assertNotIn('PRIVATE_TEXT',str(refs))
            app.save('shelf',dict(card,trashed=True))
            with self.assertRaises(Problem):
                await brain10.sources(scope)

    async def test_long_notes_and_sources(self):
        s=await self.study(rows=[fixture.post(n, f"Материал {n} https://example.org/{n}") for n in range(1,451)])
        self.assertEqual(len(app.payload('shelf',s.knowledge['id'])['sources']),450)
        s.notes=[dict(ids=[i],text='заметка '*150) for i in range(160)]
        self.assertGreater(len(knowledge11.notes(s)),48000)
        self.assertLessEqual(len(knowledge11.notes(s)),knowledge11.MAX_NOTES)
        self.assertIn('часть конспекта',knowledge11.notes(s))
        self.assertGreater(shelf95.MAX_BYTES,200*1024**2)

if __name__=='__main__':unittest.main()
