"""Procedures that run a recipe through ComfyUI or diffusers."""

import io
import itertools
import time
import uuid
from collections.abc import Callable
from pathlib import Path
from typing import Protocol, TypeAlias, cast

from pydantic import JsonValue

from app.domains.comfy.clients import api as comfy
from app.domains.comfy.core.graph import build_workflow, with_output_prefix
from app.domains.comfy.core.request import decode_request, is_png
from app.domains.comfy.core.result import check_prompt_id, extract_image
from app.domains.comfy.schemes import HistoryResponse


class ImagePipeline(Protocol):
    def __call__(
        self, prompt: str, *, num_inference_steps: int, generator: object
    ) -> "ImageResult": ...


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
    prompt, seed, workflow, images = decode_request(raw)
    graph = with_output_prefix(
        build_workflow(workflow, prompt, seed, images), f"daneel-{uuid.uuid4().hex}"
    )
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
        try:
            typed_history = HistoryResponse.model_validate(history).root
        except ValueError:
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
        tuple(
            map(
                lambda pair: comfy.upload_image(pair[1], pair[0], remaining()),
                zip(names, images.values(), strict=True),
            )
        )
        prompt_id = check_prompt_id(
            comfy.submit_prompt(cast(JsonValue, graph), remaining())
        )
        ticks = itertools.takewhile(
            lambda _: time.monotonic() < deadline, itertools.count()
        )
        found = next(filter(None, map(poll, ticks)), None)
        if found is None:
            raise TimeoutError("ComfyUI generation timed out")
        return found
    finally:
        tuple(map(comfy.unlink, (*paths, *produced)))
        if prompt_id:
            comfy.delete_history(prompt_id)
