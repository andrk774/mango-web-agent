"""Private, single-user Forma server. Runs one local inference at a time."""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import hardware, mesh_cache, native, wonder
from local_weights import MODELS, HASHES, offline, packed
import base64, json, os, re, secrets, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
HERE=Path(__file__).resolve().parent
guard=threading.Lock()
job={}
last_mesh=mesh_cache.LastMesh()
active_worker=None

def cancel_job(task_id):
    with guard:
        if job.get('id')!=task_id:return 404,{}
        if job.get('state')!='running':return 409,{'state':job.get('state')}
        job.update(stopping=True,message='Остановка расчёта')
        if active_worker is not None and active_worker.poll() is None:
            try:active_worker.terminate()
            except ProcessLookupError:pass
        return 202,{'state':'stopping'}

def finish_job(**result):
    global active_worker
    with guard:
        active_worker=None
        if job.pop('stopping',False):
            job.update(state='cancelled',message='Расчёт отменён')
        else:job.update(**result)

def ready(mode='text'):
    needed=[k for k in HASHES if ('triposr-' in k)==(mode=='photo')]
    return bool(needed) and all((MODELS/k).is_file() or packed(k) for k in needed)

def start_uv(payload):
    if not isinstance(payload,dict) or not isinstance(payload.get('parts'),list) or not payload['parts']:
        raise ValueError
    with guard:
        if job.get('state')=='running':return 409,{'message':'Дождитесь завершения текущего расчёта.'}
        job.clear()
        job.update(id=secrets.token_hex(16),start=time.monotonic(),state='running',
                   engine='uv',message='Подготовка развёртки')
        threading.Thread(target=produce_uv,args=(payload,),daemon=True).start()
        return 202,{'id':job['id']}

def produce_uv(payload):
    global active_worker
    message='Развёртка не удалась. Проверьте треугольники и размер модели.'
    try:
        with tempfile.TemporaryDirectory(prefix='forma-uv-') as folder:
            src=Path(folder)/'input.json'
            dst=Path(folder)/'result.json'
            src.write_text(json.dumps(payload,allow_nan=False,separators=(',',':')),encoding='utf8')
            cmd=[sys.executable,'-X','utf8','-u',str(HERE/'unwrap.py'),str(src),str(dst)]
            with subprocess.Popen(cmd,cwd=HERE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
                                  encoding='utf8',errors='replace') as worker:
                with guard:
                    active_worker=worker
                    if job.get('stopping'):worker.terminate()
                for line in worker.stdout:
                    if 'Unassigned faces' in line:message='Отдельные грани слишком малы. Проверьте сетку и упростите проблемный участок.'
                    if 'UV tiling' in line:message='Текстура повторяется. Выберите второй UV-канал.'
                    if 'Degenerate triangle' in line:message='Есть грани с совпадающими вершинами. Исправьте геометрию.'
                    if 'Bad geometry size' in line:message='Предел UV — 350 000 треугольников и 700 000 вершин.'
                    if line.startswith(('Проверка','Автоматические','Перенос')):
                        with guard:
                            if not job.get('stopping'):job['message']=line.strip()
                if worker.wait()!=0:raise ValueError
            uv=json.loads(dst.read_bytes())
        finish_job(state='done',uv=uv,message='Развёртка готова')
    except Exception:finish_job(state='error',message=message)

def routes_for(payload):
    selected=payload.get('engine','auto')
    mode='pixal_mv' if 'views' in payload or payload.get('guides') else 'pixal'
    if selected=='pixal':selected=mode
    extra=[]
    if selected in ('auto',mode):
        card,reason=native.choose(hardware.detect(),mode)
        if not card and mode=='pixal_mv' and payload.get('guides'):
            mode='pixal'
            if selected=='pixal_mv':selected=mode
            card,reason=native.choose(hardware.detect(),mode)
        if card:extra=[(mode,card)]
        elif selected!='auto':
            with guard:job['fallback']=native.LABELS[mode]+' · '+reason
    if selected==mode:return extra+[('triposr',None)]
    choices,report=hardware.pick(selected)
    if selected!='auto' and choices[0][0]!=selected:
        with guard:job['fallback']=hardware.LABELS[selected]+' · '+report['engines'][selected]['reason']
    if payload.get('novel') and extra and choices[0][0]=='trellis' and mode=='pixal':
        return choices[:1]+extra+choices[1:]
    return extra+choices

def produce(payload):
    global active_worker
    failure=''
    try:
        with tempfile.TemporaryDirectory(prefix='forma-') as tmp:
            out=Path(tmp)/'mesh.json'
            args=['--out',str(out),'--grid',str(payload['grid'])]
            args.extend(['--atlas',str(payload['atlas'])])
            if payload.get('detail'):args.append('--detail')
            if payload.get('recover'):args.append('--recover')
            if payload.get('novel'):
                args.extend(['--novel',payload['novel'],'--face-budget',str(payload.get('faceBudget',268000))])
                if payload.get('upscale'):args.append('--upscale')
                if payload.get('delight'):args.append('--delight')
            if payload.get('wall'):args.extend(['--wall',str(payload['wall'])])
            if payload.get('openings'):args.append('--openings')
            if payload.get('relief'):args.extend(['--relief',str(payload['relief'])])
            if payload.get('refine'):args.append('--refine')
            if payload['keepParts']:args.append('--keep-parts')
            if 'obj' in payload:
                p=Path(tmp)/'surface.obj'
                p.write_bytes(payload['obj'])
            elif 'text' in payload:
                args=['infer.py',*args,'--seed',str(payload['seed']),'--steps',str(payload['steps']),'--text='+payload['text']]
            else:
                p=Path(tmp)/'input.png'
                p.write_bytes(payload['image'])
                args=['photo.py',*args,'--image',str(p)]
                for side,content in payload.get('views',{}).items():
                    view=Path(tmp)/(side+'.png')
                    view.write_bytes(content)
                    args.extend(['--'+side,str(view)])
                if 'views' in payload:args.extend(['--fusion',payload['fusion']])
                if not payload['cutout']:args.append('--keep-background')
            if payload.get('novel') and payload.get('compare'):
                args.append('--compare')
                if payload.get('autoViews') and wonder.installed():
                    with guard:job['message']='Расчёт независимых ракурсов · Wonder3D'
                    try:
                        folder=Path(tmp)/'wonder'
                        folder.mkdir()
                        predictions=predict(p.read_bytes(),folder)
                        guides={k:decode_image(url.split(',',1)[1],1024) for k,url in predictions.items()}
                        for k,b in guides.items():(Path(tmp)/('guide-'+k+'.png')).write_bytes(b)
                        payload['guides']=guides
                        args.append('--guided')
                        with guard:job['guideStatus']='Wonder3D · принято прогнозов '+str(len(guides))
                    except Exception:
                        with guard:
                            if job.get('stopping'):raise
                            job['guideStatus']='Wonder3D пропущена. Нет согласованных видов или недоступен CUDA.'
            if 'obj' in payload:
                card,reason=native.choose(hardware.detect(),'triposf')
                if not card:
                    failure='TripoSF · '+reason
                    raise ValueError(failure)
                routes=[('triposf',card)]
            elif 'text' in payload:
                routes=[('shap-e',None)]
            elif payload.get('fusion') in ('round','hull'):
                routes=[('geometry',None)]
            elif payload.get('engine')=='triposr':
                routes=[('triposr',None)]
            else:
                routes=routes_for(payload)
            gpu_photo=None
            if payload.get('novel') and any(card for _,card in routes):
                from novel import object_photo
                from preprocess import prepare_input
                with guard:job['message']='Подготовка фото для GPU'
                obj,_=object_photo(p,payload['cutout'],payload.get('openings',False),4096 if payload['grid']==320 or payload['atlas']>=4096 else 2048)
                gpu_photo=Path(tmp)/'prepared.png'
                prepare_input(obj,payload.get('upscale'),payload.get('delight')).save(gpu_photo)
            for kind,card in routes:
                label=native.LABELS.get(kind) or hardware.LABELS.get(kind,'Силуэты')
                failure=''
                with guard:
                    if job.get('stopping'):raise RuntimeError('Cancelled')
                    job.update(engine=kind,device=card['name'] if card else 'CPU',message='Подготовка · '+label)
                try:
                    target=Path(tmp)/(kind+'.json')
                    params=args[1:].copy()
                    params[params.index('--out')+1]=str(target)
                    cachekey=mesh_cache.key_for(kind,payload)
                    cached=last_mesh.get(cachekey)
                    raw=Path(tmp)/'raw.json'
                    if cached is not None:
                        try:raw.write_bytes(cached)
                        except OSError:cached=None
                    with guard:job['reused']=cached is not None
                    if kind in native.LABELS:
                        target=target.with_suffix('.obj' if kind=='triposf' else '.glb')
                        files={'obj':p} if kind=='triposf' else {'image':p,**{k:Path(tmp)/(k+'.png') for k in payload.get('views',{})}}
                        if gpu_photo:
                            files['image']=gpu_photo
                            if kind=='pixal_mv':
                                files.update({k:Path(tmp)/('guide-'+k+'.png') for k in payload['guides']})
                        argv=native.command(kind,card,target,files,payload.get('fov',35))
                    elif card:
                        if gpu_photo:
                            params[params.index('--image')+1]=str(gpu_photo)
                            start=params.index('--novel')
                            del params[start:start+4]
                            params=[s for s in params if s not in ('--delight','--upscale','--openings')]
                            if '--keep-background' not in params:params.append('--keep-background')
                        if kind=='trellis' and payload['atlas'] and 'views' not in payload:
                            params.extend(['--pbr','--budget',str(payload.get('faceBudget',268000))])
                        argv=hardware.gpu_command(kind,card,params)
                    else:
                        if cachekey is not None:
                            params.extend(['--reuse' if cached is not None else '--capture',str(raw)])
                        if kind=='triposr' and payload.get('adaptive'):params.append('--adaptive')
                        argv=[sys.executable,'-X','utf8','-u',str(HERE/('cpu.py' if cached is not None else args[0])),*params]
                    env=os.environ.copy()
                    if not card:env['CUDA_VISIBLE_DEVICES']=''
                    with subprocess.Popen(argv,cwd=HERE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
                                          text=True,encoding='utf8',errors='replace',env=env) as worker:
                        with guard:
                            active_worker=worker
                            if job.get('stopping') and worker.poll() is None:worker.terminate()
                        for line in worker.stdout:
                            if 'Bad SHA-256' in line:failure='Повреждены веса модели. Повторно распакуйте архив.'
                            if 'DLL load failed' in line or 'WinError 126' in line:failure='Не загружается библиотека Windows. Проверьте компоненты Visual C++ x64.'
                            if 'Empty image' in line:failure='Прозрачный снимок. Выберите изображение с видимым объектом.'
                            if 'vision weights' in line:failure='Проверьте файлы нейросетей в папке Forma-1.0/engine/vision. Распакуйте обновление заново.'
                            if 'Uncertain foreground' in line:failure='Не удалось надёжно выделить предмет. Попробуйте PNG с прозрачностью или отключите удаление фона.'
                            if 'Round profile' in line:failure='Силуэт не подходит для вращения. Выберите свободную форму или используйте прозрачный фон.'
                            if 'Missing mask' in line:failure='Не вижу контур на одном из ракурсов. Нужен PNG с прозрачностью или однотонный фон вокруг предмета.'
                            if 'Opposite views disagree' in line:failure='Силуэты противоположных сторон расходятся. Проверьте порядок и положение фотографий.'
                            if 'Vessel profile' in line:failure='Не удалось построить полость. Нужен прямостоящий круглый сосуд с широким верхом. Проверьте виды или отключите полость.'
                            if 'Mask alignment' in line:failure='Не удалось совместить силуэт и объём. Проверьте фон и углы съёмки.'
                            if 'View aspect ratio' in line:failure='Объект слишком тонкий для этого режима. Попробуйте обычный режим по фото.'
                            if 'Try lower resolution' in line:failure='Слишком сложная сетка. Снизьте детализацию или силу рельефа.'
                            if 'No surface' in line:failure='Не удалось выделить объект. Попробуйте другой снимок на однотонном фоне.'
                            if 'out of memory' in line.lower() or 'VRAM low' in line:failure='Недостаточно свободной памяти'
                            if 'CUDA unavailable' in line:failure='CUDA недоступна'
                            if 'ModuleNotFoundError' in line or 'FileNotFoundError' in line:failure='Не найден компонент движка'
                            match=re.search(r'(\d+)/(\d+) \[',line)
                            with guard:
                                if job.get('stopping'):continue
                                if match:job['message']=label+' · шаг '+match[1]+' из '+match[2]
                                elif line.startswith(('Подготовка','Расчёт','Диффузия')):job['message']=line.strip()
                        if worker.wait()!=0:raise RuntimeError('Inference failed')
                    if kind in native.LABELS:
                        if kind=='triposf':
                            metrics=native.geometry(target,Path(tmp)/'verified.obj')
                        else:metrics=native.inspect_glb(target)
                        finish_job(state='done',binary=target.suffix[1:],_binary=target.read_bytes(),metrics=metrics,message='Модель готова')
                        return
                    mesh=json.loads(target.read_bytes())
                    if kind=='trellis' and mesh.get('format')=='forma-pbr/1':
                        binary=target.with_suffix('.glb')
                        metrics=native.inspect_glb(binary,require_pbr=True)
                        metrics.update(atlas=mesh['atlas'],ranking=mesh.get('ranking'))
                        finish_job(state='done',binary='glb',_binary=binary.read_bytes(),metrics=metrics,message='Модель с PBR готова')
                        return
                    if card and (mesh.get('format')!='forma/1' or not mesh.get('triangles') or not mesh.get('positions')):
                        raise ValueError('Invalid mesh')
                    if cachekey and cached is None and not job.get('stopping'):
                        last_mesh.save(cachekey,raw)
                    break
                except Exception:
                    if not card:raise
                    if kind=='triposf':
                        failure=failure or 'Не удалось обработать OBJ в TripoSF. Нужна треугольная сетка.'
                        raise
                    with guard:
                        if job.get('stopping'):raise
                        note=label+' · '+(failure or 'сбой GPU-модуля')
                        job['fallback']=' / '.join(filter(None,[job.get('fallback'),note]))
                finally:
                    with guard:active_worker=None
        finish_job(state='done',mesh=mesh,message='Модель готова')
    except Exception:
        finish_job(state='error',message=failure or 'Модель не построена. Проверьте память, веса и входные данные. Попробуйте короткое английское описание или PNG с одним объектом.')
def expire():
    if job.get('state') in ('done','error','cancelled') and time.monotonic()-job['start']>86400:job.clear()
def decode_image(value,atlas):
    if not isinstance(value,str) or len(value)>(90500000 if atlas>=4096 else 23000000 if atlas==2048 else 6000000):raise ValueError
    b=base64.b64decode(value,validate=True)
    if b[:8]!=bytes.fromhex('89504e470d0a1a0a') or len(b)<50:raise ValueError
    return b

def start_views(data):
    if not isinstance(data,dict) or set(data)!={'image'}:raise ValueError
    if not wonder.installed():return 503,{'message':'Отдельная локальная установка Wonder3D не найдена.'}
    source=decode_image(data['image'],1024)
    with guard:
        if job.get('state')=='running':return 409,{'message':'Дождитесь завершения текущего расчёта.'}
        job.clear()
        job.update(id=secrets.token_hex(16),start=time.monotonic(),state='running',
                   engine='wonder3d',message='Расчёт ракурсов · Wonder3D')
        threading.Thread(target=produce_views,args=(source,),daemon=True).start()
        return 202,{'id':job['id']}

def predict(source,folder):
    global active_worker
    src=folder/'input.png'
    src.write_bytes(source)
    ref=wonder.prepare(src,folder/'condition.png')
    cmd=[str(wonder.paths()[0]),'-I',str(HERE/'wonder.py'),str(folder/'condition.png'),str(folder)]
    try:
        with subprocess.Popen(cmd,cwd=folder,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as worker:
            with guard:
                active_worker=worker
                if job.get('stopping'):worker.terminate()
            if worker.wait()!=0:raise RuntimeError('Wonder3D')
    finally:
        with guard:active_worker=None
    return wonder.check(ref,folder)

def produce_views(source):
    try:
        with tempfile.TemporaryDirectory(prefix='forma-views-') as d:
            views=predict(source,Path(d))
        finish_job(state='done',predicted=views,message='Ракурсы готовы')
    except ValueError:
        finish_job(state='error',message='Проверьте маску и согласованность силуэтов. Попробуйте PNG с прозрачностью.')
    except Exception:
        finish_job(state='error',message='Проверьте локальную установку Wonder3D и память CUDA.')

def run_job(data):
    with guard:
        expire()
        if job.get('state')=='running':return 409,{'message':'Сейчас генерируется другая модель. Дождитесь её завершения.'}
        if not isinstance(data,dict):raise ValueError
        data=data.copy()
        if 'obj' in data:
            if set(data)!={'obj'} or not isinstance(data['obj'],str) or not 0<len(data['obj'])<=48*1024**2:raise ValueError
            data={'obj':base64.b64decode(data['obj'],validate=True),'atlas':0,'grid':96,'keepParts':True}
            job.clear()
            job.update(id=secrets.token_hex(16),start=time.monotonic(),message='Подготовка OBJ',state='running')
            threading.Thread(target=produce,args=(data,),daemon=True).start()
            return 202,{'id':job['id']}
        if 'fov' in data and (type(data['fov']) is not int or not 10<=data['fov']<=90 or data.get('fusion')!='neural'):raise ValueError
        atlas=data.pop('atlas',1024)
        keep=data.pop('keepParts',False)
        if 'detail' in data and ('image' not in data or type(data['detail']) is not bool):raise ValueError
        detail=data.pop('detail',False)
        if 'image' not in data and ('recover' in data or 'relief' in data):raise ValueError
        if 'openings' in data and 'image' not in data:raise ValueError
        if 'wall' in data and 'image' not in data:raise ValueError
        wall=data.pop('wall',0)
        if type(wall) is not int or wall not in (0,3,5,8):raise ValueError
        if wall and (data.get('fusion')!='volume' or not isinstance(data.get('views'),dict)
                     or not set(data['views']).intersection({'left','right'})):raise ValueError
        openings=data.pop('openings',False)
        if type(openings) is not bool:raise ValueError
        if 'novel' in data and ('image' not in data or data['novel'] not in ('auto','free','round','case')):raise ValueError
        novel=data.pop('novel',None)
        hd={}
        if novel:
            hd=dict(faceBudget=data.pop('faceBudget',268000),upscale=data.pop('upscale',False),delight=data.pop('delight',False))
            hd.update(compare=data.pop('compare',True),autoViews=data.pop('autoViews',True))
            if type(hd['compare']) is not bool or type(hd['autoViews']) is not bool:raise ValueError
            if type(hd['faceBudget']) is not int or hd['faceBudget'] not in (100000,268000,480000):raise ValueError
            if type(hd['upscale']) is not bool or type(hd['delight']) is not bool:raise ValueError
        recover=data.pop('recover',False)
        if novel and ('views' in data or 'fusion' in data or recover or wall):raise ValueError
        if openings and (not data.get('cutout',True) or not (novel or recover or data.get('fusion')=='volume')):raise ValueError
        relief=data.pop('relief',0)
        if type(recover) is not bool or type(relief) is not int or not 0<=relief<=100:raise ValueError
        if recover and 'views' in data:raise ValueError
        if novel:data.setdefault('engine','auto')
        if novel in ('case','round') or recover or data.get('fusion')=='volume':
            if data.get('engine','auto') not in ('auto','triposr'):raise ValueError
            data['engine']='triposr'
        refine=data.pop('refine',False)
        adaptive=data.pop('adaptive',False)
        if type(refine) is not bool or type(adaptive) is not bool:raise ValueError
        if adaptive and ('image' not in data or data.get('fusion') in ('round','hull')):raise ValueError
        if type(atlas) is not int or atlas not in (0,1024,2048,4096,8192) or type(keep) is not bool:raise ValueError
        if 'engine' in data:
            if 'image' not in data or data['engine'] not in ('auto','triposr','hunyuan','trellis','triposg','pixal'):raise ValueError
            if data.get('fusion') in ('round','hull'):raise ValueError
        if 'text' in data:
            if set(data)-{'text','steps','seed','grid'}:raise ValueError
            if type(data.get('steps')) is not int or data['steps'] not in (16,28,48,64):raise ValueError
            if type(data.get('seed')) is not int or not 0<=data['seed']<=999999:raise ValueError
            if not isinstance(data['text'],str) or not 0<len(data['text'].strip())<=300 or '\x00' in data['text']:raise ValueError
            grid=data.get('grid',64 if data['steps']==16 else 72)
            if type(grid) is not int or grid not in (64,72,96,128):raise ValueError
            mode='text'
        elif 'image' in data:
            if set(data)-{'image','grid','cutout','views','fusion','engine','fov'}:raise ValueError
            if 'fusion' in data and 'views' not in data:raise ValueError
            b=decode_image(data['image'],atlas)
            if 'views' in data:
                views=data['views']
                fusion=data.setdefault('fusion','hull')
                if fusion not in ('hull','round','neural','volume'):raise ValueError
                if not isinstance(views,dict) or not views or set(views)-{'right','back','left'}:raise ValueError
                if fusion not in ('neural','volume') and 'right' not in views:raise ValueError
                data['views']={k:decode_image(v,atlas) for k,v in views.items()}
            grid=data.get('grid',160)
            if type(grid) is not int or grid not in (96,160,224,256,320):raise ValueError
            if type(data.setdefault('cutout',True)) is not bool:raise ValueError
            data['image']=b
            mode='photo'
        else:raise ValueError
        if ('views' not in data or data.get('fusion') in ('neural','volume')) and not ready(mode):return 503,{'message':'Не хватает локальных весов. Распакуйте весь архив вместе с папкой engine/models.'}
        data.update(**hd,grid=grid,atlas=atlas,keepParts=keep,refine=refine,adaptive=adaptive,detail=detail,novel=novel,recover=recover,relief=relief,openings=openings,wall=wall)
        job.clear()
        job.update(id=secrets.token_hex(16),start=time.monotonic(),message='Загрузка модели',state='running')
        threading.Thread(target=produce,args=(data,),daemon=True).start()
        return 202,{'id':job['id']}

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def reply(self,code,value,binary=None):
        html=isinstance(value,bytes)
        body=value if html else json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
        self.send_response(code)
        self.send_header('Content-Type',binary or ('text/html' if html else 'application/json')+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; connect-src 'self' blob:; worker-src blob:; media-src blob:; frame-ancestors 'none'; object-src 'none'; img-src data: blob:; base-uri 'none'; form-action 'none'")
        self.end_headers()
        if self.command!='HEAD':
            try:self.wfile.write(body)
            except (BrokenPipeError,ConnectionResetError):pass
    def local(self):
        host=self.headers.get('Host','')
        return host in ('127.0.0.1:'+str(self.server.server_port),'localhost:'+str(self.server.server_port)) and self.headers.get('Origin','http://'+host)=='http://'+host
    def do_HEAD(self):self.do_GET()
    def do_GET(self):
        if not self.local():return self.reply(403,{})
        p=urlsplit(self.path).path
        if p in ['/','/forma/']:return self.reply(200,(HERE.parent/'Forma.html').read_bytes())
        p=p.removeprefix('/forma')
        if p=='/api/hardware':
            result=hardware.pick()[1]
            result['native']=native.describe(result['cards'])
            return self.reply(200,result)
        if p.endswith('/model'):
            with guard:
                content=job.get('_binary') if job.get('state')=='done' and p=='/api/jobs/'+job['id']+'/model' else None
                mime='model/gltf-binary' if job.get('binary')=='glb' else 'text/plain'
            return self.reply(200,content,mime) if content else self.reply(404,{})
        with guard:
            expire()
            if p=='/api/ping':
                from vision import ready as vision_ready
                data=dict(offline=True,wonder=wonder.installed(),text=ready('text'),photo=ready('photo'),vision=vision_ready(),busy=job.get('state')=='running')
            elif job and p=='/api/jobs/'+job['id']:
                data={k:v for k,v in job.items() if k!='_binary'}
                data['elapsed']=time.monotonic()-job['start']
            else:data=None
        self.reply(200,data) if data is not None else self.reply(404,{'message':'Не найдено'})
    def do_POST(self):
        try:
            p=urlsplit(self.path).path.removeprefix('/forma')
            cancel=re.fullmatch('/api/jobs/([a-f0-9]{32})/cancel',p)
            if not cancel and p not in ('/api/jobs','/api/uv','/api/views'):return self.reply(404,{})
            if not self.local() or self.headers.get('X-Forma')!='1' or self.headers.get_content_type()!='application/json' or self.headers.get('Sec-Fetch-Site','same-origin')!='same-origin':
                return self.reply(403,{})
            if cancel:return self.reply(*cancel_job(cancel[1]))
            limit=92001000
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=limit:return self.reply(413,{'message':'Слишком большой запрос'})
            self.connection.settimeout(30)
            data=json.loads(self.rfile.read(n))
            self.reply(*(start_views(data) if p=='/api/views' else start_uv(data) if p=='/api/uv' else run_job(data)))
        except (ValueError,TypeError,OSError,RecursionError):
            self.reply(400,{'message':'Проверьте поля запроса и параметры модели.'})
if __name__=='__main__':
    offline()
    port=int(os.environ.get('FORMA_PORT','3047'))
    print('Forma: http://127.0.0.1:'+str(port)+'/')
    ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
