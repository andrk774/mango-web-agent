"""Portable Mango system report. Python 3.10+, no installation or network required."""

import argparse
import json
import os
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


def _serial_count():
    """Count serial port candidates without opening them or inferring a board type."""
    try:
        if sys.platform == "win32":
            import winreg
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DEVICEMAP\SERIALCOMM") as k:
                return winreg.QueryInfoKey(k)[1]
        if sys.platform.startswith("linux"):
            prefix = ("ttyUSB", "ttyACM")
        elif sys.platform == "darwin":
            prefix = ("cu.usb", "cu.SLAB", "cu.wch")
        else:
            return None
        return sum(p.name.startswith(prefix) for p in Path("/dev").iterdir())
    except FileNotFoundError:
        return 0
    except OSError:
        return None


def devices():
    """Opt-in local enumeration. Keep serial numbers and device metadata out of the report."""
    result = dict(serial_ports=_serial_count(), adb="missing")
    adb = shutil.which("adb")
    if not adb:
        return result
    env = {k: v for k, v in os.environ.items()
           if k.upper() not in {"ADB_SERVER_SOCKET", "ANDROID_ADB_SERVER_ADDRESS", "ANDROID_ADB_SERVER_PORT"}}
    try:
        output = subprocess.run(
            [adb, "-H", "127.0.0.1", "-P", "5037", "devices", "-l"],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            timeout=8, encoding="utf-8", errors="replace", check=True, env=env,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return dict(result, adb="error")
    _, header, lines = output.partition("List of devices attached")
    if not header:
        return dict(result, adb="error")
    counts = dict(usb=0, unconfirmed=0, emulator=0, unauthorized=0, offline=0, other=0)
    for line in lines.splitlines():
        parts = line.split()
        if len(parts) < 2:
            continue
        if parts[1] in ("unauthorized", "offline"):
            key = parts[1]
        elif parts[1] != "device":
            key = "other"
        elif parts[0].startswith("emulator-"):
            key = "emulator"
        elif any(field.startswith("usb:") for field in parts[2:]):
            key = "usb"
        else:
            key = "unconfirmed"
        counts[key] += 1
    return dict(result, adb="ok", android=counts)


def snapshot(*, include_devices=False):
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
    data = dict(
        schema="mango-device/1",
        os=platform.system(),
        arch=platform.machine(),
        python=platform.python_version(),
        tools=tools,
        probes=probes,
        runtimes=runtimes,
        gpus=gpus,
    )
    if include_devices:
        data["hardware"] = devices()
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("-o", "--output", type=Path)
    parser.add_argument("--devices", action="store_true",
                        help="Count serial ports and query local ADB (may start its daemon)")
    args = parser.parse_args()
    data = json.dumps(snapshot(include_devices=args.devices), indent=2)
    if args.output:
        with args.output.open("x", encoding="utf-8") as f:
            print(data, file=f)
    else:
        print(data)
