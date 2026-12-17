#!/usr/bin/env python3
import ast
import asyncio
import inspect
import json
import operator
import os
import sys
from pathlib import Path

from core.controller import Controller
from models.himalaya_model import HimalayaModel
from models.mcp_tool_model import McpToolModel


def _optional_import(module_path: str, class_name: str):
    try:
        mod = __import__(module_path, fromlist=[class_name])
        return getattr(mod, class_name, None)
    except ImportError:
        return None


McpQwenModel = _optional_import("models.mcp_qwen_model", "McpQwenModel")
McpGmailModel = _optional_import("models.mcp_gmail_model", "McpGmailModel")
CyberSecurityModel = _optional_import("models.mcp_cyber_security", "CyberSecurityModel")
HcmToolModel = _optional_import("models.mcp_hcm_model", "HcmToolModel")


_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
}

_UNARYOPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_MAX_EXP = 1000


def safe_eval(expr: str):
    def _eval(node):
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return node.value
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Pow):
            base = _eval(node.left)
            exp = _eval(node.right)
            if abs(exp) > _MAX_EXP:
                raise ValueError(f"Exponent exceeds maximum allowed ({_MAX_EXP}).")
            return base ** exp
        if isinstance(node, ast.BinOp) and type(node.op) in _BINOPS:
            return _BINOPS[type(node.op)](_eval(node.left), _eval(node.right))
        if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARYOPS:
            return _UNARYOPS[type(node.op)](_eval(node.operand))
        raise ValueError("Unsupported math expression.")

    return _eval(ast.parse(expr, mode="eval"))


def _has_crlf(value: str) -> bool:
    return "\r" in value or "\n" in value


class GrokController(Controller):
    """Simplified MCP + Qwen controller for Grok frontend and CLI."""

    def __init__(self, *args, **kwargs):
        try:
            super().__init__(*args, **kwargs)
        except TypeError:
            super().__init__()

        # Keep a dedicated McpToolModel instance so call_qwen is always available
        # even when tool_model is a subclass like CyberSecurityModel.
        self.base_tool_model = McpToolModel()
        self.tool_model = CyberSecurityModel() if CyberSecurityModel else self.base_tool_model
        self.himalaya = HimalayaModel()
        self.qwen_model = McpQwenModel() if McpQwenModel else None
        self.gmail_model = McpGmailModel() if McpGmailModel else None
        self.hcm_model = HcmToolModel() if HcmToolModel else None

        self.handlers = {
            "calculator": self._run_calculator,
            "qwen": self._run_qwen,
            "himalaya": self._run_himalaya,
            "gmail": self._run_gmail,
            "hcm": self._run_hcm,
            "cyber_security": self._run_cyber_security,
        }
        self.tools = self._build_tool_registry()

    def _build_tool_registry(self) -> dict:
        registry = {t["name"]: t for t in self.base_tool_model.load_tools()}
        if self.tool_model is not self.base_tool_model:
            for t in self.tool_model.load_tools():
                registry[t["name"]] = t
        if self.hcm_model and hasattr(self.hcm_model, "load_tools"):
            for t in self.hcm_model.load_tools():
                registry[t["name"]] = t

        # Ensure explicit handlers remain addressable even if omitted from load_tools()
        for name in self.handlers:
            registry.setdefault(name, {"name": name, "description": f"Built-in {name} handler"})

        return registry

    def list_tools(self) -> list[dict]:
        return [
            {"name": t["name"], "description": t.get("description", "")}
            for t in self.tools.values()
        ]

    @staticmethod
    def _normalize_args(raw_args) -> dict:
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

        if isinstance(raw_args, str):
            text = raw_args.strip()
            if text.startswith("{"):
                try:
                    parsed = json.loads(text)
                    if isinstance(parsed, dict):
                        return parsed.get("args", parsed)
                except json.JSONDecodeError:
                    pass
            return {"query": text, "prompt": text}

        return {}

    async def handle_request(self, payload: dict) -> dict:
        """Unified entry point supporting tool calls and plain prompt/query payloads."""
        data = payload or {}
        has_text_input = any(k in data for k in ("prompt", "query"))
        tool_name = data.get("tool") or ("qwen" if has_text_input else None)
        raw_args = data.get("args", {k: v for k, v in data.items() if k != "tool"})

        if not tool_name or (tool_name not in self.tools and tool_name not in self.handlers):
            return self._err("TOOL_NOT_FOUND", f"Unknown MCP tool: '{tool_name}'.")

        args = self._normalize_args(raw_args)
        handler = self.handlers.get(tool_name, self._run_generic_tool)

        try:
            output = await handler(tool_name, args)
            return {"status": "success", "tool": tool_name, "output": output}
        except Exception as exc:
            self._log_error(tool_name, exc)
            return self._err("EXECUTION_ERROR", str(exc))

    async def qwen(self, prompt: str, model: str = "qwen2.5:0.5b") -> dict:
        """Direct helper for Qwen prompts."""
        return await self.handle_request({"tool": "qwen", "args": {"prompt": prompt, "model": model}})

    # --- Tool Handlers ---

    async def _run_calculator(self, _tool: str, args: dict) -> dict:
        expr = str(args.get("expression") or args.get("query") or "0").strip()
        if len(expr) > 128:
            raise ValueError("Expression exceeds 128 characters.")
        return {"result": safe_eval(expr)}

    # async def _run_qwen(self, _tool: str, args: dict) -> dict:
    #     prompt = str(args.get("prompt") or args.get("query") or "").strip()
    #     model = str(args.get("model") or "qwen2.5:0.5b").strip()
    #     if not prompt:
    #         raise ValueError("Prompt is required for Qwen.")

    #     # Never auto-send email from a raw Qwen prompt; route explicit sends via gmail/himalaya.
    #     if self.qwen_model and hasattr(self.qwen_model, "_run_qenl"):
    #         return await self.qwen_model._run_qenl({"prompt": prompt, "model": model})

    #     return await self.base_tool_model.call_qwen(prompt=prompt, model=model)


    async def _run_qwen(self, _tool: str, args: dict) -> dict:
        prompt = str(args.get("prompt") or args.get("query") or "").strip()
        model = str(args.get("model") or "qwen2.5:0.5b").strip()
        if not prompt:
            raise ValueError("Prompt is required for Qwen.")

        # Never parse or auto-send email from a raw Qwen prompt; route explicit sends via gmail/himalaya.
        if self.qwen_model and hasattr(self.qwen_model, "_run_qenl"):
            return await self.qwen_model._run_qenl({"prompt": prompt, "model": model})

        return await self.base_tool_model.call_qwen(prompt=prompt, model=model)

    # async def _run_himalaya(self, _tool: str, args: dict) -> dict:
    #     payload = dict(args or {})
    #     payload.setdefault("action", "list")
    #     if payload["action"] == "send":
    #         return await self._send_mail(payload)
    #     return await self.himalaya._run_himalaya_tool(payload)

    async def _run_himalaya(self, _tool: str, args: dict) -> dict:
        payload = dict(args or {})
        payload.setdefault("action", "list")
        action = str(payload["action"]).strip().lower()

        if action == "send":
            return await self.himalaya.send_message(
                recipient=str(payload.get("recipient", "")),
                subject=str(payload.get("subject", "")),
                body=str(payload.get("message") or payload.get("body") or ""),
                cc=str(payload.get("cc", "")),
                bcc=str(payload.get("bcc", "")),
                from_addr=payload.get("from_addr") or os.environ.get("HIMALAYA_FROM_ADDRESS") or None,
                account=payload.get("account"),
            )

        return await self.himalaya._run_himalaya_tool(payload)

    async def _run_gmail(self, _tool: str, args: dict) -> dict:
        payload = dict(args or {})
        action = str(payload.get("action", "list")).strip().lower()
        if action == "send":
            return await self._send_mail(payload)
        if self.gmail_model and hasattr(self.gmail_model, "_run_gmail_tool"):
            return await self.gmail_model._run_gmail_tool(payload)
        return await self.himalaya._run_himalaya_tool(payload)

    async def _send_mail(self, args: dict) -> dict:
        sender = os.environ.get("HIMALAYA_FROM_ADDRESS", "").strip()
        recipient = str(args.get("recipient", "")).strip()
        subject = str(args.get("subject", "")).strip()
        body = str(args.get("message") or args.get("body") or "")

        if not sender or _has_crlf(sender):
            raise ValueError("Invalid or missing HIMALAYA_FROM_ADDRESS.")
        if "@" not in recipient or _has_crlf(recipient):
            raise ValueError("Valid recipient email without line breaks is required.")
        if not subject or _has_crlf(subject):
            raise ValueError("Subject without line breaks is required.")

        raw_msg = (
            f"From: {sender}\r\n"
            f"To: {recipient}\r\n"
            f"Subject: {subject}\r\n\r\n"
            f"{body}\r\n"
        ).encode("utf-8")

        output = await self.himalaya._run_cli(["message", "send"], input_bytes=raw_msg, timeout=30)
        return {"action": "send", "sender": sender, "recipient": recipient, "subject": subject, "output": output}

    async def _run_hcm(self, _tool: str, args: dict) -> dict:
        if not self.hcm_model or not hasattr(self.hcm_model, "_run_hcm_tool"):
            raise ValueError("HCM tool model is not available.")
        return await self.hcm_model._run_hcm_tool(args)

    async def _run_cyber_security(self, _tool: str, args: dict) -> dict:
        if hasattr(self.tool_model, "_run_cyber_security_tool"):
            return await self.tool_model._run_cyber_security_tool(args)
        raise ValueError("Cyber security handler is not available.")

    async def _run_generic_tool(self, tool_name: str, args: dict) -> dict:
        tool_def = self.tools.get(tool_name, {})
        handler_name = tool_def.get("handler")
        if handler_name:
            for target in (self.tool_model, self.base_tool_model, self.himalaya, self.qwen_model, self.gmail_model, self.hcm_model):
                fn = getattr(target, handler_name, None) if target else None
                if callable(fn):
                    res = fn(args)
                    return await res if inspect.isawaitable(res) else res

        return {"tool": tool_name, "args": args, "status": "accepted"}

    # --- Helpers ---

    @staticmethod
    def _err(code: str, message: str) -> dict:
        return {"status": "error", "error": {"code": code, "message": message}}

    @staticmethod
    def _log_error(tool_name: str, exc: Exception) -> None:
        # Avoid writing raw args (which may contain email bodies or tokens) to disk.
        log_dir = Path("storage/logs")
        log_dir.mkdir(parents=True, exist_ok=True)
        with open(log_dir / "grok_mcp_error.log", "a", encoding="utf-8") as fh:
            fh.write(f"[ERROR] tool={tool_name} err_type={type(exc).__name__} msg={exc}\n")


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    tool_arg = sys.argv[1] if len(sys.argv) > 1 else "qwen"
    prompt_arg = sys.argv[2] if len(sys.argv) > 2 else "Hello from GrokController"

    ctrl = GrokController()
    if tool_arg == "--tools":
        print(json.dumps(ctrl.list_tools(), indent=2))
    else:
        res = asyncio.run(ctrl.handle_request({"tool": tool_arg, "args": {"prompt": prompt_arg, "query": prompt_arg, "expression": prompt_arg}}))
        print(json.dumps(res, indent=2))