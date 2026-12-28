"""Recipe documents and the inputs of the built-in text_to_image node."""

from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    StrictInt,
    StrictStr,
    field_validator,
    model_validator,
)

from app.domains.comfy.schemes import ModelDeclaration


class RecipeNode(BaseModel):
    id: StrictStr
    type: StrictStr
    inputs: dict[str, JsonValue] = Field(default_factory=dict)


class RecipeOutput(BaseModel):
    node: StrictStr


class Recipe(BaseModel):
    nodes: Annotated[list[RecipeNode], Field(min_length=1)]
    output: RecipeOutput
    models: list[ModelDeclaration] = Field(default_factory=list)

    @field_validator("models")
    @classmethod
    def unique_model_destinations(
        cls, models: list[ModelDeclaration]
    ) -> list[ModelDeclaration]:
        destinations = [
            (model.folder, model.path.rsplit("/", 1)[-1]) for model in models
        ]
        if len(destinations) != len(set(destinations)):
            raise ValueError("model destination is declared more than once")
        return models

    @model_validator(mode="after")
    def comfy_workflow_requires_models(self) -> "Recipe":
        output = next(node for node in self.nodes if node.id == self.output.node)
        if output.type == "comfy_workflow" and not self.models:
            raise ValueError("comfy_workflow recipes must declare their models")
        return self


class TextToImageInputs(BaseModel):
    model_config = ConfigDict(extra="ignore")

    prompt: Annotated[StrictStr, Field(min_length=1)]
    seed: Annotated[StrictInt, Field(ge=0)] = 0
    steps: Annotated[StrictInt, Field(ge=1)] = 30


def parse_recipe(payload: object) -> Recipe:
    return Recipe.model_validate(payload)


def parse_text_to_image_inputs(payload: object) -> TextToImageInputs:
    return TextToImageInputs.model_validate(payload)
