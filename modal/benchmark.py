"""Sequential cold/warm benchmark runner for the deployed Modal function."""

from __future__ import annotations

import argparse
import base64
import json
import struct
import time
import zlib
from pathlib import Path
from typing import Callable

PROMPT = "Change the blue circle to orange; preserve all other details."


def _chunk(kind: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + kind
        + data
        + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    )


def make_input_png() -> bytes:
    """Create a deterministic 512x512 RGB image with two colored shapes."""
    width = height = 512
    rows = []
    for y in range(height):
        row = bytearray([0])
        for x in range(width):
            circle = (x - 170) ** 2 + (y - 256) ** 2 < 76**2
            square = 330 <= x < 430 and 200 <= y < 300
            row.extend((35, 110, 230) if circle else ((230, 70, 45) if square else (238, 238, 238)))
        rows.append(bytes(row))
    raw = b"".join(rows)
    return (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 2, 0, 0, 0))
        + _chunk(b"IDAT", zlib.compress(raw))
        + _chunk(b"IEND", b"")
    )


def run_benchmark(
    remote: Callable[[str], bytes], output_dir: str | Path, *, seeds=(17, 18)
) -> dict:
    if len(seeds) != 2 or seeds[0] == seeds[1]:
        raise ValueError("benchmark requires exactly two distinct seeds")
    destination = Path(output_dir)
    destination.mkdir(parents=True, exist_ok=True)
    source = make_input_png()
    (destination / "input.png").write_bytes(source)
    timings = []
    for stage, seed in zip(("cold", "warm"), seeds):
        request = json.dumps(
            {
                "prompt": PROMPT,
                "seed": int(seed),
                "image": base64.b64encode(source).decode("ascii"),
            },
            separators=(",", ":"),
        )
        started = time.perf_counter()
        output = remote(request)
        elapsed = time.perf_counter() - started
        if not isinstance(output, bytes) or not output.startswith(b"\x89PNG\r\n\x1a\n"):
            raise RuntimeError("remote callable did not return PNG bytes")
        (destination / f"output-{stage}.png").write_bytes(output)
        timings.append({"stage": stage, "seed": int(seed), "wall_seconds": elapsed})
    metrics = {
        "config": {
            "prompt": PROMPT,
            "input_width": 512,
            "input_height": 512,
            "seeds": [int(s) for s in seeds],
            "workflow": "workflow_api.json",
        },
        "timings": timings,
        "cost": None,
    }
    (destination / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", default="hermes-qwen-edit-issue28")
    parser.add_argument("--function", default="infer")
    parser.add_argument("--output", default="benchmark-results")
    parser.add_argument("--seeds", type=int, nargs=2, default=(17, 18))
    args = parser.parse_args()
    import modal

    remote = modal.Function.from_name(args.app, args.function).remote
    print(json.dumps(run_benchmark(remote, args.output, seeds=tuple(args.seeds)), indent=2))


if __name__ == "__main__":
    main()
