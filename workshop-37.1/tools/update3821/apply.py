"""Install 38.2.1 side by side with a verified Mango 38.2 installation."""
import hashlib
import importlib.util
import os
from pathlib import Path
import sys

MANIFEST_HASH = "@MANGO3821-MANIFEST@"
CORE_HASH = "f6e06a9cf6f832146256c1c35165e6b3ec0ef1d3110f8e470213cc4a544b0d7d"
BASE_HASH = "bdb2110211e2d9a13df07f3fb0b69433e79d6a7cf86c5bff5dcbaec7cb3c43bc"


def load_engine():
    """Pin the shared 38.2 installer and isolate its settings from earlier builders."""
    here = Path(__file__).resolve().parent
    core = (here / "engine.py" if len(MANIFEST_HASH) == 64 else here.parent / "update382/apply.py")
    if core.resolve(strict=True) != core or hashlib.sha256(core.read_bytes()).hexdigest() != CORE_HASH:
        raise ValueError("Проверьте целостность программы обновления.")
    spec = importlib.util.spec_from_file_location("mango3821_installer", core)
    engine = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(engine)
    engine.BASE, engine.VERSION = engine.VERSION, "38.2.1"
    engine.BASE_INDEX, engine.INDEX = engine.INDEX, "MANGO3821-SHA256.txt"
    engine.BASE_HASH = BASE_HASH
    engine.MANIFEST_HASH = MANIFEST_HASH
    engine.REQUIRED.update({engine.INDEX, "app/integrity3821.py",
                            "Start-Mango-38.2.1.cmd", "Start-Mango-38.2.1-Offline.cmd"})
    engine.REQUIRED.remove(engine.BASE_INDEX)
    return engine


engine = load_engine()


def main():
    if os.name == "nt":
        for stream in (sys.stdout, sys.stderr):
            if stream is not None:
                stream.reconfigure(encoding="utf-8", errors="backslashreplace")
    try:
        previous = sys.argv[1] if len(sys.argv) == 2 else os.environ.get("MANGO3821_PREVIOUS")
        if not previous:
            raise ValueError("Укажите папку Mango 38.2.")
        if len(MANIFEST_HASH) != 64:
            raise ValueError("Используйте собранный комплект обновления Mango 38.2.1.")
        if os.path.lexists(Path(previous) / "MANGO3811-SHA256.txt"):
            raise ValueError("Укажите отдельную папку Mango 38.2 без файлов других версий.")
        print("Проверяю файлы и собираю Mango 38.2.1 рядом с прежней версией…", flush=True)
        result = engine.install(previous, Path(__file__).parent)
        print(f"Готово. Откройте {result / 'Start-Mango-38.2.1-Offline.cmd'}")
        print("Сохраните старые папки. Путь к проекту указан в app/project373.txt.")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Установка остановлена. {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
