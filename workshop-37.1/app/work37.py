"""Separate branches, one reviewed text change at a time. Never run project scripts."""
from project import check,safe,text,uid,dump,guarded,sha,atomic,now,TEXT
from pathlib import Path
import assist37
import json,os,subprocess,shutil,ast,difflib,sys,zipfile,io
def git(root,*args):
    exe=shutil.which('git')
    check(exe and not Path(exe).resolve().is_relative_to(root),'Установите Git в системе')
    env={k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
    env.update(GIT_TERMINAL_PROMPT='0',GIT_ALLOW_PROTOCOL='',GIT_LITERAL_PATHSPECS='1')
    cmd=[exe,'-c','core.hooksPath='+os.devnull,'-c','core.fsmonitor=false','-c','protocol.allow=never','-c','submodule.recurse=false','-c','core.quotePath=false','--no-pager','-C',str(root),*args]
    r=subprocess.run(cmd,cwd=Path(sys.executable).resolve().parent,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=65,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    check(not r.returncode,'Git не выполнил операцию. Проверьте корень, состояние и доступ к репозиторию.')
    return r.stdout.decode('utf-8').rstrip('\n')
def clean(root,head=None):
    check(Path(git(root,'rev-parse','--show-toplevel')).resolve()==root,'Укажите корневую папку Git')
    ref=git(root,'rev-parse','HEAD')
    check(not head or head==ref,'Ветка изменилась. Обе версии сохранены.')
    return ref
def verify(name,s):
    try:
        if name.endswith('.py'):ast.parse(s);return True,'Python · синтаксис проверен'
        if name.endswith('.json'):json.loads(s);return True,'JSON · синтаксис проверен'
        check('\x00' not in s)
        return True,'Проверен текст UTF-8. Тесты приложения не запускались.'
    except (SyntaxError,ValueError,RecursionError) as e:return False,'Ошибка синтаксиса · '+str(e)[:180]
def path(root,name):
    check(safe(name) and Path(name).suffix.lower() in TEXT)
    p=guarded(root,name);check(p.exists() and p.stat().st_size<=250000,'Для правки нужен файл UTF-8 до 250 КБ')
    return p
def putmain(project,root,d):
    op=d['op'];store=guarded(root,'branches.json')
    work=json.loads(store.read_bytes()) if store.exists() else []
    if op=='branches':return dict(work=work,git=bool(shutil.which('git')),files=project.files())
    if op=='fork':
        check(d.get('approved') is True and len(work)<40)
        title=text(d['title'],100)
        head=clean(project.root)
        check(not git(project.root,'status','--porcelain','--untracked-files=no'),'Сначала сохраните отслеживаемые изменения в Git')
        info=git(project.root,'ls-tree','-rl','-z',head).split('\0')
        check(len(info)<=50001,'Слишком много файлов')
        size=sum(int(row.split('\t',1)[0].split()[-1]) for row in info if row and row.split('\t',1)[0].split()[-1].isdigit())
        check(shutil.disk_usage(root).free>size*2+128*1024**2,'Недостаточно места для рабочей папки и резерва 128 МиБ')
        ident=uid();folder=root/('task-'+ident);branch='mango37/'+ident[:14]
        check(not folder.exists() and not folder.is_symlink())
        git(project.root,'worktree','add','-b',branch,str(folder),head)
        a=dict(id=ident,title=title,base=head,folder=str(folder),branch=branch,size=size,at=now())
        work.insert(0,a);atomic(store,dump(work));return a
    a=next((e for e in work if e['id']==d['id']),None)
    check(a,'Ветка не найдена')
    folder=root/('task-'+a['id'])
    check(folder.is_dir() and folder.resolve()==folder and str(folder)==a['folder'])
    check(git(folder,'branch','--show-current')==a['branch'],'Рабочая папка сменила ветку')
    clean(folder,a['base'])
    def tracked(n):return git(folder,'ls-files','--error-unmatch','--',n)
    if op=='inspect':
        names=git(folder,'ls-files','-z').split('\0')
        files=[f for f in names if safe(f) and Path(f).suffix.lower() in TEXT]
        return dict(files=files[:1500],changes=git(folder,'status','--porcelain')[:5000])
    name=d['name'];target=path(folder,name);tracked(name)
    b=target.read_bytes();v=b.decode();rev=sha(b)
    if op=='edit':
        check(rev==d['rev'],'Рабочая копия изменилась')
        data=d['value'].encode();check(len(data)<=250000 and b'\0' not in data)
        atomic(target,data);b=data;v=data.decode();rev=sha(b)
    src=path(project.root,name);old=src.read_bytes()
    same=clean(project.root)==a['base'] and not git(project.root,'status','--porcelain','--',name)
    diff=''.join(difflib.unified_diff(old.decode().splitlines(True),v.splitlines(True),'ПК/'+name,'Ветка/'+name))
    ok,test=verify(name,v)
    issues=assist37.defensive(v)
    if issues:
        ok=False;test+=' · Строка '+str(issues[0][0])+' · '+issues[0][1]
    ticket=sha(dump([a['id'],name,sha(old),rev]))
    if op=='apply':
        check(d.get('approved') is True and same and ticket==d.get('ticket') and ok and old!=b,'Конфликт или устаревшая проверка. Обе версии оставлены на месте.')
        check(not git(folder,'diff','--cached','--name-only','--',name),'Сначала разберите индекс Git')
        backup=guarded(root,'before-'+ticket+'.txt')
        atomic(backup,old)
        check(src.read_bytes()==old and target.read_bytes()==b,'Данные изменились')
        atomic(src,b);return dict(backup=str(backup))
    check(op in ('edit','view'))
    return dict(value=v,rev=rev,diff=diff,ticket=ticket,test=test,conflict=not same,ready=bool(same and ok and diff))
def backup(project,root,d):
    name=guarded(root,'snapshot.zip')
    if d['op']=='createBackup':
        obj=io.BytesIO();manifest={};total=0
        with zipfile.ZipFile(obj,'w',zipfile.ZIP_DEFLATED) as z:
            for n in project.files():
                b=project.file(n).read_bytes();total+=len(b)
                check(total<=24*1024**2,'Для этой копии предел 24 МиБ')
                z.writestr('files/'+n,b);manifest[n]=sha(b)
            z.writestr('index.json',dump(dict(at=now(),files=manifest)))
        check(manifest,'Нет доступных файлов проекта')
        atomic(name,obj.getvalue())
    if not name.exists():return {}
    if d['op']=='getBackup':return name.read_bytes()
    with zipfile.ZipFile(name) as z:
        m=json.loads(z.read('index.json'))
        if d['op']=='checkBackup':
            check(all(sha(z.read('files/'+n))==h for n,h in m['files'].items()),'Контрольная сумма не совпала')
        return dict(count=len(m['files']),size=name.stat().st_size,at=m['at'])
