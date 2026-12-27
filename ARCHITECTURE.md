# Twiggy Architecture

Twiggy is a multi-service food discovery and ordering platform composed of a React + Vite frontend, a Gemini-backed Genie AI agent, a Streamable HTTP MCP server, and a FastAPI + PostgreSQL Commerce API.

## System Diagram

```mermaid
flowchart LR
    User["User / Eval Runner"] -->|"HTTP / SSE :5173"| Frontend["Frontend (React + Vite)"]
    Frontend -->|"REST + JWT :8000"| Commerce["Commerce API (FastAPI)"]
    Frontend -->|"SSE + JWT :8002"| Genie["Genie Agent (FastAPI)"]
    User -->|"POST /api/eval/token"| Commerce

    Genie <-->|"Interactions API"| Gemini["Google Gemini"]
    Genie <-->|"Read/Write"| SQLite[("SQLite (genie.db)")]
    Genie -->|"Streamable HTTP /mcp + Bearer JWT"| MCP["MCP Server (:8001/mcp)"]

    MCP -->|"REST + User Bearer JWT"| Commerce
    Commerce <-->|"SQLAlchemy / Alembic"| PG[("PostgreSQL (:5432)")]
```

## Service Boundaries & Required Contracts

| Service | Port / Endpoint | Responsibility | Auth |
| --- | --- | --- | --- |
| **Commerce API** (`backend/`) | `:8000` | Auth, restaurants, menus, cart, order preview/placement, delivery status | JWT Bearer (`HS256`) |
| **Eval Token Endpoint** | `POST /api/eval/token` | Creates an isolated test user from a JSON profile and returns `{"token": "..."}` | Public (test harness) |
| **MCP Server** (`mcp_server/`) | `:8001`, `/mcp` | Streamable HTTP MCP server exposing commerce tools to Genie and MCP clients | Per-user Bearer JWT (`TwiggyTokenVerifier`) |
| **Genie Agent** (`genie/`) | `:8002` | Conversational orchestration, dietary/budget/city guardrails, approval state, SSE streaming | Per-user Bearer JWT |
| **Frontend** (`frontend/`) | `:5173` | Auth UI, Genie Chat with live Cart & Order cards, Order History, Profile & Guardrails | JWT stored in browser |

### Exact MCP Tool Names (`/mcp`)

- **Discovery**: `search_restaurants`, `get_menu`
- **Cart**: `add_to_cart`, `view_cart`, `update_cart_item`, `remove_from_cart`, `clear_cart`
- **Orders**: `preview_order`, `place_order`, `track_order`

## Data Model

### PostgreSQL (`backend/app/models/`)

- **`users`**: `id` (UUID PK), `email` (unique), `hashed_password`, `full_name`, `city`, `delivery_address`, `diet` (`veg` | `jain` | `eggetarian` | `nonveg`), `allergens` (JSONB list), `default_budget` (`Numeric(10,2)`), `is_active`, `created_at`.
- **`restaurants`**: `id` (`String(10)` PK, e.g. `R001`), `name`, `city`, `cuisine`, `description`, `lat`, `lng`, `rating` (`0..5`), `open_hours`, `is_open`, `price_band` (`1..4`).
- **`dishes`**: `id` (`String(10)` PK, e.g. `D0001`), `restaurant_id` (FK -> `restaurants.id`), `name`, `veg_type` (`veg` | `egg` | `nonveg`), `jain_friendly` (bool), `spice_level` (`0..5`), `allergens` (JSONB list), `price` (`Numeric(10,2)`), `prep_minutes`, `rating`.
- **`carts` & `cart_items`**: One cart per user (`carts.user_id` unique FK -> `users.id`); `cart_items` enforces unique `(cart_id, dish_id)`, `quantity >= 1`, and snapshots `price_at_add`.
- **`orders` & `order_items`**: `orders` tracks `user_id`, `restaurant_id`, `status` (`PLACED` -> `ACCEPTED` -> `PREPARING` -> `OUT_FOR_DELIVERY` -> `DELIVERED`), `total_amount`, `delivery_address`, `placed_at`, `updated_at`, `delivered_at`. `order_items` snapshots `dish_name`, `quantity`, `unit_price`, and `line_total`.
- **`order_confirmations`**: Short-lived preview tokens (`id`, `user_id`, `restaurant_id`, `cart_snapshot` JSONB, `total_amount`, `expires_at`, `used`) created by `preview_order` and consumed atomically by `place_order`.

### SQLite (`genie/genie.db` via `genie/app/conversation_store.py`)

- **`conversations`**: Maps `conversation_id` and `user_id` to Gemini's `last_interaction_id` with a 24-hour TTL (`CONVERSATION_TTL`).
- **`pending_approvals`**: Keyed by `user_id:conversation_id`; tracks `confirmation_id`, `total_amount`, `requires_additional_confirmation` (triggered above `HIGH_VALUE_THRESHOLD = 2000.0`), `expires_at`, `approved`, and `high_value_confirmed`.
- **`user_preferences`**: Stores up to 15 extracted per-user conversational preferences (`preferences_json`).

## Key Trade-offs

1. **Decoupled MCP Server vs. Direct Function Calling**: Routing Genie tool calls through `/mcp` over Streamable HTTP with per-user Bearer JWTs (`TwiggyTokenVerifier`) keeps the tool surface reusable for external MCP clients (e.g., IDE agents) and enforces user isolation at the transport boundary, at the cost of an extra local HTTP hop per tool call.
2. **Code-Enforced Approval Guardrails vs. Prompt-Only Safety**: Relying solely on system prompts is vulnerable to prompt injection (including adversarial restaurant descriptions in `data/restaurants.json`). Enforcing approval state in Python (`genie/app/approval.py`) and validating `OrderConfirmation` cart snapshots in PostgreSQL guarantees no order is placed without explicit user confirmation—and requires a second confirmation above ₹2,000—at the cost of slightly more stateful orchestration.
3. **Two-Phase `preview_order` + `place_order`**: Creating a `OrderConfirmation` snapshot before placement prevents stale-price or mid-conversation cart-mutation bugs, though it adds one extra tool round-trip before checkout.
4. **SQLite for Agent State vs. Unified PostgreSQL**: Keeping Genie's `conversations`, `pending_approvals`, and `user_preferences` in `genie/genie.db` decouples agent runtime state from commerce migrations and makes unit testing fast, at the trade-off of single-instance local storage.
5. **Gemini Interactions API (`previous_interaction_id`) vs. Full History Replay**: Using server-side interaction chaining avoids re-sending full conversation transcripts on every turn, reducing latency and token cost while relying on `CONVERSATION_TTL` (24h) for session expiry.
