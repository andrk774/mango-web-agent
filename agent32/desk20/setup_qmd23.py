"""Opt-in QMD keyword search. Install a pinned lockfile in a private directory, no lifecycle scripts."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent


def main():
    node=shutil.which("node")
    npm=shutil.which("npm.cmd" if os.name=="nt" else "npm")
    if not node or not npm:
        raise ValueError("Нужен Node.js 24 LTS с npm.")
    if int(subprocess.check_output([node,"-p","process.versions.node.split('.')[0]"],text=True))<22:
        raise ValueError("Обновите Node.js до версии 24 LTS.")
    dest=(Path(os.environ["LOCALAPPDATA"]) if os.name=="nt" else Path.home()/".local/share")/"Mango"/"QMD-2.9.0"
    if dest.exists():
        print("Каталог уже существует. Существующие файлы сохранены.",dest)
        return
    dest.parent.mkdir(exist_ok=True,parents=True,mode=0o700)
    print("Установка локального поиска QMD 2.9.0 через npm. Содержимое заметок не передаётся.")
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        stage=Path(temp)/"setup"
        stage.mkdir()
        lock=HERE/"qmd23-lock.json"
        if not lock.exists():
            lock=HERE/"desk20/qmd23-lock.json"
        packages=json.loads(lock.read_text(encoding="utf8"))["packages"]
        if any(not (item.get("resolved","").startswith("https://registry.npmjs.org/") and item.get("integrity"))
               for name,item in packages.items() if name):
            raise ValueError("Неверный источник пакетов.")
        shutil.copyfile(lock,stage/"package-lock.json")
        (stage/"package.json").write_text(json.dumps({"private":True,**packages[""]}))
        subprocess.run([npm,"ci","--ignore-scripts","--omit=optional","--no-fund","--no-audit"],cwd=stage,check=True)
        entry=stage/"node_modules/@tobilu/qmd/dist/cli/qmd.js"
        subprocess.run([node,str(entry),"--version"],check=True,cwd=stage)
        stage.rename(dest)
    print("Готово. Снова откройте раздел инструментов для выбора QMD.")


if __name__=="__main__":
    try:
        main()
    except (OSError,ValueError,subprocess.SubprocessError) as e:
        raise SystemExit(str(e))
