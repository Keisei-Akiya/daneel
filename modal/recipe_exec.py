ALLOWED_NODE_TYPES = ("text_to_image",)


class RecipeError(ValueError):
    pass


def validate(workflow):
    nodes = workflow.get("nodes")
    if not isinstance(nodes, list) or not nodes:
        raise RecipeError("nodes is empty")
    ids = [n.get("id") for n in nodes]
    if len(set(ids)) != len(ids):
        raise RecipeError("duplicate node id")
    for n in nodes:
        if n.get("type") not in ALLOWED_NODE_TYPES:
            raise RecipeError(f"node type not allowed: {n.get('type')}")
    out = workflow.get("output") or {}
    if out.get("node") not in ids:
        raise RecipeError("output node missing")
    return {n["id"]: n for n in nodes}


def plan(workflow):
    by_id = validate(workflow)
    node = by_id[workflow["output"]["node"]]
    inputs = node.get("inputs", {})
    prompt = inputs.get("prompt")
    if not isinstance(prompt, str) or not prompt:
        raise RecipeError("prompt is required")
    return {
        "prompt": prompt,
        "seed": int(inputs.get("seed", 0)),
        "steps": min(int(inputs.get("steps", 30)), 50),
    }
