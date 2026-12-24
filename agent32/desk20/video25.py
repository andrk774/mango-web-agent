"""Single public YouTube videos and direct HTTPS media. No browser profiles or credentials."""
import importlib.util
import os
import re
import shutil
import subprocess
from pathlib import Path
from contextlib import closing
from urllib.parse import urlsplit,parse_qs
from . import feeds24,watch23

ROOT=Path(__file__).resolve().parents[1]
LIMIT=2*1024**3
MIME={'.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.ogg':'audio/ogg',
      '.m4a':'audio/mp4','.wav':'audio/wav'}
YOUTUBE=('youtube.com','www.youtube.com','m.youtube.com','youtu.be','music.youtube.com','www.youtube-nocookie.com')

def tool(name):
    local=ROOT/'media25bin'/(name+('.exe' if os.name=='nt' else ''))
    return str(local) if local.is_file() else shutil.which(name)

def features():
    return dict(ffmpeg=bool(tool('ffmpeg')),js=bool(tool('deno') or tool('node')),
                youtube=bool(importlib.util.find_spec('yt_dlp')),torrent=bool(importlib.util.find_spec('libtorrent')))

def identify(url,fmt):
    if fmt not in ('video','mp3'):
        raise ValueError('Выберите видео или MP3.')
    url=watch23.target(url)
    p=urlsplit(url)
    if p.hostname not in YOUTUBE:
        return dict(kind='direct',url=url,fmt=fmt,name=p.hostname)
    path=p.path.strip('/').split('/')
    vid=''
    if p.hostname=='youtu.be' and len(path)==1:
        vid=path[0]
    elif path==['watch']:
        vid=parse_qs(p.query).get('v',[''])[0]
    elif len(path)==2 and path[0] in ('shorts','embed','live'):
        vid=path[1]
    if not re.fullmatch(r'[a-zA-Z0-9_-]{11}',vid):
        raise ValueError('Нужна ссылка на один ролик YouTube или Shorts.')
    return dict(kind='youtube',url='https://www.youtube.com/watch?v='+vid,fmt=fmt,name='YouTube · '+vid)

def space(folder,amount=0):
    if shutil.disk_usage(folder).free<64*1024**2+amount:
        raise ValueError('Недостаточно места на диске.')

def direct(spec,folder,progress,stop):
    u,conn=feeds24.connection(spec['url'])
    tmp=folder/'video.part'
    try:
        with closing(conn):
            conn.request('GET',u.path+('?'+u.query if u.query else ''),headers={'Accept':'video/*,audio/*'})
            r=conn.getresponse()
            if r.status!=200:
                raise ValueError(f'HTTP {r.status}. Укажите конечный HTTPS-адрес медиафайла.')
            mime=r.headers.get_content_type()
            ext=next((s for s,m in MIME.items() if m==mime),None)
            if not ext or r.getheader('Content-Encoding','identity')!='identity':
                raise ValueError('Нужна прямая ссылка на MP4, WebM, MP3, M4A, OGG или WAV.')
            total=int(r.getheader('Content-Length','0'))
            if not 0<=total<=LIMIT:
                raise ValueError('Ограничение на файл 2 ГиБ.')
            space(folder,total)
            got=0
            with tmp.open('wb') as f:
                while True:
                    block=r.read(256*1024)
                    if not block: break
                    if stop.is_set(): return []
                    if not got:
                        valid={'.mp4':block[4:8]==b'ftyp','.m4a':block[4:8]==b'ftyp',
                               '.webm':block.startswith(b'\x1aE\xdf\xa3'),'.ogg':block.startswith(b'OggS'),
                               '.wav':block[:4]==b'RIFF' and block[8:12]==b'WAVE',
                               '.mp3':block[:3]==b'ID3' or block[:1]==b'\xff'}
                        if not valid[ext]:
                            raise ValueError('Содержимое не соответствует формату.')
                    got+=len(block)
                    if got>LIMIT: raise ValueError('Файл больше 2 ГиБ.')
                    space(folder)
                    f.write(block)
                    progress(got,total,'Загрузка по HTTPS')
            if not got or total and got!=total:
                raise ValueError('Загрузка прервалась. Повторите.')
        if spec['fmt']=='mp3' and ext!='.mp3':
            ff=tool('ffmpeg')
            if not ff: raise ValueError('Для MP3 нужен FFmpeg.')
            progress(got,got,'Извлечение аудио')
            fmt={'.mp4':'mov','.m4a':'mov','.webm':'matroska','.ogg':'ogg','.wav':'wav'}[ext]
            output=folder/'audio.part'
            with subprocess.Popen([ff,'-nostdin','-v','error','-y','-protocol_whitelist','file,pipe',
                    '-f',fmt,'-i',str(tmp),'-map','0:a:0','-vn','-map_metadata','-1','-b:a','192k',
                    '-f','mp3',str(output)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as proc:
                try:
                    while proc.poll() is None:
                        if stop.wait(.2): return []
                        if output.exists() and output.stat().st_size>LIMIT: raise ValueError('Аудио больше 2 ГиБ.')
                        space(folder)
                    if proc.returncode: raise ValueError('Нет звуковой дорожки или ошибка FFmpeg.')
                finally:
                    if proc.poll() is None: proc.kill()
            return [output.replace(folder/'audio.mp3')]
        return [tmp.replace(folder/('video'+ext))]
    finally:
        tmp.unlink(missing_ok=True)
        (folder/'audio.part').unlink(missing_ok=True)


class Quiet:
    def debug(self,*a): pass
    warning=error=debug


def youtube(spec,folder,progress,stop):
    try:
        import yt_dlp
    except ImportError as e:
        raise ValueError('Установите yt-dlp и yt-dlp-ejs по инструкции Mango 25.') from e
    ff=tool('ffmpeg')
    audio=spec['fmt']=='mp3'
    if audio and not ff: raise ValueError('Для извлечения MP3 нужен FFmpeg.')
    def hook(info):
        got=info.get('downloaded_bytes') or 0
        total=info.get('total_bytes') or info.get('total_bytes_estimate') or 0
        if stop.is_set(): raise InterruptedError()
        if max(got,total)>LIMIT: raise ValueError('Превышен лимит 2 ГиБ.')
        space(folder)
        progress(got,total,'Получение дорожки YouTube')
    def check(info,*,incomplete=False):
        if info.get('is_live') or info.get('live_status') in ('is_live','is_upcoming'):
            return 'Нужна завершённая запись.'
    fmt='best[ext=mp4][height<=1080]/best[ext=webm][height<=1080]'
    if ff:
        fmt='bestvideo[ext=mp4][vcodec^=avc1][height<=1080]+bestaudio[ext=m4a]/'+fmt
    params=dict(format='bestaudio/best' if audio else fmt,outtmpl=str(folder/'youtube.%(ext)s'),
        quiet=True,noplaylist=True,enable_file_urls=False,logger=Quiet(),socket_timeout=15,
        retries=1,fragment_retries=1,skip_unavailable_fragments=False,match_filter=check,
        max_filesize=LIMIT,progress_hooks=[hook],cachedir=False,remote_components=set(),
        js_runtimes={k:{'path':tool(k)} for k in ('deno','node') if tool(k)})
    if ff: params.update(ffmpeg_location=ff,merge_output_format='mp4')
    if audio:
        params['postprocessors']=[dict(key='FFmpegExtractAudio',preferredcodec='mp3',preferredquality='192')]
    space(folder)
    try:
        with yt_dlp.YoutubeDL(params) as ydl:
            ydl.extract_info(spec['url'],download=True,ie_key='Youtube')
    except Exception as err:
        if stop.is_set(): return []
        msg='Доступ запрещён (403). ' if '403' in str(err) else ''
        raise ValueError(msg+'YouTube не отдал ролик. Проверьте сеть, доступность без входа и версию yt-dlp.') from err
    for ext in (('.mp3',) if audio else ('.mp4','.webm')):
        path=folder/('youtube'+ext)
        if path.is_file() and 0<path.stat().st_size<=LIMIT:
            return [path]
    raise ValueError('Нет доступной записи до 2 ГиБ в выбранном формате.')

