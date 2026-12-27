import json
import os
import re
import sqlite3
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

from genie.app.config import GENIE_DB_PATH

CONVERSATION_TTL = 60 * 60 * 24  # 24 hours
MAX_USER_PREFERENCES = 15


def get_db_path() -> str:
    return os.getenv("GENIE_DB_PATH", GENIE_DB_PATH)


@contextmanager
def get_db_connection():
    db_path = get_db_path()
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, timeout=10.0)
    conn.row_factory = sqlite3.Row
    try:
        _ensure_schema(conn)
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _ensure_schema(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS conversations (
            conversation_id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            last_interaction_id TEXT,
            created_at REAL NOT NULL,
            updated_at REAL NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS pending_approvals (
            approval_key TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            conversation_id TEXT NOT NULL,
            confirmation_id TEXT NOT NULL,
            total_amount REAL NOT NULL,
            requires_additional_confirmation INTEGER NOT NULL,
            expires_at REAL NOT NULL,
            approved INTEGER NOT NULL DEFAULT 0,
            high_value_confirmed INTEGER NOT NULL DEFAULT 0
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS user_preferences (
            user_id TEXT PRIMARY KEY,
            preferences_json TEXT NOT NULL,
            updated_at REAL NOT NULL
        )
        """
    )


def create_conversation(user_id: str) -> str:
    conversation_id = str(uuid.uuid4())
    now = time.time()

    with get_db_connection() as conn:
        conn.execute(
            """
            INSERT INTO conversations (
                conversation_id,
                user_id,
                last_interaction_id,
                created_at,
                updated_at
            )
            VALUES (?, ?, NULL, ?, ?)
            """,
            (conversation_id, str(user_id), now, now),
        )

    return conversation_id


def get_conversation(conversation_id: str, user_id: str) -> dict | None:
    with get_db_connection() as conn:
        row = conn.execute(
            """
            SELECT conversation_id, user_id, last_interaction_id, created_at, updated_at
            FROM conversations
            WHERE conversation_id = ?
            """,
            (conversation_id,),
        ).fetchone()

        if row is None:
            return None

        if row["user_id"] != str(user_id):
            return None

        if time.time() - row["updated_at"] > CONVERSATION_TTL:
            conn.execute(
                "DELETE FROM conversations WHERE conversation_id = ?",
                (conversation_id,),
            )
            return None

        return {
            "conversation_id": row["conversation_id"],
            "user_id": row["user_id"],
            "last_interaction_id": row["last_interaction_id"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }


def update_conversation(conversation_id: str, interaction_id: str | None) -> None:
    now = time.time()
    with get_db_connection() as conn:
        conn.execute(
            """
            UPDATE conversations
            SET last_interaction_id = ?, updated_at = ?
            WHERE conversation_id = ?
            """,
            (interaction_id, now, conversation_id),
        )


def get_user_preferences(user_id: str) -> list[str]:
    with get_db_connection() as conn:
        row = conn.execute(
            "SELECT preferences_json FROM user_preferences WHERE user_id = ?",
            (str(user_id),),
        ).fetchone()

    if row is None:
        return []

    try:
        parsed = json.loads(row["preferences_json"])
        if isinstance(parsed, list):
            return [str(item) for item in parsed if str(item).strip()]
    except (json.JSONDecodeError, TypeError):
        pass

    return []


def add_user_preference(user_id: str, preference: str) -> list[str]:
    cleaned = " ".join(preference.strip().split())
    if not cleaned:
        return get_user_preferences(user_id)

    existing = get_user_preferences(user_id)
    lowered = {item.lower() for item in existing}

    if cleaned.lower() not in lowered:
        existing.append(cleaned)
        if len(existing) > MAX_USER_PREFERENCES:
            existing = existing[-MAX_USER_PREFERENCES:]

        with get_db_connection() as conn:
            conn.execute(
                """
                INSERT INTO user_preferences (user_id, preferences_json, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    preferences_json = excluded.preferences_json,
                    updated_at = excluded.updated_at
                """,
                (str(user_id), json.dumps(existing, ensure_ascii=False), time.time()),
            )

    return existing


def clear_user_preferences(user_id: str) -> None:
    with get_db_connection() as conn:
        conn.execute(
            "DELETE FROM user_preferences WHERE user_id = ?",
            (str(user_id),),
        )


_PREFERENCE_PATTERNS = [
    re.compile(r"\bremember(?:\s+that)?\s+i\s+(?:prefer|like|love|dislike|hate|avoid|don't eat|do not eat)\s+([^.!?\n]{3,80})", re.IGNORECASE),
    re.compile(r"\bi\s+(?:always\s+)?prefer\s+([^.!?\n]{3,60})", re.IGNORECASE),
    re.compile(r"\bi\s+(?:don't|do not)\s+eat\s+([^.!?\n]{3,60})", re.IGNORECASE),
]


def extract_and_store_preferences(user_id: str, message: str) -> list[str]:
    """Extract simple explicit food preferences from a user message."""
    if not message or len(message) > 500:
        return get_user_preferences(user_id)

    for pattern in _PREFERENCE_PATTERNS:
        match = pattern.search(message)
        if match:
            snippet = match.group(0).strip()
            return add_user_preference(user_id, snippet)

    return get_user_preferences(user_id)
