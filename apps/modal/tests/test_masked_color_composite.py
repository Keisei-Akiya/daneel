from pathlib import Path

import pytest
import torch

from app.domains.comfy.core.graph import parse_graph
from app.domains.workflow.schemes import ALLOWED_CLASS_TYPES
from custom_nodes.daneel_masked_color_composite import DaneelMaskedColorComposite


def _images(height: int = 40, width: int = 40) -> tuple[torch.Tensor, torch.Tensor]:
    destination = torch.full((1, height, width, 3), 0.2)
    source = torch.full((1, height, width, 3), 0.8)
    return destination, source


def _mask(height: int = 40, width: int = 40) -> torch.Tensor:
    return torch.zeros((1, height, width))


def _composite(
    destination: torch.Tensor,
    source: torch.Tensor,
    color: torch.Tensor,
    detail: torch.Tensor,
) -> torch.Tensor:
    return DaneelMaskedColorComposite().composite(destination, source, color, detail)[0]


def test_small_enclosed_hole_is_filled() -> None:
    destination, source = _images()
    mask = _mask()
    mask[:, 4:36, 4:36] = 1.0
    mask[:, 18:22, 18:22] = 0.0
    result = _composite(destination, source, mask, _mask())
    assert torch.all(result[0, 19, 19] > destination[0, 19, 19])


def test_pixels_outside_union_are_preserved_exactly() -> None:
    destination, source = _images()
    color = _mask()
    detail = _mask()
    color[:, 15:25, 15:25] = 1.0
    result = _composite(destination, source, color, detail)
    outside = (color[0] == 0) & (detail[0] == 0)
    assert torch.equal(result[0][outside], destination[0][outside])


def test_source_is_bilinearly_resized_to_destination() -> None:
    destination, _ = _images(16, 20)
    source = torch.zeros((1, 8, 10, 3))
    source[:, :, 5:, :] = 1.0
    color = _mask(16, 20)
    color[:, 4:12, 4:16] = 1.0
    result = _composite(destination, source, color, _mask(16, 20))
    assert result.shape == destination.shape
    assert torch.all(result[0, 8, 14] > destination[0, 8, 14])


def test_color_match_only_applies_under_color_mask() -> None:
    destination, source = _images()
    color = _mask()
    color[:, 10:30, 10:30] = 1.0
    detail = _mask()
    detail[:, 10:30, 10:30] = 1.0
    result = _composite(destination, source, color, detail)
    assert result[0, 20, 20, 0] < 0.8
    assert result[0, 20, 20, 0] > destination[0, 20, 20, 0]


def test_empty_mask_is_noop() -> None:
    destination, source = _images()
    result = _composite(destination, source, _mask(), _mask())
    assert torch.equal(result, destination)


def test_registration_and_existing_graph_compatibility() -> None:
    assert "DaneelMaskedColorComposite" in ALLOWED_CLASS_TYPES
    assert "ImageCompositeMasked" in ALLOWED_CLASS_TYPES
    assert parse_graph((Path(__file__).parent / "fixtures/two_images.json").read_text()).root
    inputs = DaneelMaskedColorComposite.INPUT_TYPES()["required"]
    assert tuple(inputs) == ("destination", "source", "color_mask", "detail_mask")
    assert DaneelMaskedColorComposite.RETURN_TYPES == ("IMAGE",)


def test_mask_spatial_mismatch_is_rejected() -> None:
    destination, source = _images()
    with pytest.raises(ValueError, match="masks must match"):
        _composite(destination, source, _mask(20, 20), _mask())
