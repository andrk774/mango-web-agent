"""Opt-in registration: execute a genuine offline inference before enabling Auto."""
from pathlib import Path
import argparse, json, subprocess, sys, tempfile
sys.path.insert(0,str(Path(__file__).resolve().parent))
import native
import hardware as hw

def register(kind):
    root=native.directory(kind)
    card,reason=native.choose(hw.detect(),kind,probe=True)
    if reason:raise RuntimeError(reason)
    if not hw.vpython(root).is_file():raise FileNotFoundError(hw.vpython(root))
    files=native.inventory(kind)
    with tempfile.TemporaryDirectory(prefix='probe-') as temp:
        d=Path(temp)
        example=hw.HERE.parent/'examples'
        if kind=='triposf':
            source=d/'sample.obj'
            source.write_text('v -1 -1 0\nv 1 -1 0\nv 0 1 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 3 1 4\n')
            inputs={'obj':source}
        elif kind=='pixal_mv':inputs={'image':example/'pawn/front.png','right':example/'pawn/90.png'}
        else:inputs={'image':example/'corgi-input.png'}
        out=d/('result.obj' if kind=='triposf' else 'result.glb')
        subprocess.run(native.command(kind,card,out,inputs),check=True,timeout=3600)
        result=native.geometry(out,d/'check.obj') if kind=='triposf' else native.inspect_glb(out)
        if result['triangles']<4:raise ValueError('Проверка сетки не пройдена')
        if kind!='triposf' and not result['textures']:raise ValueError('Нет текстуры')
    tmp=root/(kind+'.ready.tmp')
    tmp.write_text(json.dumps(dict(engine=kind,files=files,sample=result)))
    tmp.replace(root/(kind+'.ready.json'))
    print(native.LABELS[kind],result)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('kind',choices=native.LABELS)
    try:register(p.parse_args().kind)
    except Exception as exc:sys.exit('Проверка не пройдена. '+str(exc))
