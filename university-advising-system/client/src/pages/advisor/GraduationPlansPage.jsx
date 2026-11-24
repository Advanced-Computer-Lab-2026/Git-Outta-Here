import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import { graduationService } from '../../services/graduationService';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import StatusText from '../../components/common/StatusText/StatusText';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import { CreateIcon, EyeIcon, PenIcon, TrashIcon } from '../../components/common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { displayStatus, formatDate, isReturned, planSummary, studentName } from '../../utils/graduationFormat';
import '../administrator/adminUsers.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
import './GraduationPlansPage.css';
import { useSessionState } from '../../hooks/useSessionState';

// Reqs 103-107, 110: the advisor's senior advisees and the plans they created, with their private drafts.
const TABS = [['students', 'Eligible students'], ['plans', 'Submitted plans']];
// "No plan yet" only applies to the Eligible students tab, so the Submitted plans tab drops the first option.
const STATUS_OPTIONS = [
  { value: 'NONE', label: 'No plan yet' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'RETURNED', label: 'Returned' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
];
// Waiting for a decision is olive, accepted is green, rejected is red.
const TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger', draft: 'muted' };

const idOf = (value) => String(value?._id || value || '');
// The filter value of a plan: a returned draft is told apart from a plain draft, and no plan is its own value.
const planKey = (plan) => (!plan ? 'NONE' : isReturned(plan) ? 'RETURNED' : plan.status);

export default function AdvisorGraduationPlansPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'plans' ? 'plans' : 'students';
  const { showSuccess, showError } = useToast();

  const [students, setStudents] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search and applied status filter are kept for this tab, so opening a plan and coming back shows the same list.
  const [search, setSearch] = useSessionState('graduation-plans:advisor:search', '');
  const [statuses, setStatuses] = useSessionState('graduation-plans:advisor:statuses', []);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState([]);

  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [studentList, planResult] = await Promise.all([
        advisorService.getAdvisorStudents(),
        graduationService.getSubmittedPlans({ page: 1, limit: 100, includeDrafts: true }),
      ]);
      setStudents(Array.isArray(studentList) ? studentList : []);
      setPlans(Array.isArray(planResult?.items) ? planResult.items : []);
    } catch (err) {
      setError(
        err?.response?.status && err.response.status < 500
          ? err.response?.data?.message || 'The graduation plans could not be loaded.'
          : "Couldn't load the graduation plans. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changeTab = (next) => {
    setSearch('');
    setStatuses([]);
    setSearchParams(next === 'plans' ? { tab: 'plans' } : {});
  };

  // One row per senior advisee, with their plan when there is one.
  const studentRows = useMemo(
    () =>
      students
        .filter((student) => student.currentSemester >= 9 || student.advisingReason === 'Graduation')
        .map((student) => {
          const plan = plans.find((p) => idOf(p.student?._id || p.student) === idOf(student._id)) || null;
          return {
            id: student._id,
            student,
            plan,
            name: student.user?.fullName || student.fullName || 'N/A',
            studentCode: student.studentId || 'N/A',
            status: planKey(plan),
          };
        }),
    [students, plans]
  );

  const term = search.trim().toLocaleLowerCase();
  const visibleStudents = studentRows.filter(
    (row) =>
      (statuses.length === 0 || statuses.includes(row.status)) &&
      (!term || row.studentCode.toLowerCase().includes(term) || row.name.toLowerCase().includes(term))
  );
  const visiblePlans = plans.filter(
    (plan) =>
      (statuses.length === 0 || statuses.includes(planKey(plan))) &&
      (!term || [plan.student?.studentId, studentName(plan)].some((v) => String(v || '').toLowerCase().includes(term)))
  );

  const openNew = (student) => navigate(`/advisor/graduation-plans/new?student=${student._id}`);
  const openPlan = (plan) => navigate(`/advisor/graduation-plans/${plan._id}`);
  const openRow = (row) => (row.plan ? openPlan(row.plan) : openNew(row.student));

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await advisorService.deleteGraduationPlan(toDelete._id);
      showSuccess(`The draft plan of ${studentName(toDelete)} was deleted.`, 'Plan deleted');
      setToDelete(null);
      load();
    } catch (err) {
      setToDelete(null);
      showError(err.response?.data?.message || err.message || 'The plan could not be deleted.', 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  // Icons are always visible: create (no plan), edit and delete (a draft), view (everything else).
  const rowActions = (plan, student, name) => {
    const editable = plan && plan.status === 'DRAFT';
    return (
      <div className="grad-plans__row-actions">
        {!plan && student && (
          <button type="button" className="icon-btn" title="Create plan" aria-label={`Create a graduation plan for ${name}`} onClick={() => openNew(student)}>
            <CreateIcon />
          </button>
        )}
        {plan && (
          <button
            type="button"
            className="icon-btn"
            title={editable ? 'Edit plan' : 'View plan'}
            aria-label={`${editable ? 'Edit' : 'View'} the graduation plan of ${name}`}
            onClick={() => openPlan(plan)}
          >
            {editable ? <PenIcon /> : <EyeIcon />}
          </button>
        )}
        {editable && (
          <button type="button" className="icon-btn is-danger" title="Delete draft" aria-label={`Delete the draft plan of ${name}`} onClick={() => setToDelete(plan)}>
            <TrashIcon />
          </button>
        )}
      </div>
    );
  };

  const statusCell = (plan) => {
    if (!plan) return <StatusText tone="muted">No plan yet</StatusText>;
    const shown = displayStatus(plan);
    return <StatusText tone={TONES[shown.tone] || 'muted'}>{shown.label}</StatusText>;
  };

  const studentColumns = [
    { key: 'name', title: 'Student' },
    { key: 'studentCode', title: 'Student ID', nowrap: true },
    { key: 'major', title: 'Major and Semester', nowrap: true, render: (_, row) => `${row.student.major || 'CS'} · Semester ${row.student.currentSemester ?? '—'}` },
    { key: 'status', title: 'Plan Status', nowrap: true, render: (_, row) => statusCell(row.plan) },
    { key: 'credits', title: 'Remaining Credits', nowrap: true, render: (_, row) => (row.plan ? `${row.plan.totalRemainingCredits ?? 0} hrs` : '—') },
    { key: 'actions', title: 'Actions', nowrap: true, render: (_, row) => rowActions(row.plan, row.student, row.name) },
  ];

  const planColumns = [
    { key: 'student', title: 'Student', render: (_, plan) => studentName(plan) },
    { key: 'studentId', title: 'Student ID', nowrap: true, render: (_, plan) => plan.student?.studentId || '—' },
    { key: 'plan', title: 'Plan', render: (_, plan) => planSummary(plan).headline },
    { key: 'submitted', title: 'Submitted', nowrap: true, render: (_, plan) => formatDate(plan.submittedOn || plan.submittedAt) },
    { key: 'status', title: 'Status', nowrap: true, render: (_, plan) => statusCell(plan) },
    { key: 'actions', title: 'Actions', nowrap: true, render: (_, plan) => rowActions(plan, null, studentName(plan)) },
  ];

  const filterOptions = tab === 'students' ? STATUS_OPTIONS : STATUS_OPTIONS.slice(1);
  const labelOf = (value) => STATUS_OPTIONS.find((o) => o.value === value)?.label || value;
  const canApply = JSON.stringify([...draft].sort()) !== JSON.stringify([...statuses].sort());
  const activeCount = (term ? 1 : 0) + statuses.length;
  const hasFilters = activeCount > 0;
  const clearAll = () => {
    setSearch('');
    setStatuses([]);
    setDraft([]);
  };

  return (
    <div className="admin-users">
      <div className="grad-plans__tabs" role="tablist" aria-label="Graduation plan lists">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`chip${tab === key ? ' is-active' : ''}`}
            onClick={() => changeTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="slot-requests__filters filter-bar" aria-label="Graduation plan filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="graduation-plan-search">Search</label>
          <input
            id="graduation-plan-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID or name"
            autoComplete="off"
          />
        </div>
        <div className="filter-bar__actions">
          <FilterTrigger count={activeCount} onClick={() => { setDraft([...statuses]); setFiltersOpen(true); }} />
        </div>
      </section>

      <FilterDrawer
        isOpen={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        groups={[{ key: 'status', label: 'Plan Status', options: filterOptions }]}
        selected={{ status: draft }}
        onToggle={(_, value) => setDraft((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]))}
        onApply={() => { setStatuses(draft); setFiltersOpen(false); }}
        onClear={() => setDraft([])}
        canApply={canApply}
      />

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {term && (
            <span className="active-filters__chip">
              Search: {search.trim()}
              <button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button>
            </span>
          )}
          {statuses.map((value) => (
            <span key={value} className="active-filters__chip">
              Status: {labelOf(value)}
              <button type="button" aria-label={`Remove status filter ${labelOf(value)}`} onClick={() => setStatuses(statuses.filter((v) => v !== value))}>×</button>
            </span>
          ))}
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
        <div className="admin-users__loading">Loading graduation plans…</div>
      ) : tab === 'students' ? (
        <Table
          columns={studentColumns}
          data={visibleStudents}
          keyField="id"
          emptyMessage={hasFilters ? 'No students match the current search and filters.' : 'No eligible senior advising students found.'}
          rowTitle={(row) => `Open the graduation plan of ${row.name}`}
          onRowClick={openRow}
        />
      ) : (
        <Table
          columns={planColumns}
          data={visiblePlans}
          keyField="_id"
          emptyMessage={hasFilters ? 'No graduation plans match the current search and filters.' : 'No graduation plans yet. Create one from the Eligible students tab.'}
          rowTitle={(plan) => `Open the graduation plan of ${studentName(plan)}`}
          onRowClick={openPlan}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          idPrefix="plan-delete"
          eyebrow="Graduation Plans"
          title="Delete this draft plan?"
          description={`The draft graduation plan of ${studentName(toDelete)} will be permanently removed. This cannot be undone.`}
          tone="danger"
          confirmLabel={deleting ? 'Deleting…' : 'Delete Plan'}
          busy={deleting}
          onCancel={() => setToDelete(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}
