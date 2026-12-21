"""Gamified progression engine tests: XP, levels, coins, missions, achievements."""


def login(client, username="hero"):
    resp = client.post("/api/register", json={
        "username": username, "password": "password1",
    })
    assert resp.status_code == 200
    return {"X-Token": resp.json()["token"]}


def post_session(client, headers, wpm=40, acc=96.0, passed=True, idx=0):
    resp = client.post("/api/sessions", headers=headers, json={
        "lesson_index": wpm_idx(idx),
        "lesson_title": "Mission",
        "wpm": wpm,
        "accuracy": wpm_acc(acc),
        "passed": passed,
        "duration_s": 30,
        "error_chars": {},
        "error_words": [],
    })
    assert resp.status_code == 200
    return resp.json()


def wpm_idx(v):
    return v


def wpm_acc(v):
    return v


def test_first_session_awards_xp_and_coins(client):
    headers = login(client)
    data = post_session(client, headers)
    reward = data["reward"]
    prog = data["progress"]
    assert reward["xp_gain"] > 0
    assert reward["coins_gain"] > 0
    assert prog["xp"] == reward["xp_gain"]
    assert prog["coins"] == reward["coins_gain"]
    assert prog["level_info"]["level"] == 1
    assert prog["level_info"]["name"] == "Beginner"


def test_xp_accumulates_across_sessions(client):
    headers = login(client)
    total_xp = 0
    total_coins = 0
    data = None
    for i in range(3):
        data = post_session(client, headers, idx=i)
        total_xp += data["reward"]["xp_gain"]
        total_coins += data["reward"]["coins_gain"]
    prog = data["progress"]
    assert prog["xp"] == total_xp
    assert prog["coins"] == total_coins


def test_level_thresholds(client):
    from server import level_for_xp
    assert level_for_xp(0)["level"] == 1
    assert level_for_xp(0)["name"] == "Beginner"
    assert level_for_xp(100)["level"] == 2
    assert level_for_xp(100)["name"] == "Explorer"
    expected = [(250, 3), (500, 4), (850, 5), (1300, 6),
                (2000, 7), (3000, 8), (4500, 9), (6500, 10)]
    for xp, lvl in expected:
        assert level_for_xp(xp)["level"] == lvl
    assert level_for_xp(6500)["name"] == "Legend"
    assert level_for_xp(99999)["level"] == 10


def test_level_up_detected(client):
    headers = login(client)
    data = post_session(client, headers, wpm=20, acc=90)
    assert data["reward"]["leveled_up"] is False
    # High sessions: 60 (wpm cap) + 20 pass + 15 acc bonus = 95 XP each.
    data = post_session(client, headers, wpm=80, acc=99, idx=1)
    assert data["reward"]["xp_gain"] == 95
    data = post_session(client, headers, wpm=80, acc=99, idx=2)
    assert data["reward"]["leveled_up"] is True
    assert data["reward"]["level"] == 2
    assert data["progress"]["level_info"]["name"] == "Explorer"


def test_failed_session_still_earns_xp(client):
    headers = login(client)
    data = post_session(client, headers, wpm=30, acc=80, passed=False)
    assert data["reward"]["xp_gain"] >= 5
    assert data["reward"]["coins_gain"] >= 2


def test_first_achievement_unlocks(client):
    headers = login(client)
    data = post_session(client, headers)
    ids = [a["id"] for a in data["achievements_new"]]
    assert "first_steps" in ids
    data2 = post_session(client, headers, idx=1)
    ids2 = [a["id"] for a in data2["achievements_new"]]
    assert "first_steps" not in ids2


def mission_map(data):
    return {m["mission"]: m for m in data["missions"]}


def test_daily_missions_listed_and_progress(client):
    headers = login(client)
    data = client.get("/api/progress", headers=headers).json()
    missions = mission_map(data)
    assert "sessions" in missions
    assert missions["sessions"]["target"] == 3
    assert missions["sessions"]["progress"] == 0
    d = None
    for i in range(3):
        d = post_session(client, headers, idx=i)
    sess = mission_map(d)["sessions"]
    assert sess["progress"] == 3
    assert sess["done"] is True


def test_accuracy_mission(client):
    headers = login(client)
    d = post_session(client, headers, acc=96)
    assert mission_map(d)["accuracy"]["done"] is True
    d2 = post_session(client, headers, acc=80, idx=1)
    assert mission_map(d2)["accuracy"]["progress"] == 1


def test_progress_endpoint_includes_everything(client):
    headers = login(client)
    post_session(client, headers)
    data = client.get("/api/progress", headers=headers).json()
    for key in ("xp", "coins", "level_info", "missions",
                "achievements", "achievements_unlocked"):
        assert key_present(data, key)


def key_present(data, key):
    return key_in(data, key)


def key_in(data, key):
    return key in data


def test_progress_isolated_between_users(client):
    h1 = login(client)
    resp = client.post("/api/register", json={
        "username": "villain", "password": "password1",
    })
    h2 = {"X-Token": resp.json()["token"]}
    post_session(client, h1)
    post_session(client, h1)
    d1 = client.get("/api/progress", headers=h1).json()
    d2 = client.get("/api/progress", headers=h2).json()
    assert d1["xp"] > 0
    assert d2["xp"] == 0
    assert d2["coins"] == 0


def test_reward_persists(client):
    headers = login(client)
    post_session(client, headers)
    p1 = client.get("/api/progress", headers=headers).json()
    p2 = client.get("/api/progress", headers=headers).json()
    assert p1["xp"] == p2["xp"]
    assert p1["coins"] == p2["coins"]
