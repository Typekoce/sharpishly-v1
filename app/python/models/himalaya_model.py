# models/himalaya_model.py
import asyncio
import email.utils
import json
import re
import shlex
from collections import Counter
from email.message import EmailMessage
from pathlib import Path
from models.mcp_tool_model import McpToolModel


class HimalayaModel(McpToolModel):
    _SEARCH_START_TOKENS = {
        "not",
        "date",
        "after",
        "from",
        "to",
        "subject",
        "body",
        "flag",
        "order",
    }

    _MAILBOX_SUBCOMMANDS = {
        "envelope",
        "message",
        "flag",
        "attachment",
        "template",
    }

    _OPEN_INTENT = re.compile(r"^\s*(?:please\s+)?(?:open|read|view|display)\b", re.IGNORECASE)

    def __init__(self, default_account: str | None = None, default_folder: str = "INBOX"):
        super().__init__()
        self.default_account = default_account
        self.default_folder = default_folder

    # =========================================================================
    # Low-level CLI Execution
    # =========================================================================

    async def _run_cli(
        self,
        args: list[str],
        account: str | None = None,
        folder: str | None = None,
        json_output: bool = False,
        input_bytes: bytes | None = None,
        timeout: int = 20,
    ) -> str:
        subcmd = args[0].strip().lower() if args else ""
        use_mailbox = bool(folder and subcmd in self._MAILBOX_SUBCOMMANDS)

        async def _exec(include_folder: bool) -> tuple[int, str, str]:
            cmd = ["himalaya"]
            acct = (account or self.default_account or "").strip()
            if acct:
                cmd.extend(["-a", acct])

            # Options must precede trailing positional args (e.g. search queries),
            # otherwise Himalaya parses "-m INBOX" as part of the query.
            cmd.extend(args[:2])
            if include_folder and folder:
                cmd.extend(["-m", folder])
            if json_output:
                cmd.append("--json")
            cmd.extend(args[2:])

            proc = None
            try:
                proc = await asyncio.create_subprocess_exec(
                    *cmd,
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                stdout, stderr = await asyncio.wait_for(
                    proc.communicate(input=input_bytes), timeout=timeout
                )
            except FileNotFoundError:
                raise RuntimeError("Himalaya CLI client is not installed or not in PATH.")
            except asyncio.TimeoutError:
                if proc:
                    proc.kill()
                    await proc.wait()
                raise RuntimeError("Himalaya command timed out.")

            return (
                proc.returncode,
                stdout.decode(errors="replace").strip(),
                stderr.decode(errors="replace").strip(),
            )

        rc, out, err = await _exec(use_mailbox)
        detail = err or out

        if rc != 0 and use_mailbox and (
            "unexpected argument '-m'" in detail or "unexpected argument '--mailbox'" in detail
        ):
            rc, out, err = await _exec(False)
            detail = err or out

        if rc != 0:
            raise RuntimeError(f"Himalaya command failed: {detail}")

        return out

    async def _run_json(self, args: list[str], account: str | None = None, folder: str | None = None) -> dict | list:
        raw = await self._run_cli(args, account=account, folder=folder, json_output=True)
        if not raw:
            return []
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return {"raw_output": raw}

    @staticmethod
    def _validate_email(addr: str) -> str:
        parsed = email.utils.parseaddr(addr)
        if not parsed[1] or "@" not in parsed[1]:
            raise ValueError(f"Invalid email address: {addr}")
        return parsed[1]

    @staticmethod
    def _build_mime_message(
        to: str,
        subject: str,
        body: str,
        from_addr: str | None = None,
        cc: str = "",
        bcc: str = "",
        in_reply_to: str = "",
        references: str = "",
    ) -> bytes:
        msg = EmailMessage()
        if from_addr:
            msg["From"] = from_addr
        msg["To"] = to
        if cc:
            msg["Cc"] = cc
        if bcc:
            msg["Bcc"] = bcc
        msg["Subject"] = subject
        if in_reply_to:
            msg["In-Reply-To"] = in_reply_to
        if references:
            msg["References"] = references
        msg.set_content(body)
        return msg.as_bytes()

    # =========================================================================
    # Search Query Handling
    # =========================================================================

    @classmethod
    def _first_token(cls, raw: str) -> tuple[int | None, str | None]:
        tokens = raw.lower().split()
        for idx, tok in enumerate(tokens):
            cleaned = tok.lstrip("(").split(":")[0]
            if cleaned:
                return idx, cleaned
        return None, None

    @classmethod
    def _is_valid_search_start(cls, raw: str) -> bool:
        idx, first = cls._first_token(raw)
        if first is None or first not in cls._SEARCH_START_TOKENS:
            return False
        if first == "order":
            tokens = raw.lower().split()
            nxt = tokens[idx + 1] if idx + 1 < len(tokens) else ""
            return nxt == "by"
        return True

    @classmethod
    def _normalize_search_query(cls, query: str) -> str | None:
        raw = query.strip()
        if not raw or raw.lower() in {"all", "*"}:
            return None

        # Queries already in Himalaya grammar are passed through untouched.
        if cls._is_valid_search_start(raw):
            return raw

        parts: list[str] = []

        if re.search(r"\b(?:unread|unseen)\b", raw, re.IGNORECASE):
            parts.append("not flag seen")

        from_match = re.search(r"\b(?:emails?|messages?|mail)\s+from\s+([^\s,]+)", raw, re.IGNORECASE)
        if from_match:
            parts.append(f"from {from_match.group(1).strip()}")

        to_match = re.search(r"\b(?:emails?|messages?|mail)\s+to\s+([^\s,]+)", raw, re.IGNORECASE)
        if to_match:
            parts.append(f"to {to_match.group(1).strip()}")

        subj_match = re.search(r"\b(?:about|subject)\s+([^\s,]+)", raw, re.IGNORECASE)
        if subj_match:
            parts.append(f"subject {subj_match.group(1).strip()}")

        if not parts:
            return None

        candidate = " and ".join(parts)
        return candidate if cls._is_valid_search_start(candidate) else None

    @staticmethod
    def _split_query(query: str) -> list[str]:
        try:
            return shlex.split(query)
        except ValueError:
            return query.split()

    # =========================================================================
    # Accounts & Folders
    # =========================================================================

    async def list_accounts(self) -> dict:
        data = await self._run_json(["account", "list"])
        return {"action": "account_list", "accounts": data}

    async def list_folders(self, account: str | None = None) -> dict:
        data = await self._run_json(["folder", "list"], account=account)
        return {"action": "folder_list", "folders": data}

    async def create_folder(self, folder_name: str, account: str | None = None) -> dict:
        if not folder_name.strip():
            raise ValueError("Folder name is required.")
        out = await self._run_cli(["folder", "create", folder_name.strip()], account=account)
        return {"action": "folder_create", "folder": folder_name.strip(), "output": out}

    async def delete_folder(self, folder_name: str, account: str | None = None) -> dict:
        if not folder_name.strip():
            raise ValueError("Folder name is required.")
        out = await self._run_cli(["folder", "delete", folder_name.strip()], account=account)
        return {"action": "folder_delete", "folder": folder_name.strip(), "output": out}

    async def expunge_folder(self, folder: str | None = None, account: str | None = None) -> dict:
        target_folder = folder or self.default_folder
        out = await self._run_cli(["folder", "expunge"], account=account, folder=target_folder)
        return {"action": "folder_expunge", "folder": target_folder, "output": out}


    _OUTPUT_ROOT = Path("output").resolve()

    def _safe_snapshot_path(self, raw_path: str | None) -> Path:
        candidate_str = (raw_path or "output/himalaya_snapshot.json").strip()
        candidate = Path(candidate_str)
        if not candidate.is_absolute() and candidate.parts and candidate.parts[0] != "output":
            candidate = Path("output") / candidate
        resolved = (Path.cwd() / candidate).resolve() if not candidate.is_absolute() else candidate.resolve()
        if resolved != self._OUTPUT_ROOT and self._OUTPUT_ROOT not in resolved.parents:
            raise ValueError("Snapshot path must stay within the output/ directory.")
        return resolved

        async def create_folder(self, folder_name: str, account: str | None = None) -> dict:
            clean_name = folder_name.strip()
            if not clean_name:
                raise ValueError("Folder name is required.")
            try:
                out = await self._run_cli(["folder", "create", clean_name], account=account)
            except RuntimeError as exc:
                if "unrecognized subcommand 'create'" in str(exc).lower() or "unexpected argument 'create'" in str(exc).lower():
                    out = await self._run_cli(["folder", "add", clean_name], account=account)
                else:
                    raise
            return {"action": "folder_create", "folder": clean_name, "output": out}

        async def export_snapshot(
            self,
            output_path: str = "output/himalaya_snapshot.json",
            folder: str | None = None,
            account: str | None = None,
            page_size: int = 50,
        ) -> dict:
            data = await self.list_envelopes(
                page=1, page_size=page_size, folder=folder, account=account, as_json=True
            )
            dest = self._safe_snapshot_path(output_path)
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(json.dumps(data, indent=2), encoding="utf-8")
            return {"action": "export_snapshot", "path": str(dest), "status": "saved"}

    # =========================================================================
    # Envelopes & Messages
    # =========================================================================

    async def list_envelopes(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 20,
        folder: str | None = None,
        account: str | None = None,
        as_json: bool = False,
    ) -> dict:
        if len(query) > 500:
            raise ValueError("Query string too long.")
        target_folder = folder or self.default_folder
        page_num = str(max(1, page))
        size_num = str(max(1, page_size))
        clean_query = query.strip()
        search_query = self._normalize_search_query(clean_query)

        search_ignored = False
        note = None

        if search_query:
            args = [
                "envelope",
                "search",
                "-p",
                page_num,
                "-s",
                size_num,
                *self._split_query(search_query),
            ]
        else:
            args = [
                "envelope",
                "list",
                "-p",
                page_num,
                "-s",
                size_num,
            ]
            if clean_query and clean_query.lower() not in {"all", "*"}:
                search_ignored = True
                note = (
                    f"Query '{clean_query}' is not valid Himalaya search syntax; "
                    "listed envelopes without server-side filtering."
                )

        payload = {
            "action": "list",
            "folder": target_folder,
            "page": page,
            "page_size": page_size,
            "query": query,
        }

        if as_json:
            payload["envelopes"] = await self._run_json(args, account=account, folder=target_folder)
        else:
            payload["raw_output"] = await self._run_cli(
                args, account=account, folder=target_folder, json_output=False
            )

        if search_ignored:
            payload["search_ignored"] = True
            payload["note"] = note
        return payload

    async def read_message(
        self,
        message_id: str,
        folder: str | None = None,
        account: str | None = None,
        raw: bool = False,
        headers: bool = False,
    ) -> dict:
        msg_id = str(message_id).strip()
        if not msg_id:
            raise ValueError("Message ID is required for read.")
        target_folder = folder or self.default_folder
        args = ["message", "read", msg_id]
        if raw:
            args.append("--raw")
        if headers:
            args.append("--headers")

        content = await self._run_cli(args, account=account, folder=target_folder)
        return {
            "action": "read",
            "folder": target_folder,
            "message_id": msg_id,
            "content": content,
        }

    async def open_messages(
        self,
        query: str = "",
        limit: int = 3,
        folder: str | None = None,
        account: str | None = None,
        headers: bool = False,
    ) -> dict:
        limit = max(1, min(int(limit), 10))
        target_folder = folder or self.default_folder
        clean_query = query.strip()

        search_query = self._normalize_search_query(clean_query)
        if clean_query and clean_query.lower() not in {"all", "*"} and not search_query:
            return {
                "action": "open",
                "folder": target_folder,
                "query": query,
                "messages": [],
                "note": (
                    f"Could not interpret '{clean_query}' as a search. "
                    "Use e.g. 'from Reed', 'subject invoice', or 'not flag seen'."
                ),
            }

        if search_query and not re.search(r"\border\s+by\b", search_query, re.IGNORECASE):
            search_query = f"{search_query} order by date desc"

        res = await self.list_envelopes(
            query=search_query or "",
            page=1,
            page_size=limit,
            folder=target_folder,
            account=account,
            as_json=True,
        )
        envelopes = res.get("envelopes") if isinstance(res.get("envelopes"), list) else []

        messages = []
        for env in envelopes[:limit]:
            mid = str(env.get("id", "")).strip()
            if not mid:
                continue
            entry = {
                "message_id": mid,
                "subject": env.get("subject"),
                "from": env.get("from"),
                "date": env.get("date"),
            }
            try:
                msg = await self.read_message(
                    mid, folder=target_folder, account=account, headers=headers
                )
                entry["content"] = msg["content"]
            except RuntimeError as exc:
                entry["error"] = str(exc)
            messages.append(entry)

        return {
            "action": "open",
            "folder": target_folder,
            "query": query,
            "count": len(messages),
            "messages": messages,
        }

    async def send_message(
        self,
        recipient: str,
        subject: str,
        body: str,
        cc: str = "",
        bcc: str = "",
        from_addr: str | None = None,
        account: str | None = None,
    ) -> dict:
        if not recipient.strip():
            raise ValueError("Recipient email address is required.")
        if not subject.strip():
            raise ValueError("Subject is required.")
        if not body.strip():
            raise ValueError("Message body is required.")

        clean_to = self._validate_email(recipient.strip())
        mime_bytes = self._build_mime_message(
            to=clean_to,
            subject=subject.strip(),
            body=body.strip(),
            from_addr=from_addr or account or self.default_account,
            cc=cc.strip(),
            bcc=bcc.strip(),
        )
        out = await self._run_cli(["message", "send"], account=account, input_bytes=mime_bytes, timeout=30)
        return {
            "action": "send",
            "recipient": clean_to,
            "subject": subject.strip(),
            "status": "success",
            "output": out or "Message sent via Himalaya.",
        }

    async def create_draft(
        self,
        subject: str,
        body: str,
        recipient: str = "",
        folder: str = "Drafts",
        account: str | None = None,
    ) -> dict:
        clean_to = self._validate_email(recipient.strip()) if recipient.strip() else ""
        mime_bytes = self._build_mime_message(
            to=clean_to,
            subject=subject.strip() or "(No Subject)",
            body=body,
            from_addr=account or self.default_account,
        )
        out = await self._run_cli(
            ["template", "save"],
            account=account,
            folder=folder,
            input_bytes=mime_bytes,
        )
        return {
            "action": "draft_create",
            "folder": folder,
            "status": "success",
            "output": out or "Draft saved.",
        }

    async def reply_message(
        self,
        message_id: str,
        body: str,
        all_recipients: bool = False,
        folder: str | None = None,
        account: str | None = None,
    ) -> dict:
        msg_id = str(message_id).strip()
        if not msg_id or not body.strip():
            raise ValueError("Message ID and reply body are required.")
        target_folder = folder or self.default_folder
        args = ["message", "reply", msg_id]
        if all_recipients:
            args.append("--all")
        out = await self._run_cli(
            args,
            account=account,
            folder=target_folder,
            input_bytes=body.encode("utf-8"),
            timeout=30,
        )
        return {"action": "reply", "message_id": msg_id, "status": "success", "output": out}

    async def forward_message(
        self,
        message_id: str,
        recipient: str,
        body: str = "",
        folder: str | None = None,
        account: str | None = None,
    ) -> dict:
        msg_id = str(message_id).strip()
        clean_to = self._validate_email(recipient.strip())
        if not msg_id:
            raise ValueError("Message ID is required.")
        target_folder = folder or self.default_folder
        out = await self._run_cli(
            ["message", "forward", msg_id],
            account=account,
            folder=target_folder,
            input_bytes=body.encode("utf-8"),
            timeout=30,
        )
        return {
            "action": "forward",
            "message_id": msg_id,
            "recipient": clean_to,
            "status": "success",
            "output": out,
        }

    async def move_message(
        self,
        message_id: str,
        target_folder: str,
        source_folder: str | None = None,
        account: str | None = None,
    ) -> dict:
        msg_id = str(message_id).strip()
        if not msg_id or not target_folder.strip():
            raise ValueError("Message ID and target folder are required.")
        src = source_folder or self.default_folder
        out = await self._run_cli(
            ["message", "move", msg_id, target_folder.strip()],
            account=account,
            folder=src,
        )
        return {
            "action": "move",
            "message_id": msg_id,
            "from_folder": src,
            "to_folder": target_folder.strip(),
            "output": out,
        }

    async def copy_message(
        self,
        message_id: str,
        target_folder: str,
        source_folder: str | None = None,
        account: str | None = None,
    ) -> dict:
        msg_id = str(message_id).strip()
        if not msg_id or not target_folder.strip():
            raise ValueError("Message ID and target folder are required.")
        src = source_folder or self.default_folder
        out = await self._run_cli(
            ["message", "copy", msg_id, target_folder.strip()],
            account=account,
            folder=src,
        )
        return {
            "action": "copy",
            "message_id": msg_id,
            "from_folder": src,
            "to_folder": target_folder.strip(),
            "output": out,
        }

    async def update_flags(
        self,
        message_ids: list[str] | str,
        flags: list[str] | str,
        mode: str = "add",
        folder: str | None = None,
        account: str | None = None,
    ) -> dict:
        ids = [str(i).strip() for i in (message_ids if isinstance(message_ids, list) else [message_ids]) if str(i).strip()]
        flag_list = [str(f).strip() for f in (flags if isinstance(flags, list) else [flags]) if str(f).strip()]
        if not ids or not flag_list:
            raise ValueError("Message IDs and flags are required.")

        target_folder = folder or self.default_folder
        subcmd = {"add": "add", "remove": "remove", "set": "set"}.get(mode.lower(), "add")
        args = ["flag", subcmd, *ids, *flag_list]
        out = await self._run_cli(args, account=account, folder=target_folder)
        return {
            "action": "flags",
            "mode": subcmd,
            "message_ids": ids,
            "flags": flag_list,
            "output": out,
        }

    async def delete_message(
        self,
        message_ids: list[str] | str,
        folder: str | None = None,
        account: str | None = None,
    ) -> dict:
        ids = [str(i).strip() for i in (message_ids if isinstance(message_ids, list) else [message_ids]) if str(i).strip()]
        if not ids:
            raise ValueError("At least one message ID is required for delete.")
        target_folder = folder or self.default_folder
        out = await self._run_cli(["message", "delete", *ids], account=account, folder=target_folder)
        return {
            "action": "delete",
            "folder": target_folder,
            "deleted_ids": ids,
            "status": "success",
            "output": out,
        }

    # =========================================================================
    # Attachments & Utilities
    # =========================================================================

    async def download_attachments(
        self,
        message_id: str,
        folder: str | None = None,
        account: str | None = None,
    ) -> dict:
        msg_id = str(message_id).strip()
        if not msg_id:
            raise ValueError("Message ID is required to download attachments.")
        target_folder = folder or self.default_folder
        out = await self._run_cli(["attachment", "download", msg_id], account=account, folder=target_folder)
        return {"action": "attachment_download", "message_id": msg_id, "output": out}

    async def sender_digest(
        self,
        folder: str | None = None,
        account: str | None = None,
        page_size: int = 50,
    ) -> dict:
        res = await self.list_envelopes(
            page=1, page_size=page_size, folder=folder, account=account, as_json=True
        )
        envelopes = res.get("envelopes") if isinstance(res.get("envelopes"), list) else []
        counts = Counter()
        for env in envelopes:
            sender = (
                (env.get("from") or {}).get("addr")
                or (env.get("from") or {}).get("address")
                or env.get("sender")
                or "unknown"
            )
            counts[str(sender)] += 1

        return {
            "action": "sender_digest",
            "folder": res.get("folder"),
            "sampled_count": len(envelopes),
            "top_senders": [{"sender": k, "count": v} for k, v in counts.most_common()],
        }

    async def export_snapshot(
        self,
        output_path: str,
        folder: str | None = None,
        account: str | None = None,
        page_size: int = 50,
    ) -> dict:
        data = await self.list_envelopes(
            page=1, page_size=page_size, folder=folder, account=account, as_json=True
        )
        dest = Path(output_path)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(data, indent=2), encoding="utf-8")
        return {"action": "export_snapshot", "path": str(dest), "status": "saved"}

    async def exec_raw(
        self,
        args: list[str],
        account: str | None = None,
        folder: str | None = None,
    ) -> dict:
        if not args or not isinstance(args, list):
            raise ValueError("args must be a non-empty list of CLI tokens.")
        clean_args = [str(a).strip() for a in args if str(a).strip()]
        out = await self._run_cli(clean_args, account=account, folder=folder)
        return {"action": "exec_raw", "args": clean_args, "output": out}

    # =========================================================================
    # MCP Tool Entrypoint
    # =========================================================================

    async def _run_himalaya_tool(self, args: dict) -> dict:
        safe = args or {}
        action = str(safe.get("action", "list")).strip().lower()
        account = safe.get("account")
        folder = safe.get("folder")

        if action in ("list", "search", "open"):
            query = str(safe.get("query", "")).strip()
            if action == "open" or (action != "search" and self._OPEN_INTENT.match(query)):
                return await self.open_messages(
                    query=query,
                    limit=int(safe.get("limit", 3)),
                    folder=folder,
                    account=account,
                    headers=bool(safe.get("headers", False)),
                )
            return await self.list_envelopes(
                query=query,
                page=int(safe.get("page", 1)),
                page_size=int(safe.get("page_size", 20)),
                folder=folder,
                account=account,
                as_json=bool(safe.get("json", False)),
            )
        if action == "read":
            msg_id = safe.get("message_id") or safe.get("query") or ""
            return await self.read_message(
                message_id=str(msg_id),
                folder=folder,
                account=account,
                raw=bool(safe.get("raw", False)),
                headers=bool(safe.get("headers", False)),
            )
        if action == "send":
            return await self.send_message(
                recipient=str(safe.get("recipient", "")),
                subject=str(safe.get("subject", "")),
                body=str(safe.get("message") or safe.get("body") or ""),
                cc=str(safe.get("cc", "")),
                bcc=str(safe.get("bcc", "")),
                account=account,
            )
        if action == "draft":
            return await self.create_draft(
                subject=str(safe.get("subject", "")),
                body=str(safe.get("message") or safe.get("body") or ""),
                recipient=str(safe.get("recipient", "")),
                folder=folder or "Drafts",
                account=account,
            )
        if action == "reply":
            return await self.reply_message(
                message_id=str(safe.get("message_id") or safe.get("query") or ""),
                body=str(safe.get("message") or safe.get("body") or ""),
                all_recipients=bool(safe.get("all", False)),
                folder=folder,
                account=account,
            )
        if action == "forward":
            return await self.forward_message(
                message_id=str(safe.get("message_id") or safe.get("query") or ""),
                recipient=str(safe.get("recipient", "")),
                body=str(safe.get("message") or safe.get("body") or ""),
                folder=folder,
                account=account,
            )
        if action == "move":
            return await self.move_message(
                message_id=str(safe.get("message_id") or safe.get("query") or ""),
                target_folder=str(safe.get("target_folder") or ""),
                source_folder=folder,
                account=account,
            )
        if action == "copy":
            return await self.copy_message(
                message_id=str(safe.get("message_id") or safe.get("query") or ""),
                target_folder=str(safe.get("target_folder") or ""),
                source_folder=folder,
                account=account,
            )
        if action == "flags":
            return await self.update_flags(
                message_ids=safe.get("message_ids") or safe.get("query") or [],
                flags=safe.get("flags") or [],
                mode=str(safe.get("mode", "add")),
                folder=folder,
                account=account,
            )
        if action == "delete":
            return await self.delete_message(
                message_ids=safe.get("message_ids") or safe.get("query") or [],
                folder=folder,
                account=account,
            )
        if action == "accounts":
            return await self.list_accounts()
        if action == "folders":
            return await self.list_folders(account=account)
        if action == "folder_create":
            return await self.create_folder(str(safe.get("folder_name") or safe.get("query") or ""), account=account)
        if action == "folder_delete":
            return await self.delete_folder(str(safe.get("folder_name") or safe.get("query") or ""), account=account)
        if action == "folder_expunge":
            return await self.expunge_folder(folder=folder, account=account)
        if action == "attachments":
            return await self.download_attachments(
                message_id=str(safe.get("message_id") or safe.get("query") or ""),
                folder=folder,
                account=account,
            )
        if action == "sender_digest":
            return await self.sender_digest(
                folder=folder,
                account=account,
                page_size=int(safe.get("page_size", 50)),
            )
        # if action == "export_snapshot":
        #     return await self.export_snapshot(
        #         output_path=str(safe.get("output_path") or "output/himalaya_snapshot.json"),
        #         folder=folder,
        #         account=account,
        #         page_size=int(safe.get("page_size", 50)),
        #     )
        # if action == "exec":
        #     return await self.exec_raw(safe.get("args") or [], account=account, folder=folder)

        if action == "export_snapshot":
            raw_path = safe.get("output_path") or safe.get("path") or "output/himalaya_snapshot.json"
            return await self.export_snapshot(
                output_path=str(raw_path),
                folder=folder,
                account=account,
                page_size=int(safe.get("page_size", 50)),
            )
        if action == "exec":
            if not safe.get("allow_exec"):
                raise PermissionError("Raw CLI execution requires explicit /exec confirmation.")
            return await self.exec_raw(safe.get("args") or [], account=account, folder=folder)

        raise ValueError(f"Unsupported Himalaya action: {action}")