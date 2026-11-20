import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../services/api';
import { AdminCard, PageHeading, PillButton, StateBlock } from '../../administrator/ui';
import ExtraHoursDecisionHistory from '../../extraHours/ExtraHoursDecisionHistory';
import './extraHours.css';
import '../../../pages/administrator/adminOfferings.css';
import '../SlotChangeRequests/slotChangeRequests.css';
import '../SlotChangeRequests/slotChangeStatus.css';
import '../SlotChangeRequests/slotChangeRequestDetails.css';
import '../ProfileView/ProfileView.css';
import './extraHoursRequestDetails.css';

// Decision-status dropdown options — same labels and order as the advisor page.
const DECISION_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: 'EXPIRED', label: 'Expired' },
];

const SETTLEMENT_OPTION_OPTIONS = [
  { value: 'WALLET', label: 'Wallet' },
  { value: 'INSTALLMENT', label: 'Installment' },
  { value: 'PENDING', label: 'Pending' },
];

const SETTLEMENT_STATUS_OPTIONS = [
  { value: 'UNSETTLED', label: 'Unsettled' },
  { value: 'PAID', label: 'Paid' },
  { value: 'DEFERRED', label: 'Deferred' },
  { value: 'REFUNDED', label: 'Refunded' },
];

// Decision label + tone, mirroring the advisor extra hours table.
const STATUS_DISPLAY = {
  PENDING: { label: 'Pending', tone: 'pending' },
  APPROVED: { label: 'Accepted', tone: 'approved' },
  REJECTED: { label: 'Rejected', tone: 'rejected' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'withdrawn' },
  EXPIRED: { label: 'Expired', tone: 'pending' },
};

const SETTLEMENT_TONES = {
  PAID: 'approved',
  DEFERRED: 'rejected',
  REFUNDED: 'withdrawn',
};

// Dropdown labels ending in a colon use the same colour as "Decision Status:"
// on the advisor extra credit hours requests page.
const FILTER_LABEL_STYLE = { color: '#64748b' };

function titleCase(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Decision shown to the coordinator. A cancelled request reads as Withdrawn,
 * and a request still pending after its term's advising deadline reads as
 * Expired (same rule as the advisor page and slot change requests).
 */
function getDisplayStatus(req, deadlineByTermId, now = Date.now()) {
  if (req.status === 'CANCELLED') return 'WITHDRAWN';
  if (req.status === 'PENDING') {
    const termId = String(req.term?._id || req.term || '');
    const deadline = deadlineByTermId.get(termId);
    if (deadline && deadline <= now) return 'EXPIRED';
  }
  return req.status;
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function DetailField({ label, value, className = '' }) {
  return (
    <div className={`profile-dossier__field ${className}`.trim()}>
      <dt className="profile-dossier__label">{label}</dt>
      <dd className="profile-dossier__value">{value || '—'}</dd>
    </div>
  );
}

/**
 * Eligibility checks shown as a checklist. The server enforces these rules when
 * a request is submitted (it stores no per-check result), so they are restated
 * here: the credit-hour maximum is recomputed from the student's semester, and
 * the probation rule is shown as passed because a request cannot exist otherwise.
 */
function getEligibilityChecks(student, requestedHours) {
  const checks = [{ label: 'Student is not on academic probation', passed: true }];
  const sem = Number(student?.currentSemester);
  if (sem) {
    let standardAllowance = 24;
    if (sem <= 4) standardAllowance = 34;
    else if (sem <= 6) standardAllowance = 30;
    else if (sem === 7) standardAllowance = 28;
    const maxAllowed = sem >= 9 ? 34 : Math.min(34, standardAllowance + 3);
    checks.push({
      label: `Requested hours are within the ${maxAllowed}-hour maximum for Semester ${sem}`,
      passed: Number(requestedHours) <= maxAllowed,
    });
  } else {
    checks.push({ label: 'Requested hours are within the credit-hour maximum', passed: true });
  }
  return checks;
}

export default function ExtraHoursRequestsPage({ service, showAdvisorFilter = true }) {
  const [requests, setRequests] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [deadlineByTermId, setDeadlineByTermId] = useState(() => new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & filters — all narrow the same request list together.
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAdvisor, setSelectedAdvisor] = useState('');
  const [selectedDecision, setSelectedDecision] = useState('');
  const [selectedSettlementOption, setSelectedSettlementOption] = useState('');
  const [selectedSettlementStatus, setSelectedSettlementStatus] = useState('');

  // Details page: flagged in the URL (?request=<id>) so the shell's Back
  // button (and the browser's) returns to the requests list.
  const [searchParams, setSearchParams] = useSearchParams();
  const reviewRequestId = searchParams.get('request') || '';
  const [responseNote, setResponseNote] = useState('');
  const [deciding, setDeciding] = useState(''); // '' | 'APPROVED' | 'REJECTED'

  // Alert & Confirmation Dialog State
  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });

  const showAlert = (title, message) => {
    setDialogState({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  };

  const showConfirm = (title, message, onConfirm, confirmLabel) => {
    setDialogState({ isOpen: true, title, message, type: 'confirm', onConfirm, confirmLabel });
  };

  // Fetch advisors list
  useEffect(() => {
    async function fetchAdvisorsList() {
      try {
        if (typeof service.getAdvisors === 'function') {
          const advs = await service.getAdvisors();
          setAdvisors(Array.isArray(advs) ? advs : (advs?.data || []));
        }
      } catch (err) {
        console.error('Failed to load advisors list', err);
      }
    }
    if (showAdvisorFilter) {
      fetchAdvisorsList();
    }
  }, [service, showAdvisorFilter]);

  // Term advising deadlines, used to show pending requests as Expired.
  useEffect(() => {
    let cancelled = false;
    async function fetchTermDeadlines() {
      try {
        const { data } = await api.get('/terms');
        const terms = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
        const map = new Map();
        terms.forEach((term) => {
          const time = term?.advisingDeadline ? new Date(term.advisingDeadline).getTime() : NaN;
          if (!Number.isNaN(time)) map.set(String(term._id), time);
        });
        if (!cancelled) setDeadlineByTermId(map);
      } catch (err) {
        console.error('Failed to load academic terms', err);
      }
    }
    fetchTermDeadlines();
    return () => { cancelled = true; };
  }, []);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (selectedAdvisor) params.advisorId = selectedAdvisor;

      const res = await service.getExtraHoursRequests(params);
      setRequests(Array.isArray(res) ? res : (res?.data || []));
    } catch (err) {
      setError(err.message || 'Failed to fetch extra-hours requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAdvisor]);

  const hasFilters = Boolean(
    searchQuery || selectedAdvisor || selectedDecision || selectedSettlementOption || selectedSettlementStatus
  );

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedAdvisor('');
    setSelectedDecision('');
    setSelectedSettlementOption('');
    setSelectedSettlementStatus('');
  };

  // Requests with the status the coordinator sees (Expired / Withdrawn) resolved.
  const decoratedRequests = useMemo(
    () => requests.map((req) => ({ ...req, displayStatus: getDisplayStatus(req, deadlineByTermId) })),
    [requests, deadlineByTermId]
  );

  // Search + dropdowns are applied together; pending requests are listed first.
  const visibleRequests = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return decoratedRequests
      .filter((req) => {
        if (query) {
          const matchesSearch =
            req.student?.studentId?.toLowerCase().includes(query) ||
            req.student?.user?.fullName?.toLowerCase().includes(query);
          if (!matchesSearch) return false;
        }
        if (selectedDecision && req.displayStatus !== selectedDecision) return false;
        if (selectedSettlementOption && req.settlementOption !== selectedSettlementOption) return false;
        if (selectedSettlementStatus && req.settlementStatus !== selectedSettlementStatus) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.displayStatus === 'PENDING' && b.displayStatus !== 'PENDING') return -1;
        if (a.displayStatus !== 'PENDING' && b.displayStatus === 'PENDING') return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [decoratedRequests, searchQuery, selectedDecision, selectedSettlementOption, selectedSettlementStatus]);

  // The request whose details page is open (from ?request=<id>), if any.
  const activeReviewRequest = useMemo(
    () => (reviewRequestId
      ? decoratedRequests.find((req) => String(req._id) === reviewRequestId) || null
      : null),
    [decoratedRequests, reviewRequestId]
  );

  const handleOpenReviewPage = (req) => {
    setResponseNote('');
    setSearchParams({ request: req._id });
  };

  const closeReviewPage = () => setSearchParams({}, { replace: true });

  const executeUpdateDecision = async (decision) => {
    if (!activeReviewRequest) return;
    try {
      setDeciding(decision);
      await service.updateExtraHoursRequest(activeReviewRequest._id, {
        status: decision,
        coordinatorResponse: responseNote
      });
      closeReviewPage();
      fetchRequests();
    } catch (err) {
      showAlert('Error', err.response?.data?.message || err.message || 'Failed to update request');
    } finally {
      setDeciding('');
    }
  };

  const handleDecision = (decision) => {
    if (!activeReviewRequest) return;
    const verb = decision === 'APPROVED' ? 'approve' : 'reject';
    showConfirm(
      decision === 'APPROVED' ? 'Approve request?' : 'Reject request?',
      `Are you sure you want to ${verb} this extra credit hours request?`,
      () => executeUpdateDecision(decision),
      decision === 'APPROVED' ? 'Approve' : 'Reject'
    );
  };

  // ==========================================
  // DETAILS PAGE VIEW MODE
  // ==========================================
  if (activeReviewRequest) {
    const request = activeReviewRequest;
    const studentName = request.student?.user?.fullName || 'Unknown student';
    const decision = STATUS_DISPLAY[request.displayStatus] || { label: titleCase(request.displayStatus) || 'Pending', tone: 'pending' };
    const settlementTone = SETTLEMENT_TONES[request.settlementStatus] || 'pending';
    const isPending = request.displayStatus === 'PENDING';
    const hours = Number(request.requestedCreditHours) || 0;
    const eligibilityChecks = getEligibilityChecks(request.student, hours);
    const subtotalByCode = new Map((request.itemizedCost?.subtotals || []).map((sub) => [sub.courseCode, sub]));
    const courseLines = (request.courses?.length ? request.courses : request.itemizedCost?.subtotals || []).map((course) => {
      const sub = subtotalByCode.get(course.courseCode) || {};
      const creditHours = course.creditHours ?? sub.creditHours ?? 0;
      const rate = sub.pricePerHour ?? (course.isRepeated ? 1000 : 800);
      const subtotal = sub.subtotal ?? creditHours * rate;
      return { ...course, creditHours, rate, subtotal };
    });

    return (
      <div className="profile-page slot-details">
        <PageHeading eyebrow="Manage Requests" title="Extra Credit Hours Requests Details" />

        <article className="profile-dossier slot-details__profile">
          <div className="profile-dossier__header">
            <div className="profile-dossier__identity">
              <div className="profile-dossier__avatar" aria-hidden="true">
                {getInitials(studentName)}
              </div>
              <div className="profile-dossier__identity-copy">
                <h3 className="profile-dossier__name">{studentName}</h3>
                <p className="profile-dossier__email">
                  {request.student?.user?.email || 'Student email unavailable'}
                </p>
              </div>
            </div>
            <div className="profile-dossier__chips">
              <span className={`slot-change-status is-${decision.tone}`}>
                <span aria-hidden="true" />
                {decision.label}
              </span>
            </div>
          </div>
          <div className="profile-dossier__section">
            <dl className="profile-dossier__grid slot-details__fields eh-details__fields">
              <DetailField label="Student ID" value={request.student?.studentId} />
              <DetailField label="Requesting Advisor" value={request.advisor?.user?.fullName} />
              <DetailField label="Requested Hours" value={`${hours} ${hours === 1 ? 'Hour' : 'Hours'}`} />
              <DetailField
                label="Coordinator Decision"
                value={(
                  <span className={`slot-change-status is-${decision.tone}`}>
                    <span aria-hidden="true" />
                    {decision.label}
                  </span>
                )}
              />
              <DetailField
                label="Settlement Status"
                value={(
                  <span className={`slot-change-status is-${settlementTone}`}>
                    <span aria-hidden="true" />
                    {titleCase(request.settlementStatus) || 'Unsettled'}
                  </span>
                )}
              />
              <DetailField
                label="Submitted At"
                value={request.createdAt ? new Date(request.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
              />
              {!isPending && request.coordinatorResponse && (
                <DetailField
                  label="Response Note"
                  value={request.coordinatorResponse}
                  className="slot-details__note-field"
                />
              )}
            </dl>
          </div>
        </article>

        {/* ── Eligibility checklist + itemized cost receipt ─────────────────── */}
        <div className="eh-details__pair">
          <AdminCard className="slot-details__card">
            <header className="slot-details__header">
              <div>
                <p className="slot-details__eyebrow">Payment</p>
                <h2>Requested courses</h2>
              </div>
            </header>
            <div className="eh-details__receipt">
              {courseLines.length === 0 ? (
                <p className="slot-details__missing">No requested courses recorded.</p>
              ) : (
                courseLines.map((course) => (
                  <div key={course.courseCode} className="eh-details__receipt-row">
                    <div className="eh-details__receipt-item">
                      <strong>{course.courseCode}</strong>
                      {course.courseName && <span>{course.courseName}</span>}
                      <span>
                        {course.creditHours} {course.creditHours === 1 ? 'Hour' : 'Hours'} × EGP {Number(course.rate).toLocaleString()}
                      </span>
                    </div>
                    <span className="eh-details__receipt-amount">EGP {Number(course.subtotal).toLocaleString()}</span>
                  </div>
                ))
              )}
              <div className="eh-details__receipt-row eh-details__receipt-total">
                <span>Total ({hours} {hours === 1 ? 'Hour' : 'Hours'})</span>
                <span className="eh-details__receipt-amount">EGP {(request.itemizedCost?.totalCost || 0).toLocaleString()}</span>
              </div>
            </div>
          </AdminCard>

          <AdminCard className="slot-details__card">
            <header className="slot-details__header">
              <div>
                <p className="slot-details__eyebrow">Eligibility</p>
                <h2>Eligibility checks</h2>
              </div>
            </header>
            <ul className="eh-details__checks">
              {eligibilityChecks.map((check) => (
                <li key={check.label} className={check.passed ? 'is-passed' : 'is-failed'}>
                  <span className="eh-details__check-mark" aria-hidden="true">{check.passed ? '✓' : '✕'}</span>
                  <span>{check.label}</span>
                  <span className="eh-details__sr-only">{check.passed ? ' (passed)' : ' (not met)'}</span>
                </li>
              ))}
            </ul>
          </AdminCard>
        </div>

        {/* ── Decision & status history (most recent first) ─────────────────── */}
        <AdminCard className="slot-details__card">
          <header className="slot-details__header">
            <div>
              <p className="slot-details__eyebrow">History</p>
              <h2>Decision and status history</h2>
            </div>
          </header>
          <div className="eh-details__history">
            <ExtraHoursDecisionHistory
              isModal={false}
              requestId={request._id}
              request={request}
              userRole="COORDINATOR"
              hideHeading
              newestFirst
              actorInTitle
            />
          </div>
        </AdminCard>

        {/* ── Decision (approve / reject with optional note) ────────────────── */}
        {isPending && (
          <AdminCard className="slot-details__card">
            <header className="slot-details__header">
              <div>
                <p className="slot-details__eyebrow">Decision</p>
                <h2>Approve or reject this request</h2>
              </div>
            </header>

            <label className="slot-details__note-label" htmlFor="extra-hours-response-note">
              Response note (optional)
            </label>
            <textarea
              id="extra-hours-response-note"
              className="slot-details__note"
              rows={3}
              value={responseNote}
              onChange={(event) => setResponseNote(event.target.value)}
              placeholder="e.g. Approved for prerequisite progression."
            />

            <div className="slot-details__actions">
              <PillButton
                variant="neutral"
                disabled={Boolean(deciding)}
                onClick={() => handleDecision('REJECTED')}
              >
                {deciding === 'REJECTED' ? 'Rejecting…' : 'Reject'}
              </PillButton>
              <PillButton
                variant="primary"
                disabled={Boolean(deciding)}
                onClick={() => handleDecision('APPROVED')}
              >
                {deciding === 'APPROVED' ? 'Approving…' : 'Approve'}
              </PillButton>
            </div>
          </AdminCard>
        )}

        {/* Confirmation / alert — same design as the logout confirmation dialog */}
        {dialogState.isOpen && (
          <div
            className="admin-logout-confirm-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setDialogState({ ...dialogState, isOpen: false });
            }}
          >
            <section
              className="admin-logout-confirm-card"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="extra-hours-decision-title"
              aria-describedby="extra-hours-decision-description"
            >
              <div className="admin-logout-confirm-icon" aria-hidden="true">!</div>
              <p className="admin-logout-confirm-eyebrow">Extra Credit Hours</p>
              <h2 id="extra-hours-decision-title">{dialogState.title}</h2>
              <p id="extra-hours-decision-description">{dialogState.message}</p>
              <div className="admin-logout-confirm-actions">
                {dialogState.type === 'confirm' && (
                  <button
                    type="button"
                    className="admin-logout-confirm-cancel"
                    onClick={() => setDialogState({ ...dialogState, isOpen: false })}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  className="admin-logout-confirm-submit"
                  onClick={() => {
                    const cb = dialogState.onConfirm;
                    setDialogState({ ...dialogState, isOpen: false });
                    if (cb) cb();
                  }}
                >
                  {dialogState.type === 'confirm' ? (dialogState.confirmLabel || 'Confirm') : 'OK'}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // LIST VIEW MODE
  // ==========================================
  return (
    <div className="admin-offerings">
      <header className="admin-offerings__heading">
        <div>
          <p className="admin-offerings__eyebrow">Manage Requests</p>
          <h2>Extra Credit Hours Requests</h2>
        </div>
      </header>

      {error && (
        <div className="admin-offerings__error" role="alert">
          {error}
        </div>
      )}

      <AdminCard className="slot-requests__filters" aria-label="Extra credit hours request filters">
        <div className="slot-requests__filter-field slot-requests__filter-field--search">
          <label htmlFor="extra-hours-requests-search">Search Requests</label>
          <input
            id="extra-hours-requests-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by student ID or name"
          />
        </div>

        {showAdvisorFilter && (
          <div className="slot-requests__filter-field">
            <label htmlFor="extra-hours-requests-advisor" style={FILTER_LABEL_STYLE}>Advisor:</label>
            <select
              id="extra-hours-requests-advisor"
              value={selectedAdvisor}
              onChange={(event) => setSelectedAdvisor(event.target.value)}
            >
              <option value="">All Advisors</option>
              {advisors.map((adv) => (
                <option key={adv._id} value={adv._id}>
                  {adv.user?.fullName || adv.email || 'Advisor'}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="slot-requests__filter-field">
          <label htmlFor="extra-hours-requests-status" style={FILTER_LABEL_STYLE}>Decision Status:</label>
          <select
            id="extra-hours-requests-status"
            value={selectedDecision}
            onChange={(event) => setSelectedDecision(event.target.value)}
          >
            <option value="">All Statuses</option>
            {DECISION_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        <div className="slot-requests__filter-field">
          <label htmlFor="extra-hours-requests-settlement-option" style={FILTER_LABEL_STYLE}>Settlement Option:</label>
          <select
            id="extra-hours-requests-settlement-option"
            value={selectedSettlementOption}
            onChange={(event) => setSelectedSettlementOption(event.target.value)}
          >
            <option value="">All Options</option>
            {SETTLEMENT_OPTION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        <div className="slot-requests__filter-field">
          <label htmlFor="extra-hours-requests-settlement-status" style={FILTER_LABEL_STYLE}>Settlement Status:</label>
          <select
            id="extra-hours-requests-settlement-status"
            value={selectedSettlementStatus}
            onChange={(event) => setSelectedSettlementStatus(event.target.value)}
          >
            <option value="">All Statuses</option>
            {SETTLEMENT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        <div className="slot-requests__filter-actions">
          <button type="button" className="slot-requests__clear" onClick={clearFilters} disabled={!hasFilters}>
            Clear Filters
          </button>
        </div>
      </AdminCard>

      {loading ? (
        <div className="admin-offerings__state">Loading extra credit hours requests...</div>
      ) : visibleRequests.length === 0 ? (
        <StateBlock as="p">
          {hasFilters
            ? 'No extra hours requests match the current filters'
            : 'No extra hours requests found.'}
        </StateBlock>
      ) : (
        <div className="slot-requests__table-wrap">
          <table className="slot-requests__table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Student ID</th>
                <th>Advisor</th>
                <th>Course Count</th>
                <th>Itemized Cost</th>
                <th>Decision</th>
                <th>Settlement</th>
              </tr>
            </thead>
            <tbody>
              {visibleRequests.map((req) => {
                const decision = STATUS_DISPLAY[req.displayStatus] || { label: titleCase(req.displayStatus) || 'Pending', tone: 'pending' };
                const courseCount = req.itemizedCost?.subtotals?.length || 0;
                const settlementTone = SETTLEMENT_TONES[req.settlementStatus] || 'pending';
                return (
                  <tr
                    key={req._id}
                    className="slot-requests__row"
                    tabIndex={0}
                    role="link"
                    aria-label={`Open extra credit hours request for ${req.student?.user?.fullName || 'student'}`}
                    onClick={() => handleOpenReviewPage(req)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleOpenReviewPage(req);
                      }
                    }}
                  >
                    <td data-label="Student">
                      <span className="slot-requests__name">{req.student?.user?.fullName || 'N/A'}</span>
                    </td>
                    <td data-label="Student ID">{req.student?.studentId}</td>
                    <td data-label="Advisor">{req.advisor?.user?.fullName || 'N/A'}</td>
                    <td data-label="Course Count">
                      {courseCount} {courseCount === 1 ? 'Course' : 'Courses'}
                    </td>
                    <td data-label="Itemized Cost">EGP {(req.itemizedCost?.totalCost || 0).toLocaleString()}</td>
                    <td data-label="Decision">
                      <span className={`slot-change-status is-${decision.tone}`}>
                        <span aria-hidden="true" />
                        {decision.label}
                      </span>
                    </td>
                    <td data-label="Settlement">
                      <span className={`slot-change-status is-${settlementTone}`}>
                        <span aria-hidden="true" />
                        {titleCase(req.settlementStatus) || 'Unsettled'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
