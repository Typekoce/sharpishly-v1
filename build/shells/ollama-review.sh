#!/usr/bin/env bash
# Advisory review of staged changes. It never blocks a commit.
export MODEL="${QWEN_MODEL:-qwen2.5:0.5b}"

# Added or changed source only: no deletions, bytecode or built bundles.
FILES=(. ':(exclude)*.pyc' ':(exclude)public/script.js' ':(exclude)public/global.css')

if git diff --cached --quiet --diff-filter=ACMR -- "${FILES[@]}"; then
    echo "[OLLAMA] No source changes to review."
    exit 0
fi

echo "[OLLAMA] Querying local model ($MODEL) for code review..."
# The diff arrives on stdin, so its contents are never run as code.
git diff --cached --diff-filter=ACMR -- "${FILES[@]}" | python3 -c '
import json, os, sys, urllib.request

LIMIT = 5000  # small enough for num_ctx 2048
diff = sys.stdin.buffer.read().decode("utf-8", errors="replace")
if len(diff) > LIMIT:
    print(f"[OLLAMA] Large diff: reviewing the first {LIMIT} of {len(diff)} characters.")

payload = {
    "model": os.environ["MODEL"],
    "messages": [
        {"role": "system", "content": "Review this git diff against DRY principles and thin controllers in 3 bullets."},
        {"role": "user", "content": diff[:LIMIT]},
    ],
    "stream": False,
    "options": {"num_ctx": 2048, "temperature": 0.2},
}
request = urllib.request.Request("http://localhost:11434/api/chat",
    json.dumps(payload).encode(), {"Content-Type": "application/json"})
try:
    with urllib.request.urlopen(request, timeout=120) as response:
        print(json.load(response).get("message", {}).get("content", ""))
except Exception as error:
    print("[OLLAMA] Review skipped:", error)
'
exit 0
