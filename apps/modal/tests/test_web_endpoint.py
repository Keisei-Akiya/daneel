from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

GRAPH_WORKFLOW = {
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

    with patch.object(main, "ComfyExecutor") as executor:
        executor.return_value.run.spawn.return_value.object_id = "fc-abc"
        response = client_for_endpoint().post("/", json={"workflow": GRAPH_WORKFLOW})
    assert (response.status_code, response.json()) == (202, {"callId": "fc-abc"})
    executor.return_value.run.spawn.assert_called_once_with(GRAPH_WORKFLOW)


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
