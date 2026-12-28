"""Pack the pinned official Sculta release for both network-free and file: WebViews."""
import base64
import hashlib
import json
from pathlib import Path
import sys
import zipfile

root = Path(__file__).resolve().parents[1]


def verify(data, sha):
    if hashlib.sha256(data).hexdigest() != sha:
        raise ValueError('Неверная версия Sculta')
    return data


def pack(package, windows):
    wasm = verify((package/'wasm/sculta.wasm').read_bytes(),
                  '1392ba0f5ca80f8e6409fd5624d656767a8a93ff405be5dfcacc371529299416')
    library = verify((package/'lib/edge.mjs').read_bytes(),
                     'e0cb1523e63b132c67ea8aef970b1503c94714060780b6fcc742036b2e98266d')
    verify(windows.read_bytes(),'34cb428eb7bfc8f0e9391e2efd12511395beeaa3183711d9cf2ead05947faf47')
    with zipfile.ZipFile(windows) as archive:
        (root/'app/sculta.exe').write_bytes(archive.read('sculta.exe'))
    # Adapt the ES module as a worker-local factory. Its only WASM source is the bundled bytes.
    code = library.decode().replace('\nexport ', '\n').replace('import.meta.url', 'self.location.href')
    notice = ('Sculta 0.5.1 · wrong-nebula · GPL-3.0-or-later\n'
              'https://github.com/wrong-nebula/sculta/tree/v0.5.1\n'
              'Mango 37.5 · адаптация загрузчика для локального запуска. Исходники и сборка\n'
              'https://github.com/andrk774/mango-web-agent/tree/mango-37.5/workshop-37.1/Source\n\n')
    notice += (root/'licenses/Sculta-GPL-3.0.txt').read_text()
    js = ('// Sculta v0.5.1, GPL-3.0-or-later. Mango worker adaptation, 2026-12-28.\n'
          'const scultaNotice = '+json.dumps(notice, ensure_ascii=False)+';\n'
          'async function loadMangoSculta(){\n'+code+'\n'
          'const binary = atob("'+base64.b64encode(wasm).decode()+'");\n'
          'const bytes = new Uint8Array(binary.length);\n'
          'for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);\n'
          'return loadSculta(bytes);\n}\n')
    (root/'app/sculta375.js').write_bytes(js.encode())


if __name__ == '__main__':
    pack(Path(sys.argv[1]),Path(sys.argv[2]))
