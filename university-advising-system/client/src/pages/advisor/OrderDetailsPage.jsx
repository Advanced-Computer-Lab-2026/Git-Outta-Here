import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import Message from '../../components/common/Message/Message';
import StatusText from '../../components/common/StatusText/StatusText';
import Table from '../../components/common/Table/Table';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { HistoryIcon } from '../../components/common/ExtraHours/ExtraHoursFinancialsView';
import { useToast } from '../../context/ToastContext';
import { advisorService } from '../../services/advisorService';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../../components/common/ExtraHours/extraHoursFinancials.css';
import './OrderDetailsPage.css';

const TABS = [
  ['details', 'Order details'],
  ['items', 'Items'],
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
    return order.cardLast4 ? `Card` : 'Card (Stripe)';
  }
  if (order.paymentMethod === 'GATEWAY') {
    return order.cardLast4 ? `Card · ${order.cardBrand || 'Sandbox'}` : 'Card (sandbox)';
  }
  return order.paymentMethod || '—';
}

const formatStatus = (status) => {
  if (!status) return '—';
  const lower = String(status).toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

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

/**
 * Status history of one order, on its own page (?view=history), in the same
 * layout as the Extra Hours / Financials history (eh-financials__events).
 * Newest event first; the first event is marked as latest.
 */
function OrderStatusHistory({ order }) {
  const events = [...(order.statusHistory || [])].sort(
    (a, b) => new Date(b.timestamp) - new Date(a.timestamp),
  );

  if (events.length === 0) {
    return (
      <div className="eh-financials__state">
        No status changes have been recorded for this order yet.
      </div>
    );
  }

  return (
    <ul className="eh-financials__events">
      {events.map((event, index) => (
        <li
          key={`${event.status}-${event.timestamp}-${index}`}
          className={`eh-financials__event${index === 0 ? ' is-latest' : ''}`}
        >
          <span className="eh-financials__event-dot" aria-hidden="true" />
          <div className="eh-financials__event-copy">
            <div className="eh-financials__event-head">
              <span className="eh-financials__event-title">{statusLabel(event.status)}</span>
              <time
                className="eh-financials__event-time"
                dateTime={event.timestamp || undefined}
              >
                {formatDateTime(event.timestamp)}
              </time>
            </div>
            <p className="eh-financials__event-note">{event.note || '—'}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function AdvisorOrderDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showSuccess, showError } = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('details');

  // Cancel dialog state — mirrors the extra-hours "withdraw petition" flow.
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  const isHistoryView = searchParams.get('view') === 'history';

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
      const cleanup = load();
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

  const openHistory = () => setSearchParams({ view: 'history' });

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

  // History view: ?view=history on the same route replaces the page content.
  if (isHistoryView) {
    return <OrderStatusHistory order={order} />;
  }

  const outletName = order.outlet?.name || 'Food Order';
  const isCancellable = String(order.status || '').toUpperCase() === 'PLACED';
  const items = Array.isArray(order.items) ? order.items : [];

  const itemColumns = [
    { key: 'name', title: 'Item', render: (_v, row) => row.isTotal ? <strong>Total</strong> : (row.name || '—') },
    { key: 'quantity', title: 'Qty', nowrap: true, render: (_v, row) => row.isTotal ? '' : row.quantity },
    { key: 'price', title: 'Unit price', nowrap: true, render: (_v, row) => row.isTotal ? '' : formatCurrency(row.price) },
    { key: 'subtotal', title: 'Subtotal', nowrap: true, render: (_v, row) => row.isTotal ? <strong>{formatCurrency(order.totalAmount)}</strong> : formatCurrency(row.subtotal) },
  ];

  const itemRows = items.map(item => ({
    ...item,
    key: item.menuItemId || Math.random().toString(),
    isTotal: false,
  }));

  itemRows.push({
    key: 'total-row',
    name: 'Total',
    quantity: '',
    price: '',
    subtotal: order.totalAmount,
    isTotal: true,
  });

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
              <Field label="Payment status" value={formatStatus(order.paymentStatus)} />
              {order.estimatedMinutes != null && (
                <Field label="Estimated ready" value={`${order.estimatedMinutes} minutes`} />
              )}
              <Field label="Total" value={formatCurrency(order.totalAmount)} />
              {/* <div className="slot-request__rule" role="separator" /> */}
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
              {/* History icon: on the Subtotal header line, at the right edge of the table
                  (same placement as the Financials and Extra Hours details pages). */}
              <button
                type="button"
                className="icon-btn eh-financials__history-btn"
                title="View Status History"
                aria-label="View the status history of this order"
                onClick={openHistory}
              >
                <HistoryIcon />
              </button>

              {items.length === 0 ? (
                <p className="eh-financials__empty">No items recorded for this order.</p>
              ) : (
                <Table
                  columns={itemColumns}
                  data={itemRows}
                  keyField="key"
                  className="eh-financials__receipt"
                  rowClassName={(row) => (row.isTotal ? 'is-total' : '')}
                />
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