"""Validated ComfyUI workflow and slot mapping schemas."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

MAX_IMAGE_SLOTS = 4
WORKFLOW_NAME_PATTERN = r"^[a-z0-9_-]{1,64}$"
ALLOWED_CLASS_TYPES = frozenset({
    "UNETLoader", "CLIPLoader", "VAELoader", "ModelSamplingAuraFlow", "CFGNorm",
    "LoadImage", "VAEEncode", "TextEncodeQwenImageEditPlus", "KSampler", "VAEDecode", "SaveImage",
})
WorkflowName = Annotated[str, StringConstraints(pattern=WORKFLOW_NAME_PATTERN)]


class SlotTarget(BaseModel):
    model_config = ConfigDict(extra="forbid")

    node: str
    input: str


class WorkflowSlots(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: SlotTarget
    seed: SlotTarget
    images: Annotated[dict[WorkflowName, SlotTarget], Field(min_length=1, max_length=MAX_IMAGE_SLOTS)]

    @model_validator(mode="after")
    def targets_are_unique(self) -> "WorkflowSlots":
        targets = (self.prompt, self.seed, *self.images.values())
        if len({(target.node, target.input) for target in targets}) != len(targets):
            raise ValueError("workflow slot targets must be unique")
        return self


class WorkflowData(BaseModel):
    graph: dict[str, dict[str, object]]
    slots: WorkflowSlots

    @field_validator("graph")
    @classmethod
    def validate_graph(cls, graph: dict[str, dict[str, object]]) -> dict[str, dict[str, object]]:
        if not graph:
            raise ValueError("ComfyUI workflow graph is invalid")
        if any(node.get("class_type") not in ALLOWED_CLASS_TYPES for node in graph.values()):
            raise ValueError("ComfyUI workflow contains a disallowed class_type")
        return graph

    @model_validator(mode="after")
    def validate_slot_references(self) -> "WorkflowData":
        targets = (self.slots.prompt, self.slots.seed, *self.slots.images.values())
        for target in targets:
            node = self.graph.get(target.node)
            inputs = node.get("inputs") if node is not None else None
            if not isinstance(inputs, dict) or target.input not in inputs:
                raise ValueError("workflow slot target is invalid")
        return self


class WorkflowDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")

    graph: dict[str, dict[str, object]]


def parse_workflow_data(graph: object, slots: object) -> WorkflowData:
    return WorkflowData.model_validate({"graph": graph, "slots": slots})


def parse_workflow_document(payload: object) -> dict[str, dict[str, object]]:
    return WorkflowDocument.model_validate({"graph": payload}).graph


def parse_slot_mapping(payload: object) -> WorkflowSlots:
    return WorkflowSlots.model_validate(payload)
