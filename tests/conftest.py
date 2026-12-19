import sys

import pytest


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """Fresh app instance with an isolated database, per test."""
    sys.modules.pop("server", None)
    import server

    # Re-point the module at a temp data dir before any DB access.
    server.DATA_DIR = tmp_path
    server.DB_PATH = tmp_path / "typing.db"
    server.SAY_CACHE_DIR = tmp_path / "say_cache"
    server.init_db()

    from fastapi.testclient import TestClient
    with TestClient(server.app) as c:
        yield c


@pytest.fixture()
def user_token(client):
    """Register a user and return (username, token)."""
    resp = client.post("/api/register", json={
        "username": "testuser", "password": "secret123",
    })
    assert resp.status_code == 200, resp.text
    data = resp.json()
    return data["user"], data["token"]
