import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { coordinatorService } from '../../services/coordinatorService';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import StatusText from '../../components/common/StatusText/StatusText';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import { EXIT_EXAM_META, formatDate } from '../../utils/graduationFormat';
import '../administrator/adminUsers.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
import { useSessionState } from '../../hooks/useSessionState';

// Req. 109: the exit exam requests advisors submit for the Coordinator to approve or reject. A row opens the request.
// Pending requests come first, then the newest.

const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED'];
// Pending waits (olive), approved is done (green), rejected is red.
const STATUS_TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger' };
const EMPTY_DRAFT = { status: [], advisor: [] };

const advisorOf = (request) => request.advisor?.user?.fullName || 'Assigned advisor';

export default function CoordinatorExitExamRequestsPage() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useSessionState('coordinator:exitExams:search', '');
  const [status, setStatus] = useSessionState('coordinator:exitExams:status', '');
  const [advisor, setAdvisor] = useSessionState('coordinator:exitExams:advisor', '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await coordinatorService.getExitExamRequests();
      setRequests(Array.isArray(res) ? res : (res?.data || []));
      setError('');
    } catch (err) {
      if (!silent) setError(err.response?.data?.message || err.message || 'Could not load the exit exam requests. Please try again.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  // A request submitted while the page is open appears when the coordinator comes back to it.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') load(true); };
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  const advisorOptions = useMemo(() => {
    const byId = new Map();
    requests.forEach((request) => {
      const id = String(request.advisor?._id || request.advisor || '');
      if (id && !byId.has(id)) byId.set(id, advisorOf(request));
    });
    return [...byId.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [requests]);

  const visibleRequests = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return requests
      .filter((request) => {
        if (status && request.status !== status) return false;
        if (advisor && String(request.advisor?._id || request.advisor || '') !== advisor) return false;
        if (!term) return true;
        return [request.student?.studentId, request.student?.user?.fullName, request.courseCode]
          .some((value) => String(value || '').toLocaleLowerCase().includes(term));
      })
      .sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [requests, search, status, advisor]);

  const filterGroups = [
    { key: 'status', label: 'Decision Status', options: STATUS_OPTIONS.map((value) => ({ value, label: EXIT_EXAM_META[value].label })) },
    { key: 'advisor', label: 'Advisor', options: advisorOptions },
  ];
  const applied = { status: status ? [status] : [], advisor: advisor ? [advisor] : [] };
  const canApply = ['status', 'advisor'].some(
    (key) => JSON.stringify([...draft[key]].sort()) !== JSON.stringify([...applied[key]].sort())
  );
  const activeCount = (search.trim() ? 1 : 0) + (status ? 1 : 0) + (advisor ? 1 : 0);
  const hasFilters = activeCount > 0;

  const toggleDraft = (key, value) => {
    setDraft((prev) => {
      const list = prev[key] || [];
      return { ...prev, [key]: list.includes(value) ? list.filter((item) => item !== value) : [value] };
    });
  };
  const applyFilters = () => {
    setStatus(draft.status[0] || '');
    setAdvisor(draft.advisor[0] || '');
    setFiltersOpen(false);
  };
  const closeFilters = () => {
    setFiltersOpen(false);
    setDraft({ status: applied.status, advisor: applied.advisor });
  };
  const clearAll = () => {
    setSearch('');
    setStatus('');
    setAdvisor('');
    setDraft(EMPTY_DRAFT);
  };

  const columns = [
    { key: 'student', title: 'Student', render: (_, request) => request.student?.user?.fullName || 'N/A' },
    { key: 'studentId', title: 'Student ID', nowrap: true, render: (_, request) => request.student?.studentId || '—' },
    { key: 'advisor', title: 'Advisor', render: (_, request) => advisorOf(request) },
    { key: 'courseCode', title: 'Course', nowrap: true },
    { key: 'submitted', title: 'Submitted', nowrap: true, render: (_, request) => formatDate(request.createdAt) },
    {
      key: 'status',
      title: 'Decision',
      nowrap: true,
      render: (_, request) => {
        const meta = EXIT_EXAM_META[request.status] || { label: request.status, tone: 'waiting' };
        return <StatusText tone={STATUS_TONES[meta.tone] || 'pending'}>{meta.label}</StatusText>;
      },
    },
  ];

  return (
    <div className="admin-users">
      <section className="slot-requests__filters filter-bar" aria-label="Exit exam request filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="exit-exam-search">Search</label>
          <input
            id="exit-exam-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID, name or course code"
            autoComplete="off"
          />
        </div>
        <div className="filter-bar__actions">
          <FilterTrigger count={activeCount} onClick={() => { setDraft({ ...applied }); setFiltersOpen(true); }} />
        </div>
      </section>

      <FilterDrawer
        isOpen={filtersOpen}
        onClose={closeFilters}
        groups={filterGroups}
        selected={draft}
        onToggle={toggleDraft}
        onApply={applyFilters}
        onClear={() => setDraft(EMPTY_DRAFT)}
        canApply={canApply}
      />

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {search.trim() && (
            <span className="active-filters__chip">
              Search: {search.trim()}
              <button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button>
            </span>
          )}
          {status && (
            <span className="active-filters__chip">
              Decision Status: {EXIT_EXAM_META[status]?.label}
              <button type="button" aria-label="Remove decision status filter" onClick={() => setStatus('')}>×</button>
            </span>
          )}
          {advisor && (
            <span className="active-filters__chip">
              Advisor: {advisorOptions.find((option) => option.value === advisor)?.label || 'Advisor'}
              <button type="button" aria-label="Remove advisor filter" onClick={() => setAdvisor('')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearAll}>Clear All</button>
        </div>
      )}

      <MessageSlot inline />
      {error ? (
        <div className="admin-users__load-error" role="alert">
          <p>{error}</p>
          <button type="button" className="admin-users__action" onClick={() => load(false)}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="admin-users__loading">Loading exit exam requests…</div>
      ) : (
        <Table
          columns={columns}
          data={visibleRequests}
          keyField="_id"
          emptyMessage={hasFilters ? 'No exit exam requests match the current search and filters.' : 'No exit exam requests found.'}
          rowTitle={(request) => `Open the exit exam request of ${request.student?.user?.fullName || 'the student'}`}
          onRowClick={(request) => navigate(`/coordinator/requests/exit-exams/${request._id}`)}
        />
      )}
    </div>
  );
}
