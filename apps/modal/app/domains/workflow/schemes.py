"""Validated ComfyUI workflow and slot mapping schemas."""

from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    StringConstraints,
    field_validator,
    model_validator,
)

MAX_IMAGE_SLOTS = 4
WORKFLOW_NAME_PATTERN = r"^[a-z0-9_-]{1,64}$"
ALLOWED_CLASS_TYPES = frozenset(
    {
        "UNETLoader",
        "CLIPLoader",
        "VAELoader",
        "ModelSamplingAuraFlow",
        "CFGNorm",
        "LoadImage",
        "VAEEncode",
        "TextEncodeQwenImageEditPlus",
        "KSampler",
        "VAEDecode",
        "SaveImage",
    }
)
WorkflowName = Annotated[str, StringConstraints(pattern=WORKFLOW_NAME_PATTERN)]


class SlotTarget(BaseModel):
    model_config = ConfigDict(extra="forbid")

    node: str
    input: str


class GraphInputs(BaseModel):
    model_config = ConfigDict(extra="allow")


class GraphNode(BaseModel):
    model_config = ConfigDict(extra="allow")

    inputs: GraphInputs


class WorkflowGraph(BaseModel):
    model_config = ConfigDict(extra="allow")


class WorkflowSlots(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: SlotTarget
    seed: SlotTarget
    images: Annotated[
        dict[WorkflowName, SlotTarget], Field(min_length=1, max_length=MAX_IMAGE_SLOTS)
    ]

    @model_validator(mode="after")
    def targets_are_unique(self) -> "WorkflowSlots":
        targets = (self.prompt, self.seed, *self.images.values())
        if len({(target.node, target.input) for target in targets}) != len(targets):
            raise ValueError("workflow slot targets must be unique")
        return self


class WorkflowData(BaseModel):
    graph: WorkflowGraph
    slots: WorkflowSlots

    @field_validator("graph")
    @classmethod
    def validate_graph(cls, graph: WorkflowGraph) -> WorkflowGraph:
        graph_values = graph.model_extra or {}
        if not graph_values:
            raise ValueError("ComfyUI workflow graph is invalid")
        nodes = tuple(
            GraphNode.model_validate(value) for value in graph_values.values()
        )
        if any(
            node.model_extra is None
            or node.model_extra.get("class_type") not in ALLOWED_CLASS_TYPES
            for node in nodes
        ):
            raise ValueError("ComfyUI workflow contains a disallowed class_type")
        return graph

    @model_validator(mode="after")
    def validate_slot_references(self) -> "WorkflowData":
        graph_values = self.graph.model_extra or {}
        for target in (self.slots.prompt, self.slots.seed, *self.slots.images.values()):
            try:
                node = GraphNode.model_validate(graph_values[target.node])
                inputs = node.inputs.model_extra or {}
            except (KeyError, ValueError):
                inputs = {}
            if target.input not in inputs:
                raise ValueError("workflow slot target is invalid")
        return self


class ExecuteWorkflowRequest(BaseModel):
    workflow: dict[str, JsonValue]


class WorkflowDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")

    graph: WorkflowGraph


def parse_workflow_data(graph: object, slots: object) -> WorkflowData:
    return WorkflowData.model_validate({"graph": graph, "slots": slots})


def parse_workflow_document(payload: object) -> WorkflowGraph:
    return WorkflowDocument.model_validate({"graph": payload}).graph


def parse_slot_mapping(payload: object) -> WorkflowSlots:
    return WorkflowSlots.model_validate(payload)
