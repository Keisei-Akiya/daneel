"""Validated request data for ComfyUI generation."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.domains.workflow.schemes.document import MAX_IMAGE_SLOTS, WORKFLOW_NAME_PATTERN

WorkflowIdentifier = Annotated[str, StringConstraints(pattern=WORKFLOW_NAME_PATTERN)]
PromptText = Annotated[str, StringConstraints(min_length=1, max_length=4000)]
ImageData = Annotated[
    str, StringConstraints(max_length=((8 * 1024 * 1024 + 2) // 3) * 4)
]


class GenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    workflow: WorkflowIdentifier
    prompt: PromptText
    seed: Annotated[int, Field(ge=0, le=0xFFFFFFFFFFFFFFFF)]
    images: Annotated[
        dict[WorkflowIdentifier, ImageData],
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
