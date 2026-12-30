#!/usr/bin/env bash
set -e

URL="https://poster.brickmmo.com/?poster=-P9_UMbVzx4ycI0suyoM"
PROJECT_DIR="$HOME/Desktop/poster-v1/k107"

if [[ -z "${DISPLAY:-}" && -z "${WAYLAND_DISPLAY:-}" ]]; then
    echo "Open Terminal on delta's desktop and run p1.sh there."
    exit 1
fi

cd "$PROJECT_DIR"

sleep 30

if command -v chromium >/dev/null 2>&1; then
    BROWSER=chromium
elif command -v chromium-browser >/dev/null 2>&1; then
    BROWSER=chromium-browser
else
    echo "Chromium was not found."
    exit 1
fi

"$BROWSER" --kiosk --password-store=basic "$URL" &

sleep 5

wtype -M alt -M logo -k h -m logo -m alt || echo "Could not hide cursor" >&2

exec sudo -n "$PROJECT_DIR/.venv/bin/python" "$PROJECT_DIR/p1.py"