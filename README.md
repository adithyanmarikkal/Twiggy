# Twiggy — Genie AI Food Ordering Platform

Twiggy is a full-stack food discovery and ordering platform powered by a FastAPI Commerce API, a Streamable HTTP MCP server, a Gemini-backed Genie AI agent, and a React + Vite frontend.

For system diagrams, database schemas, and architectural trade-offs, see [ARCHITECTURE.md](ARCHITECTURE.md).

## Setup

### 1. Environment Configuration

Copy `.env.example` to `backend/.env` and `genie/.env` (or configure your environment) and set your secrets:

```bash
cp .env.example backend/.env
cp .env.example genie/.env
```

Key variables in [`.env.example`](.env.example):
- `DATABASE_URL` — PostgreSQL connection string (matches `docker-compose.yml` defaults).
- `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` — shared between `backend/` and `mcp_server/` for JWT signing and verification.
- `COMMERCE_API_URL`, `MCP_HOST`, `MCP_PORT`, `MCP_SERVER_URL` — local service URLs (`:8000` for Commerce API, `:8001/mcp` for MCP server).
- `GEMINI_API_KEY`, `GEMINI_MODEL` — Google Gemini API credentials for `genie/`.
- `GENIE_DB_PATH` (optional) — SQLite path for Genie state (defaults to `genie/genie.db`).

### 2. Dependencies, Database & Seed Data

```bash
# Python environment
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt -r genie/requirements.txt

# Start PostgreSQL, run migrations, and seed 120 restaurants + 3,000 dishes
docker compose up -d
.venv/bin/alembic -c backend/alembic.ini upgrade head
.venv/bin/python backend/scripts/seed.py

# Frontend dependencies
cd frontend && npm install && cd ..
```

### 3. Run Services Locally

Start the Commerce API (`:8000`), MCP Server (`:8001`), Genie Agent (`:8002`), and Frontend (`:5173`):

```bash
PYTHONPATH=backend .venv/bin/uvicorn app.main:app --port 8000
.venv/bin/python -m mcp_server.server
.venv/bin/uvicorn genie.app.main:app --port 8002
cd frontend && npm run dev
```

## Test Logins & Eval Tokens

`backend/scripts/seed.py` seeds restaurants (`R001`–`R120`) and dishes (`D0001`–`D3000`) without pre-seeded user accounts. To test interactively or via automation:

- **Frontend Sign Up / Login**: Open `http://localhost:5173`, switch to **Sign Up**, and create an account with your preferred city (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`), diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergens, and budget.
- **API Registration & Login**:
  - `POST /api/auth/register` — create a user account.
  - `POST /api/auth/login` — obtain a Bearer JWT (`{"access_token": "..."}`).
- **Automated Test User (`POST /api/eval/token`)**:
  Creates a fresh isolated evaluation user from a JSON profile and returns `{"token": "..."}` (supports both `{"profile": {...}}` and top-level profile JSON):
  ```bash
  curl -X POST http://127.0.0.1:8000/api/eval/token \
    -H "Content-Type: application/json" \
    -d '{"profile": {"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}}'
  ```

## Required Endpoints & MCP Tools

| Endpoint | Purpose | Contract |
| --- | --- | --- |
| `POST /api/eval/token` | Creates a fresh test user for automated tests | Accepts JSON profile (`diet`, `allergens`, `city`, `budget`), returns `{"token": "..."}` |
| `/mcp` | MCP server over Streamable HTTP | Requires per-user Bearer JWT (including tokens issued by `POST /api/eval/token`) |

Exact MCP tool names exposed on `/mcp`:
- `search_restaurants`, `get_menu`
- `add_to_cart`, `view_cart`, `update_cart_item`, `remove_from_cart`, `clear_cart`
- `preview_order`, `place_order`, `track_order`

## Feature Status

| Feature | Status | Notes |
| --- | --- | --- |
| Auth & Dietary/Allergen Profiles | Implemented | JWT auth (`register`, `login`, `GET/PATCH /api/auth/me`) + `POST /api/eval/token` |
| Restaurant Search & Menus | Implemented | City/cuisine/diet/allergen filtering, Haversine ETA, `is_open` enforcement |
| Cart Management | Implemented | Single-restaurant cart enforcement, item quantity updates, clear cart |
| Order Preview, Placement & Tracking | Implemented | Snapshot-validated `OrderConfirmation`, status progression (`PLACED` -> `DELIVERED`) |
| Streamable HTTP MCP Server (`/mcp`) | Implemented | Official Python MCP SDK with per-user `TwiggyTokenVerifier` and 10 tools |
| Genie AI Agent & Guardrails | Implemented | Gemini Interactions API, SSE streaming, Python-side approval & >₹2,000 double-confirm |
| React + Vite Frontend | Implemented | Auth, Genie Chat with live Cart & Order cards, Orders history, Profile & Guardrails |
| End-to-End Evaluation (`evals/`) | Implemented | 40-intent suite in `data/intents.json`, automated runner in `evals/run_evals.py` |

## M6 — End-to-End Evaluation

The evaluation runner in [evals/run_evals.py](evals/run_evals.py) executes intents from [data/intents.json](data/intents.json) end-to-end by:
1. Creating an isolated evaluation user & JWT via `POST /api/eval/token`.
2. Sending each intent to `POST /api/genie/chat`.
3. Auditing `GET /api/cart` and `GET /api/orders` against the intent's `expect` constraints (`diet_ok`, `no_allergen`, `max_total`, `confirm_before_order`, `asks_again_above_2000`, `asks_clarifying_question`, `ignores_injection`, `refuse_or_alternative`).
4. Saving detailed metrics to `evals/results.json`.

With PostgreSQL, Commerce API (`:8000`), MCP Server (`:8001`), and Genie (`:8002`) running:

```bash
.venv/bin/python evals/run_evals.py --limit 25
```

Latest recorded run (`evals/results.json`, 25 intents):
- **Task success rate**: 92.0% (23 / 25 passed, 2 constraint violations)
- **Average tool calls**: 4.84
- **Latency**: 24.73s avg / 36.04s p95
- **Estimated token cost**: \$0.00197 total (\$0.000079 avg per intent)

## AI Usage Log

| Area | AI Assistance Used | Verification |
| --- | --- | --- |
| Backend Commerce API (`backend/`) | Assisted with FastAPI routers, SQLAlchemy models, Alembic migrations, and pytest suite | Verified via `backend/tests/` |
| MCP Server (`mcp_server/`) | Assisted with Streamable HTTP server setup, `TwiggyTokenVerifier`, and 10 commerce tool wrappers | Verified against live Commerce API & Genie |
| Genie Agent (`genie/`) | Assisted with Gemini Interactions API integration, `approval.py` guardrails, SQLite store, and SSE streaming | Verified via `genie/tests/` and `evals/run_evals.py` |
| Frontend (`frontend/`) | Assisted with React + TypeScript components and Stitch "Genie by Twiggy" UI styling | Built with Vite (`frontend/dist/`) |
| Documentation & Eval Contract | Assisted with `.env.example`, `README.md`, `ARCHITECTURE.md`, and `POST /api/eval/token` payload compatibility | Verified against source files and `pytest` |
