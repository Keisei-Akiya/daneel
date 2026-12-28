import base64
import os
import struct
import zlib
from pathlib import Path

import modal
import pytest

pytestmark = pytest.mark.skipif(
    os.environ.get("DANEEL_MODAL_INTEGRATION") != "1",
    reason="set DANEEL_MODAL_INTEGRATION=1 to run against deployed Modal (GPU cost)",
)

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
GRAPH = (Path(__file__).parent / "fixtures" / "two_images.json").read_text()


def chunk(kind: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + kind
        + data
        + struct.pack(">I", zlib.crc32(kind + data))
    )


def solid_png(size: int, rgb: tuple[int, int, int]) -> bytes:
    row = b"\x00" + bytes(rgb) * size
    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return (
        PNG_SIGNATURE
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(row * size))
        + chunk(b"IEND", b"")
    )


def encode(data: bytes) -> str:
    return base64.b64encode(data).decode()


def workflow(name: str, slots: dict[str, bytes]) -> dict[str, object]:
    inputs = {
        "workflow": name,
        "prompt": "test",
        "seed": 1,
        "images": {name: encode(image) for name, image in slots.items()},
    }
    return {
        "models": [
            {
                "repository": "Comfy-Org/Qwen-Image-Edit",
                "revision": "f68ace85e60b4a02a323e394253731947657b7d2",
                "path": "split_files/diffusion_models/qwen_image_edit_2509_fp8_e4m3fn.safetensors",
                "folder": "diffusion_models",
            }
        ],
        "nodes": [{"id": "n1", "type": "comfy_workflow", "inputs": inputs}],
        "output": {"node": "n1"},
    }


def test_two_images_in_produce_a_decodable_png() -> None:
    runner = modal.Function.from_name("daneel-exec", "run_comfy_recipe")
    out = runner.remote(
        workflow(
            GRAPH,
            {
                "image_1": solid_png(512, (200, 160, 140)),
                "image_2": solid_png(512, (40, 60, 160)),
            },
        )
    )
    assert out.startswith(PNG_SIGNATURE)
    width, height = struct.unpack(">II", out[16:24])
    assert width > 0 and height > 0


def test_invalid_image_is_rejected_without_generation() -> None:
    executor = modal.Cls.from_name("daneel-exec", "ComfyExecutor")()
    with pytest.raises(Exception, match="PNG|base64"):
        executor.run.remote(
            workflow(
                GRAPH,
                {"image_1": b"not a png", "image_2": solid_png(64, (0, 0, 0))},
            )
        )
