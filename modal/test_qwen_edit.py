import base64
import importlib
import json
import os
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

import qwen_edit
from qwen_edit import build_workflow, decode_request, extract_image, workflow_template


class FixedWorkflowTests(unittest.TestCase):
    def test_comfy_total_pixel_scale_geometry_matches_pinned_node_rounding(self):
        self.assertEqual(
            qwen_edit.comfy_scaled_dimensions(345, 360, resolution_steps=1), (1002, 1046)
        )
        self.assertEqual(qwen_edit.comfy_scaled_dimensions(345, 360), (1008, 1040))
        self.assertEqual(qwen_edit.comfy_scaled_dimensions(1002, 1046), (1008, 1040))

    def test_top_outpaint_uses_padding_mask_and_returns_generated_image_directly(self):
        graph = workflow_template(frozenset({"face", "clothes_pose"}), outpaint_top=True)
        self.assertEqual(graph["82"]["inputs"]["resolution_steps"], 16)
        self.assertEqual(graph["84"]["inputs"]["mask"], ["83", 1])
        self.assertEqual(graph["3"]["inputs"]["latent_image"], ["84", 0])
        self.assertEqual(graph["469"]["inputs"]["images"], ["8", 0])
        node_types = {node["class_type"] for node in graph.values()}
        self.assertNotIn("ImageCrop", node_types)
        self.assertNotIn("ImageCompositeMasked", node_types)

    def test_maps_role_specific_two_and_three_image_sets_to_template_inputs(self):
        encoded = {
            role: base64.b64encode(b"\x89PNG\r\n\x1a\n" + role.encode()).decode()
            for role in ("face", "clothes_pose", "clothes", "pose")
        }
        two = decode_request(
            json.dumps(
                {
                    "prompt": "edit",
                    "seed": 7,
                    "face_image": encoded["face"],
                    "clothes_pose_image": encoded["clothes_pose"],
                }
            )
        )
        self.assertEqual(list(two.images), ["face", "clothes_pose"])
        two_graph = build_workflow(two)
        self.assertEqual(two_graph["78"]["inputs"]["image"], "issue28-clothes_pose.png")
        self.assertEqual(two_graph["110"]["inputs"]["image1"], ["82", 0])
        self.assertEqual(two_graph["111"]["inputs"]["image1"], ["82", 0])
        self.assertEqual(two_graph["110"]["inputs"]["image2"], ["79", 0])
        self.assertEqual(two_graph["111"]["inputs"]["image2"], ["79", 0])
        two_prompt = two_graph["111"]["inputs"]["prompt"]
        self.assertTrue(two_prompt.startswith(qwen_edit.TWO_IMAGE_PROMPT_PREFIX))
        self.assertTrue(two_prompt.endswith("edit"))
        self.assertEqual(two_graph["79"]["inputs"]["image"], "issue28-face.png")
        self.assertNotIn("image3", two_graph["110"]["inputs"])

        three = decode_request(
            json.dumps(
                {
                    "prompt": "edit",
                    "seed": 8,
                    "face_image": encoded["face"],
                    "clothes_image": encoded["clothes"],
                    "pose_image": encoded["pose"],
                }
            )
        )
        self.assertEqual(list(three.images), ["face", "clothes", "pose"])
        three_graph = build_workflow(three)
        self.assertEqual(three_graph["111"]["inputs"]["prompt"], "edit")
        self.assertEqual(three_graph["78"]["inputs"]["image"], "issue28-pose.png")
        self.assertEqual(three_graph["79"]["inputs"]["image"], "issue28-clothes.png")
        self.assertEqual(three_graph["80"]["inputs"]["image"], "issue28-face.png")
        for encoder in ("110", "111"):
            self.assertEqual(three_graph[encoder]["inputs"]["image1"], ["82", 0])
            self.assertEqual(three_graph[encoder]["inputs"]["image2"], ["79", 0])
            self.assertEqual(three_graph[encoder]["inputs"]["image3"], ["80", 0])

    def test_role_input_api_edges_match_official_2509_subgraph_contract(self):
        pixels = base64.b64encode(b"\x89PNG\r\n\x1a\nmock").decode()
        graph = build_workflow(
            decode_request(
                json.dumps(
                    {
                        "prompt": "edit",
                        "seed": 1,
                        "face_image": pixels,
                        "clothes_image": pixels,
                        "pose_image": pixels,
                    }
                )
            )
        )
        self.assertEqual(graph["78"]["class_type"], "LoadImage")
        for encoder in ("110", "111"):
            self.assertEqual(graph[encoder]["class_type"], "TextEncodeQwenImageEditPlus")
            self.assertEqual(graph[encoder]["inputs"]["image1"], ["82", 0])
            self.assertEqual(graph[encoder]["inputs"]["image2"], ["79", 0])
            self.assertEqual(graph[encoder]["inputs"]["image3"], ["80", 0])

    def test_two_image_graph_matches_published_multi_reference_preprocessing_and_sampler(self):
        from pathlib import Path

        graph = json.loads((Path(__file__).parent / "workflow_api_2_images.json").read_text())
        self.assertEqual(
            graph["82"],
            {
                "class_type": "ImageScaleToTotalPixels",
                "inputs": {
                    "image": ["78", 0],
                    "upscale_method": "lanczos",
                    "megapixels": 1,
                    "resolution_steps": 1,
                },
            },
        )
        self.assertEqual(
            graph["88"],
            {"class_type": "VAEEncode", "inputs": {"pixels": ["82", 0], "vae": ["39", 0]}},
        )
        self.assertEqual(
            graph["89"],
            {
                "class_type": "LoraLoaderModelOnly",
                "inputs": {
                    "model": ["37", 0],
                    "lora_name": "Qwen-Image-Lightning-4steps-V1.0.safetensors",
                    "strength_model": 1,
                },
            },
        )
        self.assertEqual(graph["66"]["inputs"]["model"], ["89", 0])
        for encoder in ("110", "111"):
            self.assertEqual(graph[encoder]["inputs"]["image1"], ["82", 0])
            self.assertEqual(graph[encoder]["inputs"]["image2"], ["79", 0])
            self.assertNotIn("image3", graph[encoder]["inputs"])
        self.assertEqual(
            {
                k: graph["3"]["inputs"][k]
                for k in ("steps", "cfg", "sampler_name", "scheduler", "denoise")
            },
            {"steps": 4, "cfg": 1.0, "sampler_name": "euler", "scheduler": "simple", "denoise": 1},
        )
        self.assertEqual(graph["3"]["inputs"]["latent_image"], ["88", 0])

    def test_two_and_three_image_scale_nodes_include_fixed_comfy_resolution_steps(self):
        from pathlib import Path

        root = Path(__file__).parent
        for filename in ("workflow_api_2_images.json", "workflow_api_3_images.json"):
            with self.subTest(filename=filename):
                graph = json.loads((root / filename).read_text())
                self.assertEqual(
                    graph["82"]["inputs"],
                    {
                        "image": ["78", 0],
                        "upscale_method": "lanczos",
                        "megapixels": 1,
                        "resolution_steps": 1,
                    },
                )

    def test_two_and_three_image_workflows_are_checked_in_fixed_templates(self):
        from pathlib import Path

        root = Path(__file__).parent
        for filename, expected_nodes in (
            (
                "workflow_api_2_images.json",
                {
                    "37",
                    "38",
                    "39",
                    "66",
                    "75",
                    "82",
                    "88",
                    "89",
                    "110",
                    "111",
                    "3",
                    "8",
                    "78",
                    "79",
                    "469",
                },
            ),
            (
                "workflow_api_3_images.json",
                {
                    "37",
                    "38",
                    "39",
                    "66",
                    "75",
                    "82",
                    "88",
                    "89",
                    "110",
                    "111",
                    "3",
                    "8",
                    "78",
                    "79",
                    "80",
                    "469",
                },
            ),
        ):
            with self.subTest(filename=filename):
                graph = json.loads((root / filename).read_text())
                self.assertEqual(set(graph), expected_nodes)
                for encoder in ("110", "111"):
                    self.assertEqual(graph[encoder]["inputs"]["image1"], ["82", 0])
                    self.assertEqual(graph[encoder]["inputs"]["image2"], ["79", 0])
                    if "80" in expected_nodes:
                        self.assertEqual(graph[encoder]["inputs"]["image3"], ["80", 0])
                if "80" in expected_nodes:
                    self.assertEqual(graph["78"]["inputs"]["image"], "<POSE_IMAGE>")
                    self.assertEqual(graph["79"]["inputs"]["image"], "<CLOTHES_IMAGE>")
                    self.assertEqual(graph["80"]["inputs"]["image"], "<FACE_IMAGE>")
                else:
                    self.assertEqual(graph["78"]["inputs"]["image"], "<CLOTHES_POSE_IMAGE>")
                    self.assertEqual(graph["79"]["inputs"]["image"], "<FACE_IMAGE>")
                self.assertEqual(graph["82"]["inputs"]["image"], ["78", 0])
                self.assertEqual(graph["88"]["inputs"]["pixels"], ["82", 0])
                self.assertEqual(graph["89"]["class_type"], "LoraLoaderModelOnly")
                self.assertEqual(graph["3"]["inputs"]["steps"], 4)
                self.assertEqual(graph["3"]["inputs"]["cfg"], 1.0)

    def test_multi_image_upload_submit_and_cleanup(self):
        from io import BytesIO
        from pathlib import Path
        from qwen_edit import upload_and_generate

        png = b"\x89PNG\r\n\x1a\ninput"
        output_png = b"\x89PNG\r\n\x1a\nresult"
        filenames = ["issue28-face.png", "issue28-clothes_pose.png"]
        calls = []
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            inputs, outputs = root / "input", root / "output"
            inputs.mkdir()
            outputs.mkdir()

            def fake_open(request, timeout):
                url = request.full_url if hasattr(request, "full_url") else request
                calls.append(request)
                if url.endswith("/upload/image"):
                    filename = next(name for name in filenames if name.encode() in request.data)
                    (inputs / filename).write_bytes(png)
                    return BytesIO(json.dumps({"name": filename}).encode())
                if url.endswith("/prompt"):
                    graph = json.loads(request.data)["prompt"]
                    self.assertEqual(graph["78"]["inputs"]["image"], filenames[1])
                    self.assertEqual(graph["79"]["inputs"]["image"], filenames[0])
                    self.assertEqual(graph["110"]["inputs"]["image1"], ["82", 0])
                    self.assertEqual(graph["111"]["inputs"]["image1"], ["82", 0])
                    return BytesIO(b'{"prompt_id":"multi"}')
                if "/history/" in url:
                    if getattr(request, "get_method", lambda: "GET")() == "DELETE":
                        return BytesIO(b"{}")
                    (outputs / "out.png").write_bytes(output_png)
                    return BytesIO(
                        b'{"multi":{"status":{"status_str":"success"},"outputs":{"469":{"images":[{"filename":"out.png"}]}}}}'
                    )
                if "/view?" in url:
                    return BytesIO(output_png)
                return BytesIO(b"{}")

            raw = json.dumps(
                {
                    "prompt": "edit",
                    "seed": 3,
                    "face_image": base64.b64encode(png).decode(),
                    "clothes_pose_image": base64.b64encode(png).decode(),
                }
            )
            with (
                patch("urllib.request.urlopen", side_effect=fake_open),
                patch("qwen_edit.COMFY_INPUT", inputs),
                patch("qwen_edit.COMFY_OUTPUT", outputs),
            ):
                self.assertEqual(upload_and_generate(raw), output_png)
            uploads = [
                call for call in calls if getattr(call, "full_url", "").endswith("/upload/image")
            ]
            self.assertEqual(len(uploads), 2)
            self.assertTrue(
                any(
                    getattr(call, "get_method", lambda: "GET")() == "DELETE"
                    and "/history/multi" in call.full_url
                    for call in calls
                    if hasattr(call, "full_url")
                )
            )
            self.assertTrue(all(not (inputs / filename).exists() for filename in filenames))
            self.assertFalse((outputs / "out.png").exists())

    def test_top_outpaint_padding_is_derived_from_source_dimensions(self):
        from struct import pack

        png_header = bytes.fromhex("89504e470d0a1a0a0000000d49484452")
        cases = [(1002, 1046, 944), (1002, 1200, 928), (1000, 1000, 928)]
        for width, height, expected_top in cases:
            with self.subTest(size=(width, height)):
                image = png_header + pack(">II", width, height) + bytes((8, 2, 0, 0, 0))
                padding = qwen_edit.auto_outpaint_top(image)
                self.assertEqual(padding, expected_top)
                encoded = base64.b64encode(image + b"pixels").decode()
                request = decode_request(
                    json.dumps(
                        {
                            "prompt": "extend upward",
                            "seed": 1,
                            "face_image": encoded,
                            "clothes_pose_image": encoded,
                            "outpaint_top": True,
                        }
                    )
                )
                graph = build_workflow(request)
                self.assertEqual(graph["83"]["inputs"]["top"], expected_top)
                self.assertEqual(graph["469"]["inputs"]["images"], ["8", 0])

    def test_top_outpaint_prompt_guides_identity_and_natural_head_connection(self):
        from struct import pack

        png = base64.b64encode(
            bytes.fromhex("89504e470d0a1a0a0000000d49484452")
            + pack(">II", 1002, 1046)
            + bytes((8, 2, 0, 0, 0))
            + b"test"
        ).decode()
        request = decode_request(
            json.dumps(
                {
                    "prompt": "match identity",
                    "seed": 2,
                    "face_image": png,
                    "clothes_pose_image": png,
                    "outpaint_top": True,
                }
            )
        )
        prompt = build_workflow(request)["111"]["inputs"]["prompt"]
        self.assertEqual(
            prompt,
            "Extend the image upward from the clothes-and-pose reference. Generate a naturally connected head, neck, and shoulders, using the face reference for recognizable identity and broad facial characteristics; hair and expression may vary. Preserve the existing clothing, hands, and pose as much as possible, and continue the background naturally. match identity",
        )
        prompt = prompt.lower()
        self.assertIn("recognizable", prompt)
        self.assertIn("natural", prompt)
        self.assertIn("head", prompt)
        self.assertIn("shoulder", prompt)
        self.assertNotIn("complete face", prompt)

    def test_top_outpaint_rejects_canvas_over_dimension_or_pixel_budget(self):
        from struct import pack

        header = bytes.fromhex("89504e470d0a1a0a0000000d49484452")
        for width, height in ((512, 1024), (2000, 1000)):
            with self.subTest(size=(width, height)):
                image = header + pack(">II", width, height) + bytes((8, 2, 0, 0, 0))
                with self.assertRaisesRegex(ValueError, "safety limit"):
                    qwen_edit.auto_outpaint_top(image)

    def test_top_outpaint_selects_padding_workflow_without_changing_existing_two_image_path(self):
        from struct import pack

        png = base64.b64encode(
            bytes.fromhex("89504e470d0a1a0a0000000d49484452")
            + pack(">II", 1002, 1200)
            + bytes((8, 2, 0, 0, 0))
            + b"test"
        ).decode()
        payload = {
            "prompt": "extend the image upward",
            "seed": 12,
            "face_image": png,
            "clothes_pose_image": png,
            "outpaint_top": True,
        }
        req = decode_request(json.dumps(payload))
        graph = build_workflow(req)
        self.assertEqual(graph["83"]["class_type"], "ImagePadForOutpaint")
        self.assertEqual(graph["83"]["inputs"]["top"], 928)
        self.assertEqual(graph["83"]["inputs"]["feathering"], 256)
        self.assertEqual(graph["84"]["class_type"], "VAEEncodeForInpaint")
        self.assertEqual(graph["84"]["inputs"]["pixels"], ["83", 0])
        self.assertEqual(graph["84"]["inputs"]["mask"], ["83", 1])
        self.assertEqual(graph["84"]["inputs"]["grow_mask_by"], 32)
        self.assertEqual(graph["3"]["inputs"]["latent_image"], ["84", 0])
        self.assertEqual(graph["110"]["inputs"]["image1"], ["83", 0])
        self.assertEqual(graph["111"]["inputs"]["image1"], ["83", 0])
        self.assertNotIn("81", graph)
        self.assertEqual(graph["110"]["inputs"]["image2"], ["79", 0])
        self.assertEqual(graph["111"]["inputs"]["image2"], ["79", 0])
        self.assertEqual(graph["79"]["inputs"]["image"], "issue28-face.png")
        self.assertEqual(graph["78"]["inputs"]["image"], "issue28-clothes_pose.png")
        self.assertNotIn(
            "83",
            build_workflow(
                decode_request(
                    json.dumps({k: v for k, v in payload.items() if k != "outpaint_top"})
                )
            ),
        )

    def test_top_outpaint_graph_matches_pinned_builtin_node_schemas(self):
        from pathlib import Path

        graph = json.loads((Path(__file__).parent / "workflow_api_outpaint_top.json").read_text())
        self.assertEqual(
            graph["83"],
            {
                "class_type": "ImagePadForOutpaint",
                "inputs": {
                    "image": ["82", 0],
                    "left": 0,
                    "top": 960,
                    "right": 0,
                    "bottom": 0,
                    "feathering": 256,
                },
            },
        )
        self.assertEqual(
            graph["84"],
            {
                "class_type": "VAEEncodeForInpaint",
                "inputs": {
                    "pixels": ["83", 0],
                    "vae": ["39", 0],
                    "mask": ["83", 1],
                    "grow_mask_by": 32,
                },
            },
        )
        self.assertEqual(graph["3"]["inputs"]["latent_image"], ["84", 0])
        self.assertEqual(graph["469"]["class_type"], "SaveImage")
        self.assertEqual(graph["469"]["inputs"]["images"], ["8", 0])
        self.assertNotIn("470", graph)
        self.assertNotIn("81", graph)

    def test_rejects_top_outpaint_for_unsupported_input_shapes(self):
        png = base64.b64encode(b"\x89PNG\r\n\x1a\ninput").decode()
        for images in (
            {"image": png},
            {"face_image": png, "clothes_image": png, "pose_image": png},
        ):
            with self.subTest(images=images), self.assertRaises(ValueError):
                decode_request(
                    json.dumps({"prompt": "extend", "seed": 1, **images, "outpaint_top": True})
                )

    def test_rejects_incomplete_or_malformed_role_image_sets(self):
        encoded = base64.b64encode(b"\x89PNG\r\n\x1a\nimage").decode()
        invalid = [
            {"face_image": encoded},
            {"face_image": encoded, "clothes_pose_image": "eA=="},
            {"face_image": encoded, "clothes_pose_image": encoded, "pose_image": encoded},
            {"face_image": encoded, "clothes_image": encoded},
        ]
        for fields in invalid:
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                decode_request(json.dumps({"prompt": "edit", "seed": 1, **fields}))

    def test_request_maps_only_prompt_seed_and_image(self):
        image = base64.b64encode(bytes.fromhex("89504e470d0a1a0a") + b"mock-png").decode()
        req = decode_request(json.dumps({"prompt": "make red blue", "seed": 12, "image": image}))
        wf = build_workflow(req)
        self.assertEqual(wf["111"]["inputs"]["prompt"], "make red blue")
        self.assertEqual(set(wf), set(workflow_template()))
        self.assertEqual(wf["3"]["inputs"]["seed"], 12)

    def test_rejects_invalid_request_and_large_image(self):
        for raw in ["[]", "{}", json.dumps({"prompt": "x", "seed": -1, "image": "eA=="})]:
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                decode_request(raw)

    def test_extracts_saved_image_bytes(self):
        history = {
            "p": {
                "status": {"status_str": "success"},
                "outputs": {
                    "469": {"images": [{"filename": "x.png", "subfolder": "", "type": "output"}]}
                },
            }
        }
        self.assertEqual(extract_image(history, "p"), ("x.png", "", "output"))

    def test_mocked_http_submit_history_and_raw_png_return(self):
        from io import BytesIO
        from urllib.request import Request

        png = bytes.fromhex("89504e470d0a1a0a") + b"fake-image"
        image_b64 = base64.b64encode(png).decode()
        calls = []
        replies = [
            b'{"name":"issue28-input.png"}',
            b'{"prompt_id":"pid"}',
            b'{"pid":{"status":{"status_str":"success"},"outputs":{"469":{"images":[{"filename":"out.png","subfolder":"","type":"output"}]}}}}',
            png,
        ]

        def fake_urlopen(request, timeout):
            self.assertEqual(timeout, 30)
            calls.append(request)
            return BytesIO(replies.pop(0))

        raw = json.dumps({"prompt": "edit", "seed": 9, "image": image_b64})
        with patch("urllib.request.urlopen", side_effect=fake_urlopen):
            from qwen_edit import upload_and_generate

            self.assertEqual(upload_and_generate(raw), png)
        self.assertEqual(len(calls), 4)
        prompt_call = calls[1]
        self.assertIsInstance(prompt_call, Request)
        payload = json.loads(prompt_call.data)
        self.assertEqual(payload["prompt"]["111"]["inputs"]["prompt"], "edit")
        self.assertEqual(payload["prompt"]["3"]["inputs"]["seed"], 9)
        self.assertEqual(set(payload["prompt"]), set(workflow_template()))

    def test_rejects_failed_or_missing_image_output(self):
        with self.assertRaises(ValueError):
            extract_image({"p": {"status": {"status_str": "error"}}}, "p")
        with self.assertRaises(ValueError):
            extract_image({"p": {"status": {"status_str": "success"}, "outputs": {}}}, "p")

    def test_checked_in_api_json_matches_fixed_graph_with_markers(self):
        path = __import__("pathlib").Path(__file__).with_name("workflow_api.json")
        checked_in = json.loads(path.read_text())
        self.assertEqual(checked_in["111"]["inputs"]["prompt"], "<PROMPT>")
        self.assertEqual(checked_in["3"]["inputs"]["seed"], "<SEED>")
        self.assertEqual(
            build_workflow(
                decode_request(
                    json.dumps(
                        {
                            "prompt": "p",
                            "seed": 2,
                            "image": base64.b64encode(b"\x89PNG\r\n\x1a\nX").decode(),
                        }
                    )
                )
            )["3"]["inputs"]["seed"],
            2,
        )
        self.assertEqual(workflow_template(), checked_in)

    def test_template_uses_builtin_static_api_nodes(self):
        graph = workflow_template()
        self.assertEqual(
            set(graph), {"37", "38", "39", "66", "75", "88", "110", "111", "3", "8", "78", "469"}
        )
        self.assertEqual(graph["3"]["inputs"]["steps"], 20)
        self.assertEqual(graph["3"]["inputs"]["cfg"], 2.5)
        self.assertEqual(graph["88"]["inputs"]["pixels"], ["78", 0])
        self.assertEqual(graph["8"]["inputs"]["samples"], ["3", 0])

    def test_two_requests_overwrite_same_input_and_cleanup_history_and_files(self):
        from io import BytesIO
        from qwen_edit import upload_and_generate

        png1 = b"\x89PNG\r\n\x1a\nfirst"
        response_png = b"\x89PNG\r\n\x1a\nresult"
        seen_uploads, seen_history, seen_prefixes, seen_deleted_history = [], [], [], []
        outputs_by_pid = {}

        with tempfile.TemporaryDirectory() as directory:
            from pathlib import Path

            root = Path(directory)
            input_dir, output_dir = root / "input", root / "output"
            input_dir.mkdir()
            output_dir.mkdir()

            def fake_open(request, timeout):
                url = request.full_url if hasattr(request, "full_url") else request
                if url.endswith("/upload/image"):
                    (input_dir / "issue28-input.png").write_bytes(request.data)
                    seen_uploads.append((request.data, request.headers))
                    return BytesIO(b'{"name":"issue28-input.png"}')
                if url.endswith("/prompt"):
                    payload = json.loads(request.data)
                    self.assertEqual(
                        payload["prompt"]["78"]["inputs"]["image"], "issue28-input.png"
                    )
                    prefix = payload["prompt"]["469"]["inputs"]["filename_prefix"]
                    seen_prefixes.append(prefix)
                    pid = "p%d" % len(seen_uploads)
                    outputs_by_pid[pid] = prefix + "_00001_.png"
                    (output_dir / outputs_by_pid[pid]).write_bytes(response_png)
                    return BytesIO(json.dumps({"prompt_id": pid}).encode())
                if "/history/" in url:
                    method = request.get_method() if hasattr(request, "get_method") else "GET"
                    if method != "DELETE":
                        seen_history.append(url)
                    else:
                        seen_deleted_history.append(url)
                    pid = url.rsplit("/", 1)[-1]
                    return BytesIO(
                        json.dumps(
                            {
                                pid: {
                                    "status": {"status_str": "success"},
                                    "outputs": {
                                        "469": {
                                            "images": [
                                                {"filename": outputs_by_pid[pid], "type": "output"}
                                            ]
                                        }
                                    },
                                }
                            }
                        ).encode()
                    )
                if "/view?" in url:
                    return BytesIO(response_png)
                return BytesIO(b"{}")

            def req(png, seed):
                return json.dumps(
                    {"prompt": "edit", "seed": seed, "image": base64.b64encode(png).decode()}
                )

            with (
                patch("urllib.request.urlopen", side_effect=fake_open) as opened,
                patch("qwen_edit.COMFY_INPUT", input_dir),
                patch("qwen_edit.COMFY_OUTPUT", output_dir),
            ):
                self.assertEqual(upload_and_generate(req(png1, 1)), response_png)
                self.assertFalse((input_dir / "issue28-input.png").exists())
                self.assertEqual(list(output_dir.iterdir()), [])
                self.assertEqual(upload_and_generate(req(png1, 1)), response_png)
                self.assertFalse((input_dir / "issue28-input.png").exists())
                self.assertEqual(list(output_dir.iterdir()), [])
            uploads = [
                c
                for c in opened.call_args_list
                if getattr(c.args[0], "full_url", "").endswith("/upload/image")
            ]
            self.assertEqual(len(uploads), 2)
            self.assertNotEqual(seen_prefixes[0], seen_prefixes[1])
            self.assertTrue(all(c.args[0].data.find(b'name="overwrite"') >= 0 for c in uploads))
            self.assertIn(png1, uploads[0].args[0].data)
            self.assertIn(png1, uploads[1].args[0].data)
            self.assertEqual(len(seen_history), 2)
            self.assertEqual(len(seen_deleted_history), 2)

    def test_fixed_graph_is_loaded_from_json_each_invocation(self):
        from qwen_edit import Request, build_workflow

        with tempfile.TemporaryDirectory() as directory:
            path = __import__("pathlib").Path(directory) / "workflow.json"
            path.write_text(
                json.dumps(
                    {
                        "78": {"class_type": "LoadImage", "inputs": {"image": "<IMAGE>"}},
                        "3": {"inputs": {"seed": "<SEED>"}},
                        "111": {"inputs": {"prompt": "<PROMPT>"}},
                    }
                )
            )
            with patch("qwen_edit.WORKFLOW_PATH", path):
                graph = build_workflow(Request("different", 55, {"image": b"x"}))
        self.assertEqual(graph["78"]["inputs"]["image"], "issue28-input.png")
        self.assertEqual(graph["3"]["inputs"]["seed"], 55)
        self.assertEqual(graph["111"]["inputs"]["prompt"], "different")

    def test_benchmark_runs_same_callable_twice_with_distinct_seed_and_writes_metrics(self):
        from benchmark import run_benchmark

        seen = []

        def fake_remote(raw):
            request = json.loads(raw)
            seen.append(request["seed"])
            return b"\x89PNG\r\n\x1a\nresult"

        with tempfile.TemporaryDirectory() as directory:
            result = run_benchmark(fake_remote, directory, seeds=(101, 202))
            saved = json.loads((__import__("pathlib").Path(directory) / "metrics.json").read_text())
            self.assertEqual(result, saved)
            self.assertEqual(len(list(__import__("pathlib").Path(directory).glob("*.png"))), 3)
        self.assertEqual(seen, [101, 202])

    def test_deploy_links_lightning_lora_and_allows_legacy_workflow_without_it(self):
        fake_modal = MagicMock()
        fake_modal.App.return_value.function.side_effect = lambda *args, **kwargs: lambda fn: fn
        fake_modal.Volume.from_name.return_value = "volume"
        with patch.dict(sys.modules, {"modal": fake_modal}):
            sys.modules.pop("deploy", None)
            deploy = importlib.import_module("deploy")
            calls = []
            with (
                patch.object(deploy.os, "makedirs"),
                patch.object(deploy.os.path, "exists", return_value=True),
                patch.object(deploy.os.path, "lexists", return_value=False),
                patch.object(
                    deploy.os, "symlink", side_effect=lambda src, dst: calls.append((src, dst))
                ),
            ):
                deploy._ensure_models("/root/comfy")
            lora = "Qwen-Image-Lightning-4steps-V1.0.safetensors"
            self.assertIn(
                (f"/models/hf/split_files/loras/{lora}", f"/root/comfy/models/loras/{lora}"),
                calls,
            )

            def absent_lora(path):
                return not path.endswith(f"/loras/{lora}")

            with (
                patch.object(deploy.os, "makedirs"),
                patch.object(deploy.os.path, "exists", side_effect=absent_lora),
                patch.object(deploy.os.path, "lexists", return_value=False),
                patch.object(deploy.os, "symlink"),
            ):
                deploy._ensure_models("/root/comfy")
                with self.assertRaisesRegex(RuntimeError, f"required LoRA missing: {lora}"):
                    deploy._ensure_models("/root/comfy", require_lora=True)
            sys.modules.pop("deploy", None)

    def test_deploy_module_imports_with_or_without_comfy_revision_and_warm_state_restarts_dead_child(
        self,
    ):
        fake_modal = MagicMock()
        fake_modal.App.return_value.function.side_effect = lambda *args, **kwargs: lambda fn: fn
        fake_modal.Volume.from_name.return_value = "volume"
        with (
            patch.dict(sys.modules, {"modal": fake_modal}),
            patch.dict(os.environ, {}, clear=False),
        ):
            os.environ.pop("COMFYUI_COMMIT", None)
            sys.modules.pop("deploy", None)
            deploy = importlib.import_module("deploy")
            self.assertEqual(deploy.COMFYUI_COMMIT, "63e5bf594339f676b4b15e072529873e3448409e")
            deploy._comfy_proc = None
            with (
                patch.object(deploy, "_ensure_models"),
                patch.object(deploy.subprocess, "Popen") as popen,
                patch.object(deploy, "_wait_for_comfy", return_value=None),
                patch.object(deploy, "upload_and_generate", side_effect=[b"ok", b"ok"]) as uploader,
            ):
                live = MagicMock()
                live.poll.return_value = None
                restarted = MagicMock()
                restarted.poll.return_value = None
                popen.side_effect = [live, restarted]
                self.assertEqual(deploy.infer("{}"), b"ok")
                uploader.call_args_list[0].kwargs["on_timeout"]()
                live.terminate.assert_called_once()
                self.assertIsNone(deploy._comfy_proc)
                live.poll.return_value = 1
                self.assertEqual(deploy.infer("{}"), b"ok")
                self.assertEqual(popen.call_count, 2)
            sys.modules.pop("deploy", None)
            os.environ["COMFYUI_COMMIT"] = "1111111111111111111111111111111111111111"
            configured = importlib.import_module("deploy")
            self.assertEqual(configured.COMFYUI_COMMIT, os.environ["COMFYUI_COMMIT"])
            self.assertEqual(
                fake_modal.Image.debian_slim.return_value.apt_install.return_value.pip_install.return_value.run_commands.return_value.env.return_value.add_local_python_source.call_count,
                2,
            )
            fake_modal.Image.debian_slim.return_value.apt_install.return_value.pip_install.return_value.run_commands.return_value.env.return_value.add_local_python_source.return_value.add_local_file.assert_called_with(
                "modal/workflow_api.json", remote_path="/root/workflow_api.json"
            )
            sys.modules.pop("deploy", None)


class ProgressTests(unittest.TestCase):
    def test_listener_returns_when_the_socket_is_already_closed(self):
        import asyncio
        import enum
        import threading
        import types

        kinds = enum.Enum("WSMsgType", "TEXT CLOSE CLOSING CLOSED ERROR")

        class Socket:
            async def receive(self, timeout):
                return types.SimpleNamespace(type=kinds.CLOSED, data=None)

            async def __aenter__(self):
                return self

            async def __aexit__(self, *exc):
                return False

        class Session(Socket):
            def ws_connect(self, url):
                return Socket()

        fake = types.SimpleNamespace(WSMsgType=kinds, ClientSession=Session, ClientTimeout=None)
        stop, ready, seen = threading.Event(), threading.Event(), []

        async def run():
            with patch.dict(sys.modules, {"aiohttp": fake}):
                await asyncio.wait_for(
                    asyncio.to_thread(
                        qwen_edit.listen_for_progress,
                        "id",
                        lambda *a: seen.append(a),
                        stop,
                        ready,
                    ),
                    timeout=3,
                )

        asyncio.run(run())
        self.assertTrue(ready.is_set())
        self.assertFalse(stop.is_set())
        self.assertEqual(seen, [])

    def test_progress_message_accepts_only_bounded_sampler_frames(self):
        from qwen_edit import progress_from_message

        def frame(data, kind="progress"):
            return json.dumps({"type": kind, "data": data})

        self.assertEqual(progress_from_message(frame({"value": 2, "max": 4})), (2, 4))
        self.assertEqual(progress_from_message(frame({"value": 0, "max": 4})), (0, 4))
        for rejected in (
            frame({"value": 2, "max": 4}, kind="executing"),
            frame({"value": 5, "max": 4}),
            frame({"value": -1, "max": 4}),
            frame({"value": 1, "max": 1001}),
            frame({"value": True, "max": 4}),
            frame({"value": "1", "max": 4}),
            frame("not-a-dict"),
            "not json",
            b"\x00binary",
            None,
        ):
            self.assertIsNone(progress_from_message(rejected), rejected)

    def test_deploy_publishes_progress_to_the_callers_partition_and_never_raises(self):
        fake_modal = MagicMock()
        fake_modal.App.return_value.function.side_effect = lambda *args, **kwargs: lambda fn: fn
        with patch.dict(sys.modules, {"modal": fake_modal}):
            sys.modules.pop("deploy", None)
            deploy = importlib.import_module("deploy")
            self.assertIsNone(deploy._progress_sink(None))
            self.assertIsNone(deploy._progress_sink(""))
            publish = deploy._progress_sink("abc")
            queue = fake_modal.Queue.from_name.return_value
            fake_modal.Queue.from_name.assert_called_with(
                "hermes-qwen-progress", create_if_missing=True
            )
            publish(3, 4)
            queue.put.assert_called_once_with(
                {"step": 3, "max": 4}, partition="abc", partition_ttl=3600
            )
            queue.put.side_effect = RuntimeError("queue down")
            publish(4, 4)
            fake_modal.Queue.from_name.side_effect = RuntimeError("no queue")
            self.assertIsNone(deploy._progress_sink("abc"))
            sys.modules.pop("deploy", None)


if __name__ == "__main__":
    unittest.main()
