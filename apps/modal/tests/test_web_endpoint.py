from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

GRAPH_WORKFLOW = {
    "models": [
        {
            "repository": "Comfy-Org/Qwen-Image",
            "revision": "1f12b17be14c89b026c51a91d67c32f84bb047bc",
            "path": "split_files/vae/qwen_image_vae.safetensors",
            "folder": "vae",
        }
    ],
    "nodes": [{"id": "n", "type": "comfy_workflow", "inputs": {}}],
    "output": {"node": "n", "output": "image"},
}


def client_for_endpoint() -> TestClient:
    from app import main

    api = FastAPI()
    api.post("/")(main.execute_workflow._raw_f_)
    return TestClient(api, raise_server_exceptions=False)


def test_start_returns_a_call_id_without_waiting() -> None:
    from app import main

    with patch.object(main, "run_comfy_recipe") as runner:
        runner.spawn.return_value.object_id = "fc-abc"
        response = client_for_endpoint().post("/", json={"workflow": GRAPH_WORKFLOW})
    assert (response.status_code, response.json()) == (202, {"callId": "fc-abc"})
    runner.spawn.assert_called_once_with(GRAPH_WORKFLOW)


def test_poll_returns_202_until_the_image_is_ready() -> None:
    from app import main

    client = client_for_endpoint()
    with patch.object(main.modal, "FunctionCall") as function_call:
        function_call.from_id.return_value.get.side_effect = [TimeoutError(), b"png"]
        pending = client.post("/", json={"callId": "fc-abc"})
        done = client.post("/", json={"callId": "fc-abc"})
    assert (pending.status_code, done.status_code, done.content) == (202, 200, b"png")


def test_request_needs_exactly_one_of_workflow_or_call_id() -> None:
    client = client_for_endpoint()
    assert client.post("/", json={}).status_code == 422
