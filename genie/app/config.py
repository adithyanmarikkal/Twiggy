import os
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]

# Load root configuration if present.
load_dotenv(PROJECT_ROOT / ".env")

# Load existing Commerce API configuration.
load_dotenv(PROJECT_ROOT / "backend" / ".env", override=True)

# Load Genie-specific configuration.
load_dotenv(PROJECT_ROOT / "genie" / ".env", override=True)


GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

GEMINI_MODEL = os.getenv(
    "GEMINI_MODEL",
    "gemini-3.8-flash",
)

COMMERCE_API_URL = os.getenv(
    "COMMERCE_API_URL",
    "http://127.0.0.1:8000",
).rstrip("/")

MCP_SERVER_URL = os.getenv(
    "MCP_SERVER_URL",
    "http://127.0.0.1:8001/mcp",
)

GENIE_DB_PATH = os.getenv(
    "GENIE_DB_PATH",
    str(PROJECT_ROOT / "genie" / "genie.db"),
)

_DEFAULT_ALLOWED_ORIGINS = (
    "http://localhost:5173,"
    "http://127.0.0.1:5173,"
    "http://localhost:4173,"
    "http://127.0.0.1:4173"
)
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", _DEFAULT_ALLOWED_ORIGINS).split(",")
    if origin.strip()
]

if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY is missing from genie/.env")
