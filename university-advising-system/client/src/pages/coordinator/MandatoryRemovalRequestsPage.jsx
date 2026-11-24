import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Notice, StateBlock } from '../../components/administrator/ui';
import Table from '../../components/common/Table/Table';
import SearchBar from '../../components/common/SearchBar/SearchBar';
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
];

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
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
    date: date ? [date] : [],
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

  const fetchRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (search.trim()) params.q = search.trim();
      if (status) params.status = status;
      if (advisor) params.advisorId = advisor;
      if (date) params.date = date;

      const res = await service.getMandatoryRemovalRequests(params);
      const list = Array.isArray(res) ? res : (res?.items || []);

      const normalizedList = list.map((item) => ({
        ...item,
        id: String(item.id || item._id),
      }));

      // Pending first, then newest submission
      const sorted = [...normalizedList].sort((a, b) => {
        const isAPending = a.status === 'PENDING' || a.status === 'Pending';
        const isBPending = b.status === 'PENDING' || b.status === 'Pending';
        if (isAPending && !isBPending) return -1;
        if (!isAPending && isBPending) return 1;
        return new Date(b.submittedAt) - new Date(a.submittedAt);
      });
      setRequests(sorted);
      return sorted;
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load mandatory course removal requests.');
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, advisor, date]);

  const hasFilters = Boolean(search || status || advisor || date);

  const activeFilterCount = (search.trim() ? 1 : 0) + (Boolean(status) ? 1 : 0) + (Boolean(advisor) ? 1 : 0) + (Boolean(date) ? 1 : 0);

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
    setDraftFilters({ advisor: [], status: [], date: [] });
  };

  const dateOptions = useMemo(() => {
    const seen = new Set();
    const options = [{ label: 'Any submission date', value: '' }];
    (requests || []).forEach((req) => {
      const raw = req.submittedAt || req.createdAt;
      if (!raw) return;
      const value = String(raw).slice(0, 10);
      if (value && !seen.has(value)) {
        seen.add(value);
        options.push({ label: formatDate(value), value });
      }
    });
    return options;
  }, [requests]);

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
    {
      key: 'date',
      label: 'Submission Date',
      options: dateOptions,
    },
  ];

  const appliedFilters = {
    advisor: advisor ? [advisor] : [],
    status: status ? [status] : [],
    date: date ? [date] : [],
  };

  const canApplyFilters =
    JSON.stringify([...draftFilters.advisor].sort()) !== JSON.stringify(appliedFilters.advisor.slice().sort()) ||
    JSON.stringify([...draftFilters.status].sort()) !== JSON.stringify(appliedFilters.status.slice().sort()) ||
    JSON.stringify([...draftFilters.date].sort()) !== JSON.stringify(appliedFilters.date.slice().sort());

  const handleToggleFilters = (key, value) => {
    setDraftFilters((prev) => {
      const list = prev[key] || [];
      const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
      return { ...prev, [key]: next };
    });
  };

  const handleApplyFilters = () => {
    const advisorValue = draftFilters.advisor?.[0];
    const statusValue = draftFilters.status?.[0];
    const dateValue = draftFilters.date?.[0];
    setAdvisor(advisorValue || '');
    setStatus(statusValue || '');
    setDate(dateValue || '');
    setIsFilterPanelOpen(false);
  };

  const handleCloseFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setDraftFilters({
      advisor: advisor ? [advisor] : [],
      status: status ? [status] : [],
      date: date ? [date] : [],
    });
  };

  const handleClearFiltersDraft = () => setDraftFilters({ advisor: [], status: [], date: [] });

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

        <div className="admin-students__filter-actions filter-bar__actions">
          <FilterTrigger count={activeFilterCount} onClick={() => setIsFilterPanelOpen(true)}/>
        </div>
      </section>

      <FilterDrawer
        isOpen={isFilterPanelOpen}
        onClose={handleCloseFilterPanel}
        groups={filterGroups}
        selected={appliedFilters}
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
              Date: {formatDate(date)}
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
      ) : requests.length === 0 ? (
        <div className="mandatory-removal-requests-page__div-1">
          <StateBlock as="p">
            {hasFilters
              ? 'No mandatory course removal requests match the current filters.'
              : 'No mandatory course removal requests found.'}
          </StateBlock>
        </div>
      ) : (
        <Table
          columns={columns}
          data={requests}
          keyField="id"
          className="admin-students__table"
          onRowClick={(row) => navigate(`/coordinator/requests/mandatory-removal/${row.id}`)}
        />
      )}
    </div>
  );
}
