"""Pure validation and graph substitution rules for ComfyUI workflows."""

import base64
import binascii
import copy
import re
from collections.abc import Mapping

from pydantic import JsonValue, ValidationError

from app.schemes.comfy_api import HistoryEntry
from app.schemes.comfy_request import GenerateRequest
from app.schemes.workflow import GraphInputs, GraphNode, SlotTarget, WORKFLOW_NAME_PATTERN, WorkflowData, WorkflowGraph

MAX_IMAGE_BYTES = 8 * 1024 * 1024
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
WORKFLOW_NAME = re.compile(WORKFLOW_NAME_PATTERN)


def is_png(data: bytes) -> bool:
    return bool(data) and len(data) <= MAX_IMAGE_BYTES and data.startswith(PNG_SIGNATURE)


def decode_image(role: str, encoded: str) -> bytes:
    try:
        image = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError(f"{role} image is not valid base64") from exc
    if not is_png(image):
        raise ValueError(f"{role} image must be a PNG no larger than 8 MiB")
    return image


def decode_request(raw: str) -> tuple[str, int, str, dict[str, bytes]]:
    try:
        request = GenerateRequest.model_validate_json(raw)
    except ValidationError as exc:
        errors = exc.errors()
        if any(error["type"] == "json_invalid" for error in errors):
            message = "request must be a JSON object"
        elif any(error["type"] == "extra_forbidden" for error in errors):
            message = "request fields are invalid"
        else:
            field = errors[0]["loc"][0] if errors and errors[0]["loc"] else None
            message = {
                "workflow": "unsupported workflow identifier",
                "prompt": "prompt is empty or too long",
                "seed": "seed must be an unsigned 64-bit integer",
                "images": "image slots are invalid or exceed the maximum",
            }.get(field, "request fields are invalid")
        raise ValueError(message) from exc
    images = {role: decode_image(role, encoded) for role, encoded in request.images.items()}
    return request.prompt.strip(), request.seed, request.workflow, images


def _target(graph: WorkflowGraph, target: SlotTarget) -> tuple[str, str]:
    node = (graph.model_extra or {}).get(target.node)
    if node is None:
        raise ValueError("workflow slot target is invalid")
    parsed = GraphNode.model_validate(node)
    if target.input not in (parsed.inputs.model_extra or {}):
        raise ValueError("workflow slot target is invalid")
    return target.node, target.input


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


def build_workflow(data: WorkflowData, prompt: str, seed: int, images: dict[str, bytes]) -> dict[str, dict[str, JsonValue]]:
    slots = data.slots
    if set(images) != set(slots.images):
        raise ValueError("image slots do not match workflow")
    graph = copy.deepcopy(data.graph)
    targets = ((slots.prompt, prompt), (slots.seed, seed), *((slots.images[name], f"daneel-{name}.png") for name in images))
    updated_nodes = tuple(_updated_node(entry, targets) for entry in (graph.model_extra or {}).items())
    return WorkflowGraph.model_validate(dict(updated_nodes)).model_dump()


def _updated_node(entry: tuple[str, object], targets: tuple[tuple[SlotTarget, object], ...]) -> tuple[str, GraphNode]:
    node_id, raw_node = entry
    node = GraphNode.model_validate(raw_node)
    values = node.inputs.model_extra or {}
    node_targets = tuple((target.input, value) for target, value in targets if target.node == node_id)
    if any(key not in values for key, _ in node_targets):
        raise ValueError("workflow slot target is invalid")
    updated_inputs = GraphInputs.model_validate({**values, **dict(node_targets)})
    updated_node = GraphNode.model_validate({**(node.model_extra or {}), "inputs": updated_inputs})
    return node_id, updated_node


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
