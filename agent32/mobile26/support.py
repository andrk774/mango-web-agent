"""Attended visual help. Markers refer to frozen images and never reach Android input."""
import secrets

from .errors import HTTPException


def require(ok, detail='Действие недоступно в этом режиме.', status=403):
    if not ok:
        raise HTTPException(status,detail)


class Support:
    def __init__(self):
        self.active = False
        self.paused = False
        self.epoch = 0
        self.messages = []
        self.serial = 0
        self.draft = None
        self.mark = None

    def expire(self,now):
        if self.draft and self.draft['until'] <= now:
            self.draft = None
        if self.mark and self.mark['until'] <= now:
            self.mark = None

    def status(self,now):
        self.expire(now)
        state = dict(active=self.active, paused=self.paused, epoch=self.epoch,
                     serial=self.serial, messages=list(self.messages))
        if self.mark:
            state['mark']={k:self.mark[k] for k in ('id','x','y','version','text')}
        if self.draft:
            state['editing']=self.draft['id']
        return state

    def allows_frame(self,request):
        return not self.paused and (self.epoch==0 or (
            type(request.get('epoch')) is int and request['epoch']==self.epoch))

    def say(self,role,text):
        require(type(text) is str and 1<=len(text.strip())<=240 and
                all(c.isprintable() or c in '\r\n\t' for c in text),
                'Введите сообщение длиной до 240 символов.',400)
        self.serial+=1
        self.messages.append(dict(author=role,text=' '.join(text.split()),seq=self.serial))
        self.messages=self.messages[-10:]

    def handle(self,r,role,data,now):
        require(r.state=='live')
        op=data.get('task')
        self.expire(now)
        if op=='accept':
            require(role=='device' and data.get('approved') is True)
            self.active=True
        elif op=='leave':
            require(not self.paused, 'Во время паузы можно возобновить показ или завершить весь сеанс.',409)
            r.support=None
        elif op in ('pause','resume'):
            require(role=='device' and r.manual and self.active)
            require(self.paused==(op=='resume'),'Состояние показа уже изменилось.',409)
            self.paused=op=='pause'
            self.epoch+=1
            self.draft=self.mark=None
            r.frame=''
            r.fresh=0
            r.features.report=None
            r.features.cancel()
        else:
            require(self.active)
            if op=='say':
                self.say(role,data.get('text'))
            elif op=='clear':
                self.mark=None
            else:
                require(not self.paused)
                if op=='freeze':
                    require(role=='owner')
                    require(r.frame and now-r.fresh<5,'Дождитесь свежего изображения.',409)
                    self.draft=dict(id=secrets.token_hex(12),frame=r.frame,version=r.version,until=now+60)
                    return dict(ok=True,**{k:self.draft[k] for k in ('id','frame','version')})
                if op in ('send','discard'):
                    require(role=='owner')
                    require(self.draft and self.draft['id']==data.get('id'),
                            'Снимок устарел. Выберите новый кадр.',409)
                    if op=='send':
                        x,y=data.get('x'),data.get('y')
                        require(all(type(v) in (int,float) and 0<=v<=1 for v in (x,y)),
                                'Отметьте место на снимке.',400)
                        self.say(role,data.get('text'))
                        self.mark=dict(self.draft,x=x,y=y,text=self.messages[-1]['text'],until=now+90)
                    self.draft=None
                elif op=='image':
                    require(self.mark and self.mark['id']==data.get('id'),'Метка снята.',409)
                    return dict(ok=True,frame=self.mark['frame'])
                else:
                    raise HTTPException(400,'Неизвестная операция помощи.')
        return dict(ok=True)
