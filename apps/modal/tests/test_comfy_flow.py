import base64
import json
import unittest
from pathlib import Path
from typing import Protocol
from typing import cast
from unittest.mock import patch

from app.domains.comfy.core.graph import build_workflow, with_output_prefix
from app.domains.comfy.core.request import decode_request
from app.domains.comfy.core.result import extract_image
from app.domains.comfy.schemes import HistoryEntry

PNG = b"\x89PNG\r\n\x1a\nmock"
GRAPH = (Path(__file__).parent / "fixtures" / "two_images.json").read_text()


class UrlRequest(Protocol):
    full_url: str
    data: bytes

    def get_method(self) -> str: ...


class ComfyWorkflowTests(unittest.TestCase):
    def test_request_carries_the_graph_as_text(self) -> None:
        request = {
            "workflow": GRAPH,
            "prompt": "edit",
            "seed": 12,
            "images": {"image_1": base64.b64encode(PNG).decode()},
        }
        _, _, workflow, images = decode_request(json.dumps(request))
        self.assertEqual((workflow, set(images)), (GRAPH, {"image_1"}))
        for invalid in (
            {**request, "workflow": {"nodes": []}},
            {**request, "extra": 1},
        ):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                decode_request(json.dumps(invalid))

    def test_placeholders_are_filled_in_node_id_order(self) -> None:
        graph = build_workflow(GRAPH, "edit", 7, {"image_2": PNG, "image_1": PNG})
        inputs = {
            key: cast(dict[str, object], node["inputs"]) for key, node in graph.items()
        }
        self.assertEqual(inputs["111"]["prompt"], "edit")
        self.assertEqual(inputs["3"]["seed"], 7)
        self.assertEqual(inputs["78"]["image"], "daneel-image_1.png")
        self.assertEqual(inputs["79"]["image"], "daneel-image_2.png")

    def test_output_prefix_changes_only_the_save_node(self) -> None:
        built = build_workflow(GRAPH, "edit", 7, {"image_1": PNG, "image_2": PNG})
        first = with_output_prefix(built, "a")
        second = with_output_prefix(built, "b")
        changed = [key for key in built if first[key] != second[key]]
        self.assertEqual([built[key]["class_type"] for key in changed], ["SaveImage"])

    def test_reference_nodes_are_allowed_and_unlisted_nodes_are_not(self) -> None:
        from app.domains.comfy.core.graph import parse_graph
        from app.domains.workflow.schemes import ALLOWED_CLASS_TYPES

        graph = {
            str(index): {"class_type": class_type, "inputs": {}}
            for index, class_type in enumerate(
                (
                    "IPAdapterModelLoader",
                    "IPAdapterAdvanced",
                    "CLIPVisionLoader",
                    "DWPreprocessor",
                    "ControlNetLoader",
                    "ControlNetApplyAdvanced",
                    "EmptyLatentImage",
                )
            )
        }
        graph["3"]["inputs"] = {
            "bbox_detector": "yolox_l.onnx",
            "pose_estimator": "dw-ll_ucoco_384.onnx",
        }
        self.assertEqual(set(parse_graph(json.dumps(graph)).root), set(graph))
        for class_type in ("IPAdapterFaceID", "OpenposePreprocessor", "ImageCrop"):
            self.assertNotIn(class_type, ALLOWED_CLASS_TYPES)
            with self.assertRaisesRegex(ValueError, "disallowed class_type"):
                parse_graph(json.dumps({"1": {"class_type": class_type, "inputs": {}}}))

    def test_dwpreprocessor_requires_literal_bundled_models(self) -> None:
        from app.domains.comfy.core.graph import parse_graph

        valid = {
            "1": {
                "class_type": "DWPreprocessor",
                "inputs": {
                    "bbox_detector": "yolox_l.onnx",
                    "pose_estimator": "dw-ll_ucoco_384.onnx",
                    "pose": "body",
                },
            }
        }
        self.assertIn("1", parse_graph(json.dumps(valid)).root)
        invalid_inputs: tuple[dict[str, object], ...] = (
            {"bbox_detector": "yolox_l.onnx"},
            {"bbox_detector": "other.onnx", "pose_estimator": "dw-ll_ucoco_384.onnx"},
            {"bbox_detector": ["2", 0], "pose_estimator": "dw-ll_ucoco_384.onnx"},
            {"bbox_detector": "yolox_l.onnx", "pose_estimator": ["2", 0]},
        )
        for inputs in invalid_inputs:
            graph = {"1": {"class_type": "DWPreprocessor", "inputs": inputs}}
            with self.subTest(inputs=inputs), self.assertRaisesRegex(
                ValueError, "DWPreprocessor model inputs"
            ):
                parse_graph(json.dumps(graph))

    def test_invalid_graphs_are_rejected(self) -> None:
        base = {
            "n": {"class_type": "LoadImage", "inputs": {"image": "<A>"}},
            "p": {
                "class_type": "TextEncodeQwenImageEditPlus",
                "inputs": {"prompt": "<PROMPT>"},
            },
            "s": {"class_type": "KSampler", "inputs": {"seed": "<SEED>"}},
        }
        cases: tuple[tuple[dict[str, object], str], ...] = (
            (
                {**base, "x": {"class_type": "DangerousNode", "inputs": {}}},
                "disallowed",
            ),
            (
                {
                    **base,
                    "n": {"class_type": "LoadImage", "inputs": {"image": "a.png"}},
                },
                "placeholder",
            ),
            ({k: v for k, v in base.items() if k != "s"}, "exactly one"),
            (
                {**base, "m": {"class_type": "LoadImage", "inputs": {"image": "<B>"}}},
                "do not match",
            ),
        )
        for graph, message in cases:
            with (
                self.subTest(message=message),
                self.assertRaisesRegex(ValueError, message),
            ):
                build_workflow(json.dumps(graph), "edit", 1, {"image_1": PNG})

    def test_extract_image_rejects_unsafe_output(self) -> None:
        raw = {
            "status": {"status_str": "success"},
            "outputs": {"469": {"images": [{"filename": "../secret.png"}]}},
        }
        with self.assertRaises(ValueError):
            extract_image({"p": HistoryEntry.model_validate(raw)}, "p")

    def test_mocked_http_upload_submit_history_and_output(self) -> None:
        from io import BytesIO
        from pathlib import Path
        from tempfile import TemporaryDirectory

        from app.domains.comfy.services.generate import upload_and_generate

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
                name = (
                    "daneel-image_1.png"
                    if b"daneel-image_1.png" in request.data
                    else "daneel-image_2.png"
                )
                return BytesIO(json.dumps({"name": name}).encode())
            if url.endswith("/prompt"):
                return BytesIO(b'{"prompt_id":"test-id"}')
            if (
                "/history/" in url
                and getattr(request, "get_method", lambda: "GET")() != "DELETE"
            ):
                return BytesIO(
                    b'{"test-id":{"status":{"status_str":"success"},"outputs":{"469":{"images":[{"filename":"result.png"}]}}}}'
                )
            if "/view?" in url:
                return BytesIO(output)
            return BytesIO(b"{}")

        request = {
            "workflow": GRAPH,
            "prompt": "edit",
            "seed": 2,
            "images": {
                "image_1": base64.b64encode(PNG).decode(),
                "image_2": base64.b64encode(PNG).decode(),
            },
        }
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            input_dir, output_dir = root / "input", root / "output"
            input_dir.mkdir()
            output_dir.mkdir()
            with (
                patch("urllib.request.urlopen", side_effect=fake_open),
                patch("app.domains.comfy.clients.api.COMFY_INPUT", input_dir),
                patch("app.domains.comfy.clients.api.COMFY_OUTPUT", output_dir),
            ):
                self.assertEqual(upload_and_generate(json.dumps(request)), output)
        self.assertEqual(
            sum(
                getattr(call, "full_url", "").endswith("/upload/image")
                for call in calls
            ),
            2,
        )


if __name__ == "__main__":
    unittest.main()
