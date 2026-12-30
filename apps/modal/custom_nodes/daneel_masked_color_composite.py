from __future__ import annotations

import numpy as np
import torch
import torch.nn.functional as functional
from PIL import Image, ImageDraw, ImageOps


_FEATHER_PIXELS = 8
_MAX_HOLE_SPAN = 48
_MIN_FACE_SAMPLES = 32
_MIN_NECK_SAMPLES = 12
_NECK_BLEND_DEPTH = 24.0


def _small_enclosed_holes(inside: np.ndarray) -> np.ndarray:
    exterior = Image.fromarray(np.where(inside, 0, 255).astype(np.uint8))
    padded = ImageOps.expand(exterior, border=1, fill=255)
    ImageDraw.floodfill(padded, (0, 0), 128)
    enclosed = np.asarray(padded)[1:-1, 1:-1] == 255
    pending = set(zip(*np.nonzero(enclosed)))
    filled = np.zeros_like(inside)
    while pending:
        region = [pending.pop()]
        for y, x in region:
            for neighbor in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if neighbor in pending:
                    pending.remove(neighbor)
                    region.append(neighbor)
        ys, xs = zip(*region)
        if max(max(ys) - min(ys), max(xs) - min(xs)) < _MAX_HOLE_SPAN:
            filled[ys, xs] = True
    return filled


def _inward_weight(inside: np.ndarray) -> np.ndarray:
    remaining = inside.copy()
    depth = np.zeros(inside.shape, dtype=np.float32)
    for step in range(1, _FEATHER_PIXELS + 1):
        eroded = np.zeros_like(remaining)
        if remaining.shape[0] >= 3 and remaining.shape[1] >= 3:
            eroded[1:-1, 1:-1] = (
                remaining[:-2, :-2]
                & remaining[:-2, 1:-1]
                & remaining[:-2, 2:]
                & remaining[1:-1, :-2]
                & remaining[1:-1, 1:-1]
                & remaining[1:-1, 2:]
                & remaining[2:, :-2]
                & remaining[2:, 1:-1]
                & remaining[2:, 2:]
            )
        depth[remaining & ~eroded] = step
        remaining = eroded
        if not remaining.any():
            break
    depth[remaining] = _FEATHER_PIXELS
    return np.clip(depth / float(_FEATHER_PIXELS), 0.0, 1.0)


def _luminance(rgb: np.ndarray) -> np.ndarray:
    return rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def _neck_boundary_offset(
    base: np.ndarray, source: np.ndarray, color: np.ndarray
) -> tuple[np.ndarray, np.ndarray] | None:
    inside = color >= 0.95
    height, width = inside.shape
    occupied_rows = np.flatnonzero(inside.any(axis=1))
    if not occupied_rows.size:
        return None
    bottom = int(occupied_rows[-1])
    neck_band = max(4, round((bottom - int(occupied_rows[0])) * 0.075))
    boundary_y = np.full(width, -1, dtype=np.int32)
    offsets: list[np.ndarray] = []
    boundary_count = 0
    base_luminance = _luminance(base)
    source_luminance = _luminance(source)
    for x in range(width):
        rows = np.flatnonzero(inside[:, x])
        if not rows.size:
            continue
        y = int(rows[-1])
        if y < bottom - neck_band or y + 1 >= height:
            continue
        boundary_count += 1
        original_inside = base[y, x]
        original_outside = base[y + 1, x]
        generated_inside = source[y, x]
        base_chroma_delta = (original_inside - base_luminance[y, x]) - (
            original_outside - base_luminance[y + 1, x]
        )
        source_chroma_delta = (generated_inside - source_luminance[y, x]) - (
            original_inside - base_luminance[y, x]
        )
        if (
            abs(base_luminance[y, x] - base_luminance[y + 1, x]) > 0.18
            or float(np.linalg.norm(base_chroma_delta)) > 0.15
            or float(np.linalg.norm(source_chroma_delta)) > 0.20
        ):
            continue
        boundary_y[x] = y
        offsets.append(original_outside - generated_inside)

    if (
        len(offsets) < _MIN_NECK_SAMPLES
        or len(offsets) < boundary_count * 0.5
    ):
        return None
    offset_array = np.stack(offsets)
    offset = np.median(offset_array, axis=0)
    if float(np.max(np.median(np.abs(offset_array - offset), axis=0))) > 0.075:
        return None
    return np.clip(offset, -0.35, 0.35), boundary_y


def _blend_one(
    base: torch.Tensor,
    source: torch.Tensor,
    color_mask: torch.Tensor,
    detail_mask: torch.Tensor,
) -> torch.Tensor:
    base_np = base.detach().to(device="cpu", dtype=torch.float32).numpy()
    source_np = source.detach().to(device="cpu", dtype=torch.float32).numpy()
    color = color_mask.detach().to(device="cpu", dtype=torch.float32).numpy()
    detail = detail_mask.detach().to(device="cpu", dtype=torch.float32).numpy()
    union = np.maximum(color, detail)
    if not np.any(union):
        return base.clone()

    coverage = np.where(_small_enclosed_holes(union > 0.0), 1.0, union)
    correction = np.zeros_like(source_np)
    samples = color >= 0.95
    if int(samples.sum()) >= _MIN_FACE_SAMPLES:
        offset = np.clip(
            np.median(base_np[samples], axis=0) - np.median(source_np[samples], axis=0),
            -32.0 / 255.0,
            32.0 / 255.0,
        )
        correction = offset * (color * _inward_weight(color > 0.0))[..., None]

    boundary_match = _neck_boundary_offset(base_np, source_np, color)
    if boundary_match is not None:
        offset, boundary_y = boundary_match
        rows = np.arange(color.shape[0], dtype=np.int32)[:, None]
        depth = np.maximum(boundary_y[None, :] - rows, 0).astype(np.float32)
        fade_depth = max(_NECK_BLEND_DEPTH, np.count_nonzero(samples.any(axis=1)) * 0.35)
        blend = np.clip(depth / fade_depth, 0.0, 1.0)
        blend = 1.0 - blend * blend * (3.0 - 2.0 * blend)
        blend[:, boundary_y < 0] = 0.0
        padded = np.pad(blend, ((0, 0), (4, 4)))
        blend = np.lib.stride_tricks.sliding_window_view(padded, 9, axis=1).mean(axis=-1)
        correction = correction * (1.0 - blend[..., None]) + offset * (color * blend)[..., None]

    adjusted = np.clip(source_np + correction, 0.0, 1.0)

    alpha = coverage * _inward_weight(coverage > 0.0)
    result = base_np * (1.0 - alpha[..., None]) + adjusted * alpha[..., None]
    result = np.clip(result, 0.0, 1.0)
    result[coverage <= 0.0] = base_np[coverage <= 0.0]
    return torch.from_numpy(result).to(device=base.device, dtype=base.dtype)


class DaneelMaskedColorComposite:
    @classmethod
    def INPUT_TYPES(cls) -> dict[str, dict[str, tuple[str]]]:
        return {
            "required": {
                "destination": ("IMAGE",),
                "source": ("IMAGE",),
                "color_mask": ("MASK",),
                "detail_mask": ("MASK",),
            }
        }

    RETURN_TYPES = ("IMAGE",)
    FUNCTION = "composite"
    CATEGORY = "Daneel/image"

    def composite(
        self,
        destination: torch.Tensor,
        source: torch.Tensor,
        color_mask: torch.Tensor,
        detail_mask: torch.Tensor,
    ) -> tuple[torch.Tensor]:
        if destination.ndim != 4 or source.ndim != 4:
            raise ValueError("destination and source must be BHWC IMAGE tensors")
        if destination.shape[-1] != 3 or source.shape[-1] != 3:
            raise ValueError("destination and source must have three RGB channels")
        if destination.shape[0] != source.shape[0]:
            raise ValueError("destination and source batch sizes must match")
        if color_mask.ndim != 3 or detail_mask.ndim != 3:
            raise ValueError("masks must be BHW MASK tensors")
        expected = (destination.shape[0], destination.shape[1], destination.shape[2])
        if tuple(color_mask.shape) != expected or tuple(detail_mask.shape) != expected:
            raise ValueError("masks must match destination batch and spatial dimensions")
        if source.shape[1:3] != destination.shape[1:3]:
            source = functional.interpolate(
                source.permute(0, 3, 1, 2),
                size=destination.shape[1:3],
                mode="bilinear",
                align_corners=False,
            ).permute(0, 2, 3, 1)

        results = [
            _blend_one(destination[index], source[index], color_mask[index], detail_mask[index])
            for index in range(destination.shape[0])
        ]
        return (torch.stack(results),)


NODE_CLASS_MAPPINGS = {"DaneelMaskedColorComposite": DaneelMaskedColorComposite}
NODE_DISPLAY_NAME_MAPPINGS = {"DaneelMaskedColorComposite": "Daneel Masked Color Composite"}
