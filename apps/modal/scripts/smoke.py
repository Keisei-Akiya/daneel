"""Manual smoke test for recipe-declared models on Modal.

Usage: python -I scripts/smoke.py <recipe.json> <output.png>
"""

import base64
import sys
import time
from pathlib import Path

from app.domains.recipe.schemes import Recipe
from app.main import app, run_comfy_recipe

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = sorted((ROOT / "tests" / "fixtures").glob("image_*.png"))
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def workflow_request(recipe: dict) -> dict[str, object]:
    images = {
        f"image_{index}": base64.b64encode(fixture.read_bytes()).decode()
        for index, fixture in enumerate(FIXTURES, 1)
    }
    node = recipe["workflow"]["nodes"][0]
    return {
        "models": recipe["models"],
        "nodes": [
            {
                "id": node["id"],
                "type": node["type"],
                "inputs": {
                    **node["inputs"],
                    "prompt": "photorealistic",
                    "seed": 1,
                    "images": images,
                },
            }
        ],
        "output": recipe["workflow"]["output"],
    }


def main(recipe_path: Path, destination: Path) -> None:
    started = time.monotonic()
    recipe = Recipe.model_validate_json(recipe_path.read_bytes())
    with app.run():
        result = run_comfy_recipe.remote(workflow_request(recipe.model_dump()))
    assert result.startswith(PNG_SIGNATURE), "result is not a PNG"
    destination.write_bytes(result)
    print(
        f"ok: {len(result)} bytes in {time.monotonic() - started:.0f}s -> {destination}"
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
