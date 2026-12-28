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


class ComfyModel(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    repository: str
    revision: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{40}$")]
    path: str
    folder: str


COMFY_MODELS = (
    ComfyModel(
        repository="Comfy-Org/Qwen-Image-Edit",
        revision="f68ace85e60b4a02a323e394253731947657b7d2",
        path="split_files/diffusion_models/qwen_image_edit_2509_fp8_e4m3fn.safetensors",
        folder="diffusion_models",
    ),
    ComfyModel(
        repository="Comfy-Org/Qwen-Image",
        revision="1f12b17be14c89b026c51a91d67c32f84bb047bc",
        path="split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors",
        folder="text_encoders",
    ),
    ComfyModel(
        repository="Comfy-Org/Qwen-Image",
        revision="1f12b17be14c89b026c51a91d67c32f84bb047bc",
        path="split_files/vae/qwen_image_vae.safetensors",
        folder="vae",
    ),
    ComfyModel(
        repository="lightx2v/Qwen-Image-Lightning",
        revision="d468c534b360e0754c6bf9e38ed49e1e09cd2e2a",
        path="Qwen-Image-Lightning-4steps-V1.0.safetensors",
        folder="loras",
    ),
    ComfyModel(
        repository="Comfy-Org/sam3.1",
        revision="7bb8374780a725b4353ed31f3a9395c9742b5621",
        path="checkpoints/sam3.1_multiplex_fp16.safetensors",
        folder="checkpoints",
    ),
)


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
