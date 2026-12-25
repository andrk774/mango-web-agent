from pathlib import Path
import sys,os,tempfile
q=Path(__file__).resolve().parents[1];sys.path.insert(0,str(q/'app'))
from server import *
from PIL import Image,ImageDraw,ImageFont
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)/'demo';shutil.copytree(q/'demo',root)
    p=Project(root);app=Workshop(p,models=[Path(os.environ['W'])/'desktop/models/qwen.gguf'])
    def do(op,**kw):return app.dispatch(app.key,op,dump(kw))
    task=do('create',title='Mango')
    item=do('state')['tasks'][task['id']]
    do('save',**task,files=['index.html','list.csv'],token=item['token'])
    a=do('prepare',action='bench',q='Напиши только одно слово Манго',include=[],**task)
    assert 'крыше' not in a['context'] and 'Кабель' not in a['context']
    r=do('run',nonce=a['nonce']);print(r,flush=True);assert r['answers'][0]['body']
    assert r['answers'][0]['peakMiB']>0
    a=do('prepare',action='bench',q='test',suite=True,**task)
    stats=do('run',nonce=a['nonce'])['answers']
    assert len(stats)==2 and all('passed' in v for v in stats),stats
    for item in stats:print(item['body'][:200])
    print('suite',[(v['kind'],v['peakMiB'],v['seconds'],v['passed']) for v in stats])
    img=Image.new('RGB',(650,100),'white');ImageDraw.Draw(img).text((36,12),'Mango Studio',font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',55),fill='black')
    raw=io.BytesIO();img.save(raw,format='PNG')
    assert 'Mango' in extract(raw.getvalue(),'eng');print('OCR eng OK')
    broken=root/'sample.json';before='{"ready": true,}';broken.write_text(before)
    token=do('state')['tasks'][task['id']]['token']
    do('save',**task,files=['sample.json'],token=token)
    nonce=do('prepare',action='repair',file='sample.json',**task)['nonce']
    r=do('run',nonce=nonce)
    assert not r['original']['ok'] and 0<len(r['attempts'])<=2 and broken.read_text()==before
    print('JSON repair attempts',len(r['attempts']),'offered',repr(r['body'])[:100])
    if r['body']:
        json.loads(r['body'])
        nonce=do('prepare',action='patch',files={r['file']:{'from':r['original']['sha'],'body':r['body']}},**task)['nonce']
        assert do('run',nonce=nonce)['changed']==1
        assert broken.read_text()==r['body']
