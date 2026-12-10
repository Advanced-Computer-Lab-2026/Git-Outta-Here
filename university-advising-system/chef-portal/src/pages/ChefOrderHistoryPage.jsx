import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { chefOrderService } from '../services/chefApi';
import Table from '../components/common/Table/Table';
import SearchBar from '@shared/components/common/SearchBar/SearchBar';
import Filter from '@shared/components/common/Filter/Filter';
import StatusText from '@shared/components/common/StatusText/StatusText';
import '@shared/components/common/ProfileView/AccountProfileView.css';
import '@shared/styles/components/status-text.css';
import '../styles/filter-bar.css';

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

// Filter dropdown options, same shape the advisor page uses.
const STATUS_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Placed', value: 'PLACED' },
  { label: 'Received', value: 'RECEIVED' },
  { label: 'Preparing', value: 'PREPARING' },
  { label: 'Ready for Pickup', value: 'READY_FOR_PICKUP' },
  { label: 'Out for Delivery', value: 'OUT_FOR_DELIVERY' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Cancelled', value: 'CANCELLED' },
  { label: 'Rejected', value: 'REJECTED' },
];

// StatusText tone, matching the advisor page.
function orderStatusTone(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'COMPLETED') return 'active';
  if (s === 'CANCELLED' || s === 'REJECTED') return 'danger';
  if (s === 'READY_FOR_PICKUP' || s === 'OUT_FOR_DELIVERY') return 'active';
  if (s === 'PREPARING' || s === 'RECEIVED') return 'pending';
  return 'muted';
}

const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatCurrency = (n) => `EGP ${Number(n || 0).toFixed(2)}`;

export default function ChefOrderHistoryPage({ outlet, onOpenOrder }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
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
      if (status && String(o.status || '').toUpperCase() !== status) return false;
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
  }, [orders, status, search]);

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
      render: (value) => formatCurrency(value),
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
        <StatusText tone={orderStatusTone(value)}>{statusLabel(value)}</StatusText>
      ),
    },
  ];

  const nothingAtAll =
    !loading && !error && orders.length === 0 && !status && !search.trim();
  const filteredEmpty =
    !loading && !error && visible.length === 0 && !nothingAtAll;

  return (
    <div className="chef-page chef-orders-page">
      {/* Filter bar — same shape as the advisor "My Orders" page. */}
      <div className="filter-bar">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="chef-history-search">Search Orders</label>
          <SearchBar
            id="chef-history-search"
            value={search}
            onChange={setSearch}
            placeholder="Search by order number, customer, or item"
          />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Status"
          options={STATUS_OPTIONS}
          selected={status}
          onChange={setStatus}
        />
      </div>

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

      {loading ? (
        <div className="admin-students__loading">Loading orders...</div>
      ) : nothingAtAll ? (
        <div className="admin-students__loading">
          No orders have been placed for {outlet?.name || 'your outlet'} yet.
        </div>
      ) : filteredEmpty ? (
        <div className="admin-students__loading">
          No orders match the current filters.
        </div>
      ) : (
        <Table
          columns={columns}
          data={visible}
          keyField="_id"
          className="admin-students__table"
          onRowClick={(row) => onOpenOrder && onOpenOrder(row._id)}
        />
      )}
    </div>
  );
}