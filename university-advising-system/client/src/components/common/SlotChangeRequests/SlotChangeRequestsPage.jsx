import React, { useEffect, useMemo, useState } from 'react';
import { AdminCard, PageHeading, Notice, StateBlock } from '../../administrator/ui';
import './slotChangeRequests.css';

const STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn'];

const COMPONENT_LABELS = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab' };

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function statusClass(status) {
  if (status === 'Approved') return 'is-approved';
  if (status === 'Rejected') return 'is-rejected';
  if (status === 'Withdrawn') return 'is-withdrawn';
  return 'is-pending';
}

/**
 * Shared slot-change-requests page for Advisor and Coordinator portals.
 *
 * Props:
 *  - service   { getSlotChangeRequests(params) } — role-specific service
 *  - advisors  list of { _id, name } for the advisor filter (coordinator only;
 *              advisors are pre-scoped server-side so they don't need it)
 *  - backTo    route for the topbar Back button context
 */
export default function SlotChangeRequestsPage({ service, advisors = [], showAdvisorFilter = false }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters — the three requirements compose: search + status + advisor +
  // course + submission date all narrow the same request list together.
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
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
        if (course.trim()) params.course = course.trim();
        if (date) params.date = date;

        const data = await service.getSlotChangeRequests(params);
        if (!cancelled) setRequests(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Could not load slot-change requests.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [service, search, status, advisor, course, date]);

  const hasFilters = search || status || advisor || course || date;

  const advisorOptions = useMemo(
    () => advisors.map((a) => ({ value: a._id, label: a.name })),
    [advisors]
  );

  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setAdvisor('');
    setCourse('');
    setDate('');
  };

  return (
    <div className="slot-requests">
      <PageHeading eyebrow="Requests" title="Slot Change Requests" />

      {error && <Notice variant="error">{error}</Notice>}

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
          <label htmlFor="slot-status">Status</label>
          <select id="slot-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All Statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {showAdvisorFilter && (
          <div className="slot-requests__filter-field">
            <label htmlFor="slot-advisor">Advisor</label>
            <select id="slot-advisor" value={advisor} onChange={(event) => setAdvisor(event.target.value)}>
              <option value="">All Advisors</option>
              {advisorOptions.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </div>
        )}

        <div className="slot-requests__filter-field">
          <label htmlFor="slot-course">Course</label>
          <input
            id="slot-course"
            type="text"
            value={course}
            onChange={(event) => setCourse(event.target.value)}
            placeholder="e.g. CSEN202"
          />
        </div>

        <div className="slot-requests__filter-field">
          <label htmlFor="slot-date">Submission Date</label>
          <input id="slot-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>

        <button type="button" className="slot-requests__clear" onClick={clearFilters} disabled={!hasFilters}>
          Clear Filters
        </button>
      </AdminCard>

      <AdminCard className="slot-requests__results">
        {loading ? (
          <StateBlock>Loading requests…</StateBlock>
        ) : requests.length === 0 ? (
          <StateBlock as="p">
            {hasFilters
              ? 'No slot-change requests match the current filters.'
              : 'No advising-student slot-change requests found.'}
          </StateBlock>
        ) : (
          <table className="slot-requests__table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Student ID</th>
                <th>Advisor</th>
                <th>Course</th>
                <th>Component</th>
                <th>Group</th>
                <th>Submitted</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request._id}>
                  <td data-label="Student">
                    <span className="slot-requests__name">{request.studentName}</span>
                    <span className="slot-requests__note">{request.preferenceNote}</span>
                  </td>
                  <td data-label="Student ID">{request.studentId}</td>
                  <td data-label="Advisor">{request.advisorName}</td>
                  <td data-label="Course">{request.courseCode}</td>
                  <td data-label="Component">{COMPONENT_LABELS[request.componentType] || request.componentType}</td>
                  <td data-label="Group">{request.currentGroup}</td>
                  <td data-label="Submitted">{formatDate(request.submittedAt)}</td>
                  <td data-label="Status">
                    <span className={`slot-requests__status ${statusClass(request.status)}`}>
                      {request.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </AdminCard>
    </div>
  );
}
