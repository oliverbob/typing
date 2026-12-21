# Tom Typing Trainer

A touch-typing trainer with the same UI as `took.ai/public/typing.html`, enhanced with:

- **SQLite progress tracking** — every lesson attempt is recorded; best WPM/accuracy
  per lesson, attempt counts, pass marks, total practice time, and day streaks.
- **Gemma Coach** — a local LLM (Ollama, `gemma4:latest` by default) reads your real
  stats and gives 3 short, personalized coaching tips. Stats never leave the machine.
- **More lessons** — 8 lessons (home row → top row → numbers/symbols → punctuation →
  final speed test) with per-lesson targets.
- **Real key sounds** — key presses use actual keystroke samples sliced from a
  multi-key typing recording (`~/Downloads/typing_sound.mp3`), stored as small WAVs
  in `static/sounds/`. Each press picks a random sample with subtle pitch/volume
  variation. Falls back to the original synthesized beep if samples can't load.
- **Graceful degradation** — if the API is unreachable (e.g. the page is served as a
  static file on silverqueen.pro), progress falls back to `localStorage` and everything
  else keeps working.

## Contributors

Everything before Tom (the typing buddy) was introduced was created by
**oliverbob**. From Tom's introduction onward, the project has been mostly
maintained by **Dave**.

## Quick start

```bash
cd ~/repo/typing
./run.sh                 # serves http://127.0.0.1:7788
```

Dependencies: `fastapi`, `uvicorn` (already present in the system Python).
Ollama must be running for the Coach button (`curl http://127.0.0.1:11434/api/tags`).

## Configuration (environment variables)

| Variable             | Default                  | Purpose                          |
|----------------------|--------------------------|----------------------------------|
| `TYPING_HOST`        | `127.0.0.1`              | Bind address                     |
| `TYPING_PORT`        | `7788`                   | Bind port                        |
| `TYPING_TOKEN_TTL_DAYS` | `30`                   | Auth session lifetime           |
| `TYPING_CORS_ORIGIN` | *(unset)*                | Allow one extra frontend origin |
| `OLLAMA_URL`         | `http://127.0.0.1:11434` | Ollama endpoint                  |
| `TYPING_COACH_MODEL` | `gemma4:latest`          | Model used by the Coach button   |

## API

| Method | Path             | Description                                   |
|--------|------------------|-----------------------------------------------|
| GET    | `/`              | The typing UI                                 |
| GET    | `/api/health`    | DB + Ollama reachability                      |
| GET    | `/api/progress?user=<id>` | Streak, bests, per-lesson progress    |
| POST   | `/api/sessions`  | Record a lesson attempt (updates progress)    |
| POST   | `/api/coach`     | Gemma-generated tips from your stats          |

## Optional: run as a systemd user service

`./run.sh install` writes a systemd user unit for *this checkout*, enables it,
and turns on linger so the app also starts at boot without logging in (it
falls back to `sudo` only if linger can't be enabled as your user). It is
idempotent — re-run after moving or cloning the repo elsewhere. Manage it with
`systemctl --user status|restart typing`.

## Data

SQLite database lives at `data/typing.db` (gitignored). Delete it to reset all
progress. Users are identified by a name entered in the UI (stored in the
browser's `localStorage` and sent with each request).

## Deploying to silverqueen.pro

The page is fully self-contained (`static/index.html`). If it is served as a
static file without the Python backend, the app detects the missing API and
falls back to localStorage-only progress — the Coach button will report that
the server is unreachable. To get full features on the web host, run
`server.py` behind a reverse proxy for `/api/*`.