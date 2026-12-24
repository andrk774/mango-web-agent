from pathlib import Path
import zipfile
src=Path(__file__).resolve().parent
public=src.parent/'public'
def read(name):return (public/name).read_text(encoding='utf-8')
html='''<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>Mango · Общая память</title><style>'''+read('pc16.css')+read('memory17.css')+'''</style></head>
<body class="pcLocal"><main id="memory-standalone"></main><script>'''+read('memory17.js').replace('</script','<\\/script')+'</script></body></html>'
# Never copy a personal vault, even when packaging locally using a populated checkout.
with zipfile.ZipFile(public/'Mango-Memory.zip','w',compression=8) as z:
    z.writestr('Mango-Memory/Mango-Memory.html',html)
    for name in ['README_RU.md','mango_memory.py','Vault/00 Inbox/','Vault/10 Projects/Mango-Forma.md','Vault/20 Memory/']:
        if name.endswith('/'):z.writestr('Mango-Memory/'+name,'')
        else:z.write(src/name,'Mango-Memory/'+name)
with zipfile.ZipFile(public/'Mango-Memory.zip') as z:assert z.testzip() is None

