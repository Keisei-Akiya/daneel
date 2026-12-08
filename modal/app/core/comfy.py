"""Pure rules for the checked-in two-image ComfyUI graph."""

import base64
import binascii
import copy
import json
import re

MAX_IMAGE_BYTES = 8 * 1024 * 1024
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
FACE_FILENAME = "daneel-face.png"
CLOTHES_POSE_FILENAME = "daneel-clothes-pose.png"
REQUEST_FIELDS = {"workflow", "prompt", "seed", "face", "clothes_pose"}


def is_png(data):
    return bool(data) and len(data) <= MAX_IMAGE_BYTES and data.startswith(PNG_SIGNATURE)


def decode_image(role, encoded):
    if not isinstance(encoded, str) or len(encoded) > ((MAX_IMAGE_BYTES + 2) // 3) * 4:
        raise ValueError(f"{role} image must be bounded base64 data")
    try:
        image = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError(f"{role} image is not valid base64") from exc
    if not is_png(image):
        raise ValueError(f"{role} image must be a PNG no larger than 8 MiB")
    return image


def decode_request(raw):
    try:
        request = json.loads(raw)
    except (TypeError, json.JSONDecodeError) as exc:
        raise ValueError("request must be a JSON object") from exc
    if not isinstance(request, dict) or set(request) != REQUEST_FIELDS:
        raise ValueError("request fields are invalid")
    if request["workflow"] != "face_clothes_pose":
        raise ValueError("unsupported workflow identifier")
    prompt, seed = request["prompt"], request["seed"]
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 4000:
        raise ValueError("prompt is empty or too long")
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed <= 0xFFFFFFFFFFFFFFFF:
        raise ValueError("seed must be an unsigned 64-bit integer")
    images = {role: decode_image(role, request[role]) for role in ("face", "clothes_pose")}
    return prompt.strip(), seed, images


def build_workflow(template, prompt, seed):
    graph = copy.deepcopy(template)
    graph["111"]["inputs"]["prompt"] = prompt
    graph["3"]["inputs"]["seed"] = seed
    graph["78"]["inputs"]["image"] = FACE_FILENAME
    graph["79"]["inputs"]["image"] = CLOTHES_POSE_FILENAME
    return graph


def check_prompt_id(prompt_id):
    if not isinstance(prompt_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", prompt_id):
        raise RuntimeError("ComfyUI returned an invalid prompt identifier")
    return prompt_id


def extract_image(history, prompt_id):
    try:
        entry = history[prompt_id]
        if entry["status"]["status_str"] != "success":
            raise ValueError("ComfyUI workflow did not succeed")
        image = next(image for node in entry["outputs"].values() for image in node.get("images", []))
        filename = image["filename"]
        subfolder = image.get("subfolder", "")
        kind = image.get("type", "output")
    except (KeyError, StopIteration, TypeError, AttributeError) as exc:
        raise ValueError("ComfyUI returned no image output") from exc
    if not isinstance(filename, str) or not re.fullmatch(r"[A-Za-z0-9_.-]{1,180}", filename):
        raise ValueError("ComfyUI returned an unsafe output filename")
    if subfolder != "" or kind != "output":
        raise ValueError("ComfyUI returned an unsupported image location")
    return filename
