
from contextlib import asynccontextmanager

from mcp import Client
from mcp.client.oauth import BearerAuth

from genie.app.config import MCP_SERVER_URL


@asynccontextmanager
async def get_mcp_client(user_token: str):
    auth = BearerAuth(token=user_token)

    async with Client(MCP_SERVER_URL, auth=auth) as client:
        yield client


async def discover_mcp_tools(user_token: str) -> list[dict]:
    async with get_mcp_client(user_token) as client:
        result = await client.list_tools()

    discovered_tools = []

    for tool in result.tools:
        tool_data = tool.model_dump(by_alias=True)

        discovered_tools.append({
            "name": tool_data["name"],
            "description": tool_data.get("description") or "",
            "parameters": tool_data.get("inputSchema", {}),
        })

    return discovered_tools


def convert_to_gemini_tools(mcp_tools: list[dict]) -> list[dict]:
    gemini_tools = []

    for tool in mcp_tools:
        gemini_tools.append({
            "type": "function",
            "name": tool["name"],
            "description": tool["description"],
            "parameters": tool["parameters"],
        })

    return gemini_tools
