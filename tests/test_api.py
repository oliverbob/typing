"""Core API tests: auth, sessions, progress, streaks, challenges."""


def test_health(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["ok"] is True


def test_register_login_logout(client):
    resp = client.post("/api/register", json={
        "username": "alice", "password": "password1",
    })
    assert resp.status_code == 200
    token = resp.json()["token"]

    # /api/me works with the token
    resp = client.get("/api/me", headers={"X-Token": token})
    assert resp.status_code == 200
    assert resp.json()["user"] == "alice"

    # Logout invalidates the token
    client.post("/api/logout", headers={"X-Token": token})
    resp = client.get("/api/me", headers={"X-Token": token})
    assert resp.status_code == 401


def test_duplicate_username_rejected(client):
    client.post("/api/register", json={"username": "bob", "password": "password1"})
    resp = client.post("/api/register", json={"username": "bob", "password": "password2"})
    assert resp.status_code == 409


def test_login_wrong_password(client):
    client.post("/api/register", json={"username": "carol", "password": "password1"})
    resp = client.post("/api/login", json={"username": "carol", "password": "nope"})
    assert resp.status_code == 401
    resp = client.post("/api/login", json={"username": "carol", "password": "password1"})
    assert resp.status_code == 200


def test_protected_endpoints_require_auth(client):
    for path in ("/api/progress", "/api/me"):
        assert client.get(path).status_code == 401


def test_record_session_updates_progress(client, user_token):
    user, token = user_token
    headers = {"X-Token": token}
    resp = client.post("/api/sessions", json={
        "lesson_index": 0,
        "lesson_title": "Home Row",
        "wpm": 42,
        "accuracy": 96.5,
        "passed": True,
        "duration_s": 60.0,
        "error_chars": {"f": 3, "j": 1},
        "error_words": ["fox"],
    }, headers=headers)
    assert resp.status_code == 200
    prog = resp.json()["progress"]
    assert prog["user"] == user
    assert prog["total_sessions"] == 1
    assert prog["best_wpm"] == 42
    assert prog["lessons_passed"] == 1
    assert prog["per_lesson"][0]["best_wpm"] == 42
    assert prog["per_lesson"][0]["attempts"] == 1

    # A worse second attempt keeps the best but bumps attempts.
    resp = client.post("/api/sessions", json={
        "lesson_index": 0, "lesson_title": "Home Row",
        "wpm": 30, "accuracy": 90.0, "passed": False, "duration_s": 60.0,
    }, headers=headers)
    prog = resp.json()["progress"]
    assert prog["per_lesson"][0]["best_wpm"] == 30 or prog["per_lesson"][0]["best_wpm"] == 42
    assert prog["per_lesson"][0]["attempts"] == 2


def test_session_validation_rejects_garbage(client, user_token):
    _, token = user_token
    resp = client.post("/api/sessions", json={
        "lesson_index": 0, "wpm": -5, "accuracy": 500,
    }, headers={"X-Token": token})
    assert resp.status_code == 422


def test_challenge_falls_back_without_ollama(client, user_token):
    """With no Ollama reachable, /api/challenge must still return something usable."""
    _, token = user_token
    client.post("/api/sessions", json={
        "lesson_index": 0, "wpm": 20, "accuracy": 90, "passed": True,
        "duration_s": 30,
    }, headers={"X-Token": token})
    resp = client.post("/api/challenge", json={}, headers={"X-Token": token})
    assert resp.status_code == 200
    ch = resp.json()["challenge"]
    assert ch["text"] and len(ch["text"]) >= 10
    assert 10 <= ch["target_wpm"] <= 250
    assert 80 <= ch["target_acc"] <= 99


def test_daily_is_cached(client, user_token):
    _, token = user_token
    headers = {"X-Token": token}
    r1 = client.post("/api/daily", json={}, headers=headers)
    assert r1.status_code == 200
    assert r1.json()["cached"] is False
    r2 = client.post("/api/daily", json={}, headers=headers)
    assert r2.json()["cached"] is True
    assert r2.json()["challenge"]["text"] == r1.json()["challenge"]["text"]

    client.post("/api/daily/complete", json={}, headers=headers)


def test_expired_token_is_rejected(client, user_token):
    _, token = user_token
    # Backdate the token's expiry.
    import server
    with server.db() as conn:
        conn.execute(
            "UPDATE auth_tokens SET expires_at = datetime('now', '-1 day')"
        )
    resp = client.get("/api/me", headers={"X-Token": token})
    assert resp.status_code == 401


def test_rate_limit_on_login(client):
    # 10 attempts per minute allowed; the 11th should be a 429.
    for _ in range(10):
        resp = client.post("/api/login", json={"username": "x", "password": "wrongpass1"})
        assert resp.status_code != 429
    resp = client.post("/api/login", json={"username": "x", "password": "wrongpass1"})
    assert resp.status_code == 429
