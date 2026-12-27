import base64
import json

import pytest

from hypothesis import given
from hypothesis import strategies as st

from app.domains.comfy.core.request import MAX_IMAGE_BYTES, decode_request
from app.domains.comfy.schemes import GenerateRequest
from app.domains.workflow.schemes import MAX_GRAPH_CHARS

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def encode(data: bytes) -> str:
    return base64.b64encode(data).decode()


def request(**overrides: object) -> str:
    base = {
        "workflow": "{}",
        "prompt": "p",
        "seed": 1,
        "images": {
            "image_1": encode(PNG_SIGNATURE + b"a"),
            "image_2": encode(PNG_SIGNATURE + b"b"),
        },
    }
    return json.dumps({**base, **overrides})


def accepts(raw: object) -> bool:
    try:
        decode_request(str(raw))
    except ValueError:
        return False
    return True


png_bytes = st.binary(max_size=2048).map(lambda tail: PNG_SIGNATURE + tail)
prompts = st.text(min_size=1, max_size=4000).filter(lambda text: text.strip())
seeds = st.integers(min_value=0, max_value=0xFFFFFFFFFFFFFFFF)


@given(st.one_of(st.text(), st.binary(), st.none(), st.integers()))
def test_arbitrary_input_never_raises_anything_but_value_error(raw: object) -> None:
    accepts(raw)


@given(prompts, seeds, png_bytes, png_bytes)
def test_valid_request_round_trips_to_the_original_images(
    prompt: str, seed: int, image_1: bytes, image_2: bytes
) -> None:
    got_prompt, got_seed, _, images = decode_request(
        request(
            prompt=prompt,
            seed=seed,
            images={"image_1": encode(image_1), "image_2": encode(image_2)},
        )
    )
    assert (got_prompt, got_seed) == (prompt.strip(), seed)
    assert images == {"image_1": image_1, "image_2": image_2}


@given(st.binary(max_size=64).filter(lambda data: not data.startswith(PNG_SIGNATURE)))
def test_non_png_image_is_always_rejected(data: bytes) -> None:
    assert not accepts(
        request(images={"image_1": encode(data), "image_2": encode(PNG_SIGNATURE)})
    )
    assert not accepts(
        request(images={"image_1": encode(PNG_SIGNATURE), "image_2": encode(data)})
    )


@given(
    st.one_of(st.integers(max_value=-1), st.integers(min_value=0x1_0000_0000_0000_0000))
)
def test_out_of_range_seed_is_always_rejected(seed: int) -> None:
    assert not accepts(request(seed=seed))


def test_image_over_the_size_limit_is_rejected() -> None:
    oversized = PNG_SIGNATURE + b"\x00" * MAX_IMAGE_BYTES
    assert not accepts(
        request(images={"image_1": encode(oversized), "image_2": encode(PNG_SIGNATURE)})
    )


def test_oversized_graph_is_rejected() -> None:
    assert not accepts(request(workflow="x" * (MAX_GRAPH_CHARS + 1)))


@pytest.mark.parametrize("field", ["images", "prompt", "seed", "workflow"])
def test_missing_field_is_rejected(field: str) -> None:
    body = GenerateRequest.model_validate_json(request()).model_dump()
    del body[field]
    assert not accepts(json.dumps(body))


def test_slot_count_and_names_are_bounded() -> None:
    slots = {f"image{i}": encode(PNG_SIGNATURE) for i in range(5)}
    assert not accepts(request(images=slots))
    assert accepts(request(images={"image_1": encode(PNG_SIGNATURE)}))
