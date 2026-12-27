import asyncio
import json
import logging
import time
from collections.abc import AsyncIterator
from datetime import datetime

from genie.app.approval import (
    approve_pending_order,
    classify_approval_message,
    clear_pending_approval,
    create_pending_approval,
    get_pending_approval_status,
    is_order_approved,
)
from genie.app.conversation_store import extract_and_store_preferences
from genie.app.llm import MODEL_NAME, gemini_client
from genie.app.mcp_client import (
    convert_to_gemini_tools,
    discover_mcp_tools,
    get_mcp_client,
)
from genie.app.system_prompt import build_system_prompt

MAX_TOOL_ROUNDS = 8

CART_MUTATION_TOOLS = {
    "add_to_cart",
    "remove_from_cart",
    "update_cart_item",
    "clear_cart",
}

SUPPORTED_CITIES = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "chennai": "Chennai",
    "delhi": "Delhi",
    "new delhi": "Delhi",
    "hyderabad": "Hyderabad",
    "mumbai": "Mumbai",
    "pune": "Pune",
}

SUPPORTED_CITY_LIST = [
    "Bengaluru",
    "Chennai",
    "Delhi",
    "Hyderabad",
    "Mumbai",
    "Pune",
]

logger = logging.getLogger("genie.agent")
logging.basicConfig(level=logging.INFO)


def serialize_mcp_result(result) -> dict:
    """Convert an MCP result into JSON-compatible data."""
    if hasattr(result, "model_dump"):
        return result.model_dump(mode="json", by_alias=True)
    if isinstance(result, dict):
        return result
    return {"result": str(result)}


def extract_tool_payload(tool_result: dict) -> dict | None:
    """Extract the actual API data from an MCP result."""
    structured = tool_result.get("structuredContent")

    if isinstance(structured, dict):
        return structured.get("data", structured)

    for item in tool_result.get("content", []):
        if item.get("type") != "text":
            continue

        try:
            parsed = json.loads(item["text"])
            if isinstance(parsed, dict):
                return parsed.get("data", parsed)
        except (json.JSONDecodeError, TypeError):
            continue

    return None


def _tool_result_has_error(tool_result: dict) -> bool:
    if tool_result.get("isError", False):
        return True
    if "error" in tool_result and tool_result["error"]:
        return True
    return False


def _normalize_search_city(arguments: dict) -> tuple[dict, dict | None]:
    """Validate and normalize city for search_restaurants."""
    city = arguments.get("city")
    if not city or not isinstance(city, str):
        return arguments, None

    normalized_key = " ".join(city.strip().lower().split())
    if not normalized_key:
        return arguments, None

    canonical = SUPPORTED_CITIES.get(normalized_key)
    if canonical is None:
        return arguments, {
            "unsupported_city": True,
            "requested_city": city.strip(),
            "supported_cities": SUPPORTED_CITY_LIST,
            "restaurants": [],
            "message": (
                f"'{city.strip()}' is not a supported city. "
                f"Supported cities are: {', '.join(SUPPORTED_CITY_LIST)}. "
                "Do not retry searching for this unsupported city."
            ),
        }

    updated_args = dict(arguments)
    updated_args["city"] = canonical
    return updated_args, None


def _chunk_text(text: str, chunk_size: int = 24) -> list[str]:
    """Split response text into small chunks for progressive SSE delivery."""
    if not text:
        return []
    return [text[i : i + chunk_size] for i in range(0, len(text), chunk_size)]


async def run_gemini_interaction(**kwargs):
    logger.info("Sending request to Gemini")
    start = time.monotonic()

    try:
        result = await asyncio.wait_for(
            asyncio.to_thread(
                gemini_client.interactions.create,
                **kwargs,
            ),
            timeout=45,
        )
        logger.info(
            "Gemini responded in %.2f seconds",
            time.monotonic() - start,
        )
        return result

    except asyncio.TimeoutError:
        logger.error("Gemini request timed out after 45 seconds")
        raise RuntimeError("Gemini request timed out")

    except Exception:
        logger.exception("Gemini API request failed")
        raise


def _handle_preview_order_result(
    user_id: str,
    conversation_id: str,
    tool_result: dict,
) -> None:
    if _tool_result_has_error(tool_result):
        return

    preview = extract_tool_payload(tool_result)
    if not preview:
        return

    confirmation_id = preview.get("confirmation_id")
    total_amount = preview.get("subtotal")
    if total_amount is None:
        total_amount = preview.get("total_amount")
    expires_at = preview.get("expires_at")

    if confirmation_id and total_amount is not None and expires_at:
        expiry = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00"))
        amount_float = float(total_amount)
        requires_extra = bool(preview.get("requires_additional_confirmation")) or (
            amount_float > 2000.0
        )

        create_pending_approval(
            user_id=user_id,
            conversation_id=conversation_id,
            confirmation_id=str(confirmation_id),
            total_amount=amount_float,
            requires_additional_confirmation=requires_extra,
            expires_at=expiry.timestamp(),
        )
        logger.info(
            "Pending order approval created for conversation %s",
            conversation_id,
        )


async def run_agent_stream(
    message: str,
    user_token: str,
    profile: dict,
    previous_interaction_id: str | None = None,
    conversation_id: str | None = None,
    user_id: str | None = None,
) -> AsyncIterator[dict]:
    """
    Run one Genie agent turn and yield structured streaming events.
    """
    if not conversation_id or not user_id:
        raise ValueError("Conversation and user IDs are required.")

    executed_tools: list[dict] = []

    try:
        # Approval is determined by Python, never by Gemini.
        approval_action = classify_approval_message(message)
        approval_granted_this_turn = False

        if approval_action == "rejected":
            clear_pending_approval(user_id, conversation_id)
            logger.info("User rejected pending order.")
        elif approval_action == "approved":
            approval = approve_pending_order(
                user_id,
                conversation_id,
                high_value=False,
            )
            approval_granted_this_turn = approval is not None
        elif approval_action == "high_value_approved":
            approval = approve_pending_order(
                user_id,
                conversation_id,
                high_value=True,
            )
            approval_granted_this_turn = approval is not None

        logger.info(
            "Approval action: %s, authorized this turn: %s",
            approval_action,
            approval_granted_this_turn,
        )

        # Remember explicit user preferences if any.
        preferences = extract_and_store_preferences(user_id, message)

        yield {
            "event": "status",
            "data": {"status": "discovering_tools", "message": "Connecting to tools..."},
        }

        mcp_tools = await discover_mcp_tools(user_token)
        gemini_tools = convert_to_gemini_tools(mcp_tools)
        available_tool_names = {tool["name"] for tool in mcp_tools}

        system_prompt = build_system_prompt(profile, preferences=preferences)

        yield {
            "event": "status",
            "data": {"status": "thinking", "message": "Thinking..."},
        }

        interaction_args = {
            "model": MODEL_NAME,
            "input": message,
            "system_instruction": system_prompt,
            "tools": gemini_tools,
        }
        if previous_interaction_id:
            interaction_args["previous_interaction_id"] = previous_interaction_id

        interaction = await run_gemini_interaction(**interaction_args)

        for _ in range(MAX_TOOL_ROUNDS):
            function_calls = [
                step
                for step in (interaction.steps or [])
                if step.type == "function_call"
            ]

            if not function_calls:
                reply_text = interaction.output_text or ""

                yield {
                    "event": "status",
                    "data": {"status": "responding", "message": "Writing response..."},
                }

                for chunk in _chunk_text(reply_text):
                    yield {
                        "event": "delta",
                        "data": {"text": chunk},
                    }
                    await asyncio.sleep(0)

                yield {
                    "event": "done",
                    "data": {
                        "conversation_id": conversation_id,
                        "reply": reply_text,
                        "tool_calls": executed_tools,
                        "interaction_id": interaction.id,
                    },
                }
                return

            batch_tool_names = {call.name for call in function_calls}
            batch_has_cart_mutation = bool(CART_MUTATION_TOOLS & batch_tool_names)
            batch_has_preview = "preview_order" in batch_tool_names

            function_results = []

            async with get_mcp_client(user_token) as client:
                for call in function_calls:
                    tool_name = call.name
                    arguments = dict(call.arguments or {})

                    yield {
                        "event": "status",
                        "data": {
                            "status": "executing_tool",
                            "message": f"Running {tool_name}...",
                            "tool": tool_name,
                        },
                    }
                    yield {
                        "event": "tool_call",
                        "data": {
                            "call_id": call.id,
                            "name": tool_name,
                            "arguments": arguments,
                        },
                    }

                    if tool_name not in available_tool_names:
                        tool_result = {"error": "Unknown MCP tool."}

                    elif tool_name == "place_order":
                        confirmation_id = arguments.get("confirmation_id")
                        approval_status, approval = get_pending_approval_status(
                            user_id,
                            conversation_id,
                        )

                        if batch_has_cart_mutation:
                            tool_result = {
                                "error": (
                                    "Cannot place an order in the same tool-call batch as a "
                                    "cart modification. Preview the updated cart and obtain "
                                    "explicit user approval first."
                                )
                            }
                        elif batch_has_preview:
                            tool_result = {
                                "error": (
                                    "Cannot place an order in the same tool-call batch as "
                                    "preview_order. Show the preview to the user and wait for "
                                    "explicit approval."
                                )
                            }
                        elif approval_status == "expired":
                            tool_result = {
                                "error": (
                                    "Order confirmation has expired. Please call "
                                    "preview_order again and ask the user for fresh approval."
                                )
                            }
                        elif approval is None:
                            tool_result = {
                                "error": (
                                    "No pending order approval exists. Call preview_order "
                                    "and obtain explicit user approval first."
                                )
                            }
                        elif not approval_granted_this_turn:
                            tool_result = {
                                "error": "Explicit user approval is required in the current message."
                            }
                        elif not is_order_approved(
                            user_id,
                            conversation_id,
                            str(confirmation_id or ""),
                        ):
                            if (
                                approval.requires_additional_confirmation
                                and approval.approved
                                and not approval.high_value_confirmed
                            ):
                                tool_result = {
                                    "error": (
                                        "This order exceeds ₹2,000 and requires additional "
                                        "explicit high-value confirmation from the user."
                                    )
                                }
                            else:
                                tool_result = {
                                    "error": "No valid approval exists for this order confirmation."
                                }
                        else:
                            # Never trust Gemini to set this security-sensitive flag.
                            arguments["high_value_confirmed"] = approval.high_value_confirmed
                            try:
                                result = await client.call_tool(tool_name, arguments)
                                tool_result = serialize_mcp_result(result)
                                if not _tool_result_has_error(tool_result):
                                    clear_pending_approval(user_id, conversation_id)
                            except Exception as exc:
                                tool_result = {
                                    "error": f"Order placement failed: {str(exc)}"
                                }

                    elif tool_name in CART_MUTATION_TOOLS:
                        # Any cart modification invalidates prior order approvals.
                        clear_pending_approval(user_id, conversation_id)
                        approval_granted_this_turn = False
                        try:
                            result = await client.call_tool(tool_name, arguments)
                            tool_result = serialize_mcp_result(result)
                        except Exception as exc:
                            tool_result = {
                                "error": f"Tool execution failed: {str(exc)}"
                            }

                    elif tool_name == "preview_order":
                        # Clear old approvals before creating a new preview.
                        clear_pending_approval(user_id, conversation_id)
                        approval_granted_this_turn = False
                        try:
                            result = await client.call_tool(tool_name, arguments)
                            tool_result = serialize_mcp_result(result)
                            _handle_preview_order_result(
                                user_id=user_id,
                                conversation_id=conversation_id,
                                tool_result=tool_result,
                            )
                        except Exception as exc:
                            tool_result = {
                                "error": f"Tool execution failed: {str(exc)}"
                            }

                    elif tool_name == "search_restaurants":
                        normalized_args, unsupported_result = _normalize_search_city(arguments)
                        if unsupported_result is not None:
                            tool_result = unsupported_result
                        else:
                            arguments = normalized_args
                            try:
                                result = await client.call_tool(tool_name, arguments)
                                tool_result = serialize_mcp_result(result)
                            except Exception as exc:
                                tool_result = {
                                    "error": f"Tool execution failed: {str(exc)}"
                                }

                    else:
                        try:
                            result = await client.call_tool(tool_name, arguments)
                            tool_result = serialize_mcp_result(result)
                        except Exception as exc:
                            tool_result = {
                                "error": f"Tool execution failed: {str(exc)}"
                            }

                    yield {
                        "event": "tool_result",
                        "data": {
                            "call_id": call.id,
                            "name": tool_name,
                            "result": tool_result,
                            "is_error": _tool_result_has_error(tool_result),
                        },
                    }

                    executed_tools.append({
                        "name": tool_name,
                        "arguments": arguments,
                        "result": tool_result,
                    })

                    function_results.append({
                        "type": "function_result",
                        "name": tool_name,
                        "call_id": call.id,
                        "result": tool_result,
                    })

            yield {
                "event": "status",
                "data": {"status": "thinking", "message": "Analyzing results..."},
            }

            interaction_args = {
                "model": MODEL_NAME,
                "previous_interaction_id": interaction.id,
                "input": function_results,
                "tools": gemini_tools,
            }
            interaction = await run_gemini_interaction(**interaction_args)

        fallback_reply = (
            "I reached the tool execution limit for this request. "
            "Please try a simpler request."
        )
        for chunk in _chunk_text(fallback_reply):
            yield {"event": "delta", "data": {"text": chunk}}
            await asyncio.sleep(0)

        yield {
            "event": "done",
            "data": {
                "conversation_id": conversation_id,
                "reply": fallback_reply,
                "tool_calls": executed_tools,
                "interaction_id": interaction.id,
            },
        }

    except Exception as exc:
        logger.exception("Genie agent stream failed")
        yield {
            "event": "error",
            "data": {"error": str(exc)},
        }


async def run_agent(
    message: str,
    user_token: str,
    profile: dict,
    previous_interaction_id: str | None = None,
    conversation_id: str | None = None,
    user_id: str | None = None,
) -> dict:
    """
    Run one Genie agent turn, including MCP tool execution.
    """
    final_result: dict | None = None

    async for event in run_agent_stream(
        message=message,
        user_token=user_token,
        profile=profile,
        previous_interaction_id=previous_interaction_id,
        conversation_id=conversation_id,
        user_id=user_id,
    ):
        if event["event"] == "done":
            final_result = event["data"]
        elif event["event"] == "error":
            raise RuntimeError(event["data"].get("error", "Agent execution failed"))

    if final_result is None:
        raise RuntimeError("Agent completed without a final result")

    return {
        "reply": final_result["reply"],
        "tool_calls": final_result["tool_calls"],
        "interaction_id": final_result["interaction_id"],
    }
