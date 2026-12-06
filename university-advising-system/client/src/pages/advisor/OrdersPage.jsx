import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Message from '../../components/common/Message/Message';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import Table from '../../components/common/Table/Table';
import StatusText from '../../components/common/StatusText/StatusText';
import { useToast } from '../../context/ToastContext';
import { advisorService } from '../../services/advisorService';
import '../administrator/adminStudents.css';
import './OrdersPage.css';

const PAGE_SIZE = 20;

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

const PAYMENT_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Card (Stripe)', value: 'STRIPE' },
  { label: 'Card (sandbox)', value: 'GATEWAY' },
  { label: 'Cash', value: 'CASH' },
];

const STATUS_LABELS = {
  PLACED: 'Placed',
  RECEIVED: 'Received',
  PREPARING: 'Preparing',
  READY_FOR_PICKUP: 'Ready for Pickup',
  OUT_FOR_DELIVERY: 'Out for Delivery',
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
  return 'muted'; // PLACED and anything else
}

function paymentLabel(order) {
  if (order.paymentMethod === 'CASH') return 'Cash';
  if (order.paymentMethod === 'STRIPE') {
    return order.cardLast4 ? `Card · •••• ${order.cardLast4}` : 'Card (Stripe)';
  }
  if (order.paymentMethod === 'GATEWAY') {
    return order.cardLast4 ? `Card · •••• ${order.cardLast4}` : 'Card (sandbox)';
  }
  return order.paymentMethod || '—';
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatCurrency(n) {
  return `EGP ${Number(n || 0).toFixed(2)}`;
}

export default function AdvisorOrdersPage() {
  const navigate = useNavigate();
  const { showError } = useToast();

  const [status, setStatus] = useState('');
  const [payment, setPayment] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState({
    items: [],
    total: 0,
    page: 1,
    pageSize: PAGE_SIZE,
    totalPages: 1,
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    // The server now returns every status and honours ?status=. Payment and search
    // are still client-side (the endpoint doesn't support them).
    const params = { page, limit: PAGE_SIZE };
    if (status) params.status = status;

    advisorService
      .getOrderHistory(params)
      .then((res) => {
        if (cancelled) return;
        setData({
          items: Array.isArray(res?.items) ? res.items : [],
          total: Number(res?.total) || 0,
          page: Number(res?.page) || 1,
          pageSize: Number(res?.pageSize) || PAGE_SIZE,
          totalPages: Number(res?.totalPages) || 1,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err?.response?.data?.message || 'Could not load your orders.';
        setError(msg);
        showError(msg, 'Food Orders');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status]);

  // Payment and search filter the current page's rows (status already filtered by the server).
  const visibleItems = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return data.items.filter((order) => {
      if (payment && order.paymentMethod !== payment) return false;
      if (!needle) return true;
      const haystack = [
        order.orderNumber,
        order.outlet?.name,
        order.items?.map((i) => i.name).join(' '),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [data.items, payment, search]);

  const columns = [
    {
      key: 'orderNumber',
      title: 'Order',
      render: (value) => <strong>{value}</strong>,
    },
    {
      key: 'outlet',
      title: 'Outlet',
      render: (_value, row) => row.outlet?.name || '—',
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
      render: (_value, row) => paymentLabel(row),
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

  const nothingAtAll = !loading && !error && data.total === 0 && !status && !payment && !search.trim();
  const filteredEmpty = !loading && !error && visibleItems.length === 0 && !nothingAtAll;

  return (
    <div className="admin-students advisor-orders-page">
      <div className="admin-students__filters admin-students__filters--students filter-bar">
        <div className="admin-students__search filter-bar__field filter-bar__field--grow">
          <label htmlFor="advisor-order-search">Search Orders</label>
          <SearchBar
            id="advisor-order-search"
            value={search}
            onChange={setSearch}
            placeholder="Search by order number, outlet, or item"
          />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Status"
          options={STATUS_OPTIONS}
          selected={status}
          onChange={(value) => { setStatus(value); setPage(1); }}
        />
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Payment"
          options={PAYMENT_OPTIONS}
          selected={payment}
          onChange={setPayment}
        />
      </div>

      <MessageSlot inline />
      {error && <Message tone="error">{error}</Message>}

      {loading ? (
        <div className="admin-students__loading">Loading orders...</div>
      ) : nothingAtAll ? (
        <div className="admin-students__loading">
          You have not placed any food orders yet.
        </div>
      ) : filteredEmpty ? (
        <div className="admin-students__loading">
          No orders match the current filters.
        </div>
      ) : (
        <Table
          columns={columns}
          data={visibleItems}
          keyField="_id"
          className="admin-students__table"
          onRowClick={(row) => navigate(`/advisor/orders/${row._id}`)}
        />
      )}

      {data.totalPages > 1 && (
        <div className="advisor-orders-page__pagination">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>
            Page {data.page} of {data.totalPages}
          </span>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}