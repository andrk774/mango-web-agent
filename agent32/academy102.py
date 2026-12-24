"""Optional Linux backend for the five compiled/server-side Academy languages."""

import asyncio
import os
from pathlib import Path
import time
from typing import Literal
import psutil
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, StrictInt, model_validator

ROOT = Path(__file__).resolve().parent
SDK = Path(os.environ.get("MANGO_SDK", "/workspace/.mango-cloud/tools"))
KIT = ROOT / "work/academy-tools"
router = APIRouter(prefix="/agent/api/academy")
gate = asyncio.Lock()


class Exercise(BaseModel):
    lang: Literal["cpp", "cs", "go", "java", "php"]
    source: str = Field(min_length=1, max_length=16000)
    cases: list[list[StrictInt]] = Field(min_length=1, max_length=6)
    triple: bool

    @model_validator(mode="after")
    def check(self):
        if any(
            len(row) > 64
            or (self.triple and len(row) != 3)
            or any(abs(n) > 1000000 for n in row)
            for row in self.cases
        ):
            raise ValueError("Некорректные аргументы")
        return self

    def program(self):
        begin, array, emit, end = {
            "cpp": (
                "#include <algorithm>\n#include <iostream>\n#include <vector>\n#include <map>\n#include <unordered_map>\nusing namespace std;\n@\nint main(){",
                "vector<int>{#}",
                'cout << solve(#) << "\\n";',
                "}",
            ),
            "cs": (
                "using System;\nusing System.Linq;\nusing System.Collections.Generic;\nclass MainClass {\n@\nstatic void Main(){",
                "new int[]{#}",
                "Console.WriteLine(solve(#));",
                "}}",
            ),
            "java": (
                "import java.util.*;\nclass Main {\n@\npublic static void main(String[] args){",
                "new int[]{#}",
                "System.out.println(solve(#));",
                "}}",
            ),
            "go": (
                'package main\nimport "fmt"\n@\nfunc main(){',
                "[]int{#}",
                "fmt.Println(solve(#))",
                "}",
            ),
            "php": ("<?php\n@\n", "[#]", 'echo solve(#), "\\n";', ""),
        }[self.lang]
        args = [(",".join(map(str, row))) for row in self.cases]
        calls = [
            emit.replace("#", arg if self.triple else array.replace("#", arg))
            for arg in args
        ]
        return "\n".join([begin.replace("@", self.source), *calls, end]).encode()


def sandbox(lang):
    cmd = [
        "/usr/bin/bwrap",
        "--unshare-all",
        "--unshare-user",
        "--disable-userns",
        "--die-with-parent",
        "--new-session",
        "--cap-drop",
        "ALL",
        "--clearenv",
        "--dev",
        "/dev",
        "--proc",
        "/proc",
        "--size",
        str(224 << 20),
        "--tmpfs",
        "/tmp",
        "--chdir",
        "/tmp",
        "--symlink",
        "usr/lib",
        "/lib",
        "--symlink",
        "usr/lib64",
        "/lib64",
        "--symlink",
        "usr/bin",
        "/bin",
        "--ro-bind",
        str(ROOT / "academy/guard.py"),
        "/guard.py",
    ]
    for name in ("bin", "lib", "lib64", "libexec", "include", "share"):
        cmd += ["--ro-bind", "/usr/" + name, "/usr/" + name]
    env = dict(PATH="/usr/bin:/bin", HOME="/tmp", LANG="C.UTF-8")
    if lang in ("cs", "php"):
        cmd += ["--ro-bind", str(KIT), "/kit"]
        env.update(
            LD_LIBRARY_PATH="/kit/usr/lib/x86_64-linux-gnu",
            MONO_PATH="/kit/usr/lib/mono/4.5",
            MONO_CFG_DIR="/kit/etc",
        )
    if lang == "go":
        cmd += ["--ro-bind", str(SDK / "go"), "/go"]
        env.update(
            GOROOT="/go",
            GOCACHE="/tmp/cache",
            GO111MODULE="off",
            GOMAXPROCS="2",
            GOMEMLIMIT="160MiB",
            CGO_ENABLED="0",
            GOTOOLCHAIN="local",
            GOPROXY="off",
        )
    if lang == "java":
        cmd += ["--ro-bind", str(SDK / "jdk21"), "/jdk"]
    for key, value in env.items():
        cmd += ["--setenv", key, value]
    return cmd + ["--", "/usr/bin/python3", "-ISB", "/guard.py", lang]


async def evaluate(ex, request=None):
    if gate.locked():
        raise HTTPException(429, "Среда занята. Повторите через несколько секунд.")
    async with gate:
        start = time.monotonic()
        try:
            p = await asyncio.create_subprocess_exec(
                *sandbox(ex.lang),
                stdin=-1,
                stdout=-1,
                stderr=-2,
                limit=16384,
                env={"PATH": "/usr/bin:/bin"},
            )
        except OSError:
            raise HTTPException(503, "Изолированная среда недоступна.")

        async def collect():
            p.stdin.write(ex.program())
            p.stdin.close()
            out = bytearray()
            while chunk := await p.stdout.read(4096):
                out.extend(chunk)
                if len(out) > 16384:
                    raise HTTPException(400, "Превышен лимит вывода 16 КиБ.")
            return (await p.wait(), out.decode(errors="replace").strip())

        task = asyncio.create_task(collect())
        peak = 0
        try:
            while not task.done():
                await asyncio.wait([task], timeout=0.08)
                if time.monotonic() - start > (35 if ex.lang == "go" else 14):
                    raise HTTPException(
                        400, "Превышено время компиляции или выполнения."
                    )
                if request and await request.is_disconnected():
                    raise HTTPException(499, "Проверка отменена.")
                try:
                    peak = max(
                        peak,
                        sum(
                            c.memory_info().rss
                            for c in psutil.Process(p.pid).children(recursive=True)
                        ),
                    )
                    if peak > 640 << 20:
                        raise HTTPException(400, "Превышен лимит памяти.")
                except psutil.Error:
                    pass
            code, out = task.result()
        finally:
            if p.returncode is None:
                try:
                    p.kill()
                except ProcessLookupError:
                    pass
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
            while await p.stdout.read(8192):
                pass
            await p.wait()
        if code or len(out.splitlines()) != len(ex.cases):
            if out.startswith("bwrap:"):
                raise HTTPException(
                    503, "Среда недоступна. Проверьте изоляцию и установку языка."
                )
            raise HTTPException(
                400,
                out[:1200]
                or "Нет результата. Проверьте тип, лимиты и возврат значения solve.",
            )
        return dict(
            values=out.splitlines(),
            ms=round((time.monotonic() - start) * 1000),
            memory=peak,
        )


@router.post("/run")
async def practice(ex: Exercise, request: Request):
    return await evaluate(ex, request)
