"""Launch a fixed compiler then replace this process with the student's program.
Only invoked by academy102 inside a fresh, networkless user and PID namespace.
"""

import ctypes as c
import errno
import os
import resource
import subprocess
import sys


def restrict():
    lib = c.CDLL("libseccomp.so.2")
    lib.seccomp_init.restype = c.c_void_p
    ctx = c.c_void_p(lib.seccomp_init(0x7FFF0000))
    if not ctx:
        raise RuntimeError("seccomp")

    def deny(name, error=errno.EPERM, *args):
        nr = lib.seccomp_syscall_resolve_name(name.encode())
        if nr >= 0 and lib.seccomp_rule_add(ctx, 0x50000 | error, nr, len(args), *args):
            raise RuntimeError("rule")

    for name in (
        "fork",
        "vfork",
        "unshare",
        "setns",
        "ptrace",
        "mount",
        "bpf",
        "keyctl",
        "add_key",
        "request_key",
        "userfaultfd",
        "io_uring_setup",
        "process_vm_writev",
        "process_vm_readv",
        "perf_event_open",
    ):
        deny(name)
    deny("clone3", errno.ENOSYS)

    class Cmp(c.Structure):
        _fields_ = [
            ("arg", c.c_uint),
            ("op", c.c_uint),
            ("mask", c.c_uint64),
            ("value", c.c_uint64),
        ]

    # Only allow clone for new threads, never for subprocesses.
    deny("clone", errno.EPERM, Cmp(0, 7, 0x10000, 0))
    if lib.seccomp_load(ctx):
        raise RuntimeError("load")
    lib.seccomp_release(ctx)


def limit(k, n):
    resource.setrlimit(k, (n, n))


def main():
    if os.getcwd() != "/tmp" or os.environ.get("HOME") != "/tmp" or os.getpid() > 2:
        sys.exit(1)
    lang = sys.argv[1]
    jvm = "-Xms12m -Xmx96m -XX:ActiveProcessorCount=1 -XX:+UseSerialGC -XX:MaxMetaspaceSize=128m -XX:CompressedClassSpaceSize=48m -XX:ReservedCodeCacheSize=32m".split()
    mono = "/kit/usr/bin/mono-sgen"
    commands = {
        "cpp": (
            "main.cpp",
            ["g++", "-std=c++17", "-fmax-errors=3", "main.cpp"],
            ["./a.out"],
        ),
        "cs": (
            "Main.cs",
            [mono, "/kit/usr/lib/mono/4.5/mcs.exe", "-out:main.exe", "Main.cs"],
            [mono, "main.exe"],
        ),
        "go": (
            "main.go",
            ["/go/bin/go", "build", "-p", "2", "-o", "main", "main.go"],
            ["./main"],
        ),
        "java": (
            "Main.java",
            ["/jdk/bin/javac", *["-J" + x for x in jvm], "-proc:none", "Main.java"],
            ["/jdk/bin/java", *jvm, "Main"],
        ),
        "php": (
            "main.php",
            [],
            ["/kit/usr/bin/php8.4", "-n", "-d", "memory_limit=64M", "main.php"],
        ),
    }
    filename, compile_args, run_args = commands[lang]
    limit(resource.RLIMIT_CORE, 0)
    limit(resource.RLIMIT_FSIZE, 32 << 20)
    limit(resource.RLIMIT_NOFILE, 128)
    limit(resource.RLIMIT_CPU, 18)
    limit(resource.RLIMIT_NPROC, 96)
    limit(
        resource.RLIMIT_AS,
        (2048 if lang == "go" else 1200 if lang == "java" else 512) << 20,
    )
    with open(filename, "wb") as f:
        f.write(sys.stdin.buffer.read(96000))
    if (
        compile_args
        and subprocess.run(compile_args, stdin=subprocess.DEVNULL).returncode
    ):
        sys.exit(2)
    restrict()
    limit(resource.RLIMIT_CPU, 3)
    limit(resource.RLIMIT_FSIZE, 1 << 20)
    if lang not in ("go", "java"):
        limit(resource.RLIMIT_AS, 224 << 20)
    os.execv(run_args[0], run_args)


if __name__ == "__main__":
    main()
