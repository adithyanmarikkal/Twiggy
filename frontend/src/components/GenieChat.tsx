import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShoppingBag,
  Terminal,
  Trash2,
  User,
  Utensils,
  XCircle,
} from "lucide-react";
import {
  getStoredConversationId,
  removeCartItem,
  setStoredConversationId,
  streamGenieChat,
  trackOrder,
  updateCartItem,
} from "../api";
import type {
  Cart,
  ChatMessage,
  OrderPreview,
  OrderStatus,
  OrderTracking,
  ToolCallLog,
  UserProfile,
} from "../types";

interface GenieChatProps {
  profile: UserProfile;
  cart: Cart | null;
  onCartUpdated: (cart: Cart) => void;
  onRefreshCart: () => void;
}

const ORDER_STEPS: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

function extractToolPayload(rawResult: unknown): Record<string, unknown> | null {
  const raw = rawResult as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return null;
  const sc = (raw.structuredContent as Record<string, unknown> | undefined)?.data;
  if (sc && typeof sc === "object") return sc as Record<string, unknown>;
  return raw;
}

export function GenieChat({
  profile,
  cart,
  onCartUpdated,
  onRefreshCart,
}: GenieChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [showToolDetails, setShowToolDetails] = useState(true);
  const [conversationId, setConversationId] = useState<string | null>(() =>
    getStoredConversationId(),
  );
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);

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

  const handleQtyChange = async (itemId: string, nextQty: number) => {
    setCartBusy(true);
    try {
      const updated =
        nextQty <= 0
          ? await removeCartItem(itemId)
          : await updateCartItem(itemId, nextQty);
      onCartUpdated(updated);
    } catch {
      onRefreshCart();
    } finally {
      setCartBusy(false);
    }
  };

  const handleRefreshTracking = async (msgId: string, orderId: string) => {
    try {
      const updated = await trackOrder(orderId);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, tracking: updated } : m)),
      );
    } catch {
      // ignore
    }
  };

  const starterPrompts = [
    `Something spicy under ₹${profile.default_budget || 300} in 30 minutes`,
    `Top-rated ${profile.diet} restaurants near me`,
    "Crispy masala dosa and filter coffee under ₹250",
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
      preview: null,
      pendingApprovalType: null,
      tracking: null,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setSending(true);

    let activeConvId = conversationId;
    let previewData: OrderPreview | null = null;
    let trackingData: OrderTracking | null = null;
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
          if (
            call.name === "add_to_cart" ||
            call.name === "update_cart_item" ||
            call.name === "remove_from_cart" ||
            call.name === "clear_cart" ||
            call.name === "place_order"
          ) {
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
          const payload = extractToolPayload(res.result);

          if (res.name === "preview_order" && !res.is_error && payload?.confirmation_id) {
            previewData = payload as unknown as OrderPreview;
          }

          if (res.name === "track_order" && !res.is_error && payload?.order_id) {
            trackingData = payload as unknown as OrderTracking;
          }

          if (res.name === "place_order" && !res.is_error && payload?.id) {
            trackingData = {
              order_id: String(payload.id),
              status: (payload.status as OrderStatus) || "PLACED",
              placed_at: String(payload.placed_at || new Date().toISOString()),
              updated_at: String(payload.updated_at || new Date().toISOString()),
              delivered_at: payload.delivered_at ? String(payload.delivered_at) : null,
              is_delivered: payload.status === "DELIVERED",
            };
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
          if (previewData) {
            const isHigh =
              Boolean(previewData.requires_additional_confirmation) ||
              Number(previewData.subtotal ?? 0) > 2000;
            approvalType = isHigh ? "high_value" : "normal";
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
                    preview: previewData,
                    pendingApprovalType: approvalType,
                    tracking: trackingData,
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
        onRefreshCart();
      }
    }
  };

  const toggleToolExpand = (key: string) => {
    setExpandedTools((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const cartItems = cart?.items ?? [];
  const subtotal = Number(cart?.subtotal ?? 0);
  const budget = Number(profile.default_budget ?? 0);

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

                  {/* Stitch: Order Preview Card + High-Value Order Warning */}
                  {!msg.isStreaming && msg.preview && (
                    <div className="preview-box">
                      <div className="row-between">
                        <strong>Order preview</strong>
                        <span className="badge">{msg.preview.restaurant_name}</span>
                      </div>
                      {msg.preview.items?.map((item) => (
                        <div key={item.dish_id} className="row-between small">
                          <span>
                            {item.quantity} × {item.dish_name}
                          </span>
                          <span>₹{Number(item.line_total).toFixed(0)}</span>
                        </div>
                      ))}
                      <div className="sidebar-divider" />
                      <div className="row-between">
                        <span>Total ({msg.preview.item_count} items)</span>
                        <strong>₹{Number(msg.preview.subtotal).toFixed(2)}</strong>
                      </div>
                    </div>
                  )}

                  {!msg.isStreaming && msg.pendingApprovalType && (
                    <div
                      className={`approval-card ${
                        msg.pendingApprovalType === "high_value" ? "high-value" : ""
                      }`}
                    >
                      {msg.pendingApprovalType === "high_value" && (
                        <div
                          className="row-gap small"
                          style={{
                            color: "var(--on-primary-container)",
                            fontWeight: 600,
                          }}
                        >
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

                  {/* Stitch: Order Tracking Stepper Card */}
                  {!msg.isStreaming && msg.tracking && (
                    <div className="preview-box">
                      <div className="row-between">
                        <div>
                          <strong>Order tracking</strong>
                          <div className="mono muted">
                            #{msg.tracking.order_id.slice(0, 8)}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "0.3rem 0.65rem", fontSize: "12px" }}
                          onClick={() =>
                            handleRefreshTracking(msg.id, msg.tracking!.order_id)
                          }
                        >
                          <RefreshCw size={12} />
                          Refresh
                        </button>
                      </div>
                      <div className="timeline">
                        {ORDER_STEPS.map((step, idx) => {
                          const currentIdx = ORDER_STEPS.indexOf(msg.tracking!.status);
                          const done = idx <= currentIdx;
                          return (
                            <div
                              key={step}
                              className={`timeline-step ${done ? "done" : ""}`}
                            >
                              <div className="timeline-dot">
                                {done ? <Check size={11} /> : idx + 1}
                              </div>
                              <span>{step.replace(/_/g, " ")}</span>
                            </div>
                          );
                        })}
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
            placeholder="Message Genie"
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

      {/* Stitch: Right-hand Live Cart Panel */}
      <aside className="genie-sidebar card">
        <div className="row-between">
          <div className="row-gap">
            <ShoppingBag size={18} className="accent-text" />
            <h3>Your cart</h3>
          </div>
          {cartItems.length > 0 && (
            <span className="badge">{cart?.item_count ?? 0} items</span>
          )}
        </div>

        {cartItems.length === 0 ? (
          <p className="muted small">
            Your cart is empty. Ask Genie to find dishes and add them here.
          </p>
        ) : (
          <>
            <div className="cart-list">
              {cartItems.map((item) => (
                <div key={item.id} className="cart-item">
                  <div className="cart-item-info">
                    <span
                      className={`veg-dot ${item.veg_type === "veg" ? "veg" : "nonveg"}`}
                    />
                    <div>
                      <div className="cart-item-name">{item.name}</div>
                      <div className="muted small">
                        ₹{Number(item.unit_price).toFixed(0)} each
                      </div>
                    </div>
                  </div>
                  <div className="cart-item-actions">
                    <div className="qty-stepper">
                      <button
                        type="button"
                        disabled={cartBusy}
                        onClick={() => handleQtyChange(item.id, item.quantity - 1)}
                        aria-label="Decrease quantity"
                      >
                        <Minus size={13} />
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        disabled={cartBusy}
                        onClick={() => handleQtyChange(item.id, item.quantity + 1)}
                        aria-label="Increase quantity"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <div className="price-strong">
                      ₹{Number(item.line_total).toFixed(0)}
                    </div>
                    <button
                      type="button"
                      className="icon-btn danger"
                      disabled={cartBusy}
                      onClick={() => handleQtyChange(item.id, 0)}
                      aria-label="Remove item"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="sidebar-divider" />

            <div className="row-between small">
              <span className="muted">Subtotal</span>
              <strong>₹{subtotal.toFixed(0)}</strong>
            </div>
            <div className="row-between small">
              <span className="muted">Default budget</span>
              <span>
                ₹{subtotal.toFixed(0)} / ₹{budget.toFixed(0)}
              </span>
            </div>

            <button
              type="button"
              className="btn-primary full-width"
              disabled={sending || cartBusy}
              onClick={() => sendMessage("Preview my order")}
            >
              Preview order
            </button>
          </>
        )}
      </aside>
    </div>
  );
}
