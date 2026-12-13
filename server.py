#!/usr/bin/env python3
"""
Ginto Typing Trainer — backend server.

Serves the typing UI (static/index.html) and provides:
  * SQLite-backed progress tracking (sessions, per-lesson bests, streaks)
  * A "Gemma Coach" endpoint that asks a local Ollama model for
    personalized typing tips based on the user's real stats.

Run:  python3 server.py            (defaults to 127.0.0.1:7865)
Env:  TYPING_HOST, TYPING_PORT, OLLAMA_URL, TYPING_COACH_MODEL
"""

import json
import os
import sqlite3
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "typing.db"

HOST = os.environ.get("TYPING_HOST", "127.0.0.1")
PORT = int(os.environ.get("TYPING_PORT", "7788"))
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
COACH_MODEL = os.environ.get("TYPING_COACH_MODEL", "gemma4:latest")

app = FastAPI(title="Ginto Typing Trainer", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/sounds", StaticFiles(directory=STATIC_DIR / "sounds"), name="sounds")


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
            """
        )


init_db()


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------

def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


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


def build_progress(user_id: str) -> dict:
    with db() as conn:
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
            "WHERE user_id = ? ORDER BY id DESC LIMIT 8",
            (user_id,),
        ).fetchall()
        streak = compute_streak(conn, user_id)

    return {
        "user": user_id,
        "streak_days": streak,
        "total_sessions": totals["n"],
        "total_practice_seconds": round(totals["secs"], 1),
        "best_wpm": totals["best_wpm"],
        "best_accuracy": round(totals["best_acc"], 1),
        "lessons_passed": sum(1 for r in per_lesson if r["passed"]),
        "per_lesson": [dict(r) for r in per_lesson],
        "recent": [dict(r) for r in recent],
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
    user: str = Field(..., min_length=1, max_length=64)
    lesson_index: int = Field(..., ge=0)
    lesson_title: str = Field("", max_length=200)
    wpm: int = Field(0, ge=0, le=1000)
    accuracy: float = Field(0, ge=0, le=100)
    passed: bool = False
    duration_s: float = Field(0, ge=0, le=86400)


class CoachIn(BaseModel):
    user: str = Field(..., min_length=1, max_length=64)


# --------------------------------------------------------------------------
# Routes
# --------------------------------------------------------------------------

@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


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


@app.get("/api/progress")
def progress(user: str):
    return build_progress(user)


@app.post("/api/sessions")
def record_session(body: SessionIn):
    with db() as conn:
        conn.execute(
            "INSERT INTO sessions (user_id, lesson_index, lesson_title, wpm, "
            "accuracy, passed, duration_s) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                body.user,
                body.lesson_index,
                body.lesson_title,
                body.wpm,
                body.accuracy,
                int(body.passed),
                body.duration_s,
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
            (body.user, body.lesson_index, body.wpm, body.accuracy,
             int(body.passed), now_iso()),
        )
    return {"ok": True, "progress": build_progress(body.user)}


@app.post("/api/coach")
def coach(body: CoachIn):
    progress_data = build_progress(body.user)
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
                {"role": "system", "content": "You are Gemma, a typing coach."},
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


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT, log_level="info")