"""Local read-only Android service. No free-form command, serial or path from the UI."""
import collections
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import threading
import time

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent / 'USB-Tools'
MANIFEST = json.loads((BASE / 'usb369.json').read_text(encoding='utf-8'))
ADB = {
    'Производитель': 'ro.product.manufacturer', 'Модель': 'ro.product.model',
    'Код устройства': 'ro.product.device', 'Платформа': 'ro.board.platform',
    'Процессор': 'ro.soc.model', 'Android': 'ro.build.version.release',
    'Патч безопасности': 'ro.build.version.security_patch', 'Сборка': 'ro.build.display.id',
    'Проверенная загрузка': 'ro.boot.verifiedbootstate', 'Слот': 'ro.boot.slot_suffix',
}
BOOT = {
    'Код устройства': 'product', 'Загрузчик': 'version-bootloader',
    'Слот': 'current-slot', 'Количество слотов': 'slot-count', 'Fastbootd': 'is-userspace',
    'Защита загрузки': 'secure', 'Батарея, мВ': 'battery-voltage'
}
PROBLEMS = {
    0: 'Windows не сообщает об ошибке устройства.',
    10: 'Код 10. Устройство не запускается. Переподключите кабель и проверьте драйвер производителя.',
    22: 'Код 22. Интерфейс отключён. Проверьте его в диспетчере устройств.',
    28: 'Код 28. Нужен подписанный драйвер для этой модели и версии Windows.',
    31: 'Код 31. Windows не загрузила драйвер. Сверьте версию с сайтом производителя.',
    43: 'Код 43. Устройство сообщило об ошибке. Проверьте другой порт и кабель передачи данных.',
    52: 'Код 52. Windows не подтверждает подпись. Выберите подписанный пакет производителя.',
}
# Windows PowerShell 5.1. Device instance IDs stay in memory in this process only.
PNP = r"""
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
$seen=@{}
$end=[DateTime]::UtcNow.AddSeconds(WATCH_SECONDS)
do {
  foreach($d in (Get-CimInstance -ClassName Win32_PnPEntity -Filter "Present=TRUE AND PNPDeviceID LIKE 'USB%'" -OperationTimeoutSec 4)) {
    $id=[string]$d.PNPDeviceID
    if($id -notmatch '^USB\\VID_[A-F0-9]{4}&PID_[A-F0-9]{4}') {continue}
    $hint="$($d.Name) $($d.Service) $($d.Manufacturer) $($d.PNPClass)"
    if($id -match '^USB\\VID_(0E8D|18D1)&' -or $hint -match 'Android|ADB|MediaTek|Preloader|VCOM|Fastboot|Bootloader|MTP|MTK USB' -or $d.ConfigManagerErrorCode -ne 0) {
      $seen[$id]=$d
    }
  }
  if([DateTime]::UtcNow -ge $end) {break}
  Start-Sleep -Milliseconds 450
} while($true)
$drv=@{}
if ($seen.Count -gt 0) {
  foreach($s in (Get-CimInstance -ClassName Win32_PnPSignedDriver -Filter "DeviceID LIKE 'USB%'" -OperationTimeoutSec 6)) {
    if($s.DeviceID -and $seen.ContainsKey($s.DeviceID)) {$drv[$s.DeviceID]=$s}
  }
}
$items=@(foreach($id in ($seen.Keys | Sort-Object | Select-Object -First 48)){
  $p=$seen[$id]
  $s=$drv[$id]
  [pscustomobject]@{
    hardware=$id.Split('\')[1]; name=$p.Name; service=$p.Service; code=$p.ConfigManagerErrorCode
    driver=$s.DriverProviderName; version=$s.DriverVersion; inf=$s.InfName; signed=$s.IsSigned
  }
})
ConvertTo-Json -InputObject $items -Depth 3 -Compress
"""

def ensure(ok, msg='Некорректный запрос USB.'):
    if not ok:
        raise ValueError(msg)

def clean(value, n=120):
    if not isinstance(value, str):
        return ''
    return re.sub(r'[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]', ' ', value).strip()[:n]

def drivers(raw):
    try:
        rows = json.loads(raw.lstrip('\ufeff'))
    except ValueError:
        raise ValueError('Не удалось прочитать сведения Windows.') from None
    ensure(isinstance(rows, list) and len(rows) <= 48, 'Неверный формат ответа Windows.')
    result = []
    for d in rows:
        if not isinstance(d, dict):
            continue
        hw = clean(d.get('hardware')).upper()
        if not re.fullmatch(r'VID_[0-9A-F]{4}&PID_[0-9A-F]{4}(?:&MI_[0-9A-F]{2})?', hw):
            continue
        name = clean(d.get('name'))
        port = re.search(r'\bCOM[1-9]\d{0,3}\b', name.upper())
        tag = (name+' '+clean(d.get('service'))).upper()
        mtk = hw.startswith('VID_0E8D&') or 'MEDIATEK' in tag or 'MTK USB' in tag
        if 'ADB' in tag:
            kind = 'ADB'
        elif 'FASTBOOT' in tag or 'BOOTLOADER' in tag:
            kind = 'Fastboot'
        elif mtk and any(x in tag for x in ('PRELOADER', 'VCOM', 'MTK USB PORT')):
            kind = 'MTK · VCOM / Preloader'
        elif 'MTP' in tag:
            kind = 'MTP'
        elif mtk:
            kind = 'USB · MediaTek'
        else:
            kind = 'USB'
        code = d.get('code')
        if type(code) != int:
            code = None
        signed = d.get('signed') if type(d.get('signed')) == bool else None
        hint = PROBLEMS.get(code, 'Проверьте свойства устройства в диспетчере Windows.')
        if signed is False:
            hint += ' Windows не подтверждает подпись драйвера.'
        if kind == 'MTP':
            hint += ' Передача файлов MTP не подтверждает доступ по ADB.'
        result.append(dict(hardware=hw, kind=kind, mtk=mtk, port=port[0] if port else '',
                           code=code, hint=hint, driver=clean(d.get('driver')), inf=clean(d.get('inf')),
                           version=clean(d.get('version')), signed=signed))
    return result

def parse_devices(mode, raw):
    result = []
    for line in raw.splitlines()[:256]:
        parts = line.split()
        if len(parts)<2:
            continue
        serial,state = parts[:2]
        if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,95}',serial):
            continue
        if serial.lower().startswith(('emulator-','adb-')) or '_adb-tls-' in serial.lower():
            continue
        if mode == 'adb':
            if state not in ('device','unauthorized','offline','recovery','sideload'):
                continue
            transport = next((x[13:] for x in parts[2:] if re.fullmatch('transport_id:[1-9][0-9]{0,9}',x)), '')
            label = next((x[6:].replace('_',' ') for x in parts[2:] if x.startswith('model:')), '')
        elif mode == 'fastboot' and state == 'fastboot':
            transport,label = '', ''
        else:
            continue
        result.append((serial,state,transport,clean(label,64)))
    counts = collections.Counter(r[0] for r in result)
    return [(s,st,t,n,counts[s]==1 and st in ('device','fastboot')) for s,st,t,n in result[:32]]

def battery(raw):
    values = {}
    for k,v in re.findall(r'(?m)^\s*(level|scale|temperature|voltage|health|status|cycle count):\s*(-?\d{1,7})\s*$',raw):
        values[k]=int(v)
    fields, notes = {}, []
    scale = values.get('scale',100)
    if 0 <= values.get('level',-1) <= scale and scale > 0:
        pct=round(values['level']*100/scale)
        fields['Заряд']=f'{pct} %'
        if pct<15:
            notes.append('Низкий заряд. Зарядите телефон перед дальнейшей проверкой.')
    if -500 <= values.get('temperature',-999) <= 1100:
        temp=values['temperature']/10
        fields['Температура']=f'{temp:g} °C'
        if temp>=45:
            notes.append('Батарея нагрелась. Отключите зарядку и дайте телефону остыть.')
    if 0<values.get('voltage',0)<30000:
        fields['Напряжение']=f"{values['voltage']} мВ"
    if values.get('cycle count',-1)>=0:
        fields['Циклы']=str(values['cycle count'])
    health={1:'Нет данных',2:'Норма',3:'Перегрев',4:'Неисправна',5:'Перенапряжение',6:'Сбой',7:'Переохлаждение'}
    if values.get('health') in health:
        fields['Состояние батареи']=health[values['health']]
    return fields,notes

def storage(raw):
    for line in raw.splitlines():
        parts=line.split()
        if len(parts)>=6 and parts[-1] in ('/data','/data/') and all(re.fullmatch(r'\d{1,15}',v) for v in parts[1:4]):
            total,used,free=map(int,parts[1:4])
            if 0<=free<=total and total>0 and 0<=used<=total:
                return {'Свободно в /data':f'{free/1048576:.1f} из {total/1048576:.1f} ГиБ'}, (['Свободно менее 10% памяти. Сохраните резервную копию.'] if free*10<total else [])
    return {},[]

def win_dir():
    ensure(os.name=='nt','Проверка драйверов доступна только в Windows.')
    import ctypes
    path=ctypes.create_unicode_buffer(32768)
    n=ctypes.windll.kernel32.GetSystemDirectoryW(path,len(path))
    ensure(0<n<len(path),'Не найден системный каталог Windows.')
    return Path(path.value)

def process(args,timeout,combine=False):
    env={k:v for k,v in os.environ.items() if not k.upper().startswith(('ADB_', 'ANDROID_', 'FASTBOOT_'))}
    # Never follow user-configured remote ADB servers or alternate vendor keys.
    env.update(ADB_MDNS_AUTO_CONNECT='0')
    try:
        p=subprocess.run([str(a) for a in args],cwd=Path(args[0]).parent,stdin=subprocess.DEVNULL,
                         stdout=subprocess.PIPE,stderr=subprocess.STDOUT if combine else subprocess.PIPE,
                         timeout=timeout,env=env,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    except subprocess.TimeoutExpired:
        raise ValueError('Время ожидания истекло. Проверьте кабель, режим устройства и доступ Windows.') from None
    except OSError:
        raise ValueError('Windows не запустила инструмент. Проверьте распаковку комплекта.') from None
    ensure(len(p.stdout)<=262144,'Слишком большой ответ устройства.')
    return None if p.returncode else p.stdout.decode('utf-8','replace').strip()

def binary(mode):
    ensure(mode in ('adb','fastboot'))
    ensure(os.name=='nt','Встроенные инструменты USB предназначены для Windows x64.')
    folder=ROOT/mode
    for name,digest in MANIFEST[mode].items():
        p=folder/name
        ensure(p.resolve()==p and p.is_file() and p.stat().st_size<15*1024**2 and
               hashlib.sha256(p.read_bytes()).hexdigest()==digest, 'Не пройдена проверка '+name+'. Повторно распакуйте комплект.')
    return folder/(mode+'.exe')

class Bench:
    def __init__(self):
        self.lock=threading.Lock()
        self.devices={}

    def request(self,d):
        ensure(type(d)==dict and d.get('approved') is True,'Подтвердите проверку на этом компьютере.')
        op=d.get('op')
        ensure(op in ('drivers','watch','manager','scan','inspect'))
        keys={'op','approved'}
        if op in ('scan','inspect'):
            keys.add('mode')
            ensure(d.get('mode') in ('adb','fastboot'))
        if op=='inspect':
            keys.add('token')
            ensure(isinstance(d.get('token'),str) and len(d['token'])==32)
        ensure(set(d)==keys)
        ensure(self.lock.acquire(False),'Уже идёт проверка. Дождитесь её завершения.')
        try:
            if op=='manager':
                folder=win_dir()
                try:
                    subprocess.Popen([str(folder/'mmc.exe'),str(folder/'devmgmt.msc')],cwd=folder,stdin=subprocess.DEVNULL)
                except OSError:
                    raise ValueError('Откройте диспетчер устройств из меню Windows.') from None
                return {'opened':True}
            if op in ('watch','drivers'):
                exe=win_dir()/'WindowsPowerShell/v1.0/powershell.exe'
                script=PNP.replace('WATCH_SECONDS','10' if op=='watch' else '0')
                raw=process([exe,'-NoLogo','-NoProfile','-NonInteractive','-Command',script],32)
                ensure(raw,'Запрос Windows CIM не выполнен. Проверьте службу WMI и диспетчер устройств.')
                return {'items':drivers(raw)}
            return self.device(d)
        finally:
            self.lock.release()

    def device(self,d):
        mode=d['mode']
        token=d.get('token')
        if token:
            item=self.devices.pop(token,None)
            ensure(item and item[0]==mode and time.monotonic()<item[2],'Повторите поиск и выберите устройство.')
        else:
            self.devices.clear()
        exe=binary(mode)
        def scan():
            raw=process([exe,'devices']+(['-l'] if mode=='adb' else []),7)
            ensure(raw is not None,'Не удалось получить список устройств.')
            return parse_devices(mode,raw)
        rows=scan()
        if not token:
            items=[]
            for i,row in enumerate(rows,1):
                serial,state,transport,label,ready=row
                key=secrets.token_hex(16) if ready else ''
                if key:
                    self.devices[key]=(mode,row,time.monotonic()+120)
                items.append(dict(token=key,state=state,ready=ready,label=label if label and label!=serial else mode.upper()+' · '+str(i)))
            return {'items':items}
        row=item[1]
        ensure(row in rows and row[-1],'Подключение изменилось. Повторите поиск.')
        serial,_,transport,_,_=row
        target=['-t',transport] if transport else ['-s',serial]
        fields,notes={},[]
        deadline=time.monotonic()+34
        def query(args):
            remaining=deadline-time.monotonic()
            ensure(remaining>0,'Проверка заняла слишком много времени. Повторите поиск.')
            return process([exe,*target,*args], min(4,remaining), mode=='fastboot') or ''
        if mode=='adb':
            for title,k in ADB.items():
                raw=query(['shell','getprop',k])
                if raw and raw!=serial:
                    fields[title]=clean(raw)
            for fn,args in [(battery,['dumpsys','battery']),(storage,['df','-k','/data'])]:
                extra,actions=fn(query(['shell',*args]))
                fields.update(extra)
                notes.extend(actions)
        else:
            for title,k in BOOT.items():
                raw=query(['getvar',k])
                m=re.search(r'(?im)^\s*(?:\(bootloader\)\s*)?'+re.escape(k)+r':[ \t]*([^\r\n]+)',raw)
                if m and m[1].strip()!=serial:
                    fields[title]=clean(m[1])
        ensure(row in scan(),'Устройство отключено или заменено. Результат сброшен.')
        ensure(fields,'Нет доступных сведений. Проверьте режим и разрешение на телефоне.')
        return dict(fields=fields,notes=notes)

bench=Bench()
