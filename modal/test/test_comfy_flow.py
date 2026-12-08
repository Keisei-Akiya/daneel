import base64
import json
import unittest
from unittest.mock import patch

from app.clients.comfy import load_template
from app.core.comfy import build_workflow, decode_request, extract_image

PNG = b"\x89PNG\r\n\x1a\nmock"


class ComfyWorkflowTests(unittest.TestCase):
    def test_fixed_two_image_request_and_rejects_arbitrary_graph(self):
        request = {"workflow": "face_clothes_pose", "prompt": "edit", "seed": 12,
                   "face": base64.b64encode(PNG).decode(), "clothes_pose": base64.b64encode(PNG).decode()}
        prompt, seed, images = decode_request(json.dumps(request))
        self.assertEqual((prompt, seed, set(images)), ("edit", 12, {"face", "clothes_pose"}))
        def check(invalid):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                decode_request(json.dumps(invalid))

        tuple(map(check, ({**request, "workflow": {"nodes": []}}, {**request, "extra": "graph"})))

    def test_fixed_graph_substitutions(self):
        graph = build_workflow(load_template(), "edit", 7)
        self.assertEqual(graph["111"]["inputs"]["prompt"], "edit")
        self.assertEqual(graph["3"]["inputs"]["seed"], 7)
        self.assertEqual(graph["78"]["inputs"]["image"], "daneel-face.png")
        self.assertEqual(graph["79"]["inputs"]["image"], "daneel-clothes-pose.png")
        self.assertNotIn("image3", graph["110"]["inputs"])

    def test_extract_image_rejects_unsafe_output(self):
        history = {"p": {"status": {"status_str": "success"}, "outputs": {"469": {"images": [{"filename": "../secret.png"}]}}}}
        with self.assertRaises(ValueError):
            extract_image(history, "p")

    def test_mocked_http_upload_submit_history_and_output(self):
        from io import BytesIO
        from pathlib import Path
        from tempfile import TemporaryDirectory

        from app.services.generate import upload_and_generate

        output = b"\x89PNG\r\n\x1a\nresult"
        calls = []
        def fake_open(request, timeout):
            url = request.full_url if hasattr(request, "full_url") else request
            calls.append(request)
            if url.endswith("/upload/image"):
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
            input_dir.mkdir(); output_dir.mkdir()
            with patch("urllib.request.urlopen", side_effect=fake_open), \
                 patch("app.clients.comfy.COMFY_INPUT", input_dir), patch("app.clients.comfy.COMFY_OUTPUT", output_dir):
                self.assertEqual(upload_and_generate(json.dumps(request)), output)
        self.assertEqual(sum(getattr(call, "full_url", "").endswith("/upload/image") for call in calls), 2)


if __name__ == "__main__":
    unittest.main()
