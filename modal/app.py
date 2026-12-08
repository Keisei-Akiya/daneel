import io

import modal

from recipe_exec import comfy_request, plan, validate

app = modal.App("daneel-exec")
models = modal.Volume.from_name("daneel-models", create_if_missing=True)
comfy_models = modal.Volume.from_name("hermes-models")
MODELS = "/models"
REPO = "stabilityai/stable-diffusion-xl-base-1.0"
LOCAL_DIR = f"{MODELS}/sdxl-base-1.0"

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("torch", "diffusers", "transformers", "accelerate", "safetensors", "huggingface_hub")
    .add_local_python_source("recipe_exec")
)
comfy_image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git", "libgl1", "libglib2.0-0")
    .pip_install("torch", "torchvision", "torchaudio")
    .run_commands(
        "git clone https://github.com/comfyanonymous/ComfyUI /root/comfy",
        "git -C /root/comfy checkout --detach 63e5bf594339f676b4b15e072529873e3448409e",
        "pip install -r /root/comfy/requirements.txt",
    )
    .add_local_file("modal/workflow_api_2_images.json", remote_path="/root/workflow_api_2_images.json")
    .add_local_python_source("recipe_exec", "comfy_exec")
)


@app.function(image=image, volumes={MODELS: models}, timeout=1800)
def fetch_models():
    from huggingface_hub import snapshot_download

    snapshot_download(
        REPO,
        local_dir=LOCAL_DIR,
        allow_patterns=["model_index.json", "*/config.json", "scheduler/*.json", "tokenizer*/*", "*.fp16.safetensors"],
        ignore_patterns=["*.onnx*", "*.ckpt", "sd_xl_*"],
    )
    models.commit()


@app.cls(image=image, gpu="A10", volumes={MODELS: models}, timeout=600, scaledown_window=60)
class Executor:
    @modal.enter()
    def load(self):
        import torch
        from diffusers import StableDiffusionXLPipeline

        self.pipe = StableDiffusionXLPipeline.from_pretrained(
            LOCAL_DIR, torch_dtype=torch.float16, variant="fp16", use_safetensors=True
        ).to("cuda")

    @modal.method()
    def run(self, workflow: dict) -> bytes:
        node = validate(workflow)[workflow["output"]["node"]]
        if node["type"] == "comfy_workflow":
            return comfy_runner(workflow)

        import torch

        p = plan(workflow)
        g = torch.Generator("cuda").manual_seed(p["seed"])
        img = self.pipe(p["prompt"], num_inference_steps=p["steps"], generator=g).images[0]
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()


def comfy_runner(workflow):
    return ComfyExecutor().run.remote(workflow)


_comfy_proc = None


@app.cls(image=comfy_image, gpu="L40S", volumes={MODELS: comfy_models}, timeout=600, scaledown_window=30, max_containers=1)
class ComfyExecutor:
    @modal.method()
    def run(self, workflow: dict) -> bytes:
        import json

        from comfy_exec import upload_and_generate

        request = comfy_request(workflow)
        _ensure_comfy_models()
        proc = _ensure_comfy()
        return upload_and_generate(json.dumps(request), process_alive=lambda: proc.poll() is None)


def _ensure_comfy_models():
    import os

    comfy = "/root/comfy"
    def link(model, folder):
        src = f"/models/hf/split_files/{folder}/{model}"
        dst_dir = f"{comfy}/models/{folder}"
        os.makedirs(dst_dir, exist_ok=True)
        if not os.path.exists(src):
            raise RuntimeError(f"required model missing from Volume: {model}")
        dst = f"{dst_dir}/{model}"
        if not os.path.lexists(dst):
            os.symlink(src, dst)

    tuple(
        map(
            link,
            ("qwen_image_edit_2509_fp8_e4m3fn.safetensors", "qwen_2.5_vl_7b_fp8_scaled.safetensors", "qwen_image_vae.safetensors"),
            ("diffusion_models", "text_encoders", "vae"),
        )
    )


def _ensure_comfy():
    import subprocess
    import time
    import urllib.request

    global _comfy_proc
    if _comfy_proc is None or _comfy_proc.poll() is not None:
        _comfy_proc = subprocess.Popen(
            ["python", "main.py", "--listen", "127.0.0.1", "--port", "8188"], cwd="/root/comfy"
        )
    import itertools

    deadline = time.monotonic() + 300

    def probe(_):
        if _comfy_proc.poll() is not None:
            raise RuntimeError("ComfyUI exited during startup")
        try:
            with urllib.request.urlopen("http://127.0.0.1:8188/system_stats", timeout=2):
                return _comfy_proc
        except Exception:  # noqa: BLE001 - 起動待ちは任意の失敗で再試行する
            time.sleep(1)
            return None

    ready = next(filter(None, map(probe, itertools.takewhile(lambda _: time.monotonic() < deadline, itertools.count()))), None)
    if ready is None:
        raise TimeoutError("ComfyUI startup timed out")
    return ready
