import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { chefOrderService } from '../services/chefApi';
import ConfirmDialog from '../components/common/ConfirmDialog';

const PAGE_SIZE = 50;

const FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'PLACED', label: 'Placed' },
  { key: 'RECEIVED', label: 'Received' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY_FOR_PICKUP', label: 'Ready for pickup' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
];

// Mirrors services/foodOrderService.js CHEF_TRANSITIONS. The UI uses this to pick
// which buttons to show — the server enforces the same rules.
const NEXT_STATES = {
  PLACED: ['RECEIVED', 'REJECTED'],
  RECEIVED: ['PREPARING', 'REJECTED'],
  PREPARING: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'REJECTED'],
  READY_FOR_PICKUP: ['COMPLETED'],
  OUT_FOR_DELIVERY: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
};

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

const formatTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
};

const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

// The action buttons an order allows, filtered by fulfillment type.
function availableActions(order) {
  const allowed = NEXT_STATES[String(order.status || '').toUpperCase()] || [];
  return allowed.filter((next) => {
    if (next === 'READY_FOR_PICKUP') return order.fulfillmentType === 'PICKUP';
    if (next === 'OUT_FOR_DELIVERY') return order.fulfillmentType === 'DELIVERY';
    return true;
  });
}

// Returns the single "forward" (non-reject) transition button for an order,
// or null if there isn't one.
function renderForwardButton(order, actions, busy) {
  if (actions.includes('RECEIVED')) {
    return (
      <button
        type="button"
        className="btn btn--primary"
        disabled={busy}
        onClick={() => order.__onReceive && order.__onReceive(order)}
      >
        Accept
      </button>
    );
  }
  if (actions.includes('PREPARING')) {
    return (
      <button
        type="button"
        className="btn btn--primary"
        disabled={busy}
        onClick={() => order.__onTransition && order.__onTransition(order._id, 'PREPARING')}
      >
        Start preparing
      </button>
    );
  }
  if (actions.includes('READY_FOR_PICKUP')) {
    return (
      <button
        type="button"
        className="btn btn--primary"
        disabled={busy}
        onClick={() => order.__onTransition && order.__onTransition(order._id, 'READY_FOR_PICKUP')}
      >
        Ready for pickup
      </button>
    );
  }
  if (actions.includes('OUT_FOR_DELIVERY')) {
    return (
      <button
        type="button"
        className="btn btn--primary"
        disabled={busy}
        onClick={() => order.__onTransition && order.__onTransition(order._id, 'OUT_FOR_DELIVERY')}
      >
        Out for delivery
      </button>
    );
  }
  if (actions.includes('COMPLETED')) {
    return (
      <button
        type="button"
        className="btn btn--primary"
        disabled={busy}
        onClick={() => order.__onTransition && order.__onTransition(order._id, 'COMPLETED')}
      >
        Complete
      </button>
    );
  }
  return null;
}

export default function ChefOrdersPage({ outlet, liveOrders = [], socketStatus }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');

  const [receiving, setReceiving] = useState(null);
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [receiveBusy, setReceiveBusy] = useState(false);

  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectBusy, setRejectBusy] = useState(false);

  const [busyOrderId, setBusyOrderId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await chefOrderService.getIncomingOrders({ limit: PAGE_SIZE });
      const body = res?.data?.data ?? res?.data ?? {};
      setOrders(Array.isArray(body.items) ? body.items : []);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load incoming orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Merge Socket.IO events into the fetched list (server is the source of truth).
  const mergedOrders = useMemo(() => {
    const byId = new Map();
    for (const order of orders) {
      byId.set(String(order._id), { ...order, __live: false });
    }
    for (const live of liveOrders) {
      const id = String(live.orderId || '');
      if (!id) continue;
      if (!byId.has(id)) {
        byId.set(id, {
          _id: id,
          orderNumber: live.orderNumber,
          fulfillmentType: live.fulfillmentType,
          totalAmount: live.totalAmount,
          status: 'PLACED',
          createdAt: new Date().toISOString(),
          receivedAt: live.receivedAt,
          outlet,
          __live: true,
        });
      }
    }
    return [...byId.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [orders, liveOrders, outlet]);

  const visibleOrders = useMemo(() => {
    if (filter === 'ALL') return mergedOrders;
    return mergedOrders.filter((o) => String(o.status || '').toUpperCase() === filter);
  }, [mergedOrders, filter]);

  const applyTransition = useCallback(async (orderId, nextStatus) => {
    setBusyOrderId(orderId);
    try {
      await chefOrderService.updateOrderStatus(orderId, { status: nextStatus });
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not update the order.');
    } finally {
      setBusyOrderId(null);
    }
  }, [load]);

  const askReceive = useCallback((order) => {
    setReceiving(order);
    setEstimatedMinutes('');
    setError('');
  }, []);

  const askReject = useCallback((order) => {
    setRejecting(order);
    setRejectReason('');
    setError('');
  }, []);

  const confirmReceive = async () => {
    const mins = Number(estimatedMinutes);
    if (!Number.isFinite(mins) || mins <= 0) {
      setError('Enter an estimated time in whole minutes greater than 0.');
      return;
    }
    setReceiveBusy(true);
    try {
      await chefOrderService.updateOrderStatus(receiving._id, {
        status: 'RECEIVED',
        estimatedMinutes: Math.floor(mins),
      });
      setReceiving(null);
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not accept the order.');
    } finally {
      setReceiveBusy(false);
    }
  };

  const confirmReject = async () => {
    setRejectBusy(true);
    try {
      await chefOrderService.updateOrderStatus(rejecting._id, {
        status: 'REJECTED',
        reason: rejectReason.trim() || undefined,
      });
      setRejecting(null);
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not reject the order.');
    } finally {
      setRejectBusy(false);
    }
  };

  const renderActions = (order) => {
    const status = String(order.status || '').toUpperCase();
    if (['COMPLETED', 'CANCELLED', 'REJECTED'].includes(status)) {
      return null;
    }
    const actions = availableActions(order);
    const busy = busyOrderId === order._id;

    // Handlers injected so the forward-button helper doesn't need closure.
    const orderWithHandlers = {
      ...order,
      __onReceive: askReceive,
      __onTransition: applyTransition,
    };

    const canReject = actions.includes('REJECTED');
    const forwardButton = renderForwardButton(orderWithHandlers, actions, busy);

    return (
      <div className="chef-order-card__actions">
        <div className="chef-order-card__actions-left">
          {canReject && (
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() => askReject(order)}
            >
              Reject
            </button>
          )}
        </div>
        <div className="chef-order-card__actions-right">
          {forwardButton}
        </div>
      </div>
    );
  };

  return (
    <div className="chef-page">
      {error && (
        <div className="app-message app-message--error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="app-message__close"
            aria-label="Dismiss"
            onClick={() => setError('')}
          >
            ×
          </button>
        </div>
      )}

      <section className="chef-card">
        <div className="chef-card__head">
          <div>
            <h2 className="chef-card__title">
              Incoming Kitchen Orders ({visibleOrders.length})
            </h2>
            <p className="chef-card__sub">
              Orders for {outlet?.name || 'your outlet'} from the Advising Portal.
            </p>
          </div>
          <div className="chef-card__head-actions">
            <span
              className={`chef-status ${socketStatus === 'connected' ? 'is-active' : 'is-danger'}`}
            >
              <span className="chef-status__dot" aria-hidden="true" />
              {socketStatus === 'connected' ? 'Live' : 'Reconnecting…'}
            </span>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={load}
              disabled={loading}
            >
              {loading ? 'Loading…' : 'Refresh'}
            </button>
          </div>
        </div>

        <div className="chef-chips chef-order-filters">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`chip${filter === f.key ? ' is-active' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {visibleOrders.length === 0 && !loading && (
          <p className="chef-order-empty">No orders in this view.</p>
        )}
        {loading && visibleOrders.length === 0 && (
          <p className="chef-order-empty">Loading orders…</p>
        )}

        <div className="chef-orders-grid">
          {visibleOrders.map((order) => (
            <article key={order._id} className="chef-order-card">
              <header className="chef-order-card__head">
                <div className="chef-order-card__title">
                  <strong>{order.orderNumber || order._id}</strong>
                  <span className={`chef-status ${statusTone(order.status)}`}>
                    <span className="chef-status__dot" aria-hidden="true" />
                    {statusLabel(order.status)}
                  </span>
                </div>
                <div className="chef-order-card__meta">
                  <span>
                    {formatDate(order.createdAt)} {formatTime(order.createdAt)}
                  </span>
                  <span className="chef-cat-pill">
                    {order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}
                  </span>
                </div>
              </header>

              <ul className="chef-order-card__items">
                {(order.items || []).length === 0 ? (
                  <li className="chef-order-card__item chef-order-card__item--empty">
                    No items recorded
                  </li>
                ) : (
                  order.items.map((item, i) => (
                    <li key={i} className="chef-order-card__item">
                      <span className="chef-order-card__qty">{item.quantity}×</span>
                      <span className="chef-order-card__name">{item.name}</span>
                      <span className="chef-order-card__price">
                        EGP {Number(item.subtotal || item.price * item.quantity).toFixed(2)}
                      </span>
                    </li>
                  ))
                )}
              </ul>

              <footer className="chef-order-card__footer">
                <div className="chef-order-card__total">
                  <span>Total</span>
                  <strong>EGP {Number(order.totalAmount || 0).toFixed(2)}</strong>
                </div>
                {renderActions(order)}
              </footer>
            </article>
          ))}
        </div>
      </section>

      {receiving && (
        <ConfirmDialog
          idPrefix="chef-receive"
          eyebrow="Kitchen Order"
          title="Accept this order?"
          description={
            <>
              <strong>{receiving.orderNumber}</strong> will move to{' '}
              <strong>Received</strong>. Enter the estimated ready time in minutes.
            </>
          }
          cancelLabel="Cancel"
          confirmLabel={receiveBusy ? 'Accepting…' : 'Accept order'}
          tone="primary"
          busy={receiveBusy}
          onCancel={() => setReceiving(null)}
          onConfirm={confirmReceive}
        >
          <div className="chef-field" style={{ marginTop: 12 }}>
            <label htmlFor="chef-estimated-minutes">Estimated ready time (minutes)</label>
            <input
              id="chef-estimated-minutes"
              type="number"
              min="1"
              step="1"
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              placeholder="e.g. 15"
            />
          </div>
        </ConfirmDialog>
      )}

      {rejecting && (
        <ConfirmDialog
          idPrefix="chef-reject"
          eyebrow="Kitchen Order"
          title="Reject this order?"
          description={
            <>
              <strong>{rejecting.orderNumber}</strong> will be rejected and{' '}
              {rejecting.paymentStatus === 'PAID'
                ? 'the payment will be refunded.'
                : 'the customer will not be charged.'}
            </>
          }
          cancelLabel="Keep order"
          confirmLabel={rejectBusy ? 'Rejecting…' : 'Reject order'}
          tone="danger"
          busy={rejectBusy}
          onCancel={() => setRejecting(null)}
          onConfirm={confirmReject}
        >
          <div className="chef-field" style={{ marginTop: 12 }}>
            <label htmlFor="chef-reject-reason">Reason for rejection (optional)</label>
            <input
              id="chef-reject-reason"
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Out of ingredients"
            />
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}