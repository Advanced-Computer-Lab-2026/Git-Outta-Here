import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeading, Notice, StateBlock } from '../../administrator/ui';
import SlotChangeStatus from './SlotChangeStatus';
import StudentFilterDrawer, { StudentFilterTrigger } from '../../common/StudentFilters/StudentFilterDrawer';
import '../../common/StudentFilters/StudentFilterDrawer.css';
import './slotChangeRequests.css';

const STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'Expired'];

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
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Filters — search + status + advisor + course + submission date all
  // narrow the same request list together.
  const [search, setSearch] = useState('');
  // A status in the URL (for example ?status=pending from the coordinator profile) pre-selects the filter.
  const [searchParams] = useSearchParams();
  const statusParam = searchParams.get('status') || '';
  const matchStatus = (value) => STATUSES.find((s) => s.toLowerCase() === value.toLowerCase()) || '';
  const [status, setStatus] = useState(() => matchStatus(statusParam));
  useEffect(() => {
    setStatus(matchStatus(statusParam));
  }, [statusParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const [advisor, setAdvisor] = useState('');
  const [course, setCourse] = useState('');
  const [date, setDate] = useState('');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState({ advisor: [], course: [], status: [], date: [] });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = {};
        if (search.trim()) params.query = search.trim();
        if (status) params.status = status;
        if (advisor) params.advisor = advisor;
        if (course) params.course = course;
        if (date) params.date = date;

        const data = await service.getSlotChangeRequests(params);
        if (!cancelled) setRequests(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Could not load slot change requests.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [service, search, status, advisor, course, date, refreshKey]);

  const hasFilters = search || status || advisor || course || date;

  const activeFilterCount = (search.trim() ? 1 : 0) + (Boolean(advisor) ? 1 : 0) + (Boolean(course) ? 1 : 0) + (Boolean(status) ? 1 : 0) + (Boolean(date) ? 1 : 0);

  const advisorOptions = useMemo(
    () => advisors.map((a) => ({ value: a._id, label: a.name })),
    [advisors]
  );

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
    setDraftFilters((prev) => {
      const list = prev[key] || [];
      const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
      return { ...prev, [key]: next };
    });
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

  return (
    <div className="slot-requests">
      <PageHeading eyebrow="Manage Requests" title="Slot Change Requests" />

      {error && <Notice variant="error">{error}</Notice>}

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
          <StudentFilterTrigger count={activeFilterCount} onClick={() => setIsFilterPanelOpen(true)} />
        </div>
      </section>

      <StudentFilterDrawer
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

      {loading ? (
        <StateBlock>Loading slot change requests…</StateBlock>
      ) : requests.length === 0 ? (
        <StateBlock as="p">
          {hasFilters
            ? 'No slot change request match the current filters'
            : 'No advising student slot change requests found.'}
        </StateBlock>
      ) : (
        <div className="slot-requests__table-wrap">
          <table className="slot-requests__table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Student ID</th>
                <th>Advisor</th>
                <th>Course</th>
                <th>Submitted At</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr
                  key={request._id}
                  className="slot-requests__row"
                  tabIndex={0}
                  role="link"
                  aria-label={`Open details for ${request.studentName} ${request.courseCode} slot change request`}
                  onClick={() => navigate(`${detailsBasePath}/${request._id}`)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      navigate(`${detailsBasePath}/${request._id}`);
                    }
                  }}
                >
                  <td data-label="Student">
                    <span className="slot-requests__name">{request.studentName}</span>
                  </td>
                  <td data-label="Student ID">{request.studentId}</td>
                  <td data-label="Advisor">{request.advisorName}</td>
                  <td data-label="Course">{request.courseCode}</td>
                  <td data-label="Submitted At">{formatDate(request.submittedAt)}</td>
                  <td data-label="Status">
                    <SlotChangeStatus status={request.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
