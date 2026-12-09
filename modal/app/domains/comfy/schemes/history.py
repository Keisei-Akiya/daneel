"""Pydantic schemas for ComfyUI history responses."""

from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    RootModel,
    StringConstraints,
    field_validator,
)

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
