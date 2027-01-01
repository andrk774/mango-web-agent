"""Check actual bundled speech recognition offline, including cancellation.

Pass a local mono 16 kHz little-endian float32 PCM file with Russian speech.
Example using a synthetic test phrase with no recorded personal data:

espeak-ng -v ru -s 125 -w speech.wav "Один, два, три. Проверка. Сегодня хорошая погода. Добрый день. Москва, Россия."
ffmpeg -i speech.wav -f f32le -ar 16000 -ac 1 spoken.raw
python3 -B qa/ui_speech382.py spoken.raw --expect 'один два три'

"""
import argparse
import os
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CSP = ("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
       "connect-src 'self' blob: data:; worker-src 'self' blob:")
ASSETS = {'video-speech382.js', 'video-vosk382.js', 'video-ru382.tar.gz'}


def test(pcm, expect):
    tamper = False

    class Local(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            name = self.path[1:]
            if self.path == '/':
                data = b'<!doctype html><meta charset="utf-8"><script src="video-speech382.js"></script>'
                mime = 'text/html'
            elif name == 'spoken.raw':
                data = pcm
                mime = 'application/octet-stream'
            elif name in ASSETS:
                data = (ROOT / 'app' / name).read_bytes()
                mime = 'text/javascript' if name.endswith('.js') else 'application/gzip'
                if tamper and name == 'video-vosk382.js':
                    data = b'// damaged'
            else:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Security-Policy', CSP)
            self.send_header('Content-Type', mime)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    with ThreadingHTTPServer(('127.0.0.1', 0), Local) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = 'http://127.0.0.1:%d/' % server.server_port
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        page = browser.new_page()
        outside, errors = [], []
        page.on('request', lambda req: outside.append(req.url)
                if not req.url.startswith((origin, 'blob:', 'data:')) else None)
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.on('console', lambda msg: print(msg.text[:240], flush=True))
        try:
            page.goto(origin)
            page.evaluate("""async () => {
              window.speech = new Float32Array(await (await fetch('spoken.raw')).arrayBuffer());
              window.test = MangoSpeech382.recognize;
            }""")
            assert page.evaluate("""async () => {
              const ctrl = new AbortController();
              ctrl.abort();
              return test(speech, {signal: ctrl.signal}).then(()=>false, e=>e.name==='AbortError');
            }""")
            cues = page.evaluate("""async () => {
              return test(speech, {onProgress: msg=>console.log(msg)});
            }""")
            print(cues, flush=True)
            assert cues and any('а' <= c <= 'я' for row in cues for c in row['text'])
            if expect:
                assert expect in ' '.join(cue['text'] for cue in cues)
            prev = 0
            for row in cues:
                assert prev <= row['start'] < row['end'] <= len(pcm)/64000
                prev = row['end']
            assert page.evaluate("""async () => {
              const ctrl = new AbortController();
              const op = test(speech, {signal:ctrl.signal, onProgress:msg=>{
                if(msg.includes('%'))ctrl.abort();
              }});
              return op.then(()=>false, e=>e.name==='AbortError');
            }""")
            assert page.evaluate('test(new Float32Array(32000))') == []
            tamper = True
            assert page.evaluate("""async () =>
                test(speech).then(()=>false,e=>e.message.includes('целостность'))""")
            assert not outside and not errors, (outside, errors)
            print('PASS Russian Vosk, word timing, silence, abort before and after load, integrity, CSP, offline')
        finally:
            browser.close()
            server.shutdown()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pcm', type=Path)
    parser.add_argument('--expect', help='An expected phrase from the supplied audio')
    args = parser.parse_args()
    test(args.pcm.read_bytes(), args.expect)
