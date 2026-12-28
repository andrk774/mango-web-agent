"""Resumable, verified GGUF import. Explicit CLI use; no model code execution."""
import hashlib
import os
import re
import urllib.request
from urllib.parse import urlsplit
from pathlib import Path
from contextlib import contextmanager

HOSTS = {'huggingface.co','cdn-lfs.huggingface.co','cdn-lfs-us-1.hf.co','cdn-lfs-eu-1.hf.co','cas-bridge.xethub.hf.co'}

def validate_url(url):
    parsed=urlsplit(url)
    if parsed.scheme!='https' or parsed.hostname not in HOSTS or parsed.username or parsed.password or parsed.port not in (None,443) or parsed.fragment:
        raise ValueError('Нужна HTTPS-ссылка Hugging Face или его CDN без учётных данных.')
    return url

class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        validate_url(newurl)
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def check_cancelled(stop):
    if stop():raise InterruptedError('Загрузка остановлена; частичный файл сохранён')

def digest(path,stop=lambda:False):
    value=hashlib.sha256()
    with path.open('rb') as stream:
        while True:
            check_cancelled(stop)
            chunk=stream.read(1024*1024)
            if not chunk:break
            value.update(chunk)
    return value.hexdigest()

@contextmanager
def locked(path):
    marker=b'MANGO_GGUF_LOCK_V1\n'
    try:
        fd=os.open(path,os.O_RDWR|os.O_CREAT|os.O_EXCL,0o600)
        created=True
    except FileExistsError:
        fd=os.open(path,os.O_RDWR|getattr(os,'O_NOFOLLOW',0))
        created=False
    handle=os.fdopen(fd,'r+b',buffering=0)
    acquired=False
    try:
        if created:handle.write(marker)
        handle.seek(0)
        try:
            if os.name=='nt':
                import msvcrt
                msvcrt.locking(handle.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(handle.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError as error:
            raise FileExistsError('Загрузка уже выполняется другим процессом') from error
        acquired=True
        if handle.read(len(marker))!=marker:
            raise FileExistsError(f'Старый файл блокировки: {path}. Сначала завершите другие загрузки, затем переименуйте этот файл и повторите команду; .part сохраните.')
        yield
    finally:
        if acquired:
            handle.seek(0)
            if os.name=='nt':msvcrt.locking(handle.fileno(),msvcrt.LK_UNLCK,1)
            else:fcntl.flock(handle.fileno(),fcntl.LOCK_UN)
        handle.close()
        # The small lock inode remains. OS locks release on crash; unlinking a
        # locked file would permit two owners with different inodes on POSIX.

def download(url,target,size,sha256,*,opener=None,stop=lambda:False,progress=lambda done,total:None):
    validate_url(url)
    target=Path(target)
    if target.suffix.lower()!='.gguf' or not re.fullmatch('[a-fA-F0-9]{64}',sha256) or type(size)!=int or not 0<size<=32*1024**3:
        raise ValueError('Нужны GGUF, точный размер до 32 ГиБ и SHA-256 издателя.')
    sha256=sha256.lower()
    target.parent.mkdir(parents=True,exist_ok=True)
    part=target.with_name(target.name+'.'+sha256[:16]+'.part')
    lock=target.with_suffix(target.suffix+'.download.lock')
    if target.is_symlink() or part.is_symlink() or lock.is_symlink():raise ValueError('Ссылки вместо файлов не поддерживаются')
    with locked(lock):
        try:
            check_cancelled(stop)
            if target.exists():
                if target.stat().st_size==size and digest(target,stop)==sha256:return target
                raise ValueError('Файл назначения уже существует с другим содержимым')
            offset=part.stat().st_size if part.exists() else 0
            if offset>size:raise ValueError('Частичный файл больше ожидаемого')
            if offset<size:
                headers={'Accept-Encoding':'identity'}
                if offset:headers['Range']=f'bytes={offset}-'
                transport=opener or urllib.request.build_opener(urllib.request.ProxyHandler({}),Redirect())
                with transport.open(urllib.request.Request(url,headers=headers),timeout=30) as response:
                    if response.status==206:
                        match=re.fullmatch(r'bytes (\d+)-(\d+)/(\d+)',response.headers.get('Content-Range',''))
                        if not match or int(match[1])!=offset or int(match[3])!=size or int(match[2])>=size:raise ValueError('Некорректный диапазон ответа')
                    elif response.status==200:offset=0
                    else:raise ValueError('Загрузка не подтверждена HTTP-сервером')
                    with part.open('ab' if offset else 'wb') as out:
                        while True:
                            if stop():raise InterruptedError('Загрузка остановлена; частичный файл сохранён')
                            chunk=response.read(min(1024*1024,size-offset+1))
                            if not chunk:break
                            if offset+len(chunk)>size:raise ValueError('Ответ больше ожидаемого файла')
                            out.write(chunk);offset+=len(chunk);progress(offset,size)
                        out.flush();os.fsync(out.fileno())
            if part.stat().st_size!=size:raise ValueError('Файл неполный; повторите ту же команду для продолжения')
            if digest(part,stop)!=sha256:
                part.rename(part.with_suffix('.invalid'))
                raise ValueError('SHA-256 не совпал; файл изолирован и не активирован')
            with part.open('rb') as stream:
                if stream.read(4)!=b'GGUF':raise ValueError('Файл не GGUF')
            check_cancelled(stop)
            os.replace(part,target)
            return target
        finally:
            pass
