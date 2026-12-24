"""Exercise the standalone startup path with empty storage, then a restart."""
from pathlib import Path
import tempfile, subprocess, os, sys, socket, http.client, time, json, sqlite3

root=Path(__file__).resolve().parents[1]

def status(port, route="daily/status"):
    conn=http.client.HTTPConnection("127.0.0.1",port,timeout=4)
    try:
        conn.request("GET","/agent/api/"+route,headers={"X-Mango":"1"})
        response=conn.getresponse()
        assert response.status==200
        return json.loads(response.read())
    finally:
        conn.close()

# A short path is needed for the local AF_UNIX socket on Linux.
with tempfile.TemporaryDirectory() as temp, socket.socket(socket.AF_UNIX,socket.SOCK_DGRAM) as monitor:
    storage=Path(temp)
    cmd=[sys.executable,"init12.py",temp]
    env=dict(os.environ,MANGO_DB=str(storage/"mango.sqlite"),MANGO_CLOUD_BACKUP="1",MANGO_WORKERS="[]")
    subprocess.run(cmd,env=env,check=True,cwd=root)
    assert subprocess.run(cmd,env=env,cwd=root,capture_output=True).returncode!=0
    monitor.bind(str(storage/"notify"))
    monitor.settimeout(6)
    boots=set()
    for i in range(3):
        with socket.socket() as server:
            server.bind(("127.0.0.1",0))
            port=server.getsockname()[1]
        child=dict(env,MANGO_PORT=str(port))
        for key in ("NOTIFY_SOCKET","WATCHDOG_PID","WATCHDOG_USEC"):
            child.pop(key,None)
        if i:
            child.update(NOTIFY_SOCKET=str(storage/"notify"),WATCHDOG_USEC="1800000")
        p=subprocess.Popen([sys.executable,"-u","run.py"],cwd=root,env=child)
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
            for _ in range(60):
                observation=status(port,"plugins/control/availability")
                assert observation["backup"]=="saved"
                if observation["journal"]["ok"]:
                    break
                time.sleep(.1)
            else:raise AssertionError("no readiness samples")
            journal=storage/"mango.sqlite.availability.sqlite"
            if not i:
                # A fixture from an earlier minute must survive both kinds of restart.
                with sqlite3.connect(journal) as db:
                    db.execute("insert into samples values (?,0)",(int(time.time())//60-10,))
            else:
                assert observation["journal"]["failed"]==1
            if i:
                assert monitor.recv(1024)==b"READY=1"
                assert monitor.recv(1024)==b"WATCHDOG=1"
                assert monitor.recv(1024)==b"WATCHDOG=1"
            if i==1:
                with sqlite3.connect(env["MANGO_DB"]) as db:
                    db.execute("insert into items values('committed','committed',0,'{}',NULL)")
                p.kill()  # only the isolated process created above
                p.wait(timeout=10)
        finally:
            if p.poll() is None:
                p.terminate()
            p.wait(timeout=40)
        if i:
            monitor.settimeout(.25)
            received=[]
            try:
                while True:
                    received.append(monitor.recv(1024))
            except TimeoutError:
                pass
            assert (b"STOPPING=1" in received)==(i==2)
            monitor.settimeout(6)
        with sqlite3.connect(env["MANGO_DB"]) as db:
            if not i:
                db.execute("insert into items values('demo','demo',0,'{}',NULL)")
            else:
                assert db.execute("select count(*) from items where kind='demo'").fetchone()==(1,)
            if i==2:
                assert db.execute("select count(*) from items where kind='committed'").fetchone()==(1,)
    assert len(boots)==3
print('New store, safe refusal, three boots, readiness, watchdog, clean stop, journal and data after forced exit verified')
