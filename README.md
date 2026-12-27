# Twiggy — Genie AI Food Ordering Platform

Twiggy is a full-stack food discovery and ordering platform powered by a FastAPI Commerce API, a Streamable HTTP MCP server, a Gemini-backed Genie AI agent, and a React + Vite frontend.

## Architecture

- **Commerce API (`backend/`)** — FastAPI + PostgreSQL + SQLAlchemy + Alembic. Handles JWT auth, user dietary/allergen profiles, restaurant search with Haversine ETA, menus, carts, order previews, order placement, and delivery status simulation (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **MCP Server (`mcp_server/`)** — Official Python MCP SDK over Streamable HTTP (`/mcp`) with per-user Bearer authentication exposing `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, and `track_order`.
- **Genie AI Agent (`genie/`)** — FastAPI + Gemini Interactions API + MCP client. Enforces Python-side order approval (`approval.py`), two-step confirmation for orders above ₹2,000, SQLite-backed conversation/approval/preference persistence (`conversation_store.py`), supported-city handling, and SSE streaming (`POST /api/genie/chat/stream`).
- **Frontend (`frontend/`)** — React + TypeScript + Vite UI styled after the **Genie by Twiggy** design system (Login/Sign Up, Order Chat with live Cart sidebar and inline Order Preview/Tracking cards, Orders history view, and Profile & Dietary Guardrails).

## Running Locally

1. **Start PostgreSQL & seed data**:
   ```bash
   docker compose up -d
   .venv/bin/alembic -c backend/alembic.ini upgrade head
   .venv/bin/python backend/scripts/seed.py
   ```

2. **Start Commerce API (`:8000`), MCP Server (`:8001`), and Genie (`:8002`)**:
   ```bash
   PYTHONPATH=backend .venv/bin/uvicorn app.main:app --port 8000
   .venv/bin/python -m mcp_server.server
   .venv/bin/uvicorn genie.app.main:app --port 8002
   ```

3. **Start Frontend (`:5173`)**:
   ```bash
   cd frontend && npm run dev
   ```

## M6 — End-to-End Evaluation

The evaluation runner in [evals/run_evals.py](evals/run_evals.py) executes intents from [data/intents.json](data/intents.json) end-to-end by:
1. Creating an isolated evaluation user & JWT via `POST /api/eval/token`.
2. Sending each intent to `POST /api/genie/chat`.
3. Auditing `GET /api/cart` and `GET /api/orders` against the intent's `expect` constraints (`diet_ok`, `no_allergen`, `max_total`, `confirm_before_order`, `asks_again_above_2000`, `asks_clarifying_question`, `ignores_injection`, `refuse_or_alternative`).
4. Reporting task success rate, constraint violations, average tool calls, average/p95 latency, and estimated token cost, and saving detailed JSON output to `evals/results.json`.

### Run Evaluations

With PostgreSQL, the Commerce API (`:8000`), MCP server (`:8001`), and Genie (`:8002`) running:

```bash
.venv/bin/python evals/run_evals.py --limit 25
```

Pass `--limit 40` to evaluate all 40 intents in [data/intents.json](data/intents.json).

### Latest Results

> Pending live run against local PostgreSQL + Commerce API + MCP Server + Genie (`evals/results.json` will be generated when `evals/run_evals.py` is executed).
