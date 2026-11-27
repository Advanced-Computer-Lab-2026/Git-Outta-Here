import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import Table from '../Table/Table';
import SlotChangeStatus from './SlotChangeStatus';
import FilterDrawer, { FilterTrigger } from '../../common/FilterDrawer/FilterDrawer';
import '../../../pages/administrator/adminUsers.css';
import './slotChangeRequests.css';
import { useSessionState } from '../../../hooks/useSessionState';
import InteractiveLoadingScreen from '../LoadingScreen/InteractiveLoadingScreen';

const STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn'];

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Course Code — Course Name, ordered alphabetically then numerically by code. Unique by course code. */
function sortCourses(list) {
  const codeKey = (code) => {
    const match = String(code).match(/^([A-Za-z]+)\s*(\d+)$/);
    return match ? `${match[1].toUpperCase()} ${String(Number(match[2])).padStart(4, '0')}` : String(code).toUpperCase();
  };
  const seen = new Set();
  const unique = [];
  for (const c of (list || [])) {
    const code = (c?.courseCode || '').trim();
    if (!code) continue;
    const key = code.toUpperCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(c);
    }
  }
  return unique.sort((a, b) => {
    const ka = codeKey(a.courseCode);
    const kb = codeKey(b.courseCode);
    if (ka !== kb) return ka.localeCompare(kb);
    return String(a.courseName || '').localeCompare(String(b.courseName || ''));
  });
}

/**
 * Shared slot-change-request page for Advisor and Coordinator portals.
 *
 * Props:
 *  - service          role-specific service (list + details + decision)
 *  - advisors         [{ _id, name }] for the advisor filter (coordinator only)
 *  - courses          [{ courseCode, courseName }] for the course filter
 *  - showAdvisorFilter  show the Advisor dropdown (coordinator only)
 *  - detailsBasePath  navigate to `${detailsBasePath}/${id}` for details
 */
export default function SlotChangeRequestsPage({
  service,
  advisors = [],
  courses = [],
  showAdvisorFilter = false,
  detailsBasePath,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showLoader, setShowLoader] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = useLocation().pathname;
  // Filters — search + status + advisor + course + submission date all
  // narrow the same request list together.
  const [search, setSearch] = useSessionState(`${pathname}:search`, '');
  // A status in the URL (for example ?status=pending from the coordinator profile) pre-selects the filter.
  const [searchParams] = useSearchParams();
  const statusParam = searchParams.get('status') || '';
  const matchStatus = (value) => STATUSES.find((s) => s.toLowerCase() === value.toLowerCase()) || '';
  // A ?status= link (dashboard) wins over the saved status; without one the saved status is kept.
  const [status, setStatus] = useSessionState(`${pathname}:status`, '', statusParam ? matchStatus(statusParam) : undefined);
  useEffect(() => {
    if (statusParam) setStatus(matchStatus(statusParam));
  }, [statusParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const [advisor, setAdvisor] = useSessionState(`${pathname}:advisor`, '');
  const [course, setCourse] = useSessionState(`${pathname}:course`, '');
  const [date, setDate] = useSessionState(`${pathname}:date`, '');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  // The drawer opens with the applied (possibly restored) filters ticked.
  const [draftFilters, setDraftFilters] = useState(() => ({
    advisor: advisor ? [advisor] : [],
    course: course ? [course] : [],
    status: status ? [status] : [],
    date: date ? [date] : [],
  }));

  // The whole list is loaded once and searched and filtered here, so typing or applying a filter is instant.
  // A silent load refreshes the list in place (no loading state), so a request submitted while the page is
  // open shows up when the coordinator or advisor comes back to it.
  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setShowLoader(true);
      setError(null);
    }
    try {
      const data = await service.getSlotChangeRequests();
      setRequests(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      if (!silent) setError(err.response?.data?.message || 'Could not load slot change requests.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    load(false);
  }, [load, refreshKey]);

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

  const hasFilters = search || status || advisor || course || date;

  const activeFilterCount = (search.trim() ? 1 : 0) + (Boolean(advisor) ? 1 : 0) + (Boolean(course) ? 1 : 0) + (Boolean(status) ? 1 : 0) + (Boolean(date) ? 1 : 0);

  const advisorOptions = useMemo(
    () => advisors.map((a) => ({ value: a._id, label: a.name })),
    [advisors]
  );

  // Search (student ID, name or course code) and the drawer filters combine over the loaded list.
  const visibleRequests = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    const wantedCourse = course.trim().toLocaleLowerCase();
    const advisorName = advisorOptions.find((a) => a.value === advisor)?.label;
    return requests.filter((request) => {
      if (term && ![request.studentId, request.studentName, request.courseCode]
        .some((value) => String(value || '').toLocaleLowerCase().includes(term))) return false;
      if (status && request.status !== status) return false;
      if (wantedCourse && String(request.courseCode || '').toLocaleLowerCase() !== wantedCourse) return false;
      if (date && String(request.submittedAt || request.createdAt || '').slice(0, 10) !== date) return false;
      // A list row names its advisor; the filter holds the advisor's id.
      if (advisor && (request.advisorId ? request.advisorId !== advisor : request.advisorName !== advisorName)) return false;
      return true;
    });
  }, [requests, search, status, course, date, advisor, advisorOptions]);

  const [loadedCourses, setLoadedCourses] = useState(courses);

  useEffect(() => {
    setLoadedCourses(courses);
  }, [courses]);

  useEffect(() => {
    if (!courses || courses.length === 0) {
      let cancelled = false;
      const loader = service?.getSlotChangeCourses
        ? service.getSlotChangeCourses()
        : null;
      if (loader) {
        Promise.resolve(loader)
          .then((data) => {
            if (!cancelled && Array.isArray(data) && data.length > 0) {
              setLoadedCourses(data);
            }
          })
          .catch(() => {});
      }
      return () => { cancelled = true; };
    }
  }, [courses, service]);

  const courseOptions = useMemo(() => sortCourses(loadedCourses), [loadedCourses]);

  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setAdvisor('');
    setCourse('');
    setDate('');
    setDraftFilters({ advisor: [], course: [], status: [], date: [] });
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
    ...(showAdvisorFilter
      ? [
          {
            key: 'advisor',
            label: 'Advisor',
            options: advisorOptions.map((a) => ({ label: a.label, value: a.value })),
          },
        ]
      : []),
    {
      key: 'course',
      label: 'Course',
      options: courseOptions.map((c) => ({
        label: c.courseName ? `${c.courseCode} - ${c.courseName}` : c.courseCode,
        value: c.courseCode,
      })),
    },
    {
      key: 'status',
      label: 'Status',
      options: STATUSES.map((s) => (typeof s === 'string' ? { label: s, value: s } : { label: s.label, value: s.value })),
    },
    {
      key: 'date',
      label: 'Submission Date',
      options: dateOptions,
    },
  ];

  const appliedFilters = {
    advisor: advisor ? [advisor] : [],
    course: course ? [course] : [],
    status: status ? [status] : [],
    date: date ? [date] : [],
  };

  const canApplyFilters =
    JSON.stringify([...draftFilters.advisor].sort()) !== JSON.stringify(appliedFilters.advisor.slice().sort()) ||
    JSON.stringify([...draftFilters.course].sort()) !== JSON.stringify(appliedFilters.course.slice().sort()) ||
    JSON.stringify([...draftFilters.status].sort()) !== JSON.stringify(appliedFilters.status.slice().sort()) ||
    JSON.stringify([...draftFilters.date].sort()) !== JSON.stringify(appliedFilters.date.slice().sort());

  const handleToggleFilters = (key, value) => {
    // One value per group: ticking another replaces it, ticking it again clears it.
    setDraftFilters((prev) => ({ ...prev, [key]: (prev[key] || []).includes(value) ? [] : [value] }));
  };

  const handleApplyFilters = () => {
    const advisorValue = draftFilters.advisor?.[0];
    const courseValue = draftFilters.course?.[0];
    const statusValue = draftFilters.status?.[0];
    const dateValue = draftFilters.date?.[0];
    setAdvisor(advisorValue || '');
    setCourse(courseValue || '');
    setStatus(statusValue || '');
    setDate(dateValue || '');
    setIsFilterPanelOpen(false);
  };

  const handleCloseFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setDraftFilters({
      advisor: advisor ? [advisor] : [],
      course: course ? [course] : [],
      status: status ? [status] : [],
      date: date ? [date] : [],
    });
  };

  const handleClearFiltersDraft = () => setDraftFilters({ advisor: [], course: [], status: [], date: [] });

  const columns = [
    { key: 'studentName', title: 'Student' },
    { key: 'studentId', title: 'Student ID', nowrap: true },
    // The advisor's list holds only their own advisees, so an Advisor column would repeat their own name.
    ...(showAdvisorFilter ? [{ key: 'advisorName', title: 'Advisor' }] : []),
    // The component is shown too: one student can have a tutorial and a lab request for the same course.
    { key: 'courseCode', title: 'Course', nowrap: true, render: (value, row) => (row.componentType ? `${value} · ${String(row.componentType).charAt(0).toUpperCase()}${String(row.componentType).slice(1)}` : value) },
    { key: 'submittedAt', title: 'Submitted', nowrap: true, render: (value) => formatDate(value) },
    { key: 'status', title: 'Status', nowrap: true, render: (value) => <SlotChangeStatus status={value} /> },
  ];

  if (showLoader) {
    return (
      <div className="slot-requests">
        <InteractiveLoadingScreen
          isReady={!loading}
          onSkip={() => setShowLoader(false)}
          label="Loading slot change requests…"
        />
      </div>
    );
  }

  return (
    <div className="slot-requests">

      <section className="slot-requests__filters filter-bar" aria-label="Slot change request filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="slot-search">Search</label>
          <input
            id="slot-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID, name, or course code"
          />
        </div>

        <div className="filter-bar__actions">
          <FilterTrigger count={activeFilterCount} onClick={() => { setDraftFilters(appliedFilters); setIsFilterPanelOpen(true); }} />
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
          {course && (
            <span className="active-filters__chip">
              Course: {courseOptions.find((c) => c.courseCode === course)?.courseName
                ? `${course} - ${courseOptions.find((c) => c.courseCode === course).courseName}`
                : course}
              <button type="button" aria-label="Remove course filter" onClick={() => setCourse('')}>×</button>
            </span>
          )}
          {status && (
            <span className="active-filters__chip">
              Status: {STATUSES.map((s) => (typeof s === 'string' ? { label: s, value: s } : { label: s.label, value: s.value })).find((o) => o.value === status)?.label || status}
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

      {error ? (
        <div className="admin-users__load-error" role="alert">
          <p>{error}</p>
          <button type="button" className="admin-users__action" onClick={() => setRefreshKey((key) => key + 1)}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="admin-users__loading">Loading page…</div>
      ) : (
        <Table
          columns={columns}
          data={visibleRequests}
          keyField="_id"
          emptyMessage={hasFilters ? 'No slot change requests match the current filters.' : 'No advising student slot change requests found.'}
          rowTitle={(request) => `Open the ${request.courseCode} request of ${request.studentName}`}
          onRowClick={(request) => navigate(`${detailsBasePath}/${request._id}`, { state: location.state })}
        />
      )}
    </div>
  );
}