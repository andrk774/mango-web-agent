"""Fresh, loopback-only Linux deployment. Run from a verified release archive."""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import time

SOURCE = Path(__file__).resolve().parent
APP = Path("/opt/mango12")
STATE = Path("/var/lib/mango12")
UNIT = Path("/etc/systemd/system/mango12.service")
USER = "mango"
BLOCKED = {".venv", "work", "models", "data", "vision-models", ".git"}
REQUIRED = {"run.py", "init12.py", "mango12.service", "requirements.txt", "release-files.txt",
            "install12.py", "app.py", "download_model.py", "download_extras.py"}


def refuse(message):
    raise SystemExit(message)


def release(folder):
    """Never copy an existing project tree, even if it happens to contain user data."""
    manifest = folder / "SHA256SUMS"
    if not manifest.is_file() or manifest.is_symlink():
        refuse("Нет SHA256SUMS. Запустите установщик из распакованного архива Mango.")
    hashes = {}
    for line in manifest.read_text().splitlines():
        digest, sep, name = line.partition("  ")
        path = Path(name)
        if (not sep or not re.fullmatch("[0-9a-f]{64}",digest) or name in hashes or
                not path.parts or path.is_absolute() or ".." in path.parts or str(path)!=name or
                path.parts[0] in BLOCKED or path.suffix.lower() in {".key",".sqlite",".env",".pem",".log"}):
            refuse("Недопустимая строка SHA256SUMS.")
        hashes[name] = digest
    if not REQUIRED.issubset(hashes):
        refuse("В выпуске отсутствуют обязательные файлы.")
    for name, digest in hashes.items():
        source = folder / name
        if (not source.is_file() or source.resolve()!=source or
                hashlib.sha256(source.read_bytes()).hexdigest()!=digest):
            refuse("Нарушена целостность файла " + name)
    listed = set((folder/"release-files.txt").read_text().splitlines())
    if set(hashes) != listed | {"editor/Mango-Code-7.0.0.vsix"}:
        refuse("Манифест расходится с перечнем файлов.")
    return hashes


def stage(folder, dest, hashes):
    dest.mkdir(mode=0o755,exist_ok=False)
    for name, digest in hashes.items():
        data = (folder/name).read_bytes()
        if hashlib.sha256(data).hexdigest()!=digest:
            refuse("Файл изменился во время копирования.")
        target = dest/name
        target.parent.mkdir(mode=0o755,parents=True,exist_ok=True)
        with target.open("xb") as out:
            out.write(data)
        target.chmod(0o644)
    (dest/"SHA256SUMS").write_text("".join(digest+"  "+name+"\n" for name,digest in hashes.items()))
    if release(dest)!=hashes:
        refuse("Ошибка проверки установленной копии.")


def present(path):
    return path.exists() or path.is_symlink()


def missing():
    return [name for name in ("systemctl","useradd","runuser","chromium","ffmpeg","ffprobe","tesseract")
            if not shutil.which(name)]


def fresh(resume):
    if any(present(path) for path in (STATE,UNIT)) or (not resume and present(APP)):
        refuse("Установка остановлена. Приложение, хранилище или служба уже существуют.")
    if resume:
        marker = APP/".installing"
        if (APP.is_symlink() or not marker.is_file() or marker.is_symlink() or
                marker.stat().st_uid!=0 or marker.read_text()!="Mango 12\n" or release(APP)!=release(SOURCE)):
            refuse("Возобновление разрешено только для той же незавершённой установки.")


def run(*args, **kwargs):
    subprocess.run(args,check=True,**kwargs)


def ready():
    for _ in range(45):
        conn=http.client.HTTPConnection("127.0.0.1",3092,timeout=3)
        try:
            conn.request("GET","/agent/api/daily/status",headers={"X-Mango":"1"})
            response=conn.getresponse()
            if response.status==200:
                body=json.loads(response.read())
                if body["database"] and body["backup"]["saved"] and not body["backup"]["error"]:
                    return True
        except (OSError, http.client.HTTPException, ValueError, KeyError):
            pass
        finally:
            conn.close()
        time.sleep(1)
    return False


def install(hashes, resume):
    if not sys.platform.startswith("linux") or os.geteuid()!=0:
        refuse("Установка службы требует прав администратора Linux.")
    import grp, pwd
    os.environ["PATH"]="/usr/sbin:/usr/bin:/sbin:/bin"
    if missing() or not Path("/run/systemd/system").is_dir():
        refuse("Нужен Linux с systemd и установленными пакетами из MANGO12_RU.md.")
    if not (3,11)<=sys.version_info[:2]<=(3,13):
        refuse("Используйте Python 3.11–3.13 с модулем venv.")
    fresh(resume)
    if not Path("/opt").is_dir() or shutil.disk_usage("/opt").free<4*1024**3:
        refuse("В /opt требуется не менее 4 ГиБ свободного места.")
    with socket.socket() as probe:
        probe.bind(("127.0.0.1",3092))
    if not resume:
        for lookup in (pwd.getpwnam,grp.getgrnam):
            try:
                lookup(USER)
            except KeyError:
                continue
            refuse("Имя mango уже занято. Установка требует нового системного пользователя и группы.")
        stage(SOURCE,APP,hashes)
        run("useradd","--system","--user-group","--home-dir",str(STATE),
            "--shell","/usr/sbin/nologin","--no-create-home",USER)
        (APP/".installing").write_text("Mango 12\n")
    account=pwd.getpwnam(USER)
    if account.pw_uid==0 or account.pw_dir!=str(STATE) or account.pw_gid!=grp.getgrnam(USER).gr_gid:
        refuse("Проверьте служебную учётную запись mango.")
    for path in (APP/"work",APP/".venv",APP/"models"):
        if path.is_symlink():
            refuse("Недопустимая ссылка в рабочем каталоге.")
        path.mkdir(mode=0o700,exist_ok=True)
        os.chown(path,account.pw_uid,account.pw_gid)

    def user(*args):
        run("runuser","-u",USER,"--","env","-i","PATH=/usr/bin:/bin",
            "HOME="+str(APP/"work"),"MANGO_DB="+str(STATE/"mango.sqlite"),
            "PYTHONDONTWRITEBYTECODE=1","MANGO_WORKERS=[]", *args,cwd=APP)

    py=str(APP/".venv/bin/python")
    user(sys.executable,"-m","venv",".venv")
    user(py,"-m","pip","install","--no-cache-dir","--only-binary=:all:",
         "-r","requirements.txt","-r","video-requirements.txt","-r","mcp-requirements.txt",
         "--extra-index-url","https://abetlen.github.io/llama-cpp-python/whl/cpu")
    user(py,"-m","pip","check")
    user(py,"download_model.py")
    user(py,"download_extras.py")
    user(py,"-c","import app, personal93, attachments12, team11")
    if present(STATE) or present(UNIT):
        refuse("Обнаружена существующая база или служба. Установка остановлена.")
    STATE.mkdir(mode=0o700)
    os.chown(STATE,account.pw_uid,account.pw_gid)
    user(py,"init12.py",str(STATE))
    with UNIT.open("xb") as out:
        out.write((APP/UNIT.name).read_bytes())
    UNIT.chmod(0o644)
    run("systemctl","daemon-reload")
    run("systemctl","enable","--now",UNIT.name)
    if not ready():
        refuse("Служба не подтвердила готовность. Проверьте journalctl -u mango12.service.")
    run("systemctl","is-active","--quiet",UNIT.name)
    run("systemctl","is-enabled","--quiet",UNIT.name)
    (APP/".installing").unlink()
    print("Mango запущен на http://127.0.0.1:3092/agent/ . База и резервная копия проверены.")


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    mode=cli.add_mutually_exclusive_group()
    mode.add_argument("--check",action="store_true",help="Проверить архив без установки")
    mode.add_argument("--stage",type=Path,help="Распаковать проверенную копию в новый каталог")
    mode.add_argument("--install",action="store_true",help="Новая установка на отдельном сервере Linux")
    mode.add_argument("--resume",action="store_true",help="Повторить загрузку после сетевого сбоя до создания базы")
    args=cli.parse_args()
    os.umask(0o022)
    hashes=release(SOURCE)
    print("Контрольные суммы совпали. Файлов —",len(hashes),flush=True)
    if args.stage:
        if present(args.stage):
            refuse("Выберите новый каталог.")
        stage(SOURCE,args.stage,hashes)
    elif args.install or args.resume:
        install(hashes,args.resume)
    else:
        print("Отсутствующие программы —",", ".join(missing()) or "нет")
        print("Запущен systemd —","да" if Path("/run/systemd/system").is_dir() else "нет")
        print("Проверка завершена. Система не изменена.")


if __name__=="__main__":
    main()
