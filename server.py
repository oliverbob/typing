#!/usr/bin/env python3
"""
Tom Typing Trainer — backend server.

Serves the typing UI (static/index.html) and provides:
  * SQLite-backed progress tracking (sessions, per-lesson bests, streaks)
  * A "Tom Coach" endpoint that asks a local Ollama model for
    personalized typing tips based on the user's real stats.

Run:  python3 server.py            (defaults to 0.0.0.0:7788)
Env:  TYPING_HOST, TYPING_PORT, OLLAMA_URL, TYPING_COACH_MODEL
"""

import hashlib
import hmac
import logging
import time
import json
import os
import re
import secrets
import sqlite3
import subprocess
import threading
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "typing.db"

HOST = os.environ.get("TYPING_HOST", "0.0.0.0")
PORT = int(os.environ.get("TYPING_PORT", "7788"))
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
COACH_MODEL = os.environ.get("TYPING_COACH_MODEL", "gemma4:latest")
TOKEN_TTL_DAYS = int(os.environ.get("TYPING_TOKEN_TTL_DAYS", "30"))

log = logging.getLogger("typing")
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

app = FastAPI(title="Tom Typing Trainer", version="1.0.0")
# Same-origin app: the UI is served from this server, so no CORS is needed.
# If you ever host the frontend elsewhere, set TYPING_CORS_ORIGIN explicitly.
_cors_origin = os.environ.get("TYPING_CORS_ORIGIN")
if _cors_origin:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[_cors_origin],
        allow_methods=["*"],
        allow_headers=["*"],
    )
app.mount("/sounds", StaticFiles(directory=STATIC_DIR / "sounds"), name="sounds")

# Never let the browser cache the app shell/assets, so edits to index.html,
# app.js, app.css or home.css show up on a plain reload (Ctrl-R) without a
# server restart or a hard refresh.
from starlette.requests import Request

@app.middleware("http")
async def no_cache_assets(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path in ("/", "/app.js", "/app.css", "/home.css", "/pets.js") or path.endswith(".html"):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response


# --------------------------------------------------------------------------
# Database
# --------------------------------------------------------------------------

def db() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db() -> None:
    with db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id     TEXT    NOT NULL,
                lesson_index INTEGER NOT NULL,
                lesson_title TEXT,
                wpm         INTEGER NOT NULL DEFAULT 0,
                accuracy    REAL    NOT NULL DEFAULT 0,
                passed      INTEGER NOT NULL DEFAULT 0,
                duration_s  REAL    NOT NULL DEFAULT 0,
                created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, created_at);

            CREATE TABLE IF NOT EXISTS progress (
                user_id       TEXT NOT NULL,
                lesson_index  INTEGER NOT NULL,
                best_wpm      INTEGER NOT NULL DEFAULT 0,
                best_accuracy REAL    NOT NULL DEFAULT 0,
                attempts      INTEGER NOT NULL DEFAULT 0,
                passed        INTEGER NOT NULL DEFAULT 0,
                updated_at    TEXT    NOT NULL DEFAULT (datetime('now')),
                PRIMARY KEY (user_id, lesson_index)
            );

            CREATE TABLE IF NOT EXISTS daily (
                user_id     TEXT NOT NULL,
                day         TEXT NOT NULL,
                title       TEXT,
                text        TEXT,
                target_wpm  INTEGER NOT NULL DEFAULT 20,
                target_acc  INTEGER NOT NULL DEFAULT 95,
                done        INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (user_id, day)
            );

            CREATE TABLE IF NOT EXISTS users (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                username   TEXT NOT NULL UNIQUE COLLATE NOCASE,
                pass_hash  TEXT NOT NULL,
                salt       TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS auth_tokens (
                token      TEXT PRIMARY KEY,
                user_id    INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS user_state (
                user_id     TEXT PRIMARY KEY,
                last_mode   TEXT NOT NULL DEFAULT 'mission',
                last_index  INTEGER NOT NULL DEFAULT 0,
                skill_wpm   REAL NOT NULL DEFAULT 0,
                updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- Gamified progression engine -------------------------------------
            CREATE TABLE IF NOT EXISTS learner_progress (
                user_id      TEXT PRIMARY KEY,
                xp           INTEGER NOT NULL DEFAULT 0,
                coins        INTEGER NOT NULL DEFAULT 0,
                last_level   INTEGER NOT NULL DEFAULT 1,
                daily_date   TEXT,
                daily_count  INTEGER NOT NULL DEFAULT 0,
                daily_xp     INTEGER NOT NULL DEFAULT 0,
                updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS learner_achievements (
                user_id     TEXT NOT NULL,
                ach_id      TEXT NOT NULL,
                unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
                PRIMARY KEY (user_id, ach_id)
            );

            CREATE TABLE IF NOT EXISTS daily_missions (
                user_id  TEXT NOT NULL,
                day      TEXT NOT NULL,
                mission  TEXT NOT NULL,
                progress INTEGER NOT NULL DEFAULT 0,
                target   INTEGER NOT NULL DEFAULT 1,
                done     INTEGER NOT NULL DEFAULT 0,
                claimed  INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (user_id, day, mission)
            );
            """
        )
        # Lightweight migrations: add columns introduced after the first release.
        sess_cols = {r[1] for r in conn.execute("PRAGMA table_info(sessions)")}
        if "errors_json" not in sess_cols:
            conn.execute("ALTER TABLE sessions ADD COLUMN errors_json TEXT NOT NULL DEFAULT '[]'")
        tok_cols = {r[1] for r in conn.execute("PRAGMA table_info(auth_tokens)")}
        if "expires_at" not in tok_cols:
            conn.execute("ALTER TABLE auth_tokens ADD COLUMN expires_at TEXT")
            # Give pre-existing tokens the default TTL instead of leaving them open-ended.
            conn.execute(
                "UPDATE auth_tokens SET expires_at = datetime('now', ?) WHERE expires_at IS NULL",
                (f"+{TOKEN_TTL_DAYS} days",),
            )


init_db()


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------

def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


# --------------------------------------------------------------------------
# Rate limiting (simple in-memory sliding window; fine for a single-process
# local server. Behind a real deployment you'd want something shared.)
# --------------------------------------------------------------------------

class RateLimiter:
    def __init__(self, max_calls: int, period_s: float):
        self.max_calls = max_calls
        self.period_s = period_s
        self._hits: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> None:
        """Raise 429 if `key` exceeds the window's allowance."""
        now = time.monotonic()
        cutoff = now - self.period_s
        with self._lock:
            hits = [t for t in self._hits.get(key, []) if t > cutoff]
            if len(hits) >= self.max_calls:
                self._hits[key] = hits
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests. Please slow down.",
                )
            hits.append(now)
            self._hits[key] = hits


# Generous limits aimed at abuse, not at normal use.
login_limiter = RateLimiter(max_calls=10, period_s=60)     # per IP
llm_limiter = RateLimiter(max_calls=10, period_s=60)       # per user+endpoint
say_limiter = RateLimiter(max_calls=30, period_s=60)       # per IP


def client_ip(request) -> str:
    return request.client.host if request.client else "unknown"


# --------------------------------------------------------------------------
# Auth: password hashing + session tokens
# --------------------------------------------------------------------------

def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    """Return (hash_hex, salt_hex) using PBKDF2-HMAC-SHA256."""
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 120_000)
    return dk.hex(), salt


def verify_password(password: str, stored_hash: str, salt_hex: str) -> bool:
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 120_000)
    return hmac.compare_digest(dk.hex(), stored_hash)


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(days=TOKEN_TTL_DAYS)
    with db() as conn:
        conn.execute(
            "INSERT INTO auth_tokens (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, user_id, expires.strftime("%Y-%m-%d %H:%M:%S")),
        )
    return token


def resolve_token(token: str | None) -> str | None:
    """Map a session token to its username, or None if invalid/expired."""
    if not token:
        return None
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    with db() as conn:
        row = conn.execute(
            """
            SELECT u.username FROM auth_tokens s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ? AND s.expires_at > ?
            """,
            (token, now),
        ).fetchone()
        # Opportunistically prune expired tokens (cheap; keeps the table small).
        conn.execute("DELETE FROM auth_tokens WHERE expires_at <= ?", (now,))
    return row["username"] if row else None


def current_user(x_token: str | None = Header(default=None)) -> str:
    """FastAPI dependency: require a valid session token, return the username."""
    username = resolve_token(x_token)
    if not username:
        raise HTTPException(status_code=401, detail="Not logged in.")
    return username


def compute_streak(conn: sqlite3.Connection, user_id: str) -> int:
    """Consecutive-day streak counting back from today (or yesterday)."""
    rows = conn.execute(
        "SELECT DISTINCT date(created_at) AS d FROM sessions "
        "WHERE user_id = ? ORDER BY d DESC",
        (user_id,),
    ).fetchall()
    if not rows:
        return 0
    days = {r["d"] for r in rows}
    today = datetime.now(timezone.utc).date()
    cursor = today
    if today.strftime("%Y-%m-%d") not in days:
        cursor = today.fromordinal(today.toordinal() - 1)  # allow "yesterday"
        if cursor.strftime("%Y-%m-%d") not in days:
            return 0
    streak = 0
    while cursor.strftime("%Y-%m-%d") in days:
        streak += 1
        cursor = cursor.fromordinal(cursor.toordinal() - 1)
    return streak


LEVELS = [
    (70, "Master", "fa-crown"),
    (55, "Expert", "fa-gem"),
    (40, "Typist", "fa-bolt"),
    (25, "Apprentice", "fa-feather"),
    (0, "Novice", "fa-seedling"),
]


def compute_level(best_wpm: float, accuracy: float, streak: int) -> dict:
    """Map raw stats to a fun rank + the next milestone to chase."""
    for threshold, name, icon in LEVELS:
        if best_wpm >= threshold:
            break
    # next milestone = the first threshold above current wpm
    next_wpm = next((t for t, _, _ in sorted(LEVELS) if t > best_wpm), None)
    return {
        "name": name,
        "icon": icon,
        "best_wpm": round(best_wpm),
        "accuracy": round(accuracy, 1),
        "streak": streak,
        "next_wpm": next_wpm,
    }


# --------------------------------------------------------------------------
# Gamified progression engine: XP, levels, coins, achievements, daily missions
# --------------------------------------------------------------------------

# Cumulative XP needed for each level (index 0 = level 1). Matches the
# progression plan: Beginner -> Explorer -> ... -> Legend.
LEVEL_THRESHOLDS = [0, 100, 250, 500, 850, 1300, 2000, 3000, 4500, 6500]
LEVEL_NAMES = [
    "Beginner", "Explorer", "Apprentice", "Intermediate", "Skilled",
    "Advanced", "Expert", "Master", "Grandmaster", "Legend",
]
LEVEL_ICONS = [
    "fa-seedling", "fa-compass", "fa-book", "fa-pen", "fa-bolt",
    "fa-graduation-cap", "fa-gem", "fa-crown", "fa-dragon", "fa-star",
]


def level_for_xp(xp: int) -> dict:
    """Map total XP to {level, name, icon, xp, next_xp, floor_xp}."""
    level = 1
    for i, t in enumerate(LEVEL_THRESHOLDS):
        if xp >= t:
            level = i + 1
    idx = level - 1
    floor_xp = LEVEL_THRESHOLDS[idx]
    next_xp = LEVEL_THRESHOLDS[idx + 1] if idx + 1 < len(LEVEL_THRESHOLDS) else None
    return {
        "level": level,
        "name": LEVEL_NAMES[idx],
        "icon": LEVEL_ICONS[idx],
        "xp": int(xp),
        "floor_xp": int(floor_xp),
        "next_xp": int(next_xp) if next_xp is not None else None,
    }


def xp_for_session(body: "SessionIn") -> int:
    """XP earned for a completed typing session.

    Base from the WPM achieved, bonus for passing, extra for high accuracy,
    and a small daily first-completion bonus. Failing still earns a little so
    retrying never feels punishing.
    """
    xp = max(5, min(60, round(body.wpm * 0.8)))
    if body.passed:
        xp += 20
    if body.accuracy >= 98:
        xp += 15
    elif body.accuracy >= 95:
        xp += 8
    return int(xp)


def get_learner(conn: sqlite3.Connection, user_id: str) -> sqlite3.Row:
    row = conn.execute(
        "SELECT * FROM learner_progress WHERE user_id = ?", (user_id,)
    ).fetchone()
    if row is None:
        conn.execute(
            "INSERT OR IGNORE INTO learner_progress (user_id) VALUES (?)", (user_id,)
        )
        row = conn.execute(
            "SELECT * FROM learner_progress WHERE user_id = ?", (user_id,)
        ).fetchone()
    return row


def award_session_reward(user_id: str, body: "SessionIn") -> dict:
    """Apply XP/coins for one completed session; returns the reward delta.

    Rewards are computed from the session row itself, so repeated submissions
    of the same numbers still pay out (each call is one real practice session).
    Idempotence is guaranteed at the API layer: the client posts each finished
    lesson exactly once.
    """
    xp_gain = xp_for_session(body)
    coins_gain = 2 + (3 if body.passed else 0) + (1 if body.accuracy >= 95 else 0)
    with db() as conn:
        row = get_learner(conn, user_id)
        new_xp = row["xp"] + xp_gain
        new_coins = row["coins"] + coins_gain
        new_level = level_for_xp(new_xp)["level"]
        old_level = level_for_xp(row["xp"])["level"]
        conn.execute(
            "UPDATE learner_progress SET xp = ?, coins = ?, last_level = ?, "
            "updated_at = datetime('now') WHERE user_id = ?",
            (new_xp, new_coins, new_level, user_id),
        )
        leveled_up = new_level > old_level
        # Daily mission: "complete N sessions today"
        today = _today()
        conn.execute(
            """
            INSERT INTO daily_missions (user_id, day, mission, progress, target)
            VALUES (?, ?, 'sessions', 1, 3)
            ON CONFLICT(user_id, day, mission)
            DO UPDATE SET progress = progress + 1
            """,
            (user_id, today),
        )
        # Keep a rolling daily XP counter for missions/dashboard.
        drow = conn.execute(
            "SELECT daily_date, daily_count FROM learner_progress WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        if drow and drow["daily_date"] == today:
            conn.execute(
                "UPDATE learner_progress SET daily_count = daily_count + 1 WHERE user_id = ?",
                (user_id,),
            )
        else:
            conn.execute(
                "UPDATE learner_progress SET daily_date = ?, daily_count = 1 WHERE user_id = ?",
                (today, user_id),
            )
    return {
        "xp_gain": xp_gain,
        "coins_gain": coins_gain,
        "leveled_up": leveled_up,
        "level": new_level,
    }


def achievement_candidates(user_id: str, progress: dict) -> list:
    """Achievements evaluated against the user's current stats.

    Each entry: (id, emoji, name, description, achieved?)
    """
    best_wpm = progress.get("best_wpm", 0)
    best_acc = progress.get("best_accuracy", 0)
    sessions = progress.get("total_sessions", 0)
    streak = progress.get("streak_days", 0)
    passed = progress.get("lessons_passed", 0)
    return [
        ("first_steps", "🌱", "First Steps", "Complete your first session", sessions >= 1),
        ("quick_learner", "📚", "Quick Learner", "Complete 5 sessions", sessions >= 5),
        ("dedicated", "🕯️", "Dedicated Typist", "Complete 25 sessions", sessions >= 25),
        ("perfect_mind", "🎯", "Perfect Mind", "Score 100% accuracy", best_acc >= 100),
        ("sharp", "🏹", "Sharpshooter", "Hit 98%+ accuracy", best_acc >= 98),
        ("speed_demon", "⚡", "Speed Demon", "Reach 40+ WPM", best_wpm >= 40),
        ("lightning", "🚀", "Lightning Fingers", "Reach 60+ WPM", best_wpm >= 60),
        ("consistent_hero", "🔥", "Consistent Hero", "Keep a 7-day streak", streak >= 7),
        ("on_a_roll", "📅", "On a Roll", "Practice 3 days in a row", streak >= 3),
        ("explorer", "🗺️", "Explorer", "Pass 4 missions", passed >= 4),
        ("champion", "👑", "Jungle Champion", "Pass every mission", passed >= 8),
    ]


def check_achievements(user_id: str, progress: dict) -> list:
    """Unlock any newly-earned achievements; returns the freshly unlocked ones."""
    with db() as conn:
        have = {r["ach_id"] for r in conn.execute(
            "SELECT ach_id FROM learner_achievements WHERE user_id = ?", (user_id,))}
        newly = []
        for ach_id, emoji, name, desc, ok in achievement_candidates(user_id, progress):
            if ok and ach_id not in have:
                conn.execute(
                    "INSERT OR IGNORE INTO learner_achievements (user_id, ach_id) VALUES (?, ?)",
                    (user_id, ach_id),
                )
                newly.append({"id": ach_id, "emoji": emoji, "name": name, "desc": desc})
        rows = conn.execute(
            "SELECT ach_id, unlocked_at FROM learner_achievements WHERE user_id = ? ORDER BY unlocked_at",
            (user_id,),
        ).fetchall()
        unlocked = [{"id": r["ach_id"], "unlocked_at": r["unlocked_at"]} for r in rows]
    return newly, unlocked


DAILY_MISSION_DEFS = [
    ("sessions", "Complete 3 typing sessions", 3, 30),
    ("accuracy", "Hit 95%+ accuracy in a session", 1, 40),
    ("pass", "Pass any mission", 1, 50),
]


def ensure_daily_missions(user_id: str, today: str) -> list:
    with db() as conn:
        for mission, label, target, reward in DAILY_MISSION_DEFS:
            conn.execute(
                """
                INSERT OR IGNORE INTO daily_missions
                    (user_id, day, mission, progress, target)
                VALUES (?, ?, ?, 0, ?)
                """,
                (user_id, today, mission, target),
            )
        rows = conn.execute(
            "SELECT mission, progress, target, done, claimed FROM daily_missions "
            "WHERE user_id = ? AND day = ?",
            (user_id, today),
        ).fetchall()
    labels = {m: (label, reward) for m, label, _t, reward in DAILY_MISSION_DEFS}
    return [
        {
            "mission": r["mission"],
            "label": labels.get(r["mission"], (r["mission"], 0))[0],
            "reward": labels.get(r["mission"], (r["mission"], 0))[1],
            "progress": r["progress"],
            "target": r["target"],
            "done": bool(r["done"]),
            "claimed": bool(r["claimed"]),
        }
        for r in rows
    ]


def bump_daily_mission(user_id: str, today: str, kind: str, amount: int = 1) -> list:
    """Advance a mission counter; mark done + auto-award coins when complete."""
    newly_done = []
    with db() as conn:
        # Ensure the mission row exists (idempotent), then advance it.
        target = next((t for m, _l, t, _r in DAILY_MISSION_DEFS if m == kind), 1)
        conn.execute(
            "INSERT OR IGNORE INTO daily_missions (user_id, day, mission, progress, target)"
            " VALUES (?, ?, ?, 0, ?)",
            (user_id, today, kind, target),
        )
        rows = conn.execute(
            "SELECT mission, progress, target, done, claimed FROM daily_missions "
            "WHERE user_id = ? AND day = ? AND mission = ?",
            (user_id, today, kind),
        ).fetchall()
        for r in rows:
            if r["done"]:
                continue
            prog = min(r["target"], r["progress"] + amount)
            done = 1 if prog >= r["target"] else 0
            conn.execute(
                "UPDATE daily_missions SET progress = ?, done = ? WHERE user_id = ? AND day = ? AND mission = ?",
                (prog, done, user_id, today, kind),
            )
            if done:
                newly_done.append(kind)
        # Pay out rewards for missions that just completed.
        for kind in newly_done:
            reward = next((rw for m, _l, _t, rw in DAILY_MISSION_DEFS if m == kind), 0)
            if reward:
                conn.execute(
                    "UPDATE learner_progress SET coins = coins + ? WHERE user_id = ?",
                    (reward, user_id),
                )
    return newly_done


def weak_profile(user_id: str, max_sessions: int = 25) -> dict:
    """Aggregate missed characters/words across recent sessions for Tom."""
    with db() as conn:
        rows = conn.execute(
            "SELECT errors_json FROM sessions WHERE user_id = ? "
            "ORDER BY id DESC LIMIT ?",
            (user_id, max_sessions),
        ).fetchall()
    char_counts: dict = {}
    word_counts: dict = {}
    for r in rows:
        try:
            data = json.loads(r["errors_json"] or "{}")
        except (json.JSONDecodeError, TypeError):
            continue
        # chars is stored as {char: count}
        chars_data = data.get("chars") or {}
        if isinstance(chars_data, dict):
            for c, n in chars_data.items():
                char_counts[c] = char_counts.get(c, 0) + int(n)
        # words may be stored as a list of words OR {word: count} — handle both
        words_data = data.get("words") or {}
        if isinstance(words_data, dict):
            for w, n in words_data.items():
                word_counts[w] = word_counts.get(w, 0) + int(n)
        elif isinstance(words_data, list):
            for w in words_data:
                if isinstance(w, str):
                    word_counts[w] = word_counts.get(w, 0) + 1
    top_chars = sorted(char_counts.items(), key=lambda kv: -kv[1])[:10]
    top_words = sorted(word_counts.items(), key=lambda kv: -kv[1])[:8]
    return {
        "chars": {c: n for c, n in top_chars},
        "words": {w: n for w, n in top_words},
    }


def build_progress(user_id: str) -> dict:
    with db() as conn:
        learner = get_learner(conn, user_id)
        per_lesson = conn.execute(
            "SELECT lesson_index, best_wpm, best_accuracy, attempts, passed "
            "FROM progress WHERE user_id = ? ORDER BY lesson_index",
            (user_id,),
        ).fetchall()
        totals = conn.execute(
            "SELECT COUNT(*) AS n, COALESCE(SUM(duration_s), 0) AS secs, "
            "COALESCE(MAX(wpm), 0) AS best_wpm, "
            "COALESCE(MAX(accuracy), 0) AS best_acc "
            "FROM sessions WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        recent = conn.execute(
            "SELECT lesson_index, lesson_title, wpm, accuracy, passed, "
            "duration_s, created_at FROM sessions "
            "WHERE user_id = ? ORDER BY id DESC LIMIT 20",
            (user_id,),
        ).fetchall()
        streak = compute_streak(conn, user_id)

    level = compute_level(totals["best_wpm"], totals["best_acc"], streak)
    return {
        "user": user_id,
        "xp": learner["xp"],
        "coins": learner["coins"],
        "level_info": level_for_xp(learner["xp"]),
        "streak_days": streak,
        "total_sessions": totals["n"],
        "total_practice_seconds": round(totals["secs"], 1),
        "best_wpm": totals["best_wpm"],
        "best_accuracy": round(totals["best_acc"], 1),
        "lessons_passed": sum(1 for r in per_lesson if r["passed"] and r["lesson_index"] >= 0),
        "per_lesson": [dict(r) for r in per_lesson],
        "recent": [dict(r) for r in recent],
        "level": level,
    }


def ollama_chat(messages: list, timeout: int = 120) -> str:
    payload = json.dumps(
        {"model": COACH_MODEL, "messages": messages, "stream": False}
    ).encode()
    req = urllib.request.Request(
        f"{OLLAMA_URL}/api/chat",
        data=payload,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode())
    return (data.get("message") or {}).get("content", "").strip()


# --------------------------------------------------------------------------
# Request models
# --------------------------------------------------------------------------

class SessionIn(BaseModel):
    lesson_index: int = Field(..., ge=-1)  # -1 = Tom Challenge
    lesson_title: str = Field("", max_length=200)
    wpm: int = Field(0, ge=0, le=1000)
    accuracy: float = Field(0, ge=0, le=100)
    passed: bool = False
    duration_s: float = Field(0, ge=0, le=86400)
    error_chars: dict = Field(default_factory=dict)
    error_words: list = Field(default_factory=list)


class CoachIn(BaseModel):
    pass  # user is derived from the auth token


class RegisterIn(BaseModel):
    username: str = Field(..., min_length=3, max_length=32)
    password: str = Field(..., min_length=6, max_length=128)


class LoginIn(BaseModel):
    username: str = Field(..., min_length=1, max_length=32)
    password: str = Field(..., min_length=1, max_length=128)


# --------------------------------------------------------------------------
# Routes
# --------------------------------------------------------------------------

@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/app.css")
def app_css():
    return FileResponse(STATIC_DIR / "app.css", media_type="text/css")


@app.get("/app.js")
def app_js():
    return FileResponse(STATIC_DIR / "app.js", media_type="application/javascript")


@app.get("/home.css")
def home_css():
    return FileResponse(STATIC_DIR / "home.css", media_type="text/css")


@app.get("/pets.js")
def pets_js():
    return FileResponse(STATIC_DIR / "pets.js", media_type="application/javascript")


@app.get("/api/themes")
def list_themes():
    """User-added themes: live scan of static/themes/*.json.

    Drop a file like themes/neon.json into static/themes/ and it appears in
    the picker immediately — no restart needed. Invalid files are skipped.
    """
    themes = {}
    folder = STATIC_DIR / "themes"
    if folder.is_dir():
        for f in sorted(folder.glob("*.json")):
            try:
                data = json.loads(f.read_text(encoding="utf-8"))
            except Exception as exc:
                log.warning("Skipping theme file %s: %s", f.name, exc)
                continue
            name = str(data.get("name") or f.stem).strip().lower().replace(" ", "-")[:32]
            colors = data.get("colors") or {}
            allowed = {
                "--bg-color", "--text-color", "--main-color", "--error-color",
                "--correct-color", "--panel-color", "--panel-hover-color",
            }
            colors = {k: v for k, v in colors.items()
                      if k in allowed and isinstance(v, str) and re.fullmatch(r"[#a-zA-Z0-9(),. %\-]+", v)}
            if not colors:
                continue
            themes[name] = {
                "label": str(data.get("label") or name.title())[:40],
                "emoji": str(data.get("emoji") or "🎨")[:8],
                "colors": colors,
            }
    return {"themes": themes}


THEME_KEYS = {
    "--bg-color", "--text-color", "--main-color", "--error-color",
    "--correct-color", "--panel-color", "--panel-hover-color",
}
THEME_COLOR_RE = re.compile(r"^[#a-zA-Z0-9(),. %\-]+$")


def parse_theme_file(data: dict, fallback_name: str):
    """Validate a theme dict; returns (name, entry) or raises ValueError."""
    name = str(data.get("name") or fallback_name).strip().lower().replace(" ", "-")[:32]
    if not re.fullmatch(r"[a-z0-9\-]+", name):
        raise ValueError("Theme name may only contain letters, numbers, dashes")
    colors = data.get("colors") or {}
    if not isinstance(colors, dict) or not colors:
        raise ValueError("Theme needs a non-empty 'colors' object")
    clean = {}
    for k, v in colors.items():
        if k not in THEME_KEYS or not isinstance(v, str) or not THEME_COLOR_RE.fullmatch(v):
            continue
        clean[k] = v
    if not clean:
        raise ValueError("No valid color keys found (expected keys like --bg-color)")
    entry = {
        "label": str(data.get("label") or name.title())[:40],
        "emoji": str(data.get("emoji") or "🎨")[:8],
        "colors": clean,
    }
    return name, entry


@app.post("/api/themes/upload")
async def upload_theme(file: UploadFile = File(...)):
    """Upload a theme JSON file into static/themes/ — appears in the picker instantly."""
    fname = (file.filename or "").strip()
    if not fname.lower().endswith(".json"):
        raise HTTPException(status_code=400, detail="Only .json theme files are accepted")
    try:
        raw = await file.read()
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read uploaded file")
    if len(raw) > 16_384:
        raise HTTPException(status_code=400, detail="Theme file too large (max 16 KB)")
    try:
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("Theme file must be a JSON object")
        name, _entry = parse_theme_file(data, Path(fname).stem)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid theme file: {exc}")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid theme file: not valid JSON")
    folder = STATIC_DIR / "themes"
    folder.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^a-zA-Z0-9_.-]", "-", Path(fname).name)[:60] or (name + ".json")
    dest = folder / safe_name
    if dest.exists():
        dest = folder / f"{name}-{int(time.time())}.json"
    await run_in_threadpool(dest.write_text, json.dumps(data, indent=2), "utf-8")
    log.info("Theme uploaded: %s (%s)", dest.name, name)
    return {"ok": True, "name": name, "file": dest.name}



PHOTO_DIR = STATIC_DIR / "themes" / "photos"
PHOTO_TYPES = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
    ".gif": "image/gif", ".webp": "image/webp",
}


@app.post("/api/themes/photo")
async def upload_photo(file: UploadFile = File(...)):
    """Upload a photo to use as the page background.

    Saves into static/themes/photos/ and returns its URL plus a theme name
    the frontend can apply immediately.
    """
    fname = (file.filename or "").strip()
    ext = Path(fname).suffix.lower()
    if ext not in PHOTO_TYPES:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, GIF or WebP photos are accepted")
    try:
        raw = await file.read()
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read uploaded photo")
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Photo too large (max 10 MB)")
    PHOTO_DIR.mkdir(parents=True, exist_ok=True)
    stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", Path(fname).stem)[:40].strip("-") or "photo"
    dest = PHOTO_DIR / f"{stem}{ext}"
    if dest.exists():
        dest = PHOTO_DIR / f"{stem}-{int(time.time())}{ext}"
    await run_in_threadpool(dest.write_bytes, raw)
    name = dest.stem
    log.info("Background photo uploaded: %s", dest.name)
    return {
        "ok": True,
        "name": name,
        "url": f"/themes/photos/{dest.name}",
        "content_type": PHOTO_TYPES[ext],
    }


@app.get("/themes/photos/{fname}")
def get_photo(fname: str):
    """Serve an uploaded background photo with caching."""
    safe = re.sub(r"[^a-zA-Z0-9_.-]", "", fname)
    path = PHOTO_DIR / safe
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Photo not found")
    ext = path.suffix.lower()
    return FileResponse(
        path,
        media_type=PHOTO_TYPES.get(ext, "application/octet-stream"),
        headers={"Cache-Control": "public, max-age=3600"},
    )


@app.get("/api/health")
def health():
    ollama_ok = False
    try:
        req = urllib.request.Request(f"{OLLAMA_URL}/api/tags", method="GET")
        with urllib.request.urlopen(req, timeout=3) as resp:
            names = [m.get("name", "") for m in json.loads(resp.read())["models"]]
        ollama_ok = any(n == COACH_MODEL or n.startswith(COACH_MODEL.split(":")[0]) for n in names)
    except Exception:
        pass
    return {
        "ok": True,
        "db": str(DB_PATH),
        "ollama": {"url": OLLAMA_URL, "reachable": ollama_ok, "model": COACH_MODEL},
        "server_time": now_iso(),
    }


@app.post("/api/register")
def register(body: RegisterIn, request: Request):
    login_limiter.check(f"reg:{client_ip(request)}")
    username = body.username.strip()
    if not username:
        raise HTTPException(status_code=400, detail="Username is required.")
    pass_hash, salt = hash_password(body.password)
    with db() as conn:
        exists = conn.execute(
            "SELECT id FROM users WHERE username = ? COLLATE NOCASE", (username,)
        ).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="That username is already taken.")
        cur = conn.execute(
            "INSERT INTO users (username, pass_hash, salt) VALUES (?, ?, ?)",
            (username, pass_hash, salt),
        )
        user_id = cur.lastrowid
    token = create_session(user_id)
    return {"ok": True, "user": username, "token": token}


@app.post("/api/login")
def login(body: LoginIn, request: Request):
    login_limiter.check(f"login:{client_ip(request)}")
    username = body.username.strip()
    with db() as conn:
        row = conn.execute(
            "SELECT id, pass_hash, salt FROM users WHERE username = ? COLLATE NOCASE",
            (username,),
        ).fetchone()
    if not row or not verify_password(body.password, row["pass_hash"], row["salt"]):
        raise HTTPException(status_code=401, detail="Incorrect username or password.")
    token = create_session(row["id"])
    return {"ok": True, "user": username, "token": token}


@app.post("/api/logout")
def logout(x_token: str | None = Header(default=None)):
    if x_token:
        with db() as conn:
            conn.execute("DELETE FROM auth_tokens WHERE token = ?", (x_token,))
    return {"ok": True}


@app.get("/api/me")
def me(user: str = Depends(current_user)):
    return {"ok": True, "user": user}


@app.get("/api/progress")
def progress(user: str = Depends(current_user)):
    data = build_progress(user)
    # Attach progression-engine state (XP, level, coins, missions, achievements).
    with db() as conn:
        row = get_learner(conn, user)
        data["xp"] = row["xp"]
        data["coins"] = row["coins"]
        data["level_info"] = level_for_xp(row["xp"])
        unlocked = conn.execute(
            "SELECT ach_id FROM learner_achievements WHERE user_id = ?", (user,)
        ).fetchall()
        data["achievements_unlocked"] = [r["ach_id"] for r in unlocked]
    data["missions"] = ensure_daily_missions(user, _today())
    data["achievement_catalog"] = [
        {"id": a[0], "emoji": a[1], "name": a[2], "desc": a[3]}
        for a in achievement_candidates(user, data)
    ]
    return data


@app.post("/api/sessions")
def record_session(body: SessionIn, user: str = Depends(current_user)):
    errors_json = json.dumps({
        "chars": body.error_chars or {},
        "words": body.error_words or [],
    })
    with db() as conn:
        conn.execute(
            "INSERT INTO sessions (user_id, lesson_index, lesson_title, wpm, "
            "accuracy, passed, duration_s, errors_json) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                user,
                body.lesson_index,
                body.lesson_title,
                body.wpm,
                body.accuracy,
                int(body.passed),
                body.duration_s,
                errors_json,
            ),
        )
        conn.execute(
            """
            INSERT INTO progress (user_id, lesson_index, best_wpm, best_accuracy,
                                  attempts, passed, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?)
            ON CONFLICT(user_id, lesson_index) DO UPDATE SET
                best_wpm      = MAX(best_wpm, excluded.best_wpm),
                best_accuracy = CASE
                                    WHEN excluded.best_wpm > best_wpm
                                    THEN excluded.best_accuracy
                                    ELSE best_accuracy END,
                attempts      = attempts + 1,
                passed        = passed OR excluded.passed,
                updated_at    = excluded.updated_at
            """,
            (user, body.lesson_index, body.wpm, body.accuracy,
             int(body.passed), now_iso()),
        )

    # Gamified rewards: XP, coins, level-ups, daily mission progress.
    reward = award_session_reward(user, body)
    progress = build_progress(user)
    newly, unlocked = check_achievements(user, progress)
    today = _today()
    if body.accuracy >= 95:
        bump_daily_mission(user, today, "accuracy")
    if body.passed:
        bump_daily_mission(user, today, "pass")
    missions = ensure_daily_missions(user, today)
    return {
        "ok": True,
        "progress": progress,
        "reward": reward,
        "achievements_new": newly,
        "achievements": unlocked,
        "missions": missions,
    }


@app.post("/api/coach")
def coach(body: CoachIn, user: str = Depends(current_user)):
    llm_limiter.check(f"coach:{user}")
    progress_data = build_progress(user)
    if progress_data["total_sessions"] == 0:
        raise HTTPException(
            status_code=400,
            detail="Complete at least one lesson first, then I can coach you.",
        )

    lesson_lines = "\n".join(
        f"- Lesson {r['lesson_index'] + 1}: best {r['best_wpm']} WPM, "
        f"{round(r['best_accuracy'])}% accuracy, {r['attempts']} attempts"
        for r in progress_data["per_lesson"]
    ) or "- No lessons attempted yet."
    recent_lines = "\n".join(
        f"- {r['created_at']}: lesson {r['lesson_index'] + 1}, "
        f"{r['wpm']} WPM @ {round(r['accuracy'])}%"
        for r in progress_data["recent"][:5]
    ) or "- None."

    prompt = (
        "You are a friendly, concise typing coach. Here are the student's stats:\n\n"
        f"Streak: {progress_data['streak_days']} day(s). "
        f"Total sessions: {progress_data['total_sessions']}. "
        f"Best ever: {progress_data['best_wpm']} WPM at "
        f"{round(progress_data['best_accuracy'])}% accuracy.\n\n"
        f"Per lesson:\n{lesson_lines}\n\n"
        f"Recent sessions:\n{recent_lines}\n\n"
        "Give exactly 3 short, specific, actionable tips to help this student "
        "improve. Mention their streak or best score if relevant. "
        "Keep the whole reply under 80 words. Plain text, no markdown."
    )
    try:
        reply = ollama_chat(
            [
                {"role": "system", "content": "You are Tom, a typing coach."},
                {"role": "user", "content": prompt},
            ]
        )
    except urllib.error.URLError as exc:
        raise HTTPException(status_code=502, detail=f"Ollama unreachable: {exc}")
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"Coach model error: {exc}")
    if not reply:
        raise HTTPException(status_code=502, detail="Coach model returned no text.")
    return {"coach": COACH_MODEL, "tips": reply}


# Characters that cannot be typed on a standard keyboard. LLMs love to sprinkle
# these into generated passages; swap them for typeable equivalents so every
# character of a challenge text is actually reachable.
_UNTYPABLE_MAP = {
    "\u2014": "-",   # em dash
    "\u2013": "-",   # en dash
    "\u2018": "'",   # left single quote
    "\u2019": "'",   # right single quote
    "\u201c": '"',   # left double quote
    "\u201d": '"',   # right double quote
    "\u00b7": ",",   # middle dot
    "\u2026": "...", # ellipsis
    "\u00a0": " ",   # non-breaking space
}


def _typeable(text: str) -> str:
    for bad, good in _UNTYPABLE_MAP.items():
        text = text.replace(bad, good)
    return text


def _extract_json(text: str):
    """Pull the first JSON object out of an LLM reply (tolerates code fences)."""
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("no JSON object found")
    return json.loads(text[start:end + 1])


def _fallback_challenge(progress: dict, weak: dict) -> dict:
    """Deterministic challenge used if the model output is unusable."""
    base = progress["best_wpm"] or 20
    keys = "".join(sorted(weak["chars"].keys()))[:8] or "asdfjkl;"
    words = list(weak["words"].keys())[:4]
    filler = " ".join(words) if words else "the quick brown fox jumps"
    text = f"{filler}. {filler}. " * 2
    return {
        "title": "Tom Challenge",
        "text": text.strip(),
        "target_wpm": max(10, base + 5),
        "target_acc": 95,
        "difficulty": "medium",
        "note": f"Focus on your tricky keys: {keys}",
    }


@app.post("/api/challenge")
def challenge(body: CoachIn, user: str = Depends(current_user)):
    llm_limiter.check(f"challenge:{user}")
    progress = build_progress(user)
    weak = weak_profile(user)
    level = progress["level"]
    base = progress["best_wpm"] or 20

    weak_keys = ", ".join(f"'{c}'" for c in weak["chars"]) or "none yet"
    weak_words = ", ".join(weak["words"]) or "none yet"

    prompt = (
        "You are a typing-game difficulty director. Create ONE practice challenge.\n\n"
        f"Student rank: {level['name']} (best {base} WPM, "
        f"{round(progress['best_accuracy'])}% accuracy, {progress['streak_days']}-day streak).\n"
        f"Most-missed keys: {weak_keys}.\n"
        f"Most-missed words: {weak_words}.\n\n"
        "Write a short passage (25-45 words) that naturally repeats the most-missed "
        "keys/words and is slightly harder than the student's current level. It must be "
        "typeable plain text (no markdown, no quotes-around-whole-passage). Then set a "
        "realistic speed target a little above their best, and an accuracy target.\n\n"
        "Respond with ONLY a valid JSON object, no code fences, exactly like:\n"
        '{"title": "...", "text": "...", "target_wpm": 40, "target_acc": 95, '
        '"difficulty": "medium", "note": "one short encouraging line"}'
    )

    try:
        raw = ollama_chat(
            [
                {"role": "system", "content": "You output only valid JSON. No prose."},
                {"role": "user", "content": prompt},
            ],
            timeout=90,
        )
        data = _extract_json(raw)
        text = _typeable(str(data.get("text", "")).strip())
        if not text or len(text) < 15:
            raise ValueError("empty passage")
        # Clamp targets to sane ranges so a bad model number can't break the game.
        target_wpm = int(data.get("target_wpm", base + 5))
        target_wpm = max(10, min(target_wpm, base + 30))
        target_acc = int(data.get("target_acc", 95))
        target_acc = max(80, min(target_acc, 99))
        difficulty = str(data.get("difficulty", "medium")).lower()
        if difficulty not in ("easy", "medium", "hard"):
            difficulty = "medium"
        challenge_obj = {
            "title": str(data.get("title", "Tom Challenge")).strip()[:80] or "Tom Challenge",
            "text": text,
            "target_wpm": target_wpm,
            "target_acc": target_acc,
            "difficulty": difficulty,
            "note": str(data.get("note", "")).strip()[:160],
        }
    except Exception as exc:  # noqa: BLE001 - any model/parse failure -> fallback
        log.warning("challenge generation failed (%s); using fallback", exc)
        challenge_obj = _fallback_challenge(progress, weak)

    return {"challenge": challenge_obj, "level": level, "coach": COACH_MODEL}


# Original jungle-themed fallback passages for the daily challenge.
DAILY_FALLBACKS = [
    "Roary the lion stretches by the old baobab tree and practices his mightiest roar for the jungle parade.",
    "Bo the warthog waddles to the river, splashes in the cool water, and giggles at the reflection of the moon.",
    "Meerkats march in a tidy line across the warm sand, marching to the beat of the drumming thunder.",
    "Green leaves giggle in the breeze while a bright parrot practices her punctuation along the branch.",
    "The friendly crocodile counts his teeth by the waterfall, then types them out again just for fun.",
    "A curious monkey drops a mango, then types a story about the mango and the muddy morning it made.",
    "Sunset paints the sky orange as all the jungle animals gather to type the day away together.",
]


def _today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


@app.post("/api/daily")
def daily(body: CoachIn, user: str = Depends(current_user)):
    llm_limiter.check(f"daily:{user}")
    today = _today()
    with db() as conn:
        row = conn.execute(
            "SELECT title, text, target_wpm, target_acc, done FROM daily WHERE user_id = ? AND day = ?",
            (user, today),
        ).fetchone()
        if row:
            return {"challenge": dict(row), "cached": True, "day": today}

    progress = build_progress(user)
    base = progress["best_wpm"] or 15
    prompt = (
        "Create ONE fun daily typing challenge for a kid's jungle typing game.\n"
        f"Student rank: {progress['level']['name']} (best {base} WPM).\n"
        "Write a cheerful, kid-friendly passage (25-45 words) about the jungle, animals, "
        "or a silly adventure. Plain typeable text only (no markdown, no quotes around it).\n"
        "Respond with ONLY a valid JSON object, no code fences:\n"
        '{"title": "short fun title", "text": "the passage"}'
    )
    title, text = "Daily Jungle Challenge", None
    try:
        raw = ollama_chat(
            [
                {"role": "system", "content": "You output only valid JSON. No prose."},
                {"role": "user", "content": prompt},
            ],
            timeout=60,
        )
        data = _extract_json(raw)
        candidate = _typeable(str(data.get("text", "")).strip())
        if candidate and len(candidate) >= 20:
            text = candidate
            title = str(data.get("title", title)).strip()[:80] or title
    except Exception as exc:  # noqa: BLE001
        log.warning("daily challenge generation failed (%s); using fallback", exc)
        text = None
    if not text:
        # deterministic fallback by day of year
        doy = datetime.now(timezone.utc).timetuple().tm_yday
        text = DAILY_FALLBACKS[doy % len(DAILY_FALLBACKS)]

    target_wpm = max(10, min(base + 5, 200))
    target_acc = 95
    with db() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO daily (user_id, day, title, text, target_wpm, target_acc, done) "
            "VALUES (?, ?, ?, ?, ?, ?, 0)",
            (user, today, title, text, target_wpm, target_acc),
        )
    return {
        "challenge": {"title": title, "text": text, "target_wpm": target_wpm, "target_acc": target_acc, "done": 0},
        "cached": False,
        "day": today,
    }


@app.post("/api/daily/complete")
def daily_complete(body: CoachIn, user: str = Depends(current_user)):
    with db() as conn:
        conn.execute(
            "UPDATE daily SET done = 1 WHERE user_id = ? AND day = ?",
            (user, _today()),
        )
    return {"ok": True}


# --------------------------------------------------------------------------
# Server-side text-to-speech. Primary engine: Kokoro — a natural, native-
# sounding neural voice. Fallbacks: Piper, then espeak-ng. Fully local (no
# cloud), so the "your stats never leave this machine" promise still holds.
# --------------------------------------------------------------------------

SAY_CACHE_DIR = DATA_DIR / "say_cache"
KOKORO_MODEL = DATA_DIR / "models" / "kokoro-v1.0.onnx"
KOKORO_VOICES = DATA_DIR / "models" / "voices.bin"
PIPER_VOICES = {
    "ryan": DATA_DIR / "voices" / "en_US-ryan-high.onnx",       # bright, energetic (Tom)
    "norman": DATA_DIR / "voices" / "en_US-norman-medium.onnx",  # deeper, rumbly (Roary)
}
DEFAULT_PIPER_VOICE = "ryan"
DEFAULT_VOICE = "am_michael"  # natural American male (Kokoro)
# Frontend voice names (Piper-style) mapped onto Kokoro male voices, so the
# same labels work on every engine without robotic espeak fallbacks.
KOKORO_VOICE_MAP = {
    "ryan": "am_michael",     # bright, energetic man
    "norman": "am_onyx",      # deeper, rumbly man
    "tom": "am_adam",         # friendly coach man
}


def _kokoro_voice(name: str) -> str:
    """Translate any frontend voice label to a real Kokoro voice."""
    n = (name or "").strip().lower()
    if n in KOKORO_VOICE_MAP:
        return KOKORO_VOICE_MAP[n]
    if n.startswith(("am_", "bf_", "af_")):  # already a Kokoro voice id
        return n
    return DEFAULT_VOICE

_kokoro = None
_kokoro_tried = False
_kokoro_lock = threading.Lock()
_piper_voices = {}   # voice key -> loaded PiperVoice (or None)
_piper_lock = threading.Lock()
_synth_lock = threading.Lock()


class SayIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=600)
    voice: str = Field(DEFAULT_VOICE, max_length=24)
    engine: str = Field("auto", max_length=12)  # auto | kokoro | piper | espeak
    speed: float = Field(1.0, ge=0.5, le=2.0)
    pitch: float = Field(1.0, ge=0.5, le=2.0)  # resample-based pitch shift


def _get_kokoro():
    """Load the Kokoro model once (lazily). Returns None if unavailable."""
    global _kokoro, _kokoro_tried
    if _kokoro_tried:
        return _kokoro
    with _kokoro_lock:
        if _kokoro_tried:
            return _kokoro
        try:
            if KOKORO_MODEL.exists() and KOKORO_VOICES.exists():
                from kokoro_onnx import Kokoro
                _kokoro = Kokoro(str(KOKORO_MODEL), str(KOKORO_VOICES))
                print(f"[tts] Kokoro natural voice loaded ({KOKORO_MODEL.name})")
            else:
                print("[tts] Kokoro model missing; falling back")
                _kokoro = None
        except Exception as exc:  # noqa: BLE001
            print(f"[tts] Kokoro unavailable ({exc}); falling back")
            _kokoro = None
        _kokoro_tried = True
    return _kokoro


def _kokoro_synth(text, voice, speed):
    kokoro = _get_kokoro()
    if kokoro is None:
        return None
    voice = _kokoro_voice(voice)
    try:
        import io
        import wave
        import numpy as np
        with _synth_lock:
            samples, sr = kokoro.create(text, voice=voice, speed=speed)
        data = (np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(data.tobytes())
        buf.seek(0)
        return buf.getvalue()
    except Exception:  # noqa: BLE001
        return None


def _get_piper_voice(voice: str = DEFAULT_PIPER_VOICE):
    """Load one Piper voice lazily (cached per key). None if unavailable."""
    key = voice if voice in PIPER_VOICES else DEFAULT_PIPER_VOICE
    if key in _piper_voices:
        return _piper_voices[key]
    with _piper_lock:
        if key not in _piper_voices:
            model = PIPER_VOICES[key]
            try:
                if model.exists():
                    from piper_tts import PiperVoice
                    _piper_voices[key] = PiperVoice.load(str(model))
                    print(f"[tts] Piper voice loaded: {model.name}")
                else:
                    print(f"[tts] Piper model missing: {model.name}; espeak-ng only")
                    _piper_voices[key] = None
            except Exception as exc:  # noqa: BLE001
                print(f"[tts] Piper unavailable ({exc})")
                _piper_voices[key] = None
    return _piper_voices.get(key)


def _pitch_shift_wav(data: bytes, pitch: float) -> bytes:
    """Cheap pitch shift via resampling: pitch<1 -> lower & slower-sounding."""
    if abs(pitch - 1.0) < 0.01:
        return data
    import io
    import wave
    try:
        src = wave.open(io.BytesIO(data), "rb")
        params = src.getparams()
        frames = src.readframes(params.nframes)
        src.close()
        out_sr = max(8000, int(params.framerate * pitch))
        out = io.BytesIO()
        wf = wave.open(out, "wb")
        wf.setnchannels(params.nchannels)
        wf.setsampwidth(params.sampwidth)
        wf.setframerate(out_sr)
        wf.writeframes(frames)
        wf.close()
        return out.getvalue()
    except Exception:  # noqa: BLE001
        return data


def _piper_synth(text, voice: str = DEFAULT_PIPER_VOICE, pitch: float = 1.0):
    import io
    import wave
    vp = _get_piper_voice(voice)
    if vp is None:
        return None
    buf = io.BytesIO()
    with _synth_lock, wave.open(buf, "wb") as wf:
        vp.synthesize_wav(text, wf)
    buf.seek(0)
    return _pitch_shift_wav(buf.getvalue(), pitch)


def _espeak_synth(text, wpm, pitch=1.0):
    """Soft male voice matched to the user's reference clip (~200 Hz F0).

    espeak-ng m3 variant at full pitch (~181 Hz) plus a gentle rubberband
    shift controlled by `pitch` (1.0 = reference match; <1 lower, >1 higher).
    """
    SAY_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    tmp = SAY_CACHE_DIR / f".espeak_{os.getpid()}_{threading.get_ident()}.wav"
    safe = text if not text.startswith("-") else " " + text
    try:
        p = max(0.5, min(1.5, float(pitch)))
    except (TypeError, ValueError):
        p = 1.0
    subprocess.run(
        ["espeak-ng", "-v", "en-us+m3", "-s", str(wpm), "-a", "110",
         "-p", "100", "-w", str(tmp), safe],
        check=True, timeout=30,
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    data = tmp.read_bytes()
    # Gentle pitch shaping with ffmpeg rubberband (quality pitch shift).
    try:
        p = max(0.5, min(1.5, float(pitch)))
    except (TypeError, ValueError):
        p = 1.0
    if abs(p - 1.0) > 0.01:
        shifted = tmp.with_suffix(".shifted.wav")
        try:
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-i", str(tmp),
                 "-af", f"rubberband=tempo=1:pitch={p:.3f}",
                 "-ar", "22050", "-ac", "1", str(shifted)],
                check=True, timeout=30,
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            data = shifted.read_bytes()
            shifted.unlink()
        except Exception:
            pass  # keep the unshifted audio
        tmp.unlink(missing_ok=True)
    else:
        try:
            tmp.unlink()
        except Exception:
            pass
    return data

@app.post("/api/say")
def say(body: SayIn, request: Request):
    say_limiter.check(f"say:{client_ip(request)}")
    text = body.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="No text to speak.")
    # Engine/voice-tagged cache key: bump TTS_ENGINE whenever the voice changes
    # so stale audio from a previous engine is never served again.
    TTS_ENGINE = "kokoro-v3-softmale"
    key = hashlib.sha1(
        f"{TTS_ENGINE}|{body.engine}|{body.voice}|{body.speed}|{body.pitch}|{text}".encode()
    ).hexdigest()[:20]
    SAY_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    out = SAY_CACHE_DIR / f"{key}.wav"
    if not out.exists():
        engine = (body.engine or "auto").lower()
        data = None
        if engine in ("auto", "kokoro"):
            data = _kokoro_synth(text, body.voice, body.speed)
        if data is None and engine in ("auto", "piper"):
            try:
                data = _piper_synth(text, body.voice if body.voice in PIPER_VOICES else DEFAULT_PIPER_VOICE, body.pitch)
            except Exception:  # noqa: BLE001
                data = None
        if data is None:
            try:
                data = _espeak_synth(text, int(body.speed * 165), body.pitch)
            except Exception as exc:  # noqa: BLE001
                raise HTTPException(status_code=500, detail=f"TTS failed: {exc}")
        tmp = SAY_CACHE_DIR / f"{key}.tmp.wav"
        tmp.write_bytes(data)
        tmp.replace(out)
        _evict_say_cache()
    return FileResponse(out, media_type="audio/wav")


_SAY_CACHE_MAX = 500


def _evict_say_cache() -> None:
    """Keep the audio cache bounded: drop the oldest files past the cap."""
    try:
        files = sorted(SAY_CACHE_DIR.glob("*.wav"), key=lambda p: p.stat().st_mtime)
        for old in files[:-_SAY_CACHE_MAX]:
            old.unlink(missing_ok=True)
    except OSError as exc:
        log.warning("say cache eviction failed: %s", exc)


# Warm the natural voice in the background so the first spoken line is fast.
threading.Thread(target=_get_kokoro, daemon=True).start()


if __name__ == "__main__":
    import uvicorn

    # Set TYPING_RELOAD=1 to auto-restart the server when server.py changes.
uvicorn.run(app, host=HOST, port=PORT, log_level="info",
            reload=bool(os.environ.get("TYPING_RELOAD")))