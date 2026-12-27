"""Mango CLI. Read UTF-8 from stdin. Only new files in the current folder."""
from pathlib import Path
import argparse,json,os,sys
BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(BASE))
from project import check,safe,guarded,dump
from automation372 import Panel,catalog
from flow_worker372 import plan

def destination(path,fmt):
    check(safe(path) and len(path)<=255 and not set(path).intersection('/<>"|?*')
          and Path(path).suffix.lower()=='.'+fmt,'Укажите новое имя файла в текущей папке с расширением .'+fmt)
    p=guarded(Path.cwd().resolve(),path)
    check(not p.exists(),'Файл уже существует. Выберите другое имя.')
    return p

def export(path,fmt,data):
    p=destination(path,fmt)
    try:
        with p.open('xb') as f:f.write(data)
    except FileExistsError:raise ValueError('Файл уже существует. Выберите другое имя.') from None

def main(argv):
    args=argparse.ArgumentParser(description='Mango 37.2 · Автоматизация без сети')
    args.add_argument('--json',action='store_true',help='Структурированный вывод (используется по умолчанию)')
    cmd=args.add_subparsers(dest='action',required=True)
    for a in ['list','history','probe']:
        cmd.add_parser(a)
    for a in ['run','test']:
        p=cmd.add_parser(a,help='Текст UTF-8 через стандартный ввод')
        p.add_argument('steps',nargs='+')
        p.add_argument('--timeout',type=int,default=60)
        p.add_argument('--name',default='Mango CLI')
        if a=='run':p.add_argument('--out')
    p=cmd.add_parser('restore')
    p.add_argument('id')
    p.add_argument('--out',required=True)
    opts=args.parse_args(argv)
    if opts.action=='list':return catalog()
    # Separate private CLI history, never impersonate a signed-in desktop user.
    panel=Panel(Path(os.getenv('MANGO36_HOME') or Path.home()/'.mango-workshop')/'cli372')
    if opts.action=='probe':return panel.command(dict(action='probe'))['events'][0]
    if opts.action=='history':return panel.store.state()
    if opts.action=='restore':
        v,data=panel.store.get(opts.id)
        export(opts.out,v['fmt'],data)
        panel.store.event('ok','Экспорт версии '+opts.id[:8])
        return dict(id=opts.id,output=opts.out,sha256=v['digest'])
    r=dict(steps=opts.steps,timeout=opts.timeout,name=opts.name)
    if opts.action=='run' and opts.out is not None:
        destination(opts.out,plan(r['steps']))
    raw=sys.stdin.buffer.read(240004)
    check(len(raw)<=240003,'Материал слишком большой')
    panel.command(dict(action=opts.action,recipe=r,body=raw.decode('utf-8-sig')))
    try:panel.thread.join()
    finally:panel.close()
    job=panel.job
    check(job['state']!='error',job.get('error','Ошибка запуска'))
    if opts.action=='test':return job
    v,data=panel.store.get(job['result'])
    if opts.out:export(opts.out,v['fmt'],data)
    return dict(id=v['id'],sha256=v['digest'],output=opts.out,mode=v['mode'],fmt=v['fmt'],
                size=len(data),text=v['preview'] if not opts.out else '')

if __name__=='__main__':
    try:
        result=main(sys.argv[1:])
    except Exception as exc:
        msg=str(exc) if type(exc)==ValueError else 'Проверьте UTF-8, права доступа и свободное место'
        sys.stdout.buffer.write(dump(dict(error=msg))+b'\n')
        sys.exit(1)
    sys.stdout.buffer.write(dump(result)+b'\n')
