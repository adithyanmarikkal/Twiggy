from mcp_server.config import MCP_HOST, MCP_PORT
from mcp_server.instance import mcp

# Import tools to register them with the MCP instance.
import mcp_server.tools.restaurants
import mcp_server.tools.cart
import mcp_server.tools.orders


if __name__ == "__main__":
    mcp.run(
        transport="streamable-http",
        host=MCP_HOST,
        port=MCP_PORT,
    )