"""BitTorrent via libtorrent, one isolated download directory per job."""
import base64
import ipaddress
import re
import shutil
import time
from pathlib import Path
from urllib.parse import parse_qs,urlsplit,urlencode

MAX_SIZE=16*1024**3
MAX_FILES=5000
RESERVE=128*1024**2

def engine():
    try:
        import libtorrent as lt
        return lt
    except (ImportError,OSError) as exc:
        raise ValueError('Не установлен модуль libtorrent. См. инструкцию Mango 25.') from exc


def magnet(value):
    if not isinstance(value,str) or len(value)>16384 or not value.startswith('magnet:?'):
        raise ValueError('Укажите magnet-ссылку.')
    q=parse_qs(urlsplit(value).query,max_num_fields=128)
    xt=[v for v in q.get('xt',[]) if re.fullmatch(r'urn:(?:btih:(?:[a-f0-9]{40}|[a-z2-7]{32})|btmh:1220[a-f0-9]{64})',v,re.I)]
    if not xt:
        raise ValueError('В magnet-ссылке отсутствует идентификатор BitTorrent.')
    return 'magnet:?'+urlencode({'xt':xt[:2],'tr':trackers(q.get('tr',[]))},doseq=True)


def trackers(values):
    result=[]
    for url in values[:40]:
        try:
            u=urlsplit(url)
            if (u.scheme not in ('https','udp','http') or u.username is not None or
                not re.fullmatch(r'[A-Za-z0-9.-]+\.[A-Za-z]{2,63}',u.hostname or '') or
                u.hostname.endswith(('.local','.internal','.localhost','.lan','.home')) or
                len(url)>1800 or re.search(r'[\x00-\x20\\]',url)):
                continue
            if u.port==0:
                continue
            result.append(url)
        except ValueError:
            pass
    return result


def parse_file(encoded):
    lt=engine()
    try:
        raw=base64.b64decode(encoded,validate=True)
        if not 1<=len(raw)<=1024**2:
            raise ValueError()
        info=lt.torrent_info(raw)
    except Exception as e:
        raise ValueError('Нужен корректный файл .torrent до 1 МиБ.') from e
    files=validate(info)
    return info,files


def validate(info):
    files=info.files()
    if not 0<files.num_files()<=MAX_FILES or not 0<info.total_size()<=MAX_SIZE:
        raise ValueError('Раздача должна содержать от 1 до 5000 файлов общим размером до 16 ГиБ.')
    paths=[]
    seen=set()
    for i in range(files.num_files()):
        path=files.file_path(i).replace('\\','/')
        parts=path.split('/')
        if (files.file_flags(i)&files.flag_symlink or len(path)>720 or path.casefold() in seen or
            any(not p or p in ('.','..') or p.endswith(('.',' ')) or len(p)>200 or
                re.search(r'[\x00-\x1f<>:"|?*]',p) or re.match(r'^(con|prn|aux|nul|com\d|lpt\d)(\.|$)',p,re.I)
                for p in parts)):
            raise ValueError('Небезопасный путь, дубликат имени или символьная ссылка в раздаче.')
        seen.add(path.casefold())
        if not files.file_flags(i)&files.flag_pad_file:
            paths.append(dict(id=i,name=path,size=files.file_size(i)))
    if not paths:
        raise ValueError('Нет доступных файлов.')
    return paths


def selection(files,chosen):
    if chosen is None:
        return files
    if not isinstance(chosen,list) or not chosen or any(type(i)!=int for i in chosen):
        raise ValueError('Отметьте хотя бы один файл.')
    ids=set(chosen)
    picked=[f for f in files if f['id'] in ids]
    if len(picked)!=len(ids):
        raise ValueError('Неизвестный файл раздачи.')
    return picked


def session(private=False):
    lt=engine()
    s=lt.session(dict(enable_dht=not private,enable_upnp=False,enable_natpmp=False,
        enable_lsd=False,listen_interfaces='0.0.0.0:0',enable_incoming_tcp=False,
        enable_incoming_utp=False,connections_limit=48,upload_rate_limit=128*1024,
        ssrf_mitigation=True,validate_https_trackers=True,apply_ip_filter_to_trackers=True))
    rules=lt.ip_filter()
    for block in ('0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12',
                  '192.0.0.0/24','192.168.0.0/16','198.18.0.0/15','224.0.0.0/3','::/0'):
        net=ipaddress.ip_network(block)
        rules.add_rule(str(net.network_address),str(net.broadcast_address),1)
    s.set_ip_filter(rules)
    return s


def transfer(spec,folder,progress,stop):
    lt=engine()
    if spec.get('magnet'):
        params=lt.parse_magnet_uri(magnet(spec['magnet']))
        info=None
        urls=params.trackers
    else:
        info,_=parse_file(spec['torrent'])
        params=lt.add_torrent_params()
        params.ti=info
        urls=[t['url'] for t in info.trackers()]
    params.save_path=str(folder.resolve())
    params.trackers=trackers(urls)
    params.tracker_tiers=list(range(len(params.trackers)))
    flags=lt.torrent_flags
    params.flags|=(flags.upload_mode|flags.override_web_seeds|flags.override_trackers|flags.apply_ip_filter)
    params.flags&=~(flags.auto_managed|flags.paused)
    if info and info.priv():
        params.flags|=flags.disable_dht|flags.disable_pex
    if any(x.is_symlink() for x in folder.rglob('*')):
        raise ValueError('В папке есть символьная ссылка.')
    sess=session(bool(info and info.priv()))
    handle=sess.add_torrent(params)
    try:
        deadline=time.monotonic()+125
        while not handle.status().has_metadata:
            if stop.wait(.3):
                return []
            if time.monotonic()>=deadline:
                raise ValueError('Метаданные недоступны. Проверьте раздачу и сеть или загрузите .torrent.')
        info=handle.torrent_file()
        if info.priv() and spec.get('magnet'):
            raise ValueError('Для закрытой раздачи используйте исходный .torrent.')
        selected=selection(validate(info),spec.get('files'))
        priorities=[0]*info.num_files()
        total=sum(f['size'] for f in selected)
        existing=0
        for f in selected:
            priorities[f['id']]=4
            file=folder/f['name']
            if file.exists():
                existing+=min(f['size'],file.stat().st_size)
        if total-existing+RESERVE+2*info.piece_length()>shutil.disk_usage(folder).free:
            raise ValueError('Недостаточно места. Выберите меньше файлов.')
        handle.prioritize_files(priorities)
        handle.unset_flags(flags.upload_mode)
        deadline=time.monotonic()+300
        previous=-1
        while not stop.wait(.35):
            state=handle.status()
            if state.errc.value():
                raise ValueError('Ошибка BitTorrent. Проверьте доступ к папке и место на диске.')
            counts=handle.file_progress()
            got=sum(counts[f['id']] for f in selected) if len(counts)==len(priorities) else 0
            progress(got,total,'Пиров · '+str(state.num_peers)+'   '+str(state.download_rate//1024)+' КиБ/с')
            if got>previous:
                previous=got
                deadline=time.monotonic()+300
            if got>=total and state.is_finished:
                handle.pause()
                paths=[folder/f['name'] for f in selected if f['size']>0]
                if not paths or any(not x.is_file() for x in paths):
                    raise ValueError('Проверьте полученные файлы.')
                return paths
            if time.monotonic()>deadline:
                raise ValueError('За 5 минут нет прогресса. Повторите позже.')
        return []
    finally:
        handle.pause()
        sess.remove_torrent(handle)
        sess.pause()

