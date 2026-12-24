"""Read-only Mango metrics and a structural map of Python source."""

import ast
import asyncio
import base64
import hashlib
import time
from functools import lru_cache
from pathlib import Path

import psutil

from mango_doctor import snapshot
from net import Problem

_lock = asyncio.Lock()
_cached = None
_expires = 0


async def system(ai):
    global _cached, _expires
    async with _lock:
        if not _cached or time.monotonic() >= _expires:
            _cached = await asyncio.to_thread(snapshot)
            _expires = time.monotonic() + 15
    process = psutil.Process()
    cpu = process.cpu_times()
    return dict(
        **_cached,
        mango=dict(
            engine="Ollama" if ai.ollama else "llama.cpp",
            model=ai.ollama or ai.choice,
            loaded=bool(ai.model) and not ai.ollama,
            gpu_layers=ai.gpu_layers,
            rss=process.memory_info().rss,
            threads=process.num_threads(),
            cpu_seconds=round(cpu.user + cpu.system, 2),
        ),
    )


@lru_cache(maxsize=1)
def offline_editor():
    html = (Path(__file__).parent / "public" / "desk6.html").read_text(encoding="utf-8")
    script = html.split("<script>", 1)[1].split("</script>", 1)[0]
    digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    policy = f"default-src 'none'; script-src 'sha256-{digest}'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"
    return html.replace(
        "__MANGO_POLICY__", policy
    ), policy + "; sandbox allow-scripts allow-downloads; frame-ancestors 'self'"


_FUNCTIONS = (ast.FunctionDef, ast.AsyncFunctionDef)
_SCOPES = (*_FUNCTIONS, ast.ClassDef)
_BRANCHES = (ast.If, ast.While, ast.For, ast.AsyncFor)
_LABELS = {
    ast.If: "Если",
    ast.For: "Цикл",
    ast.AsyncFor: "Асинхронный цикл",
    ast.While: "Пока",
    ast.Return: "Вернуть",
    ast.Raise: "Ошибка",
    ast.Break: "Выход из цикла",
    ast.Continue: "Следующая итерация",
    ast.Try: "Попытка",
    ast.Match: "Выбор",
    ast.With: "Контекст",
    ast.AsyncWith: "Контекст",
}


def source_map(source):
    if len(source.splitlines()) > 1800 or "\x00" in source:
        raise Problem("Нужен текст Python до 1800 строк.")
    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        raise Problem(
            f"Строка {exc.lineno or 1}, столбец {exc.offset or 1}. Проверьте синтаксис Python."
        ) from None
    except (ValueError, RecursionError, OverflowError):
        raise Problem("Слишком сложное выражение или некорректный текст.") from None
    scopes = []
    count = 0

    def walk(node, scope, block, depth):
        nonlocal count
        count += 1
        if count > 9000 or depth > 90 or len(scopes) > 120:
            raise Problem("Слишком большой фрагмент. Выберите одну часть файла.")
        if isinstance(node, (ast.Module, *_SCOPES)):
            if scope:
                block.append(
                    dict(
                        line=node.lineno,
                        label="Класс" if isinstance(node, ast.ClassDef) else "Функция",
                        target=len(scopes),
                    )
                )
            name = getattr(node, "name", "Модуль")
            path = (scope["name"] + "." if scope and scope["id"] else "") + name[:96]
            scope = dict(id=len(scopes), line=getattr(node, "lineno", 1), name=path, calls=[], flow=[])
            scopes.append(scope)
            block = scope["flow"]
            for child in node.body:
                walk(child, scope, block, depth + 1)
            return
        if isinstance(node, ast.Call):
            func = node.func
            if isinstance(func, (ast.Name, ast.Attribute)):
                name = func.id if isinstance(func, ast.Name) else "." + func.attr
                scope["calls"].append(dict(name=name[:96], line=node.lineno))
        if isinstance(node, ast.stmt):
            item = dict(line=node.lineno, label=_LABELS.get(type(node), "Шаг"))
            block.append(item)
            if isinstance(node, _BRANCHES):
                item.update(yes=[], no=[], loop=not isinstance(node, ast.If))
                for key, child in ast.iter_fields(node):
                    target = item["yes"] if key == "body" else item["no"] if key == "orelse" else block
                    for sub in child if isinstance(child, list) else [child]:
                        if isinstance(sub, ast.AST):
                            walk(sub, scope, target, depth + 1)
                return
            if hasattr(node, "body") and isinstance(node.body, list):
                block = item["body"] = []
        for child in ast.iter_child_nodes(node):
            walk(child, scope, block, depth + 1)

    walk(tree, None, [], 0)
    return dict(scopes=scopes, lines=len(source.splitlines()))
