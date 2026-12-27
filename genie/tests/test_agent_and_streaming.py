import json
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from genie.app import agent as agent_module
from genie.app.approval import (
    approve_pending_order,
    create_pending_approval,
    get_pending_approval,
    has_pending_approval,
)
from genie.app.auth import get_current_user
from genie.app.conversation_store import create_conversation, get_conversation
from genie.app.main import app


FAKE_PROFILE = {
    "id": "user-1",
    "email": "test@twiggy.local",
    "full_name": "Test User",
    "city": "Bengaluru",
    "diet": "veg",
    "allergens": ["peanuts"],
    "delivery_address": "12 MG Road, Bengaluru",
    "default_budget": 500,
}

FAKE_MCP_TOOLS = [
    {"name": "search_restaurants", "description": "Search", "parameters": {}},
    {"name": "get_menu", "description": "Menu", "parameters": {}},
    {"name": "add_to_cart", "description": "Add", "parameters": {}},
    {"name": "view_cart", "description": "View", "parameters": {}},
    {"name": "preview_order", "description": "Preview", "parameters": {}},
    {"name": "place_order", "description": "Place", "parameters": {}},
    {"name": "track_order", "description": "Track", "parameters": {}},
]


class FakeMCPResult:
    def __init__(self, payload: dict, is_error: bool = False):
        self._payload = payload
        self._is_error = is_error

    def model_dump(self, mode="json", by_alias=True):
        return {
            "isError": self._is_error,
            "structuredContent": {"data": self._payload},
            "content": [{"type": "text", "text": json.dumps(self._payload)}],
        }


class FakeMCPClient:
    def __init__(self, responses: dict[str, dict]):
        self.responses = responses
        self.calls: list[tuple[str, dict]] = []

    async def call_tool(self, name: str, arguments: dict):
        self.calls.append((name, dict(arguments)))
        payload = self.responses.get(name, {"ok": True})
        return FakeMCPResult(payload)


def _step_call(call_id: str, name: str, arguments: dict):
    return SimpleNamespace(
        type="function_call",
        id=call_id,
        name=name,
        arguments=arguments,
    )


def _interaction(inter_id: str, steps=None, output_text: str = ""):
    return SimpleNamespace(
        id=inter_id,
        steps=steps or [],
        output_text=output_text,
    )


@pytest.mark.anyio
async def test_preview_then_approve_then_place_order(monkeypatch):
    expires_iso = (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()
    fake_client = FakeMCPClient(
        {
            "preview_order": {
                "confirmation_id": "conf-100",
                "subtotal": 420.0,
                "requires_additional_confirmation": False,
                "expires_at": expires_iso,
            },
            "place_order": {
                "id": "order-100",
                "status": "placed",
                "total_amount": 420.0,
            },
        }
    )

    @asynccontextmanager
    async def fake_get_mcp_client(_token):
        yield fake_client

    async def fake_discover(_token):
        return FAKE_MCP_TOOLS

    monkeypatch.setattr(agent_module, "get_mcp_client", fake_get_mcp_client)
    monkeypatch.setattr(agent_module, "discover_mcp_tools", fake_discover)

    # Turn 1: preview_order
    turns_1 = iter(
        [
            _interaction("int-1", steps=[_step_call("c1", "preview_order", {})]),
            _interaction("int-2", output_text="Your total is ₹420. Reply yes to confirm."),
        ]
    )

    async def fake_gemini(**_kwargs):
        return next(turns_1)

    monkeypatch.setattr(agent_module, "run_gemini_interaction", fake_gemini)

    res1 = await agent_module.run_agent(
        message="Preview my order",
        user_token="tok",
        profile=FAKE_PROFILE,
        conversation_id="conv-1",
        user_id="user-1",
    )
    assert "₹420" in res1["reply"]
    assert has_pending_approval("user-1", "conv-1") is True
    approval = get_pending_approval("user-1", "conv-1")
    assert approval is not None
    assert approval.confirmation_id == "conf-100"

    # Turn 2: user approves and agent places order
    turns_2 = iter(
        [
            _interaction(
                "int-3",
                steps=[
                    _step_call(
                        "c2",
                        "place_order",
                        {"confirmation_id": "conf-100", "high_value_confirmed": True},
                    )
                ],
            ),
            _interaction("int-4", output_text="Order placed!"),
        ]
    )

    async def fake_gemini_2(**_kwargs):
        return next(turns_2)

    monkeypatch.setattr(agent_module, "run_gemini_interaction", fake_gemini_2)

    res2 = await agent_module.run_agent(
        message="Yes, place the order",
        user_token="tok",
        profile=FAKE_PROFILE,
        previous_interaction_id="int-2",
        conversation_id="conv-1",
        user_id="user-1",
    )
    assert res2["reply"] == "Order placed!"
    # Python forced high_value_confirmed to False since order <= 2000
    assert fake_client.calls[-1] == (
        "place_order",
        {"confirmation_id": "conf-100", "high_value_confirmed": False},
    )
    # Approval cleared after successful order placement
    assert has_pending_approval("user-1", "conv-1") is False


@pytest.mark.anyio
async def test_block_place_order_in_same_batch_as_cart_mutation(monkeypatch):
    expires = datetime.now(timezone.utc).timestamp() + 300
    create_pending_approval(
        user_id="user-1",
        conversation_id="conv-batch",
        confirmation_id="conf-batch",
        total_amount=300.0,
        requires_additional_confirmation=False,
        expires_at=expires,
    )

    fake_client = FakeMCPClient({"add_to_cart": {"status": "added"}})

    @asynccontextmanager
    async def fake_get_mcp_client(_token):
        yield fake_client

    async def fake_discover(_token):
        return FAKE_MCP_TOOLS

    monkeypatch.setattr(agent_module, "get_mcp_client", fake_get_mcp_client)
    monkeypatch.setattr(agent_module, "discover_mcp_tools", fake_discover)

    turns = iter(
        [
            _interaction(
                "int-1",
                steps=[
                    _step_call("c1", "add_to_cart", {"dish_id": "D001", "quantity": 1}),
                    _step_call("c2", "place_order", {"confirmation_id": "conf-batch"}),
                ],
            ),
            _interaction("int-2", output_text="Cart updated, please preview again."),
        ]
    )

    async def fake_gemini(**_kwargs):
        return next(turns)

    monkeypatch.setattr(agent_module, "run_gemini_interaction", fake_gemini)

    res = await agent_module.run_agent(
        message="Yes, place the order",
        user_token="tok",
        profile=FAKE_PROFILE,
        conversation_id="conv-batch",
        user_id="user-1",
    )

    # place_order must NOT have been sent to MCP
    assert [name for name, _ in fake_client.calls] == ["add_to_cart"]
    place_call = next(tc for tc in res["tool_calls"] if tc["name"] == "place_order")
    assert "same tool-call batch" in place_call["result"]["error"]
    # Approval was invalidated by cart mutation
    assert has_pending_approval("user-1", "conv-batch") is False


@pytest.mark.anyio
async def test_unsupported_city_does_not_call_mcp(monkeypatch):
    fake_client = FakeMCPClient({})

    @asynccontextmanager
    async def fake_get_mcp_client(_token):
        yield fake_client

    async def fake_discover(_token):
        return FAKE_MCP_TOOLS

    monkeypatch.setattr(agent_module, "get_mcp_client", fake_get_mcp_client)
    monkeypatch.setattr(agent_module, "discover_mcp_tools", fake_discover)

    turns = iter(
        [
            _interaction(
                "int-1",
                steps=[_step_call("c1", "search_restaurants", {"city": "Jaipur"})],
            ),
            _interaction("int-2", output_text="Jaipur is not supported yet."),
        ]
    )

    async def fake_gemini(**_kwargs):
        return next(turns)

    monkeypatch.setattr(agent_module, "run_gemini_interaction", fake_gemini)

    res = await agent_module.run_agent(
        message="Find restaurants in Jaipur",
        user_token="tok",
        profile=FAKE_PROFILE,
        conversation_id="conv-city",
        user_id="user-1",
    )
    assert fake_client.calls == []
    assert res["tool_calls"][0]["result"]["unsupported_city"] is True


def test_streaming_chat_endpoint_sse(monkeypatch):
    app.dependency_overrides[get_current_user] = lambda: {
        "token": "tok",
        "profile": FAKE_PROFILE,
    }

    fake_client = FakeMCPClient({"view_cart": {"items": [], "subtotal": 0}})

    @asynccontextmanager
    async def fake_get_mcp_client(_token):
        yield fake_client

    async def fake_discover(_token):
        return FAKE_MCP_TOOLS

    turns = iter(
        [
            _interaction("int-s1", steps=[_step_call("c1", "view_cart", {})]),
            _interaction("int-s2", output_text="Your cart is currently empty."),
        ]
    )

    async def fake_gemini(**_kwargs):
        return next(turns)

    monkeypatch.setattr(agent_module, "get_mcp_client", fake_get_mcp_client)
    monkeypatch.setattr(agent_module, "discover_mcp_tools", fake_discover)
    monkeypatch.setattr(agent_module, "run_gemini_interaction", fake_gemini)

    try:
        client = TestClient(app)
        conv_id = create_conversation("user-1")

        with client.stream(
            "POST",
            "/api/genie/chat/stream",
            json={"message": "What is in my cart?", "conversation_id": conv_id},
        ) as resp:
            assert resp.status_code == 200
            raw = resp.read().decode("utf-8")

        events = []
        for block in raw.strip().split("\n\n"):
            lines = block.splitlines()
            ev = lines[0].replace("event: ", "")
            data = json.loads(lines[1].replace("data: ", ""))
            events.append((ev, data))

        event_names = [e[0] for e in events]
        assert "status" in event_names
        assert "tool_call" in event_names
        assert "tool_result" in event_names
        assert "delta" in event_names
        assert event_names[-1] == "done"

        done_data = events[-1][1]
        assert done_data["reply"] == "Your cart is currently empty."
        assert done_data["interaction_id"] == "int-s2"

        conv = get_conversation(conv_id, "user-1")
        assert conv is not None
        assert conv["last_interaction_id"] == "int-s2"
    finally:
        app.dependency_overrides.clear()
