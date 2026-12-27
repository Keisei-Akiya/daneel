"""Validated ComfyUI workflow and slot mapping schemas."""

from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    JsonValue,
    StringConstraints,
    RootModel,
)

MAX_IMAGE_SLOTS = 4
SLOT_NAME_PATTERN = r"^[a-z0-9_-]{1,64}$"
MAX_GRAPH_CHARS = 65536
ALLOWED_CLASS_TYPES = frozenset(
    {
        "UNETLoader",
        "LoraLoaderModelOnly",
        "ImageScaleToTotalPixels",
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
SlotName = Annotated[str, StringConstraints(pattern=SLOT_NAME_PATTERN)]


class GraphNode(BaseModel):
    model_config = ConfigDict(extra="allow")

    class_type: str
    inputs: dict[str, JsonValue]


class WorkflowGraph(RootModel[dict[str, GraphNode]]):
    pass


class ExecuteWorkflowRequest(BaseModel):
    workflow: dict[str, JsonValue]
