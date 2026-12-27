import time

from genie.app.conversation_store import (
    add_user_preference,
    clear_user_preferences,
    create_conversation,
    extract_and_store_preferences,
    get_conversation,
    get_user_preferences,
    update_conversation,
)


def test_conversation_persistence_and_ownership():
    conv_id = create_conversation("user-1")
    conv = get_conversation(conv_id, "user-1")
    assert conv is not None
    assert conv["user_id"] == "user-1"
    assert conv["last_interaction_id"] is None

    # Another user cannot access this conversation
    assert get_conversation(conv_id, "user-2") is None

    update_conversation(conv_id, "inter-123")
    conv_after = get_conversation(conv_id, "user-1")
    assert conv_after is not None
    assert conv_after["last_interaction_id"] == "inter-123"


def test_conversation_ttl_expiry(monkeypatch):
    conv_id = create_conversation("user-1")
    future = time.time() + (60 * 60 * 25)
    monkeypatch.setattr("genie.app.conversation_store.time.time", lambda: future)
    assert get_conversation(conv_id, "user-1") is None


def test_preference_memory():
    assert get_user_preferences("user-1") == []
    add_user_preference("user-1", "I prefer spicy South Indian food")
    assert get_user_preferences("user-1") == ["I prefer spicy South Indian food"]

    extract_and_store_preferences("user-1", "Remember that I dislike mushrooms.")
    prefs = get_user_preferences("user-1")
    assert len(prefs) == 2

    clear_user_preferences("user-1")
    assert get_user_preferences("user-1") == []
