"""Isolated CUDA inference. This module runs inside the matching optional venv."""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import argparse, gc, json, os, sys, threading, time
from pathlib import Path
from hardware import HOME, LIMITS, LABELS
from local_weights import offline

def environment(engine,identity):
    if identity:os.environ['CUDA_VISIBLE_DEVICES']=identity
    os.environ.update(HF_HUB_DISABLE_TELEMETRY='1',PYTORCH_CUDA_ALLOC_CONF='expandable_segments:True')
    offline()
    root=HOME/engine
    sys.path.insert(0,str(root/'src'/('hy3dshape' if engine=='hunyuan' else '')))
    return root

def check_device(torch,engine):
    if not torch.cuda.is_available():raise RuntimeError('CUDA unavailable')
    if engine=='trellis' and torch.cuda.get_device_capability(0)[0]<8:raise RuntimeError('Ampere required')
    free,total=torch.cuda.mem_get_info(0)
    required,available=LIMITS[engine]
    if total//1048576<required or free//1048576<available:raise RuntimeError('VRAM low')
    torch.empty(1,device='cuda').fill_(1)
    torch.cuda.synchronize()

def pipeline_class(engine):
    if engine=='hunyuan':
        from hy3dshape import Hunyuan3DDiTFlowMatchingPipeline
        return Hunyuan3DDiTFlowMatchingPipeline
    # Use the local cutout of the input image. No separate background-removal weights.
    from trellis2.pipelines import Trellis2ImageTo3DPipeline,rembg
    rembg.FormaInput=lambda:None
    return Trellis2ImageTo3DPipeline

def run_hunyuan(cls,torch,root,image,grid):
    from PIL import Image
    import numpy as np
    folder=root/'weights'/'hunyuan3d-dit-v2-1'
    pipe=cls.from_single_file(str(folder/'model.fp16.ckpt'),str(folder/'config.yaml'),
                              device='cuda',dtype=torch.float16,use_safetensors=False)
    # Leave an alpha border even for a cropped rectangular object.
    padded=Image.new('RGBA',(image.width+4,image.height+4))
    padded.paste(image,(2,2))
    print('Расчёт формы · Hunyuan3D 2.1',flush=True)
    mesh=pipe(image=padded,num_inference_steps={96:20,160:30,224:40,256:50,320:50}[grid],
              octree_resolution={96:192,160:256,224:320,256:384,320:512}[grid],
              generator=torch.Generator(device='cuda').manual_seed(17),output_type='trimesh')[0]
    if mesh is None:raise ValueError('No surface')
    target=280000 if grid==320 else 180000
    if len(mesh.faces)>target:mesh=mesh.simplify_quadric_decimation(face_count=target)
    v=np.asarray(mesh.vertices,dtype=np.float32)
    return v,np.asarray(mesh.faces),np.full(v.shape,172,np.uint8)

def run_trellis(cls,torch,root,image,grid):
    from PIL import Image
    import numpy as np
    pipe=cls.from_pretrained(str(root/'weights'),config_file='forma.json')
    pipe.cuda()
    side=max(image.size)
    rgb=Image.new('RGB',(side,side))
    rgb.paste(image,((side-image.width)//2,(side-image.height)//2),image)
    print('Расчёт формы и цвета · TRELLIS.2',flush=True)
    model=pipe.run(rgb,seed=17,preprocess_image=False,
                   pipeline_type='512' if grid<=160 else '1536_cascade' if grid==320 else '1024_cascade')[0]
    target={96:42000,160:85000,224:130000,256:180000,320:280000}[grid]
    if len(model.faces)>target:model.simplify(target)
    colors=model.query_vertex_attrs()[:,model.layout['base_color']].float().cpu().numpy()
    pos=model.vertices.float().cpu().numpy()[:,[0,2,1]].copy()
    pos[:,2]*=-1
    if not np.isfinite(colors).all():raise ValueError('Nonfinite colours')
    return pos,model.faces.cpu().numpy(),np.rint(np.clip(colors,0,1)*255).astype(np.uint8)

def raw_mesh(engine,grid,v,f,c):
    import numpy as np
    from geometry import repair
    if (v.ndim!=2 or v.shape[1]!=3 or not 3<=len(v)<=500000 or c.shape!=v.shape
        or f.ndim!=2 or f.shape[1]!=3 or not 1<=len(f)<=350000 or not np.issubdtype(f.dtype,np.integer)
        or f.min()<0 or f.max()>=len(v) or not np.isfinite(v).all() or not np.isfinite(c).all()):
        raise ValueError('Invalid GPU output')
    a,b,d=v[f].transpose(1,0,2)
    ok=np.linalg.norm(np.cross(b-a,d-a),axis=1)>1e-12
    f=f[ok]
    if not len(f):raise ValueError('No surface')
    if np.einsum('ij,ij->',a[ok],np.cross(b[ok],d[ok]))<0:f=f[:,[0,2,1]]
    used,inv=np.unique(f,return_inverse=True)
    return repair(dict(format='forma/1',source=LABELS[engine]+' · фото',grid=grid,steps=0,seed=17,
                      colorEncoding='srgb',positions=np.round(v[used].astype(float),7).ravel().tolist(),
                      triangles=inv.ravel().tolist(),colors=c[used].ravel().tolist()))

def watch(path):
    while path.is_file():time.sleep(.5)
    os._exit(125)

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--engine',choices=list(LIMITS),required=True)
    p.add_argument('--gpu')
    p.add_argument('--probe',action='store_true')
    p.add_argument('--watch',type=Path)
    p.add_argument('--out',type=Path)
    for k in ('image','right','back','left'):p.add_argument('--'+k,type=Path)
    p.add_argument('--grid',type=int,default=160,choices=(96,160,224,256,320))
    p.add_argument('--atlas',type=int,default=1024,choices=(0,1024,2048,4096))
    p.add_argument('--fusion',choices=['neural'])
    p.add_argument('--keep-background',action='store_true')
    p.add_argument('--refine',action='store_true')
    p.add_argument('--detail',action='store_true')
    p.add_argument('--relief',type=int,choices=range(101),default=0)
    p.add_argument('--keep-parts',action='store_true')
    o=p.parse_args()
    if o.watch:threading.Thread(target=watch,args=(o.watch,),daemon=True).start()
    root=environment(o.engine,o.gpu)
    import torch, xatlas
    from finish import enhance,foreground,has_mask
    check_device(torch,o.engine)
    cls=pipeline_class(o.engine)
    if o.probe:
        print(LABELS[o.engine],torch.cuda.get_device_name(0),'OK')
        return
    print('Подготовка · '+LABELS[o.engine],flush=True)
    views={k:foreground(path,not o.keep_background,max(1024,o.atlas))
           for k,path in dict(front=o.image,right=o.right,back=o.back,left=o.left).items() if path}
    if len(views)>1 and not all(map(has_mask,views.values())):raise ValueError('Missing mask')
    fn=run_trellis if o.engine=='trellis' else run_hunyuan
    with torch.inference_mode():
        arrays=fn(cls,torch,root,views['front'],o.grid)
    gc.collect()
    torch.cuda.empty_cache()
    mesh=raw_mesh(o.engine,o.grid,*arrays)
    if o.engine=='trellis' and len(views)==1:views={}
    mesh=enhance(mesh,views,o.atlas,clean=not o.keep_parts,refine=o.refine,detail=o.detail,relief=o.relief)
    with o.out.open('x',encoding='utf8') as f:
        json.dump(mesh,f,ensure_ascii=False,separators=(',',':'),allow_nan=False)
if __name__=='__main__':main()
