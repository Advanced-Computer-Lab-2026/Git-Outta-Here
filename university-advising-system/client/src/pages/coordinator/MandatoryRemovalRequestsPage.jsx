import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Notice, StateBlock } from '../../components/administrator/ui';
import Table from '../../components/common/Table/Table';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import DatePicker from '../../components/common/DatePicker/DatePicker';
import MandatoryRemovalStatus from '../../components/common/MandatoryRemoval/MandatoryRemovalStatus';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import { mandatoryCourseService } from '../../services/mandatoryCourseService';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
import '../../pages/administrator/adminStudents.css';

import './MandatoryRemovalRequestsPage.css';
import { useSessionState } from '../../hooks/useSessionState';
const STATUSES = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'EXPIRED', label: 'Expired' },
];

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const PAGE_SIZE = 500; // the most the server returns at once

// Every request, pending first, then newest submission.
async function loadAllRequests(service) {
  const first = await service.getMandatoryRemovalRequests({ limit: PAGE_SIZE });
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, (first?.totalPages || 1) - 1) }, (_, i) =>
      service.getMandatoryRemovalRequests({ limit: PAGE_SIZE, page: i + 2 }))
  );
  const list = [first, ...rest].flatMap((res) => (Array.isArray(res) ? res : (res?.items || [])));
  const isPending = (item) => String(item.status).toUpperCase() === 'PENDING';
  return list
    .map((item) => ({ ...item, id: String(item.id || item._id) }))
    .sort((a, b) => Number(isPending(b)) - Number(isPending(a)) || new Date(b.submittedAt) - new Date(a.submittedAt));
}

// The search looks at the student (ID, name, email), the course (code, name) and the advisor (name, email).
const searchText = (row) => [
  row.student?.studentId, row.student?.fullName, row.student?.gucEmail,
  row.course?.courseCode, row.course?.courseName,
  row.advisor?.fullName, row.advisor?.gucEmail,
].filter(Boolean).join(' | ').toLowerCase();

// The submission day as the date picker gives it (YYYY-MM-DD), in the viewer's time zone like the table shows it.
function submissionDay(row) {
  const date = new Date(row.submittedAt || row.createdAt);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export default function MandatoryRemovalRequestsPage({
  service = mandatoryCourseService,
}) {
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = useLocation().pathname;
  // Filters — search + status + advisor + submission date
  const [search, setSearch] = useSessionState(`${pathname}:search`, '');
  // A status in the URL (for example ?status=pending from the coordinator profile) pre-selects the filter.
  const [searchParams] = useSearchParams();
  const statusParam = searchParams.get('status') || '';
  const matchStatus = (value) =>
    STATUSES.find((s) => s.value.toLowerCase() === value.toLowerCase())?.value || '';
  // A ?status= link (dashboard) wins over the saved status; without one the saved status is kept.
  const [status, setStatus] = useSessionState(`${pathname}:status`, '', statusParam ? matchStatus(statusParam) : undefined);
  useEffect(() => {
    if (statusParam) setStatus(matchStatus(statusParam));
  }, [statusParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const [advisor, setAdvisor] = useSessionState(`${pathname}:advisor`, '');
  const [date, setDate] = useSessionState(`${pathname}:date`, '');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  // The drawer opens with the applied (possibly restored) filters ticked.
  const [draftFilters, setDraftFilters] = useState(() => ({
    advisor: advisor ? [advisor] : [],
    status: status ? [status] : [],
  }));

  // Load advisors directory for filter dropdown
  useEffect(() => {
    let cancelled = false;
    service.getAdvisors()
      .then((data) => {
        if (!cancelled) setAdvisors(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        console.error('Failed to load advisors for filter dropdown', err);
      });
    return () => { cancelled = true; };
  }, [service]);

  // The list is loaded once; searching and filtering then work on it in the browser, so the table never
  // goes back to the loading state while filtering.
  useEffect(() => {
    let cancelled = false;
    loadAllRequests(service)
      .then((list) => {
        if (!cancelled) setRequests(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Could not load mandatory course removal requests.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [service]);

  const visibleRequests = useMemo(() => {
    const query = search.trim().toLowerCase();
    return requests.filter((row) =>
      (!query || searchText(row).includes(query))
      && (!status || String(row.status).toUpperCase() === status)
      && (!advisor || String(row.advisor?.advisorId || '') === advisor)
      && (!date || submissionDay(row) === date));
  }, [requests, search, status, advisor, date]);

  const hasFilters = Boolean(search || status || advisor || date);

  const activeFilterCount = (search.trim() ? 1 : 0) + (Boolean(status) ? 1 : 0) + (Boolean(advisor) ? 1 : 0);

  const advisorOptions = useMemo(
    () => advisors.map((a) => ({
      value: a._id,
      label: a.user?.fullName || a.user?.email || a.name || 'Advisor',
    })),
    [advisors]
  );

  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setAdvisor('');
    setDate('');
    setDraftFilters({ advisor: [], status: [] });
  };

  const filterGroups = [
    ...(advisorOptions.length
      ? [
          {
            key: 'advisor',
            label: 'Advisor',
            options: advisorOptions.map((a) => ({ label: a.label, value: a.value })),
          },
        ]
      : []),
    {
      key: 'status',
      label: 'Status',
      options: STATUSES.map((s) => ({ label: s.label, value: s.value })),
    },
  ];

  const appliedFilters = {
    advisor: advisor ? [advisor] : [],
    status: status ? [status] : [],
  };

  const canApplyFilters =
    JSON.stringify([...draftFilters.advisor].sort()) !== JSON.stringify(appliedFilters.advisor.slice().sort()) ||
    JSON.stringify([...draftFilters.status].sort()) !== JSON.stringify(appliedFilters.status.slice().sort());

  const handleToggleFilters = (key, value) => {
    // One value per group: ticking another replaces it, ticking it again clears it.
    setDraftFilters((prev) => ({ ...prev, [key]: (prev[key] || []).includes(value) ? [] : [value] }));
  };

  const handleApplyFilters = () => {
    const advisorValue = draftFilters.advisor?.[0];
    const statusValue = draftFilters.status?.[0];
    setAdvisor(advisorValue || '');
    setStatus(statusValue || '');
    setIsFilterPanelOpen(false);
  };

  const handleCloseFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setDraftFilters({
      advisor: advisor ? [advisor] : [],
      status: status ? [status] : [],
    });
  };

  const handleClearFiltersDraft = () => setDraftFilters({ advisor: [], status: [] });

  // 5 table columns: Student, Student ID, Advisor, Submitted At, Status (Course and Reason removed)
  const columns = useMemo(() => [
    {
      key: 'student',
      title: 'Student',
      render: (_, row) => (
        <span className="slot-requests__name mandatory-removal-requests-page__span-1">
          {row.student?.fullName || '—'}
        </span>
      ),
    },
    {
      key: 'studentId',
      title: 'Student ID',
      render: (_, row) => row.student?.studentId || '—',
    },
    {
      key: 'advisor',
      title: 'Advisor',
      render: (_, row) => row.advisor?.fullName || '—',
    },
    {
      key: 'submittedAt',
      title: 'Submitted At',
      render: (_, row) => formatDate(row.submittedAt),
    },
    {
      key: 'status',
      title: 'Status',
      render: (_, row) => <MandatoryRemovalStatus status={row.status}/>,
    },
  ], []);

  return (
    <div className="slot-requests">
      {error && <Notice variant="error">{error}</Notice>}

      <section
        className="admin-students__filters admin-students__filters--students filter-bar"
        aria-label="Mandatory course removal request filters"
      >
        <div className="admin-students__search filter-bar__field filter-bar__field--grow">
          <label htmlFor="mandatory-search">Search Requests</label>
          <SearchBar
            id="mandatory-search"
            value={search}
            onChange={setSearch}
            placeholder="Search student ID, course code, advisor or email"
          />
        </div>

        <div className="filter-bar__field filter-bar__field--date">
          <label htmlFor="mandatory-date">Submission Date</label>
          <DatePicker
            id="mandatory-date"
            ariaLabel="Submission date"
            value={date}
            onChange={setDate}
          />
        </div>

        <div className="admin-students__filter-actions filter-bar__actions">
          <FilterTrigger count={activeFilterCount} onClick={() => { setDraftFilters(appliedFilters); setIsFilterPanelOpen(true); }}/>
        </div>
      </section>

      <FilterDrawer
        isOpen={isFilterPanelOpen}
        onClose={handleCloseFilterPanel}
        groups={filterGroups}
        selected={draftFilters}
        onToggle={handleToggleFilters}
        onApply={handleApplyFilters}
        onClear={handleClearFiltersDraft}
        canApply={canApplyFilters}
      />

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {search.trim() && (
            <span className="active-filters__chip">
              Search: {search.trim()}
              <button type="button" aria-label="Remove search filter" onClick={() => setSearch('')}>×</button>
            </span>
          )}
          {advisor && (
            <span className="active-filters__chip">
              Advisor: {advisorOptions.find((a) => a.value === advisor)?.label || advisor}
              <button type="button" aria-label="Remove advisor filter" onClick={() => setAdvisor('')}>×</button>
            </span>
          )}
          {status && (
            <span className="active-filters__chip">
              Status: {STATUSES.find((s) => s.value === status)?.label || status}
              <button type="button" aria-label="Remove status filter" onClick={() => setStatus('')}>×</button>
            </span>
          )}
          {date && (
            <span className="active-filters__chip">
              Date: {formatDate(`${date}T00:00:00`)}
              <button type="button" aria-label="Remove date filter" onClick={() => setDate('')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearFilters}>
            Clear All
          </button>
        </div>
      )}

      {/* Results Table (matching Students List — rendered directly with admin-students__table, not on a card) */}
      {loading ? (
        <div className="mandatory-removal-requests-page__div-1">
          <StateBlock>Loading mandatory course removal requests…</StateBlock>
        </div>
      ) : (
        <Table
          columns={columns}
          data={visibleRequests}
          keyField="id"
          className="admin-students__table"
          emptyMessage={hasFilters
            ? 'No mandatory course removal requests match the current filters.'
            : 'No mandatory course removal requests found.'}
          onRowClick={(row) => navigate(`/coordinator/requests/mandatory-removal/${row.id}`)}
        />
      )}
    </div>
  );
}
