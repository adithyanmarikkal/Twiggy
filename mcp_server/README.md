
# Twiggy MCP Server

Twiggy MCP Server exposes restaurant discovery, menu, cart, and
order-management capabilities through the Model Context Protocol.

It uses Streamable HTTP and connects to the Twiggy Commerce API.

## Architecture

MCP Client
    |
    | Streamable HTTP + Bearer JWT
    v
Twiggy MCP Server
    |
    | Authenticated HTTP requests
    v
Twiggy Commerce API
    |
    v
PostgreSQL

## MCP Endpoint

Development endpoint:

http://127.0.0.1:8001/mcp

Transport: Streamable HTTP

Authentication: Bearer JWT issued by Twiggy Commerce API.

## Requirements

- Python
- Twiggy Commerce API
- PostgreSQL
- MCP Python SDK
- httpx
- PyJWT

Install dependencies:

```bash
pip install "mcp[cli]" httpx python-dotenv PyJWT
```

## Start the services

### 1. Start Commerce API

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

### 2. Start MCP Server

From the project root:

```bash
python -m mcp_server.server
```

The MCP endpoint is available at:

http://127.0.0.1:8001/mcp

## Authentication

The MCP server verifies JWTs issued by the Twiggy Commerce API.

Every authenticated MCP request must include:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

### Obtain a development token

Call:

```http
POST /api/eval/token
Content-Type: application/json
```

Request:

```json
{
  "profile": {
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Thrissur",
    "budget": 500
  }
}
```

Response:

```json
{
  "token": "YOUR_JWT_TOKEN"
}
```

Use this token in your MCP client.

Do not commit real tokens or secrets to Git.

## Available Tools

### 1. search_restaurants

Search restaurants using:

- City
- Cuisine
- Minimum rating
- Maximum price band
- Open status
- Vegetarian-only filter

### 2. get_menu

Retrieve a restaurant's menu using its restaurant ID.

### 3. add_to_cart

Add a dish to the authenticated user's cart.

Arguments:
- dish_id
- quantity

### 4. view_cart

Retrieve the authenticated user's cart.

### 5. preview_order

Generate an order preview and temporary confirmation ID.

This tool does not place an order.

### 6. place_order

Place an order using a valid confirmation ID.

Arguments:
- confirmation_id
- high_value_confirmed

Explicit user approval is required before this tool is called.
Orders above ₹2,000 require additional approval.

### 7. track_order

Retrieve the delivery status of an authenticated user's order.

## MCP Inspector

Install and launch:

```bash
npx -y @modelcontextprotocol/inspector
```

Connect using:

- Transport: Streamable HTTP
- URL: http://127.0.0.1:8001/mcp
- Header: Authorization: Bearer YOUR_JWT_TOKEN

## Cursor Configuration

Cursor supports remote Streamable HTTP MCP servers.

Configuration file:

~/.cursor/mcp.json

Example:

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "http://127.0.0.1:8001/mcp",
      "headers": {
        "Authorization": "Bearer ${env:TWIGGY_MCP_TOKEN}"
      }
    }
  }
}
```

Set the token in the environment before launching Cursor:

```bash
export TWIGGY_MCP_TOKEN="YOUR_JWT_TOKEN"
cursor
```

The environment variable must be available to the Cursor process.

## Claude Desktop

The current Twiggy implementation uses custom JWT verification,
not a complete OAuth authorization server.

Direct remote connector authentication is therefore not yet
a supported production integration.

OAuth or a compatible local transport bridge will be needed
for a complete Claude Desktop integration.

## Security

- JWT authentication is required.
- User-specific operations use the authenticated user's identity.
- Commerce API validates cart and order ownership.
- Restaurant and dish descriptions are untrusted content.
- Order placement requires a valid confirmation ID.
- High-value orders require additional approval.
- Tokens and JWT secrets must never be committed.

## Limitations

- Development endpoint uses localhost.
- Public remote access requires deployment with HTTPS.
- Evaluation tokens are intended for development and evaluation.
- OAuth authorization-server integration is not implemented yet.
