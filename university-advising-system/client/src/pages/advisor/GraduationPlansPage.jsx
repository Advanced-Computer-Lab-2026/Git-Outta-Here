import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import { graduationService } from '../../services/graduationService';
import Table from '../../components/common/Table/Table';
import Filter from '../../components/common/Filter/Filter';
import StatusText from '../../components/common/StatusText/StatusText';
import { displayStatus, formatDate, isReturned, planSummary, studentName } from '../../utils/graduationFormat';
import '../administrator/adminUsers.css';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
import './GraduationPlansPage.css';
import { useSessionState } from '../../hooks/useSessionState';

// Reqs 103-107, 110: the advisor's senior advisees and the plans they created, with their private drafts.
// A row opens its plan (or a new one for a student without a plan); drafts are edited and deleted on the plan page.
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

  const [students, setStudents] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search and status are kept for this tab, so opening a plan and coming back shows the same list.
  const [search, setSearch] = useSessionState('graduation-plans:advisor:search', '');
  const [status, setStatus] = useSessionState('graduation-plans:advisor:status', '');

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
    setStatus('');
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
      (!status || row.status === status) &&
      (!term || row.studentCode.toLowerCase().includes(term) || row.name.toLowerCase().includes(term))
  );
  const visiblePlans = plans.filter(
    (plan) =>
      (!status || planKey(plan) === status) &&
      (!term || [plan.student?.studentId, studentName(plan)].some((v) => String(v || '').toLowerCase().includes(term)))
  );

  const openNew = (student) => navigate(`/advisor/graduation-plans/new?student=${student._id}`);
  const openPlan = (plan) => navigate(`/advisor/graduation-plans/${plan._id}`);
  const openRow = (row) => (row.plan ? openPlan(row.plan) : openNew(row.student));

  const statusCell = (plan) => {
    if (!plan) return <StatusText tone="muted">No plan yet</StatusText>;
    const shown = displayStatus(plan);
    return <StatusText tone={TONES[shown.tone] || 'muted'}>{shown.label}</StatusText>;
  };

  const studentColumns = [
    { key: 'name', title: 'Student' },
    { key: 'studentCode', title: 'Student ID', nowrap: true },
    { key: 'major', title: 'Major', nowrap: true, render: (_, row) => row.student.major || 'CS' },
    { key: 'semester', title: 'Semester', nowrap: true, render: (_, row) => (row.student.currentSemester != null ? `Semester ${row.student.currentSemester}` : '—') },
    { key: 'status', title: 'Plan Status', nowrap: true, render: (_, row) => statusCell(row.plan) },
  ];

  const planColumns = [
    { key: 'student', title: 'Student', render: (_, plan) => studentName(plan) },
    { key: 'studentId', title: 'Student ID', nowrap: true, render: (_, plan) => plan.student?.studentId || '—' },
    { key: 'plan', title: 'Plan', render: (_, plan) => planSummary(plan).headline },
    { key: 'submitted', title: 'Submitted', nowrap: true, render: (_, plan) => formatDate(plan.submittedOn || plan.submittedAt) },
    { key: 'status', title: 'Status', nowrap: true, render: (_, plan) => statusCell(plan) },
  ];

  const statusFilterOptions = [{ value: '', label: 'All' }, ...(tab === 'students' ? STATUS_OPTIONS : STATUS_OPTIONS.slice(1))];
  const hasFilters = Boolean(term || status);

  return (
    <div className="admin-users">
      <div className="acct-page">
        <div className="acct-tabs grad-plans__tabs" role="tablist" aria-label="Graduation plan lists">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              tabIndex={tab === key ? 0 : -1}
              className={`acct-tab${tab === key ? ' is-active' : ''}`}
              onClick={() => changeTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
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
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Status"
          options={statusFilterOptions}
          selected={status}
          onChange={setStatus}
        />
      </section>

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
    </div>
  );
}
