"""Private project notes, local skill matching and read-only project checks."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re,json
from project import check,guarded,text,atomic,dump,redact,uid,now,static_test,sha
PRIVATE=re.compile(r'<\s*(/?)\s*private\b[^>]*>',re.I)
def mask(s):
    out=[];last=0;depth=0
    for m in PRIVATE.finditer(s):
        if not depth:out.append(s[last:m.start()])
        if m[1]:depth=max(0,depth-1)
        else:
            if not depth:out.append('[скрыто]')
            depth+=1
        last=m.end()
    if not depth:out.append(s[last:])
    return ''.join(out)
def scrub(s):return redact(mask(s))
def tokens(s):return {w[:6] for w in re.findall(r'\w{3,}',s.casefold()) if w not in ('это','что','для','как','или','the','and')}
def memory(root,op,d):
    p=guarded(root,'memory.json')
    rows=json.loads(p.read_bytes()) if p.exists() else []
    if op=='remember':
        value=text(scrub(d['value']),3000)
        check(len(rows)<200,'Уже 200 записей. Сохраните нужные отдельно и удалите лишние.')
        check(value.replace('[скрыто]','').strip(),'В заметке только скрытые данные')
        if not any(n['value']==value for n in rows):rows.insert(0,dict(id=uid(),value=value,at=now(),source=d.get('source','заметка')[:60]))
    elif op=='forget':
        check(d.get('approved') is True)
        rows=[v for v in rows if v['id']!=d['id']]
    elif op=='memory':
        q=d.get('q','').strip()
        if not q:return rows
        keys=tokens(q)
        ranked=sorted(((len(tokens(n['value'])&keys)+5*(q.casefold() in n['value'].casefold()),n) for n in rows),key=lambda x:-x[0])
        return [n for score,n in ranked if score][:20]
    else:raise ValueError('Нет такой команды памяти')
    atomic(p,dump(rows));return rows
def digest(root,job):
    value=job['title'][:160]+'\n'+job['steps'][1]['answer'][:780]+'\nПроверка · '+job['steps'][2]['answer'][:280]
    memory(root,'remember',dict(value=value,source='Задание '+job['id'][:8]))
class Page(HTMLParser):
    def __init__(self):
        super().__init__();self.info=Counter();self.meta={};self.current='';self.ld=[];self.h1=[];self.title=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs);self.info[tag]+=1;self.current=tag
        if tag=='html' and a.get('lang'):self.info['lang']+=1
        if tag=='meta':self.meta[(a.get('name') or a.get('property') or '').lower()]=a.get('content') or ''
        if tag=='link' and (a.get('rel') or '').lower()=='canonical' and a.get('href'):self.info['canonical']+=1
        if tag=='img' and 'alt' not in a:self.info['missing']+=1
        if tag=='script' and a.get('type')=='application/ld+json':self.current='ld'
    def handle_data(self,data):
        if self.current=='title':self.title.append(data)
        if self.current=='h1':self.h1.append(data)
        if self.current=='ld':self.ld.append(data)
    def handle_endtag(self,tag):self.current=''
    def notes(self):
        i=self.info;m=self.meta
        if not ''.join(self.title).strip():yield 'Задайте осмысленный title'
        if not i['lang']:yield 'Укажите язык документа в html lang'
        if i['h1']!=1:yield 'Проверьте основной заголовок h1 · найдено '+str(i['h1'])
        if not m.get('description','').strip():yield 'Опишите страницу в meta description'
        if not i['canonical']:yield 'Проверьте необходимость канонического адреса'
        if i['missing']:yield 'Изображений без атрибута alt · '+str(i['missing'])
        if 'noindex' in m.get('robots','').lower():yield 'Установлен noindex. Уточните, нужно ли индексирование'
        if not m.get('og:title'):yield 'Добавьте заголовок для карточки ссылки, если страницу будут распространять'
        if not self.ld:yield 'Проверьте применимость структурированных данных JSON-LD'
        for raw in self.ld:
            try:json.loads(raw)
            except (RecursionError,ValueError):yield 'Некорректный JSON-LD'
def geo(body):
    p=Page();p.feed(body);p.close()
    return list(p.notes())
def recommend(exts,problems):
    items={}
    def add(ids,why):
        for i in ids.split():items.setdefault(i,why)
    if problems:add('systematic-debugging','Есть ошибки формата или маркеры слияния')
    if exts&{'.html','.htm','.vue','.css','.svelte'}:add('accessibility-engineering web-design-guidelines','В проекте есть веб-интерфейс')
    if exts&{'.jsx','.tsx'}:add('vercel-react-best-practices','Найдены файлы JSX или TSX')
    if exts&{'.kt','.java'}:add('android','Есть Kotlin или Java. Проверьте применимость для Android')
    if '.json' in exts:add('local-json','Доступно форматирование JSON без модели')
    if '.md' in exts:add('local-outline local-tasks','Есть Markdown. Можно собрать оглавление и задачи')
    if '.csv' in exts:add('local-csv','Есть таблицы CSV')
    if exts&{'.py','.tsx','.ts','.js','.rs','.kt','.java','.go','.cpp'}:add('test-driven-development requesting-code-review','Есть исходники программы')
    add('verification-before-completion','Проверка итогов работы')
    return items
CREDENTIAL=re.compile(r'-----BEGIN [A-Z ]{0,45}PRIVATE KEY-----|(?:ghp_|sk-)[\w-]{15,}|(?:password|passwd|пароль|api[_-]?key|access[_-]?token|secret|authorization|token)["\']?\s*[:=]\s*["\'][^"\'\r\n]{6,}',re.I)
def defensive(body):
    issues=[]
    for i,line in enumerate(body.splitlines(),1):
        if CREDENTIAL.search(line):issues.append((i,'Похоже на открытый секрет. Проверьте локально, при необходимости замените его.'))
        if re.match(r'^(?:<{7} |={7}$|>{7} )',line):issues.append((i,'Остался маркер слияния'))
        if len(issues)>=15:break
    return issues
def inspect(project,d):
    counts=Counter();issues=[];pages=[];hits=[];size=0;checked=0;skipped=0;broken=0
    q=text(d['q'],100).casefold() if d.get('q','').strip() else ''
    names=project.files()
    for name in names:
        ext=Path(name).suffix.lower();counts[ext]+=1
        try:
            f=project.file(name);n=f.stat().st_size
            if n>400000 or size+n>16*1024**2:skipped+=1;continue
            size+=n;src=f.read_bytes().decode('utf-8-sig')
            if '\x00' in src:skipped+=1;continue
            checked+=1
            if q:
                for number,line in enumerate(mask(src).splitlines(),1):
                    if q in line.casefold() and len(hits)<40:
                        hits.append(dict(file=name,line=number,excerpt='[скрыто]' if CREDENTIAL.search(line) else scrub(line)[:170]))
                continue
            for line,reason in defensive(src):
                if len(issues)<150:issues.append(dict(file=name,line=line,reason=reason))
            if ext in ('.json','.py','.csv','.html','.htm'):
                t=static_test((name,src))
                if not t['ok']:
                    broken+=1
                    if len(issues)<150:issues.append(dict(file=name,line=0,reason='Не пройдена проверка · '+t['test']))
            if ext in ('.html','.htm') and len(pages)<40:pages.append(dict(file=name,notes=geo(src)))
        except (ValueError,UnicodeError,OSError,RecursionError,AssertionError):skipped+=1
    return dict(count=checked,skipped=skipped,issues=issues,pages=pages,hits=hits,extensions=counts,skills=recommend(set(counts),broken),at=now())
