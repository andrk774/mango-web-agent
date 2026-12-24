"""Local Artex. Only a human decision can authorize one pending interaction."""
import json
import re
import secrets
import subprocess
import sys
import threading
import time
from mobile26.server import require
from mobile26.errors import HTTPException

MODES = ('guide', 'plan', 'background', 'drive')
TTL = 30
HEARTBEAT = 6

def line(value, n):
    require(type(value) is str and 0 < len(value) <= n and value.strip()
            and not re.search(r'[\x00-\x09\x0b-\x1f\ud800-\udfff\u202a-\u202e\u2066-\u2069]', value))
    return value.strip()

class Channel:
    """Access serialized by the existing peer lock. No persistent credentials."""
    def __init__(self):
        self.reset()

    def reset(self):
        self.item = None
        self.deadline = 0
        self.serial = secrets.token_hex(12)

    def status(self, pc, fresh):
        if self.item and (not fresh or time.monotonic() >= self.deadline):
            self.reset()
        view = dict(serial=self.serial, fresh=fresh)
        if self.item:
            view.update(self.item, seconds=max(0, int(self.deadline-time.monotonic()+.99)))
        return view

    def handle(self, d, pc, fresh):
        op = d.get('op')
        self.status(pc, fresh)
        if op == 'assist-stop':
            self.reset()
            return {'ok': True, 'serial': self.serial}
        require(fresh and d.get('serial') == self.serial, 'Связь или задание изменились.', 409)
        item = self.item
        if op in ('assist-send','assist-preview'):
            require((op=='assist-preview') == pc and d.get('approved') is True, code=403)
            require(item is None, 'Завершите предыдущий шаг.', 409)
            text = line(d.get('text'), 220)
            mode = d.get('mode')
            require(mode in MODES and (not pc or mode in ('drive','background')))
            self.item = dict(id=secrets.token_hex(16), kind='preview' if pc else 'task',
                             text=text, mode=mode, accepted=False)
            self.deadline = time.monotonic()+TTL
        else:
            require(item and item['id']==d.get('id'), 'Шаг устарел.',409)
            if op == 'assist-yes':
                require(not pc and item['kind']=='preview' and not item['accepted']
                        and d.get('approved') is True, code=403)
                item['accepted'] = True
                self.deadline = min(self.deadline, time.monotonic()+3)
            elif op == 'assist-take':
                require(pc and (item['kind']=='task' or item['accepted']),code=403)
                self.reset()
                return dict(item=item,serial=self.serial)
            else:
                raise HTTPException(403,'Действие недоступно.')
        return self.status(pc, True)

class Local:
    """GGUF answers are plain text. The command router never parses model output."""
    def __init__(self):
        self.lock=threading.Lock()
        self.active={}
        from .windows31 import Windows
        self.windows=Windows()

    def close(self):
        self.windows.stop()
        with self.lock:
            for proc in self.active.values():
                if proc.poll() is None:proc.kill()

    def handle(self,d):
        from desk20 import voice23
        from device19 import engine
        op=d.get('op')
        if type(op)==str and op.startswith('win-'):return self.windows.handle(d)
        if op=='capabilities':
            return dict(voice=voice23.installed(), models=[name for name,_ in engine.inventory()],
                        windows=sys.platform=='win32')
        if op=='listen':
            from .hub import decode
            try:return voice23.recognize(decode(d.get('audio'),128000))
            except (ValueError,OSError) as e:raise HTTPException(409,'Проверьте микрофон и локальный комплект Vosk.') from e
        ident=d.get('id')
        require(type(ident)==str and re.fullmatch('[a-f0-9]{32}',ident))
        if op=='cancel':
            with self.lock:
                proc=self.active.get(ident)
                if proc and proc.poll() is None:proc.kill()
            return {'ok':True}
        require(op=='answer' and d.get('approved') is True,code=403)
        q=line(d.get('question'),500)
        context=line(d.get('context'),6500)
        selected=d.get('model')
        files=[x for x in engine.inventory() if x[0]==selected]
        require(files and engine.MODELS.joinpath(selected).parent==engine.MODELS,'Нет локальной модели.',409)
        choice=engine.choose(files,[],engine.free_memory(),False)
        require(choice,'Мало свободной памяти.',409)
        item=json.dumps(dict(question=q,device=dict(excerpts=[context])),ensure_ascii=False)
        with self.lock:
            require(not self.active,'Artex уже отвечает.',409)
            proc=subprocess.Popen([sys.executable,'-B',str(engine.__file__),'--worker'],
                stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            self.active[ident]=proc
        try:
            try:
                raw,_=proc.communicate(json.dumps([choice,item]).encode('ascii'),timeout=90)
                require(proc.returncode==0,'Ответ прерван. Проверьте локальный движок GGUF.',409)
                response=json.loads(raw.splitlines()[-1])
                require(isinstance(response,str) and response.strip(),'Пустой ответ модели.',409)
                return {'answer':response[:4000]}
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.communicate()
                raise HTTPException(408,'Модель не успела ответить.')
            except (IndexError,ValueError):
                raise HTTPException(409,'Не удалось прочитать ответ модели.')
        finally:
            with self.lock:self.active.pop(ident,None)
