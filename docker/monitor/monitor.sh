#!/bin/sh
set -u

INTERVAL="${CHECK_INTERVAL:-30}"
TARGET_URL="${TARGET_URL:-http://127.0.0.1:8080/health}"
PROC_DIR="${PROC_DIR:-/host/proc}"
[ -d "$PROC_DIR" ] || PROC_DIR="/proc"

while true; do
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  load=$(awk '{print $1, $2, $3}' "$PROC_DIR/loadavg" 2>/dev/null || echo "n/a")
  mem_pct=$(awk '/MemTotal:/{t=$2} /MemAvailable:/{a=$2} END{if(t>0) printf "%.1f", (t-a)/t*100; else print "0"}' "$PROC_DIR/meminfo" 2>/dev/null || echo "0")
  code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 5 "$TARGET_URL" 2>/dev/null || echo "000")

  echo "$ts load=[$load] mem=${mem_pct}% target=$TARGET_URL http=$code"
  sleep "$INTERVAL"
done
