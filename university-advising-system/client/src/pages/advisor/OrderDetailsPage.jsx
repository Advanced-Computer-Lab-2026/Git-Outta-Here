import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Message from '../../components/common/Message/Message';
import StatusText from '../../components/common/StatusText/StatusText';
import Table from '../../components/common/Table/Table';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import { advisorService } from '../../services/advisorService';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import './OrderDetailsPage.css';

const TABS = [
  ['details', 'Order details'],
  ['items', 'Items'],
  ['history', 'Status history'],
];

const STATUS_LABELS = {
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
  PLACED: 'Placed',
  RECEIVED: 'Received',
  PREPARING: 'Preparing',
  READY_FOR_PICKUP: 'Ready for Pickup',
  OUT_FOR_DELIVERY: 'Out for Delivery',
};

const statusLabel = (s) => STATUS_LABELS[String(s || '').toUpperCase()] || String(s || '');

function orderStatusTone(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'COMPLETED') return 'active';
  if (s === 'CANCELLED' || s === 'REJECTED') return 'danger';
  if (s === 'READY_FOR_PICKUP' || s === 'OUT_FOR_DELIVERY') return 'active';
  if (s === 'PREPARING' || s === 'RECEIVED') return 'pending';
  return 'muted';
}

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatCurrency(n) {
  return `EGP ${Number(n || 0).toFixed(2)}`;
}

function paymentLabel(order) {
  if (order.paymentMethod === 'CASH') return 'Cash';
  if (order.paymentMethod === 'STRIPE') {
    return order.cardLast4
      ? `Card · ${order.cardBrand || 'Stripe'} · •••• ${order.cardLast4}`
      : 'Card (Stripe)';
  }
  if (order.paymentMethod === 'GATEWAY') {
    return order.cardLast4
      ? `Card · ${order.cardBrand || 'Sandbox'} · •••• ${order.cardLast4}`
      : 'Card (sandbox)';
  }
  return order.paymentMethod || '—';
}

function getInitials(text) {
  const parts = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function Field({ label, value, wide = false }) {
  return (
    <div className={`acct-field${wide ? ' slot-request__wide' : ''}`}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">
        {value === undefined || value === null || value === '' ? '—' : value}
      </dd>
    </div>
  );
}

export default function AdvisorOrderDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('details');

  // Cancel dialog state — mirrors the extra-hours "withdraw petition" flow.
  const [cancelling, setCancelling] = useState(false);   // dialog open?
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  const load = () => {
    let cancelled = false;
    setLoading(true);
    setError('');
    advisorService
      .getOrder(id)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setError('Order not found.');
          return;
        }
        setOrder(res);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err?.response?.data?.message || 'Could not load this order.';
        setError(msg);
        showError(msg, 'Order details');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  };

  useEffect(() => {
    const cleanup = load();
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const askToCancel = () => {
    setCancelReason('');
    setCancelling(true);
  };

  const confirmCancel = async () => {
    setCancelBusy(true);
    try {
      await advisorService.cancelOrder(order._id, {
        reason: cancelReason.trim(),
      });
      setCancelling(false);
      showSuccess(
        `The order ${order.orderNumber} was cancelled.` +
          (order.paymentStatus === 'PAID' ? ' The payment will be refunded.' : ''),
        'Order cancelled',
      );
      // Reload so the tabs reflect the new status + statusHistory.
      const cleanup = load();
      // The cleanup is only meaningful for unmount; in a click handler we can ignore it.
      void cleanup;
    } catch (err) {
      setCancelling(false);
      showError(
        err?.response?.data?.message ||
          err.message ||
          'The order could not be cancelled.',
        'Cancellation failed',
      );
    } finally {
      setCancelBusy(false);
    }
  };

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton slot-request__skeleton" aria-busy="true" />
      </section>
    );
  }

  if (error || !order) {
    return (
      <section className="acct-page">
        <div className="slot-request__state" role="alert">
          <p>{error || 'Order not found.'}</p>
          <button
            type="button"
            className="slot-request__btn slot-request__btn--primary"
            onClick={() => navigate('/advisor/orders')}
          >
            Back to Food Orders
          </button>
        </div>
      </section>
    );
  }

  const outletName = order.outlet?.name || 'Food Order';
  const isCancellable = String(order.status || '').toUpperCase() === 'PLACED';
  const items = Array.isArray(order.items) ? order.items : [];

  const itemColumns = [
    { key: 'name', title: 'Item', render: (_v, row) => row.name || '—' },
    { key: 'quantity', title: 'Qty', nowrap: true, render: (_v, row) => row.quantity },
    { key: 'price', title: 'Unit price', nowrap: true, render: (_v, row) => formatCurrency(row.price) },
    { key: 'subtotal', title: 'Subtotal', nowrap: true, render: (_v, row) => formatCurrency(row.subtotal) },
  ];

  const cancelDialog = cancelling && (
    <ConfirmDialog
      idPrefix="cancel-order"
      eyebrow="Food Order"
      title="Cancel this order?"
      description={
        <>
          The order <strong>{order.orderNumber}</strong> at{' '}
          <strong>{outletName}</strong> ({formatCurrency(order.totalAmount)}) will be
          cancelled. This can only be done while the Chef/Cafe has not yet accepted the
          order.
          {order.paymentStatus === 'PAID' && (
            <> The payment will be refunded to the original payment method.</>
          )}
        </>
      }
      tone="danger"
      cancelLabel="Keep Order"
      confirmLabel={cancelBusy ? 'Cancelling…' : 'Cancel Order'}
      busy={cancelBusy}
      onCancel={() => setCancelling(false)}
      onConfirm={confirmCancel}
    >
      <div className="confirm-dialog__field">
        <label htmlFor="cancel-order-reason">Reason for cancellation (optional)</label>
        <textarea
          id="cancel-order-reason"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="For example, changed my mind"
          rows={3}
        />
      </div>
    </ConfirmDialog>
  );

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(outletName)}</div>
          <div className="acct-identity__copy slot-request__identity-copy">
            <div className="slot-request__name-row">
              <h3 className="acct-identity__name">{outletName}</h3>
              <StatusText tone={orderStatusTone(order.status)}>{statusLabel(order.status)}</StatusText>
            </div>
            <p className="acct-identity__meta">
              {order.orderNumber} · {formatDateTime(order.createdAt)}
            </p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Order sections">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`order-tab-${key}`}
              aria-selected={tab === key}
              aria-controls="order-tabpanel"
              tabIndex={tab === key ? 0 : -1}
              className={`acct-tab${tab === key ? ' is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div id="order-tabpanel" role="tabpanel" aria-labelledby={`order-tab-${tab}`} className="acct-panel eh-financials__panel">
          {tab === 'details' && (
            <dl className="acct-grid">
              <Field label="Order number" value={order.orderNumber} />
              <Field label="Placed at" value={formatDateTime(order.createdAt)} />
              <Field label="Fulfillment" value={order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'} />
              <Field
                label={order.fulfillmentType === 'DELIVERY' ? 'Deliver to' : 'Pickup at'}
                value={order.deliveryLocation || '—'}
              />
              <Field label="Payment method" value={paymentLabel(order)} />
              <Field label="Payment status" value={order.paymentStatus || '—'} />
              {order.estimatedMinutes != null && (
                <Field label="Estimated ready" value={`${order.estimatedMinutes} minutes`} />
              )}
              <Field label="Total" value={formatCurrency(order.totalAmount)} />
              <div className="slot-request__rule" role="separator" />
              {order.specialInstructions && (
                <Field label="Special instructions" value={order.specialInstructions} wide />
              )}
              {order.cancellationReason && (
                <Field label="Cancellation reason" value={order.cancellationReason} wide />
              )}
            </dl>
          )}

          {tab === 'items' && (
            <>
              {items.length === 0 ? (
                <p className="eh-financials__empty">No items recorded for this order.</p>
              ) : (
                <>
                  <Table columns={itemColumns} data={items} keyField="menuItemId" className="eh-financials__receipt" />
                  <div className="advisor-order-details-page__total">
                    <span>Total</span>
                    <strong>{formatCurrency(order.totalAmount)}</strong>
                  </div>
                </>
              )}
            </>
          )}

          {tab === 'history' && (
            <>
              {(order.statusHistory || []).length === 0 ? (
                <p className="eh-financials__empty">No status changes recorded.</p>
              ) : (
                <ul className="advisor-order-details-page__timeline">
                  {(order.statusHistory || []).map((entry, i) => (
                    <li key={i}>
                      <span className="advisor-order-details-page__timeline-status">
                        {statusLabel(entry.status)}
                      </span>
                      <span className="advisor-order-details-page__timeline-note">{entry.note || '—'}</span>
                      <span className="advisor-order-details-page__timeline-date">
                        {formatDateTime(entry.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        {isCancellable && (
          <div className="slot-request__decision slot-request__decision--in-card">
            <div className="slot-request__actions">
              <button
                type="button"
                className="slot-request__btn slot-request__btn--withdraw"
                onClick={askToCancel}
              >
                Cancel Order
              </button>
            </div>
          </div>
        )}
      </article>
      {cancelDialog}
    </section>
  );
}