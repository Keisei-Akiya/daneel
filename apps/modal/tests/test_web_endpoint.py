from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient


def test_web_endpoint_passes_the_workflow_to_the_executor() -> None:
    from app import main

    api = FastAPI()
    api.post("/")(main.execute_workflow._raw_f_)
    client = TestClient(api, raise_server_exceptions=False)
    with patch.object(main, "Executor") as executor:
        executor.return_value.run.remote.return_value = b"png"
        accepted = client.post("/", json={"workflow": {"nodes": []}})
    assert (accepted.status_code, accepted.content) == (200, b"png")
    executor.return_value.run.remote.assert_called_once_with({"nodes": []})
    assert client.post("/", json={}).status_code == 422
