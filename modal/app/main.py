"""ComfyUI workflows.

Copy a seeded workflow graph and its .slots.json mapping into the hermes-models
Volume at /models/daneel/workflows/<name>.json and <name>.slots.json.
"""

import modal
from pydantic import JsonValue

from app.domains.recipe.core.planning import output_node, plan
from app.domains.recipe.services.run import run_comfy, run_text_to_image

app = modal.App("daneel-exec")
models = modal.Volume.from_name("daneel-models", create_if_missing=True)
comfy_models = modal.Volume.from_name("hermes-models")
MODELS = "/models"
REPO = "stabilityai/stable-diffusion-xl-base-1.0"
LOCAL_DIR = f"{MODELS}/sdxl-base-1.0"

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "torch",
        "diffusers",
        "transformers",
        "accelerate",
        "safetensors",
        "huggingface_hub",
    )
    .add_local_python_source("app")
)
comfy_image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git", "libgl1", "libglib2.0-0")
    .pip_install("torch", "torchvision", "torchaudio", "pydantic>=2.12.0")
    .run_commands(
        "git clone https://github.com/comfyanonymous/ComfyUI /root/comfy",
        "git -C /root/comfy checkout --detach 63e5bf594339f676b4b15e072529873e3448409e",
        "pip install -r /root/comfy/requirements.txt",
    )
    .add_local_python_source("app")
)


@app.function(image=image, volumes={MODELS: models}, timeout=1800)
def fetch_models() -> None:
    from huggingface_hub import snapshot_download

    snapshot_download(
        REPO,
        local_dir=LOCAL_DIR,
        allow_patterns=[
            "model_index.json",
            "*/config.json",
            "scheduler/*.json",
            "tokenizer*/*",
            "*.fp16.safetensors",
        ],
        ignore_patterns=["*.onnx*", "*.ckpt", "sd_xl_*"],
    )
    models.commit()


@app.cls(
    image=image, gpu="A10", volumes={MODELS: models}, timeout=600, scaledown_window=60
)
class Executor:
    @modal.enter()
    def load(self) -> None:
        import torch
        from diffusers import StableDiffusionXLPipeline

        self.pipe = StableDiffusionXLPipeline.from_pretrained(
            LOCAL_DIR, torch_dtype=torch.float16, variant="fp16", use_safetensors=True
        ).to("cuda")

    @modal.method()
    def run(self, workflow: dict) -> bytes:
        if output_node(workflow).type == "comfy_workflow":
            return comfy_runner(workflow)
        return run_text_to_image(self.pipe, plan(workflow))


def comfy_runner(workflow: dict[str, JsonValue]) -> bytes:
    return ComfyExecutor().run.remote(workflow)


@app.cls(
    image=comfy_image,
    gpu="L40S",
    volumes={MODELS: comfy_models},
    timeout=600,
    scaledown_window=30,
    max_containers=1,
)
class ComfyExecutor:
    @modal.method()
    def run(self, workflow: dict) -> bytes:
        return run_comfy(workflow)
