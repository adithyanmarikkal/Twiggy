import re
import time
from dataclasses import dataclass

from genie.app.conversation_store import get_db_connection

HIGH_VALUE_THRESHOLD = 2000.0


@dataclass
class PendingApproval:
    user_id: str
    conversation_id: str
    confirmation_id: str
    total_amount: float
    requires_additional_confirmation: bool
    expires_at: float
    approved: bool = False
    high_value_confirmed: bool = False


def approval_key(user_id: str, conversation_id: str) -> str:
    return f"{user_id}:{conversation_id}"


def _row_to_pending_approval(row) -> PendingApproval:
    return PendingApproval(
        user_id=row["user_id"],
        conversation_id=row["conversation_id"],
        confirmation_id=row["confirmation_id"],
        total_amount=float(row["total_amount"]),
        requires_additional_confirmation=bool(row["requires_additional_confirmation"]),
        expires_at=float(row["expires_at"]),
        approved=bool(row["approved"]),
        high_value_confirmed=bool(row["high_value_confirmed"]),
    )


def create_pending_approval(
    user_id: str,
    conversation_id: str,
    confirmation_id: str,
    total_amount: float,
    requires_additional_confirmation: bool,
    expires_at: float,
) -> PendingApproval:
    key = approval_key(str(user_id), str(conversation_id))
    requires_extra = bool(requires_additional_confirmation) or (
        float(total_amount) > HIGH_VALUE_THRESHOLD
    )

    with get_db_connection() as conn:
        conn.execute(
            """
            INSERT INTO pending_approvals (
                approval_key,
                user_id,
                conversation_id,
                confirmation_id,
                total_amount,
                requires_additional_confirmation,
                expires_at,
                approved,
                high_value_confirmed
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0)
            ON CONFLICT(approval_key) DO UPDATE SET
                user_id = excluded.user_id,
                conversation_id = excluded.conversation_id,
                confirmation_id = excluded.confirmation_id,
                total_amount = excluded.total_amount,
                requires_additional_confirmation = excluded.requires_additional_confirmation,
                expires_at = excluded.expires_at,
                approved = 0,
                high_value_confirmed = 0
            """,
            (
                key,
                str(user_id),
                str(conversation_id),
                str(confirmation_id),
                float(total_amount),
                int(requires_extra),
                float(expires_at),
            ),
        )

    return PendingApproval(
        user_id=str(user_id),
        conversation_id=str(conversation_id),
        confirmation_id=str(confirmation_id),
        total_amount=float(total_amount),
        requires_additional_confirmation=requires_extra,
        expires_at=float(expires_at),
        approved=False,
        high_value_confirmed=False,
    )


def get_pending_approval_status(
    user_id: str,
    conversation_id: str,
) -> tuple[str, PendingApproval | None]:
    key = approval_key(str(user_id), str(conversation_id))

    with get_db_connection() as conn:
        row = conn.execute(
            """
            SELECT
                user_id,
                conversation_id,
                confirmation_id,
                total_amount,
                requires_additional_confirmation,
                expires_at,
                approved,
                high_value_confirmed
            FROM pending_approvals
            WHERE approval_key = ?
            """,
            (key,),
        ).fetchone()

        if row is None:
            return ("missing", None)

        approval = _row_to_pending_approval(row)

        if approval.user_id != str(user_id) or approval.conversation_id != str(conversation_id):
            return ("missing", None)

        if time.time() >= approval.expires_at:
            conn.execute(
                "DELETE FROM pending_approvals WHERE approval_key = ?",
                (key,),
            )
            return ("expired", None)

        return ("active", approval)


def get_pending_approval(
    user_id: str,
    conversation_id: str,
) -> PendingApproval | None:
    status, approval = get_pending_approval_status(user_id, conversation_id)
    if status != "active":
        return None
    return approval


def clear_pending_approval(user_id: str, conversation_id: str) -> None:
    key = approval_key(str(user_id), str(conversation_id))
    with get_db_connection() as conn:
        conn.execute(
            "DELETE FROM pending_approvals WHERE approval_key = ?",
            (key,),
        )


def classify_approval_message(message: str) -> str | None:
    if not message:
        return None

    stripped = message.strip()
    if stripped.endswith("?"):
        return None

    normalized = re.sub(
        r"[^a-z0-9₹]+",
        " ",
        stripped.lower(),
    ).strip()

    high_value_phrases = {
        "i approve this high value order",
        "i confirm this high value order",
        "yes i approve this high value order",
        "yes i confirm this high value order",
        "confirm high value order",
        "approve high value order",
        "yes confirm high value order",
        "i approve the order above 2000",
        "i confirm the order above 2000",
        "i approve the order above 2000 rupees",
        "i confirm the order above 2000 rupees",
    }

    rejection_phrases = {
        "no",
        "no cancel",
        "no cancel it",
        "no cancel order",
        "no cancel the order",
        "cancel",
        "cancel order",
        "cancel the order",
        "do not place",
        "do not place the order",
        "dont place",
        "dont place the order",
        "no dont place the order",
        "never mind",
        "nevermind",
        "stop",
        "reject",
        "decline",
    }

    normal_approval_phrases = {
        "yes",
        "yes please",
        "yes place the order",
        "yes place my order",
        "yes please place the order",
        "yes confirm",
        "yes confirm order",
        "yes confirm the order",
        "confirm",
        "confirm order",
        "confirm the order",
        "place the order",
        "place my order",
        "go ahead and place the order",
        "i approve",
        "i approve this order",
        "approve",
        "approve order",
    }

    if normalized in rejection_phrases:
        return "rejected"

    if normalized in high_value_phrases:
        return "high_value_approved"

    if normalized in normal_approval_phrases:
        return "approved"

    return None


def approve_pending_order(
    user_id: str,
    conversation_id: str,
    high_value: bool = False,
) -> PendingApproval | None:
    approval = get_pending_approval(user_id, conversation_id)

    if approval is None:
        return None

    key = approval_key(str(user_id), str(conversation_id))

    if high_value:
        if not approval.requires_additional_confirmation:
            return None

        # High-value approval requires a previous normal approval.
        if not approval.approved:
            return None

        approval.high_value_confirmed = True
        with get_db_connection() as conn:
            conn.execute(
                "UPDATE pending_approvals SET high_value_confirmed = 1 WHERE approval_key = ?",
                (key,),
            )
    else:
        approval.approved = True
        with get_db_connection() as conn:
            conn.execute(
                "UPDATE pending_approvals SET approved = 1 WHERE approval_key = ?",
                (key,),
            )

    return approval


def is_order_approved(
    user_id: str,
    conversation_id: str,
    confirmation_id: str,
) -> bool:
    approval = get_pending_approval(user_id, conversation_id)

    if approval is None:
        return False

    if approval.user_id != str(user_id) or approval.conversation_id != str(conversation_id):
        return False

    if not confirmation_id or approval.confirmation_id != str(confirmation_id):
        return False

    if not approval.approved:
        return False

    if (
        approval.requires_additional_confirmation
        and not approval.high_value_confirmed
    ):
        return False

    return True


def has_pending_approval(user_id: str, conversation_id: str) -> bool:
    return get_pending_approval(user_id, conversation_id) is not None
