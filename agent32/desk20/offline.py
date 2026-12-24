"""Single-file Mango browser tools, including local PDF and Office readers."""
from pathlib import Path
import base64
from .bundle import WORK,PUBLIC,js


def edition(target=None):
    js()
    def blob(path):
        encoded=base64.b64encode((PUBLIC/path).read_bytes()).decode('ascii')
        return "URL.createObjectURL(new Blob([Uint8Array.from(atob('"+encoded+"'),c=>c.charCodeAt(0))],{type:'application/javascript'}))"
    def source(path):
        return (PUBLIC/path).read_text(encoding='utf-8').replace('</script','<\\/script')
    html="""<!doctype html><html lang="ru"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src blob: data:; media-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
    <title>Mango Desktop · Без сети</title><style>body{margin:0;background:#0b1323}main{max-width:1440px;margin:auto;padding:clamp(4px,1.35vw,22px)}</style></head>
    <body><main data-offline id="mango-desktop"></main><script>
    const mangoPdf=document.getElementById('mango-desktop').dataset;
    mangoPdf.pdf="""+blob('pdf.min.mjs')+";\nmangoPdf.worker="+blob('pdf.worker.min.mjs')+""";
    </script><script>"""+source('zip93.js')+'</script><script>'+source('desktop20.js')+'</script></body></html>'
    target=target or WORK/'Mango-Desktop.html'
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(html,encoding='utf-8')


if __name__=='__main__':
    edition()
