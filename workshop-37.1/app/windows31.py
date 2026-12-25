"""Opt-in, read-only UIA discovery and single-use navigation inside one selected window."""
import json, os, re, secrets, subprocess, sys, threading, time
from pathlib import Path
def require(ok,msg='No permission',code=400):
    if not ok:raise ValueError(msg)
def HTTPException(code,msg):return ValueError(msg)

SAFE=re.compile(r'(?:далее|назад|вперёд|вперед|развернуть|свернуть|показать ещё|показать подробности|масштаб [＋+−-]|увеличить|уменьшить|next|previous|back|forward|expand|collapse|show more|zoom in|zoom out)',re.I)
class Windows:
    def __init__(self):
        self.lock=threading.Lock()
        self.windows={}
        self.buttons={}
        self.until=0
        self.active=None

    def run(self,op,window=None,button=None):
        require(sys.platform=='win32','Доступно в Windows.',409)
        exe=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
        script=Path(__file__).with_name('windows31.ps1').read_text(encoding='utf-8')
        # Program is constant. Never interpolate a user string into a command or path.
        payload=json.dumps(dict(op=op,window=window,button=button)).encode('ascii')
        try:
            self.active=subprocess.Popen([str(exe),'-NoProfile','-NonInteractive','-Command',script],
                stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            out,_=self.active.communicate(payload,timeout=10)
            result=json.loads(out.decode('utf-8-sig'))
            require(self.active.returncode==0 and isinstance(result,dict) and result.get('ok') is True,
                    'Окно изменилось. Выберите его заново.',409)
            return result
        except (ValueError,OSError,subprocess.SubprocessError):
            if self.active and self.active.poll() is None:
                self.active.kill()
                self.active.communicate()
            raise HTTPException(409,'Проверьте доступность выбранного окна и UI Automation.')
        finally:self.active=None

    def stop(self):
        proc=self.active
        if proc and proc.poll() is None:
            try:proc.kill()
            except OSError:pass

    def handle(self,d):
        require(d.get('approved') is True,code=403)
        op=d['op']
        if op=='win-stop':
            self.stop()
            return {'ok':True}
        require(self.lock.acquire(False),'Окно уже проверяется.',409)
        try:
            if op=='win-list':
                self.windows.clear();self.buttons.clear()
                rows=self.run('list')['items']
                self.windows={secrets.token_hex(12):x for x in rows[:60]}
                self.until=time.monotonic()+120
                return dict(items=[dict(id=k,title=x['label']) for k,x in self.windows.items()])
            token=d.get('window')
            require(type(token)==str and token in self.windows and self.until>time.monotonic(),
                    'Снова выберите окно.',409)
            window=self.windows[token]
            if op=='win-controls':
                self.buttons.clear()
                rows=self.run('controls',window)['items']
                self.buttons={secrets.token_hex(12):(token,x,time.monotonic()+30) for x in rows[:100]}
                return dict(items=[dict(id=k,name=x['label'],can=bool(SAFE.fullmatch(x['label']))) for k,(_,x,_) in self.buttons.items()])
            require(op in ('win-guide','win-act') and type(d.get('button'))==str,code=403)
            item=self.buttons.pop(d['button'],None)
            require(item and item[0]==token and item[2]>time.monotonic(),'Шаг устарел.',409)
            require(op=='win-guide' or SAFE.fullmatch(item[1]['label']), 'Только навигация.',403)
            self.run('guide' if op=='win-guide' else 'invoke',window,item[1])
            return dict(message='Кнопка подсвечена на 3 секунды.' if op=='win-guide' else 'Окно приняло команду. Проверьте результат.')
        finally:self.lock.release()
