"""Fixed local conversions. No input paths, shell, downloaded code or user scripts."""
import csv, io, json, os, re, subprocess, sys, textwrap, zipfile
from html import escape
from pathlib import Path

if __name__=='__main__':
    sys.path.insert(0,str(Path(__file__).resolve().parent))
import writing372
from formats372 import csv_reader,json_pairs

# Input, output, external dependency, label
STEPS = {
    **{key:('txt','txt','',label) for key,label in writing372.MODES.items()},
    'clean': ('txt','txt','','Убрать пустые строки и лишние пробелы'),
    'unique': ('txt','txt','','Оставить уникальные строки'),
    'sort': ('txt','txt','','Отсортировать по алфавиту'),
    'tasks': ('txt','txt','','Выделить задачи из текста'),
    'links': ('txt','txt','','Собрать ссылки без перехода'),
    'count': ('txt','txt','','Подсчитать строки, слова и знаки'),
    'json': ('txt','json','','Проверить и оформить JSON'),
    'csv': ('txt','json','','Преобразовать таблицу CSV в JSON'),
    'odt': ('txt','odt','','Создать документ ODT'),
    'pdf': ('odt','pdf','LibreOffice','Экспортировать документ в PDF'),
    'svg': ('txt','svg','','Сверстать карточку 1280 × 720'),
    'png': ('svg','png','Inkscape','Растеризовать карточку в PNG'),
    'gray': ('png','png','GIMP','Сделать чёрно-белую копию'),
    'video': ('png','mp4','FFmpeg','Ролик с плавным появлением · 5 с'),
    'bars': ('txt','glb','Blender','3D-диаграмма из чисел'),
}
LIMIT = 4 * 1024 * 1024
def require(ok, message):
    if not ok:
        raise ValueError(message)

def plan(steps):
    require(type(steps) is list and 1 <= len(steps) <= 8, 'Выберите от 1 до 8 шагов')
    fmt = 'txt'
    for step in steps:
        require(type(step) is str and step in STEPS, 'Shield отклонил неизвестную команду')
        src, target, tool, label = STEPS[step]
        require(src == fmt, 'Для шага «'+label+'» нужен формат '+src.upper())
        require(steps.count(step) == 1, 'Уберите повторяющийся шаг')
        fmt = target
    return fmt

def programs():
    if os.name == 'nt':
        root = Path(os.environ.get('ProgramFiles','C:\\Program Files'))
        choices = {
            'LibreOffice':[root/'LibreOffice/program/soffice.exe'],
            'Inkscape':[root/'Inkscape/bin/inkscape.com',root/'Inkscape/bin/inkscape.exe'],
            'GIMP':[root/'GIMP 3/bin/gimp-console-3.0.exe', root/'GIMP 3/bin/gimp-3.0.exe'],
            'FFmpeg':[root/'ffmpeg/bin/ffmpeg.exe',Path('C:/ffmpeg/bin/ffmpeg.exe')],
            'Blender':sorted(root.glob('Blender Foundation/Blender */blender.exe'), reverse=True)}
        # .com on Windows is an executable, never a batch file.
    else:
        choices = {k:[Path(folder)/n for folder in ['/usr/bin','/usr/local/bin','/opt/homebrew/bin']]
                   for k,n in [('LibreOffice','soffice'),('Inkscape','inkscape'),('GIMP','gimp-console-3.0'),
                               ('FFmpeg','ffmpeg'),('Blender','blender')]}
        choices['LibreOffice'].append(Path('/usr/bin/libreoffice'))
    # Only the launching operator can override installation paths, never a recipe.
    result = {}
    for name,items in choices.items():
        setting = os.getenv('MANGO_TOOL_'+name.upper())
        if setting:
            items = [Path(setting)]
        for p in items:
            if (p.is_absolute() and not str(p).startswith(('\\\\','//')) and
                (os.name!='nt' or p.suffix.lower() in ('.exe','.com')) and p.is_file() and os.access(p,os.X_OK)):
                result[name] = str(p)
                break
    return result

def odt(body):
    mem = io.BytesIO()
    mt = 'application/vnd.oasis.opendocument.text'
    paragraphs = ''.join('<text:p>'+escape(v)+'</text:p>' for v in body.splitlines())
    with zipfile.ZipFile(mem,'w') as z:
        z.writestr('mimetype',mt)
        z.writestr('META-INF/manifest.xml','<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="'+mt+'"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>')
        z.writestr('content.xml','<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2"><office:body><office:text>'+paragraphs+'</office:text></office:body></office:document-content>')
    return mem.getvalue()

def poster(body):
    title,*rest = body.splitlines()
    lines = [s for v in rest for s in textwrap.wrap(v,40)]
    require(0<len(title)<=24 and len(lines)<=8,'Для карточки нужен заголовок до 24 знаков и до 8 строк по 40 знаков')
    rows = ''.join(f'<text x="88" y="{262+i*47}" font-size="30">{escape(t)}</text>' for i,t in enumerate(lines))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720">'
        '<rect width="1280" height="720" fill="#103b35"/><circle cx="1220" cy="70" r="210" fill="#205749"/>'
        '<circle cx="1180" cy="84" r="44" fill="#ffb64e"/><g font-family="sans-serif" fill="white">'
        '<text x="88" y="86" font-size="24" fill="#ffca80">MANGO    /    BUSINESS</text>'
        f'<text x="88" y="184" font-size="56" font-weight="bold">{escape(title)}</text>{rows}'
        '<path d="M88 658h1104" stroke="#74ab92" stroke-width="3"/></g></svg>').encode()

def convert(step,body):
    if step in writing372.MODES:
        v=writing372.edit(body,step)
    elif step=='clean':
        v='\n'.join(' '.join(s.split()) for s in body.splitlines() if s.strip())
    elif step=='unique':
        v='\n'.join(dict.fromkeys(body.splitlines()))
    elif step=='sort':
        v='\n'.join(sorted(body.splitlines(),key=str.casefold))
    elif step=='tasks':
        v='\n'.join(s for s in body.splitlines() if re.search(r'^\s*(?:[-*+] |\[ \]|\d+[.)] )|\b(?:todo|нужно|задача)\b',s,re.I))
    elif step=='links':
        v='\n'.join(dict.fromkeys(re.findall(r'https?://[^\s<>"\']+',body,re.I)))
    elif step=='count':
        v=f'Строк · {len(body.splitlines())}\nСлов · {len(body.split())}\nЗнаков · {len(body)}'
    elif step in ('json','csv'):
        try:
            if step=='json':
                data=json.loads(body,object_pairs_hook=json_pairs)
            else:
                reader=csv_reader(body)
                keys=[s.strip() for s in next(row for row in reader if row)]
                require(1<len(keys)<=80 and all(keys) and len(set(keys))==len(keys),'CSV требует от 2 до 80 уникальных непустых заголовков')
                data=[]
                size=0
                for entry in reader:
                    if not entry:continue
                    require(len(keys)==len(entry),f'CSV, строка {reader.line_num}. Полей {len(entry)}, ожидается {len(keys)}')
                    size+=sum(map(len,keys))
                    require(size<=160000,'Слишком большой результат CSV')
                    data.append(dict(zip(keys,entry)))
                require(data,'В таблице CSV нет данных')
            pieces=[]
            size=0
            for piece in json.JSONEncoder(ensure_ascii=False,indent=2,allow_nan=False).iterencode(data):
                size+=len(piece)
                require(size<=60000,'Слишком длинный результат JSON')
                pieces.append(piece)
            v=''.join(pieces)
        except json.JSONDecodeError as e:
            raise ValueError(f'JSON, строка {e.lineno}, столбец {e.colno}. Проверьте синтаксис') from None
        except (csv.Error,StopIteration):
            raise ValueError(f'CSV, строка {reader.line_num}. Проверьте кавычки и разделители') from None
        except RecursionError:
            raise ValueError('Слишком много уровней вложенности JSON') from None
        except ValueError as e:
            if step=='json' and 'JSON' not in str(e):
                raise ValueError('Проверьте значения чисел в JSON') from None
            raise
    elif step=='odt':
        return odt(body)
    elif step=='svg':
        return poster(body)
    else:
        raise ValueError('Неизвестный формат')
    require(v.strip(),'Шаг не нашёл подходящих строк')
    return v.encode()

# Only these constant scripts reach the application interpreters.
BARS = """import bpy,json
bpy.ops.wm.read_factory_settings(use_empty=True)
values=json.load(open('values.json'))
for i,value in enumerate(values):
    z=value/max(values)*4
    bpy.ops.mesh.primitive_cube_add(location=(i-len(values)/2+.5,0,z/2))
    ob=bpy.context.object
    ob.scale=(.39,.39,z/2)
    ob.name=str(i+1)+' - '+str(value)
    mat=bpy.data.materials.new('Mango')
    mat.diffuse_color=(.96,.51,.12,1) if value==max(values) else (.09,.54,.39,1)
    ob.data.materials.append(mat)
bpy.ops.export_scene.gltf(filepath='chart.glb',export_format='GLB')
"""
GRAY = """from gi.repository import Gimp,Gio
im=Gimp.file_load(Gimp.RunMode.NONINTERACTIVE,Gio.File.new_for_path('source.png'))
im.convert_grayscale()
Gimp.file_save(Gimp.RunMode.NONINTERACTIVE,im,Gio.File.new_for_path('mono.png'))
"""
def external(step,exe,data):
    if step=='pdf':
        Path('document.odt').write_bytes(data)
        args=['-env:UserInstallation='+(Path.cwd()/'office').as_uri(),'--headless','--norestore','--convert-to','pdf','document.odt']
        out='document.pdf'
    elif step=='png':
        Path('card.svg').write_bytes(data)
        args=['card.svg','--export-filename=frame.png']
        out='frame.png'
    elif step=='gray':
        Path('source.png').write_bytes(data)
        args=['-nidfs','--batch-interpreter=python-fu-eval','-b',GRAY,'--quit']
        out='mono.png'
    elif step=='video':
        Path('frame.png').write_bytes(data)
        args=['-nostdin','-loglevel','error','-loop','1','-i','frame.png','-t','5','-vf',
              'fade=in:0:12,fade=out:112:13,format=yuv420p','-c:v','libx264','-threads','2','-movflags','+faststart','clip.mp4']
        out='clip.mp4'
    else:
        require(step=='bars','Недоступный шаг')
        items=data.decode().split()
        require(1<=len(items)<=40 and all(re.fullmatch(r'[1-9][0-9]{0,5}',v) for v in items),
                'Введите от 1 до 40 положительных целых чисел до 999999 через пробел')
        Path('values.json').write_text(json.dumps(list(map(int,items))),encoding='ascii')
        Path('chart.py').write_text(BARS,encoding='ascii')
        args=['--background','--factory-startup','--disable-autoexec','--threads','2','--python-exit-code','2','--python','chart.py']
        out='chart.glb'
    status=subprocess.run([exe,*args],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    p=Path(out)
    require(status.returncode==0 and p.is_file() and not p.is_symlink() and p.stat().st_nlink==1
            and 0<p.stat().st_size<=LIMIT,'Не получен результат от '+STEPS[step][2]+' или превышен размер 4 МиБ')
    return p.read_bytes()

def confine():
    """Inherit restrictions for fixed tools when Linux supports Landlock."""
    if not sys.platform.startswith('linux') or os.uname().machine not in ('x86_64','aarch64'):
        return 'process'
    import ctypes as c
    libc=c.CDLL(None,use_errno=True)
    if libc.prctl(38,1,0,0,0)!=0:
        return 'process'
    abi=libc.syscall(444,0,0,1)
    if abi<3:
        return 'process'
    # Allow filesystem mutations only underneath this disposable directory.
    rights=sum(1<<n for n in [1,*range(4,15)])
    attrs=(c.c_uint64*2)(rights,3 if abi>=4 else 0)
    fd=libc.syscall(444,c.byref(attrs),16 if abi>=4 else 8,0)
    require(fd>=0,'Не удалось ограничить запись')
    directory=os.open('.',os.O_PATH|os.O_CLOEXEC)
    try:
        rule=(c.c_uint64*2)(rights,directory)
        require(libc.syscall(445,fd,1,c.byref(rule),0)==0 and libc.syscall(446,fd,0)==0,
                'Не удалось включить изоляцию')
    finally:
        os.close(directory)
        os.close(fd)
    return 'landlock+tcp' if abi>=4 else 'landlock'

def work():
    require(sys.stdin.buffer.read(1)==b'1','Нет разрешения на запуск')
    mode=confine()
    Path('mode').write_text(mode,encoding='ascii')
    msg=json.loads(Path('request').read_bytes())
    Path('request').unlink()
    plan(msg['steps'])
    data=msg['body'].encode()
    for i,step in enumerate(msg['steps']):
        Path('progress').write_text(str(i+1),encoding='ascii')
        tool=STEPS[step][2]
        data=external(step,msg['tools'][tool],data) if tool else convert(step,data.decode())
        require(0<len(data)<=LIMIT,'Предел результата 4 МиБ')
        if STEPS[step][1] in ('txt','json'):
            require(len(data.decode())<=60000,'Сократите материал до 60 000 знаков результата')
    Path('output').write_bytes(data)

if __name__=='__main__':
    try:
        work()
    except Exception as exc:
        err=str(exc) if type(exc) is ValueError else 'Не удалось обработать данные'
        Path('error').write_text(err[:180],encoding='utf-8')
        sys.exit(1)
