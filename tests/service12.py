"""Exercise the standalone startup path with empty storage, then a restart."""
from pathlib import Path
import tempfile, subprocess, os, sys, socket, http.client, time, json, sqlite3

root=Path(__file__).resolve().parents[1]

def status(port):
    conn=http.client.HTTPConnection("127.0.0.1",port,timeout=4)
    try:
        conn.request("GET","/agent/api/daily/status",headers={"X-Mango":"1"})
        response=conn.getresponse()
        assert response.status==200
        return json.loads(response.read())
    finally:
        conn.close()

with tempfile.TemporaryDirectory(dir=root/"work") as temp:
    storage=Path(temp)
    cmd=[sys.executable,"init12.py",temp]
    env=dict(os.environ,MANGO_DB=str(storage/"mango.sqlite"),MANGO_CLOUD_BACKUP="1",MANGO_WORKERS="[]")
    subprocess.run(cmd,env=env,check=True,cwd=root)
    assert subprocess.run(cmd,env=env,cwd=root,capture_output=True).returncode!=0
    boots=set()
    for i in range(2):
        with socket.socket() as server:
            server.bind(("127.0.0.1",0))
            port=server.getsockname()[1]
        p=subprocess.Popen([sys.executable,"-u","run.py"],cwd=root,env=dict(env,MANGO_PORT=str(port)))
        try:
            for _ in range(180):
                assert p.poll() is None
                try:
                    report=status(port)
                    break
                except ConnectionError:
                    time.sleep(.15)
            else:raise AssertionError("timeout")
            boots.add(report["boot"])
            assert report["database"] and report["backup"]["saved"] and not report["backup"]["error"]
        finally:
            p.terminate()
            p.wait(timeout=40)
        with sqlite3.connect(env["MANGO_DB"]) as db:
            if not i:
                db.execute("insert into items values('demo','demo',0,'{}',NULL)")
            else:
                assert db.execute("select count(*) from items where kind='demo'").fetchone()==(1,)
    assert len(boots)==2
print('New store, safe refusal, two boots and snapshot verified')
