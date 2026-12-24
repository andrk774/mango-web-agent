"""Single-process personal Mango server."""

import asyncio
import http.client
import json
import os
import socket
from pathlib import Path
import uvicorn

def configure_preview_network(env, root):
    """Opt in on managed Codex hosts whose wake launcher clears proxy variables."""
    if env.get("MANGO_CLOUD_BACKUP") != "1" or not (root / "work" / "codex-http-proxy.enabled").is_file():
        return
    if any(name.lower() in ("http_proxy", "https_proxy", "all_proxy") for name in env):
        return
    # Match the managed Cloud HTTP transport for both Chromium and Python.
    # The marker has no contents. Never persist credentials or an environment dump.
    for name in ("http_proxy", "https_proxy", "HTTP_PROXY", "HTTPS_PROXY"):
        env[name] = "http://proxy:8080"
    if not any(name.lower() == "no_proxy" for name in env):
        env["NO_PROXY"] = env["no_proxy"] = "localhost,127.0.0.1,::1"
    return True


def api_ready(port):
    conn=http.client.HTTPConnection("127.0.0.1",port,timeout=3)
    try:
        conn.request("GET","/agent/api/ready",headers={"X-Mango":"1"})
        response=conn.getresponse()
        return response.status==200 and json.loads(response.read(256))=={"mango":True}
    except (OSError,ValueError,http.client.HTTPException):
        return False
    finally:
        conn.close()


class MangoServer(uvicorn.Server):
    announce_stop=None

    async def shutdown(self,sockets=None):
        # Uvicorn re-raises SIGTERM after shutdown, before serve() returns.
        if self.announce_stop is not None:
            self.announce_stop()
        await super().shutdown(sockets=sockets)


async def supervised(server,address,interval):
    # Never signal healthy on a timer alone. Both the event loop and the
    # local API must respond before systemd gets its first or next notification.
    if address.startswith("@"):
        address="\0"+address[1:]
    with socket.socket(socket.AF_UNIX,socket.SOCK_DGRAM) as channel:
        channel.setblocking(False)
        def send(message):
            try:
                channel.sendto(message,address)
                return True
            except OSError:
                return False
        async def heartbeat():
            ready=False
            while not server.should_exit:
                if server.started and await asyncio.to_thread(api_ready,server.config.port):
                    if server.should_exit:
                        break
                    if not ready:
                        ready=send(b"READY=1")
                    if ready:
                        if not interval:
                            return
                        send(b"WATCHDOG=1")
                await asyncio.sleep(interval if ready else .25)
        server.announce_stop=lambda:send(b"STOPPING=1")
        task=asyncio.create_task(heartbeat())
        try:
            await server.serve()
        finally:
            task.cancel()
            await asyncio.gather(task,return_exceptions=True)
            server.announce_stop=None


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    if configure_preview_network(os.environ, root):
        from cloud_guard import prepare_chromium
        prepare_chromium(root)
    os.umask(0o077)
    guard = None
    if os.getenv("MANGO_CLOUD_BACKUP") == "1":
        from cloud_guard import CloudGuard

        guard = CloudGuard(os.environ["MANGO_DB"])
        guard.prepare()

    # Keep systemd's control socket out of all child processes.
    address=os.environ.pop("NOTIFY_SOCKET","")
    usec=int(os.environ.pop("WATCHDOG_USEC","0"))
    owner=int(os.environ.pop("WATCHDOG_PID","0"))
    interval=usec/3_000_000 if usec>0 and owner in (0,os.getpid()) else 0

    from app import app

    server = MangoServer(
        uvicorn.Config(
            app,
            host="127.0.0.1",
            port=int(os.environ.get("MANGO_PORT", "3092")),
            workers=1,
            proxy_headers=False,
            access_log=False,
            log_level="warning",
            timeout_graceful_shutdown=15,
        )
    )
    # Long-lived responses should finish before lifespan teardown closes the tabs.
    app.state.stopping = lambda: server.should_exit
    app.state.poll_ready = lambda: api_ready(server.config.port)
    app.state.runtime_mode = "systemd" if address else (
        "cloud" if os.getenv("MANGO_CLOUD_BACKUP") == "1"
        and (root / "work" / "codex-http-proxy.enabled").is_file() else "manual"
    )
    if guard is not None:
        app.state.cloud_backup = guard.status
        guard.start()
    try:
        if address and hasattr(socket,"AF_UNIX"):
            asyncio.run(supervised(server,address,interval))
        else:
            server.run()
    finally:
        if guard is not None:
            guard.close()
