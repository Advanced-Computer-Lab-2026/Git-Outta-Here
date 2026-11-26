import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { scheduleService } from '../../services/scheduleService';
import Table from '../../components/common/Table/Table';
import SlotChangeStatus from '../../components/common/SlotChangeRequests/SlotChangeStatus';
import { formatDateTime } from '../../components/common/ScheduleActivityHistory/activityFormat';
import { useSessionState } from '../../hooks/useSessionState';
import '../administrator/adminUsers.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';

// Req. 41: the advising student's slot change requests, newest first, each opening its details (status and the
// Advisor or Coordinator response). The history of schedule processing and reopening (Req. 123) is for the
// Coordinator and Administrator only, so it is not shown here.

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

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const requests = await scheduleService.getMySlotRequests();
      const slotRequests = Array.isArray(requests?.data) ? requests.data : (Array.isArray(requests) ? requests : []);
      setRows(slotRequests
        .map((r) => ({
          key: r._id,
          date: r.createdAt || r.submittedAt,
          details: `${r.courseCode} · ${componentLabel(r.componentType)}${r.courseName && r.courseName !== r.courseCode ? ` · ${r.courseName}` : ''}`,
          status: r.status,
          path: `/student/slot-changes/${r._id}`,
        }))
        .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load your slot change requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const term = search.trim().toLowerCase();
  const visible = useMemo(
    () => rows.filter((r) => !term || r.details.toLowerCase().includes(term)),
    [rows, term]
  );

  const columns = [
    { key: 'date', title: 'Submitted', nowrap: true, render: (value) => formatDateTime(value) },
    { key: 'details', title: 'Course' },
    { key: 'status', title: 'Status', nowrap: true, render: (value) => (value ? <SlotChangeStatus status={value} /> : '—') },
  ];

  return (
    <div className="slot-requests">
      <section className="slot-requests__filters filter-bar" aria-label="Slot change request search">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="schedule-history-search">Search</label>
          <input
            id="schedule-history-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Course code, name or component"
            autoComplete="off"
          />
        </div>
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
          keyField="key"
          emptyMessage={term
            ? 'No slot change requests match the search.'
            : 'You have not requested a slot change yet. Request one from a slot on your weekly schedule while it is ready for your review.'}
          rowTitle={() => 'Open this slot change request'}
          onRowClick={(row) => navigate(row.path)}
        />
      )}
    </div>
  );
}
