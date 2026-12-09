import base64
import binascii

from pydantic import ValidationError

from app.domains.comfy.schemes.request import GenerateRequest
from app.domains.recipe.schemes.definition import (
    Recipe,
    RecipeNode,
    parse_recipe,
    parse_text_to_image_inputs,
)

ALLOWED_NODE_TYPES = ("text_to_image", "comfy_workflow")
MAX_IMAGE_BYTES = 8 * 1024 * 1024
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


class RecipeError(ValueError):
    pass


def _check_node_type(node: RecipeNode) -> None:
    if node.type not in ALLOWED_NODE_TYPES:
        raise RecipeError(f"node type not allowed: {node.type}")


def _check_image(role: str, encoded: str) -> None:
    try:
        image = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise RecipeError(f"{role} is not valid base64") from exc
    if not image or len(image) > MAX_IMAGE_BYTES or not image.startswith(PNG_SIGNATURE):
        raise RecipeError(f"{role} must be a PNG no larger than 8 MiB")


def _parsed(payload: object) -> Recipe:
    try:
        return parse_recipe(payload)
    except ValidationError as exc:
        raise RecipeError("recipe is invalid") from exc


def _output_node(recipe: Recipe) -> RecipeNode:
    ids = [node.id for node in recipe.nodes]
    if len(set(ids)) != len(ids):
        raise RecipeError("duplicate node id")
    tuple(map(_check_node_type, recipe.nodes))
    if recipe.output.node not in ids:
        raise RecipeError("output node missing")
    return recipe.nodes[ids.index(recipe.output.node)]


def output_node(payload: object) -> RecipeNode:
    return _output_node(_parsed(payload))


def validate(payload: object) -> dict[str, RecipeNode]:
    recipe = _parsed(payload)
    _output_node(recipe)
    return {node.id: node for node in recipe.nodes}


def plan(payload: object) -> dict[str, str | int]:
    node = _output_node(_parsed(payload))
    try:
        inputs = parse_text_to_image_inputs(node.inputs)
    except ValidationError as exc:
        raise RecipeError("text_to_image inputs are invalid") from exc
    return {
        "prompt": inputs.prompt,
        "seed": inputs.seed,
        "steps": min(inputs.steps, 50),
    }


def comfy_request(payload: object) -> GenerateRequest:
    node = _output_node(_parsed(payload))
    if node.type != "comfy_workflow":
        raise RecipeError("output node must be comfy_workflow")
    try:
        request = GenerateRequest.model_validate(node.inputs)
    except ValidationError as exc:
        raise RecipeError("comfy_workflow inputs are invalid") from exc
    tuple(map(lambda item: _check_image(item[0], item[1]), request.images.items()))
    return request.model_copy(update={"prompt": request.prompt.strip()})
