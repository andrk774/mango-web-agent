"""Build the three local tools without a server, cookies or API dependencies."""

from base64 import b64encode
from hashlib import sha256
from pathlib import Path

root = Path(__file__).resolve().parent


def src(name):
    return (root / "public" / name).read_text()


def part(file, start, end):
    return start + src(file).split(start, 1)[1].split(end, 1)[0]


def build():
    js = "\n".join(
        [
            "'use strict';",
            part("ui.js", "const esc=", "const modes="),
            part("plugins6.js", "Object.assign(paths,", "const p6Button"),
            part("video.js", "function mvDownload", "function mvTop"),
            part("tools6.js", "function p6Parse", "const p6Slides"),
            "let p6Dirty = () => false, p6Cleanup = () => {};",
            src("network8.js"),
            src("network93.js"),
            src("router7.js"),
            src("android8.js"),
            src("office9.js"),
            """const host=document.querySelector('#p6tool');
        const select=(key)=>{
          if(p6Dirty()&&!confirm('Выйти без сохранения?'))return;
          p6Cleanup();p6Cleanup=()=>{};p6Dirty=()=>false;
          for(const b of document.querySelectorAll('[data-local]'))b.classList.toggle('primary',b.dataset.local===key);
          host.replaceChildren();
          if(key==='android')androidStudio8(host);else if(key==='office9')officeStudio9(host);else mangoRouter7(host);
        };
        document.querySelectorAll('[data-local]').forEach(b=>b.onclick=()=>select(b.dataset.local));
        document.querySelector('#theme').onclick=()=>document.body.classList.toggle('dark');
        document.body.classList.toggle('dark',matchMedia('(prefers-color-scheme: dark)').matches);
        select(location.hash.endsWith('/office9')||location.search.includes('tool=office9')?'office9':location.hash.endsWith('/android')||location.search.includes('tool=android')?'android':'routers');
        window.addEventListener('beforeunload',e=>{ if(p6Dirty()){e.preventDefault();e.returnValue='';}});""",
        ]
    )
    assert "</script" not in js.lower()
    digest = b64encode(sha256(js.encode()).digest()).decode()
    library=src('pptxgen.bundle.js').split('//# sourceMappingURL')[0]
    assert '</script' not in library.lower()
    library_hash=b64encode(sha256(library.encode()).digest()).decode()
    css = "\n".join(
        src(name) for name in ("style.css", "plugins6.css", "plus.css", "router7.css", "network8.css","network93.css","office9.css")
    )
    return f"""<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="mango-offline-9" content="1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-{digest}' 'sha256-{library_hash}'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mango 9 · Автономные инструменты</title>
<style>{css}
#plugins6{{max-width:1060px;margin:0 auto;padding:clamp(14px,4vw,36px)}}
#offline8{{padding-bottom:16px;margin-bottom:20px;border-bottom:1px solid var(--line)}}
</style></head>
<body><div id="plugins6">
<div id="offline8"><div class="p6eyebrow">MANGO WEB AGENT 9 · АВТОНОМНЫЙ РЕЖИМ</div>
<div class="row"><button data-local="routers">Mango Router</button><button data-local="android">Android</button><button data-local="office9">Office</button><button id="theme">Тема</button></div>
<p>Открыта автономная копия. Чтобы вернуться на сервер, обновите страницу при наличии связи.</p></div>
<div id="p6tool"></div>
<noscript>Откройте файл в браузере с поддержкой JavaScript.</noscript></div>
<script>{library}</script><script>{js}</script>
<!-- {(root / "LICENSE").read_text()}
{(root / "assets/pptx-LICENSE").read_text()}
{(root / "assets/jszip-LICENSE").read_text()} --></body></html>"""


if __name__ == "__main__":
    page = build()
    (root / "public/router-offline.html").write_text(page)
    (root / "work").mkdir(exist_ok=True)
    (root / "work/Mango-Offline.html").write_text(page)
