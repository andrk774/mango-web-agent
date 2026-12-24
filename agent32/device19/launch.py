"""Offline desktop app, Python 3.10+ or the included Windows runtime."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import webbrowser
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from device19.service import handle, local


def assets():
    with zipfile.ZipFile(ROOT/'public/Mango-Live.zip') as bundle:
        live = bundle.read('Mango-Live/Mango-Live.html')
    return {'/': ('text/html',(ROOT/'device19/index.html').read_bytes()),
            '/device19.js': ('application/javascript',(ROOT/'public/device19.js').read_bytes()),
            '/live':('text/html',live), '/favicon.ico': ('image/x-icon',b'')}


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, data=b'', mime='text/plain'):
        self.send_response(code)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Referrer-Policy','no-referrer')
        csp = "frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        if self.path != '/live':
            csp += "; default-src 'none'; connect-src 'self'; media-src blob:; script-src 'self'; style-src 'unsafe-inline'; img-src data:"
        self.send_header('Content-Security-Policy',csp)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get('Host') != self.server.authority or self.path not in self.server.assets:
            return self.reply(404)
        mime, data = self.server.assets[self.path]
        self.reply(200,data,mime)

    def do_POST(self):
        h = self.headers
        if (self.path != '/device-action' or h.get('Host') != self.server.authority or
            not local(self.server.authority,h.get('Origin'),self.client_address[0]) or
            h.get('X-Mango') != '1' or h.get_content_type() != 'application/json' or
            h.get('Sec-Fetch-Site','same-origin') != 'same-origin'):
            return self.reply(403)
        length = h.get('Content-Length','')
        if not length.isdigit() or len(length)>4 or int(length)>8192:
            return self.reply(413)
        code,data = handle(self.rfile.read(int(length)))
        self.reply(code,json.dumps(data).encode(),'application/json')

    def log_message(self, *args):
        pass


def server(port=37819):
    app = ThreadingHTTPServer(('127.0.0.1',port),Handler)
    app.authority = '127.0.0.1:'+str(app.server_port)
    app.assets = assets()
    return app


if __name__ == '__main__':
    with server() as app:
        url = 'http://'+app.authority+'/'
        print('Mango Device Center',url,'\nCtrl+C to stop.',flush=True)
        if '--no-browser' not in sys.argv:
            webbrowser.open(url)
        try:
            app.serve_forever()
        except KeyboardInterrupt:
            pass
