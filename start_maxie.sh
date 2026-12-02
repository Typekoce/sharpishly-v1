#!/bin/bash
set -euo pipefail

WORKER_DIR="$HOME/Documents/sharpishly"
WORKER_SCRIPT="$WORKER_DIR/audio_worker.sh"
VENV_DIR="$HOME/piper-env"

# Stop any existing audio worker instances.
# This matches the Python worker command, rather than relying on a stale hardcoded PID.
pkill -f "$VENV_DIR/bin/python3 -u $WORKER_SCRIPT" 2>/dev/null || true

# Give the old process a moment to exit.
sleep 1

cd "$WORKER_DIR"

# Make executables installed in the virtual environment available,
# including piper if it was installed there.
export PATH="$VENV_DIR/bin:$PATH"

# Activate the virtual environment as well, for any Python package entry points.
# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"

# Fail immediately if Piper cannot be found.
if ! command -v piper >/dev/null 2>&1; then
    echo "ERROR: piper was not found in PATH." >&2
    echo "Checked: $PATH" >&2
    echo "Install it in the virtual environment with:" >&2
    echo "  $VENV_DIR/bin/pip install piper-tts" >&2
    exit 1
fi

echo "Starting audio worker..."
echo "  Worker : $WORKER_SCRIPT"
echo "  Python : $(command -v python3)"
echo "  Piper  : $(command -v piper)"
echo

exec "$VENV_DIR/bin/python3" -u "$WORKER_SCRIPT"