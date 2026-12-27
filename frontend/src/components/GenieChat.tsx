import { useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  MapPin,
  RefreshCw,
  Send,
  ShieldAlert,
  Terminal,
  Trash2,
  User,
  Utensils,
  XCircle,
} from "lucide-react";
import {
  clearGeniePreferences,
  getGeniePreferences,
  getStoredConversationId,
  setStoredConversationId,
  streamGenieChat,
} from "../api";
import type { ChatMessage, ToolCallLog, UserProfile } from "../types";

interface GenieChatProps {
  profile: UserProfile;
  onCartOrOrderChanged: () => void;
}

export function GenieChat({ profile, onCartOrOrderChanged }: GenieChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [showToolDetails, setShowToolDetails] = useState(true);
  const [conversationId, setConversationId] = useState<string | null>(() =>
    getStoredConversationId(),
  );
  const [preferences, setPreferences] = useState<string[]>([]);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getGeniePreferences()
      .then(setPreferences)
      .catch(() => {});
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const startNewConversation = () => {
    setConversationId(null);
    setStoredConversationId(null);
    setMessages([]);
  };

  const handleClearPreferences = async () => {
    try {
      await clearGeniePreferences();
      setPreferences([]);
    } catch {
      // ignore
    }
  };

  const starterPrompts = [
    `Something spicy under ₹${profile.default_budget || 300} in 30 minutes`,
    `Top-rated ${profile.diet} restaurants near me`,
    "Show what is in my cart and preview order",
  ];

  const allergenSummary =
    profile.allergens.length > 0
      ? ` with no ${profile.allergens.join(", ")}`
      : "";

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const assistantId = `a-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      toolCalls: [],
      isStreaming: true,
      statusText: "Connecting to Genie...",
      pendingApprovalType: null,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setSending(true);

    let activeConvId = conversationId;
    let sawPreview = false;
    let previewHighValue = false;
    let sawCartOrOrderMutation = false;

    try {
      await streamGenieChat(trimmed, activeConvId, {
        onStatus: (data) => {
          if (data.conversation_id && !activeConvId) {
            activeConvId = data.conversation_id;
            setConversationId(activeConvId);
            setStoredConversationId(activeConvId);
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, statusText: data.message || data.status }
                : m,
            ),
          );
        },
        onToolCall: (call) => {
          if (call.name === "add_to_cart" || call.name === "place_order") {
            sawCartOrOrderMutation = true;
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, toolCalls: [...(m.toolCalls ?? []), call] }
                : m,
            ),
          );
        },
        onToolResult: (res) => {
          if (res.name === "preview_order" && !res.is_error) {
            sawPreview = true;
            const raw = res.result as Record<string, unknown> | null;
            const sc = (raw?.structuredContent as Record<string, unknown> | undefined)
              ?.data as Record<string, unknown> | undefined;
            const payload = sc ?? raw;
            if (
              payload?.requires_additional_confirmation ||
              Number(payload?.subtotal ?? 0) > 2000
            ) {
              previewHighValue = true;
            }
          }

          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              const updatedCalls = (m.toolCalls ?? []).map((tc) =>
                (res.call_id && tc.call_id === res.call_id) ||
                (!res.call_id && tc.name === res.name && tc.result === undefined)
                  ? { ...tc, result: res.result, is_error: res.is_error }
                  : tc,
              );
              return { ...m, toolCalls: updatedCalls };
            }),
          );
        },
        onDelta: (chunk) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: m.content + chunk, statusText: undefined }
                : m,
            ),
          );
        },
        onDone: (data) => {
          if (data.conversation_id) {
            setConversationId(data.conversation_id);
            setStoredConversationId(data.conversation_id);
          }

          const replyLower = (data.reply || "").toLowerCase();
          let approvalType: "normal" | "high_value" | null = null;
          if (sawPreview) {
            approvalType = previewHighValue ? "high_value" : "normal";
          } else if (
            replyLower.includes("high-value") ||
            replyLower.includes("above ₹2,000") ||
            replyLower.includes("2,000")
          ) {
            approvalType = "high_value";
          }

          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: data.reply || m.content,
                    isStreaming: false,
                    statusText: undefined,
                    pendingApprovalType: approvalType,
                  }
                : m,
            ),
          );
        },
        onError: (err) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: `Sorry, an error occurred: ${err}`,
                    isStreaming: false,
                    statusText: undefined,
                  }
                : m,
            ),
          );
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to contact Genie";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: msg,
                isStreaming: false,
                statusText: undefined,
              }
            : m,
        ),
      );
    } finally {
      setSending(false);
      if (sawCartOrOrderMutation) {
        onCartOrOrderChanged();
      }
      getGeniePreferences()
        .then(setPreferences)
        .catch(() => {});
    }
  };

  const toggleToolExpand = (key: string) => {
    setExpandedTools((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="genie-layout">
      <div className="genie-main card">
        <div className="genie-subbar">
          <div className="row-gap small muted">
            <MapPin size={15} className="accent-text" />
            <span>
              Delivering to{" "}
              <strong style={{ color: "var(--on-surface)" }}>
                {profile.delivery_address
                  ? `${profile.delivery_address}, ${profile.city || ""}`
                  : profile.city || "No city set"}
              </strong>
            </span>
          </div>

          <div className="row-gap">
            <button
              type="button"
              className={`toggle-chip ${showToolDetails ? "active" : ""}`}
              onClick={() => setShowToolDetails((v) => !v)}
            >
              <Terminal size={13} />
              Show tool details
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "0.35rem 0.75rem", fontSize: "12px" }}
              onClick={startNewConversation}
              disabled={sending}
            >
              <RefreshCw size={13} />
              New chat
            </button>
          </div>
        </div>

        <div className="chat-scroll" ref={scrollRef}>
          {messages.length === 0 ? (
            <div className="chat-welcome">
              <div className="welcome-icon">
                <Utensils size={24} />
              </div>
              <h2>What are you craving today?</h2>
              <p className="muted">
                I&apos;ll filter for{" "}
                <span className="capitalize">{profile.diet}</span> dishes
                {allergenSummary} under your ₹{profile.default_budget} budget.
              </p>
              <div className="starter-grid">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="starter-chip"
                    onClick={() => sendMessage(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className={`chat-bubble-row ${msg.role}`}>
                <div className="chat-avatar">
                  {msg.role === "user" ? <User size={16} /> : <Bot size={16} />}
                </div>
                <div className="chat-bubble">
                  {msg.statusText && (
                    <div className="stream-status">
                      <span className="pulse-dot" />
                      {msg.statusText}
                    </div>
                  )}

                  {showToolDetails && msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div className="tool-calls-list">
                      {msg.toolCalls.map((tc: ToolCallLog, idx: number) => {
                        const key = `${msg.id}-${idx}`;
                        const isOpen = !!expandedTools[key];
                        return (
                          <div key={key} className="tool-pill-wrap">
                            <button
                              type="button"
                              className={`tool-pill ${tc.is_error ? "error" : ""}`}
                              onClick={() => toggleToolExpand(key)}
                            >
                              <Terminal size={12} />
                              <span>{tc.name}</span>
                              {isOpen ? (
                                <ChevronDown size={12} />
                              ) : (
                                <ChevronRight size={12} />
                              )}
                            </button>
                            {isOpen && (
                              <pre className="tool-json">
                                {JSON.stringify(
                                  { arguments: tc.arguments, result: tc.result },
                                  null,
                                  2,
                                )}
                              </pre>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="chat-text">
                    {msg.content || (msg.isStreaming ? "" : "...")}
                    {msg.isStreaming && <span className="cursor-blink">▌</span>}
                  </div>

                  {!msg.isStreaming && msg.pendingApprovalType && (
                    <div
                      className={`approval-card ${
                        msg.pendingApprovalType === "high_value" ? "high-value" : ""
                      }`}
                    >
                      {msg.pendingApprovalType === "high_value" && (
                        <div className="row-gap small" style={{ color: "var(--on-primary-container)", fontWeight: 600 }}>
                          <ShieldAlert size={16} />
                          <span>
                            High-value order (&gt; ₹2,000) requires two-step confirmation
                          </span>
                        </div>
                      )}
                      <div className="approval-bar">
                        {msg.pendingApprovalType === "normal" ? (
                          <button
                            type="button"
                            className="btn-approve"
                            disabled={sending}
                            onClick={() => sendMessage("Yes, place the order")}
                          >
                            <CheckCircle2 size={15} />
                            Approve &amp; place order
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn-approve"
                              disabled={sending}
                              onClick={() => sendMessage("Yes, place the order")}
                            >
                              <CheckCircle2 size={15} />
                              1. Approve order
                            </button>
                            <button
                              type="button"
                              className="btn-approve-hv"
                              disabled={sending}
                              onClick={() =>
                                sendMessage("I approve this high value order")
                              }
                            >
                              <CheckCircle2 size={15} />
                              2. Confirm high-value (&gt; ₹2,000)
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="btn-reject"
                          disabled={sending}
                          onClick={() => sendMessage("No, cancel the order")}
                        >
                          <XCircle size={15} />
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <form
          className="chat-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie for restaurants, dishes, cart updates, or order status..."
            disabled={sending}
          />
          <button
            type="submit"
            className="btn-primary"
            disabled={sending || !input.trim()}
          >
            <Send size={16} />
            Send
          </button>
        </form>
      </div>

      <aside className="genie-sidebar card">
        <div className="row-between">
          <h3>Remembered preferences</h3>
          {preferences.length > 0 && (
            <button
              type="button"
              className="icon-btn danger"
              onClick={handleClearPreferences}
              title="Clear remembered preferences"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
        {preferences.length === 0 ? (
          <p className="muted small">
            Tell Genie things like “Remember I prefer spicy food” or “I don&apos;t eat
            mushrooms” to save preferences here.
          </p>
        ) : (
          <ul className="pref-list">
            {preferences.map((pref) => (
              <li key={pref}>{pref}</li>
            ))}
          </ul>
        )}

        <div className="sidebar-divider" />

        <h3>Safety guardrails</h3>
        <ul className="guardrail-list">
          <li>Profile diet &amp; allergens are always enforced.</li>
          <li>Orders require explicit approval before placement.</li>
          <li>Orders above ₹2,000 require two-step confirmation.</li>
          <li>Cart changes automatically invalidate old approvals.</li>
        </ul>
      </aside>
    </div>
  );
}
