import type {
  Cart,
  DietType,
  Dish,
  Order,
  OrderPreview,
  Restaurant,
  ToolCallLog,
  UserProfile,
} from "./types";

const TOKEN_KEY = "twiggy_token";
const CONV_KEY = "twiggy_genie_conversation_id";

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

  const response = await fetch(path, {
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
      // ignore json parse error
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// Auth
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

// Restaurants
export async function searchRestaurants(params: {
  city?: string;
  cuisine?: string;
  min_rating?: number;
  max_price_band?: number;
  is_open?: boolean;
  veg_only?: boolean;
}): Promise<Restaurant[]> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "" && v !== null) {
      qs.set(k, String(v));
    }
  });
  const query = qs.toString();
  return apiFetch<Restaurant[]>(`/api/restaurants${query ? `?${query}` : ""}`);
}

export async function getRestaurantMenu(restaurantId: string): Promise<Dish[]> {
  return apiFetch<Dish[]>(`/api/restaurants/${restaurantId}/menu`);
}

// Cart
export async function getCart(): Promise<Cart> {
  return apiFetch<Cart>("/api/cart");
}

export async function addToCart(dish_id: string, quantity = 1): Promise<Cart> {
  return apiFetch<Cart>("/api/cart/items", {
    method: "POST",
    body: JSON.stringify({ dish_id, quantity }),
  });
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

// Orders
export async function previewOrder(): Promise<OrderPreview> {
  return apiFetch<OrderPreview>("/api/orders/preview", { method: "POST" });
}

export async function placeOrder(
  confirmation_id: string,
  high_value_confirmed: boolean,
): Promise<Order> {
  return apiFetch<Order>("/api/orders", {
    method: "POST",
    body: JSON.stringify({ confirmation_id, high_value_confirmed }),
  });
}

export async function listOrders(): Promise<Order[]> {
  return apiFetch<Order[]>("/api/orders");
}

export async function getOrderDetails(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/api/orders/${orderId}`);
}

export async function simulateNextOrderStatus(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/api/orders/${orderId}/simulate-next`, {
    method: "POST",
  });
}

// Genie Preferences
export async function getGeniePreferences(): Promise<string[]> {
  const res = await apiFetch<{ preferences: string[] }>("/api/genie/preferences");
  return res.preferences;
}

export async function clearGeniePreferences(): Promise<void> {
  await apiFetch("/api/genie/preferences", { method: "DELETE" });
}

// Genie Streaming Chat (SSE over fetch)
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
  const response = await fetch("/api/genie/chat/stream", {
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
