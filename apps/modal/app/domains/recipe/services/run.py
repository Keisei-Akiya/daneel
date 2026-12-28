"""Run a planned recipe node on ComfyUI or diffusers."""

import io

from pydantic import JsonValue

from app.domains.comfy.clients.server import ensure_comfy
from app.domains.comfy.clients.storage import ensure_comfy_models
from app.domains.comfy.services.generate import ImagePipeline, upload_and_generate
from app.domains.recipe.core.planning import comfy_request


def run_comfy(workflow: JsonValue) -> bytes:
    request = comfy_request(workflow)
    from app.domains.recipe.schemes import Recipe

    recipe = Recipe.model_validate(workflow)
    ensure_comfy_models(tuple(recipe.models))
    proc = ensure_comfy()
    return upload_and_generate(
        request.model_dump_json(), process_alive=lambda: proc.poll() is None
    )


def run_text_to_image(pipe: ImagePipeline, plan: dict[str, str | int]) -> bytes:
    import torch

    seed = plan["seed"]
    prompt = plan["prompt"]
    steps = plan["steps"]
    if (
        not isinstance(seed, int)
        or not isinstance(prompt, str)
        or not isinstance(steps, int)
    ):
        raise TypeError("generation plan has invalid field types")
    generator = torch.Generator("cuda").manual_seed(seed)
    image = pipe(prompt, num_inference_steps=steps, generator=generator).images[0]
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()
