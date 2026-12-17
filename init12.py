"""Explicit provisioning for the standalone service. Never replace an existing store."""
import os
from pathlib import Path
import sys


def provision(folder):
    import app
    from cloud_guard import check
    if not folder.is_absolute() or folder.is_symlink():
        raise ValueError("Specify an absolute data directory, not a symlink")
    folder.mkdir(parents=True,exist_ok=True,mode=0o700)
    if any(folder.iterdir()):
        raise FileExistsError("Data directory is not empty. Use the existing database or restore a verified backup.")
    app.DB=folder/"mango.sqlite"
    with app.DB.open("xb"):
        pass
    app.init_db()
    try:
        app.atlas.init()
        app.ext.init()
    finally:
        app.db.close()
    check(app.DB)
    print("New Mango database ready.")


if __name__=="__main__":
    os.umask(0o077)
    if len(sys.argv)!=2:
        raise SystemExit("Usage: python init12.py /absolute/path/to/empty/data-directory")
    provision(Path(sys.argv[1]))
