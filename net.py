"""Anonymous public HTTPS only. No passthrough of browser/Cloud headers."""
import asyncio, socket, ipaddress, re, json, time
from urllib.parse import urlsplit,urlunsplit,parse_qs,urljoin,urlencode,quote
from lxml import html,etree
import aiohttp
from aiohttp.resolver import ThreadedResolver

class Problem(Exception): pass

def compact(s,cap=700):
    return ' '.join(str(s or '').split())[:cap]

def public_ip(ip):
    ip=ipaddress.ip_address(ip)
    return ip.is_global and not(ip.is_multicast or ip.is_unspecified or getattr(ip,'ipv4_mapped',None))

def address(raw):
    raw=raw.strip()
    if not raw or len(raw)>2500 or re.search(r'[\s\\\x00-\x1f\x7f]',raw):
        raise Problem('Нужен адрес публичного сайта без пробелов.')
    if '://' not in raw:raw='https://'+raw
    try:
        u=urlsplit(raw)
        host=(u.hostname or '').encode('idna').decode().lower()
        ok=u.scheme=='https' and u.port in (None,443) and u.username is None and u.password is None
    except (ValueError,UnicodeError):raise Problem('Не удалось разобрать адрес.')
    if not ok or not re.fullmatch(r'(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}',host) or host.split('.')[-1] in {'localhost','local','internal','arpa','home','test','example','invalid','onion'} or host.endswith(('.chatgpt.site','.localdomain')):
        raise Problem('Доступны только публичные HTTPS-сайты на стандартном порту без данных входа.')
    if any(re.search(r'(^|[_-])(password|token|secret|auth|signature|key|session|code|credential)($|[_-])',k,re.I) for k in parse_qs(u.query)):
        raise Problem('Используйте публичную ссылку без кодов входа и ключей.')
    return urlunsplit(('https',host,u.path or '/',u.query,''))

async def check_dns(host):
    try:
        records=await asyncio.wait_for(asyncio.get_running_loop().getaddrinfo(host,443,family=socket.AF_INET,type=socket.SOCK_STREAM),10)
    except (OSError,TimeoutError):raise Problem('Не найден публичный домен '+host)
    if not records or not all(public_ip(x[4][0]) for x in records):raise Problem('Локальные адреса недоступны.')

class Resolver(ThreadedResolver):
    async def resolve(self,host,port=0,family=socket.AF_INET):
        rows=await super().resolve(host,port,family)
        # The managed environment supplies its own trusted proxy. User URLs
        # are separately checked before every hop, including proxied requests.
        if host not in self.proxies and any(not public_ip(x['host']) for x in rows):
            raise Problem('Недоступный адрес.')
        return rows

class Net:
    def __init__(self):
        self.sem=asyncio.Semaphore(12);self.allowed=[];self.reader=self
    async def start(self, *, socket_factory=None):
        from urllib.request import getproxies
        proxy=getproxies().get('https')
        resolver=Resolver();resolver.proxies={urlsplit(proxy).hostname} if proxy else set()
        self.http=aiohttp.ClientSession(trust_env=False,proxy=proxy,connector=aiohttp.TCPConnector(socket_factory=socket_factory,resolver=resolver,limit=14,family=socket.AF_INET,ttl_dns_cache=30),
            cookie_jar=aiohttp.DummyCookieJar(),timeout=aiohttp.ClientTimeout(total=14,connect=7),
            headers={'User-Agent':'MangoWebAgent/1.0 (personal public web reader)','Accept':'*/*'})
    async def close(self):await self.http.close()
    async def read(self,raw,limit=3500000,lang='ru',extra=None,origin_host=None):
        url=address(raw)
        async with self.sem:
            for hop in range(6):
                host=urlsplit(url).hostname
                if origin_host and host!=origin_host:raise Problem('Переход за пределы сайта остановлен.')
                if self.allowed and not any(host==k or host.endswith('.'+k) for k in self.allowed):raise Problem('Домен не входит в разрешённый список.')
                await check_dns(host)
                try:
                    async with self.http.get(url,allow_redirects=False,headers={'Accept-Language':lang+',en;q=0.7',**(extra or {})}) as r:
                        if r.status in (301,302,303,307,308):
                            url=address(urljoin(url,r.headers.get('Location','')));extra=None;continue
                        if r.status==429:raise Problem(host+' ограничил частоту запросов. Попробуйте позже.')
                        if r.status!=304 and not 200<=r.status<300:raise Problem(host+' · HTTP '+str(r.status))
                        data=bytearray()
                        async for chunk in r.content.iter_chunked(65536):
                            data.extend(chunk)
                            if len(data)>limit:raise Problem('Ответ сайта слишком большой.')
                        selected={k.lower():v for k,v in r.headers.items() if k.lower() in ('content-type','etag','last-modified','content-security-policy','access-control-allow-origin','x-frame-options','x-content-type-options','content-language')}
                        return dict(url=url,status=r.status,headers=selected,body=bytes(data))
                except aiohttp.ClientHttpProxyError as exc:
                    if exc.status==403:
                        raise Problem('Сетевой прокси запретил подключение к '+host+' (HTTP 403). Проверьте доступ к сайту на сервере Mango.') from None
                    raise Problem('Прокси не установил соединение с '+host+' (HTTP '+str(exc.status)+').') from None
                except (aiohttp.ClientError,TimeoutError,OSError,ValueError):raise Problem('Сайт '+host+' не ответил или недоступен из Cloud.')
        raise Problem('Слишком много перенаправлений.')

def norm(u):
    try:return address(u)
    except (Problem,ValueError,UnicodeError):return ''

def results_ddg(body):
    tree=html.fromstring(body.decode('utf-8','replace'))
    for a in tree.xpath('//a[contains(@class,"result__a")]'):
        link=a.get('href','')
        # Only return organic results, without sponsored redirects labelled as sources.
        if a.xpath('ancestor::div[contains(concat(" ",normalize-space(@class)," ")," result--ad ")]'):
            continue
        try:
            ref=urlsplit(link)
            if (ref.hostname or '').lower() in ('duckduckgo.com','www.duckduckgo.com','links.duckduckgo.com') and ref.path.startswith('/y.js'):
                continue
            url=parse_qs(ref.query).get('uddg',[link])[0]
        except ValueError:
            continue
        snip=a.xpath('ancestor::div[contains(concat(" ",normalize-space(@class)," ")," result ")][1]//*[contains(@class,"result__snippet")]')
        yield {'url':url,'title':compact(a.text_content(),240),'summary':compact(snip[0].text_content()) if snip else '','source':'DuckDuckGo'}

async def search(net,c):
    from datetime import datetime,timezone
    q=c.q.strip()
    if not q:raise Problem('Введите тему поиска.')
    lang=c.lang
    host_filter=[x.strip().lower() for x in c.domains.split(',') if x.strip()]
    include=[x for x in host_filter if not x.startswith('-')]
    exclude=[x[1:] for x in host_filter if x.startswith('-')]
    if any(not re.fullmatch(r'[a-z0-9.-]+',x) for x in include+exclude):raise Problem('Домены указываются через запятую, без https://.')
    def accept(host,ls):return any(host==x or host.endswith('.'+x) for x in ls)
    collected=[];seen=set();errors=[]
    def add(x):
        url=norm(x.get('url',''))
        if not url or url in seen:return
        host=urlsplit(url).hostname
        if (include and not accept(host,include)) or accept(host,exclude):return
        seen.add(url);x['url']=url;collected.append(x)
    async def get(base,**args):
        r=await net.read(base+'?'+urlencode(args),lang=lang)
        return r['body']
    try:
        if c.channel=='papers':
            kw={'query.bibliographic':q,'rows':c.limit*2,'select':'title,DOI,published,publisher'}
            years=[]
            if c.year:years.append('from-pub-date:'+str(c.year))
            if c.year_max:years.append('until-pub-date:'+str(c.year_max))
            if years:kw['filter']=','.join(years)
            if c.page:kw['offset']=c.page*c.limit
            res=json.loads(await get('https://api.crossref.org/works',**kw))
            for it in res['message']['items']:
                yr=it.get('published',{}).get('date-parts',[['']])[0][0]
                add(dict(url='https://doi.org/'+it['DOI'],title=compact((it.get('title') or [''])[0],280),summary=compact(str(yr)+' · '+it.get('publisher','')),source='Crossref'))
        elif c.channel=='news':
            kw={'query':q,'tags':'story','hitsPerPage':min(50,3*c.limit)}
            if c.page:kw.update(page=c.page,hitsPerPage=c.limit)
            filters=[]
            if c.days or c.recency:filters.append('created_at_i>'+str(int(time.time())-c.days*86400-c.recency*60))
            if c.after:filters.append('created_at_i>='+str(int(datetime.fromisoformat(c.after).replace(tzinfo=timezone.utc).timestamp())))
            if c.before:filters.append('created_at_i<'+str(int(datetime.fromisoformat(c.before).replace(tzinfo=timezone.utc).timestamp())+86400))
            if filters:kw['numericFilters']=','.join(filters)
            data=json.loads(await get('https://hn.algolia.com/api/v1/search_by_date',**kw))
            for row in data['hits']:
                add(dict(url=row.get('url') or 'https://news.ycombinator.com/item?id='+row['objectID'],title=compact(row['title']),summary=compact(row['created_at'][:10]+' · '+row['author']),source='Hacker News'))
        elif c.channel=='web':
            filt=(' ('+' OR '.join('site:'+x for x in include)+')') if include else ''
            kw={'q':q+filt+''.join(' -site:'+x for x in exclude)}
            if c.page:kw['s']=c.page*c.limit
            if c.location:kw['kl']=c.location.lower()+'-'+c.lang
            if c.after or c.before:kw['df']=(c.after or '1990-01-01')+'..'+(c.before or datetime.now(timezone.utc).date().isoformat())
            if c.days:kw['df']='d' if c.days==1 else 'w' if c.days<=7 else 'm'
            for v in results_ddg(await get('https://html.duckduckgo.com/html/',**kw)):add(v)
    except (Problem,ValueError,IndexError,KeyError,TypeError,etree.LxmlError) as e:
        errors.append(str(e) if isinstance(e,Problem) else 'Источник вернул неожиданный формат.')
    if c.channel=='wiki' or (c.channel=='web' and not collected and not (c.days or c.after or c.before or c.page or c.location)):
        try:
            if c.page:
                data=json.loads(await get('https://'+lang+'.wikipedia.org/w/api.php',action='query',list='search',srsearch=q,sroffset=c.page*c.limit,srlimit=c.limit,format='json'))
                for item in data['query']['search']:
                    add(dict(title=compact(item['title']),summary=compact(re.sub('<[^>]+>','',item['snippet'])),url='https://'+lang+'.wikipedia.org/wiki/'+quote(item['title'].replace(' ','_')),source='Wikipedia'))
                if not collected:raise Problem('Нет результатов на этой странице.')
                return collected[:c.limit]
            data=json.loads(await get('https://'+lang+'.wikipedia.org/w/api.php',action='opensearch',search=q,format='json'))
            for title,desc,url in zip(*data[1:]):add(dict(title=compact(title),summary=compact(desc),url=url,source='Wikipedia'))
        except (Problem,TypeError,ValueError,IndexError) as e:
            if isinstance(e,Problem):errors.append(str(e))
    if not collected:raise Problem('Нет результатов. Попробуйте уточнить тему или сменить источник. '+' '.join(errors)[:200])
    return collected[:c.limit]

