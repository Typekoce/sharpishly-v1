import asyncio
import json
import os
from pathlib import Path
import ast
import operator
from core.controller import Controller
from models.mcp_tool_model import McpToolModel
from models.mcp_cyber_security import CyberSecurityModel
from models.mcp_qwen_model import McpQwenModel
from models.mcp_gmail_model import McpGmailModel
from models.himalaya_model import HimalayaModel
from models.mcp_hcm_model import HcmToolModel


_ALLOWED_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}


_ALLOWED_UNARYOPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


def safe_eval(expression: str):
    def _eval(node):
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return node.value
        if isinstance(node, ast.BinOp) and type(node.op) in _ALLOWED_BINOPS:
            return _ALLOWED_BINOPS[type(node.op)](_eval(node.left), _eval(node.right))
        if isinstance(node, ast.UnaryOp) and type(node.op) in _ALLOWED_UNARYOPS:
            return _ALLOWED_UNARYOPS[type(node.op)](_eval(node.operand))
        raise ValueError("Unsupported expression")

    tree = ast.parse(expression, mode="eval")
    return _eval(tree)


class McpClientController(Controller):

    def __init__(self):
        super().__init__()
        # CyberSecurityModel extends McpToolModel, so it returns every existing
        # tool plus the new "cyber_security" tool from load_tools().
        self.model = CyberSecurityModel()
        # Dedicated reference used by the cyber_security handler below.
        self.cyber_model = self.model
        self.qwen_model = McpQwenModel()
        self.gmail_model = McpGmailModel()
        self.himalaya_model = HimalayaModel()
        self.tools = {t["name"]: t for t in self.model.load_tools()}


        # In McpClientController.__init__():
        # self.cyber_model = CyberSecurityModel()
        self.hcm_model = HcmToolModel()
        self.tools = {
            **{t["name"]: t for t in self.model.load_tools()},
            **{t["name"]: t for t in self.hcm_model.load_tools()},
        }

        # Delegator method on McpClientController:
        async def _run_hcm_tool(self, args: dict) -> dict:
            return await self.hcm_model._run_hcm_tool(args)


    def list_tools(self) -> list:
        """Reusable discovery method for available tools."""
        return [{"name": t["name"], "description": t.get("description", "")} for t in self.tools.values()]

    async def handle_request(self, payload: dict) -> dict:
        """Main request orchestrator using atomic helper methods."""
        tool_name = payload.get("tool")
        raw_args = payload.get("args", {})

        tool_def = self._find_tool(tool_name)
        if not tool_def:
            return self._error_response("TOOL_NOT_FOUND", f"Tool '{tool_name}' not found.")

        args = self._normalize_args(raw_args)
        return await self._dispatch_handler(tool_def, args)

    def _find_tool(self, name: str) -> dict | None:
        """Reusable lookup helper."""
        return self.tools.get(name)

    async def _dispatch_handler(self, tool_def: dict, args: dict) -> dict:
        """Reusable execution and exception-handling helper supporting async handlers."""
        handler_name = tool_def.get("handler")
        handler = getattr(self, handler_name, None)

        if not callable(handler):
            return self._error_response("HANDLER_NOT_CALLABLE", f"Handler '{handler_name}' is not callable.")

        try:
            result = await handler(args) if asyncio.iscoroutinefunction(handler) else handler(args)
            return {"status": "success", "tool": tool_def["name"], "output": result}
        except Exception as e:
            import traceback
            tb = traceback.format_exc()

            log_dir = Path("storage/logs")
            log_dir.mkdir(parents=True, exist_ok=True)

            log_path = log_dir / "mcp_error.log"
            with open(log_path, "a", encoding="utf-8") as f:
                f.write(f"--- [ERROR] Tool: {tool_def['name']} | Args: {args} ---\n{tb}\n")

            return self._error_response("EXECUTION_ERROR", f"{str(e)} (Logged to storage/logs/mcp_error.log)")

    def _error_response(self, code: str, message: str) -> dict:
        """Reusable structured error response formatter."""
        return {
            "status": "error",
            "error": {
                "code": code,
                "message": message
            }
        }

    @staticmethod
    def _normalize_args(raw_args) -> dict:
        if isinstance(raw_args, str):
            raw_args = raw_args.strip()
            if raw_args.startswith("{"):
                try:
                    parsed = json.loads(raw_args)
                    if isinstance(parsed, dict):
                        return parsed.get("args", parsed)
                except json.JSONDecodeError:
                    return {"query": raw_args}
            return {"query": raw_args}

        if isinstance(raw_args, dict):
            nested = raw_args.get("args")
            if isinstance(nested, str):
                try:
                    parsed = json.loads(nested)
                    if isinstance(parsed, dict):
                        return {**raw_args, **parsed}
                except json.JSONDecodeError:
                    pass
            return raw_args

        return {}

    # --- Tool Handlers ---

    async def _run_calculator_tool(self, args: dict) -> dict:
        safe_args = args or {}
        expression = str(safe_args.get("expression", "0"))
        if len(expression) > 128:
            raise ValueError("Expression too long.")
        val = safe_eval(expression)
        return {"result": val}

    # async def _run_qenl(self, arguments: dict) -> dict:
    #     safe_arguments = arguments or {}
    #     prompt = str(
    #         safe_arguments.get("prompt")
    #         or safe_arguments.get("query")
    #         or ""
    #     ).strip()

    #     email_args = self.gmail_model.try_parse_email_send(prompt)
    #     if email_args:
    #         return await self.gmail_model._run_gmail_tool(email_args)

    #     return await self.qwen_model._run_qenl(safe_arguments)


    async def _run_qenl(self, arguments: dict) -> dict:
        safe_arguments = arguments or {}
        prompt = str(
            safe_arguments.get("prompt")
            or safe_arguments.get("query")
            or ""
        ).strip()

        # Read-only shortcut: "inbox" lists the inbox
        cleaned = prompt.strip("\"'").lower().lstrip("/").strip()
        if cleaned in {"inbox", "show inbox", "show my inbox", "list inbox", "check inbox"}:
            return await self.himalaya_model._run_himalaya_tool(
                {"action": "list", "folder": "INBOX"}
            )

        email_args = self.gmail_model.try_parse_email_send(prompt)
        if email_args:
            return await self.gmail_model._run_gmail_tool(email_args)

        return await self.qwen_model._run_qenl(safe_arguments)

    async def _run_stock_quote_tool(self, args: dict) -> dict:
        safe_args = args or {}
        ticker = str(safe_args.get("ticker", "AAPL")).upper().strip()
        return {
            "ticker": ticker,
            "price": 189.50,
            "currency": "USD",
            "change": 2.10,
            "change_percent": 1.12,
            "as_of": "2026-11-04T14:28:00Z"
        }

    async def _run_gmail_tool(self, args: dict) -> dict:
        safe_args = dict(args or {})
        action = str(safe_args.get("action", "list")).strip().lower()

        if action == "send":
            return await self._send_gmail_message(safe_args)

        return await self.gmail_model._run_gmail_tool(safe_args)

    async def _send_gmail_message(self, args: dict) -> dict:
        recipient = str(args.get("recipient", "")).strip()
        subject = str(args.get("subject", "")).strip()
        body = str(args.get("message", ""))

        sender = os.environ.get("HIMALAYA_FROM_ADDRESS", "").strip()

        if not sender:
            raise ValueError(
                "HIMALAYA_FROM_ADDRESS is not configured; set it to your Gmail address."
            )

        if not recipient or "@" not in recipient or "." not in recipient.split("@")[-1]:
            raise ValueError("A valid recipient email address is required.")

        if not subject:
            raise ValueError("A subject is required.")

        raw_message = (
            f"From: {sender}\r\n"
            f"To: {recipient}\r\n"
            f"Subject: {subject}\r\n"
            "\r\n"
            f"{body}\r\n"
        ).encode("utf-8")

        output = await self.himalaya_model._run_cli(
            ["message", "send"],
            input_bytes=raw_message,
            timeout=30,
        )

        return {
            "action": "send",
            "sender": sender,
            "recipient": recipient,
            "subject": subject,
            "output": output,
        }

    async def _run_github_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "repo_info")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if len(query) > 256:
            raise ValueError("Query string too long.")

        try:
            if action == "repo_info":
                cmd = ["gh", "repo", "view", query, "--json", "name,description,stargazerCount,url,owner"]
                output = await self._run_cli_secure(cmd)
                return {"action": action, "query": query, "result": json.loads(output) if output.startswith("{") else output}
            elif action == "search_repos":
                cmd = ["gh", "search", "repos", query, "--limit", "5", "--json", "fullName,description,url,stargazersCount"]
                output = await self._run_cli_secure(cmd)
                return {"action": action, "query": query, "result": json.loads(output) if output.startswith("[") else output}
            elif action == "issues_list":
                cmd = ["gh", "issue", "list", "-R", query, "--limit", "5", "--json", "number,title,state,url"]
                output = await self._run_cli_secure(cmd)
                return {"action": action, "query": query, "result": json.loads(output) if output.startswith("[") else output}
            else:
                return {"action": action, "query": query, "status": "success", "note": f"GitHub action '{action}' executed."}
        except Exception as e:
            return {
                "action": action,
                "query": query,
                "status": "simulated",
                "repository": query or "sharpishly/sharpishly",
                "description": "Zero-dependency web application framework and AI agent platform.",
                "url": f"https://github.com/{query or 'sharpishly/sharpishly'}",
                "note": f"Connected via GitHub MCP client bridge (Fallback: {str(e)})"
            }

    async def _run_slack_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if action not in {"post_message", "list_channels"}:
            raise ValueError(f"Unsupported Slack action: {action!r}")
        if not query or len(query) > 512:
            raise ValueError("Query must be between 1 and 512 characters.")

        cmd = ["curl", "-s", "-X", "POST", "https://slack.com/api/chat.postMessage",
               "-H", f"Authorization: Bearer {os.environ.get('SLACK_BOT_TOKEN', '')}",
               "-H", "Content-Type: application/json",
               "-d", json.dumps({"channel": "general", "text": query})]

        output = await self._run_cli_secure(cmd, timeout=10)
        return {"action": action, "query": query, "status": "success", "result": json.loads(output) if output.startswith("{") else output}

    async def _run_notion_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if action not in {"search_pages", "page_content"}:
            raise ValueError(f"Unsupported Notion action: {action!r}")
        if not query or len(query) > 256:
            raise ValueError("Query must be between 1 and 256 characters.")

        cmd = ["curl", "-s", "-X", "POST", "https://api.notion.com/v1/search",
               "-H", f"Authorization: Bearer {os.environ.get('NOTION_API_KEY', '')}",
               "-H", "Notion-Version: 2022-06-28",
               "-H", "Content-Type: application/json",
               "-d", json.dumps({"query": query})]

        output = await self._run_cli_secure(cmd, timeout=10)
        return {"action": action, "query": query, "status": "success", "result": json.loads(output) if output.startswith("{") else output}

    async def _run_firebase_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if action not in {"firestore_get", "auth_lookup"}:
            raise ValueError(f"Unsupported Firebase action: {action!r}")
        if not query or len(query) > 256:
            raise ValueError("Query must be between 1 and 256 characters.")

        cmd = ["firebase", "firestore:get", query, "--json"]
        output = await self._run_cli_secure(cmd, timeout=15)
        return {"action": action, "query": query, "status": "success", "result": json.loads(output) if output.startswith("{") else output}

    async def _run_sentry_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if action not in {"issues_list", "issue_details"}:
            raise ValueError(f"Unsupported Sentry action: {action!r}")
        if not query or len(query) > 512:
            raise ValueError("Query must be between 1 and 512 characters.")

        cmd = ["sentry-cli", "issues", "list", "--project", query, "--format", "json"]
        output = await self._run_cli_secure(cmd, timeout=15)
        return {"action": action, "query": query, "status": "success", "result": json.loads(output) if output.startswith("[") else output}

    async def _run_cli_secure(self, cmd: list[str], timeout: int = 15) -> str:
        process = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
        )
        try:
            stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=timeout)
        except asyncio.TimeoutError:
            process.kill()
            await process.wait()
            raise ValueError("External service CLI timed out.")

        if process.returncode != 0:
            raise ValueError(stderr.decode("utf-8", errors="replace").strip() or f"Command exited with {process.returncode}.")

        return stdout.decode("utf-8", errors="replace").strip()

    async def _run_himalaya_tool(self, args: dict) -> dict:
        return await self.himalaya_model._run_himalaya_tool(args)

    async def _run_cyber_security_tool(self, args: dict) -> dict:
        """
        Handler for the "cyber_security" tool.

        Delegates to CyberSecurityModel, which validates the input and runs one
        of the defensive actions (password_strength, url_risk, hash_text,
        security_headers). Any ValueError it raises is caught by
        _dispatch_handler and returned as a structured EXECUTION_ERROR.
        """
        return await self.cyber_model._run_cyber_security_tool(args)
