"""Manual smoke test: run a Volume-defined workflow on a real GPU via Modal. Costs GPU time; not run in CI.

Usage: python -I scripts/smoke.py <workflow-name> <output.png>
Slot names come from the workflow's slots file; fixtures are assigned to them in order.
"""

import base64
import sys
import time
from pathlib import Path

from app.main import ComfyExecutor, app
from app.domains.workflow.schemes.document import WorkflowSlots

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = sorted((ROOT / "test" / "fixtures").glob("image_*.png"))
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def slot_names(workflow: str) -> list[str]:
    return list(
        WorkflowSlots.model_validate_json((ROOT / "seed" / f"{workflow}.slots.json").read_text()).images
    )


def workflow_request(workflow: str) -> dict[str, object]:
    images = {
        slot: base64.b64encode(fixture.read_bytes()).decode()
        for slot, fixture in zip(slot_names(workflow), FIXTURES, strict=True)
    }
    return {
        "nodes": [
            {
                "id": "out",
                "type": "comfy_workflow",
                "inputs": {
                    "workflow": workflow,
                    "prompt": "photorealistic",
                    "seed": 1,
                    "images": images,
                },
            }
        ],
        "output": {"node": "out"},
    }


def main(workflow: str, destination: Path) -> None:
    started = time.monotonic()
    with app.run():
        result = ComfyExecutor().run.remote(workflow_request(workflow))
    assert result.startswith(PNG_SIGNATURE), "result is not a PNG"
    destination.write_bytes(result)
    print(
        f"ok: {len(result)} bytes in {time.monotonic() - started:.0f}s -> {destination}"
    )


if __name__ == "__main__":
    main(sys.argv[1], Path(sys.argv[2]))
