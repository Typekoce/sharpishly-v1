# models/mcp_cyber_security.py
"""
CyberSecurityModel
------------------
A *defensive* security toolkit exposed to the MCP client as a single tool
called ``cyber_security``.

Design goals
~~~~~~~~~~~~
* Extend ``McpToolModel`` so every existing tool keeps working; this class
  simply appends one extra tool definition in ``load_tools()``.
* Keep every action defensive / read-only: it helps you *assess* passwords,
  URLs, hashes and HTTP security headers. It does not attack, scan or
  exploit anything.
* Validate all input (length limits, allow-lists) because the values come
  from an LLM / user and must be treated as untrusted.

Supported actions
~~~~~~~~~~~~~~~~~
* ``password_strength`` - entropy + rule based password audit (never echoes
  or logs the password).
* ``url_risk``          - offline heuristic phishing / suspicious URL check.
* ``hash_text``         - hash text with a strong algorithm and optionally
  verify it against an expected digest (constant-time compare).
* ``security_headers``  - fetch ONE page's response headers and grade the
  presence of common security headers (SSRF-guarded).
"""

import asyncio
import hashlib
import hmac
import ipaddress
import math
import re
import socket
from urllib.parse import urlparse

from models.mcp_tool_model import McpToolModel


# --------------------------------------------------------------------------
# Static data used by the heuristics
# --------------------------------------------------------------------------

# A tiny sample of very common passwords. A real deployment should load a
# much larger list (e.g. the top 100k) from disk.
_COMMON_PASSWORDS = {
    "password", "123456", "12345678", "123456789", "qwerty", "abc123",
    "letmein", "welcome", "admin", "iloveyou", "monkey", "dragon",
    "football", "password1", "passw0rd", "trustno1", "111111", "000000",
}

# Keyboard / alphabet runs that weaken a password.
_SEQUENCES = ("abcdefghijklmnopqrstuvwxyz", "0123456789", "qwertyuiop", "asdfghjkl", "zxcvbnm")

# URL shorteners hide the real destination, so they raise the risk score.
_URL_SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly"}

# TLDs frequently abused in throw-away phishing domains (heuristic only).
_SUSPICIOUS_TLDS = {"zip", "mov", "top", "xyz", "click", "country", "gq", "tk", "ml", "work", "support"}

# Words commonly used to lure people into entering credentials.
_LURE_WORDS = ("login", "verify", "secure", "account", "update", "banking", "confirm", "password", "wallet")

# Security headers we grade, with a short explanation of why each matters.
_SECURITY_HEADERS = {
    "strict-transport-security": "Forces HTTPS (HSTS) and prevents protocol downgrade attacks.",
    "content-security-policy": "Restricts where scripts/styles load from; mitigates XSS.",
    "x-content-type-options": "Should be 'nosniff' to stop MIME-type sniffing.",
    "x-frame-options": "Mitigates clickjacking (or use CSP frame-ancestors).",
    "referrer-policy": "Controls how much referrer data leaks to other sites.",
    "permissions-policy": "Limits access to browser features (camera, mic, geolocation).",
}

# Hash algorithms we allow. MD5/SHA-1 are deliberately excluded because they
# are broken for security purposes.
_ALLOWED_HASHES = {"sha256", "sha384", "sha512", "sha3_256", "blake2b"}


# Valid action names.
_ACTIONS = {"password_strength", "url_risk", "hash_text", "security_headers"}

# Phrases accepted at the start of a free-text request, longest first so that
# e.g. "security headers" wins over a shorter overlapping phrase.
_ACTION_PHRASES = sorted(
    [
        ("password_strength", "password_strength"), ("password strength", "password_strength"),
        ("check password", "password_strength"),
        ("url_risk", "url_risk"), ("url risk", "url_risk"), ("check url", "url_risk"),
        ("hash_text", "hash_text"), ("hash text", "hash_text"), ("hash", "hash_text"),
        ("security_headers", "security_headers"), ("security headers", "security_headers"),
        ("check headers", "security_headers"), ("headers", "security_headers"),
    ],
    key=lambda p: len(p[0]),
    reverse=True,
)


class CyberSecurityModel(McpToolModel):
    """Defensive security helpers + the MCP tool definition that exposes them."""

    # ----------------------------------------------------------------------
    # Tool registration
    # ----------------------------------------------------------------------
    def load_tools(self) -> list:
        """
        Return all tools from the parent model PLUS the ``cyber_security`` tool.

        The controller reads this list once at start-up and maps each tool's
        ``handler`` string to a method on the controller.
        """
        tools = super().load_tools()

        # Guard against duplicates if the parent model ever adds this tool itself.
        if not any(t.get("name") == "cyber_security" for t in tools):
            tools.append({
                "name": "cyber_security",
                "description": (
                    "Defensive security utilities: password strength audit, "
                    "suspicious URL heuristics, secure hashing/verification, "
                    "and HTTP security header grading."
                ),
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": ["password_strength", "url_risk", "hash_text", "security_headers"],
                        },
                        "value": {
                            "type": "string",
                            "description": "Password, URL or text to analyse (meaning depends on action).",
                        },
                        "algorithm": {
                            "type": "string",
                            "enum": sorted(_ALLOWED_HASHES),
                            "default": "sha256",
                            "description": "Hash algorithm for hash_text.",
                        },
                        "expected": {
                            "type": "string",
                            "description": "Optional expected hex digest to verify against (hash_text).",
                        },
                    },
                    "required": ["action", "value"],
                    "additionalProperties": False,
                },
                "handler": "_run_cyber_security_tool",
            })
        return tools

    # ----------------------------------------------------------------------
    # Public entry point (called by the controller)
    # ----------------------------------------------------------------------
    async def _run_cyber_security_tool(self, args: dict) -> dict:
        """
        Validate input and route to the correct action helper.

        Accepts TWO input styles:
        1. Structured: {"action": "hash_text", "value": "hello"}
        2. Free text (what the controller produces when a caller sends a plain
           string): {"query": "hash_text 'hello'"} or
           {"query": "password strength 12345"}

        Raises ``ValueError`` for bad input; the controller converts that into
        a structured error response and writes it to the error log.
        """
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower().replace(" ", "_")
        value = str(safe_args.get("value") or "")

        # Free-text fallback: work out the action (and value) from "query".
        if not action:
            action, value = self._parse_free_text(str(safe_args.get("query") or ""), value)

        if action not in _ACTIONS:
            raise ValueError(
                f"Could not tell which security action you want. Choose one of {sorted(_ACTIONS)} "
                "and give a value, e.g. \"password_strength MyPass123\" or \"url_risk http://example.com\"."
            )
        if not value.strip():
            raise ValueError(f"Action '{action}' needs a value to analyse (e.g. \"{action} <value>\").")
        if len(value) > 2048:
            raise ValueError("Value too long (max 2048 characters).")

        if action == "password_strength":
            return self._password_strength(value)
        if action == "url_risk":
            return self._url_risk(value)
        if action == "hash_text":
            algorithm = str(safe_args.get("algorithm", "sha256")).strip().lower()
            expected = safe_args.get("expected")
            return self._hash_text(value, algorithm, str(expected) if expected else None)
        return await self._security_headers(value)  # action == "security_headers"

    @staticmethod
    def _parse_free_text(query: str, fallback_value: str = "") -> tuple[str, str]:
        """
        Turn a plain-text request into (action, value).

        Examples
        --------
        "password strength 12345"  -> ("password_strength", "12345")
        "hash_text 'hello'"        -> ("hash_text", "hello")
        "check headers example.com"-> ("security_headers", "example.com")
        "http://a.com/login"       -> ("url_risk", "http://a.com/login")   (URL guessed)
        "hello"                    -> ("", "hello")                        (ambiguous)
        """
        text = query.strip()
        lowered = text.lower()

        # Look for a known action phrase at the START of the text.
        for phrase, action in _ACTION_PHRASES:
            if lowered.startswith(phrase):
                rest = text[len(phrase):].strip(" :-\t")
                # Remove one pair of wrapping quotes the caller may have added.
                if len(rest) >= 2 and rest[0] == rest[-1] and rest[0] in "'\"":
                    rest = rest[1:-1]
                return action, rest or fallback_value

        # No keyword: if it looks like a URL, assume the user wants a risk check.
        if re.match(r"^(https?://|www\.)\S+$", lowered):
            return "url_risk", text

        return "", text or fallback_value

    # ----------------------------------------------------------------------
    # Action: password_strength
    # ----------------------------------------------------------------------
    def _password_strength(self, password: str) -> dict:
        """
        Estimate password quality using character-pool entropy plus penalties
        for common passwords, repeated characters and keyboard sequences.

        NOTE: the password itself is deliberately NOT included in the result,
        so it can't leak into logs or chat transcripts.
        """
        # 1. Work out which character classes are in use (the "pool" size).
        pool = 0
        has_lower = bool(re.search(r"[a-z]", password))
        has_upper = bool(re.search(r"[A-Z]", password))
        has_digit = bool(re.search(r"\d", password))
        has_symbol = bool(re.search(r"[^A-Za-z0-9]", password))
        pool += 26 if has_lower else 0
        pool += 26 if has_upper else 0
        pool += 10 if has_digit else 0
        pool += 33 if has_symbol else 0

        # 2. Naive entropy: length * log2(pool size).
        entropy = len(password) * math.log2(pool) if pool else 0.0

        # 3. Collect human-readable findings and apply penalties.
        findings = []
        lowered = password.lower()

        if lowered in _COMMON_PASSWORDS:
            findings.append("This is one of the most commonly used passwords.")
            entropy = min(entropy, 10.0)  # effectively instantly guessable

        if len(password) < 12:
            findings.append("Use at least 12 characters (longer is better).")

        if re.search(r"(.)\1{2,}", password):
            findings.append("Contains a character repeated 3+ times in a row.")
            entropy *= 0.85

        if self._has_sequence(lowered):
            findings.append("Contains an obvious sequence (e.g. 'abcd', '1234', 'qwerty').")
            entropy *= 0.85

        if not (has_lower and has_upper):
            findings.append("Mix upper and lower case letters, or prefer a long passphrase.")
        if not has_digit:
            findings.append("Consider adding digits.")
        if not has_symbol:
            findings.append("Consider adding symbols.")

        # 4. Map entropy bits to a simple rating.
        if entropy < 28:
            rating = "very_weak"
        elif entropy < 36:
            rating = "weak"
        elif entropy < 60:
            rating = "fair"
        elif entropy < 80:
            rating = "strong"
        else:
            rating = "very_strong"

        return {
            "action": "password_strength",
            "length": len(password),
            "estimated_entropy_bits": round(entropy, 1),
            "rating": rating,
            "findings": findings or ["No obvious weaknesses detected."],
            "tip": "A random passphrase of 4-5 unrelated words, stored in a password manager, is both strong and memorable.",
        }

    @staticmethod
    def _has_sequence(text: str, run: int = 4) -> bool:
        """Return True if ``text`` contains ``run`` consecutive chars of a known sequence (either direction)."""
        for seq in _SEQUENCES:
            for candidate in (seq, seq[::-1]):
                for i in range(len(candidate) - run + 1):
                    if candidate[i:i + run] in text:
                        return True
        return False

    # ----------------------------------------------------------------------
    # Action: url_risk
    # ----------------------------------------------------------------------
    def _url_risk(self, url: str) -> dict:
        """
        Score a URL with offline heuristics commonly associated with phishing.

        This is a *triage* aid only. It does NOT visit the URL and cannot
        prove a link is safe; use a reputation service for authoritative checks.
        """
        url = url.strip()
        # Add a scheme if missing so urlparse puts the host in .hostname.
        parsed = urlparse(url if "://" in url else f"http://{url}")
        host = (parsed.hostname or "").lower()
        if not host:
            raise ValueError("Could not parse a hostname from the URL.")

        score = 0
        reasons = []

        # Plain HTTP means credentials/data travel unencrypted.
        if parsed.scheme != "https":
            score += 2
            reasons.append("Does not use HTTPS.")

        # Raw IP address instead of a domain name.
        try:
            ipaddress.ip_address(host)
            score += 3
            reasons.append("Host is a raw IP address rather than a domain name.")
        except ValueError:
            pass

        # '@' in the authority part can disguise the true destination.
        if "@" in parsed.netloc:
            score += 3
            reasons.append("Contains '@' in the address, which can disguise the real host.")

        # Punycode can be used for look-alike (homograph) domains.
        if "xn--" in host:
            score += 2
            reasons.append("Uses punycode (possible look-alike/homograph domain).")

        # Many subdomain levels are often used to mimic trusted brands.
        if host.count(".") >= 4:
            score += 2
            reasons.append("Has an unusually large number of subdomains.")

        # Hyphen-heavy hostnames are typical of throw-away domains.
        if host.count("-") >= 3:
            score += 1
            reasons.append("Hostname contains many hyphens.")

        # Shortened links hide the final destination.
        if host in _URL_SHORTENERS:
            score += 2
            reasons.append("Link shortener hides the real destination.")

        # Frequently abused TLDs.
        if host.rsplit(".", 1)[-1] in _SUSPICIOUS_TLDS:
            score += 1
            reasons.append("Top-level domain is frequently abused in phishing.")

        # Credential-lure keywords in host or path.
        lures = [w for w in _LURE_WORDS if w in host or w in parsed.path.lower()]
        if lures:
            score += min(len(lures), 3)
            reasons.append(f"Contains credential-lure keywords: {', '.join(lures)}.")

        # Very long URLs are often used to hide the real domain.
        if len(url) > 150:
            score += 1
            reasons.append("URL is very long.")

        level = "low" if score <= 2 else "medium" if score <= 5 else "high"
        return {
            "action": "url_risk",
            "host": host,
            "risk_score": score,
            "risk_level": level,
            "reasons": reasons or ["No common phishing indicators found."],
            "note": "Heuristic only - the URL was not visited. Always verify unexpected links independently.",
        }

    # ----------------------------------------------------------------------
    # Action: hash_text
    # ----------------------------------------------------------------------
    def _hash_text(self, text: str, algorithm: str, expected: str | None) -> dict:
        """
        Hash ``text`` with an allow-listed algorithm. If ``expected`` is given,
        compare in constant time so the check doesn't leak timing information.

        Reminder: plain hashes are for integrity checks. Never store passwords
        with them; use a slow KDF such as argon2id, scrypt or bcrypt.
        """
        if algorithm not in _ALLOWED_HASHES:
            raise ValueError(f"Algorithm must be one of: {', '.join(sorted(_ALLOWED_HASHES))}.")

        digest = hashlib.new(algorithm, text.encode("utf-8")).hexdigest()
        result = {"action": "hash_text", "algorithm": algorithm, "digest": digest}

        if expected:
            result["matches_expected"] = hmac.compare_digest(digest.lower(), expected.strip().lower())

        result["note"] = "Not suitable for password storage - use argon2id, scrypt or bcrypt for that."
        return result

    # ----------------------------------------------------------------------
    # Action: security_headers
    # ----------------------------------------------------------------------
    async def _security_headers(self, url: str) -> dict:
        """
        Make a single HEAD request and grade which security headers are present.

        SSRF protections applied:
        * only http/https schemes,
        * the hostname must resolve ONLY to public IP addresses
          (blocks localhost, private LAN, link-local/cloud-metadata ranges),
        * redirects are NOT followed, so the response can't bounce us to an
          internal address.
        """
        url = url.strip()
        parsed = urlparse(url if "://" in url else f"https://{url}")
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            raise ValueError("Only valid http/https URLs are supported.")

        # Resolve in a worker thread so DNS lookups don't block the event loop.
        await self._assert_public_host(parsed.hostname)

        # curl flags: -I HEAD request, -s silent, --max-redirs 0 never follow
        # redirects, --max-time overall timeout, "--" stops option injection.
        cmd = ["curl", "-sI", "--max-redirs", "0", "--max-time", "10", "--", parsed.geturl()]
        raw = await self._run_curl(cmd)

        # Parse "Header-Name: value" lines into a lowercase dictionary.
        headers = {}
        status_line = ""
        for line in raw.splitlines():
            if line.upper().startswith("HTTP/"):
                status_line = line.strip()
            elif ":" in line:
                name, _, val = line.partition(":")
                headers[name.strip().lower()] = val.strip()

        # Grade each header we care about.
        present, missing = {}, []
        for name, why in _SECURITY_HEADERS.items():
            if name in headers:
                present[name] = headers[name]
            else:
                missing.append({"header": name, "why_it_matters": why})

        # Information-leaking headers are worth flagging too.
        leaks = {h: headers[h] for h in ("server", "x-powered-by") if h in headers}

        total = len(_SECURITY_HEADERS)
        score = round(100 * len(present) / total)
        grade = "A" if score >= 90 else "B" if score >= 70 else "C" if score >= 50 else "D" if score >= 30 else "F"

        return {
            "action": "security_headers",
            "url": parsed.geturl(),
            "status": status_line,
            "score": score,
            "grade": grade,
            "present": present,
            "missing": missing,
            "information_disclosure": leaks,
        }

    @staticmethod
    async def _assert_public_host(hostname: str) -> None:
        """Raise ValueError unless every IP the hostname resolves to is public."""
        loop = asyncio.get_running_loop()
        try:
            infos = await loop.run_in_executor(None, socket.getaddrinfo, hostname, None)
        except socket.gaierror:
            raise ValueError("Hostname could not be resolved.")

        for info in infos:
            ip = ipaddress.ip_address(info[4][0])
            if not ip.is_global:  # private, loopback, link-local, reserved...
                raise ValueError("Refusing to contact non-public addresses.")

    @staticmethod
    async def _run_curl(cmd: list[str]) -> str:
        """Run curl without a shell (no injection) with a hard timeout."""
        process = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
        )
        try:
            stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=15)
        except asyncio.TimeoutError:
            process.kill()
            await process.wait()
            raise ValueError("Header request timed out.")

        if process.returncode != 0:
            raise ValueError(stderr.decode("utf-8", errors="replace").strip() or f"curl exited with {process.returncode}.")
        return stdout.decode("utf-8", errors="replace")