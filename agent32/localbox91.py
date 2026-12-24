"""Optional, private, single-user CloudBox sidecar. No public listener or proxy endpoint."""

from pathlib import Path
import time, asyncio, hashlib, json, os, secrets, shutil, socket, subprocess, tempfile
from urllib.parse import quote
import aiohttp
from net import Problem

BASE = Path(__file__).resolve().parent
PG = Path(os.environ.get("MANGO_PG_BIN", "/workspace/.mango-cloud/tools/postgres/usr/lib/postgresql/17/bin"))
BIN = Path(os.environ.get("MANGO_BOX_BIN", "/workspace/.mango-cloud/tools/cloudbox"))


CLAM = Path(os.environ.get("MANGO_CLAM_ROOT", BASE / "work" / "clam91")).resolve()


def random_address():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return "127.0.0.1:" + str(s.getsockname()[1])


class LocalBox:
    def __init__(self, folder):
        self.folder = Path(folder).resolve()
        self.clam = None
        self.pg = None
        self.box = None
        self.lease = None
        self.url = None
        self.last_refresh = 0
        self.gate = asyncio.Lock()

    def selected(self):
        import app

        return (
            app.DB.resolve().parent == self.folder.parent
            and app.DB.name == "mango.sqlite"
            and (self.folder / "enabled").is_file()
            and not os.getenv("MANGO_CLOUDBOX_DAV")
            and not os.getenv("MANGO_ECOSYSTEM_DIR")
        )

    def online(self):
        return all(p and p.poll() is None for p in (self.pg, self.box, self.clam)) and bool(self.url)

    def _env(self):
        import pwd

        return dict(
            PATH="/usr/bin:/bin",
            LANG="C.UTF-8",
            HOME=str(self.folder),
            USER=pwd.getpwuid(os.getuid()).pw_name,
            TMPDIR=str(self.folder),
        )

    def _launch(self, *args, env):
        return subprocess.Popen(
            args,
            cwd=self.folder,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            env=env,
            umask=0o077,
        )

    @staticmethod
    def _terminate(p, fast=False):
        import signal

        if p and p.poll() is None:
            p.send_signal(signal.SIGINT if fast else signal.SIGTERM)
            try:
                p.wait(12)
            except subprocess.TimeoutExpired:
                p.terminate()
                p.wait(12)

    def shutdown(self):
        self.url = None
        self._terminate(self.box)
        self._terminate(self.pg, True)
        self._terminate(self.clam)
        self.clam = None
        self.pg = None
        self.box = None
        if self.lease:
            self.lease.close()
        self.lease = None

    def _prepare(self):
        import fcntl

        root = self.folder
        root.mkdir(parents=True, exist_ok=True, mode=0o700)
        if root.stat().st_uid != os.getuid() or root.stat().st_mode & 0o077:
            raise Problem("Для хранилища нужна закрытая папка владельца.")
        self.lease = (root / "running.lock").open("a+b")
        fcntl.flock(self.lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
        env = self._env()
        if not (root / "db/PG_VERSION").is_file():
            if shutil.disk_usage(root).free < 450 * 1024**2:
                raise Problem("Недостаточно места для CloudBox.")
            with tempfile.TemporaryDirectory(dir=root) as temp:
                fresh = Path(temp) / "db"
                subprocess.run(
                    [
                        PG / "initdb",
                        "-D",
                        fresh,
                        "--encoding=UTF8",
                        "--locale=C",
                        "--auth-local=peer",
                        "--auth-host=reject",
                        "--no-instructions",
                    ],
                    check=True,
                    env=env,
                    timeout=50,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                fresh.rename(root / "db")
        cfg = root / "private.json"
        if not cfg.exists():
            with os.fdopen(os.open(cfg, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
                json.dump(
                    dict(
                        secret=secrets.token_hex(32),
                        password=secrets.token_urlsafe(32),
                        identity=secrets.token_hex(16),
                    ),
                    file,
                )
        self.cfg = json.loads(cfg.read_text())
        self.pg = self._launch(
            PG / "postgres",
            "-D",
            root / "db",
            "-k",
            root,
            "-c",
            "listen_addresses=",
            "-c",
            "shared_buffers=16MB",
            "-c",
            "max_connections=35",
            "-c",
            "max_wal_size=128MB",
            "-c",
            "min_wal_size=32MB",
            env=env,
        )

    def _scan_start(self, address):
        env = self._env()
        env.update(LD_LIBRARY_PATH=str(CLAM / "lib/usr/lib/x86_64-linux-gnu"))
        db = CLAM / "db"
        if not db.is_dir():
            raise Problem("Установите базы ClamAV.")
        if self._age() > 86400:
            f = self.folder / "fresh.conf"
            f.write_text(
                f"DatabaseDirectory {db}\nDatabaseMirror database.clamav.net\nConnectTimeout 8\nReceiveTimeout 18\nMaxAttempts 1\n"
            )
            try:
                subprocess.run(
                    [CLAM / "lib/usr/bin/freshclam", "--config-file=" + str(f)],
                    cwd=self.folder,
                    env=env,
                    timeout=35,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            except (OSError, subprocess.TimeoutExpired):
                pass
        if self._age() > 7 * 86400:
            raise Problem("Обновите базы ClamAV перед записью.")
        f = self.folder / "clamd.conf"
        f.write_text(f"""Foreground yes
DatabaseDirectory {db}
TCPAddr 127.0.0.1
TCPSocket {address.split(":")[1]}
TemporaryDirectory {self.folder}
AlertEncrypted yes
AlertExceedsMax yes
MaxThreads 3
StreamMaxLength 16M
MaxFileSize 16M
MaxScanSize 64M
""")
        self.clam = self._launch(CLAM / "lib/usr/sbin/clamd", "--config-file=" + str(f), env=env)

    @staticmethod
    def _age():
        return time.time() - max((p.stat().st_mtime for p in (CLAM / "db").glob("daily.c?d")), default=0)

    async def _start(self):
        root = self.folder
        await asyncio.to_thread(self._prepare)
        for _ in range(150):
            if self.pg.poll() is not None:
                raise Problem("Локальная БД CloudBox не запустилась.")
            if (root / ".s.PGSQL.5432").exists():
                break
            await asyncio.sleep(0.1)
        else:
            raise Problem("Локальная БД CloudBox не готова.")
        scanner = random_address()
        await asyncio.to_thread(self._scan_start, scanner)
        limit = time.monotonic() + 75
        while time.monotonic() < limit:
            if self.clam.poll() is not None:
                raise Problem("ClamAV не запустился.")
            try:
                reader, writer = await asyncio.open_connection("127.0.0.1", int(scanner.split(":")[1]))
                try:
                    writer.write(b"nPING\n")
                    if (await asyncio.wait_for(reader.readline(), 3)).strip() == b"PONG":
                        break
                finally:
                    writer.close()
                    await writer.wait_closed()
            except (OSError, asyncio.TimeoutError):
                pass
            await asyncio.sleep(0.1)
        else:
            raise Problem("ClamAV не готов.")
        address = random_address()
        url = "http://" + address
        env = self._env()
        env.update(
            MANGO_ANTIVIRUS_ADDR=scanner,
            CB_LISTEN=address,
            CB_PUBLIC_URL=url,
            CB_AUTH_MODE="standalone",
            CB_DEFAULT_QUOTA_MB="150",
            CB_SECRET=self.cfg["secret"],
            CB_DATA_DIR=str(root / "files"),
            CB_STORAGE="local",
            CB_DATABASE_URL="postgres://"
            + quote(env["USER"])
            + "@/postgres?host="
            + quote(str(root), safe="")
            + "&sslmode=disable",
        )
        marker = root / "provisioned"
        async with aiohttp.ClientSession(trust_env=False, timeout=aiohttp.ClientTimeout(total=6)) as client:
            for setup in [True, False] if not marker.exists() else [False]:
                self.box = self._launch(
                    BIN, env=dict(env, CB_ALLOW_REGISTRATION="true" if setup else "false")
                )
                for _ in range(200):
                    if self.box.poll() is not None:
                        raise Problem("Сервер CloudBox не запустился.")
                    try:
                        async with client.get(url + "/healthz", allow_redirects=False) as r:
                            if r.status == 200:
                                break
                    except (aiohttp.ClientError, OSError):
                        pass
                    await asyncio.sleep(0.1)
                else:
                    raise Problem("Сервер CloudBox не готов.")
                if setup:
                    async with client.post(
                        url + "/api/auth/register",
                        json={"username": "mangoagent", "password": self.cfg["password"]},
                        headers={"Origin": url},
                        allow_redirects=False,
                    ) as r:
                        if r.status not in (200, 201, 409):
                            raise Problem("CloudBox не создал локального пользователя.")
                    await asyncio.to_thread(self._terminate, self.box)
                else:
                    async with client.request(
                        "PROPFIND",
                        url + "/dav/",
                        headers={**self._headers(), "Depth": "0"},
                        allow_redirects=False,
                    ) as r:
                        if r.status != 207:
                            raise Problem("Не удалось подтвердить работу WebDAV.")
                    marker.touch(mode=0o600)
                    self.url = url

    def _headers(self):
        return {"Authorization": aiohttp.encode_basic_auth("mangoagent", self.cfg["password"])}

    async def start(self):
        async with self.gate:
            if self.online() and self._age() <= 7 * 86400 and time.monotonic() - self.last_refresh < 86400:
                return
            await asyncio.to_thread(self.shutdown)
            try:
                await self._start()
                self.last_refresh = time.monotonic()
            except BaseException:
                await asyncio.to_thread(self.shutdown)
                raise

    async def transfer(self, name, data=None):
        if not name or name in (".", "..") or "/" in name or "\\" in name:
            raise Problem("Проверьте имя файла.")
        await self.start()
        async with self.gate:
            if not self.online():
                raise Problem("CloudBox остановлен.")
            url = self.url + "/dav/" + quote(name, safe="")
            async with aiohttp.ClientSession(
                headers=self._headers(), trust_env=False, timeout=aiohttp.ClientTimeout(total=20)
            ) as client:
                if data is not None:
                    if shutil.disk_usage(self.folder).free < 256 * 1024**2:
                        raise Problem("Недостаточно места для копии.")
                    async with client.head(url, allow_redirects=False) as r:
                        if r.status == 200:
                            raise Problem("В CloudBox уже есть такая копия.")
                        if r.status != 404:
                            raise Problem("CloudBox не подтвердил доступ.")
                    async with client.put(
                        url, data=data, headers={"If-None-Match": "*"}, allow_redirects=False
                    ) as r:
                        if r.status != 201:
                            raise Problem("Не удалось создать копию в CloudBox. HTTP " + str(r.status))
                async with client.get(url, allow_redirects=False) as r:
                    if r.status != 200:
                        raise Problem("Файл не найден в CloudBox.")
                    buffer = bytearray()
                    async for chunk in r.content.iter_chunked(65536):
                        buffer.extend(chunk)
                        if len(buffer) > 12 * 1024**2:
                            raise Problem("Превышен лимит файла.")
                if data is None:
                    return bytes(buffer)
                if hashlib.sha256(data).digest() != hashlib.sha256(buffer).digest():
                    raise Problem("Копия не прошла проверку.")
                return {"created": True}


box = LocalBox(BASE / "data" / "box91")
