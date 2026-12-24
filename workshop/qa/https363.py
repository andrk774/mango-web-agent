"""Run the public reader over real TLS on a disposable local server. No external DNS or HTTP."""
from pathlib import Path
import sys,ssl,threading,subprocess,socket,tempfile
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
import readtab
calls=[]
class TestArticle(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        calls.append((self.path,self.headers))
        if self.path=='/change':
            self.send_response(302);self.send_header('Location','https://example.net/other')
        else:self.send_response(200)
        self.send_header('Content-Type','text/html')
        self.end_headers()
        self.wfile.write(b'<p>example</p><div hidden><div>first</div>last</div><p>text</p>')
class Host:
    def __init__(self):self.sync=self
    def enabled(self):return True
with tempfile.TemporaryDirectory() as tmp:
    crt,key=Path(tmp)/'test.crt',Path(tmp)/'test.key'
    subprocess.run(['openssl','req','-new','-newkey','rsa:2048','-nodes','-x509','-days','1','-subj','/CN=example.org','-addext','subjectAltName=DNS:example.org','-keyout',key,'-out',crt],check=True,stderr=subprocess.DEVNULL)
    server=ThreadingHTTPServer(('127.0.0.1',0),TestArticle)
    context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);context.load_cert_chain(crt,key)
    server.socket=context.wrap_socket(server.socket,server_side=True)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    trust=ssl.create_default_context(cafile=crt)
    def local(addr,timeout):
        assert addr==('93.184.216.34',443)
        conn=socket.socket();conn.settimeout(timeout);conn.connect(server.server_address);return conn
    try:
        r=readtab.Reader(Host());r.public=True
        def read(address):return r.visit(r.issue(address)['token'],'read')
        with patch.object(socket,'getaddrinfo',return_value=[(0,0,0,0,('93.184.216.34',443))]),patch.object(socket,'create_connection',local),patch.object(ssl,'create_default_context',return_value=trust):
            assert read('https://example.org/article')==dict(origin='https://example.org',body='example\n\ntext')
            try:read('https://example.org/change')
            except ValueError:pass
            else:raise AssertionError('redirect should be refused')
            try:read('https://example.net/article')
            except ssl.SSLCertVerificationError:pass
            else:raise AssertionError('wrong hostname')
        assert [x for x,h in calls]==['/article','/change']
        for _,headers in calls:
            assert not any(k in headers for k in ('Cookie','Authorization','Referer'))
        print('TLS article, certificate validation, no browser credentials, nested hidden fields, no redirects OK')
    finally:server.shutdown();server.server_close()
