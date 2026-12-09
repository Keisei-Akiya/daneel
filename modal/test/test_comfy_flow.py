import base64
import json
import tempfile
import unittest
from pathlib import Path
from typing import cast
from typing import Protocol, TypedDict
from unittest.mock import patch

from app.clients import comfy
from app.core.comfy import HistoryEntry, WorkflowData, build_workflow, decode_request, extract_image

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
    def test_named_image_request_and_rejects_arbitrary_graph(self) -> None:
        request = {"workflow": "face_clothes_pose", "prompt": "edit", "seed": 12,
                   "images": {"face": base64.b64encode(PNG).decode(), "clothes_pose": base64.b64encode(PNG).decode()}}
        prompt, seed, workflow_name, images = decode_request(json.dumps(request))
        self.assertEqual((prompt, seed, workflow_name, set(images)), ("edit", 12, "face_clothes_pose", {"face", "clothes_pose"}))
        def check(invalid: InvalidRequest) -> None:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                decode_request(json.dumps(invalid))

        invalid_requests: tuple[InvalidRequest, ...] = (
            {**request, "workflow": {"nodes": []}},
            {**request, "extra": "graph"},
        )
        tuple(map(check, invalid_requests))

    def test_graph_substitutions_from_volume_data(self) -> None:
        from pathlib import Path
        from tempfile import TemporaryDirectory

        seed = Path(__file__).parents[1] / "seed"
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            tuple(map(lambda path: (root / path.name).write_bytes(path.read_bytes()), seed.glob("face_clothes_pose*")))
            data: WorkflowData = comfy.load_workflow("face_clothes_pose", root)
        graph = build_workflow(data, "edit", 7, {"face": PNG, "clothes_pose": PNG})
        typed_graph = graph
        self.assertEqual(cast(dict[str, object], typed_graph["111"]["inputs"])["prompt"], "edit")
        self.assertEqual(cast(dict[str, object], typed_graph["3"]["inputs"])["seed"], 7)
        self.assertEqual(cast(dict[str, object], typed_graph["78"]["inputs"])["image"], "daneel-face.png")
        self.assertEqual(cast(dict[str, object], typed_graph["79"]["inputs"])["image"], "daneel-clothes_pose.png")
        self.assertNotIn("image3", cast(dict[str, object], typed_graph["110"]["inputs"]))

    def test_single_image_workflow_is_data_driven(self) -> None:
        graph = {"n": {"class_type": "LoadImage", "inputs": {"image": ""}}, "p": {"class_type": "TextEncodeQwenImageEditPlus", "inputs": {"text": ""}}, "s": {"class_type": "KSampler", "inputs": {"seed": 0}}}
        slots = {"prompt": {"node": "p", "input": "text"}, "seed": {"node": "s", "input": "seed"}, "images": {"reference": {"node": "n", "input": "image"}}}
        from app.core.comfy import validate_workflow_data

        data = validate_workflow_data(graph, slots)
        result = build_workflow(data, "edit", 9, {"reference": PNG})
        self.assertEqual(cast(dict[str, object], result["n"]["inputs"])["image"], "daneel-reference.png")

    def test_volume_loader_accepts_replaced_one_slot_data(self) -> None:
        from app.clients.comfy import load_workflow
        from app.core.comfy import build_workflow

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            graph = {"n": {"class_type": "LoadImage", "inputs": {"image": ""}}, "p": {"class_type": "TextEncodeQwenImageEditPlus", "inputs": {"text": ""}}, "s": {"class_type": "KSampler", "inputs": {"seed": 0}}}
            slots = {"prompt": {"node": "p", "input": "text"}, "seed": {"node": "s", "input": "seed"}, "images": {"reference": {"node": "n", "input": "image"}}}
            (root / "custom.json").write_text(json.dumps(graph))
            (root / "custom.slots.json").write_text(json.dumps(slots))
            data = load_workflow("custom", root)
            result = build_workflow(data, "test", 1, {"reference": PNG})
            self.assertEqual(cast(dict[str, object], result["n"]["inputs"])["image"], "daneel-reference.png")

    def test_volume_data_rejects_unknown_class_and_missing_name(self) -> None:
        from app.core.comfy import validate_workflow_data

        seed = Path(__file__).parents[1] / "seed"
        with self.assertRaises(FileNotFoundError):
            comfy.load_workflow("absent_workflow", seed)
        graph = {"n": {"class_type": "DangerousNode", "inputs": {}}}
        slots = {"prompt": {"node": "n", "input": "x"}, "seed": {"node": "n", "input": "x"}, "images": {"reference": {"node": "n", "input": "x"}}}
        with self.assertRaisesRegex(ValueError, "disallowed class_type"):
            validate_workflow_data(graph, slots)

    def test_slot_mismatch_is_rejected(self) -> None:
        from app.core.comfy import validate_workflow_data

        graph = {"n": {"class_type": "LoadImage", "inputs": {"image": ""}}, "p": {"class_type": "TextEncodeQwenImageEditPlus", "inputs": {"text": ""}}, "s": {"class_type": "KSampler", "inputs": {"seed": 0}}}
        slots = {"prompt": {"node": "p", "input": "text"}, "seed": {"node": "s", "input": "seed"}, "images": {"reference": {"node": "n", "input": "image"}}}
        with self.assertRaisesRegex(ValueError, "image slots do not match"):
            build_workflow(validate_workflow_data(graph, slots), "test", 1, {"extra": PNG})

    def test_duplicate_mapping_target_is_rejected(self) -> None:
        from app.core.comfy import validate_workflow_data

        graph = {"n": {"class_type": "LoadImage", "inputs": {"image": ""}}, "p": {"class_type": "TextEncodeQwenImageEditPlus", "inputs": {"text": ""}}, "s": {"class_type": "KSampler", "inputs": {"seed": 0}}}
        slots = {"prompt": {"node": "p", "input": "text"}, "seed": {"node": "s", "input": "seed"}, "images": {"reference": {"node": "p", "input": "text"}}}
        with self.assertRaisesRegex(ValueError, "unique"):
            validate_workflow_data(graph, slots)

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
                name = "daneel-face.png" if b"daneel-face.png" in request.data else "daneel-clothes_pose.png"
                return BytesIO(json.dumps({"name": name}).encode())
            if url.endswith("/prompt"):
                return BytesIO(b'{"prompt_id":"test-id"}')
            if "/history/" in url and getattr(request, "get_method", lambda: "GET")() != "DELETE":
                return BytesIO(b'{"test-id":{"status":{"status_str":"success"},"outputs":{"469":{"images":[{"filename":"result.png"}]}}}}')
            if "/view?" in url:
                return BytesIO(output)
            return BytesIO(b"{}")
        request = {"workflow": "face_clothes_pose", "prompt": "edit", "seed": 2,
                   "images": {"face": base64.b64encode(PNG).decode(), "clothes_pose": base64.b64encode(PNG).decode()}}
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            input_dir, output_dir = root / "input", root / "output"
            input_dir.mkdir()
            output_dir.mkdir()
            with patch("urllib.request.urlopen", side_effect=fake_open), \
                 patch("app.clients.comfy.COMFY_INPUT", input_dir), patch("app.clients.comfy.COMFY_OUTPUT", output_dir), \
                 patch("app.clients.comfy.WORKFLOW_ROOT", Path(__file__).parents[1] / "seed"):
                self.assertEqual(upload_and_generate(json.dumps(request)), output)
        self.assertEqual(sum(getattr(call, "full_url", "").endswith("/upload/image") for call in calls), 2)


if __name__ == "__main__":
    unittest.main()
