"""Bounded reports from an explicitly paired phone and local, read-only USB queries."""
import os
from pathlib import Path
import re
import subprocess
import threading
from mobile26.server import require
from mobile26.errors import HTTPException
from .usb import devices

FIELDS={'model','maker','product','android','patch','chip','build','abi','health','power',
        'wifi','bluetooth','gps','root','magisk','display','artex'}
LIMITS={'level':(0,100),'temp':(-60,110),'mv':(0,30000),'cores':(1,1024),
        'ram':(0,1<<24),'available':(0,1<<24),'storage':(0,1<<30),'free':(0,1<<30),
        'sensors':(0,10000),'cycles':(0,100000),'time':(1,10**14)}
TESTS={'screen','touch','speaker','microphone','rear','front','sensor','wifi','bt','gps'}

def report(data):
    require(type(data)==dict and set(data)<=FIELDS|LIMITS.keys()|{'tests','schema'})
    require(data.get('schema')=='mango.mobile/1' and data.get('model') and 'time' in data)
    for k in FIELDS & data.keys():
        v=data[k]
        require(type(v)==str and len(v)<=(1500 if k=='artex' else 160) and
                not re.search(r'[\x00-\x09\x0b-\x1f\ud800-\udfff\u202a-\u202e\u2066-\u2069]',v))
    for k in LIMITS.keys() & data.keys():
        lo,hi=LIMITS[k]
        require(type(data[k]) in (int,float) and lo<=data[k]<=hi)
    t=data.get('tests',{})
    require(type(t)==dict and set(t)<=TESTS and all(v in ('ok','fail','skip') for v in t.values()))
    return data

def fastboot_rows(output):
    rows=[]
    for line in output.splitlines():
        bits=line.split()
        if len(bits)>=2 and bits[1]=='fastboot' and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,95}',bits[0]):
            rows.append(dict(serial=bits[0],label='Fastboot',state='fastboot',ready=True))
    return rows

# No caller-supplied command names, shell scripts, paths, boot-state changes or writes.
QUERIES={
    'adb':{'Модель':['getprop','ro.product.model'],'Устройство':['getprop','ro.product.device'],
           'Версия Android':['getprop','ro.build.version.release'],'Обновление безопасности':['getprop','ro.build.version.security_patch'],
           'Платформа':['getprop','ro.board.platform'],'Состояние загрузки':['getprop','ro.boot.verifiedbootstate'],
           'Аккумулятор':['dumpsys','battery'],'Память устройства':['df','-h','/data']},
    'fastboot':{'Продукт':'product','Загрузчик':'version-bootloader','Текущий слот':'current-slot','Каналов загрузки':'slot-count','Защита':'secure','Режим fastbootd':'is-userspace'}
}

class ServiceUSB:
    def __init__(self):
        self.lock=threading.Lock()
        self.base=Path(__file__).resolve().parent/'engine'
    def binary(self,mode):
        sub='scrcpy' if mode=='adb' else 'platform-tools'
        file=self.base/sub/(mode+('.exe' if os.name=='nt' else ''))
        return file if file.is_file() and not file.is_symlink() else None
    def run(self,mode,args):
        binary=self.binary(mode)
        require(binary is not None,'Установите официальные Android Platform Tools в control28/engine.',409)
        try:
            p=subprocess.run([str(binary),*args],cwd=binary.parent,timeout=4,stdin=subprocess.DEVNULL,
                     capture_output=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        except (OSError,subprocess.SubprocessError):
            raise HTTPException(503,'Нет ответа по USB. Проверьте кабель и драйвер.')
        out=p.stdout+(p.stderr if mode=='fastboot' else b'')
        return out[:16384].decode('utf8','replace').strip() if not p.returncode else None
    def scan(self,mode):
        out=self.run(mode,['devices','-l'] if mode=='adb' else ['devices'])
        require(out is not None,'Не удалось опросить USB.',503)
        return devices(out) if mode=='adb' else fastboot_rows(out)
    def request(self,d):
        mode=d.get('mode')
        require(mode in ('adb','fastboot') and d.get('approved') is True,code=403)
        require(d.get('op') in ('scan','inspect'))
        with self.lock:
            rows=self.scan(mode)
            if d['op']=='scan':return {'items':rows}
            serial=d.get('serial')
            require(any(row['ready'] and row['serial']==serial for row in rows),
                    'Выберите подключённый телефон и подтвердите отладку на нём.',403)
            result={}
            for label,query in QUERIES[mode].items():
                args=['shell',*query] if mode=='adb' else ['getvar',query]
                value=self.run(mode,['-s',serial,*args])
                if mode=='fastboot' and value:
                    value=next((s.strip() for s in value.splitlines() if query+':' in s),'')
                result[label]=(value or 'Нет данных')[:1500]
            return {'fields':result}
