import { useState } from "react";
import { Minus, Plus, ShoppingBag, Trash2, X, ShieldCheck } from "lucide-react";
import {
  placeOrder,
  previewOrder,
  removeCartItem,
  updateCartItem,
} from "../api";
import type { Cart, Order, OrderPreview } from "../types";

interface CartDrawerProps {
  open: boolean;
  cart: Cart | null;
  onClose: () => void;
  onCartUpdated: (cart: Cart) => void;
  onOrderPlaced: (order: Order) => void;
}

export function CartDrawer({
  open,
  cart,
  onClose,
  onCartUpdated,
  onOrderPlaced,
}: CartDrawerProps) {
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleQtyChange = async (itemId: string, nextQty: number) => {
    setError(null);
    setBusy(true);
    setPreview(null);
    try {
      const updated =
        nextQty <= 0
          ? await removeCartItem(itemId)
          : await updateCartItem(itemId, nextQty);
      onCartUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update cart");
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    setError(null);
    setBusy(true);
    setHighValueConfirmed(false);
    try {
      const res = await previewOrder();
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to preview order");
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setError(null);
    setBusy(true);
    try {
      const order = await placeOrder(
        preview.confirmation_id,
        preview.requires_additional_confirmation ? highValueConfirmed : false,
      );
      setPreview(null);
      setHighValueConfirmed(false);
      onOrderPlaced(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to place order");
    } finally {
      setBusy(false);
    }
  };

  const items = cart?.items ?? [];

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="row-gap">
            <ShoppingBag size={20} />
            <h2>Your Cart</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close cart">
            <X size={20} />
          </button>
        </div>

        <div className="drawer-body">
          {error && <div className="alert-error">{error}</div>}

          {items.length === 0 ? (
            <div className="empty-state">
              <ShoppingBag size={36} className="muted" />
              <p>Your cart is empty.</p>
              <p className="muted small">
                Add dishes from Restaurants or ask Genie to build your meal.
              </p>
            </div>
          ) : (
            <div className="cart-list">
              {items.map((item) => (
                <div key={item.id} className="cart-item">
                  <div className="cart-item-info">
                    <span className={`veg-dot ${item.veg_type === "veg" ? "veg" : "nonveg"}`} />
                    <div>
                      <div className="cart-item-name">{item.name}</div>
                      <div className="muted small">₹{Number(item.unit_price).toFixed(0)} each</div>
                    </div>
                  </div>
                  <div className="cart-item-actions">
                    <div className="qty-stepper">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQtyChange(item.id, item.quantity - 1)}
                        aria-label="Decrease quantity"
                      >
                        <Minus size={14} />
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQtyChange(item.id, item.quantity + 1)}
                        aria-label="Increase quantity"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <div className="price-strong">₹{Number(item.line_total).toFixed(0)}</div>
                    <button
                      type="button"
                      className="icon-btn danger"
                      disabled={busy}
                      onClick={() => handleQtyChange(item.id, 0)}
                      aria-label="Remove item"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {preview && (
            <div className="preview-box">
              <div className="row-between">
                <strong>Order Preview</strong>
                <span className="badge">{preview.restaurant_name}</span>
              </div>
              <p className="muted small">{preview.message}</p>
              <div className="row-between">
                <span>Total ({preview.item_count} items)</span>
                <strong>₹{Number(preview.subtotal).toFixed(2)}</strong>
              </div>
              {preview.requires_additional_confirmation && (
                <label className="checkbox-row warning-box">
                  <input
                    type="checkbox"
                    checked={highValueConfirmed}
                    onChange={(e) => setHighValueConfirmed(e.target.checked)}
                  />
                  <span>
                    I explicitly confirm placing this high-value order above ₹2,000.
                  </span>
                </label>
              )}
              <button
                type="button"
                className="btn-primary full-width"
                disabled={
                  busy ||
                  (preview.requires_additional_confirmation && !highValueConfirmed)
                }
                onClick={handlePlaceOrder}
              >
                <ShieldCheck size={16} />
                {busy ? "Placing Order..." : "Confirm & Place Order"}
              </button>
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="drawer-footer">
            <div className="row-between subtotal-row">
              <span>Subtotal</span>
              <strong>₹{Number(cart?.subtotal ?? 0).toFixed(2)}</strong>
            </div>
            {!preview && (
              <button
                type="button"
                className="btn-primary full-width"
                disabled={busy}
                onClick={handlePreview}
              >
                {busy ? "Preparing Preview..." : "Preview Order"}
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
