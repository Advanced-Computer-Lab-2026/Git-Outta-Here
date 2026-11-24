import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import activitylogService from '../../services/activitylogService';
import { scheduleService } from '../../services/scheduleService';
import Table from '../../components/common/Table/Table';
import Filter from '../../components/common/Filter/Filter';
import StatusText from '../../components/common/StatusText/StatusText';
import SlotChangeStatus from '../../components/common/SlotChangeRequests/SlotChangeStatus';
import { EVENT_LABELS, formatDateTime } from '../../components/common/ScheduleActivityHistory/activityFormat';
import { useSessionState } from '../../hooks/useSessionState';
import '../administrator/adminUsers.css';
import './StudentScheduleHistoryPage.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';

// Req. 123 and 41 for the advising student: the whole history of their schedule in one list, newest first: when it was
// processed, when it was reopened (and why), and every slot change request. A processing or reopening opens the schedule as it
// was then; a slot change request opens its details.

const EVENT_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'PROCESSED', label: 'Processed' },
  { value: 'REOPENED', label: 'Reopened' },
  { value: 'SLOT', label: 'Slot change request' },
];

const componentLabel = (type) => {
  const text = String(type || '');
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1).toLowerCase()}` : '';
};

export default function StudentScheduleHistoryPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useSessionState('student:scheduleHistory:search', '');
  const [event, setEvent] = useSessionState('student:scheduleHistory:event', '');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [activity, requests] = await Promise.all([
        activitylogService.getMyHistory(),
        scheduleService.getMySlotRequests(),
      ]);
      const logs = Array.isArray(activity?.data) ? activity.data : [];
      const slotRequests = Array.isArray(requests?.data) ? requests.data : (Array.isArray(requests) ? requests : []);
      const merged = [
        ...logs.map((log) => ({
          key: `a-${log._id}`,
          kind: log.action,
          date: log.actionDate,
          details: log.action === 'REOPENED'
            ? `Version ${log.scheduleVersion ?? '—'} · ${log.reopeningReason || 'No reason given'}`
            : `Version ${log.scheduleVersion ?? '—'}${log.userId?.fullName ? ` · by ${log.userId.fullName}` : ''}`,
          path: `/student/schedule-history/${log._id}`,
        })),
        ...slotRequests.map((r) => ({
          key: `r-${r._id}`,
          kind: 'SLOT',
          date: r.createdAt || r.submittedAt,
          details: `${r.courseCode} · ${componentLabel(r.componentType)}${r.courseName && r.courseName !== r.courseCode ? ` · ${r.courseName}` : ''}`,
          status: r.status,
          path: `/student/slot-changes/${r._id}`,
        })),
      ].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
      setRows(merged);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load your schedule history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const term = search.trim().toLowerCase();
  const visible = useMemo(
    () => rows.filter((r) => (!event || r.kind === event) && (!term || r.details.toLowerCase().includes(term))),
    [rows, event, term]
  );
  const hasFilters = Boolean(term || event);

  const columns = [
    { key: 'date', title: 'Date', nowrap: true, render: (value) => formatDateTime(value) },
    {
      key: 'kind',
      title: 'Event',
      nowrap: true,
      render: (value) => (value === 'SLOT'
        ? 'Slot change request'
        : <StatusText tone={value === 'PROCESSED' ? 'active' : 'danger'}>{EVENT_LABELS[value] || value}</StatusText>),
    },
    { key: 'details', title: 'Details' },
    { key: 'status', title: 'Status', nowrap: true, render: (value) => (value ? <SlotChangeStatus status={value} /> : '—') },
  ];

  return (
    <div className="slot-requests">
      <section className="slot-requests__filters filter-bar" aria-label="Schedule history filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="schedule-history-search">Search</label>
          <input
            id="schedule-history-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Course, version or reopening reason"
            autoComplete="off"
          />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--fixed student-history__event"
          label="Event"
          options={EVENT_OPTIONS}
          selected={event}
          onChange={setEvent}
        />
      </section>

      {error ? (
        <div className="admin-users__load-error" role="alert">
          <p>{error}</p>
          <button type="button" className="admin-users__action" onClick={load}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="admin-users__loading">Loading your schedule history…</div>
      ) : (
        <Table
          columns={columns}
          data={visible}
          keyField="key"
          emptyMessage={hasFilters ? 'No events match the current search and filter.' : 'Nothing has happened to your schedule yet.'}
          rowTitle={(row) => (row.kind === 'SLOT' ? 'Open this slot change request' : 'Open the schedule as it was')}
          onRowClick={(row) => navigate(row.path)}
        />
      )}
    </div>
  );
}
