"""No network or browser session. Apply exactly one queued Mango Local request."""
from pathlib import Path
import sys,json
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parent/'engine'),str(here)]
from local_weights import offline
offline()
from PIL import Image
from check_mesh import inspect
from cpu import photo_main,text_main
from glb import encode

def main():
    target=Path(sys.argv[1])
    level=sys.argv[2]
    args=sys.argv[3:]
    out=target/'partial.json'
    common=['--refine','--out',str(out)]
    if args==['--prompt']:
        from infer import generate
        text=sys.stdin.buffer.read(1500).decode('utf8')
        if '\0' in text or not 1<=len(text)<=300:raise ValueError('Invalid prompt')
        grid,steps,size={'quick':(64,16,1024),'fine':(72,28,2048),'hd':(96,48,2048)}[level]
        sys.argv=[sys.argv[0],*common,'--text='+text,'--steps',str(steps),'--grid',str(grid),'--atlas',str(size)]
        text_main(generate)
    else:
        from photo import generate
        grid,size={'quick':(96,1024),'fine':(160,2048),'hd':(256,2048)}[level]
        for file in args[1::2]:
            with Image.open(file) as im:
                if im.format not in ('JPEG','PNG','WEBP') or im.width*im.height>16777216 or min(im.size)<16:raise ValueError('Invalid picture')
                im.verify()
        sys.argv=[sys.argv[0],*args,*common,'--grid',str(grid),'--atlas',str(size),'--adaptive','--detail']
        if len(args)>2:sys.argv.extend(['--fusion','volume'])
        else:sys.argv.extend(['--novel','auto','--compare'])
        photo_main(generate)
    metrics=inspect(out)
    metrics['name']='model.forma.json'
    data=json.loads(out.read_bytes())
    metrics['ranking']=data.get('novel',{}).get('ranking')
    metrics['glb']=encode(data,target/'partial.glb')
    out.rename(target/metrics['name'])
    (target/'partial.glb').rename(target/'model.glb')
    with (target/'metrics.json').open('x',encoding='utf8') as f:
        json.dump(metrics,f,ensure_ascii=False,allow_nan=False)
if __name__=='__main__':main()
