import re

ALLOWED_NODE_TYPES = ("text_to_image", "comfy_workflow")


class RecipeError(ValueError):
    pass


def _check_node_type(node: dict[str, object]) -> None:
    if node.get("type") not in ALLOWED_NODE_TYPES:
        raise RecipeError(f"node type not allowed: {node.get('type')}")


def _check_image(role: str, encoded: object) -> None:
    import base64
    import binascii

    if not isinstance(encoded, str) or len(encoded) > 11_184_812:
        raise RecipeError(f"{role} must be bounded base64 PNG data")
    try:
        image = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise RecipeError(f"{role} is not valid base64") from exc
    if not image or len(image) > 8 * 1024 * 1024 or not image.startswith(b"\x89PNG\r\n\x1a\n"):
        raise RecipeError(f"{role} must be a PNG no larger than 8 MiB")


def validate(workflow: dict[str, object]) -> dict[str, dict[str, object]]:
    nodes = workflow.get("nodes")
    if not isinstance(nodes, list) or not nodes:
        raise RecipeError("nodes is empty")
    ids = [n.get("id") for n in nodes]
    if len(set(ids)) != len(ids):
        raise RecipeError("duplicate node id")
    tuple(map(_check_node_type, nodes))
    out = workflow.get("output") or {}
    if not isinstance(out, dict):
        raise AttributeError("'output' object has no attribute 'get'")
    if out.get("node") not in ids:
        raise RecipeError("output node missing")
    return {n["id"]: n for n in nodes}


def plan(workflow: dict[str, object]) -> dict[str, str | int]:
    by_id = validate(workflow)
    output = workflow["output"]
    if not isinstance(output, dict):
        raise TypeError("'output' must support item access")
    node = by_id[output["node"]]
    inputs = node.get("inputs", {})
    if not isinstance(inputs, dict):
        raise AttributeError("'inputs' object has no attribute 'get'")
    prompt = inputs.get("prompt")
    if not isinstance(prompt, str) or not prompt:
        raise RecipeError("prompt is required")
    seed = inputs.get("seed", 0)
    steps = inputs.get("steps", 30)
    if not isinstance(seed, int) or isinstance(seed, bool) or seed < 0:
        raise RecipeError("seed must be a non-negative integer")
    if not isinstance(steps, int) or isinstance(steps, bool) or steps < 1:
        raise RecipeError("steps must be a positive integer")
    return {"prompt": prompt, "seed": seed, "steps": min(steps, 50)}


def comfy_request(workflow: dict[str, object]) -> dict[str, object]:
    by_id = validate(workflow)
    output = workflow["output"]
    if not isinstance(output, dict):
        raise TypeError("'output' must support item access")
    node = by_id[output["node"]]
    if node.get("type") != "comfy_workflow":
        raise RecipeError("output node must be comfy_workflow")
    inputs = node.get("inputs")
    if not isinstance(inputs, dict) or set(inputs) != {"workflow", "prompt", "seed", "images"}:
        raise RecipeError("comfy_workflow inputs must be workflow, prompt, seed, images")

    if not isinstance(inputs["workflow"], str) or not re.fullmatch(r"[a-z0-9_-]{1,64}", inputs["workflow"]):
        raise RecipeError("unsupported comfy_workflow identifier")
    if not isinstance(inputs["prompt"], str) or not inputs["prompt"].strip() or len(inputs["prompt"]) > 4000:
        raise RecipeError("prompt is required")
    if isinstance(inputs["seed"], bool) or not isinstance(inputs["seed"], int) or not 0 <= inputs["seed"] <= 0xFFFFFFFFFFFFFFFF:
        raise RecipeError("seed must be an unsigned 64-bit integer")
    images = inputs["images"]
    if not isinstance(images, dict) or not 1 <= len(images) <= 4:
        raise RecipeError("image slots are invalid")
    if any(not isinstance(slot, str) or not re.fullmatch(r"[a-z0-9_-]{1,64}", slot) for slot in images):
        raise RecipeError("image slot name is invalid")
    tuple(map(lambda item: _check_image(item[0], item[1]), images.items()))
    return {"workflow": inputs["workflow"], "prompt": inputs["prompt"].strip(), "seed": inputs["seed"], "images": images}
