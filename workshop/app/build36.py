"""Reproducible offline build without arbitrary build hooks or execution of project files."""
import sys,os,hashlib,tempfile,subprocess,json,threading,time,concurrent.futures,py_compile,zipfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from project import safe,sha,text,check,dump,redact,atomic
from browser35 import alive
from inspector import inspect_text

def cases(snapshot):
    if 'mango-tests.json' not in snapshot:return []
    spec=json.loads(snapshot['mango-tests.json'])
    check(type(spec)==list and len(spec)<=100,'mango-tests.json должен содержать до 100 тестов')
    for item in spec:
        check(set(item)=={'file','rule','value'} and item['file'] in snapshot,'Выберите файлы для всех тестов')
        check(item['rule'] in ('contains','absent','json-key','function','heading'),'Неизвестный тип теста')
        check(text(item['value'],400)==item['value'])
    return spec
def assertions(name,body,tests):
    import ast
    for pos,item in enumerate(tests,1):
        if item['file']!=name:continue
        key=item['value'];r=item['rule']
        if r=='contains':ok=key in body
        if r=='absent':ok=key not in body
        if r=='json-key':
            obj=json.loads(body);ok=isinstance(obj,dict) and key in obj
        if r=='function':ok=any(isinstance(o,(ast.FunctionDef,ast.AsyncFunctionDef)) and o.name==key for o in ast.parse(body).body)
        if r=='heading':ok=any(l.startswith('#') and l.lstrip('#').strip()==key for l in body.splitlines())
        check(ok,f'Тест {pos} · {r} · {redact(key)}')
def worker(kind,source):
    from resources36 import limit
    limit(320,12)
    out=Path.cwd()/'.results';out.mkdir()
    for name,body in source.items():
        check(safe(name));p=Path(name);p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(body.encode())
    tests=cases(source) if kind=='tests' else []
    logs=[]
    for i,(name,body) in enumerate(source.items()):
        p=Path(name)
        check(sha(p.read_bytes())==sha(body.encode()))
        if kind=='build':
            if p.suffix.lower()=='.py':py_compile.compile(name,cfile=str(out/(str(i)+'.pyc')),doraise=True,invalidation_mode=py_compile.PycInvalidationMode.CHECKED_HASH)
            if p.suffix.lower()=='.json':json.loads(body)
        if kind=='tests':
            result=inspect_text(name,body)
            check(result['ok'],name+' · '+result['log'])
            assertions(name,body,tests)
        if kind=='docs' and p.suffix.lower() in ('.md','.html','.htm'):
            result=inspect_text(name,body);check(result['ok'],name+' · '+result['log'])
        logs.append(name)
    if kind=='build':
        with zipfile.ZipFile(out/'package.zip','w') as bundle:
            for name in sorted(source):bundle.writestr(zipfile.ZipInfo(name),Path(name).read_bytes())
        with zipfile.ZipFile(out/'package.zip') as bundle:check(bundle.testzip() is None)
    return dict(ok=True,log=f'Файлов {len(logs)} · тестов по правилам {len(tests)}',code=0)
NAMES={'build':'Сборка ZIP и компиляция Python','tests':'Проверки по файлам и правилам','docs':'Разметка и документация'}
def parallel(snapshot,stop,run,progress):
    check(0<len(snapshot)<=25 and sum(len(body.encode()) for body in snapshot.values())<=18*1024**2,'До 18 МиБ на одну сборку')
    run['steps']=[dict(label=t,state='waiting') for t in NAMES.values()]
    source=dump(snapshot);deadline=time.monotonic()+30
    def perform(item):
        i,kind=item;alive(stop);step=run['steps'][i];step['state']='current';progress(step['label'])
        result=dict(ok=False,log='Истекло время или превышен предел памяти',code=124)
        with tempfile.TemporaryDirectory(prefix='mango-worktree-') as folder:
            with subprocess.Popen([sys.executable,'-I','-B',str(Path(__file__).resolve()),kind],cwd=folder,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL) as proc:
                try:
                    data=source
                    while time.monotonic()<deadline:
                        alive(stop)
                        try:
                            b=proc.communicate(data,timeout=.2)[0]
                            if proc.returncode==0:result=json.loads(b)
                            break
                        except subprocess.TimeoutExpired:data=None
                finally:
                    if proc.poll() is None:proc.kill()
            if result['ok'] and kind=='build':run['artifact']=(Path(folder)/'.results/package.zip').read_bytes()
        step.update(state='done' if result['ok'] else 'failed',log=result['log'])
        return dict(test=NAMES[kind],file=kind,sha=sha(source),**result)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:return list(pool.map(perform,enumerate(NAMES)))
if __name__=='__main__':
    try:result=worker(sys.argv[1],json.loads(sys.stdin.buffer.read()))
    except Exception as exc:
        result=dict(ok=False,code=1,log=redact(str(exc))[:300] if type(exc)==ValueError else 'Проверьте синтаксис файлов и формат тестов')
    sys.stdout.buffer.write(dump(result))

