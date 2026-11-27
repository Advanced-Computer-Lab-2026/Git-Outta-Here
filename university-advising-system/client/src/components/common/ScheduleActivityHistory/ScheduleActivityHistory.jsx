import React, { useEffect, useMemo, useState } from 'react';
import DatePicker from '../DatePicker/DatePicker';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import activitylogService from '../../../services/activitylogService';
import Table from '../Table/Table';
import SearchBar from '../SearchBar/SearchBar';
import Filter from '../Filter/Filter';
import { EVENT_LABELS, formatDateTime, formatDay, formatRole } from './activityFormat';
import ExportIconButton from '../ExportIconButton/ExportIconButton';
import '../../../pages/administrator/adminUsers.css';
import './scheduleActivityHistory.css';
import { useSessionState } from '../../../hooks/useSessionState';

const EVENT_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Processed', value: 'PROCESSED' },
  { label: 'Reopened', value: 'REOPENED' },
];

const localDateStart = (value) => {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const localDateEndExclusive = (value) => {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return undefined;
  date.setDate(date.getDate() + 1);
  return date.toISOString();
};

// Spreadsheet apps run text starting with = + - @ as a formula, so those cells are prefixed with a quote.
const csvCell = (value) => {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

function exportCsv(logs) {
  const headers = [
    'Student ID',
    'Student Name',
    'Student Email',
    'Staff Member',
    'Staff Email',
    'Staff Role',
    'Action',
    'Schedule Version',
    'Date',
    'Action Date',
    'Reopening Reason',
  ];
  const rows = logs.map((log) => [
    log.studentId?.studentId,
    log.studentId?.user?.fullName,
    log.studentId?.user?.email,
    log.userId?.fullName,
    log.userId?.email,
    formatRole(log.userId?.role),
    EVENT_LABELS[log.action] || log.action,
    log.scheduleVersion,
    log.createdAt ? new Date(log.createdAt).toISOString() : '',
    log.actionDate ? new Date(log.actionDate).toISOString() : '',
    log.reopeningReason,
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n');
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `schedule-activity-history-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

// Req. 123 - all processing and reopening actions. Req. 124 / 125 - filter by action and date range,
// search by student ID or staff name / GUC email (student name added on request). Req. 126 - export what is displayed.
export default function ScheduleActivityHistory({ role }) {
  const navigate = useNavigate();
  const location = useLocation();
  // The filters live in the URL, so coming back from a details page restores them.
  const [searchParams, setSearchParams] = useSearchParams();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = location.pathname;
  // Filters in the URL (a shared or bookmarked link) win; without any, the filters saved for this tab are used.
  // Also accept ?action=PROCESSED or ?action=REOPENED (used by the admin dashboard).
  const fromUrl = (name) => (searchParams.toString() ? searchParams.get(name) || '' : undefined);
  const actionParam = searchParams.get('action');
  const eventFromUrl =
    actionParam === 'PROCESSED' || actionParam === 'REOPENED' ? actionParam : fromUrl('event');
  const [search, setSearch] = useSessionState(`${pathname}:search`, '', fromUrl('q'));
  const [action, setAction] = useSessionState(`${pathname}:event`, '', eventFromUrl);
  const [startDate, setStartDate] = useSessionState(`${pathname}:from`, '', fromUrl('from'));
  const [endDate, setEndDate] = useSessionState(`${pathname}:to`, '', fromUrl('to'));

  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set('q', search.trim());
    if (action) next.set('event', action);
    if (startDate) next.set('from', startDate);
    if (endDate) next.set('to', endDate);
    setSearchParams(next, { replace: true });
  }, [search, action, startDate, endDate, setSearchParams]);

  const basePath = role === 'administrator' ? '/admin' : '/coordinator';
  const dateRangeInvalid = Boolean(startDate && endDate && startDate > endDate);

  useEffect(() => {
    if (dateRangeInvalid) {
      setLogs([]);
      setError('');
      setLoading(false);
      return undefined;
    }

    let currentRequest = true;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(async () => {
      try {
        const response = await activitylogService.getAll({
          action: action || undefined,
          startDate: localDateStart(startDate),
          endDate: localDateEndExclusive(endDate),
        });
        if (!currentRequest) return;
        if (!Array.isArray(response.data)) {
          throw new Error('The activity history response was invalid.');
        }
        setLogs(
          [...response.data].sort(
            (a, b) => new Date(b.actionDate || 0).getTime() - new Date(a.actionDate || 0).getTime()
          )
        );
      } catch (requestError) {
        if (!currentRequest) return;
        setLogs([]);
        setError(requestError.response?.data?.message || requestError.message || 'Could not load activity history.');
      } finally {
        if (currentRequest) setLoading(false);
      }
    }, 250);

    return () => {
      currentRequest = false;
      window.clearTimeout(timer);
    };
  }, [action, endDate, startDate, dateRangeInvalid, reloadKey]);

  // The event and date filters run on the server. Search runs here: the list is already loaded in full,
  // so it matches the student ID, student name, staff name and staff email as you type.
  const visibleLogs = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return logs;
    return logs.filter((log) =>
      [
        log.studentId?.studentId,
        log.studentId?.user?.fullName,
        log.userId?.fullName,
        log.userId?.email,
      ].some((value) => String(value || '').toLowerCase().includes(query))
    );
  }, [logs, search]);

  const hasFilters = Boolean(search.trim() || action || startDate || endDate);

  const clearFilters = () => {
    setSearch('');
    setAction('');
    setStartDate('');
    setEndDate('');
  };

  // "from" (with the filters) lets the details page return here and keep this section highlighted.
  const openDetails = (log) => {
    if (log._id) navigate(`${basePath}/activity/${log._id}`, { state: { from: `${basePath}/activity${location.search}` } });
  };

  const columns = [
    {
      key: 'actionDate',
      title: 'Date',
      nowrap: true,
      render: formatDateTime,
    },
    {
      key: 'student',
      title: 'Student',
      render: (_, log) => log.studentId?.user?.fullName || 'Unknown student',
    },
    {
      key: 'studentId',
      title: 'Student ID',
      nowrap: true,
      render: (student) => student?.studentId || '—',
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
      nowrap: true,
      render: (staff) => staff?.fullName || 'Unknown',
    },
    {
      key: 'role',
      title: 'Role',
      nowrap: true,
      render: (_, log) => formatRole(log.userId?.role) || '—',
    },
  ];

  const emptyMessage = hasFilters
    ? 'No events match these filters.'
    : 'No schedule has been processed or reopened yet.';

  return (
    <div className="activity-history">
      <div className="activity-history__filters filter-bar" aria-label="Schedule activity filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="activity-history-search">Search activity</label>
          <SearchBar
            id="activity-history-search"
            value={search}
            onChange={setSearch}
            placeholder="Student ID, student name, staff name or email"
          />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Event"
          options={EVENT_OPTIONS}
          selected={action}
          onChange={setAction}
        />
        <div className="filter-bar__field filter-bar__field--date">
          <label htmlFor="activity-history-start">From:</label>
          <DatePicker
            id="activity-history-start"
            ariaLabel="From date"
            value={startDate}
            max={endDate || undefined}
            onChange={setStartDate}
          />
        </div>
        <div className="filter-bar__field filter-bar__field--date">
          <label htmlFor="activity-history-end">To:</label>
          <DatePicker
            id="activity-history-end"
            ariaLabel="To date"
            value={endDate}
            min={startDate || undefined}
            onChange={setEndDate}
          />
        </div>
        <div className="filter-bar__actions">
          <ExportIconButton
            className="filter-bar__icon-btn"
            title="Export CSV"
            label="Export the displayed activity history as CSV"
            onClick={() => exportCsv(visibleLogs)}
            disabled={loading || visibleLogs.length === 0}
          />
        </div>
      </div>

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {search.trim() && (
            <span className="active-filters__chip">
              Search: {search.trim()}
              <button type="button" aria-label="Remove search filter" onClick={() => setSearch('')}>×</button>
            </span>
          )}
          {action && (
            <span className="active-filters__chip">
              Event: {EVENT_LABELS[action]}
              <button type="button" aria-label="Remove event filter" onClick={() => setAction('')}>×</button>
            </span>
          )}
          {startDate && (
            <span className="active-filters__chip">
              From: {formatDay(startDate)}
              <button type="button" aria-label="Remove from date" onClick={() => setStartDate('')}>×</button>
            </span>
          )}
          {endDate && (
            <span className="active-filters__chip">
              To: {formatDay(endDate)}
              <button type="button" aria-label="Remove to date" onClick={() => setEndDate('')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearFilters}>
            Clear All
          </button>
        </div>
      )}

      {dateRangeInvalid && (
        <div className="activity-history__state is-error" role="alert">
          The start date must be on or before the end date.
        </div>
      )}

      {error ? (
        <div className="activity-history__state is-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn--primary" onClick={() => setReloadKey((key) => key + 1)}>
            Try Again
          </button>
        </div>
      ) : loading ? (
        <div className="activity-history__state">Loading activity history…</div>
      ) : !dateRangeInvalid ? (
        <Table
          columns={columns}
          data={visibleLogs}
          keyField="_id"
          className="activity-history__table"
          onRowClick={openDetails}
          emptyMessage={emptyMessage}
        />
      ) : null}
    </div>
  );
}
