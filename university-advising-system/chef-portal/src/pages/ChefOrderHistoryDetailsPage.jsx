import React, { useCallback, useEffect, useState } from 'react';
import { chefOrderService } from '../services/chefApi';
import Table from '../components/common/Table/Table';
import { HistoryIcon } from '../components/common/HistoryIcon';
import '@shared/components/common/ProfileView/AccountProfileView.css';
import '@shared/components/common/ExtraHours/extraHoursFinancials.css';
import StatusText from '@shared/components/common/StatusText/StatusText';

const TABS = [
  ['details', 'Order details'],
  ['items', 'Items'],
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

function orderStatusTone(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'COMPLETED') return 'active';
  if (s === 'CANCELLED' || s === 'REJECTED') return 'danger';
  if (s === 'READY_FOR_PICKUP' || s === 'OUT_FOR_DELIVERY') return 'active';
  if (s === 'PREPARING' || s === 'RECEIVED') return 'pending';
  return 'muted';
}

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
    return order.cardLast4 ? `Card` : 'Card (Stripe)';
  }
  if (order.paymentMethod === 'GATEWAY') {
    return order.cardLast4 ? `Card` : 'Card (sandbox)';
  }
  return order.paymentMethod || '—';
};

const formatStatus = (status) => {
  if (!status) return '—';
  const lower = String(status).toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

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

export default function ChefOrderHistoryDetailsPage({ orderId }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('details');

  // Read ?view=history from the real URL — the chef portal already uses
  // window.history.pushState for navigation, so this stays in sync with Back.
  const [isHistoryView, setIsHistoryView] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'history',
  );

  // The shell only re-renders App on popstate, not on pushState — so listen here
  // too, so Back from ?view=history lands on the details view.
  useEffect(() => {
    const syncFromUrl = () => {
      setIsHistoryView(new URLSearchParams(window.location.search).get('view') === 'history');
    };
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const openHistory = () => {
    // Real history entry, so the shell's Back button (window.history.back())
    // steps back through it.
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'history');
    window.history.pushState({}, '', url.pathname + url.search);
    setIsHistoryView(true);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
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

  // Opening a different order resets the tab and drops ?view=history.
  useEffect(() => {
    setTab('details');
    if (new URLSearchParams(window.location.search).get('view') === 'history') {
      window.history.replaceState({}, '', window.location.pathname);
      setIsHistoryView(false);
    }
  }, [orderId]);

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
      </div>
    );
  }

  // History view: ?view=history on the same route, bare timeline.
  if (isHistoryView) {
    return (
      <div className="chef-page">
        <OrderStatusHistory order={order} />
      </div>
    );
  }

  const items = Array.isArray(order.items) ? order.items : [];

  const itemColumns = [
    { key: 'name', title: 'Item', render: (_v, row) => row.isTotal ? <strong>Total</strong> : (row.name || '—') },
    { key: 'quantity', title: 'Qty', nowrap: true, render: (_v, row) => row.isTotal ? '' : row.quantity },
    { key: 'price', title: 'Unit price', nowrap: true, render: (_v, row) => row.isTotal ? '' : formatCurrency(row.price) },
    {
      key: 'subtotal',
      title: 'Subtotal',
      nowrap: true,
      minWidth: 160,
      render: (_v, row) => row.isTotal
        ? <strong>{formatCurrency(order.totalAmount)}</strong>
        : formatCurrency(row.subtotal),
    },
  ];

  const itemRows = items.map((item, i) => ({
    ...item,
    key: item.menuItemId || item._id || `${item.name || 'item'}-${i}`,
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

  return (
    <div className="chef-page">
      <section className="chef-card">
        <div className="chef-card__head">
          <div className="chef-order-head">
            <h2 className="chef-card__title">{order.orderNumber || order._id}</h2>
            <p className="chef-card__sub">
              {formatDateTime(order.createdAt)} · {order.customer?.fullName || '—'}
            </p>
          </div>
          <div className="chef-order-head__status">
            <StatusText tone={orderStatusTone(order.status)}>
              {statusLabel(order.status)}
            </StatusText>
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
                <dd className="acct-value">{formatStatus(order.paymentStatus)}</dd>
              </div>
              <div>
                <dt className="acct-label">Total</dt>
                <dd className="acct-value">{formatCurrency(order.totalAmount)}</dd>
              </div>
              {order.estimatedMinutes != null && (
                <div>
                  <dt className="acct-label">Estimated Time</dt>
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
                <p className="chef-order-empty">No items recorded.</p>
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
      </section>
    </div>
  );
}