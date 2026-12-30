"""Local video inspection, time-aligned evidence and media exports."""
import asyncio,base64,functools,io,json,math,os,shutil,subprocess,tempfile
from pathlib import Path
from PIL import Image
from fastapi import APIRouter,UploadFile,File,Form
from fastapi.responses import Response
from pydantic import BaseModel,Field,ConfigDict
from typing import Literal
import documents as docs
from download_vision import ROOT as WEIGHTS,FILES,verify
from net import Problem

router=APIRouter(prefix='/agent/api/video')
gate=asyncio.Lock()
MAX=64*1024**2
CATS={
 'talking person':'человек в кадре','people talking in a studio podcast':'разговор в студии',
 'an outdoor crowd':'толпа','soccer field and a match':'футбол','mountain landscape':'горы','beach and sea':'море и берег',
 'forest and trees':'лес','city street and buildings':'город','moving cars':'автомобили','a pet dog or cat':'домашнее животное',
 'a wild animal':'животное','snow and ice':'снег и лёд','a concert stage':'концерт','a person dancing':'танец',
 'a kitchen and food':'кухня и еда','a computer desktop screenshot':'рабочий стол','programming code in a text editor':'программный код',
 'a mobile phone app screen':'мобильное приложение','video game gameplay':'видеоигра','a web page in a browser':'веб-страница',
 'a financial graph or spreadsheet':'график или таблица','title card with text':'текстовая заставка','animated cartoon':'мультфильм',
 'a person playing sports':'занятия спортом','a closeup of hands making something':'работа руками','a product on a table':'предмет на столе',
 'a dark blank screen':'тёмный экран','an abstract colorful background':'абстрактный фон','television test color bars':'тестовые цветовые полосы'}
def vision_available():
    from importlib.util import find_spec
    return bool(find_spec('onnxruntime') and find_spec('tokenizers') and all((WEIGHTS/Path(k).name).exists() for k in FILES))
@functools.lru_cache(1)
def runtime():
    from tokenizers import Tokenizer
    import onnxruntime as ort
    if not all(verify(WEIGHTS/Path(k).name,v) for k,v in FILES.items()):raise Problem('Проверьте контрольные суммы CLIP.')
    cfg=ort.SessionOptions()
    cfg.intra_op_num_threads=2
    cfg.inter_op_num_threads=1
    def load(model):
        return ort.InferenceSession(str(WEIGHTS/(model+'_model_quantized.onnx')),sess_options=cfg,providers=['CPUExecutionProvider'])
    tok=Tokenizer.from_file(str(WEIGHTS/'tokenizer.json'))
    tok.enable_truncation(max_length=77)
    return load('vision'),load('text'),tok
def _arrays():
    try:
        import numpy
    except (ImportError,OSError) as exc:
        raise Problem('Для анализа видео нужна совместимая локальная библиотека NumPy.') from exc
    return numpy


def norm(x):
    np=_arrays()
    return x/np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1e-8)
@functools.lru_cache(3)
def text_vectors(prompts):
    np=_arrays()
    _,model,tok=runtime()
    vecs=[]
    for prompt in prompts:
        ids=np.array([tok.encode(prompt).ids],dtype=np.int64)
        vecs.append(model.run(None,{'input_ids':ids})[0][0])
    return norm(np.array(vecs))

def classify(frames,query):
    np=_arrays()
    vision,_,_=runtime()
    texts=tuple('a video frame of '+x for x in CATS)+((query,) if query else ())
    vectors=text_vectors(texts)
    labels=list(CATS.values())
    for frame in frames:
        im=frame.pop('_image')
        w,h=im.size
        size=min(w,h)
        x,y=(w-size)//2,(h-size)//2
        pix=np.asarray(im.crop((x,y,x+size,y+size)).resize((224,224),Image.Resampling.BICUBIC),dtype=np.float32)/255
        pix=(pix-np.array([.48145466,.4578275,.40821073]))/np.array([.26862954,.26130258,.27577711])
        embed=norm(vision.run(None,{'pixel_values':np.array([pix.transpose(2,0,1)],dtype=np.float32)})[0])
        scores=(vectors@embed.T).ravel()
        frame['labels']=[labels[i] for i in np.argsort(scores[:len(labels)])[-2:][::-1]]
        if query:frame['similarity']=round(float(scores[-1]),4)

def invoke(args,timeout=55):
    try:
        return subprocess.run(args,capture_output=True,stdin=subprocess.DEVNULL,timeout=timeout,check=True).stdout
    except subprocess.TimeoutExpired:raise Problem('Декодирование заняло слишком долго. Выберите меньший фрагмент.')
    except (OSError,subprocess.CalledProcessError):raise Problem('Не удалось прочитать видео. Проверьте формат файла и выбранное время.')

def probe(path):
    with path.open('rb') as src:magic=src.read(16)
    if magic[4:8]==b'ftyp':fmt='mov'
    elif magic.startswith(b'\x1aE\xdf\xa3'):fmt='matroska'
    else:raise Problem('Нужен локальный файл MP4, MOV или WebM.')
    flags=['-v','error','-protocol_whitelist','file','-f',fmt]
    meta=json.loads(invoke(['ffprobe']+flags+['-show_entries','format=duration:stream=codec_type,codec_name,width,height,duration,avg_frame_rate','-of','json',str(path)],15))
    streams=meta.get('streams',[])
    video=next((x for x in streams if x.get('codec_type')=='video'),{})
    w,h=video.get('width',0),video.get('height',0)
    try:duration=float(meta.get('format',{}).get('duration',video.get('duration',0)))
    except (ValueError,TypeError):duration=0
    if not 0<duration<=43200 or not w or not h or max(w,h)>4096 or w*h>9000000:
        raise Problem('Проверьте длительность и разрешение. Поддерживаются ролики до 4K и 12 часов.')
    return flags,dict(width=w,height=h,duration=round(duration,3),codec=video.get('codec_name',''),
                      audio=any(x.get('codec_type')=='audio' for x in streams))

def window(meta,start,end):
    stop=end or min(meta['duration'],start+120)
    if not 0<=start<stop<=meta['duration']+.05 or stop-start>120.001:
        raise Problem('Укажите интервал внутри ролика длительностью до 120 секунд.')
    return min(stop,meta['duration'])

def ff(path,flags,start):
    return ['ffmpeg','-nostdin','-threads','2','-filter_threads','1','-max_alloc','134217728']+flags+['-ss',str(start),'-i',str(path)]
def shot(path,flags,t,width):
    return invoke(ff(path,flags,t)+['-map','0:v:0','-an','-frames:v','1','-vf',f'scale=min(iw\\,{width}):-2',
                                  '-c:v','mjpeg','-q:v','4','-threads','1','-f','image2pipe','pipe:1'],12)
def rms(data):
    np=_arrays()
    if not len(data):return -90
    return round(max(-90.,20*math.log10(max(float(np.sqrt(np.mean(data**2))),1e-6))),1)

def transcript(samples,start,stop):
    from pywhispercpp.model import Model
    with docs.speech_lock:
        if docs.voice is None:docs.voice=Model(str(docs.ROOT/'models/ggml-tiny.bin'),n_threads=2,print_progress=False,print_realtime=False,print_timestamps=False)
        rows=[]
        for seg in docs.voice.transcribe(samples,language='auto'):
            text=docs.clean(seg.text).strip()
            t0=max(0.,seg.t0/100.)
            t1=min(seg.t1/100.,stop-start)
            if text and t1>t0:rows.append(dict(start=round(start+t0,2),end=round(start+t1,2),text=text[:900]))
        return rows

def inspect(path,flags,meta,start,stop,samples,ocr,voice,query,vision):
    np=_arrays()
    frames=[];previous=None
    duration=stop-start
    notes=[]
    for i in range(samples):
        t=round(start+i*duration/samples,3)
        raw=shot(path,flags,t,768)
        if not raw:continue
        im=Image.open(io.BytesIO(raw)).convert('RGB')
        small=np.array(im.resize((40,24)),dtype=np.float32)
        delta=0 if previous is None else round(float(np.abs(small-previous).mean())/2.55,1)
        f=dict(time=t,delta=delta,light=round(float(small.mean())/2.55),image=base64.b64encode(raw).decode(),text='',labels=[],_image=im)
        if ocr:
            try:f['text']=docs.ocr(raw)[:1400]
            except Problem:notes.append('OCR не сработал для части кадров.');ocr=False
        frames.append(f)
        previous=small
    if not frames:raise Problem('На этом участке нет доступных кадров.')
    if vision:
        try:
            if not vision_available():raise Problem('Установите CLIP для подсказок о содержимом кадра.')
            classify(frames,query)
        except Problem as e:notes.append(str(e))
        except Exception:notes.append('CLIP не смог обработать эти кадры.')
    for f in frames:f.pop('_image',None)
    speech=[];levels=[]
    if meta['audio']:
        pcm=invoke(ff(path,flags,start)+['-map','0:a:0','-vn','-t',str(duration),'-ac','1','-ar','16000','-f','s16le','pipe:1'])
        audio=np.frombuffer(pcm,dtype='<i2').astype(np.float32)/32768
        levels=[dict(time=round(start+i/16000,3),db=rms(audio[i:i+4000])) for i in range(0,len(audio),4000)]
        if voice:
            if not (docs.ROOT/'models/ggml-tiny.bin').is_file():notes.append('Модель речи не установлена.')
            elif not len(audio) or rms(audio)<-61:notes.append('Звуковая дорожка почти беззвучна.')
            else:
                try:speech=transcript(audio,start,stop)
                except Exception:notes.append('Распознавание речи не завершено.')
    elif voice:notes.append('В ролике нет звуковой дорожки.')
    return dict(meta=meta,start=start,end=stop,frames=frames,speech=speech,levels=levels,query=query,notes=notes)

def process(path,operation,start,end,samples,ocr,voice,query,vision):
    flags,meta=probe(path)
    if operation=='meta':return meta
    stop=window(meta,start,end)
    if operation=='inspect':return inspect(path,flags,meta,start,stop,samples,ocr,voice,query,vision)
    if operation=='frame':return shot(path,flags,start,1920)
    args=ff(path,flags,start)+['-t',str(stop-start),'-map_metadata','-1']
    if operation=='audio':
        if not meta['audio']:raise Problem('Нет аудиодорожки.')
        args+=['-vn','-ac','2','-b:a','128k','-f','mp3','pipe:1']
    else:
        args+=['-map','0:v:0','-map','0:a:0?','-vf','scale=min(1280\\,iw):min(1280\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2,fps=25',
              '-c:v','libx264','-threads','2','-preset','veryfast','-pix_fmt','yuv420p','-crf','24','-maxrate','2200k','-bufsize','4M',
              '-c:a','aac','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']
    return invoke(args,125)

@router.get('/status')
async def status():
    import app as a
    return dict(ffmpeg=bool(shutil.which('ffmpeg') and shutil.which('ffprobe')),clip=vision_available(),
                whisper=(docs.ROOT/'models/ggml-tiny.bin').is_file(),ocr=bool(shutil.which('tesseract')),ai=a.ai.route_status('video')['available'])

@router.post('/inspect')
async def inspect_file(file:UploadFile=File(...),operation:Literal['meta','inspect','frame','clip','audio']=Form('inspect'),
        start:float=Form(0,ge=0,le=43200),end:float=Form(0,ge=0,le=43200),samples:int=Form(10,ge=2,le=18),
        ocr:bool=Form(False),voice:bool=Form(False),vision:bool=Form(True),query:str=Form('',max_length=130)):
    if gate.locked():raise Problem('Обрабатывается другой ролик. Повторите запрос после завершения.')
    if not file.size or file.size>MAX:raise Problem('Допустимый размер видео до 64 МБ.')
    if shutil.disk_usage(docs.ROOT).free<210*1024**2:raise Problem('Недостаточно свободного места для временной обработки.')
    async with gate:
        with tempfile.TemporaryDirectory(prefix='mango-video-') as folder:
            path=Path(folder)/'source'
            with path.open('wb') as f:
                while block:=await file.read(1024**2):f.write(block)
            await file.close()
            data=await asyncio.to_thread(process,path,operation,start,end,samples,ocr,voice,query.strip(),vision)
    if isinstance(data,dict):return data
    if not data:raise Problem('Нет данных в выбранном интервале.')
    ext,typ={'clip':('mp4','video/mp4'),'frame':('jpg','image/jpeg'),'audio':('mp3','audio/mpeg')}[operation]
    return Response(data,media_type=typ,headers={'Content-Disposition':'attachment; filename=Mango-'+operation+'.'+ext})

class Prompt(BaseModel):
    model_config=ConfigDict(extra='forbid',str_strip_whitespace=True)
    task:Literal['question','summary','titles','description','script','comments','ideas','chapters','short','keywords']
    question:str=Field('',max_length=600)
    evidence:str=Field(min_length=1,max_length=15000)
@router.post('/assist')
async def assist(p:Prompt):
    import app as a
    task={'question':'Ответь на вопрос. Приведи доступные таймкоды. Отметь, если вывод не подтверждён.',
          'summary':'Кратко опиши ролик по таймкодам. Предположения CLIP могут ошибаться. Учитывай речь и текст на экране.',
          'titles':'Предложи пять разных заголовков YouTube до 80 знаков по материалу.',
          'description':'Подготовь краткое описание видео на YouTube, укажи важные факты и три хештега.',
          'script':'Составь план оригинального сценария с началом, тремя ключевыми эпизодами и концовкой.',
          'comments':'Сгруппируй комментарии по темам, выдели вопросы и предложи черновики ответов.',
          'ideas':'Предложи пять оригинальных тем роликов по материалу и поясни выбор.',
          'chapters':'Составь список глав по имеющимся таймкодам. Не придумывай время.',
          'short':'Выбери по таймкодам момент для короткого ролика. Предложи начало и финал.',
          'keywords':'Предложи ключевые слова и темы по содержимому. Не выдумывай объёмы поиска.'}[p.task]
    result=await a.ai.ask(task+' '+p.question,p.evidence,390,task='video')
    return dict(text=result,model=a.ai.route('video')[1])

