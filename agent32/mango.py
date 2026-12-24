"""Small synchronous client for the private local service. Standard library only."""
import argparse,json,os,re,sys,time
from urllib.request import Request,build_opener,ProxyHandler
from urllib.error import HTTPError
from urllib.parse import urlencode

class Mango:
    def __init__(self,port=None):
        self.base='http://127.0.0.1:'+str(int(port or os.getenv('MANGO_PORT',3092)))+'/agent/api/'
        self.http=build_opener(ProxyHandler({}))
    def _open(self,path,data=None):
        if path.startswith('/') or '..' in path or '://' in path:raise ValueError('Local API path required')
        body=json.dumps(data).encode() if data is not None else None
        req=Request(self.base+path,data=body,headers={'X-Mango':'1','Content-Type':'application/json'})
        try:return self.http.open(req,timeout=230)
        except HTTPError as e:raise RuntimeError(e.read().decode()[:350]) from None
    def request(self,path,data=None):
        with self._open(path,data) as f:return json.load(f)
    def path(self,id):
        if not re.fullmatch('[a-f0-9]{20}',id):raise ValueError('Invalid ID')
        return 'jobs/'+id
    def integrations(self):return self.request('integrations')
    def report(self,question,**options):return self.request('autopilot',dict(q=question,**options))
    def recent(self,topic,days=30,**options):return self.request('plugins/recent/search',dict(topic=topic,days=days,**options))
    def github(self,repo):return self.request('integrations/github',dict(name=repo))
    def start(self,**args):return self.request('jobs',args)
    def get(self,id):return self.request(self.path(id))
    def cancel(self,id):return self.request(self.path(id)+'/cancel',{})
    def batch(self,tasks):return self.request('batch',{'tasks':tasks})
    def events(self,id):
        while True:
            with self._open(self.path(id)+'/events') as stream:
                for line in stream:
                    if line.startswith(b'data: '):
                        v=json.loads(line[6:])
                        yield v
                        if v['state'] not in ('queued','running'):return
            time.sleep(.25)
    def run(self,**args):
        ident=self.start(**args)['id']
        for _ in self.events(ident):pass
        return self.get(ident)
    def rows(self,id,offset=0,limit=50):
        self.path(id)
        return self.request('datasets/'+id+'/rows?'+urlencode(dict(offset=offset,limit=limit)))

def cli():
    p=argparse.ArgumentParser(description='Mango Web Agent · local API')
    p.add_argument('action',choices=['usage','state','datasets','rows','start','run','batch','get','events','cancel','demo'])
    p.add_argument('argument',nargs='?',help='Job ID, dataset ID or path to JSON. Use - for stdin.')
    p.add_argument('--port',type=int)
    args=p.parse_args()
    m=Mango(args.port);cmd=args.action;v=args.argument
    if cmd in ('state','usage','datasets'):result=m.request(cmd)
    elif cmd=='demo':result=m.run(mode='agent',q='Найди форматы',urls=['https://demo.mango.example/'],navigate=True,goal='GLB',strict=True)
    elif not v:p.error('argument required')
    elif cmd=='events':
        for event in m.events(v):print(json.dumps(event,ensure_ascii=False),flush=True)
        return
    elif cmd in ('get','cancel','rows'):result=getattr(m,cmd)(v)
    else:
        if v=='-':payload=json.load(sys.stdin)
        else:
            with open(v,encoding='utf8') as src:payload=json.load(src)
        result=m.batch(payload) if cmd=='batch' else getattr(m,cmd)(**payload)
    print(json.dumps(result,ensure_ascii=False,indent=2))
    if isinstance(result,dict) and result.get('state') in ('error','cancelled'):sys.exit(1)
if __name__=='__main__':cli()

