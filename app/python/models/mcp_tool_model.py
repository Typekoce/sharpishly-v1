import asyncio
import json
from core.model import Model


class McpToolModel(Model):
    def __init__(self):
        super().__init__()

    def load_tools(self) -> list:
        return [
            {
                "name": "calculator",
                "description": "Evaluates safe mathematical and arithmetic expressions.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "expression": {"type": "string"}
                    },
                    "required": ["expression"]
                },
                "handler": "_run_calculator_tool"
            },
            {
                "name": "stock_quote",
                "description": "Retrieves real-time stock quote and market data for a given ticker symbol.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "ticker": {"type": "string"}
                    },
                    "required": ["ticker"]
                },
                "handler": "_run_stock_quote_tool"
            },
            # {
            #     "name": "gmail",
            #     "description": "Searches, reads, drafts, and manages emails and contacts.",
            #     "inputSchema": {
            #         "type": "object",
            #         "properties": {
            #             "action": {
            #                 "type": "string",
            #                 "enum": ["search", "read", "draft", "manage", "contacts_search", "contacts_list"]
            #             },
            #             "query": {"type": "string"}
            #         },
            #         "required": ["action"]
            #     },
            #     "handler": "_run_gmail_tool"
            # },
            {
                "name": "gmail",
                "description": "Searches, reads, sends, drafts, and manages emails and contacts.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": [
                                "search",
                                "list",
                                "read",
                                "send",
                                "draft",
                                "manage",
                                "contacts_search",
                                "contacts_list"
                            ]
                        },
                        "query": {"type": "string"},
                        "recipient": {"type": "string", "description": "Email address for send action"},
                        "subject": {"type": "string", "description": "Subject line for send action"},
                        "message": {"type": "string", "description": "Message body for send action"},
                        "account": {"type": "string", "description": "Optional account name for send action"}
                    },
                    "required": ["action"]
                },
                "handler": "_run_gmail_tool"
            },

            {
                "name": "filesystem_read",
                "description": "Reads files and lists directory contents within permitted workspaces.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string"}
                    },
                    "required": ["path"]
                },
                "handler": "_run_filesystem_read_tool"
            },
            {
                "name": "code_executor",
                "description": "Executes sandboxed code snippets and scripts safely.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "language": {"type": "string"},
                        "code": {"type": "string"}
                    },
                    "required": ["language", "code"]
                },
                "handler": "_run_code_executor_tool"
            },
            {
                "name": "database_query",
                "description": "Executes parameterized read-only SQL queries against connected databases.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string"}
                    },
                    "required": ["query"]
                },
                "handler": "_run_database_query_tool"
            },
            {
                "name": "weather_forecast",
                "description": "Retrieves current weather conditions and forecasts for a specified location.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "location": {"type": "string"}
                    },
                    "required": ["location"]
                },
                "handler": "_run_weather_forecast_tool"
            },
            {
                "name": "web_scraper",
                "description": "Fetches and extracts structured text or metadata from permitted web pages.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string"}
                    },
                    "required": ["url"]
                },
                "handler": "_run_web_scraper_tool"
            },
            {
                "name": "json_formatter",
                "description": "Validates, formats, and minifies JSON payloads.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "data": {"type": "string"}
                    },
                    "required": ["data"]
                },
                "handler": "_run_json_formatter_tool"
            },
            {
                "name": "markdown_renderer",
                "description": "Converts Markdown text into clean HTML output.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "markdown": {"type": "string"}
                    },
                    "required": ["markdown"]
                },
                "handler": "_run_markdown_renderer_tool"
            },
            {
                "name": "git_status",
                "description": "Inspects local git repository status, branch info, and staged changes.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string"}
                    }
                },
                "handler": "_run_git_status_tool"
            },
            {
                "name": "system_diagnostics",
                "description": "Reports system resource usage, disk space, memory, and uptime.",
                "inputSchema": {
                    "type": "object",
                    "properties": {}
                },
                "handler": "_run_system_diagnostics_tool"
            },
            {
                "name": "uuid_generator",
                "description": "Generates cryptographic UUIDs (v4/v7) for unique identification.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "version": {"type": "integer", "default": 4}
                    }
                },
                "handler": "_run_uuid_generator_tool"
            },
            {
                "name": "hash_generator",
                "description": "Computes cryptographic hashes (SHA-256, MD5) for strings or data.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "algorithm": {"type": "string", "default": "sha256"},
                        "data": {"type": "string"}
                    },
                    "required": ["data"]
                },
                "handler": "_run_hash_generator_tool"
            },
            {
                "name": "unit_converter",
                "description": "Converts measurements across metric, imperial, and data units.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "value": {"type": "number"},
                        "from_unit": {"type": "string"},
                        "to_unit": {"type": "string"}
                    },
                    "required": ["value", "from_unit", "to_unit"]
                },
                "handler": "_run_unit_converter_tool"
            },
            {
                "name": "text_summarizer",
                "description": "Summarizes long blocks of text into concise key takeaways.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "text": {"type": "string"}
                    },
                    "required": ["text"]
                },
                "handler": "_run_text_summarizer_tool"
            },
            {
                "name": "qr_generator",
                "description": "Generates QR code text matrices or data URIs.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "data": {"type": "string"}
                    },
                    "required": ["data"]
                },
                "handler": "_run_qr_generator_tool"
            },
            {
                "name": "dns_lookup",
                "description": "Performs DNS resolution and record lookups for domains.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "domain": {"type": "string"}
                    },
                    "required": ["domain"]
                },
                "handler": "_run_dns_lookup_tool"
            },
            {
                "name": "http_client",
                "description": "Executes safe outbound HTTP GET/POST requests for API testing.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string"},
                        "method": {"type": "string", "default": "GET"}
                    },
                    "required": ["url"]
                },
                "handler": "_run_http_client_tool"
            },
            {
                "name": "password_generator",
                "description": "Generates secure, randomized passwords matching policy requirements.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "length": {"type": "integer", "default": 16}
                    }
                },
                "handler": "_run_password_generator_tool"
            },
            {
                "name": "github",
                "description": "Interacts with GitHub repositories, issues, search, and metadata via GitHub MCP/CLI.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": ["repo_info", "search_repos", "issues_list", "file_read"]
                        },
                        "query": {"type": "string"}
                    },
                    "required": ["action", "query"]
                },
                "handler": "_run_github_tool"
            },
            {
                "name": "slack",
                "description": "Sends messages or lists public channels via Slack API/CLI.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": ["post_message", "list_channels"]},
                        "query": {"type": "string", "description": "Channel name or message payload."}
                    },
                    "required": ["action", "query"],
                    "additionalProperties": False
                },
                "handler": "_run_slack_tool"
            },
            {
                "name": "notion",
                "description": "Searches or reads pages in Notion workspaces.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": ["search_pages", "page_content"]},
                        "query": {"type": "string", "description": "Search term or page ID."}
                    },
                    "required": ["action", "query"],
                    "additionalProperties": False
                },
                "handler": "_run_notion_tool"
            },
            {
                "name": "firebase",
                "description": "Queries Firestore documents or inspects Firebase Auth user records.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": ["firestore_get", "auth_lookup"]},
                        "query": {"type": "string", "description": "Collection/document path or user email/UID."}
                    },
                    "required": ["action", "query"],
                    "additionalProperties": False
                },
                "handler": "_run_firebase_tool"
            },
            {
                "name": "sentry",
                "description": "Lists recent error issues or retrieves issue details from Sentry.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": ["issues_list", "issue_details"]},
                        "query": {"type": "string", "description": "Project slug or issue ID."}
                    },
                    "required": ["action", "query"],
                    "additionalProperties": False
                },
                "handler": "_run_sentry_tool"
            },
            {
                "name": "qwen",
                "description": "Interacts with local Qwen models running via Ollama/API on the network.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "prompt": {"type": "string"},
                        "model": {"type": "string", "default": "qwen2.5:0.5b"}
                    },
                    "required": ["prompt"]
                },
                "handler": "_run_qenl"
            },
            {
                "name": "himalaya",
                "description": "Manages email accounts, folders, envelopes, messages (CRUD, flags, move/copy, reply/forward), attachments, and triage via Himalaya CLI.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": [
                                "list", "search", "read", "send", "draft", "reply", "forward",
                                "move", "copy", "flags", "delete",
                                "accounts", "folders", "folder_create", "folder_delete", "folder_expunge",
                                "attachments", "sender_digest", "export_snapshot", "exec"
                            ]
                        },
                        "account": {"type": "string"},
                        "folder": {"type": "string"},
                        "query": {"type": "string"},
                        "page": {"type": "integer", "default": 1},
                        "page_size": {"type": "integer", "default": 20},
                        "json": {"type": "boolean", "default": False},
                        "message_id": {"type": "string"},
                        "message_ids": {"type": "array", "items": {"type": "string"}},
                        "recipient": {"type": "string"},
                        "cc": {"type": "string"},
                        "bcc": {"type": "string"},
                        "subject": {"type": "string"},
                        "body": {"type": "string"},
                        "message": {"type": "string"},
                        "all": {"type": "boolean", "default": False},
                        "target_folder": {"type": "string"},
                        "folder_name": {"type": "string"},
                        "flags": {"type": "array", "items": {"type": "string"}},
                        "mode": {"type": "string", "enum": ["add", "remove", "set"], "default": "add"},
                        "raw": {"type": "boolean", "default": False},
                        "headers": {"type": "boolean", "default": False},
                        "output_path": {"type": "string"},
                        "args": {"type": "array", "items": {"type": "string"}}
                    },
                    "required": ["action"]
                },
                "handler": "_run_himalaya_tool"
            }


            
        ]

    async def call_qwen(self, prompt: str, model: str = "qwen2.5:0.5b") -> dict:
        if len(prompt) > 2048:
            raise ValueError("Prompt string too long.")

        payload = {
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "stream": False
        }

        cmd = [
            "curl", "-s", "-X", "POST", "http://192.168.0.90:8081/api/chat",
            "-H", "Content-Type: application/json",
            "-d", json.dumps(payload)
        ]

        process = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
        )
        try:
            stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=30)
        except asyncio.TimeoutError:
            process.kill()
            await process.wait()
            raise ValueError("Qwen service CLI timed out.")

        if process.returncode != 0:
            raise ValueError(stderr.decode("utf-8", errors="replace").strip() or f"Command exited with {process.returncode}.")

        output = stdout.decode("utf-8", errors="replace").strip()
        try:
            parsed_output = json.loads(output)
        except json.JSONDecodeError:
            parsed_output = {"raw_output": output}

        return {
            "status": "success",
            "model": model,
            "response": parsed_output
        }

    def load_resources(self) -> list:
        return [
            {
                "uri": "resource://contacts/addressbook",
                "name": "Hotmail Contacts Address Book",
                "description": "Local JSON fixture containing contact details.",
                "mimeType": "application/json"
            },
            {
                "uri": "resource://system/config",
                "name": "System Configuration",
                "description": "Core system configuration settings and environment defaults.",
                "mimeType": "application/json"
            },
            {
                "uri": "resource://docs/api_spec",
                "name": "API Specification",
                "description": "OpenAPI and system technical specification guidelines.",
                "mimeType": "text/markdown"
            },
            {
                "uri": "resource://logs/recent",
                "name": "Recent Logs",
                "description": "Recent application logs and error diagnostics.",
                "mimeType": "text/plain"
            },
            {
                "uri": "resource://templates/email",
                "name": "Email Templates",
                "description": "Standardized email templates and boilerplate structures.",
                "mimeType": "text/plain"
            }
        ]

    def load_prompts(self) -> list:
        return [
            {
                "name": "summarize_email",
                "description": "Summarizes recent emails or contact threads.",
                "arguments": [
                    {
                        "name": "query",
                        "description": "Search query or contact name",
                        "required": True
                    }
                ]
            },
            {
                "name": "code_review",
                "description": "Analyzes submitted code snippets for adherence to MVC, DRY, and security standards.",
                "arguments": [
                    {
                        "name": "code",
                        "description": "Source code snippet to review",
                        "required": True
                    }
                ]
            },
            {
                "name": "debug_assistant",
                "description": "Helps troubleshoot stack traces, network errors, and upstream failures.",
                "arguments": [
                    {
                        "name": "error_log",
                        "description": "Error trace or log output",
                        "required": True
                    }
                ]
            }
        ]

    def get_tool(self, name: str) -> dict | None:
        return next((t for t in self.load_tools() if t["name"] == name), None)

    def get_resource(self, uri: str) -> dict | None:
        return next((r for r in self.load_resources() if r["uri"] == uri), None)

    def get_prompt(self, name: str) -> dict | None:
        return next((p for p in self.load_prompts() if p["name"] == name), None)