"""Per-session permissions and one-shot, locally reviewed Android requests."""
import secrets

from .errors import HTTPException

APPS = ('youtube', 'ytmusic', 'telegram', 'whatsapp', 'photos', 'maps', 'chrome', 'firefox', 'gmail', 'spotify', 'vlc', 'playstore')
ACTIONS = APPS + ('calculator','calendar','wifi','bluetooth','display','sound','louder','quieter')
RESULTS = {'launched':'Android принял запрос на запуск приложения',
           'accepted':'Телефон принял действие', 'declined':'Отклонено на телефоне',
           'unavailable':'Действие недоступно на этом телефоне', 'expired':'Время подтверждения истекло'}


class Features:
    def __init__(self):
        self.actions = self.analysis = self.apps = False
        self.report = None
        self.scanned = self.next_scan = 0
        self.pending = None
        self.expires = 0
        self.notice = ''
        self.sequence = 0

    def offer(self,data,screen):
        self.actions = screen and data.get('actions') is True
        self.analysis = screen and data.get('analysis') is True
        self.apps = self.actions and data.get('apps') is True

    def narrow(self,data,assistant):
        if data.get('actions') is not True:
            self.actions = False
            self.cancel()
        if not self.actions or data.get('apps') is not True:
            self.apps = False
            if self.pending and self.pending['action'] in APPS:
                self.cancel()
        if data.get('analysis') is not True:
            self.analysis = False
            self.report = None
        if not assistant and self.pending and self.pending['actor']=='ai':
            self.cancel()

    def cancel(self):
        if self.pending:
            self.pending = None
            self.notice = 'Запрос отменён'

    def expire(self,now):
        if self.pending and now>=self.expires:
            self.pending = None
            self.notice = RESULTS['expired']

    def suggest(self,session,now,action,actor):
        self.expire(now)
        if (session.state!='live' or not self.actions or actor not in ('ai','pc')
                or (actor=='ai' and not session.assist)):
            raise HTTPException(403,'Предложения действий отключены.')
        if not session.frame or now-session.fresh>=5:
            raise HTTPException(409,'Дождитесь свежего изображения.')
        if action not in ACTIONS:
            raise HTTPException(400,'Неизвестное действие.')
        if action in APPS and not self.apps:
            raise HTTPException(403,'Для запуска нужен Bridge 0.5 на телефоне и разрешение на обоих устройствах.')
        if self.pending:
            raise HTTPException(409,'На телефоне уже ждёт подтверждения один запрос.')
        self.expires = now+45
        self.sequence += 1
        self.pending = dict(id=secrets.token_hex(16),seq=self.sequence,action=action,actor=actor)
        self.notice = 'Требуется подтверждение на телефоне'
        return dict(ok=True,action=action,status='pending')

    def receive(self,data,now):
        self.expire(now)
        reply = data.get('decision')
        if self.pending and isinstance(reply,dict) and reply.get('id')==self.pending['id']:
            result = reply.get('result')
            if result=='launched' and self.pending['action'] not in APPS:
                return
            if type(result)==str and result in RESULTS:
                self.notice = RESULTS[result]
                self.pending = None

    def status(self,now,owner):
        self.expire(now)
        data=dict(actions=self.actions,apps=self.apps,analysis=self.analysis,notice=self.notice)
        if self.pending:
            data['proposal']=dict(self.pending,ttl=max(0,int(self.expires-now)))
        if self.analysis and owner:
            data['report']=self.report
        return data
