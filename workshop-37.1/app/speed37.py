"""On-demand RFC1918 HTTP benchmark. No other Mango data is served here."""
import ipaddress,socket,time,threading,secrets,os,json,hmac,math
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from project import check,dump,uid,now
from identity import private
SIZE=1024**2
def addresses():
    try:ips=socket.gethostbyname_ex(socket.gethostname())[2]
    except OSError:return []
    out=set()
    for ip in ips:
        try:
            if not ip.startswith('127.'):out.add(private(ip))
        except ValueError:pass
    return sorted(out)
class Handler(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    disable_nagle_algorithm=True
    def log_message(self,*args):pass
    def send(self,data,typ='application/json',status=200):
        self.send_response(status)
        self.send_header('Content-Type',typ)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store, no-transform')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'none'; base-uri 'none'")
        self.end_headers();self.wfile.write(data)
    def deny(self):
        self.close_connection=True;self.send(b'{}',status=403)
    def valid(self):
        s=self.server
        return self.headers.get('Host')==s.addr and s.live() and not self.headers.get('Transfer-Encoding')
    def do_GET(self):
        if not self.valid() or self.path not in ('/','/speed37.js','/hub37.css'):return self.deny()
        f=Path(__file__).with_name('speed37.html' if self.path=='/' else self.path[1:])
        self.send(f.read_bytes(),{'html':'text/html; charset=utf-8','js':'text/javascript','css':'text/css'}[f.suffix[1:]])
    def do_POST(self):
        s=self.server
        try:
            check(self.valid() and self.headers.get('Origin')=='http://'+s.addr and len(self.headers.get_all('Content-Length',[]))==1)
            n=int(self.headers['Content-Length'])
            check(n==(SIZE if self.path=='/up' else 0) or self.path=='/finish' and 0<n<1024)
            key=self.headers.get('X-Speed','')
            with s.lock:
                check(s.budget>0 and s.live())
                if self.path=='/join':
                    check(s.code and hmac.compare_digest(key,s.code))
                    s.code='';s.key=secrets.token_urlsafe(28);s.client=self.client_address[0];s.expires=time.monotonic()+180
                    return self.send(dump(dict(key=s.key)))
                check(s.key and hmac.compare_digest(s.key,key) and s.client==self.client_address[0])
                s.budget-=1
                check(self.path in ('/ping','/down','/up','/finish'))
                if self.path in ('/down','/up'):
                    s.limit-=1;check(s.limit>=0)
            raw=self.rfile.read(n);check(len(raw)==n)
            if self.path=='/finish':
                vals=json.loads(raw)
                check(set(vals)=={'ping','jitter','up','down','busy'})
                check(all(type(v) in (int,float) and math.isfinite(v) and 0<=v<1e7 for v in vals.values()))
                with s.lock:
                    check(s.live() and s.key);s.result=dict(vals,at=now());s.key='';s.expires=0
        except Exception:return self.deny()
        self.send(s.chunk,'application/octet-stream') if self.path=='/down' else self.send(b'{}')
class Test(ThreadingHTTPServer):
    daemon_threads=True
    def __init__(self,ip,enabled):
        private(ip)
        self.enabled=enabled;self.lock=threading.Lock()
        self.code=secrets.token_urlsafe(26);self.key='';self.expires=time.monotonic()+120
        self.result=None;self.budget=128;self.limit=24;self.chunk=os.urandom(SIZE)
        self.cap=threading.BoundedSemaphore(8)
        super().__init__((ip,0),Handler)
        self.addr=ip+':'+str(self.server_port)
        threading.Thread(target=self.run,daemon=True).start()
    def verify_request(self,request,addr):
        request.settimeout(10)
        try:private(addr[0])
        except ValueError:return False
        return self.live() and self.cap.acquire(False)
    def process_request_thread(self,*args):
        try:super().process_request_thread(*args)
        except OSError:pass
        finally:self.cap.release()
    def handle_error(self,*args):pass
    def live(self):return time.monotonic()<self.expires and self.enabled()
    def run(self):
        self.timeout=.35
        try:
            while self.live():self.handle_request()
        finally:self.server_close()
    def close(self):self.expires=0;self.key='';self.code=''
    def status(self):
        return dict(code='http://'+self.addr+'/#'+self.code if self.code and self.live() else '',active=self.live(),result=self.result,left=max(0,round(self.expires-time.monotonic())))
