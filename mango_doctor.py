"""Portable Mango system report. Python 3.10+, no installation or network required."""

import argparse
import json
import platform
import re
import shutil
import subprocess
import sys
from importlib import metadata
from pathlib import Path


def _output(*args, timeout=3):
    try:
        proc = subprocess.run(
            args,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            timeout=timeout,
            check=True,
            encoding="utf-8",
            errors="replace",
        )
        return proc.stdout[:16384]
    except (OSError, subprocess.SubprocessError):
        return ""


def _package(name):
    try:
        return metadata.version(name)
    except metadata.PackageNotFoundError:
        return None


def _version(text):
    match = re.search(r"\b[0-9]+\.[0-9]+(?:\.[0-9]+)?\b", text)
    return match[0] if match else None


def snapshot():
    """Allowlisted metrics only. No shell, device IDs, directory names or environment in output."""
    tools = {}
    for exe in ("nvcc", "cargo", "rustc"):
        tools[exe] = _version(_output(exe, "--version"))
    for pkg in ("torch", "llama-cpp-python"):
        tools[pkg] = _package(pkg)
    tools["llama-cli"] = bool(shutil.which("llama-cli"))
    # Separate optional probes so the service does not keep PyTorch loaded.
    probes = {}
    for key, pkg, code in [
        (
            "offload",
            "llama-cpp-python",
            "import llama_cpp as l; print(bool(l.llama_supports_gpu_offload()))",
        ),
        ("cuda", "torch", "import torch; print(bool(torch.cuda.is_available()))"),
    ]:
        result = _output(sys.executable, "-I", "-c", code, timeout=8).strip() if tools[pkg] else ""
        probes[key] = {"True": True, "False": False}.get(result)
    runtimes = []
    for line in _output("dotnet", "--list-runtimes").splitlines():
        match = re.match(r"^([\w.]+) (\d+\.\d+\.\d+) ", line)
        if match:
            runtimes.append(dict(name=match[1], version=match[2]))
    gpus = []
    text = _output(
        "nvidia-smi",
        "--query-gpu=name,driver_version,memory.used,memory.total,utilization.gpu",
        "--format=csv,noheader,nounits",
    )
    for row in text.splitlines():
        fields = [v.strip() for v in row.split(",")]
        if len(fields) == 5:
            used, total, util = [int(x) if x.isdecimal() else None for x in fields[2:]]
            gpus.append(dict(name=fields[0], driver=fields[1], used=used, total=total, util=util))
    return dict(
        schema="mango-device/1",
        os=platform.system(),
        arch=platform.machine(),
        python=platform.python_version(),
        tools=tools,
        probes=probes,
        runtimes=runtimes,
        gpus=gpus,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("-o", "--output", type=Path)
    args = parser.parse_args()
    data = json.dumps(snapshot(), indent=2)
    if args.output:
        with args.output.open("x", encoding="utf-8") as f:
            print(data, file=f)
    else:
        print(data)
