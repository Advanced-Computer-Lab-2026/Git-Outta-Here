import React, { useCallback, useEffect, useMemo, useState } from 'react';
import DatePicker from '../../components/common/DatePicker/DatePicker';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import activitylogService from '../../services/activitylogService';
import Table from '../../components/common/Table/Table';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import { usePageTitleSuffix } from '../../components/layout/PageTitleContext';
import { EVENT_LABELS, formatDateTime, formatDay, formatRole } from '../../components/common/ScheduleActivityHistory/activityFormat';
import './adminUsers.css';
import './StudentScheduleHistoryPage.css';
import { useSessionState } from '../../hooks/useSessionState';

const EVENT_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Processed', value: 'PROCESSED' },
  { label: 'Reopened', value: 'REOPENED' },
];


// Start of the "from" day and the start of the day after the "to" day, in local time.
function dayStart(value) {
  return value ? new Date(`${value}T00:00:00`).getTime() : null;
}

function dayEndExclusive(value) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return date.getTime();
}

// Req. 123 - processing and reopening history of one student. Req. 124 / 125 - filter by event and
// date range, search by staff name or GUC email (the student is fixed, so there is no student search).
export default function StudentScheduleHistoryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [student, setStudent] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // The filters live in the URL, so coming back from a details page restores them.
  const [searchParams, setSearchParams] = useSearchParams();
  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = location.pathname;
  // Filters in the URL (a shared or bookmarked link) win; without any, the filters saved for this tab are used.
  const fromUrl = (name) => (searchParams.toString() ? searchParams.get(name) || '' : undefined);
  const [search, setSearch] = useSessionState(`${pathname}:search`, '', fromUrl('q'));
  const [eventType, setEventType] = useSessionState(`${pathname}:event`, '', fromUrl('event'));
  const [fromDate, setFromDate] = useSessionState(`${pathname}:from`, '', fromUrl('from'));
  const [toDate, setToDate] = useSessionState(`${pathname}:to`, '', fromUrl('to'));

  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set('q', search.trim());
    if (eventType) next.set('event', eventType);
    if (fromDate) next.set('from', fromDate);
    if (toDate) next.set('to', toDate);
    setSearchParams(next, { replace: true });
  }, [search, eventType, fromDate, toDate, setSearchParams]);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');

    Promise.all([
      studentService.getStudentDetails(id),
      activitylogService.getByStudentId(encodeURIComponent(id)),
    ])
      .then(([studentData, logResponse]) => {
        if (!isCurrent) return;
        setStudent(studentData);
        const rawLogs = Array.isArray(logResponse?.data) ? logResponse.data : [];
        setLogs(
          [...rawLogs].sort(
            (a, b) => new Date(b.actionDate || 0).getTime() - new Date(a.actionDate || 0).getTime()
          )
        );
      })
      .catch((err) => {
        if (isCurrent) {
          setError(err.response?.data?.message || 'Could not load scheduling history.');
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [id, reloadKey]);

  // Top bar reads "Scheduling History · <student name>".
  usePageTitleSuffix(student?.fullName);

  const dateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);

  const visibleLogs = useMemo(() => {
    const query = search.trim().toLowerCase();
    const from = dayStart(fromDate);
    const to = dayEndExclusive(toDate);
    return logs.filter((log) => {
      if (eventType && log.action !== eventType) return false;
      const time = new Date(log.actionDate || 0).getTime();
      if (from !== null && time < from) return false;
      if (to !== null && time >= to) return false;
      if (!query) return true;
      return [log.userId?.fullName, log.userId?.email].some((value) =>
        String(value || '').toLowerCase().includes(query)
      );
    });
  }, [logs, search, eventType, fromDate, toDate]);

  const hasFilters = Boolean(search.trim() || eventType || fromDate || toDate);

  const clearAll = useCallback(() => {
    setSearch('');
    setEventType('');
    setFromDate('');
    setToDate('');
  }, []);

  const openDetails = (log) => {
    // "from" lets the details page return here and keep the Students section highlighted.
    // The Coordinator uses this page too, so the details link stays in the portal the user is in.
    const basePath = location.pathname.startsWith('/coordinator') ? '/coordinator' : '/admin';
    if (log._id) navigate(`${basePath}/activity/${log._id}`, { state: { from: `${location.pathname}${location.search}` } });
  };

  const columns = [
    {
      key: 'actionDate',
      title: 'Date',
      nowrap: true,
      render: (value) => formatDateTime(value),
    },
    {
      key: 'action',
      title: 'Event',
      nowrap: true,
      render: (value) => (
        <span className={`admin-users__status${value === 'PROCESSED' ? ' is-active' : ' is-danger'}`}>
          <span aria-hidden="true" />
          {EVENT_LABELS[value] || value || '—'}
        </span>
      ),
    },
    {
      key: 'scheduleVersion',
      title: 'Version',
      nowrap: true,
      render: (value) => (value != null ? `Version ${value}` : '—'),
    },
    {
      key: 'userId',
      title: 'Performed By',
      render: (value) => value?.fullName || 'Unknown',
    },
    {
      key: 'role',
      title: 'Role',
      render: (_, log) => formatRole(log.userId?.role) || '—',
    },
  ];

  const emptyMessage = logs.length === 0
    ? 'No schedule has been processed or reopened for this student yet.'
    : 'No events match these filters.';

  return (
    <div className="admin-student-history">
      <div className="admin-student-history__filters filter-bar" aria-label="Scheduling history filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="history-search">Search staff</label>
          <SearchBar
            id="history-search"
            value={search}
            onChange={setSearch}
            placeholder="Staff name or GUC email"
          />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Event"
          options={EVENT_OPTIONS}
          selected={eventType}
          onChange={setEventType}
        />
        <div className="filter-bar__field filter-bar__field--date">
          <label htmlFor="history-from">From:</label>
          <DatePicker
            id="history-from"
            ariaLabel="From date"
            value={fromDate}
            max={toDate || undefined}
            onChange={setFromDate}
          />
        </div>
        <div className="filter-bar__field filter-bar__field--date">
          <label htmlFor="history-to">To:</label>
          <DatePicker
            id="history-to"
            ariaLabel="To date"
            value={toDate}
            min={fromDate || undefined}
            onChange={setToDate}
          />
        </div>
      </div>

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {search.trim() && (
            <span className="active-filters__chip">
              Staff: {search.trim()}
              <button type="button" aria-label="Remove staff search" onClick={() => setSearch('')}>×</button>
            </span>
          )}
          {eventType && (
            <span className="active-filters__chip">
              Event: {EVENT_LABELS[eventType]}
              <button type="button" aria-label="Remove event filter" onClick={() => setEventType('')}>×</button>
            </span>
          )}
          {fromDate && (
            <span className="active-filters__chip">
              From: {formatDay(fromDate)}
              <button type="button" aria-label="Remove from date" onClick={() => setFromDate('')}>×</button>
            </span>
          )}
          {toDate && (
            <span className="active-filters__chip">
              To: {formatDay(toDate)}
              <button type="button" aria-label="Remove to date" onClick={() => setToDate('')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearAll}>
            Clear All
          </button>
        </div>
      )}

      {dateRangeInvalid && (
        <div className="admin-student-history__state is-error" role="alert">
          The start date must be on or before the end date.
        </div>
      )}

      {loading ? (
        <div className="admin-student-history__state">Loading scheduling history…</div>
      ) : error ? (
        <div className="admin-student-history__state is-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn--primary" onClick={() => setReloadKey((key) => key + 1)}>
            Try Again
          </button>
        </div>
      ) : (
        <Table
          columns={columns}
          data={dateRangeInvalid ? [] : visibleLogs}
          keyField="_id"
          className="admin-student-history__table"
          onRowClick={openDetails}
          emptyMessage={emptyMessage}
        />
      )}
    </div>
  );
}
