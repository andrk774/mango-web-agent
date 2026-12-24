"""Check the local API, content streaming, source isolation and explicit opt-in."""
import asyncio,json,os,tempfile,sys
from pathlib import Path
import httpx
from lab23_test import lab23,make

async def verify(home):
    os.environ['MANGO_DB']=str(home/'empty.db')
    from app import app
    origin='http://127.0.0.1:3061'
    url='/agent/api/lab23'
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url=origin,timeout=30) as client:
        async def send(method='command',data=None,choice='',site=origin):
            return await client.post(url,headers={'origin':site,'x-mango':'1','content-type':'application/json',
                'x-mango-method':method,'x-mango-choice':choice},content=json.dumps(data or {'op':'status'}).encode())
        assert (await send()).status_code==403
        app.state.lab23=lab23.Lab(home,False)
        try:
            assert (await send(site='https://example.org')).status_code==403
            assert (await send()).status_code==200
            assert (await send(data={'op':'hubAdd','confirm':True,'kind':'local','content':'сводка'})).json()['added']==1
            assert (await send(data={'op':'hubEvents'})).json()['items'][0]['body']=='сводка'
            assert (await send(data={'op':'hubState'},site='https://example.org')).status_code==403
            assert (await send(data={'op':'dlList'})).json()['items']==[]
            assert (await send(data={'op':'mediaList'})).json()['jobs']==[]
            assert (await send(data={'op':'mediaAdd','kind':'video','url':'https://example.org/sample.mp4'})).status_code==400
            media=app.state.lab23.hub.media
            from unittest.mock import patch
            from desk20 import video25
            def sample(spec,folder,*args):
                path=folder/'file.mp4'
                path.write_bytes(b'1234ftyp56789')
                return [path]
            with patch.object(video25,'direct',side_effect=sample):
                assert (await send(data={'op':'mediaAdd','kind':'video','url':'https://example.org/sample.mp4','confirm':True})).status_code==200
                assert media.step()
            token=(await send(data={'op':'mediaList'})).json()['jobs'][0]['files'][0]['token']
            path='/agent/media25/'+token
            assert (await client.get(path)).status_code==403
            assert (await client.get(path,headers={'sec-fetch-site':'cross-site'})).status_code==403
            resp=await client.get(path,headers={'sec-fetch-site':'same-origin','range':'bytes=4-7'})
            assert resp.status_code==206 and resp.content==b'ftyp',(resp.status_code,resp.content[:100])
            doc=make()
            doc['chats']['list'][1]['messages'][0]['text']='x'*2400000
            choice=(await send('preview',doc)).json()['chats'][0]['key']
            assert (await send('import',doc)).status_code==400
            assert (await send('import',doc,choice)).json()['added']==2
            assert (await send(data={'op':'search','text':'запись'})).json()['total']==2
            assert (await send(data={'op':'search','text':'x'})).json()['total']==0
            os.environ['MANGO_CLOUD_BACKUP']='1'
            assert (await send()).status_code==403
            print('PASS Web Agent API, temporary upload >2 MiB, one channel only, origin and local/cloud gates')
        finally:app.state.lab23.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as d:asyncio.run(verify(Path(d)))
