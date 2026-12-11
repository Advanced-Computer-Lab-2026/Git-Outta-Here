import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { chefOrderService } from '../services/chefApi';
import ConfirmDialog from '../components/common/ConfirmDialog';

const PAGE_SIZE = 50;

// Any order in one of these states has left the kitchen queue: it must not
// stay on the Live Orders page. The advisor and the order-history page read
// terminal states from /history, so they keep showing it — this file only
// decides what appears in the live queue.
const TERMINAL_STATUSES = new Set(['COMPLETED', 'CANCELLED', 'REJECTED']);

const FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'PLACED', label: 'New' },
  { key: 'RECEIVED', label: 'Received' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY_FOR_PICKUP', label: 'Ready for pickup' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
];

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

function availableActions(order) {
  const allowed = NEXT_STATES[String(order.status || '').toUpperCase()] || [];
  return allowed.filter((next) => {
    if (next === 'READY_FOR_PICKUP') return order.fulfillmentType === 'PICKUP';
    if (next === 'OUT_FOR_DELIVERY') return order.fulfillmentType === 'DELIVERY';
    return true;
  });
}

// ---------- Icons (inline SVG, currentColor, no emojis) ----------
const iconBase = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const AcceptIcon = () => (
  <svg {...iconBase}>
    <polyline points="4 12 10 18 20 6" />
  </svg>
);

const CompleteIcon = () => (
  <svg {...iconBase}>
    <circle cx="12" cy="12" r="9" />
    <polyline points="8 12 11 15 16 9" />
  </svg>
);

const PlayIcon = () => (
  <svg {...iconBase} fill="currentColor" stroke="none">
    <polygon points="6 4 20 12 6 20 6 4" />
  </svg>
);

const BagIcon = () => (
  <svg {...iconBase}>
    <path d="M6 8h12l-1 12H7L6 8z" />
    <path d="M9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
);

const TruckIcon = () => (
  <svg {...iconBase}>
    <path d="M3 7h11v9H3z" />
    <path d="M14 10h4l3 3v3h-7" />
    <circle cx="7" cy="18" r="2" />
    <circle cx="17" cy="18" r="2" />
  </svg>
);

const XIcon = () => (
  <svg {...iconBase}>
    <path d="M18 6 6 18" />
    <path d="M6 6l12 12" />
  </svg>
);

const RefreshIcon = () => (
  <svg {...iconBase}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </svg>
);

function IconAction({ title, onClick, disabled, status, children }) {
  return (
    <button
      type="button"
      className={`btn chef-icon-btn chef-icon-btn--${String(status).toLowerCase()}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
    >
      {children}
    </button>
  );
}

export default function ChefOrdersPage({
  outlet,
  liveOrders = [],
  setLiveOrders,
  socketStatus,
  onOpenOrder,
}) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');

  // Accept: PLACED → RECEIVED, no estimate needed.
  const [accepting, setAccepting] = useState(null);
  const [acceptBusy, setAcceptBusy] = useState(false);

  // Preparing: RECEIVED → PREPARING, requires estimatedMinutes.
  const [preparing, setPreparing] = useState(null);
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [prepareBusy, setPrepareBusy] = useState(false);

  // Reject: any in-flight → REJECTED, optional reason.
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

  // Drop a live-order stub once its order leaves the kitchen queue. Without
  // this, the merge keeps resurrecting a minimal stub (no items, no status
  // history) after the order becomes Completed / Cancelled / Rejected.
  const dropLiveOrder = useCallback(
    (orderId) => {
      if (typeof setLiveOrders !== 'function') return;
      setLiveOrders((prev) =>
        prev.filter((o) => String(o.orderId) !== String(orderId))
      );
    },
    [setLiveOrders]
  );

  const mergedOrders = useMemo(() => {
    const byId = new Map();
    for (const order of orders) {
      byId.set(String(order._id), { ...order, __live: false });
    }
    for (const live of liveOrders) {
      const id = String(live.orderId || '');
      if (!id) continue;

      // If the fresh fetch already has this order and it is terminal, the
      // live stub is stale (it was the newest in-flight version, now closed).
      const fetched = byId.get(id);
      if (fetched && TERMINAL_STATUSES.has(String(fetched.status || '').toUpperCase())) {
        continue;
      }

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
    // Belt and braces: a live stub with no matching fetched order should
    // never render if it has already left the queue. (The stub has no
    // status of its own, so the drop above is the primary guard — but
    // any stub that survived to here is still in flight.)
    return [...byId.values()].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );
  }, [orders, liveOrders, outlet]);

  const visibleOrders = useMemo(() => {
    if (filter === 'ALL') return mergedOrders;
    return mergedOrders.filter((o) => String(o.status || '').toUpperCase() === filter);
  }, [mergedOrders, filter]);

  const applyTransition = useCallback(
    async (orderId, nextStatus) => {
      setBusyOrderId(orderId);
      try {
        await chefOrderService.updateOrderStatus(orderId, { status: nextStatus });
        if (TERMINAL_STATUSES.has(String(nextStatus).toUpperCase())) {
          dropLiveOrder(orderId);
        }
        await load();
      } catch (err) {
        setError(err?.response?.data?.message || 'Could not update the order.');
      } finally {
        setBusyOrderId(null);
      }
    },
    [load, dropLiveOrder],
  );

  // Accept: no estimate required — entered at Start preparing.
  const askAccept = (order) => {
    setAccepting(order);
    setError('');
  };

  const confirmAccept = async () => {
    setAcceptBusy(true);
    try {
      await chefOrderService.updateOrderStatus(accepting._id, { status: 'RECEIVED' });
      setAccepting(null);
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not accept the order.');
    } finally {
      setAcceptBusy(false);
    }
  };

  // Prepare: requires estimatedMinutes.
  const askPrepare = (order) => {
    setPreparing(order);
    setEstimatedMinutes('');
    setError('');
  };

  const confirmPrepare = async () => {
    const mins = Number(estimatedMinutes);
    if (!Number.isFinite(mins) || mins <= 0) {
      setError('Enter an estimated time in whole minutes greater than 0.');
      return;
    }
    setPrepareBusy(true);
    try {
      await chefOrderService.updateOrderStatus(preparing._id, {
        status: 'PREPARING',
        estimatedMinutes: Math.floor(mins),
      });
      setPreparing(null);
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not start preparing the order.');
    } finally {
      setPrepareBusy(false);
    }
  };

  // Reject: optional reason.
  const askReject = (order) => {
    setRejecting(order);
    setRejectReason('');
    setError('');
  };

  const confirmReject = async () => {
    setRejectBusy(true);
    try {
      await chefOrderService.updateOrderStatus(rejecting._id, {
        status: 'REJECTED',
        reason: rejectReason.trim() || undefined,
      });
      dropLiveOrder(rejecting._id);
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
    if (['COMPLETED', 'CANCELLED', 'REJECTED'].includes(status)) return null;

    const actions = availableActions(order);
    const busy = busyOrderId === order._id;
    const canReject = actions.includes('REJECTED');

    let forward = null;
    if (actions.includes('RECEIVED')) {
      forward = (
        <IconAction
          title="Accept order"
          status="received"
          onClick={() => askAccept(order)}
          disabled={busy}
        >
          <AcceptIcon />
        </IconAction>
      );
    } else if (actions.includes('PREPARING')) {
      forward = (
        <IconAction
          title="Start preparing"
          status="preparing"
          onClick={() => askPrepare(order)}
          disabled={busy}
        >
          <PlayIcon />
        </IconAction>
      );
    } else if (actions.includes('READY_FOR_PICKUP')) {
      forward = (
        <IconAction
          title="Ready for pickup"
          status="ready"
          onClick={() => applyTransition(order._id, 'READY_FOR_PICKUP')}
          disabled={busy}
        >
          <BagIcon />
        </IconAction>
      );
    } else if (actions.includes('OUT_FOR_DELIVERY')) {
      forward = (
        <IconAction
          title="Out for delivery"
          status="delivery"
          onClick={() => applyTransition(order._id, 'OUT_FOR_DELIVERY')}
          disabled={busy}
        >
          <TruckIcon />
        </IconAction>
      );
    } else if (actions.includes('COMPLETED')) {
      forward = (
        <IconAction
          title="Mark completed"
          status="completed"
          onClick={() => applyTransition(order._id, 'COMPLETED')}
          disabled={busy}
        >
          <CompleteIcon />
        </IconAction>
      );
    }

    return (
      <div className="chef-order-card__actions">
        <div className="chef-order-card__actions-left">
          {canReject && (
            <IconAction
              title="Reject order"
              status="rejected"
              onClick={() => askReject(order)}
              disabled={busy}
            >
              <XIcon />
            </IconAction>
          )}
        </div>
        <div className="chef-order-card__actions-right">{forward}</div>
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
              className={`icon-btn${loading ? ' is-spinning' : ''}`}
              onClick={load}
              disabled={loading}
              title={loading ? 'Refreshing…' : 'Refresh orders'}
              aria-label={loading ? 'Refreshing…' : 'Refresh orders'}
            >
              <RefreshIcon />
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
            <article
              key={order._id}
              className="chef-order-card"
              style={{ cursor: onOpenOrder ? 'pointer' : 'default' }}
              onClick={(e) => {
                if (e.target.closest('button')) return;
                onOpenOrder && onOpenOrder(order._id);
              }}
            >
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

      {/* Accept dialog — no estimate, one-click confirm */}
      {accepting && (
        <ConfirmDialog
          idPrefix="chef-accept"
          eyebrow="Kitchen Order"
          title="Accept this order?"
          description={
            <>
              <strong>{accepting.orderNumber}</strong> will move to{' '}
              <strong>Received</strong>. You can enter the estimated ready time
              when you start preparing it.
            </>
          }
          cancelLabel="Cancel"
          confirmLabel={acceptBusy ? 'Accepting…' : 'Accept order'}
          tone="pastel"
          busy={acceptBusy}
          onCancel={() => setAccepting(null)}
          onConfirm={confirmAccept}
        />
      )}

      {/* Prepare dialog — requires estimated minutes */}
      {preparing && (
        <ConfirmDialog
          idPrefix="chef-prepare"
          eyebrow="Kitchen Order"
          title="Start preparing this order?"
          description={
            <>
              <strong>{preparing.orderNumber}</strong> will move to{' '}
              <strong>Preparing</strong>. Enter the estimated ready time in minutes
              so the customer can see the countdown.
            </>
          }
          cancelLabel="Cancel"
          confirmLabel={prepareBusy ? 'Starting…' : 'Start preparing'}
          tone="primary"
          busy={prepareBusy}
          onCancel={() => setPreparing(null)}
          onConfirm={confirmPrepare}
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

      {/* Reject dialog — optional reason */}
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