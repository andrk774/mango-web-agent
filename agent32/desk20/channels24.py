"""Read selected broadcast subscriptions without enabling archive uploads."""
import asyncio
from . import feeds24 as feeds, telegram_link as link


def available(channel,cfg):
    return (getattr(channel,'broadcast',False) and not getattr(channel,'megagroup',False)
        and not getattr(channel,'left',True) and not getattr(channel,'noforwards',True)
        and not getattr(channel,'restricted',False) and not getattr(channel,'ttl_period',None)
        and channel.id!=cfg['channel'])


async def verify(conn,src,cfg):
    me=await conn.get_me()
    if not me or me.id!=cfg['owner'] or cfg['link']!=src['account']:
        raise ValueError('Подключение изменилось. Подтвердите источник заново.')
    name=src['url'].split('/')[-1]
    private='/c/' in src['url']
    key=link.modules().types.PeerChannel(int(name)) if private else '@'+name
    channel=await conn.get_entity(key)
    if (not available(channel,cfg) or
        (str(channel.id) if private else (channel.username or '').lower())!=name
        or (src['peer'] and src['peer']!=str(channel.id))):
        raise ValueError('Нужна действующая подписка на канал без защиты контента.')
    return channel


def permitted(m):
    return (m and not getattr(m,'action',None) and not getattr(m,'noforwards',False)
            and not getattr(m,'ttl_period',None) and not getattr(getattr(m,'media',None),'ttl_seconds',None))


async def read(conn,src,cfg):
    channel=await verify(conn,src,cfg)
    cursor=int(src['cursor'] or 0)
    posts=[]
    if cursor:
        async for m in conn.iter_messages(channel,limit=100,min_id=cursor,reverse=True):
            posts.append(m)
        more=len(posts)==100
        async for m in conn.iter_messages(channel,limit=20,max_id=cursor+1):
            posts.append(m)
    else:
        async for m in conn.iter_messages(channel,limit=100):
            posts.append(m)
        more=False
    items=[]
    for m in posts:
        if not permitted(m):
            continue
        media=getattr(getattr(m,'file',None),'name','') or ('Медиа' if getattr(m,'file',None) else '')
        if m.message or media:
            items.append(feeds.entry(m.id,channel.title,m.message,src['url']+'/'+str(m.id),
                                     m.date.isoformat(),media))
    return items,dict(peer=str(channel.id),cursor=str(max([cursor]+[m.id for m in posts])),more=more,
                       note='Первая выборка до 100 записей. Повторная проверка 20 недавних сообщений.')


def run(sync,account,action,timeout=50):
    if not sync:
        raise ValueError('Нет подключения Telegram.')
    cfg=link.config(sync.home)
    if not cfg or account and cfg['link']!=account:
        raise ValueError('Проверьте подключение Telegram.')
    async def own():
        conn=link.client(sync.home,cfg)
        try:
            await conn.connect()
            return await action(conn,cfg)
        finally:
            await conn.disconnect()
    try:
        live=getattr(sync,'reader24',None)
        if live:
            loop,conn=live
            fut=asyncio.run_coroutine_threadsafe(action(conn,cfg),loop)
            try:
                return fut.result(timeout=timeout)
            finally:
                fut.cancel()
        with link.exclusive(sync.home):
            return asyncio.run(asyncio.wait_for(own(),timeout=timeout))
    except Exception as err:
        if getattr(err,'seconds',None):
            raise feeds.Delayed(429,err.seconds) from err
        if isinstance(err,ValueError) and type(err) is ValueError and str(err).startswith(('Подключение изменилось','Нужна действующая','Вложение')):
            raise
        raise ValueError('Канал недоступен. Проверьте вход, подписку и подключение Telegram.') from err


def collect(src,sync):
    return run(sync,src['account'],lambda conn,cfg:read(conn,src,cfg))


def subscriptions(sync):
    async def action(conn,cfg):
        me=await conn.get_me()
        if not me or me.id!=cfg['owner']:
            raise ValueError('Подключение изменилось.')
        channels=[]
        async for d in conn.iter_dialogs():
            c=d.entity
            if d.is_channel and available(c,cfg):
                channels.append(dict(name=feeds.clean(c.title,100),url='https://t.me/c/'+str(c.id)))
        return sorted(channels,key=lambda c:c['name'].casefold())
    return run(sync,None,action,120)


def attachment(sync,src,folder,progress,stop):
    import shutil
    limit=100*1024**2
    async def action(conn,cfg):
        channel=await verify(conn,src,cfg)
        mid=int(src['post'])
        m=await conn.get_messages(channel,ids=mid)
        if (not permitted(m) or m.id!=mid or not m.file or not m.media or
            feeds.clean(m.file.name or 'Медиа',240)!=src['media'] or feeds.clean(m.message)!=src['body']):
            raise ValueError('Вложение изменилось, удалено или защищено. Обновите ленту.')
        size=m.file.size or 0
        if not 0<size<=limit or shutil.disk_usage(folder).free<size+64*1024**2:
            raise ValueError('Вложение больше 100 МиБ, неизвестного размера или нет места на диске.')
        ext=m.file.ext or ''
        if ext.lower() not in ('.mp4','.mp3','.m4a','.webm','.ogg','.wav','.pdf','.jpg','.jpeg','.png','.webp','.txt','.zip'):
            ext='.download'
        tmp=folder/'telegram.part'
        got=0
        try:
            with tmp.open('wb') as f:
                async for block in conn.iter_download(m.media,request_size=256*1024):
                    if stop.is_set(): return []
                    got+=len(block)
                    if got>size: raise ValueError('Вложение превышает ожидаемый размер.')
                    f.write(block)
                    progress(got,size,'Telegram')
            if got!=size: raise ValueError('Вложение получено не полностью.')
            return [tmp.replace(folder/('telegram-'+str(mid)+ext))]
        finally:
            tmp.unlink(missing_ok=True)
    return run(sync,src['account'],action,600)


class PublicFeed(feeds.HTMLParser):
    """Read the public text preview, never media URLs or personal chats."""
    def __init__(self,name):
        super().__init__()
        self.name=name
        self.posts={}
        self.row=None
        self.depth=0

    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='div':
            post=(a.get('data-post') or '').lower()
            if post.startswith(self.name+'/') and post.split('/',1)[1].isdecimal():
                self.row=self.posts.setdefault(post,dict(text=[],stamp=''))
                self.depth=0
            if self.row and ('tgme_widget_message_text' in (a.get('class') or '').split() or self.depth):
                self.depth+=1
        if self.row and tag=='time':
            self.row['stamp']=a.get('datetime','')
        if self.depth and tag=='br':
            self.row['text'].append('\n')

    def handle_data(self,data):
        if self.depth: self.row['text'].append(data)

    def handle_endtag(self,tag):
        if tag=='div' and self.depth: self.depth-=1


def public(url):
    p=PublicFeed(url.split('/')[-1])
    p.feed(feeds.fetch(url))
    p.close()
    if not p.posts:
        raise ValueError('Публичная лента недоступна. Проверьте @имя или подключите Telegram.')
    return [feeds.entry(post,'@'+p.name,''.join(row['text']).strip() or 'Публикация без текста',
              'https://t.me/'+post,row['stamp']) for post,row in p.posts.items()]

