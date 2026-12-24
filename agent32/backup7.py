"""Verify the exact generated ZIP by round-tripping it through an empty SQLite DB."""

import hashlib
from itertools import zip_longest as zip_rows
import io
import json
import sqlite3
import zipfile
from contextlib import closing

from net import Problem


def restore(archive, trial):
    index = json.loads(archive.read("inventory.json"))
    checks = index["sha256"]
    if set(archive.namelist()) != set(checks) | {"inventory.json"}:
        raise Problem("Состав архива не совпал с описью.")
    for path, checksum in checks.items():
        if hashlib.sha256(archive.read(path)).hexdigest() != checksum:
            raise Problem("Не совпала контрольная сумма файла.")
    trial.executescript("""
    CREATE TABLE items(kind TEXT,id TEXT PRIMARY KEY,updated INTEGER,body TEXT,result TEXT);
    CREATE TABLE files(id TEXT PRIMARY KEY,raw BLOB NOT NULL);
    CREATE TABLE captures(job TEXT,step INTEGER,meta TEXT,image BLOB,html TEXT,PRIMARY KEY(job,step));
    """)
    for kind, key, body in json.loads(archive.read("archive.json")):
        record = f"records/{key}.json"
        raw = archive.read(record).decode() if record in checks else None
        if raw is not None:
            json.loads(raw)
        trial.execute(
            "INSERT INTO items VALUES(?,?,?,?,?)", (kind, key, index["updated"][key], encode(body), raw)
        )
        if kind == "file":
            trial.execute(
                "INSERT INTO files VALUES(?,?)", (key, archive.read(f"files/{key}/" + body["name"]))
            )
    for job, step in index["steps"]:
        path = f"captures/{job}/{step}"
        trial.execute(
            "INSERT INTO captures VALUES(?,?,?,?,?)",
            (
                job,
                step,
                archive.read(path + ".json").decode(),
                archive.read(path + ".jpg"),
                archive.read(path + ".html.txt").decode(),
            ),
        )
    trial.commit()
    if trial.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise Problem("Ошибка проверки восстановленной базы.")


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def build(database, captures):
    buf = io.BytesIO()
    checks = {}
    steps, manifest, updated = [], [], {}
    with closing(sqlite3.connect(database)) as source, closing(sqlite3.connect("")) as trial:
        source.execute("BEGIN")
        total = source.execute("SELECT COUNT(*) FROM captures").fetchone()[0]
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=2) as z:

            def write(path, value):
                raw = value if isinstance(value, bytes) else value.encode()
                checks[path] = hashlib.sha256(raw).hexdigest()
                z.writestr(path, raw)

            for kind, key, when, body, result in source.execute(
                "SELECT kind,id,updated,body,result FROM items"
            ):
                info = json.loads(body)
                updated[key] = when
                manifest.append([kind, key, info])
                if result is not None:
                    write(f"records/{key}.json", result)
                if kind == "file":
                    raw = source.execute("SELECT raw FROM files WHERE id=?", (key,)).fetchone()
                    if not raw:
                        raise Problem("В библиотеке отсутствует содержимое файла.")
                    write(f"files/{key}/" + info["name"], raw[0])
            if captures:
                for job, step, meta, image, html in source.execute("SELECT * FROM captures"):
                    prefix = f"captures/{job}/{step}"
                    steps.append([job, step])
                    write(prefix + ".json", meta)
                    write(prefix + ".jpg", image)
                    write(prefix + ".html.txt", html)
            write("archive.json", encode(manifest))
            z.writestr(
                "inventory.json",
                encode(
                    dict(
                        version=2,
                        sha256=checks,
                        steps=steps,
                        updated=updated,
                        omittedSteps=total - len(steps),
                    )
                ),
            )
        with zipfile.ZipFile(buf) as archive:
            restore(archive, trial)
        orders = {"items": "id", "files": "id"}
        if captures:
            orders["captures"] = "job,step"
        for table, order in orders.items():
            query = f"SELECT * FROM {table} ORDER BY {order}"
            if any(a != b for a, b in zip_rows(source.execute(query), trial.execute(query))):
                raise Problem("Пробное восстановление не совпало с исходными данными.")
    return buf.getvalue()


def restore_file(source, destination):
    """Verify an owner-provided Mango backup, then publish a new private DB without overwriting."""
    import os
    from pathlib import Path
    import tempfile

    destination = Path(destination)
    if os.path.lexists(destination):
        raise FileExistsError(destination)
    with tempfile.TemporaryDirectory(dir=destination.parent) as folder:
        tmp = Path(folder) / "restored.sqlite"
        with zipfile.ZipFile(source) as archive, closing(sqlite3.connect(tmp)) as db:
            if len(set(archive.namelist())) != len(archive.namelist()):
                raise Problem("В архиве есть повторяющиеся файлы.")
            index = json.loads(archive.read("inventory.json"))
            if index.get("version") != 2 or "archive.json" not in index["sha256"]:
                raise Problem("Нужна резервная копия Mango версии 2.")
            restore(archive, db)
        tmp.chmod(0o600)
        os.link(tmp, destination)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Восстановить свой ZIP Mango в новый файл SQLite")
    parser.add_argument("source")
    parser.add_argument("destination")
    args = parser.parse_args()
    try:
        restore_file(args.source, args.destination)
    except FileExistsError:
        parser.error("Файл уже существует. Выберите новое имя.")
    except (Problem, OSError, KeyError, ValueError, TypeError, sqlite3.Error, zipfile.BadZipFile):
        parser.error("Не удалось проверить или восстановить архив. Исходные данные сохранены.")
    print("Новая база проверена и сохранена.")
