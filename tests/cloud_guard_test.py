"""Test Mango's startup and backups without opening the user's store."""

import sqlite3
import os
import shutil
import ssl
import subprocess
import sys
import tempfile
import time
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cloud_guard import CloudGuard, InvalidDatabase, KEEP, digest


class PreviewNetworkTests(unittest.TestCase):
    def test_opt_in_only_and_respect_inherited_settings(self):
        from run import configure_preview_network
        root=Path(self.enterContext(tempfile.TemporaryDirectory()))
        env={"MANGO_CLOUD_BACKUP":"1"}
        configure_preview_network(env, root)
        self.assertEqual(env,{"MANGO_CLOUD_BACKUP":"1"})
        (root/"work").mkdir()
        (root/"work"/"codex-http-proxy.enabled").touch()
        for custom in [{},dict(env,HTTPS_PROXY="http://existing.test:8080"),
                       dict(env,all_proxy="http://existing.test:8080")]:
            original=custom.copy()
            configure_preview_network(custom, root)
            self.assertEqual(custom,original)
        configure_preview_network(env, root)
        for name in ("http_proxy","HTTP_PROXY","https_proxy","HTTPS_PROXY"):
            self.assertEqual(env[name],"http://proxy:8080")
        self.assertIn("127.0.0.1",env["no_proxy"])
        self.assertEqual(env["no_proxy"],env["NO_PROXY"])


    @unittest.skipUnless(shutil.which("certutil") and Path("/usr/local/share/ca-certificates/environment-proxy-ca.crt").exists(), "requires managed Cloud CA")
    def test_chromium_trust_is_private_and_system_verified(self):
        import cloud_guard
        home=os.getenv("HOME")
        root=Path(self.enterContext(tempfile.TemporaryDirectory()))
        (root/"work").mkdir()
        with patch.object(cloud_guard,"_chromium_home",None):
            self.assertIsNone(cloud_guard.chromium_env())
            with patch("ssl.create_default_context") as ctx:
                ctx.return_value.get_ca_certs.return_value=[]
                with self.assertLogs("uvicorn.error",level="WARNING"):
                    cloud_guard.prepare_chromium(root)
                self.assertIsNone(cloud_guard.chromium_env())
            cloud_guard.prepare_chromium(root)
            try:
                isolated=Path(cloud_guard.chromium_env()["HOME"])
                self.assertTrue(isolated.is_relative_to(root/"work"))
                self.assertEqual(os.getenv("HOME"),home)
                db=isolated/".pki"/"nssdb"
                result=subprocess.check_output(["certutil","-L","-d","sql:"+str(db),"-n","Cloud HTTPS","-a"],text=True)
                self.assertIn(ssl.PEM_cert_to_DER_cert(result),ssl.create_default_context().get_ca_certs(binary_form=True))
            finally:
                if cloud_guard._chromium_home:
                    cloud_guard._chromium_home.cleanup()


class CloudBackupTests(unittest.TestCase):
    def setUp(self):
        tmp = self.enterContext(tempfile.TemporaryDirectory())
        self.path = Path(tmp) / "mango.sqlite"
        self.conn = self.enterContext(closing(sqlite3.connect(self.path)))
        self.conn.executescript("""
            PRAGMA journal_mode=WAL;
            PRAGMA wal_autocheckpoint=0;
            CREATE TABLE items(kind TEXT,id TEXT PRIMARY KEY,updated INTEGER,body TEXT,result TEXT);
            CREATE TABLE files(id TEXT PRIMARY KEY,raw BLOB NOT NULL);
            CREATE TABLE captures(job TEXT,step INTEGER,meta TEXT,image BLOB,html TEXT,PRIMARY KEY(job,step));
            INSERT INTO files VALUES ('f', x'112233');
            INSERT INTO captures VALUES ('j',1,'{}',x'66','ok');
            INSERT INTO items VALUES ('shelf','one',1,'first','ok');
        """)
        self.guard = CloudGuard(self.path, interval=0.05)

    def change(self, body):
        with self.conn:
            self.conn.execute("UPDATE items SET body=?", (body,))

    def read(self, file):
        with closing(sqlite3.connect(file.as_uri() + "?mode=ro", uri=True)) as db:
            self.assertEqual(db.execute("PRAGMA quick_check").fetchone(), ("ok",))
            self.assertEqual(
                db.execute("SELECT raw FROM files").fetchone(), (b"\x11\x22\x33",)
            )
            self.assertEqual(
                db.execute("SELECT image FROM captures").fetchone(), (b"f",)
            )
            return db.execute("SELECT body FROM items").fetchone()[0]

    def test_wal_restore_missing_database(self):
        self.change("из WAL")
        self.conn.execute("UPDATE items SET body='uncommitted'")
        self.guard.prepare()
        self.conn.rollback()
        self.conn.close()
        self.path.rename(self.path.with_suffix(".missing"))
        guard = CloudGuard(self.path)
        guard.prepare()
        self.assertTrue(guard.status["restored"])
        self.assertEqual(self.read(self.path), "из WAL")
        self.assertEqual(self.path.stat().st_mode & 0o777, 0o600)
        self.assertFalse(guard.status["error"])

    def test_abrupt_exit_keeps_committed_data_newer_than_the_backup(self):
        self.guard.prepare()
        self.conn.close()
        # Exit the isolated writer without a connection close or checkpoint.
        script = """
import sqlite3, sys, os
conn=sqlite3.connect(sys.argv[1])
conn.execute("PRAGMA wal_autocheckpoint=0")
conn.execute("UPDATE items SET body='committed'")
conn.commit()
conn.execute("UPDATE items SET body='unfinished'")
os._exit(0)
"""
        subprocess.run(
            [sys.executable, "-c", script, str(self.path)], check=True, timeout=10
        )
        self.assertTrue(Path(str(self.path) + "-wal").stat().st_size)
        restarted = CloudGuard(self.path)
        restarted.prepare()
        self.assertFalse(restarted.status["restored"])
        self.assertEqual(self.read(self.path), "committed")
        self.assertEqual(self.read(restarted._snapshots()[0]), "committed")

    def test_rotation_and_deduplication(self):
        self.guard.prepare()
        self.guard.snapshot()
        self.assertEqual(len(self.guard._snapshots()), 1)
        for i in range(6):
            self.change(str(i))
            self.guard.snapshot()
        snapshots = self.guard._snapshots()
        self.assertEqual(len(snapshots), KEEP)
        self.assertEqual([self.read(p) for p in snapshots], ["5", "4", "3"])
        for p in snapshots:
            self.assertTrue(p.stem.endswith("-" + digest(p)))
            self.assertEqual(p.stat().st_mode & 0o777, 0o600)

    def test_damaged_copy_is_skipped_and_original_preserved(self):
        self.guard.prepare()
        self.change("second")
        self.guard.snapshot()
        self.conn.close()
        self.guard._snapshots()[0].write_bytes(b"lost")
        self.path.write_bytes(b"bad db")
        with self.assertLogs("uvicorn.error", level="WARNING"):
            self.guard.prepare()
        self.assertEqual(self.read(self.path), "first")
        saved = list(self.guard.folder.glob("preserved-*/mango.sqlite"))
        self.assertEqual(len(saved), 1)
        self.assertEqual(saved[0].read_bytes(), b"bad db")

    def test_no_usable_backup_prevents_blank_initialization(self):
        self.conn.close()
        self.path.unlink()
        with self.assertRaises(InvalidDatabase):
            self.guard.prepare()
        self.assertFalse(self.path.exists())
        self.path.touch()
        with self.assertRaises(InvalidDatabase):
            self.guard.prepare()
        self.assertEqual(self.path.stat().st_size, 0)

    def test_failed_integrity_read_is_not_corruption(self):
        self.guard.prepare()
        self.change("more recent")
        with patch(
            "cloud_guard.check", side_effect=sqlite3.OperationalError("database locked")
        ):
            with self.assertRaises(sqlite3.OperationalError):
                self.guard.prepare()
        self.assertEqual(self.read(self.path), "more recent")
        self.assertFalse(self.guard.status["restored"])

    def test_disk_pressure_retains_existing_backup_then_retries(self):
        self.guard.prepare()
        self.change("new")
        with (
            patch("cloud_guard.shutil.disk_usage") as usage,
            self.assertLogs("uvicorn.error", level="ERROR"),
        ):
            usage.return_value.free = 0
            self.guard._attempt()
        self.assertTrue(self.guard.status["error"])
        self.assertEqual(self.read(self.guard._snapshots()[0]), "first")
        self.guard._attempt()
        self.assertFalse(self.guard.status["error"])
        self.assertEqual(self.read(self.guard._snapshots()[0]), "new")

    def test_periodic_and_shutdown_snapshot(self):
        self.guard.prepare()
        self.guard.start()
        try:
            self.change("periodic")
            deadline = time.monotonic() + 5
            while len(self.guard._snapshots()) == 1 and time.monotonic() < deadline:
                time.sleep(0.025)
            self.assertEqual(self.read(self.guard._snapshots()[0]), "periodic")
            self.change("final")
        finally:
            self.guard.close()
        self.assertFalse(self.guard.thread.is_alive())
        self.assertEqual(self.read(self.guard._snapshots()[0]), "final")


if __name__ == "__main__":
    unittest.main()
