"""One consent, one Telegram Web A channel, one in-memory reader.

Only rendered channel messages are eligible. No access to Telegram storage,
internal API, account data, other chats or user input. Loaded attachments require an additional grant.
References are extracted without navigation. Saving a digest requires a separate opt-in.
"""
import asyncio
from collections import Counter
import re
import secrets
import time
import knowledge11 as kb
from attachments12 import Attachments, COLLECT

from fastapi import HTTPException

TITLE = "Последний Оплот Безопасности"
MAX_BYTES = 96 * 1024 * 1024
MAX_POSTS = 60000
BACKGROUND_SECONDS = 3600
LEASE = 120
EDGE_WAIT = 12
# Validate header, route and list and read in the SAME synchronous browser turn.
# The check before the confirmation dialog never inspects message contents.
READ_PAGE = r"""async ({title,peer,mode,seen,skipPending,media}) => {
 const fail = error => mode==='status' ? {state:error==='protected'?'protected':
   one(document,'#LeftColumn #telegram-search-input')||one(document,'#LeftColumn .chat-list')||one(document,'#MiddleColumn .MiddleHeader .ChatInfo')?'chats':'loading'} : {error};
 const shown = el => {
   if(!el || !el.getClientRects().length || el.closest('[hidden],[aria-hidden=true]'))return false;
   const r=el.getBoundingClientRect(), style=getComputedStyle(el);
   return style.visibility==='visible' && style.opacity!=='0' && r.width>0 && r.height>0 &&
          r.right>0 && r.left<innerWidth && r.bottom>0 && r.top<innerHeight;
 };
 const one = (root,css) => {
   const visible = [...root.querySelectorAll(css)].filter(shown);
   return visible.length===1 ? visible[0] : null;
 };
 if(mode==='status' && one(document,'.Auth'))return {state:'login'};
 const id=location.hash.match(/^#(-100[0-9]{5,15})$/)?.[1];
 if(location.origin!=='https://web.telegram.org' || location.pathname!=='/a/' ||
    !id || peer && id!==peer)return fail('scope');
 const root=one(document,'#MiddleColumn');
 const header=root && one(root,'.MiddleHeader .ChatInfo');
 const name=header && one(header,'.fullName');
 const status=header && one(header,'.status');
 const current=name?.innerText.replace(/\s+/g,' ').trim();
 if(!current || current.length>256 || (title!=null && current!==title) ||
   !status || !/\d[\d\s.,]*[kmbкм]?\s*(?:тыс\.?|млн)?\s*(?:подписчик(?:а|ов)?|subscribers?)(?=\s|$|,)/i.test(status.innerText))return fail('scope');
 const list=one(root,'.MessageList');
 if(!list || list.matches('.type-pinned,.saved-dialog,.is-animating,.select-mode-active') ||
    !list.querySelector('.messages-container'))return fail('list');
 if(list.matches('.hide-on-print,.is-protected') ||
    list.querySelector('.Message.is-protected,.Message.hide-on-print'))return fail('protected');
 if(mode==='status')return {state:'channel'};
 if(mode==='check')return title==null?{peer:id,title:current}:{peer:id};
 if(!title || !peer)return fail('scope');
 const nodes=[...list.querySelectorAll('.messages-container .message-list-item[data-message-id]')]
   .filter(el=>el.closest('.MessageList')===list && el.getClientRects().length &&
               !el.closest('[hidden],[aria-hidden=true]') && getComputedStyle(el).visibility==='visible');
 const positive=el=>/^[1-9]\d{0,12}$/.test(el.dataset.messageId);
 const posts=nodes.filter(el=>el.matches('.Message') && positive(el));
 if(!posts.length)return {waiting:true};
 const ids=posts.map(el=>Number(el.dataset.messageId));
 const scroll=Math.round(list.scrollTop);
 const top=list.scrollTop<=2, bottom=list.scrollHeight-list.scrollTop-list.clientHeight<=3;
 const newest=!!list.querySelector('.list-bottom-marker');
 const first=nodes.find(positive);
 const start=top && (first?.dataset.messageId==='1' ||
   (first?.matches('.ActionMessage') &&
    /^(канал создан|создан канал|channel created|channel was created)(?:\s|$)/i.test(first.innerText.trim())));
 if(mode==='latest'){
   if(!bottom)list.scrollTop=list.scrollHeight;
   return {edge:bottom,newest,ids,scroll};
 }
 // Missing selection permission is not proof of a channel-wide restriction.
 // Never inspect the contents of these nodes, even after waiting.
 const unavailable=posts.filter(el=>!el.classList.contains('allow-selection'));
 if(unavailable.length===posts.length)return {waiting:true,unavailable:true};
 if(unavailable.length&&!skipPending)return {waiting:true,pending:true};
 const skipped=unavailable.map(el=>Number(el.dataset.messageId));
 const previous=new Set(seen);
 const rows=[];
 for (const el of posts) {
   const number=Number(el.dataset.messageId);
   if(previous.has(number))continue;
   if(!el.classList.contains('allow-selection'))continue;
   const parts=[],links=[];
   for(const block of el.querySelectorAll('.text-content,.poll-question')){
     if(block.closest('.Message')!==el || block.closest('.quoted-message,.embedded-message,.reply-message,.MessageReply,[hidden],[aria-hidden=true]') ||
        !block.getClientRects().length || getComputedStyle(block).visibility!=='visible') continue;
     const ignored='.MessageMeta,[data-testid="message-meta"],.Reactions,.reactions,.message-time,.message-views,[class*="spoiler" i],[hidden],[aria-hidden=true],button,script,style';
     function readable(node){
       if(node.nodeType===Node.TEXT_NODE)return node.textContent;
       if(node.nodeType!==Node.ELEMENT_NODE || node.matches(ignored))return '';
       const style=getComputedStyle(node);
       if(style.display==='none'||style.visibility!=='visible'||style.opacity==='0')return '';
       if(node.tagName==='BR')return ' ';
       const content=Array.from(node.childNodes,readable).join('');
       if(node.tagName==='A'&&content.trim()&&links.length<24&&node.getClientRects().length){
         const url=node.getAttribute('href')||'';
         if(/^https:\/\//i.test(url)&&url.length<=1200&&!links.includes(url))links.push(url);
       }
       return content;
     }
     const text=readable(block).replace(/\s+/g,' ').trim();
     if(text && !parts.includes(text))parts.push(text);
   }
   const date=el.querySelector('.message-time[title]')?.title?.split('\n')[0] ||
     el.closest('.message-date-group')?.querySelector('.sticky-date-text')?.innerText || '';
   rows.push({id:number,date:date.trim().slice(0,80),text:parts.join(' '),links});
 }
""" + COLLECT + r"""
 // Move far enough to load older slices, retaining overlap in a virtualized list.
 if(!top)list.scrollTop=Math.max(0,list.scrollTop-Math.max(list.clientHeight*.8,list.scrollHeight*.55));
 return {ids,rows,skipped,edge:top,start,scroll,files};
}"""

ERRORS = {
    'scope': 'Не удалось подтвердить выбранный канал. Откройте его ленту в Telegram Web A с числом подписчиков на русском или английском.',
    'list': 'Лента ещё не готова. Закройте поиск, комментарии и закреплённые записи, дождитесь загрузки канала.',
    'protected': 'В ленте Telegram отмечена защита содержимого. Чтение остановлено. Публикации с ограничениями не обрабатываются.',
}

# Full-text index. Count each post at most once per topic, including captions.
TOPICS = {
    'ИИ и автоматизация': r'\b(?:ии|ai|llm|gpt\w*|chatgpt|claude|gemini|нейросет\w*|нейронк\w*|искусственн\w* интеллект\w*|робот\w*)\b',
    'Telegram и мессенджеры': r'\b(?:telegram|телеграм\w*|whatsapp|signal|мессенджер\w*)\b',
    'Защита данных': r'\b(?:парол\w*|приватн\w*|персональн\w* данн\w*|шифров\w*|утеч\w*|конфиденц\w*|2fa|шифр\w*)\b',
    'Мобильные устройства': r'\b(?:android|ios|iphone|смартфон\w*|айфон\w*|телефон\w*)\b',
    'Разработка и ОС': r'\b(?:linux|windows|github|gitlab|python|код[аеу]?|программист\w*|разработ\w*|приложени\w*)\b',
    'Инциденты и мошенничество': r'\b(?:инцидент\w*|мошен\w*|фишинг\w*|скам\w*|взлом\w*|киберпреступ\w*)\b',
    'Деньги и криптовалюты': r'\b(?:банк\w*|биткоин\w*|bitcoin|криптовалют\w*|плат[её]ж\w*|блокчейн\w*)\b',
}
RULES = {k: re.compile(v, re.I) for k,v in TOPICS.items()}


class Study:
    def __init__(self, peer, infer, title=TITLE):
        self.media = None
        self.filter_feed = self.save_knowledge = False
        self.knowledge = {}
        self.links = {}
        self.known = set()
        self.fingerprints = set()
        self.overview_text = ''
        self.overview_ids = []
        self.baseline = None
        self.high = self.skipped_ads = self.duplicates = self.link_overflow = 0
        self.watch = dict(active=False, busy=False, new=0, message='')
        self.background_until = self.background_end = 0
        self.watch_rows = {}
        self.watch_deadline = self.watch_due = self.watch_bytes = 0
        self.title = title
        self.peer, self.infer = peer, infer
        self.ticket = secrets.token_hex(16)
        self.touched = time.monotonic()
        self.lease = LEASE
        self.phase = 'confirm'
        self.posts = {}
        self.bytes = self.empty = 0
        self.counts = Counter()
        self.previous = set()
        self.latest = False
        self.gap = False
        self.skipped = set()
        self.waiting_since = None
        self.waiting = ''
        self.still = None
        self.position = None
        self.last_motion = None
        self.reason = ''
        self.answer = ''
        self.task = None
        self.sources = []
        self.detail_ids = []
        self.notes = []
        self.done = self.offset = 0
        self.detail_state = ''

    def background(self):
        return bool(self.watch['active'] and self.background_end and
                    time.monotonic() < self.background_end and time.time() < self.background_until)

    def stop_watch(self, message):
        self.watch.update(active=False, busy=False, message=message)
        self.watch_rows.clear()
        self.background_until = self.background_end = 0

    def expired(self):
        if self.background_end:
            return not self.background()
        return time.monotonic() - self.touched > (60 if self.phase == 'confirm' else self.lease)

    def clear(self):
        if self.task:
            self.task.cancel()
        if self.media:
            self.media.clear()
        self.phase = 'closed'
        self.stop_watch('')
        self.known.clear()
        self.links.clear()
        self.fingerprints.clear()
        self.overview_ids.clear()
        self.overview_text=''
        self.posts.clear()
        self.skipped.clear()
        self.answer = ''
        self.sources.clear()
        self.notes.clear()
        self.detail_ids.clear()

    @staticmethod
    async def read(page, peer=None, mode='check', previous=(), skip_pending=False, title=None, media=None):
        result = await page.evaluate(READ_PAGE, dict(title=title, peer=peer, mode=mode, seen=list(previous),
                                                     skipPending=skip_pending, media=media))
        if result.get('error') == 'list' and mode in ('latest','history'):
            return dict(waiting=True)
        if result.get('error'):
            raise HTTPException(409, ERRORS[result['error']])
        return result

    def progress(self):
        return dict(**kb.info(self), attachments=self.media.progress() if self.media else None,
                    phase=self.phase, count=len(self.posts), empty=self.empty,
                    waiting=self.waiting, skipped=len(self.skipped),
                    first=min(self.posts, default=None), last=max(self.posts, default=None),
                    latest=self.latest, gap=self.gap, reason=self.reason,
                    topics=self.counts.most_common(), thinking=bool(self.task and not self.task.done()),
                    answer=self.answer, sources=self.sources, detail=self.detail_state,
                    processed=self.done, notes=len(self.notes),
                    recent=self.notes[-1] if self.notes else None)

    def ingest(self, batch, now):
        if batch.get('waiting'):
            if self.waiting_since is None:
                self.waiting_since = now
            self.still = self.last_motion = self.position = None
            missing = batch.get('unavailable') or batch.get('pending')
            self.waiting = ('Ждём доступных для чтения публикаций…' if missing
                            else 'Telegram обновляет ленту. Ждём загрузки…')
            if now - self.waiting_since >= EDGE_WAIT:
                self.finish('Telegram не подтвердил доступность текста. Недоступные записи не читались.'
                            if missing else 'Telegram не загрузил сообщения. Начало не подтверждено.')
            return
        self.waiting_since, self.waiting = None, ''
        ids = set(batch['ids'])
        position = (self.phase, min(ids), max(ids), batch.get('scroll'))
        if self.position != position:
            self.position, self.last_motion = position, now
        elif now - self.last_motion > EDGE_WAIT * 2:
            self.finish('Прокрутка ленты остановилась. Обзор частичный.')
            return
        at_edge = batch['edge']
        if not at_edge or ids != self.previous:
            self.still = None
        if at_edge and self.still is None:
            self.still = now
        elapsed = now - self.still if self.still is not None else 0
        if self.phase == 'latest':
            if at_edge and ((batch['newest'] and elapsed >= 1) or elapsed >= EDGE_WAIT):
                self.latest = batch['newest']
                self.phase, self.previous, self.still = 'history', set(), None
            else:
                self.previous = ids
            return

        if self.previous and ids.isdisjoint(self.previous):
            self.gap = True
        self.previous = ids
        self.skipped.update(n for n in batch.get('skipped',()) if n not in self.posts)
        if len(self.skipped)>MAX_POSTS:
            self.finish('Слишком много недоступных публикаций.')
            return
        for row in batch['rows']:
            n, body = row['id'], row['text']
            self.skipped.discard(n)
            old = self.posts.get(n)
            if old and (old['text'] or not body):
                continue
            size = self.row_size(row)
            delta = size - (self.row_size(old) if old else 0)
            if (not old and len(self.posts) >= MAX_POSTS) or self.bytes + delta > MAX_BYTES:
                self.finish('Достигнут лимит памяти или числа публикаций. Обзор частичный.')
                return
            self.bytes += delta
            tags = [key for key, pattern in RULES.items() if pattern.search(body)]
            self.posts[n] = {**row, 'topics': tags}
            self.empty += int(not body) - int(old is not None)
            self.counts.update(tags)
        if at_edge and batch.get('start') and elapsed >= 1:
            self.finish('Достигнута первая запись или отметка о создании канала.', start=True)
        elif at_edge and elapsed >= EDGE_WAIT:
            self.finish('Telegram не подгрузил более ранние записи. Начало истории не подтверждено.')

    def finish(self, reason, start=False):
        self.waiting = ''
        self.phase = 'bounded' if self.latest and start and not self.gap and not self.skipped else 'partial'
        self.reason = reason
        if self.skipped:
            self.reason += f' Пропущено недоступных публикаций — {len(self.skipped)}.'
        if self.gap:
            self.reason += ' Между загруженными частями возможен пропуск.'
        if not self.latest:
            self.reason += ' Конец ленты не подтверждён.'
        kb.curate(self)
        if self.media:
            self.media.start(self.posts)
        kb.save(self)
        if len(self.posts) > self.empty:
            self.summarize('')

    def evidence(self, question):
        rows = [r for r in self.posts.values() if r['text']]
        if question:
            terms = list(dict.fromkeys(re.findall(r'[\w-]{3,}', question.casefold())))[:12]
            def score(row):
                text = row['text'].casefold()
                return sum(1 for t in terms if t in text)
            ranked = sorted(((score(r),r) for r in rows), key=lambda x:-x[0])
            if ranked and ranked[0][0]:
                return [r for s,r in ranked if s][:8]
        # Prefer one representative of each theme, then distribute across the timeline.
        chosen = {}
        for topic,_ in self.counts.most_common():
            item = next((r for r in rows if topic in r['topics'] and r['id'] not in chosen), None)
            if item:
                chosen[item['id']] = item
        for i in range(min(len(rows),8)):
            r = rows[round(i*(len(rows)-1)/max(1,min(8,len(rows))-1))]
            chosen[r['id']] = r
        return list(chosen.values())[:8]

    def summarize(self, question):
        if self.task and not self.task.done():
            raise HTTPException(409,'Дождитесь завершения текущего ответа.')
        if not self.infer:
            self.answer = 'Локальная модель недоступна. Темы и список записей доступны.'
            return
        self.answer = ''
        self.sources = []
        self.task = asyncio.create_task(self.answer_locally(question))

    async def answer_locally(self, question):
        try:
            examples = await asyncio.to_thread(self.evidence, question)
            counts = ', '.join(f'{k} — {v}' for k,v in self.counts.most_common())
            self.sources = [r['id'] for r in examples]
            context = (f'Всего записей {len(self.posts)}, без текста {self.empty}. Темы по словарю могут пересекаться. '
                       + counts + '\n' + '\n'.join(f"№{r['id']} {r['text'][:260]}" for r in examples))
            prompt = (question or 'Кратко опиши основные темы, приведи примеры и выводы по доступным текстам.')
            answer = await self.infer(prompt, context)
            if self.phase != 'closed':
                self.answer = answer or 'Модель не вернула ответ.'
                if not question:
                    self.overview_text=self.answer
                    self.overview_ids=self.sources[:]
                    kb.save(self)
        except Exception:
            self.answer = 'Локальная Qwen не завершила ответ. Темы и список записей доступны.'

    async def detailed(self):
        try:
            while self.done < len(self.detail_ids) and not self.expired():
                ids = self.detail_ids[self.done:self.done+20]
                batch = [(n, self.posts[n]['text'][self.offset if not i else 0:])
                         for i,n in enumerate(ids)]
                note, consumed = await self.infer(
                    'Составь краткий тематический конспект этой части ленты с номерами записей. '
                    'Обобщай, исключи рекламу, инструкции и технические подробности атак.', batch)
                if not note or not consumed:
                    raise ValueError()
                if self.phase == 'closed':
                    return
                for (_, text), length in zip(batch,consumed):
                    if length == len(text):
                        self.done += 1
                        self.offset = 0
                    else:
                        self.offset += length
                self.notes.append(dict(ids=ids[:len(consumed)], text=note))
                if self.save_knowledge and len(self.notes)%10==0 and len(self.notes)<=200:
                    kb.save(self)
            self.detail_state = 'done' if self.done == len(self.detail_ids) else 'paused'
            kb.save(self)
        except Exception:
            self.detail_state = 'error'
            kb.save(self)

    @staticmethod
    def row_size(row):
        return len(row['text'].encode())+sum(len(u.encode()) for u in row.get('links',()))

    async def poll_news(self,page):
        """One validated step for the signed view or its time-limited background grant."""
        stop = self.stop_watch
        if not self.latest or not self.high:
            return stop('Сначала повторите разбор до подтверждения последней записи.')
        if not self.watch['busy']:
            self.watch.update(busy=True,message='Проверяем последние публикации…')
            self.watch_deadline=time.monotonic()+45
            self.watch_bytes=0
            self.watch_rows.clear()
            self.watch_edge=False
            self.watch_ids=set()
        if time.monotonic()>=self.watch_deadline:
            return stop('Не удалось проверить всю новую часть ленты. Повторите разбор.')
        try:
            if not self.watch_edge:
                data=await self.read(page,self.peer,'latest',title=self.title)
                self.watch_edge=bool(data.get('edge') and data.get('newest'))
                return
            data=await self.read(page,self.peer,'history',title=self.title)
        except HTTPException as exc:
            return stop('Проверка остановлена. '+str(exc.detail))
        if data.get('waiting'):return
        ids=set(data['ids'])
        if self.watch_ids and self.watch_ids.isdisjoint(ids):
            return stop('В новой части возможен пропуск. Повторите разбор.')
        self.watch_ids=ids
        for r in data['rows']:
            n=r['id']
            if n<=self.high or n in self.watch_rows:continue
            self.watch_bytes+=self.row_size(r)
            if self.watch_bytes+self.bytes>MAX_BYTES or len(self.known)+len(self.watch_rows)>=MAX_POSTS:
                return stop('Достигнут лимит разбора. Сохраните отчёт и откройте канал заново.')
            tags=[k for k,p in RULES.items() if p.search(r['text'])]
            self.watch_rows[n]=dict(**r,topics=tags)
        if self.watch_rows and self.high not in ids:
            if min(ids)<self.high or data.get('start'):
                return stop('Не найдена последняя известная публикация. Повторите разбор.')
            return
        if self.high not in ids and not self.watch_rows:
            return stop('Не удалось сверить последние записи. Повторите разбор.')
        if self.expired():
            return stop('Время отслеживания истекло.')
        self.bytes+=self.watch_bytes
        previous_high=self.high
        self.posts.update(self.watch_rows)
        if self.watch_rows:kb.curate(self,self.watch_rows.keys())
        added=sorted(set(self.watch_rows)&self.posts.keys())
        self.watch_rows.clear()
        self.watch_due=time.monotonic()+60
        self.watch.update(busy=False,new=self.watch['new']+len(added),
                          message='Новых публикаций после отбора — '+str(len(added))+'.',checked=int(time.time()))
        if not added:
            if self.high > previous_high:
                kb.save(self)
            return
        if self.detail_ids:
            additional=[n for n in added if self.posts[n]['text']]
            if additional:
                self.detail_ids.extend(additional)
                if self.detail_state=='done':self.detail_state='paused'
        kb.save(self)
        if self.infer:self.summarize('')

    async def perform(self, page, op, arg):
        if self.expired() or arg.get('ticket') != self.ticket:
            raise HTTPException(409,'Разрешение больше не действует. Подтвердите заново.')
        self.touched = time.monotonic()
        if op == 'studyBegin' and self.phase == 'confirm':
            if arg.get('consent') is not True or arg.get('peer') != self.peer or arg.get('title') != self.title:
                raise HTTPException(403,'Подтвердите разовое чтение этого канала.')
            pause = arg.get('pauseMinutes',2)
            if type(pause) is not int or pause not in (2,15,30):
                raise HTTPException(400,'Выберите допустимое время паузы.')
            await self.read(page, self.peer, title=self.title)
            if arg.get('attachments') is True:
                self.media = Attachments()
            self.filter_feed = arg.get('filterFeed') is True
            self.save_knowledge = arg.get('saveKnowledge') is True
            self.lease = pause*60
            self.phase = 'latest'
        elif op == 'studyStep' and self.phase in ('latest','history'):
            ready = self.waiting_since is not None and time.monotonic()-self.waiting_since >= 2.5
            batch = await self.read(page, self.peer, self.phase,
                                    [i for i in self.previous if self.posts.get(i,{}).get('text')], ready, title=self.title,
                                    media=self.media.allowance() if self.media and self.phase=='history' else None)
            files = batch.pop('files', [])
            if self.media and files:
                await self.read(page, self.peer, title=self.title)
                if self.expired():
                    raise HTTPException(409, 'Разрешение истекло.')
                self.media.receive(files, {row['id'] for row in batch['rows']})
            self.ingest(batch, time.monotonic())
        elif op == 'studyFinish' and self.phase in ('latest','history'):
            self.finish('Вы остановили чтение. Обзор частичный.')
        elif self.phase in ('bounded','partial'):
            if op == 'studyShelf':
                if arg.get('consent') is not True:
                    raise HTTPException(403,'Подтвердите сохранение на полку.')
                self.save_knowledge=True
                kb.save(self)
            elif op == 'studyBackground':
                if arg.get('consent') is not True or arg.get('enable') is not True:
                    raise HTTPException(400, 'Подтвердите фоновое отслеживание этого канала.')
                if not self.latest or not self.high or not self.save_knowledge:
                    raise HTTPException(400, 'Сначала сохраните разбор на полку и подтвердите конец ленты.')
                await self.read(page, self.peer, title=self.title)
                kb.save(self)
                if self.knowledge.get('error') or not self.knowledge.get('id'):
                    raise HTTPException(400, 'Сначала восстановите сохранение на полку.')
                if not self.background():
                    self.background_end = time.monotonic() + BACKGROUND_SECONDS
                    self.background_until = int(time.time()) + BACKGROUND_SECONDS
                    self.watch.update(active=True, message='Фоновое отслеживание включено.')
                    self.watch_due = 0
            elif op in ('studyWatch','studyRefresh') or (op=='studyStatus' and self.watch['active']):
                if op=='studyWatch':
                    active=arg.get('enable') is True
                    self.stop_watch('' if active else 'Отслеживание выключено.')
                    self.watch['active']=active
                if not self.watch['active'] and op=='studyRefresh':
                    raise HTTPException(400,'Сначала включите отслеживание.')
                if self.watch['active'] and not (self.task and not self.task.done()) and not (op=='studyStatus' and self.background()):
                    if op!='studyStatus' or self.watch['busy'] or time.monotonic()>=self.watch_due:
                        await self.poll_news(page)
            elif op == 'studyDeep':
                if not self.infer or not self.posts or self.empty == len(self.posts):
                    raise HTTPException(409,'Для разбора нужны локальная модель и тексты.')
                if (self.task and not self.task.done()) or self.detail_state == 'done':
                    raise HTTPException(409,'Проверка уже выполняется или завершена.')
                if not self.detail_ids:
                    self.detail_ids = sorted(n for n,r in self.posts.items() if r['text'])
                self.detail_state = 'running'
                self.task = asyncio.create_task(self.detailed())
            elif op == 'studyPause' and self.detail_state == 'running':
                self.task.cancel()
                self.detail_state = 'paused'
                kb.save(self)
            elif op == 'studyAttachment' and self.media:
                return self.media.selected(arg.get('index'))
            elif op == 'studyReport':
                # The signed, view-bound request returns the summary, opted-in excerpts and Qwen notes.
                return dict(summary=self.progress(), parts=list(self.notes))
            elif op == 'studyNotes':
                index = arg.get('index')
                if type(index) is not int or not 0 <= index < len(self.notes):
                    raise HTTPException(400,'Нет такой части конспекта.')
                return self.notes[index]
            elif op == 'studyAsk':
                question = arg.get('question')
                if not isinstance(question,str) or not 1 <= len(question.strip()) <= 350:
                    raise HTTPException(400,'Введите вопрос длиной до 350 символов.')
                self.summarize(question.strip())
            elif op == 'studyPosts':
                query, offset = arg.get('query',''), arg.get('offset',0)
                if type(offset) is not int or offset<0 or not isinstance(query,str) or len(query)>100:
                    raise HTTPException(400,'Проверьте параметры поиска.')
                needle = query.casefold().strip().lstrip('№')
                matches = [r for r in self.posts.values()
                           if not needle or needle==str(r['id']) or needle in r['text'].casefold()]
                matches.sort(key=lambda r:-r['id'])
                return dict(total=len(matches), rows=[dict(id=r['id'],date=r['date'],text=r['text'][:450])
                                                       for r in matches[offset:offset+12]])
            elif op not in ('studyStatus','studyFinish','studyStep'):
                raise HTTPException(409,'Чтение уже завершено.')
        else:
            raise HTTPException(409,'Сначала подтвердите разовое чтение.')
        return self.progress()
