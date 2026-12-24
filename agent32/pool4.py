"""Private read-only Chromium pool. Admin-managed loopback endpoints only."""
import asyncio, itertools, json, os
import aiohttp
from pydantic import BaseModel, Field, TypeAdapter
from net import Problem

class Node(BaseModel):
    name:str=Field(pattern=r'^[a-zA-Z0-9_-]{1,32}$')
    region:str=Field(min_length=1,max_length=50)
    port:int=Field(ge=1024,le=65535)

NODES=TypeAdapter(list[Node]).validate_json(os.environ.get('MANGO_WORKERS','[]'))
if (len(NODES)>16 or len({n.port for n in NODES})!=len(NODES)
    or len({n.name for n in NODES})!=len(NODES) or any(n.name=='pool' for n in NODES)):
    raise ValueError('MANGO_WORKERS requires distinct names and ports')
_counter=itertools.count()

def validate(c):
    if c.node and (c.mode not in ('fetch','deep','table','monitor','research') or
                   not NODES or c.node not in {'pool',*(n.name for n in NODES)}):
        raise Problem('Для этого режима узел недоступен.')

async def request(n,body=None):
    timeout=1.5 if body is None else body['command']['timeout']+1
    async with aiohttp.ClientSession(trust_env=False,timeout=aiohttp.ClientTimeout(total=timeout)) as client:
        health=body is None
        async with client.request('GET' if health else 'POST',f'http://127.0.0.1:{n.port}/'+('health' if health else 'read'),
                    headers={'X-Mango-Worker':'1'},json=body,allow_redirects=False) as resp:
            if resp.status!=200:raise OSError('worker unavailable')
            result=await resp.json()
            if result.get('name')!=n.name:raise OSError('wrong worker')
            return result

async def status():
    async def one(n):
        entry=dict(name=n.name,region=n.region,online=False)
        try:
            r=await request(n)
            entry.update(online=r['ready'],busy=r['busy'],completed=r['completed'])
        except (aiohttp.ClientError,KeyError,ValueError,OSError):pass
        return entry
    return await asyncio.gather(*(one(n) for n in NODES))

async def fetch(url,c,profile,allowed):
    validate(c)
    if c.node=='pool':
        start=next(_counter)%len(NODES)
        candidates=NODES[start:]+NODES[:start]
    else:candidates=[n for n in NODES if n.name==c.node]
    # No query, history, prompts, profile name or user-generated actions on the wire.
    cmd=c.model_dump(include={'if_none_match','if_modified_since','timeout','include','exclude','row','columns','format','lang','visual'})
    body=dict(url=url,command=cmd,profile={k:profile[k] for k in ('lang','mobile','zone') if k in profile},allowed=allowed)
    for n in candidates:
        try:r=await request(n,body)
        except (aiohttp.ClientError,OSError,ValueError):continue
        if 'error' in r:raise Problem(r['error'])
        return {**r['doc'],'worker':n.name,'region':n.region}
    raise Problem('Нет ответа от выбранных узлов Chromium.')

