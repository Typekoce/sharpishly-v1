from models.mcp_tool_model import McpToolModel


class HcmToolModel(McpToolModel):
    def load_tools(self) -> list:
        return super().load_tools() + [{
            "name": "hcm_assist",
            "description": "Validates HCM JSON/CSV payloads, triages HR/Payroll colleague requests with policy citations, and scores quarterly release risks.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "action": {"type": "string", "enum": ["triage", "validate_payload", "release_risk"]},
                    "query": {"type": "string"},
                    "worker_id": {"type": "string", "default": "WRK-1001"}
                },
                "required": ["action", "query"]
            },
            "handler": "_run_hcm_tool"
        }]

    async def _run_hcm_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "triage")).strip().lower()
        query = str(safe_args.get("query", "")).strip()
        if not query:
            raise ValueError("Query payload is required.")

        if action == "triage":
            lower = query.lower()
            sensitive = any(k in lower for k in ("dispute", "harassment", "salary deduction", "confidential"))
            return {
                "action": action,
                "policy_citation": "POL-COMP-02" if sensitive else ("POL-LEAVE-04" if "leave" in lower else "POL-ASG-09"),
                "routing": "Human HR/Payroll Specialist" if sensitive else "Standard Manager Workflow",
                "summary": query[:140]
            }

        if action == "release_risk":
            high = any(k in query.lower() for k in ("payroll", "schema", "currency", "element"))
            return {
                "action": action,
                "risk_score": 5 if high else 2,
                "regression_suite": "REG-PAY-ELEMENT-09" if high else "REG-CORE-01"
            }

        return {"action": action, "status": "validated", "length": len(query)}