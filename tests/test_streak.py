"""Unit tests for pure-ish helpers: streak, level, JSON extraction."""
import sys
from datetime import datetime, timedelta, timezone


def test_extract_json_from_clean_object():
    sys.modules.pop("server", None)
    import server
    data = server._extract_json('{"title": "t", "text": "abc"}')
    assert data == {"title": "t", "text": "abc"}


def test_extract_json_tolerates_fences_and_prose():
    sys.modules.pop("server", None)
    import server
    raw = 'Sure!\n```json\n{"title": "x", "target_wpm": 40}\n```\nHope that helps!'
    data = server._extract_json(raw)
    assert data["title"] == "x" and data["target_wpm"] == 40


def test_extract_json_raises_on_garbage():
    sys.modules.pop("server", None)
    import server
    try:
        server._extract_json("no json here at all")
        assert False, "should have raised"
    except ValueError:
        pass


def test_typeable_replaces_untypeable_chars():
    sys.modules.pop("server", None)
    import server
    out = server._typeable("wait\u2014really\u2026say \u201cwhat\u201d?")
    assert "\u2014" not in out and "\u2026" not in out
    assert "-" in out and "..." in out


def _seed_sessions(server, user, days_ago_list):
    """Insert fake sessions dated N days ago."""
    with server.db() as conn:
        for d in days_ago_list:
            ts = (datetime.now(timezone.utc) - timedelta(days=d)).strftime("%Y-%m-%d %H:%M:%S")
            conn.execute(
                "INSERT INTO sessions (user_id, lesson_index, wpm, accuracy, passed, "
                "duration_s, created_at) VALUES (?, 0, 30, 95, 1, 60, ?)",
                (user, ts),
            )


def test_streak_counts_consecutive_days(client):
    sys.modules.pop("server", None)
    import server
    server.DATA_DIR = server.DB_PATH.parent  # keep conftest wiring
    _seed_sessions(server, "streaky", [0, 1, 2, 3])
    with server.db() as conn:
        assert server.compute_streak(conn, "streaky") == 4


def test_streak_broken_by_gap(client):
    sys.modules.pop("server", None)
    import server
    _seed_sessions(server, "gappy", [0, 1, 5])
    with server.db() as conn:
        assert server.compute_streak(conn, "gappy") == 2


def test_streak_allows_starting_yesterday(client):
    sys.modules.pop("server", None)
    import server
    _seed_sessions(server, "yesterday", [1, 2])
    with server.db() as conn:
        assert server.compute_streak(conn, "yesterday") == 2


def test_streak_zero_for_only_old_sessions(client):
    sys.modules.pop("server", None)
    import server
    _seed_sessions(server, "oldtimer", [10, 11])
    with server.db() as conn:
        assert server.compute_streak(conn, "oldtimer") == 0


def test_level_mapping():
    sys.modules.pop("server", None)
    import server
    lvl = server.compute_level(best_wpm=42.0, accuracy=95.0, streak=3)
    assert lvl["name"] == "Typist"
    assert lvl["next_wpm"] == 55
