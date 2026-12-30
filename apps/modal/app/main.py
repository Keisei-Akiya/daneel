"""ComfyUI workflows.

The recipe carries the graph; model files live on the hermes-models Volume.
"""

from pathlib import Path

import modal
from fastapi import HTTPException, Response, status
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from app.domains.comfy.clients.storage import retrieve_comfy_models
from app.domains.recipe.core.planning import output_node, plan
from app.domains.recipe.services.run import run_comfy, run_text_to_image
from app.domains.workflow.schemes import ExecuteWorkflowRequest

app = modal.App("daneel-exec")
models = modal.Volume.from_name("daneel-models", create_if_missing=True)
comfy_models = modal.Volume.from_name("hermes-models", create_if_missing=True)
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
        "fastapi",
    )
    .add_local_python_source("app")
)
comfy_image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git", "libgl1", "libglib2.0-0")
    .pip_install("torch", "torchvision", "torchaudio", "pydantic>=2.12.0", "fastapi")
    .run_commands(
        "git clone https://github.com/comfyanonymous/ComfyUI /root/comfy",
        "git -C /root/comfy checkout --detach 63e5bf594339f676b4b15e072529873e3448409e",
        "pip install -r /root/comfy/requirements.txt",
    )
    .add_local_python_source("app")
    .add_local_file(
        Path(__file__).parent.parent / "custom_nodes/daneel_masked_color_composite.py",
        "/root/comfy/custom_nodes/daneel_masked_color_composite.py",
    )
)
web_image = modal.Image.debian_slim(python_version="3.12").pip_install("fastapi")


def error_status(error: Exception) -> int:
    return (
        status.HTTP_400_BAD_REQUEST
        if isinstance(error, (ValidationError, ValueError, TypeError, KeyError))
        else status.HTTP_503_SERVICE_UNAVAILABLE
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


@app.function(image=comfy_image, volumes={MODELS: comfy_models}, timeout=1800)
def prepare_comfy_models(models: list[dict], verify_existing: bool = False) -> None:
    from huggingface_hub import get_hf_file_metadata, hf_hub_download, hf_hub_url

    from app.domains.comfy.schemes import ModelDeclaration

    declarations = tuple(ModelDeclaration.model_validate(model) for model in models)

    def file_metadata(repository: str, path: str, revision: str) -> tuple[str, int]:
        metadata = get_hf_file_metadata(
            hf_hub_url(repo_id=repository, filename=path, revision=revision)
        )
        if metadata.etag is None or metadata.size is None:
            raise ValueError("Hugging Face metadata is missing LFS sha256 or size")
        return metadata.etag.strip('"'), metadata.size

    retrieve_comfy_models(
        lambda repository, path, revision: hf_hub_download(
            repo_id=repository,
            filename=path,
            revision=revision,
        ),
        file_metadata,
        declarations,
        verify_existing=verify_existing,
    )
    comfy_models.commit()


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
        return run_text_to_image(self.pipe, plan(workflow))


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


@app.function(image=comfy_image, volumes={MODELS: comfy_models}, timeout=2700)
def run_comfy_recipe(workflow: dict) -> bytes:
    from app.domains.recipe.schemes import Recipe

    recipe = Recipe.model_validate(workflow)
    prepare_comfy_models.remote([model.model_dump() for model in recipe.models])
    return ComfyExecutor().run.remote(workflow)


@app.function(image=web_image, timeout=60)
@modal.fastapi_endpoint(method="POST", requires_proxy_auth=True)
def execute_workflow(item: ExecuteWorkflowRequest) -> Response:
    try:
        if item.workflow is not None:
            comfy = output_node(item.workflow).type == "comfy_workflow"
            call = (
                run_comfy_recipe.spawn(item.workflow)
                if comfy
                else Executor().run.spawn(item.workflow)
            )
            return JSONResponse({"callId": call.object_id}, status.HTTP_202_ACCEPTED)
        result = modal.FunctionCall.from_id(str(item.callId)).get(timeout=0)
    except TimeoutError:
        return Response(status_code=status.HTTP_202_ACCEPTED)
    except Exception as error:
        raise HTTPException(
            status_code=error_status(error), detail="Workflow execution failed"
        ) from error
    return Response(content=result, media_type="image/png")
