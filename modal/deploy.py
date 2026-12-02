"""Modal deployment entrypoint. Deploy from the pinned ComfyUI/model environment."""

from __future__ import annotations

import os
import subprocess
import time
import urllib.request
from typing import Callable

import modal

from qwen_edit import upload_and_generate

COMFYUI_COMMIT = os.environ.get(
    "COMFYUI_COMMIT", "63e5bf594339f676b4b15e072529873e3448409e"
).strip()
if len(COMFYUI_COMMIT) != 40 or any(c not in "0123456789abcdef" for c in COMFYUI_COMMIT.lower()):
    raise RuntimeError("COMFYUI_COMMIT must be a 40-character git SHA")

app = modal.App("hermes-qwen-edit-issue28")
models = modal.Volume.from_name("hermes-models", create_if_missing=False)
image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git", "libgl1", "libglib2.0-0")
    .pip_install("torch", "torchvision", "torchaudio")
    .run_commands(
        "git clone https://github.com/comfyanonymous/ComfyUI /root/comfy",
        f"git -C /root/comfy checkout --detach {COMFYUI_COMMIT}",
        "pip install -r /root/comfy/requirements.txt",
    )
    .env({"QWEN_EDIT_WORKFLOW": "/root/workflow_api.json"})
    .add_local_python_source("qwen_edit")
    .add_local_file("modal/workflow_api.json", remote_path="/root/workflow_api.json")
    .add_local_file(
        "modal/workflow_api_2_images.json", remote_path="/root/workflow_api_2_images.json"
    )
    .add_local_file(
        "modal/workflow_api_3_images.json", remote_path="/root/workflow_api_3_images.json"
    )
    .add_local_file(
        "modal/workflow_api_outpaint_top.json",
        remote_path="/root/workflow_api_outpaint_top.json",
    )
)

# Module globals persist for the lifetime of the Python worker process.
_comfy_proc: subprocess.Popen | None = None


def _ensure_models(comfy: str, *, require_lora: bool = False) -> None:
    required = (
        ("qwen_image_edit_2509_fp8_e4m3fn.safetensors", "diffusion_models"),
        ("qwen_2.5_vl_7b_fp8_scaled.safetensors", "text_encoders"),
        ("qwen_image_vae.safetensors", "vae"),
    )
    for model, subdir in required:
        src = f"/models/hf/split_files/{subdir}/{model}"
        dst_dir = f"{comfy}/models/{subdir}"
        os.makedirs(dst_dir, exist_ok=True)
        dst = f"{dst_dir}/{model}"
        if not os.path.exists(src):
            raise RuntimeError(
                f"required model missing: {model}; volume provenance/revision is unknown"
            )
        if not os.path.lexists(dst):
            os.symlink(src, dst)

    lora = "Qwen-Image-Lightning-4steps-V1.0.safetensors"
    src = f"/models/hf/split_files/loras/{lora}"
    dst_dir = f"{comfy}/models/loras"
    os.makedirs(dst_dir, exist_ok=True)
    dst = f"{dst_dir}/{lora}"
    if not os.path.exists(src):
        if require_lora:
            raise RuntimeError(f"required LoRA missing: {lora} in /models/hf/split_files/loras")
        return
    if not os.path.lexists(dst):
        os.symlink(src, dst)


PROGRESS_QUEUE = "hermes-qwen-progress"
PROGRESS_TTL_SECONDS = 3600


def _progress_sink(progress_id: str | None) -> Callable[[int, int], None] | None:
    """Publish sampler progress to a Modal Queue partition the caller can read; best effort."""
    if not progress_id:
        return None
    try:
        queue = modal.Queue.from_name(PROGRESS_QUEUE, create_if_missing=True)
    except Exception:
        return None

    def publish(step: int, total: int) -> None:
        try:
            queue.put(
                {"step": step, "max": total},
                partition=progress_id,
                partition_ttl=PROGRESS_TTL_SECONDS,
            )
        except Exception:
            pass

    return publish


def _stop_comfy(proc: subprocess.Popen) -> None:
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=5)


def _wait_for_comfy(proc: subprocess.Popen, deadline: float) -> None:
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError("ComfyUI exited during startup")
        try:
            with urllib.request.urlopen(
                "http://127.0.0.1:8188/system_stats", timeout=min(2, deadline - time.monotonic())
            ):
                return
        except Exception:
            time.sleep(min(1, max(0, deadline - time.monotonic())))
    raise TimeoutError("ComfyUI startup timed out")


@app.function(
    image=image,
    gpu="L40S",
    volumes={"/models": models},
    timeout=600,
    scaledown_window=30,
    max_containers=1,
)
def infer(workflow_json: str, progress_id: str | None = None) -> bytes:
    """SDKInvoker contract: one JSON string in, generated PNG bytes out.

    `progress_id` is optional; when given, sampler progress is published to that Queue partition.
    """
    global _comfy_proc
    comfy = "/root/comfy"
    lora = "Qwen-Image-Lightning-4steps-V1.0.safetensors"
    _ensure_models(comfy, require_lora=lora in workflow_json)
    deadline = time.monotonic() + 570
    proc = _comfy_proc
    if proc is None or proc.poll() is not None:
        proc = subprocess.Popen(
            ["python", "main.py", "--listen", "127.0.0.1", "--port", "8188"], cwd=comfy
        )
        _comfy_proc = proc
        try:
            _wait_for_comfy(proc, min(deadline, time.monotonic() + 300))
        except Exception:
            _stop_comfy(proc)
            _comfy_proc = None
            raise

    def alive() -> bool:
        return _comfy_proc is proc and proc.poll() is None

    def terminate_after_timeout() -> None:
        global _comfy_proc
        if _comfy_proc is proc:
            _stop_comfy(proc)
            _comfy_proc = None

    try:
        if not alive():
            raise RuntimeError("ComfyUI worker exited before request")
        return upload_and_generate(
            workflow_json,
            deadline=deadline,
            process_alive=alive,
            on_timeout=terminate_after_timeout,
            on_progress=_progress_sink(progress_id),
        )
    except Exception:
        if proc.poll() is not None and _comfy_proc is proc:
            _comfy_proc = None
        raise
