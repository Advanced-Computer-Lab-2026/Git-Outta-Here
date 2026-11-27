// import React, { useCallback, useEffect, useMemo, useState } from 'react';
// import { useNavigate } from 'react-router-dom';
// import { graduationService } from '../../services/graduationService';
// import Table from '../../components/common/Table/Table';
// import MessageSlot from '../../components/common/Toast/MessageSlot';
// import StatusText from '../../components/common/StatusText/StatusText';
// import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
// import { STATUS_META, advisorName, formatDate, planSummary, studentName } from '../../utils/graduationFormat';
// import '../administrator/adminUsers.css';
// import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
// import { useSessionState } from '../../hooks/useSessionState';

// // Req. 110, 111, 112: every submitted graduation plan (private drafts never appear), searchable by student ID or
// // advisor name / GUC email, filterable by status, advisor and submission date. A row opens the plan (Req. 113).
// // A rejected plan is the advisor's private draft again, so each rejection is listed as a read-only "Rejected" record of
// // the plan as it was rejected, beside any later Submitted plan.

// const STATUS_OPTIONS = ['SUBMITTED', 'ACCEPTED', 'REJECTED'];
// // Waiting for a decision is olive, accepted is green, rejected is red.
// const STATUS_TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger', draft: 'muted' };

// // The date a plan was submitted, as YYYY-MM-DD in the viewer's day.
// const submittedDay = (plan) => {
//   const raw = plan.submittedOn || plan.submittedAt || plan.updatedAt;
//   const date = raw ? new Date(raw) : null;
//   if (!date || Number.isNaN(date.getTime())) return '';
//   const pad = (n) => String(n).padStart(2, '0');
//   return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
// };

// const EMPTY_DRAFT = { status: [], advisor: [], date: [] };

// export default function GraduationPlansPage() {
//   const navigate = useNavigate();
//   const [plans, setPlans] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState('');

//   const [search, setSearch] = useSessionState('coordinator:graduationPlans:search', '');
//   const [status, setStatus] = useSessionState('coordinator:graduationPlans:status', '');
//   const [advisor, setAdvisor] = useSessionState('coordinator:graduationPlans:advisor', '');
//   const [date, setDate] = useSessionState('coordinator:graduationPlans:date', '');
//   const [filtersOpen, setFiltersOpen] = useState(false);
//   const [draft, setDraft] = useState(EMPTY_DRAFT);

//   const load = useCallback(async (silent = false) => {
//     if (!silent) {
//       setLoading(true);
//       setError('');
//     }
//     try {
//       // The server caps a page at 100 plans; the list is filtered here so every filter reacts at once.
//       const [data, rejected] = await Promise.all([
//         graduationService.getSubmittedPlans({ page: 1, limit: 100 }),
//         graduationService.getRejectedRecords(),
//       ]);
//       const submitted = Array.isArray(data?.items) ? data.items : [];
//       const records = Array.isArray(rejected?.items) ? rejected.items : [];
//       setPlans([...submitted, ...records].sort((a, b) => new Date(b.submittedOn || b.submittedAt || b.updatedAt || 0) - new Date(a.submittedOn || a.submittedAt || a.updatedAt || 0)));
//       setError('');
//     } catch (err) {
//       if (!silent) {
//         setError(
//           err?.response?.status && err.response.status < 500
//             ? err.response?.data?.message || 'The plans could not be loaded.'
//             : "Couldn't load the graduation plans. Check your connection and try again."
//         );
//       }
//     } finally {
//       if (!silent) setLoading(false);
//     }
//   }, []);

//   useEffect(() => {
//     load(false);
//   }, [load]);

//   // A plan submitted while the page is open appears when the coordinator comes back to it.
//   useEffect(() => {
//     const refresh = () => { if (document.visibilityState === 'visible') load(true); };
//     const interval = window.setInterval(refresh, 15000);
//     window.addEventListener('focus', refresh);
//     document.addEventListener('visibilitychange', refresh);
//     return () => {
//       window.clearInterval(interval);
//       window.removeEventListener('focus', refresh);
//       document.removeEventListener('visibilitychange', refresh);
//     };
//   }, [load]);

//   const advisorOptions = useMemo(() => {
//     const byId = new Map();
//     plans.forEach((plan) => {
//       const id = String(plan.advisor?._id || plan.advisor || '');
//       if (id && !byId.has(id)) byId.set(id, advisorName(plan));
//     });
//     return [...byId.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
//   }, [plans]);

//   const dateOptions = useMemo(() => {
//     const days = [...new Set(plans.map(submittedDay).filter(Boolean))].sort().reverse();
//     return days.map((day) => ({ value: day, label: formatDate(`${day}T12:00:00`) }));
//   }, [plans]);

//   const visiblePlans = useMemo(() => {
//     const term = search.trim().toLocaleLowerCase();
//     return plans.filter((plan) => {
//       if (status && plan.status !== status) return false;
//       if (advisor && String(plan.advisor?._id || plan.advisor || '') !== advisor) return false;
//       if (date && submittedDay(plan) !== date) return false;
//       if (!term) return true;
//       return [plan.student?.studentId, studentName(plan), advisorName(plan), plan.advisor?.user?.email]
//         .some((value) => String(value || '').toLocaleLowerCase().includes(term));
//     });
//   }, [plans, search, status, advisor, date]);

//   const filterGroups = [
//     { key: 'status', label: 'Status', options: STATUS_OPTIONS.map((value) => ({ value, label: STATUS_META[value].label })) },
//     { key: 'advisor', label: 'Advisor', options: advisorOptions },
//     { key: 'date', label: 'Submission Date', options: dateOptions },
//   ];
//   const applied = { status: status ? [status] : [], advisor: advisor ? [advisor] : [], date: date ? [date] : [] };
//   const canApply = ['status', 'advisor', 'date'].some(
//     (key) => JSON.stringify([...draft[key]].sort()) !== JSON.stringify([...applied[key]].sort())
//   );
//   const activeCount = (search.trim() ? 1 : 0) + (status ? 1 : 0) + (advisor ? 1 : 0) + (date ? 1 : 0);
//   const hasFilters = activeCount > 0;

//   const toggleDraft = (key, value) => {
//     setDraft((prev) => {
//       const list = prev[key] || [];
//       return { ...prev, [key]: list.includes(value) ? list.filter((item) => item !== value) : [value] };
//     });
//   };
//   const applyFilters = () => {
//     setStatus(draft.status[0] || '');
//     setAdvisor(draft.advisor[0] || '');
//     setDate(draft.date[0] || '');
//     setFiltersOpen(false);
//   };
//   const closeFilters = () => {
//     setFiltersOpen(false);
//     setDraft({ status: applied.status, advisor: applied.advisor, date: applied.date });
//   };
//   const clearAll = () => {
//     setSearch('');
//     setStatus('');
//     setAdvisor('');
//     setDate('');
//     setDraft(EMPTY_DRAFT);
//   };

//   const columns = [
//     { key: 'student', title: 'Student', render: (_, plan) => studentName(plan) },
//     { key: 'studentId', title: 'Student ID', nowrap: true, render: (_, plan) => plan.student?.studentId || '—' },
//     { key: 'advisor', title: 'Advisor', render: (_, plan) => advisorName(plan) },
//     {
//       key: 'plan',
//       title: 'Plan',
//       render: (_, plan) => (plan.isDecisionRecord && !plan.hasSnapshot ? '—' : planSummary(plan).headline),
//     },
//     {
//       key: 'submitted',
//       title: 'Submitted',
//       nowrap: true,
//       render: (_, plan) => formatDate(plan.isDecisionRecord ? plan.submittedAt : (plan.submittedOn || plan.submittedAt || plan.updatedAt)),
//     },
//     {
//       key: 'status',
//       title: 'Status',
//       nowrap: true,
//       render: (_, plan) => {
//         const meta = STATUS_META[plan.status] || { label: plan.status, tone: 'draft' };
//         return <StatusText tone={STATUS_TONES[meta.tone] || 'muted'}>{meta.label}</StatusText>;
//       },
//     },
//   ];

//   return (
//     <div className="admin-users">
//       <section className="slot-requests__filters filter-bar" aria-label="Graduation plan filters">
//         <div className="filter-bar__field filter-bar__field--grow">
//           <label htmlFor="graduation-plan-search">Search</label>
//           <input
//             id="graduation-plan-search"
//             type="search"
//             value={search}
//             onChange={(event) => setSearch(event.target.value)}
//             placeholder="Student ID, advisor name or GUC email"
//             autoComplete="off"
//           />
//         </div>
//         <div className="filter-bar__actions">
//           <FilterTrigger count={activeCount} onClick={() => { setDraft({ ...applied }); setFiltersOpen(true); }} />
//         </div>
//       </section>

//       <FilterDrawer
//         isOpen={filtersOpen}
//         onClose={closeFilters}
//         groups={filterGroups}
//         selected={draft}
//         onToggle={toggleDraft}
//         onApply={applyFilters}
//         onClear={() => setDraft(EMPTY_DRAFT)}
//         canApply={canApply}
//       />

//       {hasFilters && (
//         <div className="active-filters" aria-label="Active filters">
//           {search.trim() && (
//             <span className="active-filters__chip">
//               Search: {search.trim()}
//               <button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button>
//             </span>
//           )}
//           {status && (
//             <span className="active-filters__chip">
//               Status: {STATUS_META[status]?.label}
//               <button type="button" aria-label="Remove status filter" onClick={() => setStatus('')}>×</button>
//             </span>
//           )}
//           {advisor && (
//             <span className="active-filters__chip">
//               Advisor: {advisorOptions.find((option) => option.value === advisor)?.label || 'Advisor'}
//               <button type="button" aria-label="Remove advisor filter" onClick={() => setAdvisor('')}>×</button>
//             </span>
//           )}
//           {date && (
//             <span className="active-filters__chip">
//               Submitted: {formatDate(`${date}T12:00:00`)}
//               <button type="button" aria-label="Remove date filter" onClick={() => setDate('')}>×</button>
//             </span>
//           )}
//           <button type="button" className="active-filters__clear" onClick={clearAll}>Clear All</button>
//         </div>
//       )}

//       <MessageSlot inline />
//       {error ? (
//         <div className="admin-users__load-error" role="alert">
//           <p>{error}</p>
//           <button type="button" className="admin-users__action" onClick={() => load(false)}>Try Again</button>
//         </div>
//       ) : loading ? (
//         <div className="admin-users__loading">Loading graduation plans…</div>
//       ) : (
//         <Table
//           columns={columns}
//           data={visiblePlans}
//           keyField="_id"
//           emptyMessage={
//             hasFilters
//               ? 'No graduation plans match the current search and filters.'
//               : 'No graduation plans have been submitted yet. A plan appears here when an advisor submits it.'
//           }
//           rowTitle={(plan) => `Open the graduation plan of ${studentName(plan)}`}
//           onRowClick={(plan) => navigate(`/coordinator/graduation-plans/${plan._id}`)}
//         />
//       )}
//     </div>
//   );
// }


















import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { graduationService } from '../../services/graduationService';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import StatusText from '../../components/common/StatusText/StatusText';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import DatePicker from '../../components/common/DatePicker/DatePicker';
import InteractiveLoadingScreen from '../../components/common/LoadingScreen/InteractiveLoadingScreen';
import { STATUS_META, advisorName, formatDate, planSummary, studentName } from '../../utils/graduationFormat';
import '../administrator/adminUsers.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
import { useSessionState } from '../../hooks/useSessionState';

// Req. 110, 111, 112: every submitted graduation plan (private drafts never appear), searchable by student ID or
// advisor name / GUC email, filterable by status and advisor (in the filter drawer) and by submission date (a date
// picker beside the search). A row opens the plan (Req. 113).
// A rejected plan is the advisor's private draft again, so each rejection is listed as a read-only "Rejected" record of
// the plan as it was rejected, beside any later Submitted plan.

const STATUS_OPTIONS = ['SUBMITTED', 'ACCEPTED', 'REJECTED'];
// Waiting for a decision is olive, accepted is green, rejected is red.
const STATUS_TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger', draft: 'muted' };

// The date a plan was submitted, as YYYY-MM-DD in the viewer's day.
const submittedDay = (plan) => {
  const raw = plan.submittedOn || plan.submittedAt || plan.updatedAt;
  const date = raw ? new Date(raw) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const EMPTY_DRAFT = { status: [], advisor: [] };

export default function GraduationPlansPage() {
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showLoader, setShowLoader] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useSessionState('coordinator:graduationPlans:search', '');
  const [status, setStatus] = useSessionState('coordinator:graduationPlans:status', '');
  const [advisor, setAdvisor] = useSessionState('coordinator:graduationPlans:advisor', '');
  const [date, setDate] = useSessionState('coordinator:graduationPlans:date', '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setShowLoader(true);
      setError('');
    }
    try {
      // The server caps a page at 100 plans; the list is filtered here so every filter reacts at once.
      const [data, rejected] = await Promise.all([
        graduationService.getSubmittedPlans({ page: 1, limit: 100 }),
        graduationService.getRejectedRecords(),
      ]);
      const submitted = Array.isArray(data?.items) ? data.items : [];
      const records = Array.isArray(rejected?.items) ? rejected.items : [];
      setPlans([...submitted, ...records].sort((a, b) => new Date(b.submittedOn || b.submittedAt || b.updatedAt || 0) - new Date(a.submittedOn || a.submittedAt || a.updatedAt || 0)));
      setError('');
    } catch (err) {
      if (!silent) {
        setError(
          err?.response?.status && err.response.status < 500
            ? err.response?.data?.message || 'The plans could not be loaded.'
            : "Couldn't load the graduation plans. Check your connection and try again."
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  // A plan submitted while the page is open appears when the coordinator comes back to it.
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
    plans.forEach((plan) => {
      const id = String(plan.advisor?._id || plan.advisor || '');
      if (id && !byId.has(id)) byId.set(id, advisorName(plan));
    });
    return [...byId.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [plans]);

  const visiblePlans = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return plans.filter((plan) => {
      if (status && plan.status !== status) return false;
      if (advisor && String(plan.advisor?._id || plan.advisor || '') !== advisor) return false;
      if (date && submittedDay(plan) !== date) return false;
      if (!term) return true;
      return [plan.student?.studentId, studentName(plan), advisorName(plan), plan.advisor?.user?.email]
        .some((value) => String(value || '').toLocaleLowerCase().includes(term));
    });
  }, [plans, search, status, advisor, date]);

  const filterGroups = [
    { key: 'status', label: 'Status', options: STATUS_OPTIONS.map((value) => ({ value, label: STATUS_META[value].label })) },
    { key: 'advisor', label: 'Advisor', options: advisorOptions },
  ];
  const applied = { status: status ? [status] : [], advisor: advisor ? [advisor] : [] };
  const canApply = ['status', 'advisor'].some(
    (key) => JSON.stringify([...draft[key]].sort()) !== JSON.stringify([...applied[key]].sort())
  );
  // The badge of the Filters button counts what the bar does not show; the date has its own picker, as on the
  // mandatory removal requests page.
  const activeCount = (search.trim() ? 1 : 0) + (status ? 1 : 0) + (advisor ? 1 : 0);
  const hasFilters = activeCount > 0 || Boolean(date);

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
    setDate('');
    setDraft(EMPTY_DRAFT);
  };

  const columns = [
    { key: 'student', title: 'Student', render: (_, plan) => studentName(plan) },
    { key: 'studentId', title: 'Student ID', nowrap: true, render: (_, plan) => plan.student?.studentId || '—' },
    { key: 'advisor', title: 'Advisor', render: (_, plan) => advisorName(plan) },
    {
      key: 'plan',
      title: 'Plan',
      render: (_, plan) => (plan.isDecisionRecord && !plan.hasSnapshot ? '—' : planSummary(plan).headline),
    },
    {
      key: 'submitted',
      title: 'Submitted',
      nowrap: true,
      render: (_, plan) => formatDate(plan.isDecisionRecord ? plan.submittedAt : (plan.submittedOn || plan.submittedAt || plan.updatedAt)),
    },
    {
      key: 'status',
      title: 'Status',
      nowrap: true,
      render: (_, plan) => {
        const meta = STATUS_META[plan.status] || { label: plan.status, tone: 'draft' };
        return <StatusText tone={STATUS_TONES[meta.tone] || 'muted'}>{meta.label}</StatusText>;
      },
    },
  ];

  // if (showLoader) {
  //   return (
  //     <div className="admin-users">
  //       <InteractiveLoadingScreen
  //         isReady={!loading}
  //         onSkip={() => setShowLoader(false)}
  //         label="Loading graduation plans…"
  //       />
  //     </div>
  //   );
  // }

  return (
    <div className="admin-users">
      {/* {showLoader && (
        <InteractiveLoadingScreen
          isReady={!loading}
          onSkip={() => setShowLoader(false)}
          label="Loading graduation plans…"
        />
      )} */}

      <section className="slot-requests__filters filter-bar" aria-label="Graduation plan filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="graduation-plan-search">Search</label>
          <input
            id="graduation-plan-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID, advisor name or GUC email"
            autoComplete="off"
          />
        </div>
        <div className="filter-bar__field filter-bar__field--date">
          <label htmlFor="graduation-plan-date">Submission Date</label>
          <DatePicker
            id="graduation-plan-date"
            ariaLabel="Submission date"
            value={date}
            onChange={setDate}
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
              Status: {STATUS_META[status]?.label}
              <button type="button" aria-label="Remove status filter" onClick={() => setStatus('')}>×</button>
            </span>
          )}
          {advisor && (
            <span className="active-filters__chip">
              Advisor: {advisorOptions.find((option) => option.value === advisor)?.label || 'Advisor'}
              <button type="button" aria-label="Remove advisor filter" onClick={() => setAdvisor('')}>×</button>
            </span>
          )}
          {date && (
            <span className="active-filters__chip">
              Submitted: {formatDate(`${date}T12:00:00`)}
              <button type="button" aria-label="Remove date filter" onClick={() => setDate('')}>×</button>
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
        <div className="admin-users__loading">Loading graduation plans…</div>
      ) : (
        <Table
          columns={columns}
          data={visiblePlans}
          keyField="_id"
          emptyMessage={
            hasFilters
              ? 'No graduation plans match the current search and filters.'
              : 'No graduation plans have been submitted yet. A plan appears here when an advisor submits it.'
          }
          rowTitle={(plan) => `Open the graduation plan of ${studentName(plan)}`}
          onRowClick={(plan) => navigate(`/coordinator/graduation-plans/${plan._id}`)}
        />
      )}
    </div>
  );
}