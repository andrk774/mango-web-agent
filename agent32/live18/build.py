from pathlib import Path
import json, zipfile
src=Path(__file__).resolve().parent
public=src.parent/'public'
def read(file):return (src/file).read_text(encoding='utf8')
layout='<style>'+read('style.css')+'</style>'+read('layout.html')
js=read('actor.bundle.js')+'\n'+read('portable.js')+'\n'+read('core.js').replace('LAYOUT_HERE',json.dumps(layout,ensure_ascii=False))
(public/'live18.js').write_text(js,encoding='utf8')
html='''<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; connect-src ws://127.0.0.1:4455; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; form-action 'none'; base-uri 'none'">
<title>Mango Live · Запись и эфир</title><style>body{margin:0;background:#101218}main{max-width:1340px;margin:0 auto}</style></head><body><main id="mango-live"></main>
<script>'''+js.replace('</script','<\\/script')+'</script></body></html>'
with zipfile.ZipFile(public/'Mango-Live.zip','w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('Mango-Live/Mango-Live.html',html)
 z.write(src/'README_RU.md','Mango-Live/README_RU.md')
with zipfile.ZipFile(public/'Mango-Live.zip') as z:assert not z.testzip()
print('Live',len(html),'bytes')
