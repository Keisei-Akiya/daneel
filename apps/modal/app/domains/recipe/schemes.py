"""Recipe documents and the inputs of the built-in text_to_image node."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, JsonValue, StrictInt, StrictStr


class RecipeNode(BaseModel):
    id: StrictStr
    type: StrictStr
    inputs: dict[str, JsonValue] = Field(default_factory=dict)


class RecipeOutput(BaseModel):
    node: StrictStr


class Recipe(BaseModel):
    nodes: Annotated[list[RecipeNode], Field(min_length=1)]
    output: RecipeOutput


class TextToImageInputs(BaseModel):
    model_config = ConfigDict(extra="ignore")

    prompt: Annotated[StrictStr, Field(min_length=1)]
    seed: Annotated[StrictInt, Field(ge=0)] = 0
    steps: Annotated[StrictInt, Field(ge=1)] = 30


def parse_recipe(payload: object) -> Recipe:
    return Recipe.model_validate(payload)


def parse_text_to_image_inputs(payload: object) -> TextToImageInputs:
    return TextToImageInputs.model_validate(payload)
