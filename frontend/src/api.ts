import type {
  Cart,
  DietType,
  Order,
  OrderTracking,
  ToolCallLog,
  UserProfile,
} from "./types";

const TOKEN_KEY = "twiggy_token";
const CONV_KEY = "twiggy_genie_conversation_id";
const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
const GENIE_API_BASE_URL = (
  import.meta.env.VITE_GENIE_API_URL ?? ""
).replace(/\/+$/, "");

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getStoredConversationId(): string | null {
  return localStorage.getItem(CONV_KEY);
}

export function setStoredConversationId(convId: string | null): void {
  if (convId) {
    localStorage.setItem(CONV_KEY, convId);
  } else {
    localStorage.removeItem(CONV_KEY);
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (typeof errBody?.detail === "string") {
        message = errBody.detail;
      } else if (Array.isArray(errBody?.detail)) {
        message = errBody.detail.map((d: { msg?: string }) => d.msg).join(", ");
      }
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// Auth & Profile (Stitch: Login / Sign Up + Profile)
export async function login(email: string, password: string): Promise<string> {
  const res = await apiFetch<{ access_token: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setStoredToken(res.access_token);
  return res.access_token;
}

export async function register(payload: {
  email: string;
  password: string;
  full_name: string;
  city?: string;
  delivery_address?: string;
  diet: DietType;
  allergens: string[];
  default_budget: number;
}): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getMe(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/auth/me");
}

export async function updateProfile(
  payload: Partial<{
    full_name: string;
    city: string;
    delivery_address: string;
    diet: DietType;
    allergens: string[];
    default_budget: number;
  }>,
): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/auth/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

// Cart (Stitch: Genie Chat right-hand Cart sidebar)
export async function getCart(): Promise<Cart> {
  return apiFetch<Cart>("/api/cart");
}

export async function updateCartItem(
  itemId: string,
  quantity: number,
): Promise<Cart> {
  return apiFetch<Cart>(`/api/cart/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity }),
  });
}

export async function removeCartItem(itemId: string): Promise<Cart> {
  return apiFetch<Cart>(`/api/cart/items/${itemId}`, {
    method: "DELETE",
  });
}

// Orders & Tracking
export async function listOrders(): Promise<Order[]> {
  return apiFetch<Order[]>("/api/orders");
}

export async function getOrderDetails(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/api/orders/${orderId}`);
}

export async function trackOrder(orderId: string): Promise<OrderTracking> {
  return apiFetch<OrderTracking>(`/api/orders/${orderId}/track`);
}

export async function simulateNextOrderStatus(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/api/orders/${orderId}/simulate-next`, {
    method: "POST",
  });
}

// Genie Streaming Chat (Stitch: Genie Chat)
export interface StreamHandlers {
  onStatus?: (data: { status: string; message?: string; conversation_id?: string }) => void;
  onToolCall?: (call: ToolCallLog) => void;
  onToolResult?: (result: { call_id?: string; name: string; result: unknown; is_error?: boolean }) => void;
  onDelta?: (text: string) => void;
  onDone?: (data: { conversation_id: string; reply: string; tool_calls: ToolCallLog[]; interaction_id: string }) => void;
  onError?: (error: string) => void;
}

export async function streamGenieChat(
  message: string,
  conversationId: string | null,
  handlers: StreamHandlers,
): Promise<void> {
  const token = getStoredToken();
  const response = await fetch(`${GENIE_API_BASE_URL}/api/genie/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      message,
      conversation_id: conversationId,
    }),
  });

  if (!response.ok || !response.body) {
    let errMsg = `Genie stream failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.detail) errMsg = body.detail;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }

    if (eventName === "status") {
      handlers.onStatus?.(parsed as { status: string; message?: string; conversation_id?: string });
    } else if (eventName === "tool_call") {
      handlers.onToolCall?.(parsed as unknown as ToolCallLog);
    } else if (eventName === "tool_result") {
      handlers.onToolResult?.(
        parsed as { call_id?: string; name: string; result: unknown; is_error?: boolean },
      );
    } else if (eventName === "delta") {
      handlers.onDelta?.(String(parsed.text ?? ""));
    } else if (eventName === "done") {
      handlers.onDone?.(
        parsed as {
          conversation_id: string;
          reply: string;
          tool_calls: ToolCallLog[];
          interaction_id: string;
        },
      );
    } else if (eventName === "error") {
      handlers.onError?.(String(parsed.error ?? "Unknown streaming error"));
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      if (part.trim()) processBlock(part);
    }
  }

  if (buffer.trim()) {
    processBlock(buffer);
  }
}
