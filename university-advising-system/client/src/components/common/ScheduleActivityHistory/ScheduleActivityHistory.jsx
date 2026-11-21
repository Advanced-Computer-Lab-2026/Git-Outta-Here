import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import activitylogService from '../../../services/activitylogService';
import Table from '../Table/Table';
import '../../../pages/administrator/adminUsers.css';
import './scheduleActivityHistory.css';

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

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
    formatAction(log.action),
    log.scheduleVersion,
    log.createdAt ? new Date(log.createdAt).toISOString() : '',
    log.actionDate ? new Date(log.actionDate).toISOString() : '',
    log.reopeningReason,
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `schedule-activity-history-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function formatRole(role) {
  if (!role) return '—';
  return `${role.charAt(0).toUpperCase()}${role.slice(1).toLowerCase()}`;
}

function formatAction(action) {
  return action === 'PROCESSED' ? 'Processed' : 'Reopened';
}

function ActionBadge({ action }) {
  const isProcessed = action === 'PROCESSED';
  return (
    <span className={`admin-users__status${isProcessed ? ' is-active' : ' is-danger'}`}>
      <span aria-hidden="true" />
      {formatAction(action)}
    </span>
  );
}

export default function ScheduleActivityHistory({ role }) {
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    let currentRequest = true;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(async () => {
      if (startDate && endDate && startDate > endDate) {
        setLogs([]);
        setError('Start date must be on or before end date.');
        setLoading(false);
        return;
      }

      setLogs([]);
      try {
        const response = await activitylogService.getAll({
          action: action || undefined,
          search: search.trim() || undefined,
          startDate: localDateStart(startDate),
          endDate: localDateEndExclusive(endDate),
        });
        if (!currentRequest) return;
        if (!Array.isArray(response.data)) {
          throw new Error('The activity history response was invalid.');
        }
        setLogs(response.data);
      } catch (requestError) {
        if (!currentRequest) return;
        setError(requestError.response?.data?.message || requestError.message || 'Could not load activity history.');
      } finally {
        if (currentRequest) setLoading(false);
      }
    }, 250);

    return () => {
      currentRequest = false;
      window.clearTimeout(timer);
    };
  }, [action, endDate, search, startDate]);

  const hasFilters = Boolean(search || action || startDate || endDate);

  const clearFilters = () => {
    setSearch('');
    setAction('');
    setStartDate('');
    setEndDate('');
  };

  const columns = [
    {
      key: 'student',
      title: 'Student',
      render: (_, log) => (
        <div className="admin-activity-history__person">
          <strong>{log.studentId?.user?.fullName || 'Unknown student'}</strong>
        </div>
      ),
    },
    {
      key: 'studentId',
      title: 'Student ID',
      nowrap: true,
      render: (student) => student?.studentId || '—',
    },
    {
      key: 'staff',
      title: 'Staff Member',
      render: (_, log) => (
        <div className="admin-activity-history__person admin-activity-history__staff">
          {log.userId?.fullName || 'Unknown'}
        </div>
      ),
    },
    {
      key: 'role',
      title: 'Role',
      render: (_, log) => formatRole(log.userId?.role),
    },
    {
      key: 'action',
      title: 'Action',
      nowrap: true,
      render: (value) => <ActionBadge action={value} />,
    },
    {
      key: 'actionDate',
      title: 'Action Date',
      nowrap: true,
      render: formatDate,
    },
  ];

  return (
    <div className="admin-users admin-activity-history">
      <header className="admin-users__heading admin-activity-history__heading">
        <div>
          <p>Overview</p>
          <h2>Activity History</h2>
        </div>
        <button
          type="button"
          className="btn btn--accent admin-activity-history__export"
          onClick={() => exportCsv(logs)}
          disabled={loading || logs.length === 0}
        >
          Export CSV
        </button>
      </header>

      <section className="admin-users__filters admin-activity-history__filters filter-bar" aria-label="Schedule activity filters">
        <div className="admin-users__filter-field admin-activity-history__search filter-bar__field filter-bar__field--grow">
          <label htmlFor="activity-history-search">Search activity</label>
          <input
            id="activity-history-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID, staff name, or GUC email"
          />
        </div>
        <div className="admin-users__filter-field filter-bar__field filter-bar__field--fixed">
          <label htmlFor="activity-history-action">Action Type:</label>
          <select
            id="activity-history-action"
            value={action}
            onChange={(event) => setAction(event.target.value)}
          >
            <option value="">All Actions</option>
            <option value="PROCESSED">Processed</option>
            <option value="REOPENED">Reopened</option>
          </select>
        </div>
        <div className="admin-users__filter-field">
          <label htmlFor="activity-history-start-date">Start Date:</label>
          <input
            id="activity-history-start-date"
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>
        <div className="admin-users__filter-field">
          <label htmlFor="activity-history-end-date">End Date:</label>
          <input
            id="activity-history-end-date"
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </div>
      </section>

      {hasFilters && (
        <div className="admin-activity-history__active-filters active-filters" aria-label="Active filters">
          {search.trim() && (
            <span className="admin-users__filter-chip active-filters__chip">
              Search: {search.trim()}
              <button
                type="button"
                aria-label="Remove search filter"
                onClick={() => setSearch('')}
              >
                ×
              </button>
            </span>
          )}
          {action && (
            <span className="admin-users__filter-chip active-filters__chip">
              Action: {action === 'PROCESSED' ? 'Processed' : 'Reopened'}
              <button
                type="button"
                aria-label="Remove action filter"
                onClick={() => setAction('')}
              >
                ×
              </button>
            </span>
          )}
          {startDate && (
            <span className="admin-users__filter-chip active-filters__chip">
              Start Date: {formatDate(startDate)}
              <button
                type="button"
                aria-label="Remove start date filter"
                onClick={() => setStartDate('')}
              >
                ×
              </button>
            </span>
          )}
          {endDate && (
            <span className="admin-users__filter-chip active-filters__chip">
              End Date: {formatDate(endDate)}
              <button
                type="button"
                aria-label="Remove end date filter"
                onClick={() => setEndDate('')}
              >
                ×
              </button>
            </span>
          )}
          <button type="button" className="admin-users__clear-all-chips active-filters__clear" onClick={clearFilters}>
            Clear All
          </button>
        </div>
      )}

      {error && <div className="admin-activity-history__error" role="alert">{error}</div>}
      {loading ? (
        <div className="admin-users__loading">Loading activity history…</div>
      ) : !error ? (
        <Table
          columns={columns}
          data={logs}
          keyField="_id"
          className="admin-users__table admin-activity-history__table"
          onRowClick={(log) => {
            if (log._id) {
              const basePath = role === 'administrator' ? '/admin' : '/coordinator';
              navigate(`${basePath}/activity/${log._id}`, { state: { from: `${basePath}/activity` } });
            }
          }}
        />
      ) : null}
    </div>
  );
}
