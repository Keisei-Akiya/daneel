import sys
import unittest
from collections.abc import Callable
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from typing import cast
from unittest.mock import patch

TEXT_WORKFLOW = {
    "nodes": [{"id": "generate", "type": "text_to_image", "inputs": {"prompt": "cat"}}],
    "output": {"node": "generate", "output": "image"},
}
COMFY_WORKFLOW = {
    "nodes": [
        {
            "id": "edit",
            "type": "comfy_workflow",
            "inputs": {
                "workflow": "two_images",
                "prompt": "edit",
                "seed": 0,
                "images": {"image_1": "", "image_2": ""},
            },
        }
    ],
    "output": {"node": "edit", "output": "image"},
}


class ExecutorDispatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        image_builder = SimpleNamespace()

        def builder_method(*args: object, **kwargs: object) -> SimpleNamespace:
            return image_builder

        def stub(method: str) -> None:
            setattr(image_builder, method, builder_method)

        tuple(
            map(
                stub,
                (
                    "apt_install",
                    "pip_install",
                    "run_commands",
                    "add_local_file",
                    "add_local_python_source",
                ),
            )
        )
        fake_app = SimpleNamespace(
            function=lambda **kwargs: lambda fn: fn,
            cls=lambda **kwargs: lambda value: value,
        )
        modal = SimpleNamespace(
            App=lambda *args, **kwargs: fake_app,
            Volume=SimpleNamespace(from_name=lambda *args, **kwargs: object()),
            Image=SimpleNamespace(debian_slim=lambda **kwargs: image_builder),
            function=lambda **kwargs: lambda fn: fn,
            cls=lambda **kwargs: lambda value: value,
            enter=lambda: lambda fn: fn,
            method=lambda: lambda fn: fn,
            fastapi_endpoint=lambda **kwargs: lambda fn: fn,
        )
        cls.modal_patch = patch.dict(sys.modules, {"modal": modal})
        cls.modal_patch.start()
        sys.path.insert(0, str(Path(__file__).parents[2] / "src" / "modal"))
        from app import main

        cls.app = main

    @classmethod
    def tearDownClass(cls) -> None:
        cls.modal_patch.stop()
        sys.path.pop(0)
        tuple(
            map(
                sys.modules.pop,
                [
                    name
                    for name in sys.modules
                    if name == "app" or name.startswith("app.")
                ],
            )
        )

    def test_comfy_output_dispatches_to_comfy_executor(self) -> None:
        expected = b"comfy image"
        with patch.object(self.app, "comfy_runner", return_value=expected) as runner:
            result = cast("Callable[..., bytes]", self.app.Executor.run)(
                object(), COMFY_WORKFLOW
            )
            self.assertEqual(result, expected)
            runner.assert_called_once_with(COMFY_WORKFLOW)

    def test_error_status_classifies_validation_and_infrastructure(self) -> None:
        self.assertEqual(self.app.error_status(ValueError("bad workflow")), 400)
        self.assertEqual(self.app.error_status(RuntimeError("infra")), 503)

    def test_text_output_keeps_diffusers_path(self) -> None:
        class FakeImage:
            format: str | None = None

            def save(self, buffer: BytesIO, format: str) -> None:
                self.format = format
                buffer.write(b"text image")

        fake_image = FakeImage()

        def pipeline(*args: object, **kwargs: object) -> object:
            return type("Result", (), {"images": [fake_image]})()

        torch = SimpleNamespace(
            Generator=lambda device: SimpleNamespace(manual_seed=lambda seed: seed)
        )
        executor = SimpleNamespace(pipe=pipeline)
        with patch.dict("sys.modules", {"torch": torch}):
            result = cast("Callable[..., bytes]", self.app.Executor.run)(
                executor, TEXT_WORKFLOW
            )
        self.assertEqual(result, b"text image")
        self.assertEqual(fake_image.format, "PNG")


if __name__ == "__main__":
    unittest.main()
