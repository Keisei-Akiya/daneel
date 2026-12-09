"""Side effects against the local ComfyUI server and its working directories."""

import contextlib
import json
import re
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import TypeAlias

from app.domains.comfy.core.request import MAX_IMAGE_BYTES
from app.domains.workflow.schemes.document import (
    WORKFLOW_NAME_PATTERN,
    WorkflowData,
    parse_slot_mapping,
    parse_workflow_document,
)

MODELS_ROOT = "/models"

JsonValue: TypeAlias = (
    None | bool | int | float | str | list["JsonValue"] | dict[str, "JsonValue"]
)

BASE_URL = "http://127.0.0.1:8188"
COMFY_INPUT = Path("/root/comfy/input")
COMFY_OUTPUT = Path("/root/comfy/output")
WORKFLOW_ROOT = Path(MODELS_ROOT) / "daneel" / "workflows"


def load_workflow(name: str, root: Path | None = None) -> WorkflowData:
    if not re.fullmatch(WORKFLOW_NAME_PATTERN, name):
        raise ValueError("unsupported workflow identifier")
    workflow_root = root or WORKFLOW_ROOT
    graph = parse_workflow_document(
        json.loads((workflow_root / f"{name}.json").read_text())
    )
    slots = parse_slot_mapping(
        json.loads((workflow_root / f"{name}.slots.json").read_text())
    )
    return WorkflowData(graph=graph, slots=slots)


def unlink(path: Path | None) -> None:
    if path is not None:
        with contextlib.suppress(OSError):
            path.unlink(missing_ok=True)


def upload_image(image: bytes, filename: str, timeout: float) -> None:
    boundary = uuid.uuid4().hex
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{filename}"\r\nContent-Type: image/png\r\n\r\n'.encode()
        + image
        + f'\r\n--{boundary}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{boundary}--\r\n'.encode()
    )
    request = urllib.request.Request(
        BASE_URL + "/upload/image",
        body,
        {"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        result = json.load(response)
    if result.get("name") != filename:
        raise RuntimeError("ComfyUI upload returned unexpected filename")


def submit_prompt(graph: JsonValue, timeout: float) -> JsonValue:
    body = json.dumps({"prompt": graph, "client_id": str(uuid.uuid4())}).encode()
    request = urllib.request.Request(
        BASE_URL + "/prompt", body, {"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response).get("prompt_id")


def get_history(prompt_id: str, timeout: float) -> JsonValue:
    with urllib.request.urlopen(
        BASE_URL + "/history/" + urllib.parse.quote(prompt_id), timeout=timeout
    ) as response:
        return json.load(response)


def fetch_output(filename: str, timeout: float) -> bytes:
    query = urllib.parse.urlencode(
        {"filename": filename, "subfolder": "", "type": "output"}
    )
    with urllib.request.urlopen(
        BASE_URL + "/view?" + query, timeout=timeout
    ) as response:
        return response.read(MAX_IMAGE_BYTES + 1)


def delete_history(prompt_id: str) -> None:
    request = urllib.request.Request(
        BASE_URL + "/history/" + urllib.parse.quote(prompt_id), method="DELETE"
    )
    with contextlib.suppress(OSError), urllib.request.urlopen(request, timeout=2):
        pass
