const TOKEN_KEY = "twiggy_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(path, { ...options, headers });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data.detail)) {
        message = data.detail
          .map((err) => `${err.loc?.slice(-1)[0] ?? "field"}: ${err.msg}`)
          .join(", ");
      }
    } catch {
      // ignore non-JSON error body
    }
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }

  return res.json();
}

export function register(payload) {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function login(email, password) {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function getMe() {
  return request("/api/auth/me");
}

export function updateMe(payload) {
  return request("/api/auth/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function listRestaurants(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return request(`/api/restaurants${qs ? `?${qs}` : ""}`);
}

export function getRestaurantMenu(restaurantId) {
  return request(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu`);
}

export function getCart() {
  return request("/api/cart");
}

export function addCartItem(dishId, quantity = 1) {
  return request("/api/cart/items", {
    method: "POST",
    body: JSON.stringify({ dish_id: dishId, quantity }),
  });
}

export function updateCartItem(itemId, quantity) {
  return request(`/api/cart/items/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity }),
  });
}

export function removeCartItem(itemId) {
  return request(`/api/cart/items/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
  });
}

export function clearCart() {
  return request("/api/cart", {
    method: "DELETE",
  });
}

export function previewOrder() {
  return request("/api/orders/preview", {
    method: "POST",
  });
}

export function placeOrder(confirmationId, highValueConfirmed = false) {
  return request("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      confirmation_id: confirmationId,
      high_value_confirmed: highValueConfirmed,
    }),
  });
}

export function listOrders() {
  return request("/api/orders");
}

export function getOrderDetails(orderId) {
  return request(`/api/orders/${encodeURIComponent(orderId)}`);
}

export function trackOrder(orderId) {
  return request(`/api/orders/${encodeURIComponent(orderId)}/track`);
}

export function simulateNextOrderStatus(orderId) {
  return request(`/api/orders/${encodeURIComponent(orderId)}/simulate-next`, {
    method: "POST",
  });
}
