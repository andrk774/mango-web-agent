"""Explicit, optional GPU installation only. Never imported by the service."""
import argparse, json, os, shutil, subprocess, sys, tempfile
from pathlib import Path
from hardware import HOME,HERE,WIN,WSL_BOOT,system_exe,detect,plan,vpython,LABELS

REPOS={
 'hunyuan':('Tencent-Hunyuan/Hunyuan3D-2.1','82920d643c0dc2f7bfd7255f45f62d386edfe60c'),
 'trellis':('microsoft/TRELLIS.2','75fbf0183001ed9876c8dbb35de6b68552ee08bd')}
HF={
 'hunyuan':('tencent/Hunyuan3D-2.1','0b94677654c57bb9a6b6845cd7b704ccf551d327'),
 'trellis':('microsoft/TRELLIS.2-4B','af44b45f2e35a493886929c6d786e563ec68364d'),
 'decoder':('microsoft/TRELLIS-image-large','25e0d31ffbebe4b5a97464dd851910efc3002d96')}
EXTENSIONS={
 'NVlabs/nvdiffrast':'253ac4fcea7de5f396371124af597e6cc957bfae',
 'JeffreyXiang/nvdiffrec':'b296927cc7fd01c2ac1087c8065c4d7248f72da4',
 'JeffreyXiang/CuMesh':'12289e1062f0603f2f0d0771b02e1395d247f26f',
 'JeffreyXiang/FlexGEMM':'6dd94a859c26ee8246888502eada3dd8ad85532e'}
DINO=('config.json','model.safetensors')
def run(*cmd):
    subprocess.run([str(x) for x in cmd],check=True)

def configure_trellis(folder,fetch,dino):
    folder=Path(folder)
    data=json.loads((folder/'pipeline.json').read_bytes())
    args=data['args']
    if data['name']!='Trellis2ImageTo3DPipeline':raise ValueError('Неизвестная версия pipeline.json')
    for key,name in args['models'].items():
        src='trellis'
        if name.startswith('microsoft/TRELLIS-image-large/'):
            src='decoder'
            name=name.split('/',2)[2]
            args['models'][key]=name
        if not name.startswith('ckpts/') or '..' in name or '\\' in name:raise ValueError('Некорректное имя файла модели')
        for ext in ('.json','.safetensors'):fetch(src,name+ext)
    target=folder/'dino'
    target.mkdir(exist_ok=True)
    for f in DINO:
        if (dino/f).resolve()!=(target/f).resolve():shutil.copyfile(dino/f,target/f)
    args['image_cond_model']['args']['model_name']=str(target.resolve())
    args['rembg_model']={'name':'FormaInput','args':{}}
    args['low_vram']=True
    (folder/'forma.json').write_text(json.dumps(data),encoding='utf8')

def download(kind,dino):
    from huggingface_hub import hf_hub_download
    folder=HOME/kind/'weights'
    folder.mkdir(exist_ok=True)
    def fetch(k,name):
        repo,rev=HF[k]
        hf_hub_download(repo_id=repo,revision=rev,filename=name,local_dir=str(folder),token=False)
    if kind=='trellis':
        fetch(kind,'pipeline.json')
        configure_trellis(folder,fetch,dino)
    else:
        for name in ('config.yaml','model.fp16.ckpt'):fetch(kind,'hunyuan3d-dit-v2-1/'+name)

def checkout(kind,root):
    repo,revision=REPOS[kind]
    path=root/'src'
    if not path.exists():
        run('git','init',path)
    if not (path/'.git').is_dir():raise ValueError('Занята папка '+str(path))
    current=subprocess.run(['git','-C',str(path),'rev-parse','HEAD'],capture_output=True,text=True)
    if current.stdout.strip()!=revision:
        if current.returncode==0:raise RuntimeError('Другая ревизия в '+str(path)+'. Сохраните эту папку отдельно.')
        run('git','-C',path,'fetch','--depth=1','https://github.com/'+repo+'.git',revision)
        run('git','-C',path,'checkout','--detach',revision)
    if kind=='trellis':run('git','-C',path,'submodule','update','--init','--recursive')

def validate_generation(py,kind,card):
    """A working CUDA pipeline is required before exposing this module to Auto."""
    print('Проверяем локальную генерацию по примеру корги. Это может занять несколько минут.',flush=True)
    with tempfile.TemporaryDirectory(prefix='forma-check-') as tmp:
        output=Path(tmp)/'example.json'
        run(py,'-X','utf8',HERE/'gpu_worker.py','--engine',kind,'--gpu',card['uid'],
            '--image',HERE.parent/'examples'/'corgi-input.png','--out',output,'--grid','96','--atlas','0')
        mesh=json.loads(output.read_bytes())
        if (mesh.get('format')!='forma/1' or len(mesh.get('positions',[]))<9 or
            len(mesh.get('triangles',[]))<3 or not mesh.get('source','').startswith(LABELS[kind])):
            raise ValueError('Проверка модели не пройдена')
        print('Проверка',LABELS[kind],'пройдена. Треугольников',len(mesh['triangles'])//3)

def install(kind,dino):
    root=HOME/kind
    if kind=='trellis' and not sys.platform.startswith('linux'):raise RuntimeError('Для TRELLIS.2 нужен Linux или WSL2')
    if not (3,10)<=sys.version_info[:2]<=(3,12):raise RuntimeError('Используйте Python 3.10–3.12 x64 с venv.')
    if sys.maxsize<2**32:raise RuntimeError('Нужен Python x64.')
    if not shutil.which('git'):raise RuntimeError('Установите Git и добавьте его в PATH.')
    routes,status=plan(detect(),{'hunyuan':True,'trellis':True},kind)
    if not routes[0][1]:raise RuntimeError(status[kind]['reason'])
    card=routes[0][1]
    if kind=='trellis':
        if not shutil.which('nvcc'):raise RuntimeError('Нужен CUDA Toolkit с nvcc в PATH.')
        if not all((dino/k).is_file() for k in DINO):
            raise RuntimeError('Поместите разрешённые вам config.json и model.safetensors DINOv3 ViT-L/16 в '+str(dino))
    gb=55 if kind=='trellis' else 26
    print('Модуль',LABELS[kind],'для',card['name'])
    print('Интернет нужен для установки. Файлы будут в',root)
    print('Ориентир для установки от',gb,'ГиБ свободного места, сборка может занять больше.')
    print('Ознакомьтесь с лицензией https://github.com/'+REPOS[kind][0]+'/blob/main/LICENSE')
    if kind=='hunyuan':print('Лицензия Tencent не распространяется на ЕС, Великобританию и Южную Корею.')
    else:print('Проверьте лицензии DINOv3, nvdiffrast и остальных зависимостей в GPU_RU.md.')
    if input('Если условия применимы и вы согласны, введите YES для установки: ').strip()!='YES':
        raise RuntimeError('Установка отменена')
    root.mkdir(parents=True,exist_ok=True)
    if shutil.disk_usage(root).free<2*1024**3:raise RuntimeError('Недостаточно места на диске.')
    marker=root/'ready.json'
    if marker.exists():marker.unlink()
    checkout(kind,root)
    py=vpython(root)
    if not py.is_file():run(sys.executable,'-m','venv',root/'env')
    def pip(*params):run(py,'-m','pip','install',*params)
    pip('pip<26','wheel','setuptools<81','packaging','ninja','psutil')
    modern=float(card.get('cap') or 0)>=10
    cu='cu128' if modern else 'cu124'
    torch=('torch==2.7.1','torchvision==0.22.1') if modern else ('torch==2.6.0','torchvision==0.21.0')
    pip(*torch,'--index-url','https://download.pytorch.org/whl/'+cu)
    pip('numpy==1.26.4','scipy==1.14.1','scikit-image==0.24.0','xatlas==0.0.11','Pillow>=10,<12',
        'trimesh==4.6.13','einops','opencv-python-headless==4.10.0.84','safetensors','pyyaml','tqdm')
    if kind=='hunyuan':
        pip('transformers==4.46.3','diffusers==0.30.0','accelerate==1.1.1','huggingface-hub==0.30.2',
            'pymeshlab==2023.12.post3','fast-simplification','omegaconf==2.3.0','timm','torchdiffeq')
    else:
        pip('transformers==4.57.3','huggingface-hub>=0.34,<1','imageio','imageio-ffmpeg','easydict',
            'tensorboard','pandas','lpips','zstandard','kornia','timm','ninja',
            'git+https://github.com/EasternJournalist/utils3d.git@9a4eb15e4021b67b12c460c7057d642626897ec8')
        os.environ.setdefault('MAX_JOBS','4')
        pip('flash-attn==2.8.3' if modern else 'flash-attn==2.7.4.post1','--no-build-isolation')
        for repo,rev in EXTENSIONS.items():
            pip('git+https://github.com/'+repo+'.git@'+rev,'--no-build-isolation')
        pip(root/'src'/'o-voxel','--no-build-isolation')
    run(py,'-X','utf8',HERE/'gpu_worker.py','--probe','--engine',kind,'--gpu',card['uid'])
    run(py,'-X','utf8',__file__,kind,'--download','--dino',dino)
    files={str(p.relative_to(root)):p.stat().st_size for p in (root/'weights').rglob('*')
           if p.is_file() and '.cache' not in p.parts}
    if not files or not all(files.values()):raise ValueError('Не все веса установлены')
    validate_generation(py,kind,card)
    tmp=marker.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(api=1,kind=kind,weights=files)),encoding='utf8')
    tmp.replace(marker)
    print('Компоненты установлены. Обновите выбор движка в Forma и проверьте генерацию на примере.')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('kind',choices=list(REPOS))
    p.add_argument('--dino',type=Path,default=HERE.parent/'DINOv3')
    p.add_argument('--download',action='store_true',help=argparse.SUPPRESS)
    args=p.parse_args()
    if args.download:return download(args.kind,args.dino)
    if WIN and args.kind=='trellis':
        exe=system_exe('wsl')
        if not exe:raise RuntimeError('Установите WSL2 с Linux, Python и CUDA Toolkit.')
        run(exe,'--exec','python3','-c',WSL_BOOT,Path(__file__).resolve(),'trellis','--dino',args.dino.resolve())
        HOME.mkdir(exist_ok=True,parents=True)
        (HOME/'trellis.wsl').write_text('1',encoding='ascii')
    else:install(args.kind,args.dino.resolve())
if __name__=='__main__':
    try:main()
    except Exception as exc:
        print('Ошибка установки.',exc,file=sys.stderr)
        sys.exit(1)
