import json
import logging

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from genie.app.agent import run_agent, run_agent_stream
from genie.app.auth import get_current_user
from genie.app.conversation_store import (
    clear_user_preferences,
    create_conversation,
    get_conversation,
    get_user_preferences,
    update_conversation,
)
from genie.app.mcp_client import (
    convert_to_gemini_tools,
    discover_mcp_tools,
)

logger = logging.getLogger("genie.main")

app = FastAPI(
    title="Twiggy Genie",
    description="AI-powered food ordering agent",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = None


def _resolve_conversation(conversation_id: str | None, user_id: str) -> tuple[str, dict]:
    if conversation_id:
        conversation = get_conversation(conversation_id, user_id)
        if not conversation:
            raise HTTPException(
                status_code=404,
                detail="Conversation not found or expired.",
            )
        return conversation_id, conversation

    new_id = create_conversation(user_id)
    conversation = get_conversation(new_id, user_id)
    return new_id, conversation


def _format_sse(event_name: str, data: dict) -> str:
    payload = json.dumps(data, ensure_ascii=False, default=str)
    return f"event: {event_name}\ndata: {payload}\n\n"


@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "service": "twiggy-genie",
    }


@app.get("/api/genie/me")
async def get_profile(user=Depends(get_current_user)):
    return {
        "profile": user["profile"],
    }


@app.get("/api/genie/preferences")
async def list_preferences(user=Depends(get_current_user)):
    user_id = str(user["profile"]["id"])
    return {
        "preferences": get_user_preferences(user_id),
    }


@app.delete("/api/genie/preferences")
async def delete_preferences(user=Depends(get_current_user)):
    user_id = str(user["profile"]["id"])
    clear_user_preferences(user_id)
    return {
        "preferences": [],
    }


@app.get("/api/genie/tools")
async def get_available_tools(user=Depends(get_current_user)):
    try:
        mcp_tools = await discover_mcp_tools(user["token"])
        gemini_tools = convert_to_gemini_tools(mcp_tools)

        return {
            "total_tools": len(gemini_tools),
            "tools": gemini_tools,
        }

    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Unable to discover MCP tools.",
        )


@app.post("/api/genie/chat")
async def chat(
    request: ChatRequest,
    user=Depends(get_current_user),
):
    user_id = str(user["profile"]["id"])
    conversation_id, conversation = _resolve_conversation(
        request.conversation_id,
        user_id,
    )

    try:
        result = await run_agent(
            message=request.message,
            user_token=user["token"],
            profile=user["profile"],
            previous_interaction_id=conversation["last_interaction_id"],
            conversation_id=conversation_id,
            user_id=user_id,
        )

        update_conversation(
            conversation_id,
            result["interaction_id"],
        )

        return {
            "conversation_id": conversation_id,
            "reply": result["reply"],
            "tool_calls": result["tool_calls"],
            "interaction_id": result["interaction_id"],
        }

    except Exception:
        logger.exception("Genie chat request failed")
        raise HTTPException(
            status_code=502,
            detail="Genie encountered an error processing your request.",
        )


@app.post("/api/genie/chat/stream")
async def chat_stream(
    request: ChatRequest,
    user=Depends(get_current_user),
):
    user_id = str(user["profile"]["id"])
    conversation_id, conversation = _resolve_conversation(
        request.conversation_id,
        user_id,
    )

    async def event_generator():
        try:
            yield _format_sse(
                "status",
                {
                    "status": "started",
                    "conversation_id": conversation_id,
                    "message": "Processing request...",
                },
            )

            async for event in run_agent_stream(
                message=request.message,
                user_token=user["token"],
                profile=user["profile"],
                previous_interaction_id=conversation["last_interaction_id"],
                conversation_id=conversation_id,
                user_id=user_id,
            ):
                event_name = event["event"]
                data = event["data"]

                if event_name == "done":
                    update_conversation(
                        conversation_id,
                        data.get("interaction_id"),
                    )

                yield _format_sse(event_name, data)

        except Exception as exc:
            logger.exception("Genie streaming chat request failed")
            yield _format_sse(
                "error",
                {
                    "conversation_id": conversation_id,
                    "error": str(exc),
                },
            )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
