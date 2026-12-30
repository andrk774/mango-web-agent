"""The local server must start without loading the optional numerical runtime."""
import asyncio
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))


def run():
    with tempfile.TemporaryDirectory() as tmp:
        os.environ['MANGO_DB']=str(Path(tmp)/'test.sqlite')
        os.environ['MANGO_WORKERS']='[]'
        import app
        assert 'numpy' not in sys.modules and 'openpyxl' not in sys.modules
        from fastapi.testclient import TestClient
        import brain10
        from control28 import host
        import documents, workspace6
        payload={'skill':'local-unique','text':'строка\n'*7500}
        with patch.object(brain10.shutil,'which',return_value=None):
            r=asyncio.run(brain10.local_tool(brain10.LocalText(**payload)))
        assert r['output']=='строка'
        with TestClient(app.app,base_url='http://127.0.0.1',client=('127.0.0.1',443)) as c:
            response=c.post('/agent/api/brain/tool',json=payload,headers={'X-Mango':'1'})
            assert response.status_code==200 and response.json()['output']=='строка',response.text[:160]
            assert c.post('/agent/api/brain/tool',json={'skill':'local-unique','text':'ч'*60001},headers={'X-Mango':'1'}).status_code in (400,422)
            for item in ('','service.html','artex.html'):
                with patch.object(host,'HERE',Path(tmp)):
                    body=c.get(host.BASE+item)
                    assert body.status_code==200 and 'в папку control28' in body.text
                    assert 'href="'+host.APK+'"' not in body.text
            with patch.object(host,'HERE',Path(tmp)):
                (Path(tmp)/host.APK).write_bytes(b'local-package-fixture')
                assert 'href="'+host.APK+'"' in c.get(host.BASE).text
                assert c.get(host.BASE+host.APK).content==b'local-package-fixture'
        print('PASS server startup, fallback to Playwright Node, request size and local Bridge package')
        for fmt in ('pdf','xlsx','docx'):
            data=documents.export({'title':'Магазин'},{'rows':[{'Продукт':'Манго','Цена':'980'}]},fmt)
            text=documents.parse('report.'+fmt,data)[1]
            assert 'Манго' in text,(fmt,text[:120])
        data=workspace6.convert('Лист','Продукт,Цена\nМанго,980','xlsx')
        assert 'Манго' in documents.parse('table.xlsx',data)[1]
        print('PASS PDF with Cyrillic glyphs, XLSX and DOCX round trips and workspace export')


if __name__=='__main__':
    run()
