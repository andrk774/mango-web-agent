import sys, asyncio, time
from pathlib import Path
from unittest.mock import AsyncMock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from personal93 import Viewer, BrowserError, HTTPException
from channel93 import Study, TITLE

async def test():
    v=Viewer(None,None)
    s=v.study=Study('test',None)
    s.read=AsyncMock(return_value={'peer':'test'})
    q={'ticket':s.ticket}
    await v.study_action('studyBegin',dict(q,consent=True,title=TITLE,peer='test',pauseMinutes=15),None)
    s.touched=time.monotonic()-200
    assert not s.expired()
    s.read.side_effect=BrowserError('test interruption')
    try:await v.study_action('studyStep',q,None)
    except BrowserError:pass
    else:raise AssertionError()
    assert s is v.study
    s.read.side_effect=HTTPException(409,'Канал изменился')
    try:await v.study_action('studyStep',q,None)
    except HTTPException as e:assert e.status_code==409
    assert v.study is None
    s=v.study=Study('test',None)
    s.read=AsyncMock(return_value={'peer':'test'})
    await v.study_action('studyBegin',dict(ticket=s.ticket,consent=True,title=TITLE,peer='test'),None)
    s.touched=time.monotonic()-130
    assert s.expired()
    print('Optional pause, transient error, channel switch and default expiry OK')
asyncio.run(test())
