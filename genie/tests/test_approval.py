import time

from genie.app.approval import (
    approve_pending_order,
    classify_approval_message,
    clear_pending_approval,
    create_pending_approval,
    get_pending_approval,
    get_pending_approval_status,
    has_pending_approval,
    is_order_approved,
)


def test_pending_approval_per_user_and_conversation():
    expires = time.time() + 300
    create_pending_approval(
        user_id="user-1",
        conversation_id="conv-1",
        confirmation_id="conf-1",
        total_amount=450.0,
        requires_additional_confirmation=False,
        expires_at=expires,
    )

    assert has_pending_approval("user-1", "conv-1") is True
    assert has_pending_approval("user-2", "conv-1") is False
    assert has_pending_approval("user-1", "conv-2") is False

    approve_pending_order("user-1", "conv-1", high_value=False)
    assert is_order_approved("user-1", "conv-1", "conf-1") is True
    assert is_order_approved("user-2", "conv-1", "conf-1") is False
    assert is_order_approved("user-1", "conv-2", "conf-1") is False
    assert is_order_approved("user-1", "conv-1", "wrong-conf") is False


def test_expired_confirmation_is_rejected():
    create_pending_approval(
        user_id="user-1",
        conversation_id="conv-1",
        confirmation_id="conf-exp",
        total_amount=300.0,
        requires_additional_confirmation=False,
        expires_at=time.time() - 5,
    )

    status, approval = get_pending_approval_status("user-1", "conv-1")
    assert status == "expired"
    assert approval is None
    assert get_pending_approval("user-1", "conv-1") is None
    assert is_order_approved("user-1", "conv-1", "conf-exp") is False


def test_high_value_order_requires_additional_confirmation():
    create_pending_approval(
        user_id="user-1",
        conversation_id="conv-1",
        confirmation_id="conf-hv",
        total_amount=2500.0,
        requires_additional_confirmation=True,
        expires_at=time.time() + 300,
    )

    # Cannot jump straight to high-value confirmation without normal approval first
    assert approve_pending_order("user-1", "conv-1", high_value=True) is None

    # Normal approval alone is not enough for > ₹2,000
    assert approve_pending_order("user-1", "conv-1", high_value=False) is not None
    assert is_order_approved("user-1", "conv-1", "conf-hv") is False

    # Second explicit high-value confirmation unlocks placement
    assert approve_pending_order("user-1", "conv-1", high_value=True) is not None
    assert is_order_approved("user-1", "conv-1", "conf-hv") is True


def test_new_preview_clears_old_approval():
    expires = time.time() + 300
    create_pending_approval(
        user_id="user-1",
        conversation_id="conv-1",
        confirmation_id="conf-old",
        total_amount=500.0,
        requires_additional_confirmation=False,
        expires_at=expires,
    )
    approve_pending_order("user-1", "conv-1")
    assert is_order_approved("user-1", "conv-1", "conf-old") is True

    create_pending_approval(
        user_id="user-1",
        conversation_id="conv-1",
        confirmation_id="conf-new",
        total_amount=650.0,
        requires_additional_confirmation=False,
        expires_at=expires,
    )
    assert is_order_approved("user-1", "conv-1", "conf-old") is False
    assert is_order_approved("user-1", "conv-1", "conf-new") is False


def test_clear_pending_approval():
    create_pending_approval(
        user_id="user-1",
        conversation_id="conv-1",
        confirmation_id="conf-1",
        total_amount=400.0,
        requires_additional_confirmation=False,
        expires_at=time.time() + 300,
    )
    clear_pending_approval("user-1", "conv-1")
    assert has_pending_approval("user-1", "conv-1") is False


def test_classify_approval_message():
    assert classify_approval_message("Yes, place the order!") == "approved"
    assert classify_approval_message("I approve this high value order") == "high_value_approved"
    assert classify_approval_message("No, cancel the order") == "rejected"
    assert classify_approval_message("Yes, what is the ETA?") is None
    assert classify_approval_message("Preview my order please") is None
