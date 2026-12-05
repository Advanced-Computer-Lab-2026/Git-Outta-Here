import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import StatusText from '../../components/common/StatusText/StatusText';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import { TrashIcon, CreateIcon } from '../../components/common/Icons/Icons';
import { FinancialRecordHistory, HistoryIcon } from '../../components/common/ExtraHours/ExtraHoursFinancialsView';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import { useAdvisingDeadline } from '../../hooks/useAdvisingDeadline';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import AdvisorExtraHoursRequestPage from './ExtraHoursRequestPage';
import { errorMessage, summerService } from '../../services/summerService';
import '../administrator/adminUsers.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../../components/common/ExtraHours/extraHoursFinancials.css';

// Reqs 83-87, 95, 96: the extra credit hours requests of this advisor's students.
//  /advisor/requests/extra-hours                   the list (filter bar, Filters drawer, shared table); a row opens the request
//  /advisor/requests/extra-hours?request=<id>      the request: the student and the decision in an account card with the tabs
//                                                  Request details and Requested courses; a pending request can be withdrawn
//                                                  (after the decision only a coordinator or administrator can cancel it)
//  /advisor/requests/extra-hours?request=<id>&view=history   its status and decision history
//  /advisor/requests/extra-hours?view=create       a new request (ExtraHoursRequestPage)

// Decision filter options and the decision shown: Pending waits (olive), Accepted is done (green), the rest are red.
const DECISION_OPTIONS = [
  { value: 'AWAITING_ADVISOR', label: 'Awaiting you' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
];
const STATUS_DISPLAY = {
  PENDING: { label: 'Pending', tone: 'pending' },
  APPROVED: { label: 'Accepted', tone: 'active' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  EXPIRED: { label: 'Expired', tone: 'danger' },
  AWAITING_ADVISOR: { label: 'Awaiting your decision', tone: 'pending' },
};
// Requests that still need someone are listed first.
const WAITING = ['AWAITING_ADVISOR', 'PENDING'];
const TABS = [['request', 'Request details'], ['courses', 'Requested courses']];

// What happens to a cancelled request's money, shown in its Request details.
function cancellationNote(req) {
  if (req.settlementStatus === 'Refunded') return "Cancelled. The payment was refunded to the student's wallet.";
  if (req.settlementStatus === 'Paid') return "Cancelled. Waiting for a coordinator or administrator to refund the payment to the student's wallet.";
  if (req.settlementStatus === 'Deferred to Next Installment') return 'Cancelled. Waiting for a coordinator or administrator to cancel the deferred charge.';
  if ((req.refundHistory || []).some((entry) => entry.type === 'DEFERRED_CANCEL')) return 'Cancelled. The deferred charge was removed from the next installment.';
  return 'Cancelled before payment. Nothing is charged.';
}

const asList = (value) => (Array.isArray(value) ? value : value?.data || []);

/**
 * Status shown to the advisor. A request cancelled after approval (it has a settlement status) reads as Cancelled;
 * one cancelled before review reads as Withdrawn. A request still pending after its term's advising deadline reads
 * as Expired (the same rule as slot change requests).
 */
function getDisplayStatus(req, deadlineByTermId, now = Date.now()) {
  if (req.status === 'CANCELLED') {
    // Req. 138: an add summer course request is only cancelled by expiring at the registration deadline.
    if (req.isSummer) return 'EXPIRED';
    return req.settlementStatus ? 'CANCELLED' : 'WITHDRAWN';
  }
  if (WAITING.includes(req.status)) {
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

export default function AdvisorExtraHoursRequestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestParam = searchParams.get('request') || '';
  const isCreate = searchParams.get('view') === 'create';
  const isHistory = searchParams.get('view') === 'history';
  const { showSuccess, showError } = useToast();
  // Reqs. 16, 17: after the active term's advising deadline no new petition can be created.
  const advisingDeadline = useAdvisingDeadline();

  const [requests, setRequests] = useState([]);
  const [deadlineByTermId, setDeadlineByTermId] = useState(() => new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useSessionState('advisor:extraHours:search', '');
  const [decision, setDecision] = useSessionState('advisor:extraHours:decision', '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState([]);

  const [tab, setTab] = useState('request');
  const [withdrawing, setWithdrawing] = useState(null);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [requestList, termList] = await Promise.all([advisorService.getExtraHoursRequests(), advisorService.getAcademicTerms()]);
      const map = new Map();
      asList(termList).forEach((term) => {
        const time = term?.advisingDeadline ? new Date(term.advisingDeadline).getTime() : NaN;
        if (!Number.isNaN(time)) map.set(String(term._id), time);
        const summerTime = term?.summer?.registrationDeadline ? new Date(term.summer.registrationDeadline).getTime() : NaN;
        if (!Number.isNaN(summerTime)) map.set(`summer:${term._id}`, summerTime);
      });
      setDeadlineByTermId(map);
      setRequests(asList(requestList));
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not load the extra hours requests. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isCreate) load();
  }, [load, isCreate]);

  useEffect(() => {
    setTab('request');
  }, [requestParam]);

  const decorated = useMemo(
    () => requests.map((req) => ({ ...req, displayStatus: getDisplayStatus(req, deadlineByTermId) })),
    [requests, deadlineByTermId]
  );

  // Search and the decision filter narrow the list together; pending requests come first, then the newest.
  const visibleRequests = useMemo(() => {
    const term = search.trim().toLowerCase();
    return decorated
      .filter((req) => {
        if (decision && req.displayStatus !== decision) return false;
        if (!term) return true;
        return [req.student?.studentId, req.student?.user?.fullName].some((v) => String(v || '').toLowerCase().includes(term));
      })
      .sort((a, b) => {
        if (WAITING.includes(a.displayStatus) && !WAITING.includes(b.displayStatus)) return -1;
        if (!WAITING.includes(a.displayStatus) && WAITING.includes(b.displayStatus)) return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [decorated, search, decision]);

  const openRequest = (req) => setSearchParams({ request: req._id });

  // Req. 138: the advisor forwards an add summer course request to the coordinator, or declines it.
  const [advisorNote, setAdvisorNote] = useState('');
  const [summerChoice, setSummerChoice] = useState(null);
  const [summerBusy, setSummerBusy] = useState(false);
  const [summerError, setSummerError] = useState('');

  const confirmSummerChoice = async () => {
    const { request, decision: choice } = summerChoice;
    setSummerBusy(true);
    setSummerError('');
    try {
      await summerService.advisorDecision(request._id, choice, advisorNote.trim() || undefined);
      const who = request.student?.user?.fullName || 'the student';
      showSuccess(
        choice === 'FORWARD'
          ? `The add summer course request of ${who} was forwarded to the coordinator.`
          : `The add summer course request of ${who} was declined and the student was told.`,
        choice === 'FORWARD' ? 'Request forwarded' : 'Request declined'
      );
      setSummerChoice(null);
      setAdvisorNote('');
      await load();
    } catch (err) {
      setSummerError(errorMessage(err, 'The request could not be updated.'));
    } finally {
      setSummerBusy(false);
    }
  };

  const summerDialog = summerChoice && (
    <ConfirmDialog
      idPrefix="summer-advisor-decision"
      title={summerChoice.decision === 'FORWARD' ? 'Forward this request?' : 'Decline this request?'}
      description={summerChoice.decision === 'FORWARD'
        ? 'The coordinator makes the final decision.'
        : 'The request ends here and the student is told.'}
      tone={summerChoice.decision === 'FORWARD' ? 'primary' : 'danger'}
      confirmLabel={summerChoice.decision === 'FORWARD' ? 'Forward' : 'Decline'}
      busy={summerBusy}
      error={summerError}
      onCancel={() => setSummerChoice(null)}
      onConfirm={confirmSummerChoice}
    />
  );

  const askToWithdraw = (req) => {
    setWithdrawing(req);
    setWithdrawReason('');
  };

  const confirmWithdraw = async () => {
    setWithdrawBusy(true);
    try {
      await advisorService.withdrawExtraHoursRequest(withdrawing._id, withdrawReason);
      showSuccess(`The extra hours petition of ${withdrawing.student?.user?.fullName || 'the student'} was withdrawn before review.`, 'Petition withdrawn');
      setWithdrawing(null);
      load();
    } catch (err) {
      setWithdrawing(null);
      showError(err.response?.data?.message || err.message || 'The petition could not be withdrawn.', 'Withdrawal failed');
    } finally {
      setWithdrawBusy(false);
    }
  };

  const withdrawDialog = withdrawing && (
    <ConfirmDialog
      idPrefix="withdraw-petition"
      eyebrow="Extra Credit Hours"
      title="Withdraw this petition?"
      description={(
        <>
          The extra hours petition for <strong>{withdrawing.student?.user?.fullName || 'the student'}</strong> (
          {withdrawing.requestedCreditHours} credit hours, EGP {withdrawing.itemizedCost?.totalCost?.toLocaleString() || 0}) will be
          cancelled before the coordinator reviews it. This cannot be undone.
        </>
      )}
      tone="danger"
      cancelLabel="Keep Petition"
      confirmLabel={withdrawBusy ? 'Withdrawing…' : 'Withdraw Petition'}
      busy={withdrawBusy}
      onCancel={() => setWithdrawing(null)}
      onConfirm={confirmWithdraw}
    >
      <div className="confirm-dialog__field">
        <label htmlFor="withdraw-petition-reason">Reason for withdrawal (optional)</label>
        <textarea
          id="withdraw-petition-reason"
          value={withdrawReason}
          onChange={(e) => setWithdrawReason(e.target.value)}
          placeholder="For example, the student changed the course selection"
          rows={3}
        />
      </div>
    </ConfirmDialog>
  );

  // ---------- New request ----------
  if (isCreate) return <AdvisorExtraHoursRequestPage />;

  // ---------- One request ----------
  if (requestParam) {
    if (loading) {
      return (
        <section className="acct-page">
          <div className="acct-skeleton slot-request__skeleton" aria-busy="true" />
        </section>
      );
    }
    const request = decorated.find((req) => String(req._id) === requestParam);
    if (error || !request) {
      return (
        <section className="acct-page">
          <div className="slot-request__state" role="alert">
            <p>{error || 'This extra hours request could not be found.'}</p>
            <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
          </div>
        </section>
      );
    }

    // The status and decision history is its own page, the same as the one of an Extra Hours Financials record.
    if (isHistory) return <FinancialRecordHistory record={request} />;

    const studentName = request.student?.user?.fullName || 'Unknown student';
    const shown = STATUS_DISPLAY[request.displayStatus] || { label: request.displayStatus || 'Pending', tone: 'pending' };
    const isPending = request.displayStatus === 'PENDING' && !request.isSummer;
    const awaitingMe = request.displayStatus === 'AWAITING_ADVISOR';
    const hours = Number(request.requestedCreditHours) || 0;
    const subtotalByCode = new Map((request.itemizedCost?.subtotals || []).map((sub) => [sub.courseCode, sub]));
    const lines = (request.courses?.length ? request.courses : request.itemizedCost?.subtotals || []).map((course) => {
      const sub = subtotalByCode.get(course.courseCode) || {};
      const creditHours = course.creditHours ?? sub.creditHours ?? 0;
      const rate = sub.pricePerHour ?? (course.isRepeated ? 1000 : 800);
      return { ...course, creditHours, rate, subtotal: sub.subtotal ?? creditHours * rate };
    });
    const responseNote = request.coordinatorResponse
      || (request.displayStatus === 'WITHDRAWN' ? 'Withdrawn before review.'
        : request.displayStatus === 'EXPIRED' ? 'Expired before review.'
          : ['APPROVED', 'CANCELLED'].includes(request.displayStatus) ? 'Approved.'
            : request.displayStatus === 'REJECTED' ? 'Rejected.'
              : awaitingMe ? 'Waiting for your decision.'
                : 'Waiting for the coordinator.');

    return (
      <section className="acct-page">
        <article className="acct-card">
          <div className="acct-identity acct-identity--in-card">
            <div className="acct-identity__avatar" aria-hidden="true">{getInitials(studentName)}</div>
            <div className="acct-identity__copy slot-request__identity-copy">
              <div className="slot-request__name-row">
                <h3 className="acct-identity__name">{studentName}</h3>
                <StatusText tone={shown.tone}>{shown.label}</StatusText>
              </div>
              <p className="acct-identity__meta">{request.student?.user?.email || 'Student email unavailable'}</p>
            </div>
          </div>

          <div className="acct-tabs" role="tablist" aria-label="Request sections">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`request-tab-${key}`}
                aria-selected={tab === key}
                aria-controls="request-tabpanel"
                tabIndex={tab === key ? 0 : -1}
                className={`acct-tab${tab === key ? ' is-active' : ''}`}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div id="request-tabpanel" role="tabpanel" aria-labelledby={`request-tab-${tab}`} className="acct-panel eh-financials__panel">
            {tab === 'request' && (
              <dl className="acct-grid">
                <Field label="Student ID" value={request.student?.studentId} />
                <Field label="Term" value={request.term?.name || 'Current term'} />
                <Field label="Requested hours" value={`${hours} ${hours === 1 ? 'hour' : 'hours'}`} />
                <Field label="Courses" value={`${lines.length} ${lines.length === 1 ? 'course' : 'courses'}`} />
                <Field label={request.isSummer ? 'Price at registration' : 'Itemized cost'} value={`EGP ${(request.itemizedCost?.totalCost || 0).toLocaleString()}`} />
                {request.isSummer && <Field label="Request type" value={<span className="summer-tag">Summer</span>} />}
                {request.isSummer && request.studentReason && <Field label="Student reason" value={request.studentReason} wide />}
                <Field label="Submitted at" value={request.createdAt ? new Date(request.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'} />
                <div className="slot-request__rule" role="separator" />
                <Field label={awaitingMe ? 'Next step' : 'Coordinator response'} value={responseNote} wide />
                {request.displayStatus === 'CANCELLED' && (
                  <Field
                    label="Cancellation"
                    value={request.cancellationReason ? `${cancellationNote(request)} Reason: ${request.cancellationReason}` : cancellationNote(request)}
                    wide
                  />
                )}
              </dl>
            )}

            {tab === 'courses' && (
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
                {lines.length === 0 ? (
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
                      ...lines.map((course) => ({
                        key: course.courseCode,
                        course: course.courseCode,
                        name: course.courseName || '—',
                        hours: course.creditHours,
                        rate: `EGP ${Number(course.rate).toLocaleString()}`,
                        amount: `EGP ${Number(course.subtotal).toLocaleString()}`,
                      })),
                      { key: 'total', course: 'Total', name: '', hours, rate: '', amount: `EGP ${(request.itemizedCost?.totalCost || 0).toLocaleString()}`, isTotal: true },
                    ]}
                    keyField="key"
                    className="eh-financials__receipt"
                    rowClassName={(row) => (row.isTotal ? 'is-total' : '')}
                  />
                )}
              </>
            )}
          </div>

          {awaitingMe && (
            <div className="slot-request__decision slot-request__decision--in-card">
              <label className="acct-label slot-request__note-label" htmlFor="summer-advisor-note">Note (optional)</label>
              <textarea
                id="summer-advisor-note"
                className="slot-request__note"
                rows={3}
                value={advisorNote}
                onChange={(event) => setAdvisorNote(event.target.value)}
                placeholder="For example, needed to stay on track for graduation"
              />
              <div className="slot-request__actions">
                <button type="button" className="slot-request__btn slot-request__btn--outline" onClick={() => { setSummerError(''); setSummerChoice({ request, decision: 'DECLINE' }); }}>
                  Decline
                </button>
                <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={() => { setSummerError(''); setSummerChoice({ request, decision: 'FORWARD' }); }}>
                  Forward to Coordinator
                </button>
              </div>
            </div>
          )}

          {isPending && (
            <div className="slot-request__decision slot-request__decision--in-card">
              <div className="slot-request__actions">
                <button type="button" className="slot-request__btn slot-request__btn--withdraw" onClick={() => askToWithdraw(request)}>
                  Withdraw Petition
                </button>
              </div>
            </div>
          )}
        </article>
        {withdrawDialog}
        {summerDialog}
      </section>
    );
  }

  // ---------- The list ----------
  const filterGroups = [{ key: 'decision', label: 'Decision Status', options: DECISION_OPTIONS }];
  const applied = decision ? [decision] : [];
  const canApply = JSON.stringify([...draft].sort()) !== JSON.stringify([...applied].sort());
  const activeCount = (search.trim() ? 1 : 0) + (decision ? 1 : 0);
  const hasFilters = activeCount > 0;
  const clearAll = () => {
    setSearch('');
    setDecision('');
    setDraft([]);
  };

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
    { key: 'hours', title: 'Requested Hours', nowrap: true, render: (_, req) => `${req.requestedCreditHours} ${Number(req.requestedCreditHours) === 1 ? 'hour' : 'hours'}` },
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
        const shown = STATUS_DISPLAY[req.displayStatus] || { label: req.displayStatus || 'Pending', tone: 'pending' };
        return <StatusText tone={shown.tone}>{shown.label}</StatusText>;
      },
    },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, req) => (
        <div className="adv-request__row-actions">
          {req.displayStatus === 'PENDING' && !req.isSummer && (
            <button
              type="button"
              className="icon-btn is-danger"
              title="Withdraw petition"
              aria-label={`Withdraw the petition of ${req.student?.user?.fullName || 'the student'}`}
              onClick={() => askToWithdraw(req)}
            >
              <TrashIcon />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="admin-users">
      {advisingDeadline.passed && (
        <DeadlineNotice>{`The advising deadline${advisingDeadline.termName ? ` for ${advisingDeadline.termName}` : ''} has passed. New extra hours requests can no longer be created.`}</DeadlineNotice>
      )}
      <section className="slot-requests__filters filter-bar" aria-label="Extra credit hours request filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="extra-hours-requests-search">Search</label>
          <input
            id="extra-hours-requests-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID or name"
            autoComplete="off"
          />
        </div>
        <div className="filter-bar__actions">
          <FilterTrigger count={activeCount} onClick={() => { setDraft([...applied]); setFiltersOpen(true); }} />
          <button
            type="button"
            className="icon-btn filter-bar__icon-btn"
            title={advisingDeadline.passed ? 'The advising deadline has passed' : 'Request extra hours'}
            aria-label="Request extra credit hours for a student"
            disabled={advisingDeadline.passed}
            onClick={() => setSearchParams({ view: 'create' })}
          >
            <CreateIcon />
          </button>
        </div>
      </section>

      <FilterDrawer
        isOpen={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        groups={filterGroups}
        selected={{ decision: draft }}
        onToggle={(_, value) => setDraft((prev) => (prev.includes(value) ? [] : [value]))}
        onApply={() => { setDecision(draft[0] || ''); setFiltersOpen(false); }}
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
          {decision && (
            <span className="active-filters__chip">
              Decision Status: {DECISION_OPTIONS.find((o) => o.value === decision)?.label || decision}
              <button type="button" aria-label="Remove decision status filter" onClick={() => setDecision('')}>×</button>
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
        <div className="admin-users__loading">Loading extra credit hours requests…</div>
      ) : (
        <Table
          columns={columns}
          data={visibleRequests}
          keyField="_id"
          emptyMessage={hasFilters ? 'No extra hours requests match the current search and filters.' : 'No extra hours requests found.'}
          rowTitle={(req) => `Open the extra credit hours request of ${req.student?.user?.fullName || 'the student'}`}
          onRowClick={openRequest}
        />
      )}
      {withdrawDialog}
    </div>
  );
}
