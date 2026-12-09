"""Pure validation and graph substitution rules for ComfyUI workflows."""

import base64
import binascii
import copy
import json
import re
from collections.abc import Mapping
from typing import cast

from app.schemes.comfy_api import HistoryEntry
from app.schemes.workflow import MAX_IMAGE_SLOTS, WorkflowData

MAX_IMAGE_BYTES = 8 * 1024 * 1024
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
WORKFLOW_NAME = re.compile(r"^[a-z0-9_-]{1,64}$")


def is_png(data: bytes) -> bool:
    return bool(data) and len(data) <= MAX_IMAGE_BYTES and data.startswith(PNG_SIGNATURE)


def decode_image(role: str, encoded: object) -> bytes:
    if not isinstance(encoded, str) or len(encoded) > ((MAX_IMAGE_BYTES + 2) // 3) * 4:
        raise ValueError(f"{role} image must be bounded base64 data")
    try:
        image = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError(f"{role} image is not valid base64") from exc
    if not is_png(image):
        raise ValueError(f"{role} image must be a PNG no larger than 8 MiB")
    return image


def decode_request(raw: str) -> tuple[str, int, str, dict[str, bytes]]:
    try:
        request = json.loads(raw)
    except (TypeError, json.JSONDecodeError) as exc:
        raise ValueError("request must be a JSON object") from exc
    if not isinstance(request, dict) or set(request) != {"workflow", "prompt", "seed", "images"}:
        raise ValueError("request fields are invalid")
    name = request["workflow"]
    if not isinstance(name, str) or not WORKFLOW_NAME.fullmatch(name):
        raise ValueError("unsupported workflow identifier")
    prompt, seed, images = request["prompt"], request["seed"], request["images"]
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 4000:
        raise ValueError("prompt is empty or too long")
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed <= 0xFFFFFFFFFFFFFFFF:
        raise ValueError("seed must be an unsigned 64-bit integer")
    if not isinstance(images, dict) or not 1 <= len(images) <= MAX_IMAGE_SLOTS or any(not isinstance(role, str) or not WORKFLOW_NAME.fullmatch(role) for role in images):
        raise ValueError("image slots are invalid or exceed the maximum")
    return prompt.strip(), seed, name, {role: decode_image(role, encoded) for role, encoded in images.items()}


def _target(graph: dict[str, dict[str, object]], target: object) -> tuple[dict[str, object], str]:
    if not isinstance(target, dict) or set(target) != {"node", "input"}:
        raise ValueError("workflow slot target is invalid")
    node_id, input_name = target["node"], target["input"]
    if not isinstance(node_id, str) or not isinstance(input_name, str) or node_id not in graph:
        raise ValueError("workflow slot target is invalid")
    inputs = graph[node_id].get("inputs")
    if not isinstance(inputs, dict) or input_name not in inputs:
        raise ValueError("workflow slot target is invalid")
    return cast(dict[str, object], inputs), input_name


def validate_workflow_data(graph: object, slots: object) -> WorkflowData:
    from app.schemes.workflow import parse_workflow_data

    try:
        return parse_workflow_data(graph, slots)
    except Exception as exc:
        message = str(exc)
        if "class_type" in message:
            raise ValueError("ComfyUI workflow contains a disallowed class_type") from exc
        if "unique" in message:
            raise ValueError("workflow slot targets must be unique") from exc
        if "workflow graph" in message or "graph" in message:
            raise ValueError("ComfyUI workflow graph is invalid") from exc
        if "slot target" in message:
            raise ValueError("workflow slot target is invalid") from exc
        raise ValueError("workflow slots are invalid") from exc


def build_workflow(data: WorkflowData, prompt: str, seed: int, images: dict[str, bytes]) -> dict[str, dict[str, object]]:
    slots = data.slots
    if set(images) != set(slots.images):
        raise ValueError("image slots do not match workflow")
    graph = copy.deepcopy(data.graph)
    prompt_inputs, prompt_key = _target(graph, slots.prompt.model_dump())
    seed_inputs, seed_key = _target(graph, slots.seed.model_dump())
    prompt_inputs[prompt_key] = prompt
    seed_inputs[seed_key] = seed
    tuple(map(lambda item: _set_image(graph, slots.images[item[0]].model_dump(), f"daneel-{item[0]}.png"), images.items()))
    return graph


def _set_image(graph: dict[str, dict[str, object]], target: object, filename: str) -> None:
    inputs, key = _target(graph, target)
    inputs[key] = filename


def check_prompt_id(prompt_id: object) -> str:
    if not isinstance(prompt_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", prompt_id):
        raise RuntimeError("ComfyUI returned an invalid prompt identifier")
    return prompt_id


def extract_image(history: Mapping[str, HistoryEntry], prompt_id: str) -> str:
    try:
        entry = history[prompt_id]
        if entry.status.status_str != "success":
            raise ValueError("ComfyUI workflow did not succeed")
        image = next(image for node in entry.outputs.values() for image in node.images)
        filename = image.filename
        subfolder = image.subfolder
        kind = image.type
    except (KeyError, StopIteration, TypeError, AttributeError) as exc:
        raise ValueError("ComfyUI returned no image output") from exc
    if subfolder != "" or kind != "output":
        raise ValueError("ComfyUI returned an unsupported image location")
    return filename
