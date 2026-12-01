#!/usr/bin/env python3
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


### TODO use curl instead of samba curl -i http://sharpishly2.test/php/transfer/index
### clean up code

# BASE = Path.home() / "path/to/your/project/storage/audio"
VOICE = Path.home() / "piper-voices/en_GB-alan-medium/en_GB-alan-medium.onnx"
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OLLAMA_MODEL = "qwen2.5:0.5b"
MAX_TTS_CHARS = 20000

QUEUED = BASE / "queued"
PROCESSING = BASE / "processing"
COMPLETED = BASE / "completed"
FAILED = BASE / "failed"
OUTPUT = BASE / "output"
LOGS = BASE / "logs"


def log(job_id, message):
    with open(LOGS / f"{job_id}.log", "a", encoding="utf-8") as f:
        f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {message}\n")


def atomic_move(source, destination):
    shutil.move(str(source), str(destination))


def fetch_document(url, destination):
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; AudioWorker/1.0)"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read()

    destination.write_bytes(data)
    return destination


def extract_pdf(path):
    reader = PdfReader(str(path))
    text = "\n\n".join(page.extract_text() or "" for page in reader.pages)
    return clean_text(text)


def extract_html(path):
    soup = BeautifulSoup(path.read_bytes(), "html.parser")

    for unwanted in soup(["script", "style", "noscript", "nav", "footer", "header"]):
        unwanted.decompose()

    return clean_text(soup.get_text(" ", strip=True))


def clean_text(text):
    text = re.sub(r"\s+", " ", text or "").strip()
    return text[:MAX_TTS_CHARS]


def summarize(text):
    response = requests.post(
        OLLAMA_URL,
        json={
            "model": OLLAMA_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": "Summarize the following document clearly and concisely for spoken audio. Use plain English.",
                },
                {"role": "user", "content": text},
            ],
            "stream": False,
        },
        timeout=300,
    )
    response.raise_for_status()
    return response.json()["message"]["content"]


def synthesize(text, wav_path):
    if not text:
        raise ValueError("No text was available for speech synthesis")

    if not VOICE.is_file():
        raise FileNotFoundError(f"Piper voice not found: {VOICE}")

    with open(wav_path, "wb") as output:
        subprocess.run(
            [
                "piper",
                "--model",
                str(VOICE),
                "--output_file",
                str(wav_path),
            ],
            input=text.encode("utf-8"),
            stdout=output,
            stderr=subprocess.PIPE,
            check=True,
        )


def process_job(job_path):
    job = json.loads(job_path.read_text(encoding="utf-8"))
    job_id = job["job_id"]
    processing_path = PROCESSING / job_path.name

    atomic_move(job_path, processing_path)
    job_path = processing_path

    try:
        log(job_id, f"Processing {job['doc_url']}")

        suffix = ".pdf" if ".pdf" in urlparse(job["doc_url"]).path.lower() else ".html"
        download_path = OUTPUT / f"{job_id}{suffix}"
        fetch_document(job["doc_url"], download_path)

        if suffix == ".pdf":
            text = extract_pdf(download_path)
        else:
            text = extract_html(download_path)

        if not text:
            raise ValueError("Could not extract readable text")

        if job.get("mode") == "summary":
            log(job_id, "Generating summary with Ollama")
            text = summarize(text)

        wav_path = OUTPUT / f"{job_id}.wav"
        synthesize(text, wav_path)

        job.update(
            {
                "status": "completed",
                "completed_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                "output_file": str(wav_path),
            }
        )

        completed_path = COMPLETED / job_path.name
        atomic_move(job_path, completed_path)
        log(job_id, "Completed")

    except Exception as error:
        log(job_id, f"Failed: {error}")
        job.update(
            {
                "status": "failed",
                "failed_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                "error": str(error),
            }
        )

        failed_path = FAILED / job_path.name
        atomic_move(job_path, failed_path)


def main():
    for directory in (QUEUED, PROCESSING, COMPLETED, FAILED, OUTPUT, LOGS):
        directory.mkdir(parents=True, exist_ok=True)

    while True:
        jobs = sorted(QUEUED.glob("*.json"))

        for job_path in jobs:
            try:
                process_job(job_path)
            except Exception as error:
                print(f"Worker error: {error}", file=sys.stderr)

        time.sleep(2)


if __name__ == "__main__":
    main()