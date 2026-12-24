"""Launch a visible scrcpy window only after the operator selects an authorized USB device."""
from pathlib import Path
import os
import re
import subprocess
import threading
from mobile26.server import require
from mobile26.errors import HTTPException

class USB:
    def __init__(self):
        self.root=Path(__file__).resolve().parent/'engine'/'scrcpy'
        self.lock=threading.Lock()
        self.windows={}
    def scan(self):
        adb=self.root/'adb.exe'
        require(os.name=='nt' and adb.is_file() and (self.root/'scrcpy.exe').is_file(),
                'USB доступен в комплекте Mango 30 для Windows.',409)
        try:
            result=subprocess.run([str(adb),'devices','-l'],cwd=self.root,stdin=subprocess.DEVNULL,
                capture_output=True,timeout=8,creationflags=subprocess.CREATE_NO_WINDOW,check=True)
        except (subprocess.SubprocessError,OSError):
            raise HTTPException(503,'ADB недоступен. Проверьте кабель и разрешение Android.')
        return devices(result.stdout.decode('utf8','replace'))
    def request(self,d):
        with self.lock:
            rows=self.scan()
            if d.get('op')=='list':return dict(items=rows)
            serial=d.get('serial')
            require(d.get('op')=='open' and d.get('approved') is True and
                    any(x['serial']==serial and x['ready'] for x in rows),code=403)
            process=self.windows.get(serial)
            require(not process or process.poll() is not None,'Окно устройства уже открыто.',409)
            args=[str(self.root/'scrcpy.exe'),'--serial',serial,'--window-title=Mango USB · '+serial,
                  '--max-size=1280','--max-fps=30','--no-audio','--no-clipboard-autosync']
            if d.get('control') is not True:args.append('--no-control')
            self.windows[serial]=subprocess.Popen(args,cwd=self.root,stdin=subprocess.DEVNULL,
                env={**os.environ,'ADB':str(self.root/'adb.exe'),'SCRCPY_SERVER_PATH':str(self.root/'scrcpy-server')})
            return {'started':True}

def devices(output):
    rows=[]
    for line in output.splitlines():
        parts=line.split()
        if len(parts)<2 or parts[1] not in ('device','unauthorized','offline'):continue
        serial=parts[0]
        if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,95}',serial):continue
        if serial.startswith(('emulator-','adb-')) or '_adb-tls-' in serial:continue
        label=next((v[6:].replace('_',' ') for v in parts if v.startswith('model:')),serial)
        rows.append(dict(serial=serial,label=label[:90],ready=parts[1]=='device',state=parts[1]))
    return rows
