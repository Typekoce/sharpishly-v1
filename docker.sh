#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

TOOLS_DIR="$PWD/app/php/storage/ts-tools"
DIST_DIR="$TOOLS_DIR/dist"

# Clean up any prior container/build artifacts before recreating.
docker rm -f ts-builder >/dev/null 2>&1 || true
docker image prune -f --filter "dangling=true" >/dev/null 2>&1 || true

# Ensure dist exists and is writable by www-data (with sudo fallback).
if ! mkdir -p "$DIST_DIR" 2>/dev/null; then
  sudo mkdir -p "$DIST_DIR"
fi
sudo chown -R www-data:www-data "$TOOLS_DIR"
sudo chmod 2775 "$TOOLS_DIR" "$DIST_DIR"

docker build -t ts-builder docker/ts-builder

docker run -d --name ts-builder --restart unless-stopped \
  --network none \
  --user "$(id -u www-data):$(id -g www-data)" \
  --cap-drop ALL \
  --security-opt no-new-privileges \
  --pids-limit 128 \
  --memory 512m \
  -v "$TOOLS_DIR:/work" \
  ts-builder sleep infinity