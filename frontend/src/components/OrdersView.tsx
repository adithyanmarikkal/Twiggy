import { useCallback, useEffect, useState } from "react";
import { Check, FastForward, Package, RefreshCw } from "lucide-react";
import {
  getOrderDetails,
  listOrders,
  simulateNextOrderStatus,
} from "../api";
import type { Order, OrderStatus } from "../types";

const ORDER_STEPS: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export function OrdersView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listOrders();
      setOrders(data);
      if (data.length > 0) {
        const targetId = selectedOrder?.id && data.some((o) => o.id === selectedOrder.id)
          ? selectedOrder.id
          : data[0].id;
        const detail = await getOrderDetails(targetId);
        setSelectedOrder(detail);
      } else {
        setSelectedOrder(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }, [selectedOrder?.id]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleSelectOrder = async (orderId: string) => {
    setError(null);
    try {
      const detail = await getOrderDetails(orderId);
      setSelectedOrder(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load order details");
    }
  };

  const handleSimulateNext = async (orderId: string) => {
    setBusyId(orderId);
    setError(null);
    try {
      await simulateNextOrderStatus(orderId);
      const detail = await getOrderDetails(orderId);
      setSelectedOrder(detail);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: detail.status } : o)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="section-stack">
      <div className="row-between">
        <div>
          <h2>Your orders</h2>
          <p className="muted small">
            View placed orders, items, and live delivery status.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={loadOrders}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card empty-state">Loading orders...</div>
      ) : orders.length === 0 ? (
        <div className="card empty-state">
          <Package size={36} className="muted" />
          <p>You haven&apos;t placed any orders yet.</p>
          <p className="muted small">
            Ask Genie in Order Chat to find food and place an order.
          </p>
        </div>
      ) : (
        <div className="orders-layout">
          <div className="orders-list">
            {orders.map((order) => (
              <button
                key={order.id}
                type="button"
                className={`card order-summary-card ${
                  selectedOrder?.id === order.id ? "selected" : ""
                }`}
                onClick={() => handleSelectOrder(order.id)}
              >
                <div className="row-between">
                  <span className="mono" style={{ fontWeight: 600 }}>
                    #{order.id.slice(0, 8)}
                  </span>
                  <span className="badge">{order.status.replace(/_/g, " ")}</span>
                </div>
                <div className="row-between muted small">
                  <span>{new Date(order.placed_at).toLocaleString()}</span>
                  <strong className="price-strong" style={{ color: "var(--on-surface)" }}>
                    ₹{Number(order.total_amount).toFixed(0)}
                  </strong>
                </div>
              </button>
            ))}
          </div>

          {selectedOrder && (
            <div className="card order-detail-card">
              <div className="row-between">
                <div>
                  <h3>
                    Order{" "}
                    <span className="mono">#{selectedOrder.id.slice(0, 8)}</span>
                  </h3>
                  <p className="muted small">
                    Delivering to: {selectedOrder.delivery_address}
                  </p>
                </div>
                {selectedOrder.status !== "DELIVERED" && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busyId === selectedOrder.id}
                    onClick={() => handleSimulateNext(selectedOrder.id)}
                  >
                    <FastForward size={15} />
                    {busyId === selectedOrder.id ? "Updating..." : "Advance status"}
                  </button>
                )}
              </div>

              <div className="timeline">
                {ORDER_STEPS.map((step, idx) => {
                  const currentIdx = ORDER_STEPS.indexOf(selectedOrder.status);
                  const done = idx <= currentIdx;
                  return (
                    <div key={step} className={`timeline-step ${done ? "done" : ""}`}>
                      <div className="timeline-dot">
                        {done ? <Check size={12} /> : idx + 1}
                      </div>
                      <span>{step.replace(/_/g, " ")}</span>
                    </div>
                  );
                })}
              </div>

              {selectedOrder.items && selectedOrder.items.length > 0 && (
                <div className="order-items-table">
                  <h4>Items</h4>
                  {selectedOrder.items.map((item) => (
                    <div key={item.id} className="row-between small">
                      <span>
                        {item.quantity} × {item.dish_name}
                      </span>
                      <span>₹{Number(item.line_total).toFixed(2)}</span>
                    </div>
                  ))}
                  <div className="sidebar-divider" />
                  <div className="row-between">
                    <strong>Total paid</strong>
                    <strong>₹{Number(selectedOrder.total_amount).toFixed(2)}</strong>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
