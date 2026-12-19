#!/usr/bin/env bash
# Start the Ginto Typing Trainer (UI + progress API + Gemma coach).
set -euo pipefail
cd "$(dirname "$0")"

PORT="${TYPING_PORT:-7788}"

# If the app is already up (e.g. started by systemd at boot), don't double-start.
if command -v curl >/dev/null 2>&1 && curl -sf -m 2 "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
    echo "Ginto Typing Trainer is already running on port ${PORT}."
    exit 0
fi

# Resolve a Python interpreter that has the app's dependencies (fastapi, uvicorn).
# PATH order is NOT trusted: /usr/bin/python3 on this machine lacks fastapi and
# can shadow the interpreter that actually works.
candidates=()
[ -n "${TYPING_PYTHON:-}" ] && candidates+=("$TYPING_PYTHON")
[ -x ".venv/bin/python" ] && candidates+=(".venv/bin/python")
for name in python3 python; do
    if command -v "$name" >/dev/null 2>&1; then
        candidates+=("$(command -v "$name")")
    fi
done
candidates+=("${HOME:-/nonexistent}/miniconda3/bin/python3")

for py in "${candidates[@]}"; do
    [ -x "$py" ] || continue
    if "$py" -c "import fastapi, uvicorn" >/dev/null 2>&1; then
        exec "$py" server.py
    fi
done

echo "error: no Python interpreter with fastapi/uvicorn found." >&2
echo "       tried: ${candidates[*]}" >&2
echo "       fix with: python3 -m pip install -r requirements.txt" >&2
exit 1
