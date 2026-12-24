"""ASGI test for the local Web Agent integration with the Telegram worker disabled."""
import sys,asyncio,tempfile,os
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from sync21_test import configured,sha
import httpx
async def test(tmp):
    os.environ['MANGO_DB']=str(tmp/'empty.db')
    from app import app
    url='/agent/api/archive-sync'
    origin='http://127.0.0.1:3061'
    headers={'x-mango':'1','x-mango-op':'status','origin':origin,'content-type':'application/octet-stream'}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url=origin) as c:
        async def send(op,body=b'',**kwargs):
            return await c.post(url,content=body,headers={**headers,'x-mango-op':op,**kwargs})
        assert (await send('status')).json()==dict(configured=False,local=False)
        assert (await send('enable')).status_code==403
        app.state.archive_sync=configured(tmp)
        assert (await send('status',origin='https://example.org')).status_code==403
        state=(await send('status')).json()
        assert not state['enabled']
        headers['x-mango-link']=state['link']
        assert (await send('enable')).status_code==200
        body=b'archive'*120000
        r=await send('put',body,**{'x-mango-path':'test%20archive%2Ftext.txt','x-mango-file':sha(body)})
        assert r.status_code==200,r.status_code
        inv=(await send('list')).json()['files']
        assert len(inv)==1 and inv[0]['path']=='test archive/text.txt'
        fetched=await send('get',**{'x-mango-file':inv[0]['id']})
        assert fetched.content==body
        print('PASS Web Agent',len(body),'bytes, list, upload, download, opt-in')
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as d:
        asyncio.run(test(Path(d)))
