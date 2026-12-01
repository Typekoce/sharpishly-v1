#!/usr/bin/env python3
"""
Audio Worker – polls an HTTP endpoint for jobs instead of watching a Samba share.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup
from pypdf import PdfReader

# ──────────────────────────────────────────────────────────────
# Configuration
# ──────────────────────────────────────────────────────────────

JOB_ENDPOINT = "http://sharpishly2.test/php/transfer/index"
STATUS_ENDPOINT = "http://sharpishly2.test/php/transfer/status"

# VOICE = Path.home() / "piper-voices/en_GB-alan-medium/en_GB-alan-medium.onnx"
VOICE = Path.home() / "piper-voices/en_GB-alan-medium.onnx"
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OLLAMA_MODEL = "qwen2.5:0.5b"
MAX_TTS_CHARS = 20_000

# Local working directories
BASE = Path.home() / "sharpishly-audio"
OUTPUT = BASE / "output"
LOGS = BASE / "logs"
PROCESSING = BASE / "processing"

POLL_INTERVAL = 3


# ──────────────────────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────────────────────

def log(job_id: str, message: str) -> None:
    LOGS.mkdir(parents=True, exist_ok=True)
    with open(LOGS / f"{job_id}.log", "a", encoding="utf-8") as f:
        f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {message}\n")
    print(f"[{job_id}] {message}")


def fetch_document(url: str, destination: Path) -> Path:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; AudioWorker/2.0)"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        destination.write_bytes(response.read())
    return destination


def extract_pdf(path: Path) -> str:
    reader = PdfReader(str(path))
    text = "\n\n".join(page.extract_text() or "" for page in reader.pages)
    return clean_text(text)


def extract_html(path: Path) -> str:
    soup = BeautifulSoup(path.read_bytes(), "html.parser")
    for tag in soup(["script", "style", "noscript", "nav", "footer", "header"]):
        tag.decompose()
    return clean_text(soup.get_text(" ", strip=True))


def clean_text(text: str) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    return text[:MAX_TTS_CHARS]


def summarize(text: str) -> str:
    response = requests.post(
        OLLAMA_URL,
        json={
            "model": OLLAMA_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "Summarize the following document clearly and concisely "
                        "for spoken audio. Use plain English."
                    ),
                },
                {"role": "user", "content": text},
            ],
            "stream": False,
        },
        timeout=300,
    )
    response.raise_for_status()
    return response.json()["message"]["content"]


def synthesize(text: str, wav_path: Path) -> None:
    if not text:
        raise ValueError("No text available for speech synthesis")

    if not VOICE.is_file():
        raise FileNotFoundError(f"Piper voice not found: {VOICE}")

    # Piper writes directly to the file; we just need to feed it stdin
    result = subprocess.run(
        [
            "piper",
            "--model", str(VOICE),
            "--output_file", str(wav_path),
        ],
        input=text.encode("utf-8"),
        capture_output=True,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"Piper failed (exit {result.returncode}): "
            f"{result.stderr.decode(errors='replace')}"
        )


def report_status(job: dict, status: str, extra: dict | None = None) -> None:
    """Optional callback to the server. Safe to ignore if STATUS_ENDPOINT is None."""
    if not STATUS_ENDPOINT:
        return
    payload = {"job_id": job["job_id"], "status": status}
    if extra:
        payload.update(extra)
    try:
        requests.post(STATUS_ENDPOINT, json=payload, timeout=10)
    except Exception as e:
        print(f"Warning: could not report status: {e}", file=sys.stderr)


# ──────────────────────────────────────────────────────────────
# Core processing
# ──────────────────────────────────────────────────────────────

def process_job(job: dict) -> None:
    job_id = job["job_id"]
    log(job_id, f"Starting – {job.get('doc_url')}")

    try:
        # Determine file type
        path = urlparse(job["doc_url"]).path.lower()
        suffix = ".pdf" if path.endswith(".pdf") or ".pdf" in path else ".html"

        download_path = OUTPUT / f"{job_id}{suffix}"
        fetch_document(job["doc_url"], download_path)

        if suffix == ".pdf":
            text = extract_pdf(download_path)
        else:
            text = extract_html(download_path)

        if not text:
            raise ValueError("Could not extract readable text")

        if job.get("mode") == "summary":
            log(job_id, "Generating summary with Ollama…")
            text = summarize(text)

        wav_path = OUTPUT / f"{job_id}.wav"
        log(job_id, "Synthesizing speech…")
        synthesize(text, wav_path)

        log(job_id, f"Completed → {wav_path}")
        report_status(job, "completed", {"output_file": str(wav_path)})

    except Exception as error:
        log(job_id, f"Failed: {error}")
        report_status(job, "failed", {"error": str(error)})
        raise


# ──────────────────────────────────────────────────────────────
# Main loop – poll HTTP endpoint
# ──────────────────────────────────────────────────────────────

# def fetch_next_job() -> dict | None:
#     """
#     Call the endpoint.
#     Expected behaviour:
#       - 200 + JSON body  → a job to process
#       - 204 / empty body → no work right now
#       - other            → treat as transient error
#     """
#     try:
#         r = requests.get(JOB_ENDPOINT, timeout=15)
#         if r.status_code == 204 or not r.content.strip():
#             return None
#         r.raise_for_status()
#         return r.json()
#     except Exception as e:
#         print(f"Endpoint error: {e}", file=sys.stderr)
#         return None


def fetch_next_job() -> dict | None:
    """
    Fetch the next available job.

    An empty JSON object/list or HTTP 204 means no job is available.
    """
    try:
        r = requests.get(JOB_ENDPOINT, timeout=15)

        if r.status_code == 204 or not r.content.strip():
            return None

        r.raise_for_status()

        job = r.json()

        if not isinstance(job, dict) or not job.get("job_id"):
            return None

        return job

    except Exception as e:
        print(f"Endpoint error: {e}", file=sys.stderr)
        return None


def main() -> None:
    for d in (OUTPUT, LOGS, PROCESSING):
        d.mkdir(parents=True, exist_ok=True)

    print(f"Audio worker started")
    print(f"  Polling : {JOB_ENDPOINT}")
    print(f"  Output  : {OUTPUT}")
    print(f"  Voice   : {VOICE}")
    print()

    while True:
        job = fetch_next_job()

        if job is None:
            time.sleep(POLL_INTERVAL)
            continue

        job_id = job.get("job_id", "unknown")
        try:
            process_job(job)
        except Exception as e:
            print(f"Worker error on {job_id}: {e}", file=sys.stderr)

        # Small pause after finishing a job before asking for the next one
        time.sleep(1)


if __name__ == "__main__":
    main()