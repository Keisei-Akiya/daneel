"""ComfyUI result inspection."""

import re
from collections.abc import Mapping

from app.domains.comfy.schemes.history import HistoryEntry


def check_prompt_id(prompt_id: object) -> str:
    if not isinstance(prompt_id, str) or not re.fullmatch(
        r"[A-Za-z0-9_-]{1,100}", prompt_id
    ):
        raise RuntimeError("ComfyUI returned an invalid prompt identifier")
    return prompt_id


def extract_image(history: Mapping[str, HistoryEntry], prompt_id: str) -> str:
    try:
        entry = history[prompt_id]
        if entry.status.status_str != "success":
            raise ValueError("ComfyUI workflow did not succeed")
        image = next(image for node in entry.outputs.values() for image in node.images)
        filename = image.filename
        subfolder = image.subfolder
        kind = image.type
    except (KeyError, StopIteration, TypeError, AttributeError) as exc:
        raise ValueError("ComfyUI returned no image output") from exc
    if subfolder != "" or kind != "output":
        raise ValueError("ComfyUI returned an unsupported image location")
    return filename
