"""Start the ComfyUI server process and wait until it answers."""

import itertools
import subprocess
import time
import urllib.request
from collections.abc import Callable

from app.domains.comfy.clients.storage import COMFY_ROOT

_proc: subprocess.Popen[bytes] | None = None


def _probe(
    proc: subprocess.Popen[bytes],
) -> Callable[[int], subprocess.Popen[bytes] | None]:
    def probe(_: int) -> subprocess.Popen[bytes] | None:
        if proc.poll() is not None:
            raise RuntimeError("ComfyUI exited during startup")
        try:
            with urllib.request.urlopen(
                "http://127.0.0.1:8188/system_stats", timeout=2
            ):
                return proc
        except OSError:
            time.sleep(1)
            return None

    return probe


def ensure_comfy() -> subprocess.Popen[bytes]:
    global _proc
    if _proc is None or _proc.poll() is not None:
        _proc = subprocess.Popen(
            ["python", "main.py", "--listen", "127.0.0.1", "--port", "8188"],
            cwd=COMFY_ROOT,
        )
    deadline = time.monotonic() + 300
    ticks = itertools.takewhile(
        lambda _: time.monotonic() < deadline, itertools.count()
    )
    ready = next(filter(None, map(_probe(_proc), ticks)), None)
    if ready is None:
        raise TimeoutError("ComfyUI startup timed out")
    return ready
