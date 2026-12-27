import os
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]

# Load existing Commerce API configuration.
load_dotenv(PROJECT_ROOT / "backend" / ".env")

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

if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY is missing from genie/.env")
