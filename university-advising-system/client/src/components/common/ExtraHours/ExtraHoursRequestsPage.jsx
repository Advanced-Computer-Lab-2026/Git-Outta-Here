import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useLocation } from 'react-router-dom';
import api from '../../../services/api';
import extraHoursService from '../../../services/extraHoursService';
import { Notice } from '../../administrator/ui';
import { FinancialRecordHistory, HistoryIcon } from './ExtraHoursFinancialsView';
import { StateConfirmDialog } from '../ConfirmDialog/ConfirmDialog';
import Table from '../Table/Table';
import StatusText from '../StatusText/StatusText';
import { useToast } from '../../../context/ToastContext';
import { financialStatus } from '../../../utils/extraHoursFormat';
import './extraHours.css';
import '../SlotChangeRequests/slotChangeRequests.css';
import '../ProfileView/AccountProfileView.css';
import '../SlotChangeRequests/slotChangeRequestAccount.css';
import './extraHoursRequestDetails.css';
import './extraHoursFinancials.css';
import '../../../pages/administrator/adminUsers.css';
import FilterDrawer, { FilterTrigger } from '../../common/FilterDrawer/FilterDrawer';
import { useSessionState } from '../../../hooks/useSessionState';
import InteractiveLoadingScreen from '../LoadingScreen/InteractiveLoadingScreen';

// Decision-status dropdown options — same labels and order as the advisor page.
const DECISION_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
];

const SETTLEMENT_OPTION_OPTIONS = [
  { value: 'WALLET', label: 'Wallet' },
  { value: 'INSTALLMENT', label: 'Installment' },
  { value: 'PENDING', label: 'Pending' },
];

const SETTLEMENT_STATUS_OPTIONS = [
  { value: 'Awaiting Payment Choice', label: 'Awaiting Payment Choice' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Deferred to Next Installment', label: 'Deferred to Next Installment' },
  { value: 'Failed', label: 'Failed' },
  { value: 'Cancelled', label: 'Cancelled' },
  { value: 'Refunded', label: 'Refunded' },
];

// Decision label and StatusText tone: Pending waits (olive), Accepted is done (green), Rejected, Withdrawn,
// Cancelled and Expired are red.
const STATUS_DISPLAY = {
  PENDING: { label: 'Pending', tone: 'pending' },
  APPROVED: { label: 'Accepted', tone: 'active' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  EXPIRED: { label: 'Expired', tone: 'danger' },
  AWAITING_ADVISOR: { label: 'Awaiting advisor', tone: 'pending' },
};

// Settlement status tones, the same as the Extra Hours Financials page.
const SETTLEMENT_TONES = {
  'Awaiting Payment Choice': 'pending',
  Paid: 'active',
  'Deferred to Next Installment': 'pending',
  Failed: 'danger',
  Cancelled: 'muted',
  Refunded: 'muted',
};

function titleCase(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Decision shown to the coordinator: the request's status (Cancelled included),
 * except that a request still pending after its term's advising deadline reads
 * as Expired (same rule as the advisor page and slot change requests).
 */
function getDisplayStatus(req, deadlineByTermId, now = Date.now()) {
  // Req. 138: an add summer course request expires at the Summer registration deadline, not the advising one.
  if (req.isSummer && req.status === 'CANCELLED') return 'EXPIRED';
  if (req.status === 'PENDING') {
    const termId = String(req.term?._id || req.term || '');
    const deadline = deadlineByTermId.get(req.isSummer ? `summer:${termId}` : termId);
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

// A field of the shared 3-column account grid. `wide` spans the whole row.
function Field({ label, value, wide = false }) {
  return (
    <div className={`acct-field${wide ? ' slot-request__wide' : ''}`}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">{value === undefined || value === null || value === '' ? '—' : value}</dd>
    </div>
  );
}

/**
 * Eligibility checks shown as a checklist. The server enforces these rules when a request is submitted and approved
 * (it stores no per-check result): the credit-hour check uses the server's limit for deciding this request, and the
 * probation rule is shown as passed because a request cannot exist otherwise.
 */
function getEligibilityChecks(limit, limitError, requestedHours) {
  const checks = [{ label: 'Student is not on academic probation', passed: !limit?.probation }];
  if (limitError) {
    checks.push({ label: 'The credit-hour limit could not be checked', passed: false });
  } else if (!limit) {
    return checks; // still loading
  } else if (limit.maxNewHours === null) {
    checks.push({ label: 'Bachelor project planned: its course limits apply instead of an hour limit', passed: true });
  } else {
    checks.push({
      label: `Requested hours are within the ${limit.maxNewHours} extra ${limit.maxNewHours === 1 ? 'hour' : 'hours'} allowed (allowance ${limit.standardAllowance}, already approved this term ${limit.heldHours})`,
      passed: Number(requestedHours) <= limit.maxNewHours,
    });
  }
  return checks;
}

export default function ExtraHoursRequestsPage({ service, showAdvisorFilter = true }) {
  const [requests, setRequests] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [deadlineByTermId, setDeadlineByTermId] = useState(() => new Map());
  const [loading, setLoading] = useState(true);
  const [showLoader, setShowLoader] = useState(true);
  const [error, setError] = useState(null);

  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = useLocation().pathname;
  // Search & filters — all narrow the same request list together.
  const [searchQuery, setSearchQuery] = useSessionState(`${pathname}:search`, '');
  const [selectedAdvisor, setSelectedAdvisor] = useSessionState(`${pathname}:advisor`, '');
  const [selectedDecision, setSelectedDecision] = useSessionState(`${pathname}:decision`, '');
  const [selectedSettlementOption, setSelectedSettlementOption] = useSessionState(`${pathname}:settlementOption`, '');
  const [selectedSettlementStatus, setSelectedSettlementStatus] = useSessionState(`${pathname}:settlementStatus`, '');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  // The drawer opens with the applied (possibly restored) filters ticked.
  const [draftFilters, setDraftFilters] = useState(() => ({
    advisor: selectedAdvisor ? [selectedAdvisor] : [],
    decisionStatus: selectedDecision ? [selectedDecision] : [],
    settlementOption: selectedSettlementOption ? [selectedSettlementOption] : [],
    settlementStatus: selectedSettlementStatus ? [selectedSettlementStatus] : [],
  }));

  // Details page: flagged in the URL (?request=<id>) so the shell's Back
  // button (and the browser's) returns to the requests list.
  const [searchParams, setSearchParams] = useSearchParams();
  const reviewRequestId = searchParams.get('request') || '';
  const isHistoryView = searchParams.get('view') === 'history';
  const [responseNote, setResponseNote] = useState('');
  const [deciding, setDeciding] = useState(''); // '' | 'APPROVED' | 'REJECTED'
  const [decisionError, setDecisionError] = useState('');
  const [detailTab, setDetailTab] = useState('request'); // 'request' | 'courses' | 'eligibility'
  const { showSuccess } = useToast();

  // Alert & Confirmation Dialog State
  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });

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
          const summerTime = term?.summer?.registrationDeadline ? new Date(term.summer.registrationDeadline).getTime() : NaN;
          if (!Number.isNaN(summerTime)) map.set(`summer:${term._id}`, summerTime);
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
      setShowLoader(true);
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

  const activeFilterCount =
    (Boolean(searchQuery.trim()) ? 1 : 0) +
    (Boolean(selectedAdvisor) ? 1 : 0) +
    (Boolean(selectedDecision) ? 1 : 0) +
    (Boolean(selectedSettlementOption) ? 1 : 0) +
    (Boolean(selectedSettlementStatus) ? 1 : 0);

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedAdvisor('');
    setSelectedDecision('');
    setSelectedSettlementOption('');
    setSelectedSettlementStatus('');
    setDraftFilters({ advisor: [], decisionStatus: [], settlementOption: [], settlementStatus: [] });
  };

  const advisorFilterLabel = (advisorId) =>
    advisors.find((adv) => adv._id === advisorId)?.user?.fullName ||
    advisors.find((adv) => adv._id === advisorId)?.email ||
    'Advisor';

  const filterGroups = [
    ...(showAdvisorFilter
      ? [
          {
            key: 'advisor',
            label: 'Advisor',
            options: advisors.map((adv) => ({ label: adv.user?.fullName || adv.email || 'Advisor', value: adv._id })),
          },
        ]
      : []),
    {
      key: 'decisionStatus',
      label: 'Decision Status',
      options: DECISION_STATUS_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
    },
    {
      key: 'settlementOption',
      label: 'Settlement Option',
      options: SETTLEMENT_OPTION_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
    },
    {
      key: 'settlementStatus',
      label: 'Settlement Status',
      options: SETTLEMENT_STATUS_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
    },
  ];

  const selectedFilters = {
    advisor: selectedAdvisor ? [selectedAdvisor] : [],
    decisionStatus: selectedDecision ? [selectedDecision] : [],
    settlementOption: selectedSettlementOption ? [selectedSettlementOption] : [],
    settlementStatus: selectedSettlementStatus ? [selectedSettlementStatus] : [],
  };

  const canApplyFilters =
    JSON.stringify([...draftFilters.advisor].sort()) !== JSON.stringify(selectedFilters.advisor.slice().sort()) ||
    JSON.stringify([...draftFilters.decisionStatus].sort()) !== JSON.stringify(selectedFilters.decisionStatus.slice().sort()) ||
    JSON.stringify([...draftFilters.settlementOption].sort()) !== JSON.stringify(selectedFilters.settlementOption.slice().sort()) ||
    JSON.stringify([...draftFilters.settlementStatus].sort()) !== JSON.stringify(selectedFilters.settlementStatus.slice().sort());

  const handleToggleFilters = (key, value) => {
    // One value per group: ticking another replaces it, ticking it again clears it.
    setDraftFilters((prev) => ({ ...prev, [key]: (prev[key] || []).includes(value) ? [] : [value] }));
  };

  const handleApplyFilters = () => {
    const advisor = draftFilters.advisor?.[0];
    const decisionStatus = draftFilters.decisionStatus?.[0];
    const settlementOption = draftFilters.settlementOption?.[0];
    const settlementStatus = draftFilters.settlementStatus?.[0];
    setSelectedAdvisor(advisor || '');
    setSelectedDecision(decisionStatus || '');
    setSelectedSettlementOption(settlementOption || '');
    setSelectedSettlementStatus(settlementStatus || '');
    setIsFilterPanelOpen(false);
  };

  const handleCloseFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setDraftFilters({
      advisor: selectedAdvisor ? [selectedAdvisor] : [],
      decisionStatus: selectedDecision ? [selectedDecision] : [],
      settlementOption: selectedSettlementOption ? [selectedSettlementOption] : [],
      settlementStatus: selectedSettlementStatus ? [selectedSettlementStatus] : [],
    });
  };

  const handleClearFiltersDraft = () => setDraftFilters({ advisor: [], decisionStatus: [], settlementOption: [], settlementStatus: [] });

  // Requests with the status the coordinator sees (Expired) resolved.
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
        if (selectedSettlementStatus && financialStatus(req) !== selectedSettlementStatus) return false;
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

  // The server's credit-hour limit for deciding the open request.
  const [reviewLimit, setReviewLimit] = useState(null);
  const [reviewLimitError, setReviewLimitError] = useState('');
  const reviewId = activeReviewRequest?._id;
  const reviewStudentId = activeReviewRequest?.student?._id || activeReviewRequest?.student;
  const reviewTermId = activeReviewRequest?.term?._id || activeReviewRequest?.term;
  useEffect(() => {
    setReviewLimit(null);
    setReviewLimitError('');
    if (!reviewId || !reviewStudentId || !reviewTermId) return undefined;
    let current = true;
    extraHoursService
      .getLimit({ studentId: reviewStudentId, termId: reviewTermId, requestId: reviewId })
      .then((data) => { if (current) setReviewLimit(data); })
      .catch(() => { if (current) setReviewLimitError('unavailable'); });
    return () => { current = false; };
  }, [reviewId, reviewStudentId, reviewTermId]);

  const handleOpenReviewPage = (req) => {
    setResponseNote('');
    setDecisionError('');
    setDetailTab('request');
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
      const who = activeReviewRequest.student?.user?.fullName || 'the student';
      closeReviewPage();
      fetchRequests();
      const approvedText = activeReviewRequest.isSummer
        ? `The add summer course request of ${who} was approved. They can register for the course now.`
        : `The extra hours request of ${who} was approved. They can now choose how to pay.`;
      const rejectedText = activeReviewRequest.isSummer
        ? `The add summer course request of ${who} was rejected and the student was told.`
        : `The extra hours request of ${who} was rejected and the advisor was told.`;
      showSuccess(
        decision === 'APPROVED' ? approvedText : rejectedText,
        decision === 'APPROVED' ? 'Request approved' : 'Request rejected'
      );
    } catch (err) {
      setDecisionError(err.response?.data?.message || err.message || 'Could not update the request. Please try again.');
    } finally {
      setDeciding('');
    }
  };

  const handleDecision = (decision) => {
    if (!activeReviewRequest) return;
    const verb = decision === 'APPROVED' ? 'approve' : 'reject';
    showConfirm(
      decision === 'APPROVED' ? 'Approve request?' : 'Reject request?',
      `Are you sure you want to ${verb} this ${activeReviewRequest.isSummer ? 'add summer course' : 'extra credit hours'} request?`,
      () => executeUpdateDecision(decision),
      decision === 'APPROVED' ? 'Approve' : 'Reject'
    );
  };

  if (showLoader) {
    return (
      <div className="admin-users">
        <InteractiveLoadingScreen
          isReady={!loading}
          onSkip={() => setShowLoader(false)}
          label="Loading page…"
        />
      </div>
    );
  }

  // ==========================================
  // DETAILS PAGE VIEW MODE
  // ==========================================
  if (activeReviewRequest) {
    const request = activeReviewRequest;
    const studentName = request.student?.user?.fullName || 'Unknown student';
    const decision = STATUS_DISPLAY[request.displayStatus] || { label: titleCase(request.displayStatus) || 'Pending', tone: 'pending' };
    const isPending = request.displayStatus === 'PENDING';
    const hours = Number(request.requestedCreditHours) || 0;
    const eligibilityChecks = getEligibilityChecks(reviewLimit, reviewLimitError, hours);
    const subtotalByCode = new Map((request.itemizedCost?.subtotals || []).map((sub) => [sub.courseCode, sub]));
    const courseLines = (request.courses?.length ? request.courses : request.itemizedCost?.subtotals || []).map((course) => {
      const sub = subtotalByCode.get(course.courseCode) || {};
      const creditHours = course.creditHours ?? sub.creditHours ?? 0;
      const rate = sub.pricePerHour ?? (course.isRepeated ? 1000 : 800);
      const subtotal = sub.subtotal ?? creditHours * rate;
      return { ...course, creditHours, rate, subtotal };
    });
    const settlement = financialStatus(request);

    // The status and decision history is its own page, the same as the one of an Extra Hours Financials record.
    if (isHistoryView) return <FinancialRecordHistory record={request} />;

    return (
      <section className="acct-page">
        {/* ── The student and the request: one account card with a single "Request details" tab ── */}
        <article className="acct-card">
          <div className="acct-identity acct-identity--in-card">
            <div className="acct-identity__avatar" aria-hidden="true">{getInitials(studentName)}</div>
            <div className="acct-identity__copy slot-request__identity-copy">
              <div className="slot-request__name-row">
                <h3 className="acct-identity__name">{studentName}</h3>
                <StatusText tone={decision.tone}>{decision.label}</StatusText>
              </div>
              <p className="acct-identity__meta">{request.student?.user?.email || 'Student email unavailable'}</p>
            </div>
          </div>

          <div className="acct-tabs" role="tablist" aria-label="Request sections">
            {[['request', 'Request details'], ['courses', 'Requested courses'], ['eligibility', 'Eligibility checks']]
              .filter(([key]) => !(request.isSummer && key === 'eligibility'))
              .map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`request-tab-${key}`}
                aria-selected={detailTab === key}
                aria-controls="request-tabpanel"
                tabIndex={detailTab === key ? 0 : -1}
                className={`acct-tab${detailTab === key ? ' is-active' : ''}`}
                onClick={() => setDetailTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div id="request-tabpanel" role="tabpanel" aria-labelledby={`request-tab-${detailTab}`} className="acct-panel eh-financials__panel">
            {detailTab === 'request' && (
              <dl className="acct-grid">
                <Field label="Student ID" value={request.student?.studentId} />
                <Field label="Requesting advisor" value={request.advisor?.user?.fullName} />
                <Field label="Requested hours" value={`${hours} ${hours === 1 ? 'hour' : 'hours'}`} />
                {/* A status inside a field is coloured text with no dot, like Academic standing. */}
                {request.isSummer
                  ? <Field label="Request type" value={<span className="summer-tag">Summer</span>} />
                  : <Field label="Settlement status" value={<span className={`acct-status acct-status--${SETTLEMENT_TONES[settlement] || 'pending'}`}>{settlement}</span>} />}
                <Field
                  label="Submitted at"
                  value={request.createdAt ? new Date(request.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
                />
                {request.isSummer && request.studentReason && <Field label="Student reason" value={request.studentReason} wide />}
                {!isPending && request.coordinatorResponse && (
                  <>
                    <div className="slot-request__rule" role="separator" />
                    <Field label="Response note" value={request.coordinatorResponse} wide />
                  </>
                )}
              </dl>
            )}

            {detailTab === 'courses' && (
              <>
                {/* History icon: on the Subtotal header line, at the right edge, as in the Financials record. */}
                <button
                  type="button"
                  className="icon-btn eh-financials__history-btn"
                  title="View history"
                  aria-label="View the status and decision history of this request"
                  onClick={() => setSearchParams({ request: request._id, view: 'history' })}
                >
                  <HistoryIcon />
                </button>
              {courseLines.length === 0 ? (
                <p className="eh-financials__empty">No requested courses recorded.</p>
              ) : (
                <Table
                  columns={[
                    { title: 'Course', key: 'course', nowrap: true },
                    { title: 'Name', key: 'name' },
                    { title: 'Hours', key: 'hours', nowrap: true },
                    { title: 'Price per hour', key: 'rate', nowrap: true },
                    { title: 'Subtotal', key: 'amount', nowrap: true, minWidth: 160 }, // room for the history icon at the right edge
                  ]}
                  data={[
                    ...courseLines.map((course) => ({
                      key: course.courseCode,
                      course: course.courseCode,
                      name: course.courseName || '—',
                      hours: course.creditHours,
                      rate: `EGP ${Number(course.rate).toLocaleString()}`,
                      amount: `EGP ${Number(course.subtotal).toLocaleString()}`,
                    })),
                    {
                      key: 'total',
                      course: 'Total',
                      name: '',
                      hours,
                      rate: '',
                      amount: `EGP ${(request.itemizedCost?.totalCost || 0).toLocaleString()}`,
                      isTotal: true,
                    },
                  ]}
                  keyField="key"
                  className="eh-financials__receipt"
                  rowClassName={(row) => (row.isTotal ? 'is-total' : '')}
                />
              )}
              </>
            )}

            {detailTab === 'eligibility' && (
              <ul className="eh-details__checks">
                {eligibilityChecks.map((check) => (
                  <li key={check.label} className={check.passed ? 'is-passed' : 'is-failed'}>
                    <span className="eh-details__check-mark" aria-hidden="true">{check.passed ? '✓' : '✕'}</span>
                    <span>{check.label}</span>
                    <span className="eh-details__sr-only">{check.passed ? ' (passed)' : ' (not met)'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {isPending && (
            <div className="slot-request__decision slot-request__decision--in-card">
              {decisionError && <Notice variant="error">{decisionError}</Notice>}
              <label className="acct-label slot-request__note-label" htmlFor="extra-hours-response-note">
                Response note (optional)
              </label>
              <textarea
                id="extra-hours-response-note"
                className="slot-request__note"
                rows={3}
                value={responseNote}
                onChange={(event) => setResponseNote(event.target.value)}
                placeholder="For example, approved for prerequisite progression"
              />
              <div className="slot-request__actions">
                <button
                  type="button"
                  className="slot-request__btn slot-request__btn--outline"
                  disabled={Boolean(deciding)}
                  onClick={() => handleDecision('REJECTED')}
                >
                  {deciding === 'REJECTED' ? 'Rejecting…' : 'Reject'}
                </button>
                <button
                  type="button"
                  className="slot-request__btn slot-request__btn--primary"
                  disabled={Boolean(deciding)}
                  onClick={() => handleDecision('APPROVED')}
                >
                  {deciding === 'APPROVED' ? 'Approving…' : 'Approve'}
                </button>
              </div>
            </div>
          )}
        </article>

        <StateConfirmDialog
          state={dialogState}
          onClose={() => setDialogState({ ...dialogState, isOpen: false })}
          idPrefix="extra-hours-decision"
          eyebrow="Extra Credit Hours"
        />
      </section>
    );
  }

  // ==========================================
  // LIST VIEW MODE
  // ==========================================
  const columns = [
    {
      key: 'student',
      title: 'Student',
      render: (_, req) => (
        <>
          {req.student?.user?.fullName || 'N/A'}
          {req.isSummer && <span className="summer-tag">Summer</span>}
        </>
      ),
    },
    { key: 'studentId', title: 'Student ID', nowrap: true, render: (_, req) => req.student?.studentId || '—' },
    { key: 'advisor', title: 'Advisor', render: (_, req) => req.advisor?.user?.fullName || 'N/A' },
    {
      key: 'courses',
      title: 'Courses',
      nowrap: true,
      render: (_, req) => {
        const count = req.itemizedCost?.subtotals?.length || 0;
        return `${count} ${count === 1 ? 'course' : 'courses'}`;
      },
    },
    { key: 'cost', title: 'Itemized Cost', nowrap: true, render: (_, req) => `EGP ${(req.itemizedCost?.totalCost || 0).toLocaleString()}` },
    {
      key: 'decision',
      title: 'Decision',
      nowrap: true,
      render: (_, req) => {
        const decision = STATUS_DISPLAY[req.displayStatus] || { label: titleCase(req.displayStatus) || 'Pending', tone: 'pending' };
        return <StatusText tone={decision.tone}>{decision.label}</StatusText>;
      },
    },
    {
      key: 'settlement',
      title: 'Settlement',
      nowrap: true,
      render: (_, req) => {
        if (req.isSummer) return '—';
        const settlement = financialStatus(req);
        return <StatusText tone={SETTLEMENT_TONES[settlement] || 'pending'}>{settlement}</StatusText>;
      },
    },
  ];

  return (
    <div className="admin-users">
      <section className="slot-requests__filters filter-bar" aria-label="Extra credit hours request filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="extra-hours-requests-search">Search</label>
          <input
            id="extra-hours-requests-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by student ID or name"
          />
        </div>

        <div className="filter-bar__actions">
          <FilterTrigger count={activeFilterCount} onClick={() => { setDraftFilters(selectedFilters); setIsFilterPanelOpen(true); }} />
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
          {searchQuery.trim() && (
            <span className="active-filters__chip">
              Search: {searchQuery.trim()}
              <button type="button" aria-label="Remove search filter" onClick={() => setSearchQuery('')}>×</button>
            </span>
          )}
          {selectedAdvisor && (
            <span className="active-filters__chip">
              Advisor: {advisorFilterLabel(selectedAdvisor)}
              <button type="button" aria-label="Remove advisor filter" onClick={() => setSelectedAdvisor('')}>×</button>
            </span>
          )}
          {selectedDecision && (
            <span className="active-filters__chip">
              Decision Status: {DECISION_STATUS_OPTIONS.find((option) => option.value === selectedDecision)?.label || selectedDecision}
              <button type="button" aria-label="Remove decision status filter" onClick={() => setSelectedDecision('')}>×</button>
            </span>
          )}
          {selectedSettlementOption && (
            <span className="active-filters__chip">
              Settlement Option: {SETTLEMENT_OPTION_OPTIONS.find((option) => option.value === selectedSettlementOption)?.label || selectedSettlementOption}
              <button type="button" aria-label="Remove settlement option filter" onClick={() => setSelectedSettlementOption('')}>×</button>
            </span>
          )}
          {selectedSettlementStatus && (
            <span className="active-filters__chip">
              Settlement Status: {SETTLEMENT_STATUS_OPTIONS.find((option) => option.value === selectedSettlementStatus)?.label || selectedSettlementStatus}
              <button type="button" aria-label="Remove settlement status filter" onClick={() => setSelectedSettlementStatus('')}>×</button>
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
          <button type="button" className="admin-users__action" onClick={fetchRequests}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="admin-users__loading">Loading page…</div>
      ) : (
        <Table
          columns={columns}
          data={visibleRequests}
          keyField="_id"
          emptyMessage={hasFilters ? 'No extra hours requests match the current filters.' : 'No extra hours requests found.'}
          rowTitle={(req) => `Open the extra credit hours request of ${req.student?.user?.fullName || 'the student'}`}
          onRowClick={(req) => handleOpenReviewPage(req)}
        />
      )}
    </div>
  );
}