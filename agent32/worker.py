"""Run one private, serial browser reader on the local machine."""
import argparse,os,asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
import uvicorn
from net import Net,Problem,address
from browser import Browser,DEMO
from app import Command, Profile
from pool4 import Node

network=Net()
browser=Browser(network)
gate=asyncio.Lock()
completed=0
@asynccontextmanager
async def lifespan(app):
    await network.start()
    await browser.start()
    try:yield
    finally:
        await browser.close()
        await network.close()

api=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
@api.middleware('http')
async def restrict(request:Request,handler):
    if (request.headers.get('x-mango-worker')!='1' or request.headers.get('origin')
        or request.headers.get('host')!=f'127.0.0.1:{node.port}' or int(request.headers.get('content-length',0))>60000):
        return JSONResponse({},403)
    return await handler(request)

@api.get('/health')
async def health():
    return dict(name=node.name,ready=browser.engine.is_connected(),busy=gate.locked(),completed=completed)

@api.post('/read')
async def read(body:dict):
    global completed
    try:
        url=body['url']
        if url!=DEMO:url=address(url)
        profile=Profile(name='node',**body['profile']).model_dump()
        cmd=Command(**body['command'],urls=[url],mode='fetch').validate_task()
        async with asyncio.timeout(cmd.timeout),gate:
            network.allowed=body['allowed']
            d=await browser.fetch(url,cmd,profile)
            completed+=1
            return dict(name=node.name,doc=d)
    except Problem as exc:return dict(name=node.name,error=str(exc))
    except Exception:return dict(name=node.name,error='Узел Chromium не смог прочесть страницу.')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('name');p.add_argument('port',type=int)
    node=Node(**vars(p.parse_args()),region='local')
    os.umask(0o077)
    uvicorn.run(api,host='127.0.0.1',port=node.port,proxy_headers=False,access_log=False,log_level='warning')

