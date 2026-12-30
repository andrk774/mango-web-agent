"""Bounded offline readers. No extraction, external links, live HTML or scripts."""
import base64,datetime,io,re,zipfile
from formats372 import checked_entries,read_json
from email import policy
from email.parser import BytesParser
from email.utils import parseaddr
from html.parser import HTMLParser
from pathlib import PurePosixPath
from project import check,text,sha,dump

M=1024*1024
CATS=('Личные','Проекты','Согласование')
def plain(s,n=200):
    return re.sub(r'[\0-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]','',str(s or '')).strip()[:n]
def filename(s):
    return plain(str(s).replace('\\','/').rsplit('/',1)[-1],160) or 'attachment.bin'
def attachment(name,data):
    check(len(data)<=4*M,'Одно вложение до 4 МиБ')
    return dict(name=filename(name),size=len(data),digest=sha(data),data=base64.b64encode(data).decode())
def item(kind,source,**kwargs):
    return dict(kind=kind,source=source,**kwargs)
def mail(source,subject,sender,body,**kw):
    check(len(body)<=120000,'Текст одного сообщения до 120 000 знаков')
    return item('mail',source,title=plain(subject) or 'Без темы',sender=plain(sender) or 'Без отправителя',body=plain(body,120000),**kw)
class Extract(HTMLParser):
    def __init__(self):
        super().__init__();self.parts=[];self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ('style','script','head'):self.skip+=1
        if tag in ('br','div','p','li'):self.parts.append('\n')
    def handle_endtag(self,tag):
        if tag in ('style','script','head') and self.skip:self.skip-=1
    def handle_data(self,data):
        if not self.skip:self.parts.append(data)
def eml(data):
    msg=BytesParser(policy=policy.default).parsebytes(data)
    chosen=msg.get_body(preferencelist=('plain','html'))
    body=''
    if chosen and not chosen.get_filename():
        body=chosen.get_content(errors='replace')
        if chosen.get_content_subtype()=='html':
            reader=Extract();reader.feed(body);reader.close();body=''.join(reader.parts)
    files=[]
    for i,part in enumerate(msg.walk()):
        check(i<160,'Слишком много частей письма')
        if part.is_multipart():continue
        if part.get_filename() or part.get_content_disposition()=='attachment' or part.get_content_maintype()!='text':
            files.append(attachment(part.get_filename() or 'part-'+str(i),part.get_payload(decode=True) or b''))
    check(len(files)<=32,'Слишком много вложений')
    author=plain(msg.get('From'))
    return [mail('eml-'+sha(data),msg.get('Subject'),author,body,files=files,address=plain(parseaddr(author)[1]),date=plain(msg.get('Date')))]
def unescape(s):
    return re.sub(r'\\([nN,;\\])',lambda m:'\n' if m[1] in 'nN' else m[1],s)
def schedule(data):
    lines=re.sub(r'\r?\n[ \t]','',data.decode('utf-8-sig')).splitlines()
    events=[];current=None;nested=0
    for line in lines:
        key,sep,value=line.partition(':')
        if not sep:continue
        field=key.split(';')[0].upper()
        if field=='BEGIN' and value.upper()=='VEVENT':
            current={};nested=0
        elif current is None:continue
        elif field=='BEGIN':nested+=1
        elif field=='END' and nested:nested-=1
        elif nested:continue
        elif field=='END' and value.upper()=='VEVENT':
            start=current.get('DTSTART','')
            check(re.fullmatch(r'\d{8}(?:T\d{6}Z?)?',start),'Нужна дата события DTSTART')
            dt=datetime.datetime.strptime(start.rstrip('Z'),'%Y%m%d' if len(start)==8 else '%Y%m%dT%H%M%S')
            zone='UTC' if start.endswith('Z') else current.get('zone','')
            label=dt.strftime('%Y-%m-%d' if len(start)==8 else '%Y-%m-%d %H:%M')+(' '+zone if zone else '')
            check(len(events)<300,'В календаре более 300 событий')
            events.append(item('event','ics-'+sha(dump(current)),title=plain(current.get('SUMMARY')) or 'Событие',
                       date=label,end=plain(current.get('DTEND')),place=plain(current.get('LOCATION')),
                       body=plain(current.get('DESCRIPTION'),16000),repeat=plain(current.get('RRULE'))))
            current=None
        elif field in ('UID','DTSTART','DTEND','SUMMARY','DESCRIPTION','LOCATION','RRULE'):
            current[field]=unescape(value)
            if field=='DTSTART':
                m=re.search(r';TZID=([^;]+)',key,re.I)
                if m:current['zone']=plain(m[1],80)
    check(events and current is None,'В файле нет законченных событий VEVENT')
    return events
def qwk(blob,encoding):
    check(encoding in ('cp866','cp437','cp1251'))
    decode=lambda b:plain(b.decode(encoding,'replace'),120000)
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=checked_entries(z,160,12*M)
        contents={}
        for entry in files:
            if entry.is_dir():continue
            path=PurePosixPath(entry.filename.replace('\\','/'))
            name=path.name.upper()
            check(name not in contents,'Повтор имени внутри QWK')
            contents[name]=z.read(entry)
        raw=contents.get('MESSAGES.DAT',b'')
        check(len(raw)>=256 and len(raw)%128==0,'Ожидается QWK с блоками MESSAGES.DAT по 128 байт')
        control=decode(contents.get('CONTROL.DAT',b'')).splitlines()
        areas={}
        if len(control)>11 and control[11].strip().isdigit():
            for j in range(12,min(len(control)-1,12+2*(int(control[11])+1)),2):
                if control[j].strip().isdigit():areas[int(control[j])]=plain(control[j+1],70)
        parts=[];offset=128
        while offset<len(raw):
            h=raw[offset:offset+128]
            count=int(h[116:122].strip())
            check(1<=count<=940 and offset+count*128<=len(raw),'Повреждены границы сообщения QWK')
            block=raw[offset:offset+count*128];offset+=count*128
            if h[122]==226:continue
            area=int.from_bytes(h[123:125],'little')
            body=decode(block[128:].replace(b'\xe3',b'\n'))
            room=areas.get(area) or 'QWK '+str(area)
            check(len(parts)<300,'Пакет содержит более 300 записей')
            parts.append(mail('qwk-'+sha(block),decode(h[71:96]),decode(h[46:71]),body,
                    room=room,to=decode(h[21:46]),date=decode(h[8:21]),files=[]))
        extras=[attachment(k,v) for k,v in contents.items() if k not in ('CONTROL.DAT','MESSAGES.DAT','DOOR.ID','WELCOME','NEWS','GOODBYE') and not k.endswith('.NDX')]
        if extras:parts.append(mail('extra-'+sha(blob),'Вложения пакета','QWK','Файлы пакета без привязки к письму',files=extras))
        return parts
def portable(data):
    packet=read_json(data,8*M)
    check(type(packet) is dict and packet.get('format')=='MangoPost/1' and type(packet.get('items'))==list,'Нужен пакет MangoPost/1')
    out=[]
    check(len(packet['items'])<=300)
    seen=set()
    for x in packet['items']:
        check(type(x) is dict and type(x.get('id')) is str,'Проверьте запись MangoPost')
        key=x['id'];check(re.fullmatch('[a-f0-9]{32}',key))
        identity=(key,x.get('receipt') is True)
        check(identity not in seen,'В пакете повторяется запись')
        seen.add(identity)
        if x.get('receipt') is True:
            out.append(item('receipt','ack-'+key,title='Подтверждение '+key[:12],ref=key,proof=text(x['proof'],64)))
        else:
            files=[]
            check(all(type(x.get(k)) is str for k in ('title','sender','body')),'Проверьте текст письма')
            check(type(x.get('files',[])) is list and len(x.get('files',[]))<=32,'Слишком много вложений')
            for f in x.get('files',[]):
                check(type(f) is dict and all(type(f.get(k)) is str for k in ('name','data','digest')),'Проверьте вложения')
                a=attachment(f['name'],base64.b64decode(f['data'],validate=True));check(a['digest']==f['digest'],'Повреждено вложение')
                files.append(a)
            check(len(files)<=32)
            out.append(mail('post-'+key,x['title'],x['sender'],x['body'],room=plain(x.get('room'),70),to=plain(x.get('to')),files=files,
                            ref=key,proof=sha(dump(x))))
    return out
def read(req):
    check(type(req.get('payload')) is str and len(req['payload'])<=4*((8*M+2)//3),'Размер пакета до 8 МиБ')
    data=base64.b64decode(req['payload'],validate=True)
    check(0<len(data)<=8*M,'Размер пакета до 8 МиБ')
    ext=req['name'].lower().rsplit('.',1)[-1]
    try:
        if ext=='eml':rows=eml(data)
        elif ext=='ics':rows=schedule(data)
        elif ext in ('qwk','zip'):rows=qwk(data,req.get('encoding','cp866'))
        elif ext in ('mpost','json'):rows=portable(data)
        else:raise ValueError('Выберите EML, ICS, QWK или MPOST')
    except (KeyError,UnicodeError,TypeError,AttributeError,IndexError,LookupError,zipfile.BadZipFile,RecursionError,RuntimeError,OverflowError) as exc:
        raise ValueError('Не удалось разобрать пакет. Проверьте формат и кодировку.') from exc
    check(0<len(rows)<=300 and len(dump(rows))<=12*M,'Допустимо от 1 до 300 записей до 12 МиБ после распаковки')
    return rows
