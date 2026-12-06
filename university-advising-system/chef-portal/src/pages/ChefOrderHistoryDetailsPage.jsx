import React, { useCallback, useEffect, useState } from 'react';
import { chefOrderService } from '../services/chefApi';

const TABS = [
  ['details', 'Order details'],
  ['items', 'Items'],
  ['history', 'Status history'],
];

const STATUS_LABELS = {
  PLACED: 'Placed',
  RECEIVED: 'Received',
  PREPARING: 'Preparing',
  READY_FOR_PICKUP: 'Ready for pickup',
  OUT_FOR_DELIVERY: 'Out for delivery',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
};

const statusLabel = (s) => STATUS_LABELS[String(s || '').toUpperCase()] || String(s || '');

const statusTone = (s) => {
  const u = String(s || '').toUpperCase();
  if (u === 'COMPLETED') return 'is-active';
  if (u === 'REJECTED' || u === 'CANCELLED') return 'is-danger';
  if (u === 'READY_FOR_PICKUP' || u === 'OUT_FOR_DELIVERY') return 'is-active';
  return 'is-pending';
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const formatCurrency = (n) => `EGP ${Number(n || 0).toFixed(2)}`;

const paymentLabel = (order) => {
  if (order.paymentMethod === 'CASH') return 'Cash';
  if (order.paymentMethod === 'STRIPE') {
    return order.cardLast4 ? `Card · •••• ${order.cardLast4}` : 'Card (Stripe)';
  }
  if (order.paymentMethod === 'GATEWAY') {
    return order.cardLast4 ? `Card · •••• ${order.cardLast4}` : 'Card (sandbox)';
  }
  return order.paymentMethod || '—';
};

export default function ChefOrderHistoryDetailsPage({ orderId, onBack }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('details');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // The chef-facing endpoint returns only the chef's own outlet's orders,
      // so this doubles as the ownership guard. Any orderId outside that range
      // comes back as "not found".
      const res = await chefOrderService.getIncomingOrders({ history: true, limit: 100 });
      const body = res?.data?.data ?? res?.data ?? {};
      const items = Array.isArray(body.items) ? body.items : [];
      const match = items.find((o) => String(o._id) === String(orderId));
      if (!match) {
        setError('Order not found for your outlet.');
        return;
      }
      setOrder(match);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load this order.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="chef-page">
        <p className="chef-order-empty">Loading order…</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="chef-page">
        <div className="app-message app-message--error" role="alert">
          <span>{error || 'Order not found.'}</span>
        </div>
        <button type="button" className="btn btn--secondary" onClick={onBack}>
          Back to Order History
        </button>
      </div>
    );
  }

  return (
    <div className="chef-page">
      <button type="button" className="btn btn--secondary" onClick={onBack}>
        ← Back to Order History
      </button>

      <section className="chef-card">
        <div className="chef-card__head">
          <div>
            <h2 className="chef-card__title">{order.orderNumber || order._id}</h2>
            <p className="chef-card__sub">
              {formatDateTime(order.createdAt)} · {order.customer?.fullName || '—'}
            </p>
          </div>
          <span className={`chef-status ${statusTone(order.status)}`}>
            <span className="chef-status__dot" aria-hidden="true" />
            {statusLabel(order.status)}
          </span>
        </div>

        <div className="chef-chips chef-order-filters">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`chip${tab === key ? ' is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'details' && (
          <dl className="acct-grid" style={{ marginTop: 16 }}>
            <div>
              <dt className="acct-label">Order number</dt>
              <dd className="acct-value">{order.orderNumber || '—'}</dd>
            </div>
            <div>
              <dt className="acct-label">Placed at</dt>
              <dd className="acct-value">{formatDateTime(order.createdAt)}</dd>
            </div>
            <div>
              <dt className="acct-label">Customer</dt>
              <dd className="acct-value">{order.customer?.fullName || '—'}</dd>
            </div>
            <div>
              <dt className="acct-label">Fulfillment</dt>
              <dd className="acct-value">
                {order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}
              </dd>
            </div>
            <div>
              <dt className="acct-label">
                {order.fulfillmentType === 'DELIVERY' ? 'Deliver to' : 'Pickup at'}
              </dt>
              <dd className="acct-value">{order.deliveryLocation || '—'}</dd>
            </div>
            <div>
              <dt className="acct-label">Payment method</dt>
              <dd className="acct-value">{paymentLabel(order)}</dd>
            </div>
            <div>
              <dt className="acct-label">Payment status</dt>
              <dd className="acct-value">{order.paymentStatus || '—'}</dd>
            </div>
            <div>
              <dt className="acct-label">Total</dt>
              <dd className="acct-value">{formatCurrency(order.totalAmount)}</dd>
            </div>
            {order.estimatedMinutes != null && (
              <div>
                <dt className="acct-label">Estimated ready</dt>
                <dd className="acct-value">{order.estimatedMinutes} minutes</dd>
              </div>
            )}
            {order.cancellationReason && (
              <div style={{ gridColumn: '1 / -1' }}>
                <dt className="acct-label">Cancellation reason</dt>
                <dd className="acct-value">{order.cancellationReason}</dd>
              </div>
            )}
            {order.specialInstructions && (
              <div style={{ gridColumn: '1 / -1' }}>
                <dt className="acct-label">Special instructions</dt>
                <dd className="acct-value">{order.specialInstructions}</dd>
              </div>
            )}
          </dl>
        )}

        {tab === 'items' && (
          <>
            {(order.items || []).length === 0 ? (
              <p className="chef-order-empty">No items recorded.</p>
            ) : (
              <ul className="chef-order-card__items" style={{ marginTop: 16 }}>
                {order.items.map((item, i) => (
                  <li key={i} className="chef-order-card__item">
                    <span className="chef-order-card__qty">{item.quantity}×</span>
                    <span className="chef-order-card__name">{item.name}</span>
                    <span className="chef-order-card__price">
                      {formatCurrency(item.subtotal || item.price * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="chef-order-card__total" style={{ marginTop: 16 }}>
              <span>Total</span>
              <strong>{formatCurrency(order.totalAmount)}</strong>
            </div>
          </>
        )}

        {tab === 'history' && (
          <>
            {(order.statusHistory || []).length === 0 ? (
              <p className="chef-order-empty">No status changes recorded.</p>
            ) : (
              <ul className="chef-history-timeline" style={{ marginTop: 16 }}>
                {order.statusHistory.map((entry, i) => (
                  <li key={i}>
                    <span className="chef-history-timeline__status">{statusLabel(entry.status)}</span>
                    <span className="chef-history-timeline__note">{entry.note || '—'}</span>
                    <span className="chef-history-timeline__date">
                      {formatDateTime(entry.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}