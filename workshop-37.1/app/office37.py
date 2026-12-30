"""Bounded round-trip editing. Only targeted XML parts are serialized."""
import base64,io,json,re,zipfile,math
from contextlib import contextmanager
from urllib.parse import unquote
from xml.dom import minidom
from xml.etree import ElementTree as ET
import zlib
from formats372 import checked_entries
from pathlib import Path
from project import check,dump,atomic,sha,guarded,uid,now,text
MAX=8*1024**2
PART={'docx':r'word/document\.xml','pptx':r'ppt/slides/slide[1-9]\d*\.xml','xlsx':r'xl/worksheets/sheet[1-9]\d*\.xml'}
# Preflight every member before extracting text or rewriting an OOXML package.
# The editor preserves untouched parts, so limiting checks to the visible pages
# would also preserve unsupported active content on export.
BLOCKED='Документ содержит неподдерживаемые объекты или связи. Для извлечения текста откройте «Защита → Проверка».'
INVALID='Не удалось проверить структуру Office. Для извлечения текста откройте «Защита → Проверка».'
MEDIA=('.png','.jpg','.jpeg','.gif','.bmp','.tif','.tiff','.wmf','.emf','.webp','.wdp','.ico')
ACTIVE_PATH=re.compile(r'(?:^|/)(?:_xmlsignatures|embeddings|oleobjects|activex|externallinks|querytables|macrosheets|intlmacrosheets|dialogSheets|webextensions|customui|ctrlprops|controls|connections\.xml)(?:/|$)|vbaproject|vbadata|oleobject',re.I)
ACTIVE_TYPE=re.compile(r'macroenabled|macrosheet|vbaproject|vbadata|oleobject|activex|externalLink|querytable|connections|webextension|attachedtemplate|afchunk|customui|(?:^|/)(?:package|control|attachedtoolbars|ole|hyperlinkexternal)$',re.I)
ACTIVE_TAGS={'oleobject','oleobj','object','embeddedobject','control','activex','altchunk','ddelink','olelink',
             'externalbook','externalreferences','externaldata','externalreference','connection',
             'querytable','webextension','attachedtemplate','script','movie','embeddedpackage'}
FIELDS=re.compile(r'\b(?:DDE(?:AUTO)?|INCLUDE(?:TEXT|PICTURE)|LINK|HYPERLINK|DATABASE|MACROBUTTON|EMBED)\b',re.I)
FORMULA=re.compile(r'(?:\b(?:WEBSERVICE|HYPERLINK|RTD|DDE|CALL|REGISTER(?:\.ID)?|EXEC|IMAGE|IMPORTXML)\s*\(|\||\[[^\]]{1,512}\][^!]{0,255}!)',re.I)

def xml_data(raw):
    check(len(raw)<=5*1024**2 and b'\0' not in raw and not re.search(b'<!DOCTYPE|<!ENTITY',raw,re.I)
          and raw.count(b'<')<130000,'XML слишком большой или содержит объявления')
    raw.decode('utf-8-sig')
    check(not re.match(br'\s*<\?xml[^?]*encoding\s*=\s*["\'](?!utf-?8["\'])',raw.removeprefix(b'\xef\xbb\xbf'),re.I),'XML должен быть в UTF-8')
    return raw

def local_name(value):
    return value.rsplit('}',1)[-1].lower()

def inspect_xml(name,body):
    # Iterative parse, UTF-8 only, no document type declarations or callbacks.
    depth=0
    instruction=''
    expected='relationships' if name.endswith('.rels') else 'types' if name=='[content_types].xml' else None
    for event,node in ET.iterparse(io.BytesIO(xml_data(body)),events=('start','end','pi')):
        check(event!='pi',BLOCKED)
        tag=local_name(node.tag)
        if event=='start':
            depth+=1
            check(depth<=128,INVALID)
            if expected and depth==1:check(tag==expected,INVALID)
            check(tag not in ACTIVE_TAGS,BLOCKED)
            attrs={local_name(k):v.strip() for k,v in node.attrib.items()}
            if tag=='relationship':
                target=unquote(attrs.get('target','')).strip()
                check(target and attrs.get('targetmode','internal').lower()=='internal' and
                      not target.startswith('//') and not re.search(r'[:\\\x00-\x1f]',target) and
                      not ACTIVE_TYPE.search(attrs.get('type','')),BLOCKED)
            if tag in ('default','override'):
                check(not ACTIVE_TYPE.search(attrs.get('contenttype','')),BLOCKED)
            if tag in ('fldchar','fldsimple'):
                instruction=attrs.get('instr','')
                check(not FIELDS.search(instruction),BLOCKED)
            if 'action' in attrs:
                check(not re.search(r'(?:macro|program|launch|file|ole)',attrs['action'],re.I),BLOCKED)
            continue
        if tag in ('instrtext','delinstrtext'):
            instruction=instruction[-32:]+(node.text or '')
            check(not FIELDS.search(instruction),BLOCKED)
        elif tag in ('f','formula','formula1','formula2','definedname','calculatedcolumnformula','totalsrowformula'):
            check(not FORMULA.search(node.text or ''),BLOCKED)
        depth-=1
        node.clear()

def preflight(archive,kind):
    entries=checked_entries(archive,2600,48*1024**2)
    names=[entry.filename for entry in entries]
    check('[Content_Types].xml' in names,INVALID)
    parts=[name for name in names if re.fullmatch(PART[kind],name)]
    check(0<len(parts)<=300,'Нет доступных страниц')
    for entry in entries:
        name=unquote(entry.filename).lower()
        check(not ACTIVE_PATH.search(name) and not re.search(r'[:\\\x00-\x1f]',name) and
              not name.startswith('/') and '..' not in name.split('/'),BLOCKED)
        if entry.is_dir():continue
        printer=re.fullmatch(r'(?:word|xl|ppt)/printersettings/printersettings[1-9]\d*\.bin',name)
        check(name.endswith(('.xml','.rels',*MEDIA)) or printer,BLOCKED)
        data=archive.read(entry)
        check(not data.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'),BLOCKED)
        if name.endswith(('.xml','.rels')):
            # Some legacy ancillary parts are plain UTF-8 labels, without XML markup.
            if b'<' not in data and name.endswith('.xml') and name!='[content_types].xml' and entry.filename not in parts:
                xml_data(data)
                continue
            inspect_xml(name,data)
    return names,sorted(parts,key=lambda n:int(re.search(r'\d+',n)[0]) if kind!='docx' else 0)

@contextmanager
def checked_package(raw,kind):
    check(kind in PART and 0<len(raw)<=MAX,'Нужен файл Office до 8 МиБ')
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            names,parts=preflight(archive,kind)
            yield archive,names,parts
    except (zipfile.BadZipFile,ET.ParseError,UnicodeError,RuntimeError,NotImplementedError,zlib.error,EOFError) as exc:
        raise ValueError(INVALID) from exc

def check_import(raw,kind):
    if kind in PART:
        with checked_package(raw,kind):
            pass

def readxml(b):
    return minidom.parseString(xml_data(b))

def find(p,name):return p.getElementsByTagNameNS('*',name)
def vals(t):return ''.join(n.data for n in t.childNodes if n.nodeType in (3,4))
def put(t,v):
    for n in list(t.childNodes):t.removeChild(n)
    t.appendChild(t.ownerDocument.createTextNode(v))
    if t.localName=='t' and v!=v.strip():t.setAttribute('xml:space','preserve')
def replace_runs(runs,v):
    # Keep original style boundaries. Preserve runs around the changed interval.
    original=''.join(map(vals,runs))
    i=0
    while i<min(len(v),len(original)) and v[i]==original[i]:i+=1
    j=0
    while j<min(len(v),len(original))-i and v[-1-j]==original[-1-j]:j+=1
    off=0;added=False
    for k,t in enumerate(runs):
        s=vals(t);left=max(0,min(len(s),i-off));right=max(0,min(len(s),len(original)-j-off))
        part=s[:left]
        if not added and (off+len(s)>i or k==len(runs)-1):
            part+=v[i:len(v)-j];added=True
        part+=s[right:]
        if part!=s:put(t,part)
        off+=len(s)
def child(parent,local):
    n=parent.ownerDocument.createElementNS(parent.namespaceURI,(parent.prefix+':' if parent.prefix else '')+local)
    parent.appendChild(n);return n
def workbook(cell,strings):
    typ=cell.getAttribute('t')
    f=find(cell,'f');v=find(cell,'v')
    raw=vals(v[0]) if v else ''
    if f:return '='+vals(f[0]),'формула',not f[0].attributes.length
    if typ=='s':
        check(raw.isdecimal() and int(raw)<len(strings),'Нет строки XLSX')
        return strings[int(raw)],'строка',True
    if typ=='inlineStr':return ''.join(map(vals,find(cell,'t'))),'строка',True
    if typ in ('','n'):return raw,'число',True
    return raw,typ,False
def write_cell(cell,v,mode):
    if mode=='формула':
        expr=v[1:].strip()
        check(v.startswith('=') and len(expr)<=600 and re.fullmatch(r'(?:[0-9.,:() +*/^%-]|\$?[A-Z]{1,3}\$?[1-9][0-9]*|(?:SUM|AVERAGE|MIN|MAX|COUNT|ROUND|ABS)(?=\())+',expr,re.I) and expr.count('(')==expr.count(')'),'Поддерживаются простые формулы Excel, например =SUM(A1:A5)')
        put(find(cell,'f')[0],expr)
        for t in find(cell,'v'):cell.removeChild(t)
    elif mode=='число':
        check(re.fullmatch(r'-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?',v) and math.isfinite(float(v)),'Введите число с точкой')
        put((find(cell,'v') or [child(cell,'v')])[0],v)
    elif cell.getAttribute('t')=='inlineStr' and find(cell,'t'):replace_runs(find(cell,'t'),v)
    else:
        for n in list(cell.childNodes):
            if n.nodeType==1 and n.localName in ('v','is'):cell.removeChild(n)
        cell.setAttribute('t','inlineStr');put(child(child(cell,'is'),'t'),v)
def process(raw,kind,changes):
    check(kind in PART and 0<len(raw)<=MAX and isinstance(changes,dict),'Нужен файл Office до 8 МиБ')
    rows=[];updates={};strings=[];used=set();size=0
    with checked_package(raw,kind) as (z,names,elements):
        if kind=='xlsx' and 'xl/sharedStrings.xml' in names:
            with readxml(z.read('xl/sharedStrings.xml')) as doc:
                strings=[''.join(map(vals,find(t,'t'))) for t in find(doc,'si')]
        for index,name in enumerate(elements):
            changed=False
            with readxml(z.read(name)) as doc:
                for idx,p in enumerate(find(doc,'c' if kind=='xlsx' else 'p')):
                    if kind=='xlsx':
                        if not any(find(p,n) for n in ('f','v','is')):continue
                        s,mode,editable=workbook(p,strings)
                        label='Лист '+str(index+1)+' · '+p.getAttribute('r')+' · '+mode
                    else:
                        runs=[n for n in find(p,'t') if n.parentNode and n.parentNode.parentNode==p]
                        if not runs:continue
                        s=''.join(map(vals,runs));editable=not (find(p,'fldChar') or find(p,'instrText'))
                        label=('Абзац ' if kind=='docx' else 'Слайд '+str(index+1)+' · ')+str(idx+1)
                    k=str(len(rows));size+=len(s)
                    check(size<=1000000 and len(rows)<10000,'Предел редактора 10 000 записей или 1 млн знаков')
                    rows.append(dict(label=label,value=s,edit=editable,key=k))
                    if k in changes:
                        v=changes[k];used.add(k)
                        check(editable and isinstance(v,str) and len(v)<=50000 and not re.search(r'[\x00-\x08\x0b-\x1f\ud800-\udfff\ufffe\uffff]',v),'Недопустимое значение или защищённая ячейка')
                        if kind=='xlsx':write_cell(p,v,mode)
                        else:replace_runs(runs,v)
                        changed=True
                if changed:updates[name]=doc.toxml(encoding='utf-8')
        check(used==set(changes),'Номера фрагментов изменились')
        if kind=='xlsx' and updates and 'xl/workbook.xml' in names:
            with readxml(z.read('xl/workbook.xml')) as doc:
                if find(doc,'calcPr'):
                    calc=find(doc,'calcPr')[0]
                    calc.setAttribute('fullCalcOnLoad','1');calc.setAttribute('forceFullCalc','1')
                    updates['xl/workbook.xml']=doc.toxml(encoding='utf-8')
        if not changes:return rows,raw
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as target:
            for n in names:target.writestr(n,updates[n] if n in updates else z.read(n))
        check(out.tell()<=MAX,'Копия превысила 8 МиБ')
        return rows,out.getvalue()
def openfile(d):
    check(type(d.get('body')) is str and len(d['body'])<=4*((MAX+2)//3),'Выберите документ до 8 МиБ')
    raw=base64.b64decode(d['body'],validate=True)
    name=text(d['name'],140)
    kind=Path(name).suffix.lower()[1:]
    check(0<len(raw)<=MAX and kind in (*PART,'md','txt','html','pdf'),'Выберите документ до 8 МиБ')
    if kind=='pdf':
        check(re.match(br'%PDF-(?:1\.[0-7]|2\.0)[\r\n \t]',raw) and
              re.search(br'%%EOF[\s\0]*$',raw[-1024:]),'Неверный или неполный PDF');rows=[]
    elif kind in PART:rows,_=process(raw,kind,{})
    else:
        check(len(raw)<=1000000,'Текст до 1 МБ')
        rows=[dict(key='0',label=name,value=raw.decode('utf-8-sig'),edit=True)]
    return dict(name=name,kind=kind,rows=rows,body=d['body'],changes={},annotations=[],revision='',id=uid())
def command(root,d):
    op=d['op']
    if op=='open':return openfile(d)
    if op=='shelf':
        entries=[]
        for p in root.glob('doc-*.json'):
            if p.is_symlink():continue
            obj=json.loads(guarded(root,p.name).read_bytes())
            entries.append({k:obj[k] for k in ('name','id','at','revision')})
        return sorted(entries,key=lambda a:a['at'],reverse=True)
    ident=d['id'];check(re.fullmatch('[a-f0-9]{32}',ident))
    path=guarded(root,'doc-'+ident+'.json')
    old=json.loads(path.read_bytes()) if path.exists() else None
    if op=='resume':
        check(old,'Копия не найдена')
        return dict(openfile(old),**old)
    check((old or {}).get('revision','')==d['revision'],'Копия изменилась в другой вкладке. Сохраните правки отдельно.')
    if op=='discard':
        check(old and d.get('confirm') is True);path.unlink();return {}
    if op=='save':
        if not old:
            check(len(list(root.glob('doc-*.json')))<20,'Уже 20 копий. Сохраните нужные и освободите полку.')
            old=openfile(d)
        else:
            kind=Path(old['name']).suffix.lower()[1:]
            if kind in PART:check_import(base64.b64decode(old['body'],validate=True),kind)
        changes=d['changes'];ann=d.get('annotations',[])
        check(isinstance(changes,dict) and isinstance(ann,list) and len(dump([changes,ann]))<=3500000,'Слишком много правок')
        obj=dict(id=ident,revision=uid(),name=old['name'],body=old['body'],at=now(),changes=changes,annotations=ann)
        b=dump(obj)
        check(sum(f.stat().st_size for f in root.glob('doc-*.json') if f!=path)+len(b)<=192*1024**2,'Полка заполнена')
        atomic(path,b);return dict(revision=obj['revision'])
    if op=='export':
        check(old,'Сначала сохраните копию')
        raw=base64.b64decode(old['body'])
        kind=Path(old['name']).suffix.lower()[1:]
        if kind in PART:
            _,out=process(raw,kind,old['changes'])
            rows,_=process(out,kind,{})
            check(all(rows[int(i)]['value']==v for i,v in old['changes'].items()),'Не удалось проверить правки')
            return out
        if kind in ('txt','md','html'):return old['changes'].get('0',raw.decode('utf-8-sig')).encode()
    raise ValueError('Неизвестная операция редактора')
