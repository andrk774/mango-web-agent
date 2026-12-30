"""Offline WebAssembly and Web Audio regression. Optional fixture paths are local only.

python tests/business_speech.py [path/to/speech.wav path/to/speech.mp3 ...]
Set EXPECT to a phrase to locate in all supplied clips. No audio or transcript is logged.
"""
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import io
import os
from pathlib import Path
import re
import shutil
import sys
import wave

from playwright.sync_api import sync_playwright


BASE = Path(__file__).resolve().parents[1] / 'public' / 'biz322'
CSP = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"',
                (BASE / 'index.html').read_text(encoding='utf-8')).group(1)
SOURCES = {
    'voice/index.js': '5c286ce1cb2d6fca9f7f01536c7e71d42bf78995e864785670b333baa17e9105',
    'voice/wasm/whisper-node.js': '5949c7bebc4f8b54100ba815be2faa166927a68b861b773bd32164e90afeea2a',
    'voice/wasm/whisper-node.wasm': '74ba1af1c0ef0d1add730a5e4e17a8d0acf519c0d93dee538eff3f129bb1f264',
    'voice/tiny-q5.bin': '818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7',
}


def sample(seconds, signal=False):
    b = io.BytesIO()
    with wave.open(b, 'wb') as w:
        w.setparams((1, 1, 8000, 0, 'NONE', ''))
        w.writeframes((b'\x80\x88' if signal else b'\x80\x80') * (4000 * seconds))
    return {'name': 'test.wav', 'mimeType': 'audio/wav', 'buffer': b.getvalue()}


def main(files):
    for file, checksum in SOURCES.items():
        assert sha256((BASE / file).read_bytes()).hexdigest() == checksum, file
    requested, unexpected = [], []
    damage = True

    class Server(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            path = self.path[1:]
            if path not in ('index.html', 'speech.js', 'voice/infer.js', *SOURCES):
                self.send_error(404)
                return
            requested.append(path)
            mime = {'.js': 'text/javascript', '.wasm': 'application/wasm',
                    '.bin': 'application/octet-stream', '.html': 'text/html;charset=utf-8'}
            if path == 'index.html':
                body = b'<script src="speech.js"></script><input type="file">'
            elif damage and path.endswith('.bin'):
                body = b'corrupt'
            else:
                body = (BASE / path).read_bytes()
            self.send_response(200)
            self.send_header('Content-Security-Policy', CSP)
            self.send_header('Content-Type', mime[Path(path).suffix])
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    with ThreadingHTTPServer(('127.0.0.1', 0), Server) as http, sync_playwright() as p:
        origin = f'http://127.0.0.1:{http.server_port}/'
        Thread(target=http.serve_forever, daemon=True).start()

        def route(r):
            if r.request.url.startswith(origin) and r.request.method == 'GET':
                return r.continue_()
            unexpected.append(r.request.url)
            return r.abort()

        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
        ctx = browser.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True)
        ctx.route('**/*', route)
        page = ctx.new_page()
        page.goto(origin+'index.html')
        assert requested == ['index.html', 'speech.js']

        def result(file):
            page.locator('input').set_input_files(file)
            return page.evaluate("""async () => {
              const file = document.querySelector("input").files[0], progress = [];
              try {
                const r = BizSpeech.transcribe(file, msg => progress.push(msg));
                const busy = await BizSpeech.transcribe(file).then(() => '', e => e.message);
                const text = await r;
                return {text, busy, progress};
              } catch(e) {
                return {error: e.message};
              }
            }""")

        bad = result({'name': 'no.mp3', 'mimeType': 'audio/mpeg', 'buffer': b'bad'})
        assert 'формат' in bad['error'], bad
        assert 'Речь не найдена' in result(sample(1))['error']
        assert '3 минут' in result(sample(181))['error']
        assert 'voice/tiny-q5.bin' not in requested
        assert 'Whisper' in result(sample(1, True))['error']
        assert set(SOURCES).issubset(requested)
        damage = False
        for name in files:
            res = result(str(Path(name).resolve()))
            assert 'error' not in res, res.get('error')
            assert res['text'] and os.environ.get('EXPECT', '').lower() in res['text'].lower()
            assert 'Дождитесь' in res['busy'] and len(res['progress']) >= 3
        assert not unexpected, unexpected
        browser.close()
        http.shutdown()
    print('PASS Web Audio, mobile CSP, WASM, damaged model, no external requests. Speech clips:', len(files))


if __name__ == '__main__':
    main(sys.argv[1:])
