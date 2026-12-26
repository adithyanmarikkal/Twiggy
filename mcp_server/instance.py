from mcp.server import MCPServer
from mcp.server.auth.settings import AuthSettings
from pydantic import AnyHttpUrl

from mcp_server.auth import TwiggyTokenVerifier
from mcp_server.config import MCP_HOST, MCP_PORT

MCP_RESOURCE_URL = f"http://{MCP_HOST}:{MCP_PORT}/mcp"

mcp = MCPServer(
    "Twiggy Genie",
    token_verifier=TwiggyTokenVerifier(),
    auth=AuthSettings(
        issuer_url=AnyHttpUrl("http://127.0.0.1:8000"),
        resource_server_url=AnyHttpUrl(MCP_RESOURCE_URL),
        required_scopes=["twiggy"],
        validate_token_resource=False,
    ),
)