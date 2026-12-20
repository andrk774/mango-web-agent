"""Adapters to locally provisioned Pixal3D and TripoSF. No downloads or shell commands."""
from pathlib import Path
import argparse, json, math, os, runpy, struct, sys, tempfile
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import hardware as hw
from local_weights import offline

LABELS={'pixal':'Pixal3D','pixal_mv':'Pixal3D · ракурсы','triposf':'TripoSF'}
VIEWS={'image':(1,0),'right':(0,1),'back':(-1,0),'left':(0,-1)}
LIMIT=96*1024**2

def directory(kind):
    return hw.HOME/('triposf' if kind=='triposf' else 'pixal3d')

def prerequisites(kind):
    root=directory(kind)
    if kind=='triposf':
        return [root/'src/inference.py',root/'src/configs/TripoSFVAE_1024.yaml',
                root/'src/ckpts/pretrained_TripoSFVAE_256i1024o.safetensors']
    suffix='_mv' if kind=='pixal_mv' else ''
    return [root/f'src/inference{suffix}.py',root/f'weights/pipeline{suffix}.json']

def inventory(kind):
    root=directory(kind)
    base=root/('src/ckpts' if kind=='triposf' else 'weights')
    paths=prerequisites(kind)+[p for p in base.rglob('*.safetensors') if '.cache' not in p.parts]
    if not any(p.suffix=='.safetensors' for p in paths):raise ValueError('Missing weights')
    return {p.relative_to(root).as_posix():[p.stat().st_size,p.stat().st_mtime_ns] for p in paths}

def installed(kind):
    root=directory(kind)
    try:
        data=json.loads((root/(kind+'.ready.json')).read_bytes())
        return (hw.vpython(root).is_file() and data.get('engine')==kind and data['files']==inventory(kind))
    except (OSError,KeyError,ValueError,TypeError,AttributeError):return False

def choose(cards,kind,probe=False):
    # Conservative admission threshold, not a guarantee of successful inference.
    ready=[c for c in cards if c['cuda'] and c['total']>=12000 and (c['free'] or 0)>=11000]
    if not ready:return None,'Нужно от 12 ГБ CUDA и 11 ГБ свободной видеопамяти'
    if not probe and not installed(kind):return None,'Нет проверенной установки'
    return max(ready,key=lambda c:(c['free'],c['total'])),''

def describe(cards):
    return {k:dict(name=v,reason=choose(cards,k)[1]) for k,v in LABELS.items()}

def camera_rig(names,fov=35):
    if not 10<=fov<=90 or 'image' not in names or len(set(names))<2 or not set(names)<=VIEWS.keys():
        raise ValueError('Expected front and orthogonal views')
    angle=math.radians(fov)
    # Object spans 82% of the image. Blender camera axes: right, up, backwards.
    d=.5/(.82*math.tan(angle*.5))
    frames=[]
    for name,(x,y) in VIEWS.items():
        if name in names:
            frames.append(dict(file_path=name+'.png',transform_matrix=[
                [x,0,y,y*d],[y,0,-x,-x*d],[0,1,0,0],[0,0,0,1]]))
    return dict(camera_angle_x=angle,mesh_scale=1.,frames=frames)

def prepare_views(files,tmp,fov):
    from PIL import Image
    from finish import foreground
    objects={}
    for key,p in files.items():
        obj=foreground(p,True,2048)
        if not obj.getbbox():raise ValueError('Empty image')
        objects[key]=obj
    # Match height across views and retain width/depth ratio, without stretching.
    scale=min(.82,.82/max(o.width/o.height for o in objects.values()))
    for key,o in objects.items():
        h=max(1,round(1024*scale))
        w=max(1,round(h*o.width/o.height))
        im=Image.new('RGBA',(1024,1024))
        im.paste(o.resize((w,h),Image.Resampling.LANCZOS),((1024-w)//2,(1024-h)//2))
        im.save(tmp/(key+'.png'))
    (tmp/'transforms.json').write_text(json.dumps(camera_rig(files,fov)),encoding='utf8')

def inspect_glb(p,require_pbr=False):
    if not 28<=p.stat().st_size<=LIMIT:raise ValueError('Unsupported GLB size')
    with p.open('rb') as f:
        magic,ver,n,sz,tag=struct.unpack('<4sIII4s',f.read(20))
        if magic!=b'glTF' or ver!=2 or tag!=b'JSON' or n!=p.stat().st_size or not 0<sz<=min(n-28,8_000_000):
            raise ValueError('Invalid GLB')
        obj=json.loads(f.read(sz))
        binary,tag=struct.unpack('<I4s',f.read(8))
        if tag!=b'BIN\x00' or sz+28+binary!=n:raise ValueError('Invalid BIN')
    if len(obj['buffers'])!=1 or any('uri' in x for x in obj['buffers']+obj.get('images',[])):raise ValueError('External dependency')
    faces=verts=0
    for m in obj['meshes']:
        for prim in m['primitives']:
            if prim.get('mode',4)!=4:raise ValueError('Triangles required')
            pos=obj['accessors'][prim['attributes']['POSITION']]['count']
            verts+=pos
            count=obj['accessors'][prim['indices']]['count'] if 'indices' in prim else pos
            if count%3:raise ValueError('Invalid triangle indices')
            faces+=count//3
    if not 0<faces<=2_000_000 or not 3<=verts<=1_500_000:raise ValueError('Invalid geometry')
    if require_pbr:
        def valid_material(prim):
            if 'TEXCOORD_0' not in prim['attributes'] or 'material' not in prim:return False
            try:
                m=obj['materials'][prim['material']]['pbrMetallicRoughness']
                ids=[m[k]['index'] for k in ('baseColorTexture','metallicRoughnessTexture')]
                src=[obj['textures'][i]['source'] for i in ids if type(i) is int and i>=0]
                return len(set(src))==2 and all(type(i) is int and i>=0 and 'bufferView' in obj['images'][i] for i in src)
            except (KeyError,IndexError,TypeError):return False
        if not all(valid_material(p) for mesh in obj['meshes'] for p in mesh['primitives']):
            raise ValueError('Missing PBR maps')
    return dict(vertices=verts,triangles=faces,textures=len(obj.get('images',[])))

def geometry(src,dest):
    """Isolate only vertices and triangles, ignoring references to other files."""
    if src.stat().st_size>LIMIT:raise ValueError('OBJ too large')
    v=f=0
    with src.open(encoding='utf8',errors='replace') as r,dest.open('x',encoding='ascii') as out:
        for line in r:
            row=line.partition('#')[0].split()
            if not row:continue
            if row[0]=='v':
                pt=list(map(float,row[1:4]))
                if len(pt)!=3 or not all(math.isfinite(x) for x in pt):raise ValueError('Invalid vertex')
                v+=1
                print('v',*pt,file=out)
            if row[0]=='f':
                if len(row)!=4:raise ValueError('Triangulate OBJ before reconstruction')
                ids=[int(c.split('/')[0]) for c in row[1:]]
                ids=[i if i>=0 else v+i+1 for i in ids]
                if len(set(ids))!=3 or not 1<=min(ids)<=max(ids)<=v:raise ValueError('Invalid indices')
                print('f',*ids,file=out)
                f+=1
    if not f:raise ValueError('Missing geometry')
    return dict(vertices=v,triangles=f)

def command(kind,card,out,files,fov=35):
    cmd=[str(hw.vpython(directory(kind))),'-X','utf8','-u',str(HERE/'native.py'),kind,
         '--gpu',card['uid'],'--out',str(out),'--fov',str(fov)]
    for key,p in files.items():
        if key not in (*VIEWS,'obj'):raise ValueError('Unknown input')
        cmd+=['--'+key,str(p)]
    return cmd

def calculate(kind,card,out,files,fov):
    os.environ.update(CUDA_VISIBLE_DEVICES=card,HF_HUB_DISABLE_TELEMETRY='1',HF_HUB_OFFLINE='1',
                      TRANSFORMERS_OFFLINE='1',ATTN_BACKEND='sdpa')
    offline()
    import torch
    if not torch.cuda.is_available():raise RuntimeError('CUDA unavailable')
    free,total=torch.cuda.mem_get_info(0)
    if total//1048576<12000 or free//1048576<11000:raise RuntimeError('VRAM low')
    root=directory(kind)
    os.chdir(root/'src')
    sys.path.insert(0,str(root/'src'))
    with tempfile.TemporaryDirectory(prefix='forma-native-',dir=out.parent) as d:
        tmp=Path(d)
        if kind=='triposf':
            geometry(files['obj'],tmp/'surface.obj')
            print('Расчёт · реконструкция TripoSF',flush=True)
            sys.argv=['inference.py','--mesh-path',str(tmp/'surface.obj'),'--output-dir',d,
                      '--config',str(root/'src/configs/TripoSFVAE_1024.yaml')]
            runpy.run_path(str(root/'src/inference.py'),run_name='__main__')
            geometry(tmp/'surface_reconstruction.obj',tmp/'out.obj')
            (tmp/'out.obj').replace(out)
        else:
            multi=kind=='pixal_mv'
            native=runpy.run_path(str(prerequisites(kind)[0]),run_name='forma_pixal')
            options=dict(output_path=str(tmp/'out.glb'),model_path=str(root/'weights'),seed=17,
                         low_vram=free//1048576<22000,resolution=1024 if free//1048576<22000 else 1536)
            if multi:
                prepare_views(files,tmp,fov)
                options['views_dir']=d
            else:options['image_path']=str(files['image'])
            print('Расчёт · '+LABELS[kind],flush=True)
            native['run_inference'](**options)
            inspect_glb(tmp/'out.glb')
            (tmp/'out.glb').replace(out)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('engine',choices=LABELS)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--gpu',required=True)
    p.add_argument('--fov',type=int,default=35,choices=range(10,91))
    for key in (*VIEWS,'obj'):p.add_argument('--'+key,type=Path)
    a=p.parse_args()
    files={k:getattr(a,k).resolve() for k in (*VIEWS,'obj') if getattr(a,k)}
    calculate(a.engine,a.gpu,a.out.resolve(),files,a.fov)
