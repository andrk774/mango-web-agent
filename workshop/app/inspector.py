"""Fixed, local inspections. Reads one snapshot from a pipe, never imports project code."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from project import *
def inspect_text(name,body):
    row=static_test((name,body))
    if not row['ok']:return row
    ext=Path(name).suffix.lower()
    try:
        if ext=='.py':
            compile(body,name,'exec',dont_inherit=True)
            row['test']='Python · компиляция без запуска'
        elif ext in ('.htm','.html'):
            from html.parser import HTMLParser
            class Markup(HTMLParser):
                def __init__(self):super().__init__();self.ids=set()
                def handle_starttag(self,k,args):
                    ident=dict(args).get('id')
                    if ident:
                        check(ident not in self.ids,'Повтор id · строка '+str(self.getpos()[0]))
                        self.ids.add(ident)
            test=Markup();test.feed(body);test.close()
            row['test']='HTML · разметка и уникальность id'
        elif ext=='.json':
            def strict(pairs):
                check(len(pairs)==len(dict(pairs)),'Повтор поля JSON')
                return dict(pairs)
            def constant(x):raise ValueError('Недопустимое значение JSON')
            json.loads(body,object_pairs_hook=strict,parse_constant=constant)
            row['test']='JSON · структура и поля'
        elif ext=='.md':
            row['test']='Markdown · блоки кода'
            fence=None
            for line in body.splitlines():
                if line.lstrip().startswith(('\x60'*3,'~~~')):
                    ch=line.strip()[0]
                    if fence is None:fence=ch
                    elif fence==ch:fence=None
            check(not fence,'Блок кода не закрыт')
    except (ValueError,SyntaxError,RecursionError) as e:
        row.update(ok=False,code=1,log=redact(str(e))[:260])
    return row
if __name__=='__main__':
    from resources36 import limit
    limit(300,5)
    name,body=json.loads(sys.stdin.buffer.read())
    try:report=inspect_text(name,body)
    except Exception:report=dict(file=name,test='Разбор',code=1,log='Данные слишком сложны для разбора',ok=False,sha=sha(body.encode()))
    sys.stdout.buffer.write(dump(report))

