import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import StatusText from '../../components/common/StatusText/StatusText';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import { CreateIcon } from '../../components/common/Icons/Icons';
import { EXIT_EXAM_META, formatDate } from '../../utils/graduationFormat';
import { useSessionState } from '../../hooks/useSessionState';
import { useAdvisingDeadline } from '../../hooks/useAdvisingDeadline';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import '../administrator/adminUsers.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';

// Req. 108, 109: the exit exam requests of this advisor's students. Only students who have a graduation plan are listed.
// A row opens the request; the create icon at the end of the filter bar opens the new request page.
// Pending requests come first, then the newest.

const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED'];
// Pending waits (olive), approved is done (green), rejected is red.
const STATUS_TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger' };

const asList = (value) => (Array.isArray(value) ? value : value?.data || []);

export default function AdvisorExitExamRequestsPage() {
  const navigate = useNavigate();
  // Reqs. 16, 17: after the active term's advising deadline no new exit exam request can be created.
  const advisingDeadline = useAdvisingDeadline();
  const [requests, setRequests] = useState([]);
  const [studentsWithPlans, setStudentsWithPlans] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useSessionState('advisor:exitExams:search', '');
  const [status, setStatus] = useSessionState('advisor:exitExams:status', '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [requestList, planList] = await Promise.all([advisorService.getExitExamRequests(), advisorService.getGraduationPlans()]);
      setRequests(asList(requestList));
      setStudentsWithPlans(new Set(asList(planList).map((p) => String(p.student?._id || p.student))));
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not load the exit exam requests. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visibleRequests = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return requests
      .filter((request) => {
        if (!studentsWithPlans.has(String(request.student?._id || request.student))) return false;
        if (status && request.status !== status) return false;
        if (!term) return true;
        return [request.student?.studentId, request.student?.user?.fullName, request.courseCode]
          .some((value) => String(value || '').toLocaleLowerCase().includes(term));
      })
      .sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [requests, studentsWithPlans, search, status]);

  const filterGroups = [
    { key: 'status', label: 'Decision Status', options: STATUS_OPTIONS.map((value) => ({ value, label: EXIT_EXAM_META[value].label })) },
  ];
  const applied = status ? [status] : [];
  const canApply = JSON.stringify([...draft].sort()) !== JSON.stringify([...applied].sort());
  const activeCount = (search.trim() ? 1 : 0) + (status ? 1 : 0);
  const hasFilters = activeCount > 0;
  const clearAll = () => {
    setSearch('');
    setStatus('');
    setDraft([]);
  };

  const columns = [
    { key: 'student', title: 'Student', render: (_, request) => request.student?.user?.fullName || 'N/A' },
    { key: 'studentId', title: 'Student ID', nowrap: true, render: (_, request) => request.student?.studentId || '—' },
    { key: 'courseCode', title: 'Course', nowrap: true, render: (_, request) => request.courseCode || request.course?.courseCode || '—' },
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
      {advisingDeadline.passed && (
        <DeadlineNotice>{`The advising deadline${advisingDeadline.termName ? ` for ${advisingDeadline.termName}` : ''} has passed. New exit exam requests can no longer be created.`}</DeadlineNotice>
      )}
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
          <FilterTrigger count={activeCount} onClick={() => { setDraft([...applied]); setFiltersOpen(true); }} />
          <button
            type="button"
            className="icon-btn filter-bar__icon-btn"
            title={advisingDeadline.passed ? 'The advising deadline has passed' : 'Request exit exam'}
            aria-label="Request an exit exam for a student"
            disabled={advisingDeadline.passed}
            onClick={() => navigate('/advisor/requests/exit-exams/new')}
          >
            <CreateIcon />
          </button>
        </div>
      </section>

      <FilterDrawer
        isOpen={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        groups={filterGroups}
        selected={{ status: draft }}
        onToggle={(_, value) => setDraft((prev) => (prev.includes(value) ? [] : [value]))}
        onApply={() => { setStatus(draft[0] || ''); setFiltersOpen(false); }}
        onClear={() => setDraft([])}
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
          <button type="button" className="active-filters__clear" onClick={clearAll}>Clear All</button>
        </div>
      )}

      <MessageSlot inline />
      {error ? (
        <div className="admin-users__load-error" role="alert">
          <p>{error}</p>
          <button type="button" className="admin-users__action" onClick={load}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="admin-users__loading">Loading exit exam requests…</div>
      ) : (
        <Table
          columns={columns}
          data={visibleRequests}
          keyField="_id"
          emptyMessage={hasFilters ? 'No exit exam requests match the current search and filters.' : 'No exit exam requests found for students with a graduation plan.'}
          rowTitle={(request) => `Open the exit exam request of ${request.student?.user?.fullName || 'the student'}`}
          onRowClick={(request) => navigate(`/advisor/requests/exit-exams/${request._id}`)}
        />
      )}
    </div>
  );
}
