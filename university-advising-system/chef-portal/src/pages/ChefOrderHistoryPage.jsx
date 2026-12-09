import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { chefOrderService } from '../services/chefApi';
import Table from '../components/common/Table/Table'; // <-- Imported Table

const PAGE_SIZE = 50;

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

const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'REJECTED', label: 'Rejected' },
];

export default function ChefOrderHistoryPage({ outlet, onOpenOrder }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await chefOrderService.getIncomingOrders({
        history: true,
        limit: PAGE_SIZE,
      });
      const body = res?.data?.data ?? res?.data ?? {};
      setOrders(Array.isArray(body.items) ? body.items : []);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load your order history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== 'ALL' && String(o.status || '').toUpperCase() !== filter) return false;
      if (!needle) return true;
      return [
        o.orderNumber,
        o.customer?.fullName,
        Array.isArray(o.items) ? o.items.map((i) => i.name).join(' ') : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [orders, filter, search]);

  // Setup the columns exactly like the Advisor "My Orders" page, but with Customer instead of Outlet
  const columns = [
    {
      key: 'orderNumber',
      title: 'Order',
      render: (value) => <strong>{value}</strong>,
    },
    {
      key: 'customer',
      title: 'Customer',
      render: (_value, row) => row.customer?.fullName || '—',
    },
    {
      key: 'items',
      title: 'Items',
      render: (_value, row) =>
        Array.isArray(row.items) && row.items.length
          ? `${row.items.length} item${row.items.length === 1 ? '' : 's'}`
          : '—',
    },
    {
      key: 'totalAmount',
      title: 'Total',
      render: (value) => `EGP ${Number(value || 0).toFixed(2)}`,
    },
    {
      key: 'fulfillmentType',
      title: 'Fulfillment',
      render: (value) => (value === 'DELIVERY' ? 'Delivery' : 'Pickup'),
    },
    {
      key: 'paymentMethod',
      title: 'Payment',
      render: (value) => {
        if (value === 'CASH') return 'Cash';
        if (value === 'STRIPE') return 'Card';
        if (value === 'GATEWAY') return 'Card (sandbox)';
        return value || '—';
      },
    },
    {
      key: 'createdAt',
      title: 'Date',
      render: (value) => formatDate(value),
    },
    {
      key: 'status',
      title: 'Status',
      render: (value) => (
        <span className={`chef-status ${statusTone(value)}`}>
          <span className="chef-status__dot" aria-hidden="true" />
          {statusLabel(value)}
        </span>
      ),
    },
  ];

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
            <h2 className="chef-card__title">Order History ({visible.length})</h2>
            <p className="chef-card__sub">
              Every order for {outlet?.name || 'your outlet'} — completed, cancelled, rejected, and in-flight.
            </p>
          </div>
          <div className="chef-card__head-actions">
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

        <div className="chef-field" style={{ marginBottom: 12 }}>
          <label htmlFor="chef-history-search">Search</label>
          <input
            id="chef-history-search"
            type="search"
            className="chef-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order number, customer, or item"
            autoComplete="off"
          />
        </div>

        {visible.length === 0 && !loading ? (
          <p className="chef-order-empty">No orders match the current filter.</p>
        ) : (
          <Table
            columns={columns}
            data={visible}
            keyField="_id"
            className="admin-students__table" // Uses the same table styles
            onRowClick={(row) => onOpenOrder && onOpenOrder(row._id)}
          />
        )}
      </section>
    </div>
  );
}