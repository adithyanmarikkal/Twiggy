import { useCallback, useEffect, useState } from "react";
import {
  getOrderDetails,
  listOrders,
  simulateNextOrderStatus,
  trackOrder,
} from "../api";

export default function OrdersPanel({ initialOrder = null, onClose }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(initialOrder);
  const [tracking, setTracking] = useState(null);
  const [busyOrderId, setBusyOrderId] = useState(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listOrders();
      setOrders(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (initialOrder) {
      setSelectedOrder(initialOrder);
      setTracking(null);
    }
  }, [initialOrder]);

  async function handleViewDetails(orderId) {
    setError("");
    setBusyOrderId(orderId);
    try {
      const detail = await getOrderDetails(orderId);
      setSelectedOrder(detail);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleTrack(orderId) {
    setError("");
    setBusyOrderId(orderId);
    try {
      const data = await trackOrder(orderId);
      setTracking(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleSimulateNext(orderId) {
    setError("");
    setBusyOrderId(orderId);
    try {
      const updated = await simulateNextOrderStatus(orderId);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? updated : o))
      );
      if (selectedOrder?.id === orderId) {
        setSelectedOrder((prev) => (prev ? { ...prev, ...updated } : prev));
      }
      if (tracking?.order_id === orderId) {
        setTracking({
          order_id: updated.id,
          status: updated.status,
          placed_at: updated.placed_at,
          updated_at: updated.updated_at,
          delivered_at: updated.delivered_at,
          is_delivered: updated.status === "DELIVERED",
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <div className="panel stack">
      <div className="row-between">
        <h2>Orders</h2>
        <div className="row">
          <button type="button" disabled={loading} onClick={loadOrders}>
            Refresh
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p>Loading orders...</p>}

      {!loading && orders.length === 0 && (
        <p className="muted">No orders yet.</p>
      )}

      {!loading && orders.length > 0 && (
        <ul className="list">
          {orders.map((order) => (
            <li key={order.id} className="card">
              <div className="row-between">
                <strong>
                  Order {order.id.slice(0, 8)} — {order.status}
                </strong>
                <strong>Total: {order.total_amount}</strong>
              </div>
              <div className="muted">
                Restaurant: {order.restaurant_id} · Placed:{" "}
                {new Date(order.placed_at).toLocaleString()}
              </div>
              <div className="muted">Address: {order.delivery_address}</div>
              <div className="row">
                <button
                  type="button"
                  disabled={busyOrderId === order.id}
                  onClick={() => handleViewDetails(order.id)}
                >
                  Details
                </button>
                <button
                  type="button"
                  disabled={busyOrderId === order.id}
                  onClick={() => handleTrack(order.id)}
                >
                  Track
                </button>
                <button
                  type="button"
                  disabled={
                    busyOrderId === order.id || order.status === "DELIVERED"
                  }
                  onClick={() => handleSimulateNext(order.id)}
                >
                  Simulate Next Status
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {tracking && (
        <div className="card">
          <div className="row-between">
            <strong>Tracking ({tracking.order_id.slice(0, 8)})</strong>
            <button type="button" onClick={() => setTracking(null)}>
              Close
            </button>
          </div>
          <div>
            Status: <strong>{tracking.status}</strong> (
            {tracking.is_delivered ? "Delivered" : "In Progress"})
          </div>
          <div className="muted">
            Placed: {new Date(tracking.placed_at).toLocaleString()} · Updated:{" "}
            {new Date(tracking.updated_at).toLocaleString()}
            {tracking.delivered_at &&
              ` · Delivered: ${new Date(tracking.delivered_at).toLocaleString()}`}
          </div>
        </div>
      )}

      {selectedOrder && (
        <div className="card">
          <div className="row-between">
            <strong>
              Order Details ({selectedOrder.id.slice(0, 8)}) —{" "}
              {selectedOrder.status}
            </strong>
            <button type="button" onClick={() => setSelectedOrder(null)}>
              Close
            </button>
          </div>
          <div className="muted">
            Address: {selectedOrder.delivery_address} · Total:{" "}
            {selectedOrder.total_amount}
          </div>
          <table>
            <thead>
              <tr>
                <th>Dish</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Line Total</th>
              </tr>
            </thead>
            <tbody>
              {selectedOrder.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.dish_name}</td>
                  <td>{item.quantity}</td>
                  <td>{item.unit_price}</td>
                  <td>{item.line_total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
