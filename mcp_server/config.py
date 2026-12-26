import os
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent

load_dotenv(PROJECT_ROOT / "backend" / ".env")

COMMERCE_API_URL = os.getenv(
    "COMMERCE_API_URL",
    "http://127.0.0.1:8000",
).rstrip("/")

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")

MCP_HOST = os.getenv("MCP_HOST", "127.0.0.1")
MCP_PORT = int(os.getenv("MCP_PORT", "8001"))

if not JWT_SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY is missing")
