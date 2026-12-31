"""Validated ComfyUI workflow and slot mapping schemas."""

from typing import Annotated

from pydantic import (
    model_validator,
    Field,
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
        "CLIPVisionLoader",
        "ControlNetLoader",
        "ControlNetApplyAdvanced",
        "EmptyLatentImage",
        "IPAdapterModelLoader",
        "IPAdapterAdvanced",
        "DWPreprocessor",
        "VAELoader",
        "ModelSamplingAuraFlow",
        "CFGNorm",
        "LoadImage",
        "CheckpointLoaderSimple",
        "CLIPTextEncode",
        "SAM3_Detect",
        "GrowMask",
        "SolidMask",
        "MaskToImage",
        "ImageCompositeMasked",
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
    """Start a generation with `workflow`, or ask for the result with `callId`."""

    workflow: dict[str, JsonValue] | None = None
    callId: str | None = Field(default=None, pattern=r"^fc-[A-Za-z0-9]+$")

    @model_validator(mode="after")
    def exactly_one(self) -> "ExecuteWorkflowRequest":
        if (self.workflow is None) == (self.callId is None):
            raise ValueError("exactly one of workflow or callId is required")
        return self
