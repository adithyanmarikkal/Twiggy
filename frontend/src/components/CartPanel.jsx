import { useState } from "react";
import { placeOrder, previewOrder } from "../api";

export default function CartPanel({
  cart,
  loading,
  error,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOrderPlaced,
  onClose,
}) {
  const items = cart?.items ?? [];
  const [preview, setPreview] = useState(null);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState("");

  async function handlePreview() {
    setOrderError("");
    setOrderBusy(true);
    try {
      const data = await previewOrder();
      setPreview(data);
      setHighValueConfirmed(false);
    } catch (err) {
      setOrderError(err.message);
    } finally {
      setOrderBusy(false);
    }
  }

  async function handlePlaceOrder() {
    if (!preview) return;
    setOrderError("");
    setOrderBusy(true);
    try {
      const created = await placeOrder(
        preview.confirmation_id,
        highValueConfirmed
      );
      setPreview(null);
      setHighValueConfirmed(false);
      await onOrderPlaced(created);
    } catch (err) {
      setOrderError(err.message);
    } finally {
      setOrderBusy(false);
    }
  }

  const busy = loading || orderBusy;

  return (
    <div className="panel">
      <div className="row-between">
        <h2>Cart ({cart?.item_count ?? 0})</h2>
        <div className="row">
          {items.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPreview(null);
                onClearCart();
              }}
            >
              Clear Cart
            </button>
          )}
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {orderError && <p className="error">{orderError}</p>}

      {items.length === 0 ? (
        <p className="muted">Your cart is empty.</p>
      ) : (
        <div className="stack">
          <table>
            <thead>
              <tr>
                <th>Dish</th>
                <th>Type</th>
                <th>Unit Price</th>
                <th>Quantity</th>
                <th>Total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{item.veg_type}</td>
                  <td>{item.unit_price}</td>
                  <td>
                    <div className="row">
                      <button
                        type="button"
                        disabled={busy || item.quantity <= 1}
                        onClick={() => {
                          setPreview(null);
                          onUpdateQuantity(item.id, item.quantity - 1);
                        }}
                      >
                        -
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        disabled={busy || item.quantity >= 99}
                        onClick={() => {
                          setPreview(null);
                          onUpdateQuantity(item.id, item.quantity + 1);
                        }}
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td>{item.line_total}</td>
                  <td>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setPreview(null);
                        onRemoveItem(item.id);
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="row-between">
            <strong>Subtotal: {cart.subtotal}</strong>
            <button type="button" disabled={busy} onClick={handlePreview}>
              {orderBusy && !preview ? "Previewing..." : "Preview Order"}
            </button>
          </div>

          {preview && (
            <div className="card">
              <div className="row-between">
                <strong>Order Preview — {preview.restaurant_name}</strong>
                <span className="muted">
                  Expires: {new Date(preview.expires_at).toLocaleTimeString()}
                </span>
              </div>
              <p>{preview.message}</p>
              <div className="muted">
                Items: {preview.item_count} · Subtotal: {preview.subtotal}
              </div>

              {preview.requires_additional_confirmation && (
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={highValueConfirmed}
                    onChange={(e) => setHighValueConfirmed(e.target.checked)}
                  />
                  Confirm high-value order (&gt; ₹2,000)
                </label>
              )}

              <div className="row">
                <button
                  type="button"
                  disabled={
                    busy ||
                    (preview.requires_additional_confirmation &&
                      !highValueConfirmed)
                  }
                  onClick={handlePlaceOrder}
                >
                  {orderBusy ? "Placing..." : "Place Order"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPreview(null)}
                >
                  Cancel Preview
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
