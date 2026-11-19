import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminCard, PageHeading, Notice, StateBlock } from '../../administrator/ui';
import SlotChangeStatus from './SlotChangeStatus';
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
  };

  return (
    <div className="slot-requests">
      <PageHeading eyebrow="Manage Requests" title="Slot Change Requests" />

      {error && <Notice variant="error">{error}</Notice>}

      {/* Row 1: search + course + advisor | Row 2: status + date + clear */}
      <AdminCard className="slot-requests__filters" aria-label="Slot change request filters">
        <div className="slot-requests__filter-field slot-requests__filter-field--search">
          <label htmlFor="slot-search">Search</label>
          <input
            id="slot-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID, name, or course code"
          />
        </div>

        <div className="slot-requests__filter-field">
          <label htmlFor="slot-course">Course</label>
          <select id="slot-course" value={course} onChange={(event) => setCourse(event.target.value)}>
            <option value="">All Courses</option>
            {courseOptions.map((c) => (
              <option key={c.courseCode} value={c.courseCode}>
                {c.courseName ? `${c.courseCode} - ${c.courseName}` : c.courseCode}
              </option>
            ))}
          </select>
        </div>

        {showAdvisorFilter && (
          <div className="slot-requests__filter-field">
            <label htmlFor="slot-advisor">Advisor</label>
            <select id="slot-advisor" value={advisor} onChange={(event) => setAdvisor(event.target.value)}>
              <option value="">All Advisors</option>
              {advisorOptions.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </div>
        )}

        <div className="slot-requests__filter-field">
          <label htmlFor="slot-status">Status</label>
          <select id="slot-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All Statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="slot-requests__filter-field">
          <label htmlFor="slot-date">Submission Date</label>
          <input id="slot-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>

        <div className="slot-requests__filter-actions">
          <button type="button" className="slot-requests__clear" onClick={clearFilters} disabled={!hasFilters}>
            Clear Filters
          </button>
        </div>
      </AdminCard>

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
