"""Generate the same standalone offline workspace for Windows, browser cache and Android."""
import base64
import hashlib
import json
from pathlib import Path

public = Path(__file__).resolve().parent / 'public'


def build():
    source = lambda name: (public / name).read_text(encoding='utf-8')
    tools = [(s['tool'],s['name']) for s in json.loads(source('skills14.json')) if s.get('tool')]
    # Ship only the synchronous formatters. Old Android WebViews may not parse
    # modern syntax in the optional imports, storage and GitHub adapters.
    shared = source('skills14.js')
    run = shared[shared.index('  function csv('):shared.index('  function material(')]
    script = run+'\n;const localTools='+json.dumps(tools,ensure_ascii=False)+';\n'+source('offline3211.js')
    assert '</script' not in script.lower()
    digest = base64.b64encode(hashlib.sha256(script.encode('utf-8')).digest()).decode()
    return (source('offline3211.template.html').replace('HASH3211', digest)
            .replace('/*STYLES*/',source('offline3211.css')).replace('/*LOGIC*/',script))


if __name__=='__main__':
    (public/'offline3211.html').write_bytes(build().encode('utf-8'))
