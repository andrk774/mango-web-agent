"""Explicit, single-use approval of a specific snapshot and fixed destination."""
import asyncio,base64,os,re,secrets,time
from email.message import EmailMessage
from urllib.parse import quote
import aiohttp
from net import Problem

CONFIG={'sheets':('MANGO_SHEETS_TOKEN','MANGO_SHEET_ID'),
        'drive':('MANGO_DRIVE_TOKEN',), 'gmail':('MANGO_GMAIL_TOKEN',),
        'notion':('MANGO_NOTION_TOKEN','MANGO_NOTION_PAGE'),
        'telegram':('MANGO_TELEGRAM_BOT_TOKEN','MANGO_TELEGRAM_CHAT_ID')}
pending={}
def configured(service):
    return all(os.getenv(k) for k in CONFIG[service])

def destination(service,to=''):
    if service not in CONFIG or not configured(service):raise Problem('Сервис ещё не настроен на сервере.')
    if service=='gmail':
        if not re.fullmatch(r'[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,24}',to):raise Problem('Укажите один адрес получателя.')
        return to
    if service=='drive':return 'Мой диск'
    value=os.environ[CONFIG[service][1]]
    if not re.fullmatch(r'[\w-]{1,140}',value):raise Problem('Проверьте получателя на сервере.')
    return value

def preview(service,to,key,title,text,rows):
    dest=destination(service,to)
    if service=='sheets':
        rows=rows or [{'Отчёт':title,'Текст':text[:30000]}]
        keys=list(dict.fromkeys(k for row in rows for k in row))
        content=[keys]+[[str(row.get(k,'')) for k in keys] for row in rows]
    else:
        limit={'notion':1800,'telegram':3800,'drive':50000,'gmail':50000}[service]
        if len(text)>limit:raise Problem('Отчёт слишком длинный для этого сервиса. Скачайте его файлом.')
        content=text
    import json
    if len(json.dumps(content,ensure_ascii=False))>100000:raise Problem('Слишком большой отчёт. Скачайте его файлом.')
    now=time.monotonic()
    for t in list(pending):
        if now>pending[t][0]:pending.pop(t)
    if len(pending)>=24:raise Problem('Слишком много открытых запросов. Подождите две минуты.')
    ticket=secrets.token_urlsafe(24)
    details=dict(service=service,to=dest,title='Mango · '+' '.join(title.split())[:110],content=content,job=key)
    pending[ticket]=(now+120,details)
    return dict(ticket=ticket,**details)

async def transmit(service,method,url,**kwargs):
    headers=kwargs.pop('headers',{})
    if service!='telegram':headers['Authorization']='Bearer '+os.environ[CONFIG[service][0]]
    try:
        async with aiohttp.ClientSession(trust_env=False,timeout=aiohttp.ClientTimeout(total=25)) as c:
            async with c.request(method,url,headers=headers,allow_redirects=False,**kwargs) as r:
                if not 200<=r.status<300:raise Problem('Сервис вернул HTTP '+str(r.status)+'. Проверьте доступ.')
                if service=='telegram' and not (await r.json()).get('ok'):raise Problem('Telegram отклонил запрос.')
    except (aiohttp.ClientError,OSError,ValueError):raise Problem('Ответ не получен. Перед повтором проверьте сервис.') from None

def telegram(method):
    return 'https://api.telegram.org/bot'+os.environ['MANGO_TELEGRAM_BOT_TOKEN']+'/'+method

async def probe(service):
    if not configured(service):raise Problem('Переменные для подключения не заданы.')
    if service=='gmail':raise Problem('Для Gmail используется право отправки. Чтение почты отключено.')
    dest=destination(service)
    options={}
    if service=='notion':options['headers']={'Notion-Version':'2022-06-28'}
    url={'telegram':lambda:telegram('getMe'),
         'notion':lambda:'https://api.notion.com/v1/pages/'+dest,
         'drive':lambda:'https://www.googleapis.com/drive/v3/about?fields=kind',
         'sheets':lambda:'https://sheets.googleapis.com/v4/spreadsheets/'+dest+'?fields=spreadsheetId'}[service]()
    await transmit(service,'GET',url,**options)

async def confirm(ticket,job_exists):
    expiry,d=pending.pop(ticket,(0,None))
    if not d or time.monotonic()>expiry or not job_exists(d['job']):raise Problem('Сформируйте новый предпросмотр.')
    s,t,title,body=d['service'],d['to'],d['title'],d['content']
    if destination(s,t)!=t:raise Problem('Получатель изменился. Проверьте ещё раз.')
    args={}
    if s=='telegram':
        url=telegram('sendMessage')
        args['json']={'chat_id':t,'text':title+'\n\n'+body,'link_preview_options':{'is_disabled':True}}
    if s=='gmail':
        msg=EmailMessage()
        msg['To']=t;msg['Subject']=title;msg.set_content(body)
        url='https://gmail.googleapis.com/gmail/v1/users/me/messages/send'
        args['json']={'raw':base64.urlsafe_b64encode(msg.as_bytes()).decode()}
    if s=='drive':
        url='https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart'
        data=aiohttp.MultipartWriter('related')
        data.append_json({'name':title+'.txt'});data.append(body,{'Content-Type':'text/plain; charset=utf-8'})
        args['data']=data
    if s=='sheets':
        url='https://sheets.googleapis.com/v4/spreadsheets/'+t+'/values/A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS'
        args['json']={'values':body}
    if s=='notion':
        url='https://api.notion.com/v1/pages'
        args['headers']={'Notion-Version':'2022-06-28'}
        def block(text):return [{'type':'text','text':{'content':text}}]
        args['json']={'parent':{'page_id':t},'properties':{'title':{'title':block(title)}},
                      'children':[{'object':'block','type':'paragraph','paragraph':{'rich_text':block(body)}}]}
    await transmit(s,'POST',url,**args)
    return dict(ok=True)

