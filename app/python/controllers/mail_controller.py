import os
import re

from core.controller import Controller
from models.himalaya_model import HimalayaModel


class MailController(Controller):
    """Turns mail commands into HimalayaModel actions."""

    # pattern -> action. Named groups become the model's arguments.
    COMMANDS = {
        r"inbox|(?:please )?(?:show|display|list|check) (?:me )?(?:my )?inbox": "list",
        r"search (?P<query>.+)": "search",
        r"read #?(?P<message_id>\d+)": "read",
        r"folders": "folders",
        r"send (?P<recipient>\S+@\S+) *\| *(?P<subject>[^|]+?) *\| *(?P<body>.+)": "send",
        r"reply #?(?P<message_id>\d+) *\| *(?P<body>.+)": "reply",
        r"move #?(?P<message_id>\d+) (?:to )?(?P<target_folder>.+)": "move",
        r"delete #?(?P<message_ids>\d+)": "delete",
    }

    def __init__(self):
        super().__init__()
        self.model = HimalayaModel()

    def match(self, payload: dict) -> dict | None:
        """Return the model arguments for a mail request, otherwise None."""
        tool = payload.get("tool")
        args = payload.get("args", payload)
        if not isinstance(args, dict):
            return None
        if tool == "himalaya":
            # Raw CLI access is never accepted from a web request.
            return {**args, "allow_exec": False}
        if tool not in (None, "qwen"):
            return None
        return self._parse(str(args.get("prompt") or args.get("query") or ""))

    def _parse(self, text: str) -> dict | None:
        text = text.strip().strip("\"'“”‘’").removeprefix("/")
        for pattern, action in self.COMMANDS.items():
            found = re.fullmatch(pattern, text, re.IGNORECASE | re.DOTALL)
            if found:
                return {"action": action, **found.groupdict()}
        return None

    async def execute(self, args: dict) -> dict:
        try:
            result = await self._run(args)
        except (RuntimeError, ValueError, PermissionError) as exc:
            return {"status": "error", "error": {"code": "EXECUTION_ERROR", "message": str(exc)}}
        return {"status": "success", "tool": "himalaya", "output": {"raw_output": self._display(result)}}

    async def _run(self, args: dict) -> dict:
        if args.get("action") != "send":
            return await self.model._run_himalaya_tool(args)
        # The model's tool entry point does not set a sender, so send directly.
        return await self.model.send_message(
            recipient=args.get("recipient", ""),
            subject=args.get("subject", ""),
            body=args.get("body") or args.get("message") or "",
            cc=args.get("cc", ""),
            bcc=args.get("bcc", ""),
            from_addr=os.environ.get("HIMALAYA_FROM_ADDRESS"),
        )

    @staticmethod
    def _display(result: dict) -> str:
        for key in ("content", "raw_output", "output"):
            if result.get(key):
                return str(result[key])
        for key in ("folders", "accounts", "top_senders", "messages"):
            if key in result:
                return "\n".join(str(item) for item in result[key]) or "Nothing found."
        return f"Done: {result.get('action')}"