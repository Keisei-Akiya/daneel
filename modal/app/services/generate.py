"""Procedures that run a recipe through ComfyUI or diffusers."""

import io
import itertools
import json
import time
from collections.abc import Callable
from pathlib import Path
from typing import Protocol, TypeAlias, cast

from app.clients import comfy
from app.clients.comfy import JsonValue
from app.clients.process import ensure_comfy
from app.clients.volume import ensure_comfy_models
from app.core.comfy import build_workflow, check_prompt_id, decode_request, extract_image, is_png
from app.core.recipe import comfy_request
from app.schemes.comfy_api import HistoryEntry


class ImagePipeline(Protocol):
    def __call__(self, prompt: str, *, num_inference_steps: int, generator: object) -> "ImageResult": ...


class ImageResult(Protocol):
    images: list["Image"]


class Image(Protocol):
    def save(self, buffer: io.BytesIO, *, format: str) -> None: ...


ProcessAlive: TypeAlias = Callable[[], bool]
TOTAL_SECONDS = 540
CALL_CAP_SECONDS = 30


def upload_and_generate(
    raw: str,
    *,
    deadline: float | None = None,
    process_alive: ProcessAlive = lambda: True,
) -> bytes:
    prompt, seed, workflow_name, images = decode_request(raw)
    data = comfy.load_workflow(workflow_name)
    graph = build_workflow(data, prompt, seed, images)
    names = tuple(f"daneel-{slot}.png" for slot in images)
    paths = tuple(comfy.COMFY_INPUT / name for name in names)
    deadline = deadline or time.monotonic() + TOTAL_SECONDS

    def remaining(cap: float = CALL_CAP_SECONDS) -> float:
        seconds = min(cap, deadline - time.monotonic())
        if seconds <= 0:
            raise TimeoutError("ComfyUI invocation deadline exceeded")
        return seconds

    produced: list[Path] = []
    prompt_id: str | None = None

    def poll(_: int) -> bytes | None:
        if not process_alive():
            raise RuntimeError("ComfyUI worker exited")
        active_prompt_id = prompt_id
        if active_prompt_id is None:
            raise RuntimeError("ComfyUI prompt was not submitted")
        history = comfy.get_history(active_prompt_id, remaining())
        if not isinstance(history, dict):
            raise RuntimeError("ComfyUI returned invalid history")
        try:
            typed_history = {key: HistoryEntry.model_validate(value) for key, value in history.items()}
        except (TypeError, ValueError):
            raise RuntimeError("ComfyUI returned invalid history") from None
        if active_prompt_id not in typed_history:
            time.sleep(min(1, remaining()))
            return None
        filename = extract_image(typed_history, active_prompt_id)
        produced.append(comfy.COMFY_OUTPUT / filename)
        result = comfy.fetch_output(filename, remaining())
        if not is_png(result):
            raise RuntimeError("ComfyUI returned invalid or oversized PNG")
        return result

    try:
        tuple(map(lambda pair: comfy.upload_image(pair[1], pair[0], remaining()), zip(names, images.values(), strict=True)))
        prompt_id = check_prompt_id(comfy.submit_prompt(cast(JsonValue, graph), remaining()))
        ticks = itertools.takewhile(lambda _: time.monotonic() < deadline, itertools.count())
        found = next(filter(None, map(poll, ticks)), None)
        if found is None:
            raise TimeoutError("ComfyUI generation timed out")
        return found
    finally:
        tuple(map(comfy.unlink, (*paths, *produced)))
        if prompt_id:
            comfy.delete_history(prompt_id)


def run_comfy(workflow: dict[str, object]) -> bytes:
    request = comfy_request(workflow)
    ensure_comfy_models()
    proc = ensure_comfy()
    return upload_and_generate(json.dumps(request), process_alive=lambda: proc.poll() is None)


def run_text_to_image(pipe: ImagePipeline, plan: dict[str, str | int]) -> bytes:
    import torch

    seed = plan["seed"]
    prompt = plan["prompt"]
    steps = plan["steps"]
    if not isinstance(seed, int) or not isinstance(prompt, str) or not isinstance(steps, int):
        raise TypeError("generation plan has invalid field types")
    generator = torch.Generator("cuda").manual_seed(seed)
    image = pipe(prompt, num_inference_steps=steps, generator=generator).images[0]
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()
