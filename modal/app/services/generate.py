"""Procedures that run a recipe through ComfyUI or diffusers."""

import io
import itertools
import json
import time

from app.clients import comfy
from app.clients.process import ensure_comfy
from app.clients.volume import ensure_comfy_models
from app.core.comfy import (
    CLOTHES_POSE_FILENAME,
    FACE_FILENAME,
    build_workflow,
    check_prompt_id,
    decode_request,
    extract_image,
    is_png,
)
from app.core.recipe import comfy_request

TOTAL_SECONDS = 540
CALL_CAP_SECONDS = 30


def upload_and_generate(raw, *, deadline=None, process_alive=lambda: True):
    prompt, seed, images = decode_request(raw)
    graph = build_workflow(comfy.load_template(), prompt, seed)
    deadline = deadline or time.monotonic() + TOTAL_SECONDS

    def remaining(cap=CALL_CAP_SECONDS):
        seconds = min(cap, deadline - time.monotonic())
        if seconds <= 0:
            raise TimeoutError("ComfyUI invocation deadline exceeded")
        return seconds

    names = (FACE_FILENAME, CLOTHES_POSE_FILENAME)
    paths = tuple(comfy.COMFY_INPUT / name for name in names)
    produced = []
    prompt_id = None

    def poll(_):
        if not process_alive():
            raise RuntimeError("ComfyUI worker exited")
        history = comfy.get_history(prompt_id, remaining())
        if prompt_id not in history:
            time.sleep(min(1, remaining()))
            return None
        filename = extract_image(history, prompt_id)
        produced.append(comfy.COMFY_OUTPUT / filename)
        result = comfy.fetch_output(filename, remaining())
        if not is_png(result):
            raise RuntimeError("ComfyUI returned invalid or oversized PNG")
        return result

    try:
        tuple(map(lambda image, name: comfy.upload_image(image, name, remaining()), images.values(), names))
        prompt_id = check_prompt_id(comfy.submit_prompt(graph, remaining()))
        ticks = itertools.takewhile(lambda _: time.monotonic() < deadline, itertools.count())
        found = next(filter(None, map(poll, ticks)), None)
        if found is None:
            raise TimeoutError("ComfyUI generation timed out")
        return found
    finally:
        tuple(map(comfy.unlink, (*paths, *produced)))
        if prompt_id:
            comfy.delete_history(prompt_id)


def run_comfy(workflow):
    request = comfy_request(workflow)
    ensure_comfy_models()
    proc = ensure_comfy()
    return upload_and_generate(json.dumps(request), process_alive=lambda: proc.poll() is None)


def run_text_to_image(pipe, plan):
    import torch

    generator = torch.Generator("cuda").manual_seed(plan["seed"])
    image = pipe(plan["prompt"], num_inference_steps=plan["steps"], generator=generator).images[0]
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()
