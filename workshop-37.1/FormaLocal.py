"""Mango Forma 3D · offline adapters. Run in a trusted, preconfigured local environment."""
from pathlib import Path
import argparse,os,json,sys,runpy,shutil,subprocess,importlib.util,struct
HERE=Path(__file__).resolve().parent
SPECS={
 'shape20':('hy3dgen/shapegen/pipelines.py',['hunyuan3d-dit-v2-0/model.fp16.safetensors','hunyuan3d-dit-v2-0/config.yaml'],0),
 'shape':('hy3dshape/hy3dshape/pipelines.py',['hunyuan3d-dit-v2-1/model.fp16.ckpt'],10),
 'paint':('hy3dpaint/textureGenPipeline.py',['hunyuan3d-paintpbr-v2-1/model_index.json'],21),
 'trellis':('trellis/pipelines/base.py',['pipeline.json'],0),
 'triposr':('tsr/system.py',['config.yaml','model.ckpt'],0),
 'sf3d':('sf3d/system.py',['config.yaml','model.safetensors'],0),
 'instantmesh':('configs/instant-mesh-large.yaml',['instant_mesh_large.ckpt'],0),
 'blender':('',[],0)}
def require(x,msg):
    if not x:raise ValueError(msg)
def guard(event,args):
    if event in ('socket.connect','socket.getaddrinfo','socket.sendto','socket.gethostbyname'):
        raise PermissionError('Внешние запросы отключены')
def offline():
    os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',HF_DATASETS_OFFLINE='1',HF_HUB_DISABLE_TELEMETRY='1',DO_NOT_TRACK='1',DIFFUSERS_OFFLINE='1',WANDB_MODE='offline',TORCH_FORCE_WEIGHTS_ONLY_LOAD='1')
    sys.addaudithook(guard)
def files(a):
    src,weights,minimum=SPECS[a.engine]
    if not src:
        require(shutil.which(a.blender),'Укажите путь --blender')
        require((HERE/'BlenderLocal.py').is_file(),'Нет BlenderLocal.py')
        return
    require(a.repo and (a.repo/src).is_file(),'Нужен --repo с файлом '+src)
    for path in weights:
        require(a.weights and (a.weights/path).is_file(),'Нужен --weights с файлом '+path)
    if a.engine in ('instantmesh','paint','trellis'):
        require(a.dino and a.dino.is_dir(),'Укажите локальный --dino')
        if a.engine=='trellis':
            require((a.dino/'hubconf.py').is_file() and a.dino_weight and a.dino_weight.is_file(),'Нужны исходники DINOv2 и --dino-weight')
            params=json.loads((a.weights/'pipeline.json').read_bytes())['args']['models']
            for stem in params.values():
                for ext in ('.json','.safetensors'):
                    require((a.weights/(stem+ext)).is_file(),'Нет локального файла '+stem+ext)
        else:require((a.dino/'config.json').is_file(),'Нет конфигурации DINO')
    if a.engine=='paint':require(a.esrgan and a.esrgan.is_file(),'Нужен --esrgan')
    if a.engine in ('shape','paint'):
        checker=runpy.run_path(str(HERE/'Check-Hunyuan21.py'))
        prefix=('hunyuan3d-dit-','hunyuan3d-vae-') if a.engine=='shape' else ('hunyuan3d-paintpbr-',)
        for name,size,digest,blob in checker['FILES']:
            if name.startswith(prefix):
                result=checker['check'](a.weights/name,size,digest,blob)
                require(result=='OK',name+' · '+result)
    for name in ('torch','PIL','numpy'):
        require(importlib.util.find_spec(name),'Нет зависимости '+name)
def glb(p):
    with p.open('rb') as f:
        raw=f.read(20);require(len(raw)==20,'Пустой GLB')
        magic,v,size,n,kind=struct.unpack('<4sIII4s',raw)
        require(magic==b'glTF' and v==2 and p.stat().st_size==size and kind==b'JSON' and 0<n<=min(8388608,size-20) and not n%4,'Ошибка GLB 2')
        obj=json.loads(f.read(n))
    require(type(obj) is dict and obj.get('meshes') and obj.get('asset',{}).get('version')=='2.0','Нет сетки')
    for ref in obj.get('buffers',[])+obj.get('images',[]):
        require('uri' not in ref or ref['uri'].startswith('data:'),'Ожидался самодостаточный GLB')
    return obj

def blender(a):
    exe=shutil.which(a.blender)
    src=a.input[0]
    require(src.suffix.lower() in ('.obj','.stl','.glb'),'GLB / STL / OBJ')
    if src.suffix.lower()=='.glb':glb(src)
    a.out.mkdir()
    subprocess.run([exe,'--background','--factory-startup','--disable-autoexec','--offline-mode','--threads','4','--python-exit-code','17','--python',str(HERE/'BlenderLocal.py'),'--',str(src),str(a.out),str(a.limit),str(int(a.uv)),str(int(a.views)),str(a.size),str(int(a.texture)),str(int(a.pbr))],check=True,cwd=a.out)
    result=glb(a.out/'result.glb')
    stats=a.out/'report.json'
    report=json.loads(stats.read_text(encoding='utf-8'))
    report['outputImages']=len(result.get('images',[]))
    count=0
    for node in result.get('nodes',[]):
        if 'mesh' not in node:continue
        for prim in result['meshes'][node['mesh']]['primitives']:
            n=result['accessors'][prim.get('indices',prim['attributes']['POSITION'])]['count']
            mode=prim.get('mode',4)
            if mode==4:count+=n//3
            if mode in (5,6):count+=max(0,n-2)
    require(count,'В готовом GLB нет треугольников')
    report['outputTriangles']=count
    report['limitExceeded']=bool(a.limit and count>a.limit)
    stats.write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(stats.read_text(encoding='utf-8'))
    if report['limitExceeded']:print('Цель превышена. Проверьте модель и число треугольников в report.json.')
def generate(a,torch,device):
    from PIL import Image
    def image(path,bg):
        with Image.open(path) as src:
            require(src.width*src.height<=24000000,'Изображение больше 24 Мп')
            rgba=src.convert('RGBA')
            if bg is None:return rgba
            base=Image.new('RGB',rgba.size,(bg,)*3);base.paste(rgba,mask=rgba.getchannel('A'));return base
    img=a.input[0]
    w=str(a.weights)
    dst=a.out/'result.glb'
    if a.engine in ('shape','paint'):
        sys.path[:0]=[str(a.repo/'hy3dpaint'),str(a.repo/'hy3dshape')]
        if (a.repo/'torchvision_fix.py').exists() or (a.repo/'hy3dpaint/torchvision_fix.py').exists():
            from torchvision_fix import apply_fix
            apply_fix()
        if a.engine=='shape':
            from hy3dshape.pipelines import Hunyuan3DDiTFlowMatchingPipeline
            model=Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(w,use_safetensors=False)
            model(image=str(img))[0].export(str(dst))
        else:
            import huggingface_hub
            def local(repo_id,**kwargs):
                require(repo_id=='tencent/Hunyuan3D-2.1','Нет локального снимка для '+repo_id)
                return w
            huggingface_hub.snapshot_download=local
            from textureGenPipeline import Hunyuan3DPaintConfig,Hunyuan3DPaintPipeline
            cfg=Hunyuan3DPaintConfig(max_num_view=6,resolution=512)
            cfg.dino_ckpt_path=str(a.dino);cfg.realesrgan_ckpt_path=str(a.esrgan)
            src=a.input[1];glb(src)
            local_mesh=a.out/'shape.glb';shutil.copyfile(src,local_mesh)
            dst=a.out/'textured_mesh.obj'
            Hunyuan3DPaintPipeline(cfg)(mesh_path=str(local_mesh),image_path=str(img),output_mesh_path=str(dst),save_glb=False)
    elif a.engine=='shape20':
        from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline
        model=Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(w,use_safetensors=True)
        model(image=str(img))[0].export(str(dst))
    elif a.engine=='triposr':
        from tsr.system import TSR
        model=TSR.from_pretrained(w,config_name='config.yaml',weight_name='model.ckpt')
        model.renderer.set_chunk_size(8192);model.to(device)
        features=model([image(img,128)],device=device)
        model.extract_mesh(features,True,resolution=256)[0].export(str(dst))
    elif a.engine=='sf3d':
        from sf3d.system import SF3D
        model=SF3D.from_pretrained(w,config_name='config.yaml',weight_name='model.safetensors')
        model.to(device);model.eval()
        mesh,_=model.run_image(image(img,None),bake_resolution=1024,remesh='none')
        mesh.export(str(dst),include_normals=True)
    elif a.engine=='trellis':
        os.environ.setdefault('SPCONV_ALGO','native')
        from trellis.pipelines import TrellisImageTo3DPipeline
        from trellis.utils import postprocessing_utils
        original=torch.hub.load
        def local(name,entry,*args,**kw):
            require(name=='facebookresearch/dinov2' and entry.startswith('dinov2_'),'Ожидалась локальная DINOv2')
            m=original(str(a.dino),entry,source='local',pretrained=False)
            m.load_state_dict(torch.load(a.dino_weight,map_location='cpu',weights_only=True))
            return m
        torch.hub.load=local
        try:pipeline=TrellisImageTo3DPipeline.from_pretrained(w)
        finally:torch.hub.load=original
        pipeline.cuda()
        result=pipeline.run(image(img,0),seed=1,preprocess_image=False)
        mesh=postprocessing_utils.to_glb(result['gaussian'][0],result['mesh'][0],simplify=0.95,texture_size=1024)
        mesh.export(str(dst))
    elif a.engine=='instantmesh':
        import numpy as np
        from omegaconf import OmegaConf
        from src.utils.train_util import instantiate_from_config
        from src.utils.camera_util import get_zero123plus_input_cameras
        from src.utils.mesh_util import save_obj
        cfg=OmegaConf.load(str(a.repo/SPECS['instantmesh'][0]))
        cfg.model_config.params.encoder_model_name=str(a.dino)
        model=instantiate_from_config(cfg.model_config)
        params=torch.load(a.weights/'instant_mesh_large.ckpt',map_location='cpu',weights_only=True)['state_dict']
        model.load_state_dict({k[14:]:v for k,v in params.items() if k.startswith('lrm_generator.')},strict=True)
        model.to(device);model.init_flexicubes_geometry(device,fovy=30.0);model.eval()
        images=np.stack([np.asarray(image(p,255).resize((320,320),Image.Resampling.BICUBIC),dtype=np.float32)/255 for p in a.input])
        batch=torch.from_numpy(images).permute(0,3,1,2).unsqueeze(0).to(device)
        views=get_zero123plus_input_cameras(batch_size=1,radius=4.0).to(device)
        planes=model.forward_planes(batch,views)
        vertices,faces,colors=model.extract_mesh(planes,use_texture_map=False,**cfg.infer_config)
        dst=a.out/'result.obj'
        save_obj(vertices,faces,colors,str(dst))
    require(dst.exists() and dst.stat().st_size>0,'Не создан результат')
    if dst.suffix=='.glb':glb(dst)
    print(dst)
def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=['check','run'])
    parser.add_argument('engine',choices=SPECS)
    for k in ['repo','weights','dino','dino-weight','esrgan','out']:
        parser.add_argument('--'+k,type=lambda x:Path(x).resolve())
    parser.add_argument('--input',nargs='+',default=[],type=lambda x:Path(x).resolve())
    parser.add_argument('--blender',default='blender')
    parser.add_argument('--limit',type=int)
    parser.add_argument('--preset',type=Path)
    for k in ('uv','views','cpu'):parser.add_argument('--'+k,action='store_true')
    a=parser.parse_args(argv)
    offline()
    a.size=0;a.texture=a.pbr=True
    explicit_limit=a.limit
    if a.limit is None:a.limit=0
    if a.preset:
        require(a.engine=='blender' and a.preset.is_file() and a.preset.stat().st_size<=2048,'Укажите профиль экспорта Blender')
        try:config=json.loads(a.preset.read_text(encoding='utf-8-sig'))
        except (ValueError,RecursionError):raise ValueError('Неверный JSON профиля качества')
        require(type(config) is dict and {'format','limit','size','texture','pbr'}<=config.keys(),'В профиле качества отсутствуют параметры')
        require(config.get('schema')=='forma-quality-1' and config['format']=='glb','Для Blender сохраните профиль GLB')
        require(type(config['limit']) is int and (config['limit']==0 or 100<=config['limit']<=5000000),'Неверная цель')
        require(type(config['size']) is int and config['size'] in (0,2048,4096,8192) and type(config['texture']) is type(config['pbr']) is bool,'Ошибка настроек карт')
        a.limit,a.size,a.texture,a.pbr=[config[k] for k in ('limit','size','texture','pbr')]
        require(not a.pbr or a.texture,'Для PBR-карт включите текстуры')
        if explicit_limit is not None:a.limit=explicit_limit
    require(a.limit==0 or 100<=a.limit<=10000000,'Предел от 100 до 10 млн')
    files(a)
    if a.engine!='blender':
        import torch
        device='cuda' if torch.cuda.is_available() and not a.cpu else 'cpu'
        require(device=='cuda' or a.engine=='triposr','Нужна CUDA в среде PyTorch')
        if device=='cuda':
            free=torch.cuda.mem_get_info()[0]//1048576
            print('Свободно МиБ',free)
            require(free>=SPECS[a.engine][2]*1024,'Мало свободной видеопамяти по ориентиру')
    print('Базовые условия проверены ·',a.engine)
    if a.mode=='check':return
    require(a.out and not a.out.exists(),'--out должна указывать на новую папку')
    need={'paint':2,'instantmesh':6}.get(a.engine,1)
    require(len(a.input)==need and all(p.is_file() for p in a.input),'Ожидается файлов — '+str(need))
    if a.engine=='blender':return blender(a)
    a.out.mkdir()
    sys.path.insert(0,str(a.repo));os.chdir(a.repo)
    with torch.no_grad():generate(a,torch,device)
if __name__=='__main__':
    try:main()
    except Exception as exc:sys.exit('Forma · '+str(exc))
