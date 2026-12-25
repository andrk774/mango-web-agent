"""Standalone loopback-only view of the Web Agent torrent module."""
import sys,json,threading,webbrowser
from pathlib import Path
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
from agent_link import bridge
class Panel(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def respond(self,body,kind='application/json',status=200):
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        self.end_headers();self.wfile.write(body)
    def do_GET(self):
        if self.headers.get('Host')!=self.server.host:return self.respond(b'{}',status=403)
        if self.path=='/agent/':
            return self.respond('<!doctype html><meta charset=utf-8><link rel=stylesheet href=torrent/torrent.css><main><h1>Mango Web Agent</h1><article>Автономная панель · <a href="torrent/torrent.html">Открыть Mango Torrent</a></article></main>'.encode(),'text/html; charset=utf-8')
        for asset,typ in [('torrent.html','text/html; charset=utf-8'),('torrent.css','text/css'),('qrcode.js','text/javascript'),('torrent.js','text/javascript')]:
            if self.path=='/agent/torrent/'+asset:return self.respond((ROOT/asset).read_bytes(),typ)
        self.respond(b'{}',status=404)
    def do_POST(self):
        host=self.server.host
        if (self.path!='/agent/api/torrent' or self.headers.get('Host')!=host or self.headers.get('Origin')!='http://'+host
            or self.headers.get('X-Mango')!='1' or self.headers.get('Transfer-Encoding') or len(self.headers.get_all('Content-Length',[]))!=1):
            return self.respond(b'{}',status=403)
        try:
            n=int(self.headers['Content-Length'])
            if not 0<n<=4194304:return self.respond(b'{}',status=413)
            self.connection.settimeout(30)
            status,data=bridge(json.loads(self.rfile.read(n)))
        except Exception:status,data=400,dict(error='Проверьте код и запустите Mango 37 на этом ПК')
        self.respond(json.dumps(data,ensure_ascii=False).encode(),status=status)
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Panel) as srv:
        srv.host='127.0.0.1:'+str(srv.server_port)
        url='http://'+srv.host+'/agent/torrent/torrent.html'
        print(url,flush=True)
        if '--no-browser' not in sys.argv:webbrowser.open(url)
        try:srv.serve_forever()
        except KeyboardInterrupt:pass
