"""Run a separate local Web Agent with a temporary Mango ID profile."""
from pathlib import Path
import sys,subprocess,tempfile,os,time,http.client,socket
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import Project,Workshop
w=Path(os.environ['W']).resolve()
with tempfile.TemporaryDirectory() as td:
    t=Path(td)
    os.environ.update(HOME=td,MANGO36_HOME=str(t/'account'))
    (t/'project').mkdir()
    app=Workshop(Project(t/'project'))
    app.sync.command(dict(op='register',name='Mobile',password=os.urandom(18).hex(),create=True))
    folder=Path(app.sync.command(dict(op='select'))['path'])
    with socket.socket() as s:s.bind(('127.0.0.1',3092))
    with (t/'agent.log').open('w') as out:
        proc=subprocess.Popen([sys.executable,'-I','-B',str(q/'app/platform36.py'),'agent',str(w)],stdout=out,stderr=out)
        try:
            for i in range(70):
                if proc.poll()!=None:break
                conn=http.client.HTTPConnection('127.0.0.1',3092,timeout=3)
                try:
                    conn.request('GET','/agent/api/ready',headers={'X-Mango':'1'})
                    response=conn.getresponse()
                    if response.status==200:break
                except OSError:pass
                finally:conn.close()
                time.sleep(.3)
            assert proc.poll()==None and i<69 and (folder.parent/'agent.sqlite').is_file(),(t/'agent.log').read_text()[-1600:]
        finally:
            if proc.poll()==None:proc.terminate();proc.wait(timeout=25)
    import platform36
    os.environ['AGENT_API_KEY']='dummy'
    platform36.agent_setup(w,folder,folder.parent/'agent.sqlite')
    import eco32
    assert 'AGENT_API_KEY' not in os.environ
    eco32.transfer('result.txt',b'File from agent')
    assert eco32.transfer('result.txt',None)==b'File from agent'
    assert 'Web-Agent/result.txt' in app.sync.command(dict(op='library'))['items']
    for host in ['blocked.invalid','192.0.2.50','::ffff:192.0.2.50']:
        try:socket.getaddrinfo(host,80)
        except PermissionError:continue
        raise AssertionError('unguarded lookup')
    print('Real Web Agent, loopback ready, eco32 file, credential removal, outbound policy OK')
