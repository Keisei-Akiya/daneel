"""Bounded execution of the checked-in two-image ComfyUI graph."""

import base64
import binascii
import copy
import itertools
import json
import re
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

MAX_IMAGE_BYTES = 8 * 1024 * 1024
COMFY_INPUT = Path("/root/comfy/input")
COMFY_OUTPUT = Path("/root/comfy/output")
WORKFLOW_PATH = Path(__file__).with_name("workflow_api_2_images.json")


def _unlink(path):
    if path is not None:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass


def _decode_image(role, encoded):
    if not isinstance(encoded, str) or len(encoded) > ((MAX_IMAGE_BYTES + 2) // 3) * 4:
        raise ValueError(f"{role} image must be bounded base64 data")
    try:
        image = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError(f"{role} image is not valid base64") from exc
    if not image or len(image) > MAX_IMAGE_BYTES or not image.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError(f"{role} image must be a PNG no larger than 8 MiB")
    return image


def decode_request(raw):
    try:
        request = json.loads(raw)
    except (TypeError, json.JSONDecodeError) as exc:
        raise ValueError("request must be a JSON object") from exc
    if not isinstance(request, dict) or set(request) != {"workflow", "prompt", "seed", "face", "clothes_pose"}:
        raise ValueError("request fields are invalid")
    if request["workflow"] != "face_clothes_pose":
        raise ValueError("unsupported workflow identifier")
    prompt, seed = request["prompt"], request["seed"]
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 4000:
        raise ValueError("prompt is empty or too long")
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed <= 0xFFFFFFFFFFFFFFFF:
        raise ValueError("seed must be an unsigned 64-bit integer")
    images = {role: _decode_image(role, request[role]) for role in ("face", "clothes_pose")}
    return prompt.strip(), seed, images


def build_workflow(prompt, seed):
    graph = copy.deepcopy(json.loads(WORKFLOW_PATH.read_text()))
    graph["111"]["inputs"]["prompt"] = prompt
    graph["3"]["inputs"]["seed"] = seed
    graph["78"]["inputs"]["image"] = "daneel-face.png"
    graph["79"]["inputs"]["image"] = "daneel-clothes-pose.png"
    return graph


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


def upload_and_generate(raw, base_url="http://127.0.0.1:8188", *, deadline=None, process_alive=lambda: True):
    prompt, seed, images = decode_request(raw)
    graph = build_workflow(prompt, seed)
    target = base_url.rstrip("/")
    if target != "http://127.0.0.1:8188":
        raise ValueError("ComfyUI endpoint must be localhost")
    deadline = deadline or time.monotonic() + 540

    def remaining(cap=30):
        seconds = min(cap, deadline - time.monotonic())
        if seconds <= 0:
            raise TimeoutError("ComfyUI invocation deadline exceeded")
        return seconds

    def upload(image, filename):
        boundary = uuid.uuid4().hex
        body = (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{filename}"\r\nContent-Type: image/png\r\n\r\n'.encode() + image + f'\r\n--{boundary}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{boundary}--\r\n'.encode())
        request = urllib.request.Request(target + "/upload/image", body, {"Content-Type": f"multipart/form-data; boundary={boundary}"})
        with urllib.request.urlopen(request, timeout=remaining()) as response:
            result = json.load(response)
        if result.get("name") != filename:
            raise RuntimeError("ComfyUI upload returned unexpected filename")

    paths = (COMFY_INPUT / "daneel-face.png", COMFY_INPUT / "daneel-clothes-pose.png")
    output_path = None
    prompt_id = None
    try:
        tuple(map(upload, images.values(), ("daneel-face.png", "daneel-clothes-pose.png")))
        submit = urllib.request.Request(target + "/prompt", json.dumps({"prompt": graph, "client_id": str(uuid.uuid4())}).encode(), {"Content-Type": "application/json"})
        with urllib.request.urlopen(submit, timeout=remaining()) as response:
            prompt_id = json.load(response).get("prompt_id")
        if not isinstance(prompt_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", prompt_id):
            raise RuntimeError("ComfyUI returned an invalid prompt identifier")
        def poll(_):
            if not process_alive():
                raise RuntimeError("ComfyUI worker exited")
            with urllib.request.urlopen(target + "/history/" + urllib.parse.quote(prompt_id), timeout=remaining()) as response:
                history = json.load(response)
            if prompt_id not in history:
                time.sleep(min(1, remaining()))
                return None
            nonlocal output_path
            filename = extract_image(history, prompt_id)
            output_path = COMFY_OUTPUT / filename
            query = urllib.parse.urlencode({"filename": filename, "subfolder": "", "type": "output"})
            with urllib.request.urlopen(target + "/view?" + query, timeout=remaining()) as response:
                result = response.read(MAX_IMAGE_BYTES + 1)
            if len(result) > MAX_IMAGE_BYTES or not result.startswith(b"\x89PNG\r\n\x1a\n"):
                raise RuntimeError("ComfyUI returned invalid or oversized PNG")
            return result

        found = next(filter(None, map(poll, itertools.takewhile(lambda _: time.monotonic() < deadline, itertools.count()))), None)
        if found is not None:
            return found
        raise TimeoutError("ComfyUI generation timed out")
    finally:
        tuple(map(_unlink, (*paths, output_path)))
        if prompt_id:
            try:
                request = urllib.request.Request(target + "/history/" + urllib.parse.quote(prompt_id), method="DELETE")
                with urllib.request.urlopen(request, timeout=2):
                    pass
            except Exception:  # noqa: BLE001, S110 - 後始末の失敗は握りつぶす
                pass
