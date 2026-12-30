"""Local Business data lives beside other Mango data, not in browser storage."""
import asyncio
import importlib.util
import json
import os
import re
import sqlite3
import subprocess
import sys
from pathlib import Path

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT/'public'/'biz322'
ADDON = Path(sys.executable).resolve().parent.parent/'Mango-MarkItDown'
MAX_BYTES = 12 * 1024**2
MAX_FILE = 20 * 1024**2
CSP = ("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; "
       "connect-src 'self' blob:; img-src 'self' data: blob:; font-src 'self' data: blob:; "
       "media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; "
       "frame-src 'none'; base-uri 'none'; form-action 'none'")
EMPTY = {'format': 'mango-business-322', 'docs': [], 'files': []}


def private(req):
    from device19.service import local
    h = req.headers
    if (not req.client or not local(h.get('host',''), h.get('origin',str(req.base_url).rstrip('/')),req.client.host)
            or os.environ.get('MANGO_CLOUD_BACKUP') == '1'
            or any(k.startswith(('forwarded','x-forwarded-')) for k in h)):
        raise HTTPException(403,'Для работы с документами откройте Mango на этом компьютере по адресу 127.0.0.1.')


async def bounded(req, limit):
    data = bytearray()
    async for chunk in req.stream():
        if len(data)+len(chunk)>limit:
            raise HTTPException(413,'Превышен размер данных. Сохраните предыдущую копию.')
        data.extend(chunk)
    return bytes(data)


def validate(data):
    """Mirror the state accepted on reopening by store.js and ledger.js."""
    from datetime import date

    def check(condition):
        if not condition:
            raise ValueError

    def key(value):
        return type(value) is str and re.fullmatch('[a-f0-9]{32}', value)

    def text(value, limit=512):
        # JavaScript String.length counts UTF-16 code units.
        check(type(value) is str and len(value.encode('utf-16-le')) <= 2*limit)

    check(type(data) is dict and set(data) == set(EMPTY) and data['format'] == EMPTY['format'])
    check(all(type(data[k]) is list and len(data[k]) <= 5000 for k in ('docs','files')))
    # Reject non-finite numbers and unpaired surrogates, even inside extra metadata.
    encoded = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')
    check(len(encoded) <= MAX_BYTES)

    ids = set()
    for row in data['docs'] + data['files']:
        check(type(row) is dict and key(row.get('id')) and key(row.get('rev')) and row['id'] not in ids)
        ids.add(row['id'])
        history = row.get('history')
        check(type(history) is list and len(history) <= 32 and all(map(key, history)))
        updated = row.get('updated')
        check(type(row.get('archived')) is bool and type(updated) in (int,float)
              and 0 < updated <= 8640000000000000 and int(updated) == updated)

    # Keep the same whitespace rules as JavaScript trim() and /\s/.
    spaces = '\t\n\v\f\r \xa0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff'
    ws = str.maketrans(dict.fromkeys(spaces, ' '))
    for row in data['files']:
        text(row.get('name'))
        text(row.get('markdown'), 2000000)
        check(row['name'] and row['markdown'].strip(spaces))

    limit = (1 << 53) - 1

    def units(value, mode='rub'):
        # Prices in hundredths of the selected currency and VAT in basis points.
        value = value.translate(ws).strip(' ')
        check(len(value) <= 64)
        if mode == 'rub' and currency == 'RUB':
            value = re.sub(r' *(?:₽|р\.|руб(?:ля|ль|лей|\.)?|RUB)$', '', value, flags=re.I).strip(' ')
        if mode == 'rate':
            value = re.sub(' *%$', '', value)
        check(len(value) <= 48)
        if re.fullmatch(r'[0-9]{1,3}(?: +[0-9]{3})+(?:[.,][0-9]+)?', value):
            value = value.replace(' ', '')
        elif re.fullmatch(r'[0-9]{1,3}(?:\.[0-9]{3})+,[0-9]+', value):
            value = value.replace('.', '')
        elif re.fullmatch(r'[0-9]{1,3}(?:,[0-9]{3})+\.[0-9]+', value):
            value = value.replace(',', '')
        places = 6 if mode == 'qty' else 2
        check(re.fullmatch(r'[0-9]+(?:[.,][0-9]+)?', value))
        whole, _, fraction = value.replace(',', '.').partition('.')
        check(len(fraction) <= places)
        n = int(whole + fraction.ljust(places, '0'))
        check(n <= limit)
        return n

    def check_accounts(row):
        inn, kpp, bik, account, corr = (
            row[k].translate(ws).replace(' ', '') for k in ('inn','kpp','bik','account','corrAccount'))
        country = row.get('country') or {'RUB': 'RU', 'UZS': 'UZ'}.get(row.get('currency', 'RUB'), 'OTHER')
        if country == 'UZ':
            if inn:
                check(re.fullmatch(r'[0-9]{9}(?:[0-9]{5})?', inn))
            if bik:
                check(re.fullmatch(r'[0-9]{5}', bik))
            if account:
                check(re.fullmatch(r'[0-9]{20}', account))
            return
        if country == 'OTHER':
            return
        if inn:
            check(re.fullmatch('[0-9]{10}(?:[0-9]{2})?', inn) and len(set(inn)) > 1)
            weights = [(2,4,10,3,5,9,4,6,8)] if len(inn) == 10 else [
                (7,2,4,10,3,5,9,4,6,8), (3,7,2,4,10,3,5,9,4,6,8)]
            for w in weights:
                check(sum(int(a)*b for a,b in zip(inn,w)) % 11 % 10 == int(inn[len(w)]))
        if kpp:
            check(re.fullmatch('[0-9]{4}[0-9a-zA-Z]{2}[0-9]{3}', kpp))
        if bik:
            check(re.fullmatch('[012][0-9]{8}', bik) and int(bik))
        for number, prefix in [(account,bik[-3:]), (corr,'0'+bik[4:6])]:
            if number:
                check(re.fullmatch('[0-9]{20}', number) and int(number))
                if bik:
                    check(sum(int(c)*(7,1,3)[i%3] for i,c in enumerate(prefix + number)) % 10 == 0)

    fields = ('kind direction number date dueDate supplier inn kpp bik account corrAccount '
              'vatRate declaredTotal paid notes source').split()
    for row in data['docs']:
        for k in fields:
            text(row.get(k), 20000 if k == 'notes' else 512)
        check(type(row.get('vatIncluded')) is bool and type(row.get('stock')) is bool)
        # Older revisions carry RUB amounts and Russian details implicitly.
        currency = row.get('currency', 'RUB')
        check(currency in ('RUB', 'UZS', 'USD', 'EUR'))
        check(row.get('country', '') in ('', 'RU', 'UZ', 'OTHER'))
        purchase = row.get('purchaseId', '')
        check(type(purchase) is str and (not purchase or re.fullmatch('[a-f0-9]{24}', purchase)))
        check(not purchase or (not row['stock'] and row['direction'] == 'expense' and row['kind'] != 'contract'))
        check(row['kind'] in ('invoice','receipt','delivery','contract','act'))
        check(row['direction'] in ('income','expense') and row['supplier'].strip(spaces))
        check(row['kind'] == 'receipt' or row['number'].strip(spaces))
        for value in [row['date']] + ([row['dueDate']] if row['dueDate'] else []):
            check(date.fromisoformat(value).isoformat() == value)
        check(not row['dueDate'] or row['dueDate'] >= row['date'])
        check_accounts(row)

        contract = row['kind'] == 'contract'
        check(type(row.get('items')) is list and len(row['items']) <= 500 and (row['items'] or contract))
        subtotal = discounts = 0
        for line in row['items']:
            check(type(line) is dict)
            for k in ('name','qty','unit','price','discount'):
                text(line.get(k))
            check(line['name'].strip(spaces) and (not row['stock'] or line['unit'].strip(spaces)))
            qty = units(line['qty'], 'qty')
            amount = (qty * units(line['price']) + 500000) // 1000000
            discount = units(line['discount'].strip(spaces) or '0')
            check(qty > 0 and discount <= amount)
            subtotal += amount
            discounts += discount

        rate = units(row['vatRate'].strip(spaces) or '0', 'rate')
        check(rate <= 10000 and subtotal <= limit)
        total = subtotal - discounts
        if not row['vatIncluded']:
            total += (total*rate + 5000) // 10000
        paid = units(row['paid'].strip(spaces) or '0')
        check(total <= limit and (contract or paid <= total))
        if row['declaredTotal'].strip(spaces):
            declared = units(row['declaredTotal'])
            check((contract and not row['items']) or declared == total)


def update(db, version, raw):
    # Single compare-and-swap. A stale tab must never replace another client's edits.
    if version==0:
        cur=db.execute('INSERT OR IGNORE INTO business322(id,revision,body) VALUES(1,1,?)',(raw,))
    else:
        cur=db.execute('UPDATE business322 SET revision=revision+1,body=? WHERE id=1 AND revision=?',(raw,version))
    if cur.rowcount!=1:
        raise HTTPException(409,'Данные изменились в другой вкладке. Обновите страницу перед повторной записью.')
    return version+1


def markitdown(data,ext):
    env={k:v for k,v in os.environ.items() if k.upper() in {
        'SYSTEMROOT','WINDIR','PATH','USERPROFILE','LOCALAPPDATA','APPDATA','TEMP','TMP','TMPDIR',
        'WINEPREFIX','WINEDLLPATH','WINEDATADIR','WINELOADER','WINESERVER','WINEDEBUG','HOME','LANG'}}
    try:
        job=subprocess.run([sys.executable,'-I','-B','-X','utf8',str(ROOT/'markitdown322.py'),ext],
            input=data,capture_output=True,timeout=180,env=env,cwd=ROOT)
        if job.returncode or not job.stdout.strip() or len(job.stdout)>4*1024**2:
            raise ValueError
        return job.stdout.decode('utf-8')
    except (OSError,ValueError,subprocess.TimeoutExpired) as ex:
        raise HTTPException(422,'MarkItDown не прочитал файл. Выберите встроенный конвертер или проверьте формат.') from ex


def install(app, database):
    static=StaticFiles(directory=ASSETS)
    gate=asyncio.Semaphore(1)

    @app.get('/agent/biz322/{path:path}',include_in_schema=False)
    async def assets(path:str,request:Request):
        private(request)
        path=path or 'index.html'
        reply=await static.get_response(path,request.scope)
        ext=Path(path).suffix
        mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
              '.wasm':'application/wasm','.gz':'application/octet-stream','.bin':'application/octet-stream'}
        if ext in mime:reply.headers['Content-Type']=mime[ext]
        return reply

    @app.api_route('/agent/api/business322',methods=['GET','POST'])
    async def business(request:Request):
        private(request)
        try:
            db=database()
            db.execute('CREATE TABLE IF NOT EXISTS business322(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL,body TEXT NOT NULL)')
            if request.method=='GET':
                row=db.execute('SELECT revision,body FROM business322 WHERE id=1').fetchone()
                value=json.loads(row[1]) if row else EMPTY
                validate(value)
                return JSONResponse({'revision':row[0] if row else 0,'state':value,
                   'markitdown':(ADDON/'markitdown/__init__.py').is_file() or importlib.util.find_spec('markitdown') is not None})
            revision=request.headers.get('if-match','')
            if not re.fullmatch('[0-9]{1,15}',revision):
                raise HTTPException(428,'Нужна версия данных.')
            raw=(await bounded(request,MAX_BYTES)).decode('utf-8')
            obj=json.loads(raw)
            validate(obj)
            return {'revision':update(db,int(revision),raw)}
        except sqlite3.Error as e:
            raise HTTPException(503,'База недоступна. Проверьте свободное место и повторите.') from e
        except (ValueError,TypeError,RecursionError) as e:
            raise HTTPException(422,'Некорректные данные. Запись отменена.') from e

    @app.post('/agent/api/business322/convert/{ext}')
    async def convert(ext:str,request:Request):
        private(request)
        if ext not in ('docx','xlsx','xls','pptx','pdf','html','htm','epub'):
            raise HTTPException(415,'Формат не поддерживается этим конвертером.')
        async with gate:
            data=await bounded(request,MAX_FILE)
            return {'markdown':await asyncio.to_thread(markitdown,data,ext)}
