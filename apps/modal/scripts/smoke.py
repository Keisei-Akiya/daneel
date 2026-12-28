"""Manual smoke test: run a recipe graph on a real GPU via Modal. Costs GPU time; not run in CI.

Usage: python -I scripts/smoke.py <graph.json> <output.png>
"""

import base64
import sys
import time
from pathlib import Path

from app.main import ComfyExecutor, app

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = sorted((ROOT / "tests" / "fixtures").glob("image_*.png"))
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def workflow_request(graph: str) -> dict[str, object]:
    images = {
        f"image_{index}": base64.b64encode(fixture.read_bytes()).decode()
        for index, fixture in enumerate(FIXTURES, 1)
    }
    return {
        "nodes": [
            {
                "id": "out",
                "type": "comfy_workflow",
                "inputs": {
                    "workflow": graph,
                    "prompt": "photorealistic",
                    "seed": 1,
                    "images": images,
                },
            }
        ],
        "output": {"node": "out"},
    }


def main(graph_path: Path, destination: Path) -> None:
    started = time.monotonic()
    with app.run():
        result = ComfyExecutor().run.remote(workflow_request(graph_path.read_text()))
    assert result.startswith(PNG_SIGNATURE), "result is not a PNG"
    destination.write_bytes(result)
    print(
        f"ok: {len(result)} bytes in {time.monotonic() - started:.0f}s -> {destination}"
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
