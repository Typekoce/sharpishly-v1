"""Mail actions for GrokController (Himalaya CLI 1.x syntax)."""
import json
import os
import re
from email.message import EmailMessage
from email.utils import getaddresses

_ID = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.:-]*$")
_HEADERS = ("From", "To", "Cc", "Reply-To", "Subject", "Date", "Message-ID")


class GrokMailMixin:
    async def _mail(self, args: dict) -> dict:
        action = str(args.get("action") or "list").strip().lower()
        if action == "send":
            return await self._send_mail(args)
        if action == "folders":
            return {"folders": await self._cli_json(["folder", "list"])}

        folder = self._safe_name(args.get("folder") or "INBOX")
        if action == "list":
            page = max(1, int(args.get("page") or 1))
            cmd = ["envelope", "list", "--folder", folder, "--page", str(page),
                   "--page-size", "20", "--output", "json"]
            q = re.sub(r'["\\\r\n]', " ", str(args.get("search") or "")).strip()[:100]
            if q:
                cmd += [f'subject "{q}" or from "{q}" or body "{q}"']
            return {"emails": json.loads(await self._cli(cmd) or "[]"), "page": page}

        msg_id = str(args.get("id", ""))
        if not _ID.match(msg_id):
            raise ValueError("A valid message id is required.")

        if action == "read":
            cmd = ["message", "read", "--folder", folder]
            for h in _HEADERS:
                cmd += ["--header", h]
            text = await self._cli_json(cmd + [msg_id])
            head, _, body = str(text).replace("\r\n", "\n").partition("\n\n")
            headers = dict(
                (k.strip().lower(), v.strip())
                for k, sep, v in (line.partition(":") for line in head.split("\n")) if sep
            )
            return {"id": msg_id, "headers": headers, "body": body,
                    "self": os.environ.get("HIMALAYA_FROM_ADDRESS", "")}

        if action == "delete":
            await self._cli(["message", "delete", "--folder", folder, msg_id])
        elif action == "move":
            target = self._safe_name(args.get("target"))
            await self._cli(["message", "move", "--folder", folder, target, msg_id])
        elif action in ("flag", "unflag"):
            flag = str(args.get("flag", ""))
            if flag not in ("seen", "flagged"):
                raise ValueError("Flag must be 'seen' or 'flagged'.")
            verb = "add" if action == "flag" else "remove"
            await self._cli(["flag", verb, "--folder", folder, msg_id, flag])
        else:
            raise ValueError(f"Unknown mail action: {action}")
        return {"action": action, "id": msg_id}

    @staticmethod
    def _safe_name(value) -> str:
        name = str(value or "").strip()
        if not name or name.startswith("-") or "\r" in name or "\n" in name:
            raise ValueError("Invalid folder name.")
        return name

    async def _cli(self, cmd: list, **kwargs) -> str:
        res = await self.himalaya._run_cli(cmd, **kwargs)
        if isinstance(res, dict):
            if res.get("returncode") or res.get("status") == "error" or res.get("success") is False:
                raise RuntimeError(str(res.get("stderr") or res.get("error") or "Himalaya failed."))
            res = next((res[k] for k in ("stdout", "output", "data") if k in res), res)
        if isinstance(res, bytes):
            return res.decode("utf-8", "replace")
        return res if isinstance(res, str) else json.dumps(res)

    async def _cli_json(self, cmd: list):
        # --output goes before the trailing positional argument (the message id).
        if cmd[:2] == ["message", "read"]:
            cmd = cmd[:-1] + ["--output", "json", cmd[-1]]
        else:
            cmd = cmd + ["--output", "json"]
        return json.loads(await self._cli(cmd))

    async def _send_mail(self, args: dict) -> dict:
        sender = os.environ.get("HIMALAYA_FROM_ADDRESS", "").strip()
        if not sender:
            raise ValueError("Missing HIMALAYA_FROM_ADDRESS.")
        msg = EmailMessage()  # rejects line breaks in headers
        msg["From"] = sender
        fields = {"To": args.get("recipient"), "Cc": args.get("cc"), "Bcc": args.get("bcc")}
        for name, value in fields.items():
            value = str(value or "").strip()
            if not value:
                continue
            if any("@" not in addr for _, addr in getaddresses([value])):
                raise ValueError(f"Invalid address in {name}.")
            msg[name] = value
        subject = str(args.get("subject", "")).strip()
        if not msg["To"] or not subject:
            raise ValueError("Recipient and subject are required.")
        msg["Subject"] = subject
        if args.get("in_reply_to"):
            msg["In-Reply-To"] = msg["References"] = str(args["in_reply_to"]).strip()
        msg.set_content(str(args.get("message") or args.get("body") or ""))
        output = await self._cli(["message", "send"], input_bytes=msg.as_bytes(), timeout=30)
        return {"action": "send", "recipient": str(msg["To"]), "subject": subject, "output": output}
