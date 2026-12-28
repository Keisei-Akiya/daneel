"""Pydantic schemas for ComfyUI requests and history responses."""

from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    RootModel,
    StringConstraints,
    field_validator,
)

from app.domains.workflow.schemes import MAX_GRAPH_CHARS, MAX_IMAGE_SLOTS, SlotName

OutputFilename = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_.-]{1,180}$")]


class ImageInfo(BaseModel):
    model_config = ConfigDict(extra="ignore")

    filename: OutputFilename
    subfolder: str = ""
    type: str = "output"

    @field_validator("subfolder")
    @classmethod
    def supported_subfolder(cls, value: str) -> str:
        if value != "":
            raise ValueError("ComfyUI returned an unsupported image location")
        return value

    @field_validator("type")
    @classmethod
    def supported_type(cls, value: str) -> str:
        if value != "output":
            raise ValueError("ComfyUI returned an unsupported image location")
        return value


class OutputNode(BaseModel):
    model_config = ConfigDict(extra="ignore")

    images: list[ImageInfo] = Field(default_factory=list)


class HistoryStatus(BaseModel):
    status_str: str


class HistoryEntry(BaseModel):
    status: HistoryStatus
    outputs: dict[str, OutputNode]


class HistoryResponse(RootModel[dict[str, HistoryEntry]]):
    pass


class UploadResponse(BaseModel):
    name: str


class PromptResponse(BaseModel):
    prompt_id: str


GraphText = Annotated[str, StringConstraints(max_length=MAX_GRAPH_CHARS)]
PromptText = Annotated[str, StringConstraints(min_length=1, max_length=4000)]
ImageData = Annotated[
    str, StringConstraints(max_length=((8 * 1024 * 1024 + 2) // 3) * 4)
]


class GenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    workflow: GraphText
    prompt: PromptText
    seed: Annotated[int, Field(ge=0, le=0xFFFFFFFFFFFFFFFF)]
    images: Annotated[
        dict[SlotName, ImageData],
        Field(min_length=1, max_length=MAX_IMAGE_SLOTS),
    ]

    @field_validator("prompt")
    @classmethod
    def prompt_is_not_blank(cls, prompt: str) -> str:
        if not prompt.strip():
            raise ValueError("prompt is empty or too long")
        return prompt

    @field_validator("seed", mode="before")
    @classmethod
    def reject_boolean_seed(cls, seed: object) -> object:
        if isinstance(seed, bool):
            raise ValueError("seed must be an unsigned 64-bit integer")
        return seed
