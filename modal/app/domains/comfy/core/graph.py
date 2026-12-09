"""Workflow graph validation and slot substitution."""

import copy
import re

from pydantic import JsonValue

from app.domains.workflow.schemes.document import (
    GraphInputs,
    GraphNode,
    SlotTarget,
    WORKFLOW_NAME_PATTERN,
    WorkflowData,
    WorkflowGraph,
)

WORKFLOW_NAME = re.compile(WORKFLOW_NAME_PATTERN)


def _target(graph: WorkflowGraph, target: SlotTarget) -> tuple[str, str]:
    node = (graph.model_extra or {}).get(target.node)
    if node is None:
        raise ValueError("workflow slot target is invalid")
    parsed = GraphNode.model_validate(node)
    if target.input not in (parsed.inputs.model_extra or {}):
        raise ValueError("workflow slot target is invalid")
    return target.node, target.input


def validate_workflow_data(graph: object, slots: object) -> WorkflowData:
    from app.domains.workflow.schemes.document import parse_workflow_data

    try:
        return parse_workflow_data(graph, slots)
    except Exception as exc:
        message = str(exc)
        if "class_type" in message:
            raise ValueError(
                "ComfyUI workflow contains a disallowed class_type"
            ) from exc
        if "unique" in message:
            raise ValueError("workflow slot targets must be unique") from exc
        if "workflow graph" in message or "graph" in message:
            raise ValueError("ComfyUI workflow graph is invalid") from exc
        if "slot target" in message:
            raise ValueError("workflow slot target is invalid") from exc
        raise ValueError("workflow slots are invalid") from exc


def build_workflow(
    data: WorkflowData, prompt: str, seed: int, images: dict[str, bytes]
) -> dict[str, dict[str, JsonValue]]:
    slots = data.slots
    if set(images) != set(slots.images):
        raise ValueError("image slots do not match workflow")
    graph = copy.deepcopy(data.graph)
    targets = (
        (slots.prompt, prompt),
        (slots.seed, seed),
        *((slots.images[name], f"daneel-{name}.png") for name in images),
    )
    updated_nodes = tuple(
        _updated_node(entry, targets) for entry in (graph.model_extra or {}).items()
    )
    return WorkflowGraph.model_validate(dict(updated_nodes)).model_dump()


def _updated_node(
    entry: tuple[str, object], targets: tuple[tuple[SlotTarget, object], ...]
) -> tuple[str, GraphNode]:
    node_id, raw_node = entry
    node = GraphNode.model_validate(raw_node)
    values = node.inputs.model_extra or {}
    node_targets = tuple(
        (target.input, value) for target, value in targets if target.node == node_id
    )
    if any(key not in values for key, _ in node_targets):
        raise ValueError("workflow slot target is invalid")
    updated_inputs = GraphInputs.model_validate({**values, **dict(node_targets)})
    updated_node = GraphNode.model_validate(
        {**(node.model_extra or {}), "inputs": updated_inputs}
    )
    return node_id, updated_node
