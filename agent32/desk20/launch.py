"""Mango Desktop portable launcher."""
from http.server import ThreadingHTTPServer
from pathlib import Path
import json
import tempfile
import sys
import webbrowser

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from device19.launch import Handler as Devices, assets
from desk20.browser import allowed, handle
from desk20 import sync21, lab23
from control28 import host as deck_host


class DesktopServer(ThreadingHTTPServer):
    def server_close(self):
        if hasattr(self,'control28'):
            self.control28.close()
        if getattr(self,'lab',None):
            self.lab.close()
        if hasattr(self,'sync'):
            self.sync.close()
        super().server_close()


class Handler(Devices):
    def reply(self,*args,**kwargs):
        try:
            return super().reply(*args,**kwargs)
        except (BrokenPipeError,ConnectionResetError):
            # Closing the tab cancels the response, not the committed operation.
            self.close_connection=True

    def do_GET(self):
        if not self.path.startswith('/media25/'):
            return super().do_GET()
        h=self.headers
        if (h.get('host')!=self.server.authority or self.client_address[0]!='127.0.0.1'
                or h.get('sec-fetch-site')!='same-origin' or any(k.lower().startswith(('forwarded','x-forwarded-')) for k in h)):
            return self.reply(403)
        result=self.server.lab.hub.media.resolve(self.path[len('/media25/'):])
        if not result: return self.reply(404)
        path,mime=result
        import re
        size=path.stat().st_size
        start,end=0,size-1
        partial=h.get('Range')
        if partial:
            m=re.fullmatch('bytes=([0-9]{0,14})-([0-9]{0,14})',partial)
            if m and m[1]:
                start=int(m[1])
                if m[2]: end=min(end,int(m[2]))
            elif m and m[2]:
                start=max(0,size-int(m[2]))
            else: start=size
            if start>end:
                self.send_response(416)
                self.send_header('Content-Range','bytes */'+str(size))
                self.end_headers()
                return
        try:
            with path.open('rb') as f:
                f.seek(start)
                left=end-start+1
                self.send_response(206 if partial else 200)
                if partial: self.send_header('Content-Range',f'bytes {start}-{end}/{size}')
                self.send_header('Content-Type',mime)
                self.send_header('Content-Length',str(left))
                self.send_header('Accept-Ranges','bytes')
                self.send_header('X-Content-Type-Options','nosniff')
                self.send_header('Cross-Origin-Resource-Policy','same-origin')
                self.send_header('Cache-Control','no-store')
                self.end_headers()
                while left:
                    block=f.read(min(left,256*1024))
                    if not block: break
                    self.wfile.write(block)
                    left-=len(block)
        except OSError:
            self.close_connection=True

    def do_POST(self):
        if self.path==deck_host.API:
            h={k.lower():v for k,v in self.headers.items()}
            if h.get('host')!=self.server.authority or not deck_host.local(self.server.authority,self.client_address[0],h):
                return self.reply(403)
            size=h.get('content-length','')
            if not size.isascii() or not size.isdecimal() or len(size)>6 or not 0<int(size)<=deck_host.LIMIT:
                return self.reply(413)
            status,data=self.server.control28.respond(self.rfile.read(int(size)))
            return self.reply(status,json.dumps(data).encode(),'application/json')
        if self.path=='/device-action':
            return super().do_POST()
        h={k.lower():v for k,v in self.headers.items()}
        if self.path=='/lab23':
            if h.get('host')!=self.server.authority or not allowed(h,self.client_address[0]):
                return self.reply(403)
            op=h.get('x-mango-method','')
            size=h.get('content-length','')
            if (not size.isascii() or not size.isdecimal() or len(size)>9 or 'transfer-encoding' in h
                    or not 0<int(size)<=lab23.limit(op)):
                return self.reply(413)
            with tempfile.SpooledTemporaryFile(max_size=2*1024**2) as stream:
                remaining=int(size)
                while remaining:
                    raw=self.rfile.read(min(262144,remaining))
                    if not raw:
                        return self.reply(400)
                    stream.write(raw)
                    remaining-=len(raw)
                stream.seek(0)
                code,data=lab23.respond(self.server.lab,op,stream,h.get('x-mango-choice',''))
            return self.reply(code,json.dumps(data,ensure_ascii=False).encode('utf-8','replace'),'application/json')
        if self.path=='/archive-sync':
            if h.get('host')!=self.server.authority or not sync21.permit(h,self.client_address[0]):
                return self.reply(403)
            length=h.get('content-length','')
            if not length.isdecimal() or len(length)>9 or int(length)>sync21.LIMIT:
                return self.reply(413)
            return self.reply(*sync21.respond(self.server.sync,h,self.rfile.read(int(length))))
        if (self.path!='/desktop-action' or h.get('host')!=self.server.authority
            or not allowed(h,self.client_address[0])):
            return self.reply(403)
        length=h.get('content-length','')
        if not length.isdecimal() or len(length)>5 or int(length)>16384:
            return self.reply(413)
        code,data=handle(self.rfile.read(int(length)))
        self.reply(code,json.dumps(data).encode(),'application/json')

    def send_header(self,name,value):
        if name=='Content-Security-Policy' and self.path!='/live':
            value=value.replace("media-src blob:", "media-src 'self' blob:").replace("img-src data:", "img-src data: blob:; worker-src 'self'")
        super().send_header(name,value)


def server(port=37820,sync=None,lab=None):
    web=DesktopServer(('127.0.0.1',port),Handler)
    web.sync=sync or sync21.Sync()
    web.lab=lab or lab23.Lab(sync=web.sync)
    web.authority='127.0.0.1:'+str(web.server_port)
    web.control28=deck_host.Control()
    web.assets=assets()
    web.assets.update(deck_host.assets())
    app_file=deck_host.HERE/deck_host.APK
    if app_file.is_file():
        web.assets[deck_host.BASE+deck_host.APK]=('application/vnd.android.package-archive',app_file.read_bytes())
    web.assets['/devices']=web.assets['/']
    web.assets['/']=('text/html',(ROOT/'desk20/index.html').read_bytes())
    for file in ['desktop20.js','zip93.js','pdf.min.mjs','pdf.worker.min.mjs']:
        web.assets['/'+file]=('application/javascript',(ROOT/'public'/file).read_bytes())
    return web


if __name__=='__main__':
    with server() as app:
        url='http://'+app.authority+(deck_host.BASE+'artex.html' if '--artex' in sys.argv else deck_host.BASE+'service.html' if '--service' in sys.argv else deck_host.BASE if '--deck' in sys.argv else '/')
        print('Mango Desktop',url,'\nCtrl+C to stop.',flush=True)
        if '--no-browser' not in sys.argv:
            webbrowser.open(url)
        try:
            app.serve_forever()
        except KeyboardInterrupt:
            pass
