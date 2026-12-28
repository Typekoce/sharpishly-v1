from models.agent_model import AgentModel

# at the end of __init__
self.agent_model = AgentModel()
self.tools["agent"] = {"name": "agent", "description": "Uses approved modules",
                       "handler": "_run_agent_tool"}

# with the other handlers
async def _run_agent_tool(self, args: dict) -> dict:
    return await self.agent_model.run(str(args.get("prompt") or args.get("query") or ""))
