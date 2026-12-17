"""Run with python tests/check.py, --online also exercises public sources."""
import sys,os,time,tempfile,pathlib,json
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import app
from fastapi.testclient import TestClient
from browser import DEMO
from net import Problem,address
def checks(client):
    base='/agent/api/'
    def api(path,data=None,method=None):
        res=client.request(method or ('POST' if data is not None else 'GET'),base+path,json=data,headers={'X-Mango':'1'})
        assert res.status_code==200,(res.status_code,res.text[:200])
        return res.json()
    def wait(j):
        for _ in range(530):
            d=api('jobs/'+j['id'])
            if d['state'] not in ['running','queued']:return d
            time.sleep(.4)
        raise AssertionError('timed out')
    def run(**cmd):
        d=wait(api('jobs',cmd))
        print('job',cmd['mode'],d['state'],d['message'],flush=True)
        assert d['state'] in ['live','done'],d['message']
        return d
    assert client.get(base+'state').status_code==403
    assert api('state')['jobs']==[]
    for s in ('file:///x','data:text/plain,ok','http://example.org','https://localhost','https://127.0.0.1','https://example.org:3000/','https://example.org/?token=demo'):
        try:address(s)
        except Problem:continue
        raise AssertionError(s)
    p=api('profiles',dict(name='Тест',lang='ru',mobile=True))
    x=run(mode='browser',urls=[DEMO],profile=p['id'],steps=['Введи «Forma»','Нажми «Найти»'])
    assert x['screen']['viewport']['width']==390
    assert 'Mango IDE' not in x['result']['docs'][0]['text']
    k='jobs/'+x['id']
    def act(op,**kw):return api(k+'/act',dict(op=op,**kw))
    sug=act('suggest',value='Нажми «Показать форматы»')['suggestion']
    d=act(sug['op'],id=sug['id']);assert 'GLB' in d['result']['docs'][0]['text']
    assert act('finish')['state']=='done'
    api('profiles/'+p['id'],method='DELETE')
    print('profile, fill, click, suggestion and close passed')
    for fmt in ['markdown','html','json']:
        r=run(mode='fetch',urls=[DEMO],format=fmt,include='main',exclude='li')
        doc=r['result']['docs'][0]; assert 'Forma' not in doc['text']
        if fmt!='json':assert fmt in doc
    r=run(mode='table',urls=[DEMO],row='li',columns={'name':'li'})
    assert len(r['result']['rows'])==3
    m=run(mode='monitor',urls=[DEMO],cron='*/10 * * * *')
    assert m['result']['comparison']=='Первый снимок'
    mid=m['monitor'];mk='monitors/'+mid+'/'
    api(mk+'pause',{});assert not api('state')['monitors'][0]['active']
    api(mk+'resume',{});assert api('state')['monitors'][0]['active']
    assert wait(api(mk+'run',{}))['result']['comparison']=='Без изменений'
    import browser
    orig=browser.SAMPLE
    try:
        browser.SAMPLE=orig.replace('Mango IDE','Mango Dev')
        assert 'Mango Dev' in wait(api(mk+'run',{}))['result']['difference']
    finally:browser.SAMPLE=orig
    api(mk+'delete',{})
    assert not api('state')['monitors']
    print('monitor, compare, pause, resume and delete passed')
    j=api('jobs',dict(mode='fetch',urls=[DEMO]*7))
    api('jobs/'+j['id']+'/cancel',{})
    assert wait(j)['state']=='cancelled'
    api('jobs/'+j['id'],method='DELETE')
    print('cancel and delete passed')
    if '--online' in sys.argv:
        for ch in ('web','wiki','news','papers'):
            x=run(mode='search',q='Blender',lang='en',channel=ch,limit=3)
            print(ch,len(x['result']['sources']),x['result']['sources'][0]['source'])
        x=run(mode='research',q='Для чего нужны эти страницы?',urls=['https://example.org/','https://example.com/'],ai=True)
        print('answer:',x['result'].get('answer','')[:240])
        assert len(x['result']['sources'])==2 and x['result'].get('answer')
    print('ALL TESTS PASSED')
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as d:
        app.DB=pathlib.Path(d)/'test.sqlite'
        with TestClient(app.app) as client:checks(client)

