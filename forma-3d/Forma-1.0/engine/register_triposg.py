"""Register only an explicitly installed TripoSG that can generate offline."""
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0,str(Path(__file__).resolve().parent))
import json
from hardware import HOME, vpython, detect, plan
from install_gpu import validate_generation

def register():
    root=HOME/'triposg'
    paths=[vpython(root),root/'src/triposg/pipelines/pipeline_triposg.py',root/'weights/model_index.json']
    if not all(p.is_file() for p in paths):
        raise ValueError(f'Подготовьте env, src и weights в {root}. См. TRIPOSG_RU.md')
    files={str(p.relative_to(root)):p.stat().st_size for p in (root/'weights').rglob('*')
           if p.is_file() and '.cache' not in p.parts}
    if not all(files.values()) or not any(p.endswith('.safetensors') for p in files):
        raise ValueError('Нет полного набора весов TripoSG')
    routes,states=plan(detect(),{'triposg':True},'triposg')
    kind,card=routes[0]
    if kind!='triposg':raise ValueError(states['triposg']['reason'])
    validate_generation(vpython(root),kind,card)
    tmp=root/'ready.tmp'
    tmp.write_text(json.dumps(dict(api=1,kind=kind,weights=files)),encoding='utf8')
    tmp.replace(root/'ready.json')
    print('TripoSG прошёл пробную генерацию. Нажмите «Обновить данные» в Forma.')

if __name__=='__main__':
    try:register()
    except Exception as exc:sys.exit('TripoSG не зарегистрирован. '+str(exc))
