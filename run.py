"""Single-process personal Mango server."""

import os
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

    from app import app

    server = uvicorn.Server(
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
    if guard is not None:
        app.state.cloud_backup = guard.status
        guard.start()
    try:
        server.run()
    finally:
        if guard is not None:
            guard.close()
