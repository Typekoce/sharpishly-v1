#!/usr/bin/env bash
set -euo pipefail

LOCK_FILE="/tmp/audio-worker.lock"
exec 9>>"$LOCK_FILE"
if ! flock -n 9; then
    echo "Another audio worker is already running."
    exit 0
fi

ENV_FILE="${ENV_FILE:-.env.audio}"
[[ -f "$ENV_FILE" ]] && source "$ENV_FILE"

MAXIE_HOST="${MAXIE_HOST:-maxie@192.168.0.16}"
PIPER_VENV="${PIPER_VENV:-$HOME/piper-env}"
PIPER_VOICE="${PIPER_VOICE:-$HOME/piper-voices/en_GB-alan-medium.onnx}"
OLLAMA_MODEL="${OLLAMA_MODEL:-qwen2.5:0.5b}"

BASE_DIR="${BASE_DIR:-storage/audio}"
QUEUED_DIR="$BASE_DIR/queued"
PROCESSING_DIR="$BASE_DIR/processing"
COMPLETED_DIR="$BASE_DIR/completed"
FAILED_DIR="$BASE_DIR/failed"
OUTPUT_DIR="$BASE_DIR/output"
LOG_DIR="$BASE_DIR/logs"

mkdir -p "$QUEUED_DIR" "$PROCESSING_DIR" "$COMPLETED_DIR" \
         "$FAILED_DIR" "$OUTPUT_DIR" "$LOG_DIR"

rm -f "$QUEUED_DIR/audio.json"

shopt -s nullglob
job_files=("$QUEUED_DIR"/*.json)
shopt -u nullglob

process_one_job() {
    local queued_path="$1"
    local base_name proc_path log_file
    local job_id doc_url mode out_wav tmp_txt tmp_prompt remote_txt remote_prompt remote_wav
    local rc=0

    base_name="$(basename "$queued_path")"
    proc_path="$PROCESSING_DIR/$base_name"
    log_file="$LOG_DIR/${base_name%.json}.log"

    mv -- "$queued_path" "$proc_path"

    job_id="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("job_id",""))' "$proc_path")"
    doc_url="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("doc_url",""))' "$proc_path")"
    mode="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("mode","full"))' "$proc_path")"

    [[ -n "$job_id" ]] || { echo "Missing job_id" >>"$log_file"; return 1; }
    [[ -n "$doc_url" ]] || { echo "Missing doc_url" >>"$log_file"; return 1; }

    out_wav="$OUTPUT_DIR/${job_id}.wav"
    tmp_txt="/tmp/${job_id}.txt"
    tmp_prompt="/tmp/${job_id}.prompt.json"
    remote_txt="/tmp/${job_id}.txt"
    remote_prompt="/tmp/${job_id}.prompt.json"
    remote_wav="/tmp/${job_id}.wav"

    {
        echo "Starting job: $job_id"

        # 1. Extract readable text from HTML or PDF.
        python3 - "$doc_url" "$tmp_txt" <<'PY'
import io
import re
import sys
import urllib.request
from html.parser import HTMLParser

url, out_path = sys.argv[1], sys.argv[2]
req = urllib.request.Request(
    url,
    headers={"User-Agent": "SharpishlyAudioWorker/1.0"}
)
raw = urllib.request.urlopen(req, timeout=30).read()

class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript"):
            self.skip = True

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript"):
            self.skip = False

    def handle_data(self, data):
        if not self.skip:
            val = data.strip()
            if val:
                self.parts.append(val)

if raw[:4] == b"%PDF":
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(raw))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
else:
    parser = TextExtractor()
    parser.feed(raw.decode("utf-8", errors="ignore"))
    text = "\n".join(parser.parts)

text = re.sub(r"\s+", " ", text).strip()[:8000]
if not text:
    raise RuntimeError("No readable text extracted from document URL.")

with open(out_path, "w", encoding="utf-8") as fh:
    fh.write(text)
PY

        # 2. Optional summarisation via Ollama on maxie.
        if [[ "$mode" == "summary" ]]; then
            python3 - "$tmp_txt" "$OLLAMA_MODEL" > "$tmp_prompt" <<'PY'
import json
import sys

text_path, model = sys.argv[1], sys.argv[2]
with open(text_path, encoding="utf-8") as fh:
    text = fh.read()

payload = {
    "model": model,
    "stream": False,
    "prompt": (
        "Summarise the following document clearly for spoken audio. "
        "Use plain British English and keep it under 250 words:\n\n"
        + text
    ),
}
print(json.dumps(payload))
PY
            scp -q -o BatchMode=yes -o ConnectTimeout=10 \
                "$tmp_prompt" "$MAXIE_HOST:$remote_prompt"

            ssh -o BatchMode=yes -o ConnectTimeout=10 "$MAXIE_HOST" \
                "curl -sf -X POST http://127.0.0.1:11434/api/generate \
                    -H 'Content-Type: application/json' \
                    --data-binary @'$remote_prompt'" \
            | python3 -c 'import json,sys; print(json.load(sys.stdin).get("response","").strip())' \
            > "$tmp_txt"
        fi

        # 3. Synthesize WAV with Piper on maxie and fetch back to seaview.
        scp -q -o BatchMode=yes -o ConnectTimeout=10 \
            "$tmp_txt" "$MAXIE_HOST:$remote_txt"

        ssh -o BatchMode=yes -o ConnectTimeout=10 "$MAXIE_HOST" \
            "'$PIPER_VENV/bin/piper' \
                --model '$PIPER_VOICE' \
                --output_file '$remote_wav' \
                < '$remote_txt'"

        scp -q -o BatchMode=yes -o ConnectTimeout=10 \
            "$MAXIE_HOST:$remote_wav" "$out_wav"

        [[ -s "$out_wav" ]] || {
            echo "Piper produced an empty or missing WAV file." >&2
            exit 1
        }

        echo "Completed job: $job_id -> $out_wav"
    } >"$log_file" 2>&1 || rc=$?

    # Always clean up local and remote temp files for this job.
    rm -f "$tmp_txt" "$tmp_prompt"
    if [[ $rc -ne 0 ]]; then
        rm -f "$out_wav"
    fi
    ssh -o BatchMode=yes -o ConnectTimeout=10 "$MAXIE_HOST" \
        "rm -f '$remote_txt' '$remote_prompt' '$remote_wav'" >/dev/null 2>&1 || true

    return "$rc"
}

for job_file in "${job_files[@]}"; do
    if process_one_job "$job_file"; then
        mv -- "$PROCESSING_DIR/$(basename "$job_file")" "$COMPLETED_DIR/"
    else
        echo "Job failed: $(basename "$job_file") (see $LOG_DIR)" >&2
        mv -- "$PROCESSING_DIR/$(basename "$job_file")" "$FAILED_DIR/"
    fi
done