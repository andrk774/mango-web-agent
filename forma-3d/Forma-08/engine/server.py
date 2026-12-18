"""Private, single-user Forma server. Runs one local inference at a time."""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import hardware, mesh_cache
from local_weights import MODELS, HASHES, offline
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
    return bool(needed) and all((MODELS/k).is_file() for k in needed)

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
            if 'text' in payload:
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
            if 'text' in payload:
                routes=[('shap-e',None)]
            elif payload.get('fusion') in ('round','hull'):
                routes=[('geometry',None)]
            elif payload.get('engine')=='triposr':
                routes=[('triposr',None)]
            else:
                routes,report=hardware.pick(payload.get('engine','auto'))
                chosen=payload.get('engine','auto')
                if chosen!='auto' and routes[0][0]!=chosen:
                    with guard:job['fallback']=hardware.LABELS[chosen]+' · '+report['engines'][chosen]['reason']
            for kind,card in routes:
                label=hardware.LABELS.get(kind,'Силуэты')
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
                    if card:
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
                            if 'vision weights' in line:failure='Проверьте файлы нейросетей в папке Forma-08/engine/vision. Распакуйте обновление заново.'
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
                    mesh=json.loads(target.read_bytes())
                    if card and (mesh.get('format')!='forma/1' or not mesh.get('triangles') or not mesh.get('positions')):
                        raise ValueError('Invalid mesh')
                    if cachekey and cached is None and not job.get('stopping'):
                        last_mesh.save(cachekey,raw)
                    break
                except Exception:
                    if not card:raise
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
    if not isinstance(value,str) or len(value)>(90500000 if atlas==4096 else 23000000 if atlas==2048 else 6000000):raise ValueError
    b=base64.b64decode(value,validate=True)
    if b[:8]!=bytes.fromhex('89504e470d0a1a0a') or len(b)<50:raise ValueError
    return b

def run_job(data):
    with guard:
        expire()
        if job.get('state')=='running':return 409,{'message':'Сейчас генерируется другая модель. Дождитесь её завершения.'}
        if not isinstance(data,dict):raise ValueError
        data=data.copy()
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
        if 'novel' in data and ('image' not in data or data['novel'] not in ('auto','free','round')):raise ValueError
        novel=data.pop('novel',None)
        hd={}
        if novel:
            hd=dict(faceBudget=data.pop('faceBudget',268000),upscale=data.pop('upscale',False),delight=data.pop('delight',False))
            if type(hd['faceBudget']) is not int or hd['faceBudget'] not in (100000,268000,480000):raise ValueError
            if type(hd['upscale']) is not bool or type(hd['delight']) is not bool:raise ValueError
        recover=data.pop('recover',False)
        if novel and ('views' in data or 'fusion' in data or recover or wall):raise ValueError
        if openings and (not data.get('cutout',True) or not (novel or recover or data.get('fusion')=='volume')):raise ValueError
        relief=data.pop('relief',0)
        if type(recover) is not bool or type(relief) is not int or not 0<=relief<=100:raise ValueError
        if recover and 'views' in data:raise ValueError
        if novel or recover or data.get('fusion')=='volume':
            if data.get('engine','auto') not in ('auto','triposr'):raise ValueError
            data['engine']='triposr'
        refine=data.pop('refine',False)
        adaptive=data.pop('adaptive',False)
        if type(refine) is not bool or type(adaptive) is not bool:raise ValueError
        if adaptive and ('image' not in data or data.get('fusion') in ('round','hull')):raise ValueError
        if type(atlas) is not int or atlas not in (0,1024,2048,4096) or type(keep) is not bool:raise ValueError
        if 'engine' in data:
            if 'image' not in data or data['engine'] not in ('auto','triposr','hunyuan','trellis'):raise ValueError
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
            if set(data)-{'image','grid','cutout','views','fusion','engine'}:raise ValueError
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
    def reply(self,code,value):
        html=isinstance(value,bytes)
        body=value if html else json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
        self.send_response(code)
        self.send_header('Content-Type',('text/html' if html else 'application/json')+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; img-src data: blob:; base-uri 'none'; form-action 'none'")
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
        if p=='/api/hardware':return self.reply(200,hardware.pick()[1])
        with guard:
            expire()
            if p=='/api/ping':
                from vision import ready as vision_ready
                data=dict(offline=True,text=ready('text'),photo=ready('photo'),vision=vision_ready(),busy=job.get('state')=='running')
            elif job and p=='/api/jobs/'+job['id']:
                data={**job,'elapsed':time.monotonic()-job['start']}
            else:data=None
        self.reply(200,data) if data is not None else self.reply(404,{'message':'Не найдено'})
    def do_POST(self):
        try:
            p=urlsplit(self.path).path.removeprefix('/forma')
            cancel=re.fullmatch('/api/jobs/([a-f0-9]{32})/cancel',p)
            if not cancel and p not in ('/api/jobs','/api/uv'):return self.reply(404,{})
            if not self.local() or self.headers.get('X-Forma')!='1' or self.headers.get_content_type()!='application/json' or self.headers.get('Sec-Fetch-Site','same-origin')!='same-origin':
                return self.reply(403,{})
            if cancel:return self.reply(*cancel_job(cancel[1]))
            limit=92001000
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=limit:return self.reply(413,{'message':'Слишком большой запрос'})
            self.connection.settimeout(30)
            data=json.loads(self.rfile.read(n))
            self.reply(*(start_uv(data) if p=='/api/uv' else run_job(data)))
        except (ValueError,TypeError,OSError,RecursionError):
            self.reply(400,{'message':'Проверьте поля запроса и параметры модели.'})
if __name__=='__main__':
    offline()
    port=int(os.environ.get('FORMA_PORT','3047'))
    print('Forma: http://127.0.0.1:'+str(port)+'/')
    ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
