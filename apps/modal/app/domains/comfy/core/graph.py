"""Parse a ComfyUI graph carried by a recipe and fill its placeholders.

"<PROMPT>" and "<SEED>" mark where the prompt and the seed go. Every LoadImage node
holds a "<...>" placeholder; they take the image slots in ascending node id order.
"""

from typing import cast

from pydantic import JsonValue

from app.domains.workflow.schemes import ALLOWED_CLASS_TYPES, GraphNode, WorkflowGraph

DWPOSE_MODELS = {
    "bbox_detector": "yolox_l.onnx",
    "pose_estimator": "dw-ll_ucoco_384.onnx",
}


def _validate_dwpreprocessor_inputs(node: GraphNode) -> None:
    if any(node.inputs.get(name) != model for name, model in DWPOSE_MODELS.items()):
        raise ValueError("DWPreprocessor model inputs are not allowed")

PROMPT = "<PROMPT>"
SEED = "<SEED>"


def parse_graph(raw: str) -> WorkflowGraph:
    try:
        graph = WorkflowGraph.model_validate_json(raw)
    except ValueError as exc:
        raise ValueError("ComfyUI workflow graph is invalid") from exc
    if not graph.root:
        raise ValueError("ComfyUI workflow graph is invalid")
    if any(node.class_type not in ALLOWED_CLASS_TYPES for node in graph.root.values()):
        raise ValueError("ComfyUI workflow contains a disallowed class_type")
    for node in graph.root.values():
        if node.class_type == "DWPreprocessor":
            _validate_dwpreprocessor_inputs(node)
    return graph


def _image_nodes(graph: WorkflowGraph) -> list[str]:
    loaders = [
        key for key, node in graph.root.items() if node.class_type == "LoadImage"
    ]
    for key in loaders:
        value = graph.root[key].inputs.get("image")
        if not (
            isinstance(value, str) and value.startswith("<") and value.endswith(">")
        ):
            raise ValueError("every LoadImage node needs an image placeholder")
    return sorted(loaders, key=lambda key: (len(key), key))


def build_workflow(
    raw: str, prompt: str, seed: int, images: dict[str, bytes]
) -> dict[str, dict[str, JsonValue]]:
    graph = parse_graph(raw)
    loaders = _image_nodes(graph)
    values = [value for node in graph.root.values() for value in node.inputs.values()]
    if values.count(PROMPT) != 1 or values.count(SEED) != 1:
        raise ValueError("workflow needs exactly one <PROMPT> and one <SEED>")
    if len(loaders) != len(images):
        raise ValueError("image slots do not match workflow")
    files = {
        node: f"daneel-{slot}.png"
        for node, slot in zip(loaders, sorted(images), strict=True)
    }
    fill: dict[str, JsonValue] = {PROMPT: prompt, SEED: seed}
    built = graph.model_dump()
    for key, node in built.items():
        node["inputs"] = {
            name: fill.get(value, value) if isinstance(value, str) else value
            for name, value in node["inputs"].items()
        }
        if key in files:
            node["inputs"]["image"] = files[key]
    return built


def with_output_prefix(
    graph: dict[str, dict[str, JsonValue]], prefix: str
) -> dict[str, dict[str, JsonValue]]:
    """Make SaveImage run again when ComfyUI has the rest of the graph cached."""
    return {
        key: {
            **node,
            "inputs": {
                **cast(dict[str, JsonValue], node["inputs"]),
                "filename_prefix": prefix,
            },
        }
        if node["class_type"] == "SaveImage"
        else node
        for key, node in graph.items()
    }
