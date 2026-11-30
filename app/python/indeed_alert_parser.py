import json
import re
import urllib.request


def extract_indeed_alerts(raw_text: str) -> list[dict]:
    urls = re.findall(r"https?://(?:[a-z]+\.)?indeed\.com/[^\s<>)\"']+", raw_text)
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    jobs = []
    for idx, url in enumerate(dict.fromkeys(urls)):
        title = lines[idx] if idx < len(lines) else f"Indeed Role {idx + 1}"
        jobs.append({
            "title": title[:160],
            "apply_url": url,
            "job_description": raw_text[:2500],
        })
    return jobs


def post_job_to_app(endpoint: str, payload: dict) -> dict:
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))