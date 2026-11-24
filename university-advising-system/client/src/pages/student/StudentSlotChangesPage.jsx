import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { scheduleService } from '../../services/scheduleService';
import Table from '../../components/common/Table/Table';
import Filter from '../../components/common/Filter/Filter';
import SlotChangeStatus from '../../components/common/SlotChangeRequests/SlotChangeStatus';
import { useSessionState } from '../../hooks/useSessionState';
import '../administrator/adminUsers.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';

// Req. 41: an advising student's own slot-change requests with their statuses, opened from the history icon of the
// weekly schedule card. A row opens the request's details (the advisor's response and the approved slot).

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Withdrawn', label: 'Withdrawn' },
];

export const componentLabel = (type) => {
  const text = String(type || '');
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1).toLowerCase()}` : '—';
};

export function formatRequestDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function StudentSlotChangesPage() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useSessionState('student:slotChanges:search', '');
  const [status, setStatus] = useSessionState('student:slotChanges:status', '');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await scheduleService.getMySlotRequests();
      const list = res?.data || res;
      setRequests(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load your slot change requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const term = search.trim().toLowerCase();
  const visible = useMemo(
    () => requests.filter((r) =>
      (!status || r.status === status)
      && (!term || [r.courseCode, r.courseName].some((v) => String(v || '').toLowerCase().includes(term)))),
    [requests, status, term]
  );
  const hasFilters = Boolean(term || status);

  const columns = [
    { key: 'courseCode', title: 'Course', nowrap: true, render: (value, row) => `${value} · ${componentLabel(row.componentType)}` },
    { key: 'courseName', title: 'Name', render: (value) => value || '—' },
    { key: 'currentGroup', title: 'Current Group', nowrap: true, render: (value) => (value ? `Group ${value}` : '—') },
    { key: 'createdAt', title: 'Submitted', nowrap: true, render: (value, row) => formatRequestDate(value || row.submittedAt) },
    { key: 'status', title: 'Status', nowrap: true, render: (value) => <SlotChangeStatus status={value} /> },
  ];

  return (
    <div className="slot-requests">
      <section className="slot-requests__filters filter-bar" aria-label="Slot change request filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="my-slot-search">Search</label>
          <input
            id="my-slot-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Course code or name"
            autoComplete="off"
          />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Status"
          options={STATUS_OPTIONS}
          selected={status}
          onChange={setStatus}
        />
      </section>

      {error ? (
        <div className="admin-users__load-error" role="alert">
          <p>{error}</p>
          <button type="button" className="admin-users__action" onClick={load}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="admin-users__loading">Loading your slot change requests…</div>
      ) : (
        <Table
          columns={columns}
          data={visible}
          keyField="_id"
          emptyMessage={hasFilters ? 'No slot change requests match the current search and status.' : 'You have not requested a slot change yet.'}
          rowTitle={(row) => `Open your ${row.courseCode} request`}
          onRowClick={(row) => navigate(`/student/slot-changes/${row._id}`)}
        />
      )}
    </div>
  );
}
