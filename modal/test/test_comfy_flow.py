import base64
import json
import unittest
from typing import Protocol, TypedDict
from unittest.mock import patch

from app.clients.comfy import JsonValue, load_template
from app.core.comfy import HistoryEntry, build_workflow, decode_request, extract_image

PNG = b"\x89PNG\r\n\x1a\nmock"


class InvalidRequest(TypedDict, total=False):
    workflow: object
    prompt: str
    seed: int
    face: str
    clothes_pose: str
    extra: str


class UrlRequest(Protocol):
    full_url: str
    data: bytes

    def get_method(self) -> str: ...


class ComfyWorkflowTests(unittest.TestCase):
    def test_fixed_two_image_request_and_rejects_arbitrary_graph(self) -> None:
        request = {"workflow": "face_clothes_pose", "prompt": "edit", "seed": 12,
                   "face": base64.b64encode(PNG).decode(), "clothes_pose": base64.b64encode(PNG).decode()}
        prompt, seed, images = decode_request(json.dumps(request))
        self.assertEqual((prompt, seed, set(images)), ("edit", 12, {"face", "clothes_pose"}))
        def check(invalid: InvalidRequest) -> None:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                decode_request(json.dumps(invalid))

        invalid_requests: tuple[InvalidRequest, ...] = (
            {**request, "workflow": {"nodes": []}},
            {**request, "extra": "graph"},
        )
        tuple(map(check, invalid_requests))

    def test_fixed_graph_substitutions(self) -> None:
        loaded_template: JsonValue = load_template()
        template: dict[str, dict[str, dict[str, object]]] = json.loads(
            json.dumps(loaded_template)
        )
        graph = build_workflow(template, "edit", 7)
        self.assertEqual(graph["111"]["inputs"]["prompt"], "edit")
        self.assertEqual(graph["3"]["inputs"]["seed"], 7)
        self.assertEqual(graph["78"]["inputs"]["image"], "daneel-face.png")
        self.assertEqual(graph["79"]["inputs"]["image"], "daneel-clothes-pose.png")
        self.assertNotIn("image3", graph["110"]["inputs"])

    def test_extract_image_rejects_unsafe_output(self) -> None:
        history: dict[str, HistoryEntry] = {
            "p": {
                "status": {"status_str": "success"},
                "outputs": {"469": {"images": [{"filename": "../secret.png"}]}},
            }
        }
        with self.assertRaises(ValueError):
            extract_image(history, "p")

    def test_mocked_http_upload_submit_history_and_output(self) -> None:
        from io import BytesIO
        from pathlib import Path
        from tempfile import TemporaryDirectory

        from app.services.generate import upload_and_generate

        output = b"\x89PNG\r\n\x1a\nresult"
        calls: list[UrlRequest] = []

        def fake_open(request: UrlRequest | str, timeout: float) -> object:
            if isinstance(request, str):
                url = request
            else:
                url = request.full_url
                calls.append(request)
            if url.endswith("/upload/image"):
                if isinstance(request, str):
                    raise AssertionError("upload request must be an HTTP request")
                name = "daneel-face.png" if b"daneel-face.png" in request.data else "daneel-clothes-pose.png"
                return BytesIO(json.dumps({"name": name}).encode())
            if url.endswith("/prompt"):
                return BytesIO(b'{"prompt_id":"test-id"}')
            if "/history/" in url and getattr(request, "get_method", lambda: "GET")() != "DELETE":
                return BytesIO(b'{"test-id":{"status":{"status_str":"success"},"outputs":{"469":{"images":[{"filename":"result.png"}]}}}}')
            if "/view?" in url:
                return BytesIO(output)
            return BytesIO(b"{}")
        request = {"workflow": "face_clothes_pose", "prompt": "edit", "seed": 2,
                   "face": base64.b64encode(PNG).decode(), "clothes_pose": base64.b64encode(PNG).decode()}
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            input_dir, output_dir = root / "input", root / "output"
            input_dir.mkdir()
            output_dir.mkdir()
            with patch("urllib.request.urlopen", side_effect=fake_open), \
                 patch("app.clients.comfy.COMFY_INPUT", input_dir), patch("app.clients.comfy.COMFY_OUTPUT", output_dir):
                self.assertEqual(upload_and_generate(json.dumps(request)), output)
        self.assertEqual(sum(getattr(call, "full_url", "").endswith("/upload/image") for call in calls), 2)


if __name__ == "__main__":
    unittest.main()
