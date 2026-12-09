"""Request decoding and image validation."""

import base64
import binascii

from pydantic import ValidationError

from app.domains.comfy.schemes.request import GenerateRequest

MAX_IMAGE_BYTES = 8 * 1024 * 1024
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def is_png(data: bytes) -> bool:
    return (
        bool(data) and len(data) <= MAX_IMAGE_BYTES and data.startswith(PNG_SIGNATURE)
    )


def decode_image(role: str, encoded: str) -> bytes:
    try:
        image = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError(f"{role} image is not valid base64") from exc
    if not is_png(image):
        raise ValueError(f"{role} image must be a PNG no larger than 8 MiB")
    return image


def decode_request(raw: str) -> tuple[str, int, str, dict[str, bytes]]:
    try:
        request = GenerateRequest.model_validate_json(raw)
    except ValidationError as exc:
        errors = exc.errors()
        if any(error["type"] == "json_invalid" for error in errors):
            message = "request must be a JSON object"
        elif any(error["type"] == "extra_forbidden" for error in errors):
            message = "request fields are invalid"
        else:
            field = errors[0]["loc"][0] if errors and errors[0]["loc"] else None
            message = {
                "workflow": "unsupported workflow identifier",
                "prompt": "prompt is empty or too long",
                "seed": "seed must be an unsigned 64-bit integer",
                "images": "image slots are invalid or exceed the maximum",
            }.get(field, "request fields are invalid")
        raise ValueError(message) from exc
    images = {
        role: decode_image(role, encoded) for role, encoded in request.images.items()
    }
    return request.prompt.strip(), request.seed, request.workflow, images
