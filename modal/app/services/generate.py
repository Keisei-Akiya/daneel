"""Procedures that run a recipe through ComfyUI or diffusers."""

import io
import itertools
import json
import time
from collections.abc import Callable, Mapping
from pathlib import Path
from typing import Protocol, TypeAlias, cast

from app.clients import comfy
from app.clients.comfy import JsonValue
from app.clients.process import ensure_comfy
from app.clients.volume import ensure_comfy_models
from app.core.comfy import (
    CLOTHES_POSE_FILENAME,
    FACE_FILENAME,
    HistoryEntry,
    build_workflow,
    check_prompt_id,
    decode_request,
    extract_image,
    is_png,
)
from app.core.recipe import comfy_request

class ImagePipeline(Protocol):
    def __call__(
        self, prompt: str, *, num_inference_steps: int, generator: object
    ) -> "ImageResult": ...


class ImageResult(Protocol):
    images: list["Image"]


class Image(Protocol):
    def save(self, buffer: io.BytesIO, *, format: str) -> None: ...


ProcessAlive: TypeAlias = Callable[[], bool]
Workflow: TypeAlias = dict[str, dict[str, dict[str, object]]]

TOTAL_SECONDS = 540
CALL_CAP_SECONDS = 30


def upload_and_generate(
    raw: str,
    *,
    deadline: float | None = None,
    process_alive: ProcessAlive = lambda: True,
) -> bytes:
    prompt, seed, images = decode_request(raw)
    graph = build_workflow(cast(Workflow, comfy.load_template()), prompt, seed)
    deadline = deadline or time.monotonic() + TOTAL_SECONDS

    def remaining(cap: float = CALL_CAP_SECONDS) -> float:
        seconds = min(cap, deadline - time.monotonic())
        if seconds <= 0:
            raise TimeoutError("ComfyUI invocation deadline exceeded")
        return seconds

    names = (FACE_FILENAME, CLOTHES_POSE_FILENAME)
    paths = tuple(comfy.COMFY_INPUT / name for name in names)
    produced: list[Path] = []
    prompt_id: str | None = None

    def poll(_: int) -> bytes | None:
        if not process_alive():
            raise RuntimeError("ComfyUI worker exited")
        active_prompt_id = prompt_id
        if active_prompt_id is None:
            raise RuntimeError("ComfyUI prompt was not submitted")
        history = cast(Mapping[str, HistoryEntry] | JsonValue, comfy.get_history(active_prompt_id, remaining()))
        if not isinstance(history, dict) or not all(isinstance(entry, dict) for entry in history.values()):
            raise RuntimeError("ComfyUI returned invalid history")
        typed_history = cast(Mapping[str, HistoryEntry], history)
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
        tuple(map(lambda image, name: comfy.upload_image(image, name, remaining()), images.values(), names))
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
