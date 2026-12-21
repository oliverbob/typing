#!/usr/bin/env bash
# Start the Tom Typing Trainer (UI + progress API + Gemma coach).
#
# Usage:
#   ./run.sh            run the server in the foreground (Ctrl-C to stop)
#   ./run.sh start      start the server in the background, save data/server.pid
#   ./run.sh stop       stop the background server
#   ./run.sh restart    stop (if running), then start again
#   ./run.sh status     report whether the server is running
#   ./run.sh install    install a systemd user service: auto-start at boot
#                       (survives reboots), auto-restart on failure.
#                       Idempotent; re-run after moving the repo.
set -euo pipefail
cd "$(dirname "$0")"
SCRIPT_DIR="$PWD"

PORT="${TYPING_PORT:-7788}"
HOST="${TYPING_HOST:-0.0.0.0}"
PID_FILE="data/server.pid"
LOG_FILE="data/server.log"

health() {
    # Probe loopback even when bound to 0.0.0.0, so the check works regardless.
    local base="http://127.0.0.1:${PORT}"
    if command -v curl >/dev/null 2>&1; then
        curl -sf -m 2 "${base}/api/health" >/dev/null 2>&1
    else
        python3 -c "import urllib.request,sys; urllib.request.urlopen(sys.argv[1], timeout=2)" "${base}/api/health" >/dev/null 2>&1
    fi
}

pid_running() {
    [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null
}

# True if the app is up, whether we started it or systemd did.
is_running() {
    pid_running || health
}

# Resolve a Python interpreter that has the app's dependencies (fastapi, uvicorn).
# PATH order is NOT trusted: /usr/bin/python3 on this machine lacks fastapi and
# can shadow the interpreter that actually works.
resolve_python() {
    local candidates=() py
    [ -n "${TYPING_PYTHON:-}" ] && candidates+=("$TYPING_PYTHON")
    [ -x ".venv/bin/python" ] && candidates+=(".venv/bin/python")
    local name
    for name in python3 python; do
        if command -v "$name" >/dev/null 2>&1; then
            candidates+=("$(command -v "$name")")
        fi
    done
    candidates+=("${HOME:-/nonexistent}/miniconda3/bin/python3")

    for py in "${candidates[@]}"; do
        [ -x "$py" ] || continue
        if "$py" -c "import fastapi, uvicorn" >/dev/null 2>&1; then
            printf '%s\n' "$py"
            return 0
        fi
    done

    echo "error: no Python interpreter with fastapi/uvicorn found." >&2
    echo "       tried: ${candidates[*]}" >&2
    echo "       fix with: python3 -m pip install -r requirements.txt" >&2
    return 1
}

do_start() {
    if is_running; then
        echo "Tom Typing Trainer is already running on port ${PORT}."
        return 0
    fi
    local py
    py=$(resolve_python)
    mkdir -p data
    nohup "$py" server.py >>"$LOG_FILE" 2>&1 &
    echo $! >"$PID_FILE"

    local i=0
    while [ "$i" -lt 30 ]; do
        if health; then
            echo "server started (pid $(cat "$PID_FILE")), listening on http://${HOST:-127.0.0.1}:${PORT}"
            return 0
        fi
        sleep 0.5
        i=$((i + 1))
    done
    echo "server process launched (pid $(cat "$PID_FILE")) but health check timed out; see $LOG_FILE"
    return 1
}

do_stop() {
    if pid_running; then
        local pid
        pid=$(cat "$PID_FILE")
        kill "$pid" 2>/dev/null || true
        local i=0
        while kill -0 "$pid" 2>/dev/null && [ "$i" -lt 20 ]; do
            sleep 0.5
            i=$((i + 1))
        done
        kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true
        rm -f "$PID_FILE"
        echo "server stopped"
    elif health; then
        echo "server is running on port ${PORT} but was not started by this script (no PID file);" >&2
        echo "stop it with whatever manages it, e.g. your service manager." >&2
        return 1
    else
        rm -f "$PID_FILE"
        echo "server not running"
    fi
}

do_status() {
    if pid_running; then
        echo "running (pid $(cat "$PID_FILE")) on http://${HOST:-127.0.0.1}:${PORT}"
    elif health; then
        echo "running (not managed by this script) on http://${HOST:-127.0.0.1}:${PORT}"
    else
        echo "not running"
        return 1
    fi
}

# Install a systemd user service so the app starts at boot and is restarted
# on failure. Idempotent: safe to re-run, e.g. after moving the repo.
do_install() {
    if ! command -v systemctl >/dev/null 2>&1; then
        echo "error: systemctl not found; this machine has no systemd." >&2
        return 1
    fi
    local unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
    local unit="$unit_dir/typing.service"
    mkdir -p "$unit_dir"
    local tmp
    tmp=$(mktemp)
    cat >"$tmp" <<EOF
[Unit]
Description=Tom Typing Trainer (UI + SQLite progress + Gemma coach)
After=network.target

[Service]
Type=simple
WorkingDirectory=$SCRIPT_DIR
ExecStart=$SCRIPT_DIR/run.sh
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
EOF
    # mv replaces any pre-existing file or symlink (e.g. a link to
    # deploy/typing.service) instead of following it.
    mv -f "$tmp" "$unit"

    # Make the user manager start at boot without a login. Some policies need
    # root for this; fall back to sudo, then to manual instructions.
    if ! loginctl enable-linger "$(id -un)" 2>/dev/null; then
        echo "note: enabling linger directly failed; trying sudo..."
        if ! sudo loginctl enable-linger "$(id -un)"; then
            echo "warning: run 'sudo loginctl enable-linger $(id -un)' yourself;" >&2
            echo "         until then the service starts only after login." >&2
        fi
    fi

    systemctl --user daemon-reload
    systemctl --user enable typing.service
    if systemctl --user is-active --quiet typing.service; then
        systemctl --user restart typing.service
    else
        systemctl --user start typing.service
    fi
    echo "installed: systemd user service 'typing.service' (enabled; restarts on failure)."
}

case "${1:-run}" in
    run)
        py=$(resolve_python)
        exec "$py" server.py
        ;;
    start)
        do_start
        ;;
    stop)
        do_stop
        ;;
    restart)
        do_stop || true
        do_start
        ;;
    status)
        do_status
        ;;
    install)
        do_install
        ;;
    *)
        echo "usage: $0 [run|start|stop|restart|status|install]" >&2
        exit 2
        ;;
esac