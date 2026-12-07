import io

import modal

from recipe_exec import plan

app = modal.App("daneel-exec")
models = modal.Volume.from_name("daneel-models", create_if_missing=True)
MODELS = "/models"
REPO = "stabilityai/stable-diffusion-xl-base-1.0"
LOCAL_DIR = f"{MODELS}/sdxl-base-1.0"

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("torch", "diffusers", "transformers", "accelerate", "safetensors", "huggingface_hub")
    .add_local_python_source("recipe_exec")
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
        import torch

        p = plan(workflow)
        g = torch.Generator("cuda").manual_seed(p["seed"])
        img = self.pipe(p["prompt"], num_inference_steps=p["steps"], generator=g).images[0]
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()
