"""Fixed Qwen-Image-Edit-2509 ComfyUI API workflow and bounded invocation helpers."""

from __future__ import annotations

import base64
import binascii
import copy
import json
import os
import re
import struct
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_PROMPT_CHARS = 4000
FILENAME = "issue28-input.png"
IMAGE_FILENAMES = {
    "image": FILENAME,
    "face": "issue28-face.png",
    "clothes_pose": "issue28-clothes_pose.png",
    "clothes": "issue28-clothes.png",
    "pose": "issue28-pose.png",
}
WORKFLOW_PATH = Path(
    os.environ.get("QWEN_EDIT_WORKFLOW", str(Path(__file__).with_name("workflow_api.json")))
)
COMFY_INPUT = Path("/root/comfy/input")
COMFY_OUTPUT = Path("/root/comfy/output")
OUTPAINT_MAX_TOP = 1024
OUTPAINT_MIN_TOP = 768
OUTPAINT_TARGET_TOP = 960
OUTPAINT_MAX_DIMENSION = 2048
OUTPAINT_MAX_PIXELS = 2_000_000
SCALE_TOTAL_PIXELS = 1024 * 1024
OUTPAINT_RESOLUTION_STEPS = 16  # Keep the padded canvas aligned with the VAE's spatial ratio.
TWO_IMAGE_PROMPT_PREFIX = (
    "The person in image 2 wearing exactly the clothing, outfit, pose, body, hands from image 1. "
    "Use only the facial identity, expression and hair from image 2. Ignore all clothing and accessories in image 2. "
    "The background, environment and lighting must match image 1 exactly."
)


def comfy_scaled_dimensions(
    width: int, height: int, resolution_steps: int = OUTPAINT_RESOLUTION_STEPS
) -> tuple[int, int]:
    """Mirror ImageScaleToTotalPixels for this graph's total pixels and step size."""
    if width < 1 or height < 1 or resolution_steps < 1:
        raise ValueError("image dimensions and resolution steps must be nonzero")
    scale = (SCALE_TOTAL_PIXELS / (width * height)) ** 0.5
    return (
        round(width * scale / resolution_steps) * resolution_steps,
        round(height * scale / resolution_steps) * resolution_steps,
    )


def auto_outpaint_top(image_data: bytes) -> int:
    """Maximize safe headroom while keeping Comfy's scaled canvas aligned and bounded."""
    if (
        len(image_data) < 24
        or image_data[:8] != bytes.fromhex("89504e470d0a1a0a")
        or image_data[12:16] != b"IHDR"
    ):
        raise ValueError("top outpainting requires a PNG with a valid IHDR")
    width, height = struct.unpack(">II", image_data[16:24])
    if width < 1 or height < 1:
        raise ValueError("top outpainting requires nonzero image dimensions")
    scaled_width, scaled_height = comfy_scaled_dimensions(width, height)
    # Use a near-width extension so a complete head can fit; cap it against both
    # Comfy's dimension/pixel limits before padding. Keep the canvas VAE-aligned.
    safe_by_dimension = (OUTPAINT_MAX_DIMENSION - scaled_height) // OUTPAINT_RESOLUTION_STEPS
    safe_by_pixels = (
        OUTPAINT_MAX_PIXELS // scaled_width - scaled_height
    ) // OUTPAINT_RESOLUTION_STEPS
    top = min(
        OUTPAINT_TARGET_TOP,
        OUTPAINT_MAX_TOP,
        safe_by_dimension * OUTPAINT_RESOLUTION_STEPS,
        safe_by_pixels * OUTPAINT_RESOLUTION_STEPS,
    )
    if top < OUTPAINT_MIN_TOP:
        raise ValueError(
            "source leaves insufficient safe canvas for a complete head under safety limits"
        )
    padded_height = scaled_height + top
    if max(scaled_width, padded_height) > OUTPAINT_MAX_DIMENSION:
        raise ValueError("top outpainting dimensions exceed the 2048-pixel safety limit")
    if scaled_width * padded_height > OUTPAINT_MAX_PIXELS:
        raise ValueError("top outpainting canvas exceeds the 2-megapixel safety limit")
    return top


def workflow_template(
    image_roles: frozenset[str] | None = None, *, outpaint_top: bool = False
) -> dict[str, dict[str, Any]]:
    """Return a fresh copy of the checked-in API graph for this fixed input shape."""
    paths = {
        frozenset({"face", "clothes_pose"}): WORKFLOW_PATH.with_name("workflow_api_2_images.json"),
        frozenset({"face", "clothes", "pose"}): WORKFLOW_PATH.with_name(
            "workflow_api_3_images.json"
        ),
    }
    path = WORKFLOW_PATH
    if outpaint_top:
        if image_roles != frozenset({"face", "clothes_pose"}):
            raise ValueError("top outpainting requires face and clothes_pose images")
        path = WORKFLOW_PATH.with_name("workflow_api_outpaint_top.json")
    elif image_roles is not None and image_roles in paths:
        path = paths[image_roles]
    return json.loads(path.read_text())


@dataclass(frozen=True)
class Request:
    prompt: str
    seed: int
    images: dict[str, bytes]
    outpaint_top: bool = False

    @property
    def image(self) -> bytes:
        """Compatibility accessor for the legacy one-image request."""
        return self.images["image"]


def decode_request(raw: str) -> Request:
    try:
        obj = json.loads(raw)
    except (TypeError, json.JSONDecodeError) as exc:
        raise ValueError("request must be a JSON object") from exc
    if not isinstance(obj, dict):
        raise ValueError("request must be a JSON object")
    base = {"prompt", "seed"}
    keys = set(obj)
    role_sets = (
        {"face_image", "clothes_pose_image"},
        {"face_image", "clothes_image", "pose_image"},
    )
    outpaint_top = obj.get("outpaint_top", False)
    if not isinstance(outpaint_top, bool):
        raise ValueError("outpaint_top must be a boolean")
    two_image_keys = base | role_sets[0]
    if keys == base | {"image"}:
        encoded_images = {"image": obj["image"]}
    elif keys == two_image_keys or keys == two_image_keys | {"outpaint_top"}:
        encoded_images = {
            key.removesuffix("_image"): value
            for key, value in obj.items()
            if key not in base | {"outpaint_top"}
        }
    elif any(keys == base | role_set for role_set in role_sets[1:]):
        encoded_images = {
            key.removesuffix("_image"): value for key, value in obj.items() if key not in base
        }
    else:
        raise ValueError("request must contain legacy image or complete face/clothes/pose roles")
    prompt, seed = obj["prompt"], obj["seed"]
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > MAX_PROMPT_CHARS:
        raise ValueError("prompt is empty or too long")
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed <= 0xFFFFFFFFFFFFFFFF:
        raise ValueError("seed must be an unsigned 64-bit integer")
    images: dict[str, bytes] = {}
    encoded_limit = ((MAX_IMAGE_BYTES + 2) // 3) * 4
    for role, encoded in encoded_images.items():
        if not isinstance(encoded, str) or len(encoded) > encoded_limit:
            raise ValueError(f"{role} image must be bounded base64 data")
        try:
            data = base64.b64decode(encoded, validate=True)
        except (ValueError, binascii.Error) as exc:
            raise ValueError(f"{role} image is not valid base64") from exc
        if not data or len(data) > MAX_IMAGE_BYTES or not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError(f"{role} image must be a PNG no larger than 8 MiB")
        images[role] = data
    return Request(prompt.strip(), seed, images, outpaint_top)


def build_workflow(request: Request) -> dict[str, dict[str, Any]]:
    roles = set(request.images)
    if roles not in ({"image"}, {"face", "clothes_pose"}, {"face", "clothes", "pose"}):
        raise ValueError("request has an unsupported image role set")
    graph = copy.deepcopy(workflow_template(frozenset(roles), outpaint_top=request.outpaint_top))
    if request.outpaint_top:
        graph["83"]["inputs"]["top"] = auto_outpaint_top(request.images["clothes_pose"])
    graph["111"]["inputs"]["prompt"] = (
        "Extend the image upward from the clothes-and-pose reference. Generate a naturally connected head, neck, and shoulders, using the face reference for recognizable identity and broad facial characteristics; hair and expression may vary. Preserve the existing clothing, hands, and pose as much as possible, and continue the background naturally. "
        + request.prompt
        if request.outpaint_top
        else TWO_IMAGE_PROMPT_PREFIX + request.prompt
        if roles == {"face", "clothes_pose"}
        else request.prompt
    )
    graph["3"]["inputs"]["seed"] = request.seed
    if roles == {"image"}:
        graph["78"]["inputs"]["image"] = IMAGE_FILENAMES["image"]
    elif roles == {"face", "clothes_pose"}:
        # The primary image is the VAE-encoded latent and image 1 in Qwen's encoder.
        # Anchor composition on the clothes/pose reference; use face as identity ref.
        graph["78"]["inputs"]["image"] = IMAGE_FILENAMES["clothes_pose"]
        graph["79"]["inputs"]["image"] = IMAGE_FILENAMES["face"]
    else:
        # For three inputs, preserve pose/composition as image 1, with outfit then face refs.
        graph["78"]["inputs"]["image"] = IMAGE_FILENAMES["pose"]
        graph["79"]["inputs"]["image"] = IMAGE_FILENAMES["clothes"]
        graph["80"]["inputs"]["image"] = IMAGE_FILENAMES["face"]
    return graph


def extract_image(history: dict[str, Any], prompt_id: str) -> tuple[str, str, str]:
    try:
        entry = history[prompt_id]
        if entry["status"]["status_str"] != "success":
            raise ValueError("ComfyUI workflow did not succeed")
        images = [image for node in entry["outputs"].values() for image in node.get("images", [])]
        image = images[0]
        filename, subfolder, kind = (
            image["filename"],
            image.get("subfolder", ""),
            image.get("type", "output"),
        )
    except (KeyError, IndexError, TypeError, AttributeError) as exc:
        raise ValueError("ComfyUI returned no image output") from exc
    if not isinstance(filename, str) or not re.fullmatch(r"[A-Za-z0-9_.-]{1,180}", filename):
        raise ValueError("ComfyUI returned an unsafe output filename")
    if subfolder not in ("",) or kind != "output":
        raise ValueError("ComfyUI returned an unsupported image location")
    return filename, subfolder, kind


def progress_from_message(raw: object) -> tuple[int, int] | None:
    """Return (step, max) for a ComfyUI `progress` WebSocket frame; None for anything else."""
    if not isinstance(raw, str):
        return None
    try:
        message = json.loads(raw)
    except json.JSONDecodeError:
        return None
    data = (
        message.get("data")
        if isinstance(message, dict) and message.get("type") == "progress"
        else None
    )
    if not isinstance(data, dict):
        return None
    step, total = data.get("value"), data.get("max")
    if isinstance(step, bool) or isinstance(total, bool):
        return None
    if not isinstance(step, int) or not isinstance(total, int) or not 0 <= step <= total <= 1000:
        return None
    return step, total


def listen_for_progress(
    client_id: str, on_progress: Callable[[int, int], None], stop: Any, ready: Any
) -> None:
    """Forward ComfyUI sampler progress to `on_progress` until `stop` is set.

    Runs in a worker thread and never raises: progress is best effort and must not fail a job.
    """
    import asyncio

    import aiohttp

    async def run() -> None:
        async with aiohttp.ClientSession() as session:
            async with session.ws_connect(f"http://127.0.0.1:8188/ws?clientId={client_id}") as ws:
                ready.set()
                while not stop.is_set():
                    try:
                        frame = await ws.receive(timeout=1)
                    except asyncio.TimeoutError:
                        continue
                    if frame.type in (
                        aiohttp.WSMsgType.CLOSE,
                        aiohttp.WSMsgType.CLOSING,
                        aiohttp.WSMsgType.CLOSED,
                        aiohttp.WSMsgType.ERROR,
                    ):
                        return
                    progress = progress_from_message(frame.data)
                    if progress is not None:
                        on_progress(*progress)

    try:
        asyncio.run(run())
    except Exception:
        pass
    finally:
        ready.set()


def upload_and_generate(
    raw: str,
    base_url: str = "http://127.0.0.1:8188",
    *,
    deadline: float | None = None,
    process_alive: Callable[[], bool] = lambda: True,
    on_timeout: Callable[[], None] = lambda: None,
    on_progress: Callable[[int, int], None] | None = None,
) -> bytes:
    """Submit one request privately; deadline includes worker startup when provided."""
    import threading
    import time
    import urllib.parse
    import urllib.request
    import uuid

    req = decode_request(raw)
    graph = build_workflow(req)  # Reject unsupported roles before uploading any image.
    # SaveImage's filename_prefix participates in ComfyUI's node cache key. A per-call
    # prefix forces a fresh output descriptor so cleanup cannot unlink the next result.
    for node in graph.values():
        if node.get("class_type") == "SaveImage":
            node["inputs"]["filename_prefix"] = f"qwen-{uuid.uuid4().hex}"
    target = base_url.rstrip("/")
    if target != "http://127.0.0.1:8188":
        raise ValueError("ComfyUI endpoint must be localhost")
    started = time.monotonic()
    if deadline is None:
        deadline = started + 540

    def remaining(cap: float = 30) -> float:
        seconds = min(cap, deadline - time.monotonic())
        if seconds <= 0:
            raise TimeoutError("ComfyUI invocation deadline exceeded")
        return seconds

    boundary = uuid.uuid4().hex
    input_paths = [COMFY_INPUT / IMAGE_FILENAMES[role] for role in req.images]
    output_path: Path | None = None
    prompt_id: str | None = None
    stop_listening = threading.Event()
    try:
        for role, image_data in req.images.items():
            filename = IMAGE_FILENAMES[role]
            boundary = uuid.uuid4().hex
            body = (
                f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{filename}"\r\nContent-Type: image/png\r\n\r\n'.encode()
                + image_data
                + f'\r\n--{boundary}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{boundary}--\r\n'.encode()
            )
            upload = urllib.request.Request(
                target + "/upload/image",
                body,
                {"Content-Type": f"multipart/form-data; boundary={boundary}"},
            )
            with urllib.request.urlopen(upload, timeout=remaining()) as response:
                uploaded = json.load(response)
            if uploaded.get("name") != filename:
                raise RuntimeError("ComfyUI upload returned unexpected filename")
        client_id = str(uuid.uuid4())
        if on_progress is not None:
            ready = threading.Event()
            threading.Thread(
                target=listen_for_progress,
                args=(client_id, on_progress, stop_listening, ready),
                daemon=True,
            ).start()
            ready.wait(timeout=2)
        payload = json.dumps({"prompt": graph, "client_id": client_id}).encode()
        submit = urllib.request.Request(
            target + "/prompt", payload, {"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(submit, timeout=remaining()) as response:
            prompt_id = json.load(response).get("prompt_id")
        if not isinstance(prompt_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", prompt_id):
            raise RuntimeError("ComfyUI returned an invalid prompt identifier")
        while time.monotonic() < deadline:
            if not process_alive():
                raise RuntimeError("ComfyUI worker exited")
            with urllib.request.urlopen(
                target + "/history/" + urllib.parse.quote(prompt_id), timeout=remaining()
            ) as response:
                history = json.load(response)
            if prompt_id in history:
                filename, subfolder, kind = extract_image(history, prompt_id)
                output_path = COMFY_OUTPUT / filename
                query = urllib.parse.urlencode(
                    {"filename": filename, "subfolder": subfolder, "type": kind}
                )
                with urllib.request.urlopen(
                    target + "/view?" + query, timeout=remaining()
                ) as response:
                    result = response.read(MAX_IMAGE_BYTES + 1)
                if len(result) > MAX_IMAGE_BYTES or not result.startswith(b"\x89PNG\r\n\x1a\n"):
                    raise RuntimeError("ComfyUI returned invalid or oversized PNG")
                return result
            time.sleep(min(1, remaining()))
        raise TimeoutError("ComfyUI generation timed out")
    except TimeoutError:
        if prompt_id:
            try:
                stop = urllib.request.Request(target + "/interrupt", data=b"{}", method="POST")
                with urllib.request.urlopen(stop, timeout=2):
                    pass
            except Exception:
                pass
        on_timeout()
        raise
    finally:
        stop_listening.set()
        # Remove request-specific local artifacts and history; never log or retain image data.
        for path in (*input_paths, output_path):
            if path is not None:
                try:
                    path.unlink(missing_ok=True)
                except OSError:
                    pass
        if prompt_id:
            try:
                delete_history = urllib.request.Request(
                    target + "/history/" + urllib.parse.quote(prompt_id), method="DELETE"
                )
                with urllib.request.urlopen(delete_history, timeout=2):
                    pass
            except Exception:
                pass
