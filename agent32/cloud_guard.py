"""Private SQLite snapshots for an existing Mango Cloud installation.

The SQLite backup API includes committed WAL frames. Chromium storage is
separate and is never read by this module. Only the API process owns writes.
"""

from contextlib import closing
from hashlib import file_digest
import logging
import os
from pathlib import Path
import shutil
import sqlite3
import ssl
import subprocess
import tempfile
import threading
import time

log = logging.getLogger("uvicorn.error")
RESERVE = 192 * 1024**2
KEEP = 3


_chromium_home = None


def prepare_chromium(root):
    """Give preview Chromium a writable NSS database without touching user profiles."""
    global _chromium_home
    if _chromium_home is not None:
        return
    home = None
    try:
        pem = Path("/usr/local/share/ca-certificates/environment-proxy-ca.crt").read_text("ascii")
        trusted = ssl.create_default_context(cafile="/etc/ssl/certs/ca-certificates.crt")
        if ssl.PEM_cert_to_DER_cert(pem) not in trusted.get_ca_certs(binary_form=True):
            raise ValueError("Missing system trust")
        home = tempfile.TemporaryDirectory(dir=root / "work", prefix="chromium-ca-")
        db = Path(home.name) / ".pki" / "nssdb"
        db.mkdir(mode=0o700, parents=True)
        cmd = ["certutil", "-d", "sql:" + str(db)]
        # Import the exact system-verified certificate, never one from the network.
        for args, data in [(["-N", "--empty-password"], b""),
                           (["-A", "-a", "-n", "Cloud HTTPS", "-t", "C,,"], pem.encode("ascii"))]:
            subprocess.run(cmd + args, input=data, capture_output=True, check=True, timeout=5)
        _chromium_home = home
    except (OSError, ValueError, subprocess.SubprocessError):
        if home is not None:
            home.cleanup()
        log.warning("Cloud HTTPS trust unavailable. Keeping Chromium defaults.")


def chromium_env():
    if _chromium_home is None:
        return None
    return {**os.environ, "HOME": _chromium_home.name}


class InvalidDatabase(Exception):
    pass


def digest(path):
    with path.open("rb") as f:
        return file_digest(f, "sha256").hexdigest()


def sync(path):
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def check(path, *, archive=False):
    if not path.is_file() or path.is_symlink():
        raise OSError("Expected a regular Mango database")
    suffix = "?mode=ro&immutable=1" if archive else "?mode=ro"
    try:
        with closing(
            sqlite3.connect(path.as_uri() + suffix, uri=True, timeout=8)
        ) as conn:
            if conn.execute("PRAGMA quick_check(1)").fetchone() != ("ok",):
                raise InvalidDatabase
            for table, required in (
                ("items", {"id", "kind", "body", "result", "updated"}),
                ("files", {"id", "raw"}),
                ("captures", {"job", "step", "meta", "image", "html"}),
            ):
                fields = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
                if not required.issubset(fields):
                    raise InvalidDatabase
    except sqlite3.DatabaseError as exc:
        # A lock, quota or I/O error is not evidence of a bad database.
        if getattr(exc, "sqlite_errorcode", 0) & 255 in (
            sqlite3.SQLITE_CORRUPT,
            sqlite3.SQLITE_NOTADB,
        ):
            raise InvalidDatabase from exc
        raise


class CloudGuard:
    def __init__(self, path, interval=60):
        self.db = Path(path).absolute()
        self.folder = self.db.parent / "cloud-backups"
        self.interval = interval
        self.closing = threading.Event()
        self.thread = threading.Thread(
            target=self._loop, name="mango-backup", daemon=True
        )
        self.last = None
        self.status = dict(saved=0, restored=False, error=False)

    def _snapshots(self):
        return sorted(
            (
                p
                for p in self.folder.glob("mango-*-*.sqlite")
                if p.is_file() and not p.is_symlink()
            ),
            reverse=True,
        )

    def _recover(self):
        for backup in self._snapshots():
            if digest(backup) != backup.stem.split("-")[-1]:
                continue
            try:
                check(backup, archive=True)
            except InvalidDatabase:
                continue
            # Verify a staged copy before touching a failed installation. Keep
            # the old main file and any journals together for manual recovery.
            with tempfile.TemporaryDirectory(dir=self.folder) as folder:
                staged = Path(folder) / "recovered.sqlite"
                shutil.copyfile(backup, staged)
                staged.chmod(0o600)
                sync(staged)
                if digest(staged) != backup.stem.split("-")[-1]:
                    raise InvalidDatabase
                broken = self.folder / f"preserved-{time.time_ns()}"
                for suffix in ("", "-wal", "-shm", "-journal"):
                    old = Path(str(self.db) + suffix)
                    if old.exists():
                        broken.mkdir(mode=0o700, exist_ok=True)
                        os.replace(old, broken / old.name)
                if broken.exists():
                    sync(broken)
                os.replace(staged, self.db)
                sync(self.db.parent)
            self.status.update(restored=True, saved=int(backup.stat().st_mtime))
            log.warning("Recovered Mango from a verified private SQLite snapshot")
            return
        raise InvalidDatabase(
            "No verified snapshot; refusing to create a blank database"
        )

    def prepare(self):
        # This option is only enabled for an already provisioned Cloud instance.
        self.folder.mkdir(mode=0o700, exist_ok=True)
        if self.folder.is_symlink() or self.db.is_symlink():
            raise OSError("Invalid Cloud data path")
        self.folder.chmod(0o700)
        try:
            if not self.db.exists():
                raise InvalidDatabase
            check(self.db)
        except InvalidDatabase:
            self._recover()
        self._attempt()

    def _signature(self):
        values = []
        for path in (self.db, Path(str(self.db) + "-wal")):
            try:
                stat = path.stat()
            except FileNotFoundError:
                values.append(None)
            else:
                values.append((stat.st_ino, stat.st_size, stat.st_mtime_ns))
        return tuple(values)

    def snapshot(self):
        version = self._signature()
        if version == self.last:
            return
        with tempfile.TemporaryDirectory(dir=self.folder) as temp:
            dest = Path(temp) / "snapshot.sqlite"
            with closing(
                sqlite3.connect(self.db.as_uri() + "?mode=ro", uri=True, timeout=5)
            ) as src:
                size = (
                    src.execute("PRAGMA page_size").fetchone()[0]
                    * src.execute("PRAGMA page_count").fetchone()[0]
                )
                if shutil.disk_usage(self.folder).free < size + RESERVE:
                    raise OSError("Insufficient space for snapshot")
                deadline = time.monotonic() + 45

                def progress(*_):
                    if time.monotonic() > deadline:
                        raise TimeoutError("Backup busy")

                with closing(sqlite3.connect(dest)) as dst:
                    src.backup(dst, pages=256, progress=progress, sleep=0.1)
                    dst.execute("PRAGMA journal_mode=DELETE")
            dest.chmod(0o600)
            check(dest, archive=True)
            checksum = digest(dest)
            previous = self._snapshots()
            if (
                previous
                and previous[0].stem.endswith("-" + checksum)
                and digest(previous[0]) == checksum
            ):
                latest = previous[0]
            else:
                latest = self.folder / f"mango-{time.time_ns()}-{checksum}.sqlite"
                sync(dest)
                os.replace(dest, latest)
                sync(self.folder)
                # Prune only our own validated snapshot series, never originals.
                for old in previous[KEEP - 1 :]:
                    old.unlink()
            self.status.update(saved=int(latest.stat().st_mtime), error=False)
            self.last = version

    def _attempt(self):
        try:
            self.snapshot()
        except (OSError, sqlite3.DatabaseError, InvalidDatabase):
            self.status["error"] = True
            self.last = None
            log.exception("Automatic database backup failed; retaining previous copies")

    def _loop(self):
        while not self.closing.wait(self.interval):
            self._attempt()

    def start(self):
        self.thread.start()

    def close(self):
        self.closing.set()
        self.thread.join(timeout=3)
        if not self.thread.is_alive():
            self._attempt()
