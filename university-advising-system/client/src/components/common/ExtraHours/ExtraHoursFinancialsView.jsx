import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useLocation } from 'react-router-dom';
import { usePageTitleSuffix } from '../../layout/PageTitleContext';
import Table from '../Table/Table';
import SearchBar from '../SearchBar/SearchBar';
import ConfirmDialog from '../ConfirmDialog/ConfirmDialog';
import Filter from '../Filter/Filter';
import DatePicker from '../DatePicker/DatePicker';
import { extraHoursService } from '../../../services/extraHoursService';
import { exportExtraHoursFinancialCsv } from '../../../utils/extraHoursFinancialCsv';
import { financialStatus, settlementOptionName } from '../../../utils/extraHoursFormat';
import ExportIconButton from '../ExportIconButton/ExportIconButton';
import '../ProfileView/AccountProfileView.css';
import './extraHoursFinancials.css';
import { useSessionState } from '../../../hooks/useSessionState';

const ALL = { label: 'All', value: '' };

const SETTLEMENT_OPTIONS = [
  ALL,
  { value: 'WALLET', label: 'Wallet' },
  { value: 'GATEWAY', label: 'Card' },
  { value: 'INSTALLMENT', label: 'Installment' },
  { value: 'PENDING', label: 'Pending' },
];

const STATUS_OPTIONS = [
  ALL,
  { value: 'Awaiting Payment Choice', label: 'Awaiting Payment Choice' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Deferred to Next Installment', label: 'Deferred to Next Installment' },
  { value: 'Failed', label: 'Failed' },
  { value: 'Cancelled', label: 'Cancelled' },
  { value: 'Refunded', label: 'Refunded' },
];

// The calendar day ('YYYY-MM-DD', local time) of a timestamp, to compare with the date picker.
function localDay(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Paid is the only settled-in-full state (green). Waiting states are olive, Failed is danger red,
// and records that were closed out (Cancelled, Refunded) are grey.
const STATUS_TONES = {
  Paid: 'active',
  'Awaiting Payment Choice': 'pending',
  'Deferred to Next Installment': 'pending',
  Failed: 'danger',
  Cancelled: 'muted',
  Refunded: 'muted',
};

const labelOf = (options, value) => options.find((option) => option.value === value)?.label || value;


/** Request shown as REQ-###### (last six characters of the id). */
function requestRef(id) {
  return id ? `REQ-${String(id).slice(-6).toUpperCase()}` : '—';
}

/**
 * Transaction reference (payments) or deferred-charge reference (deferrals).
 * The record itself does not carry it, so it is read from the settlement event
 * in the request's history.
 */
// The server sends the reference from the request's Payment or DeferredCharge; older history entries are the fallback.
function settlementReference(record) {
  if (record?.reference) return String(record.reference);
  const events = Array.isArray(record?.decisionHistory) ? record.decisionHistory : [];
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const meta = events[i]?.metadata || {};
    const ref =
      meta.transactionReference ||
      meta.installmentReference ||
      meta.deferralReference ||
      meta.deferredChargeReference ||
      meta.reference;
    if (ref) return String(ref);
  }
  return '';
}

function relevantDate(record) {
  return record?.updatedAt || record?.createdAt;
}

function formatDate(value, withTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return withTime
    ? date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const formatAmount = (record) => `EGP ${(record?.itemizedCost?.totalCost || 0).toLocaleString()}`;

/** There is no settlement option until the student chooses one. */
function settlementOptionLabel(record) {
  const option = record?.settlementOption;
  return !option || option === 'PENDING' ? '—' : settlementOptionName(option);
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function StatusText({ status }) {
  return (
    <span className={`eh-status is-${STATUS_TONES[status] || 'pending'}`}>
      <span aria-hidden="true" />
      {status || '—'}
    </span>
  );
}

export function HistoryIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <polyline points="3 4 3 9 8 9" />
      <polyline points="12 7 12 12 15 14" />
    </svg>
  );
}

// The same wording the decision history shows, as plain text for a table cell.
function cleanEventNote(note) {
  if (typeof note !== 'string') return '';
  if (note.startsWith('Advisor petitioned for ') && note.includes('course(s)')) {
    const match = note.match(/across (\d+ course\(s\))/);
    return `Advisor petitioned for extra credit hours across ${match ? match[1] : '1 course(s)'}.`;
  }
  if (note.includes('credit hours are active on student schedule') || note.includes('credit hours registered and active') || note.includes('Hours Activated')) {
    return 'The extra credit hours are active on student schedule.';
  }
  if (note.startsWith('Payment of EGP ') || note.startsWith('Payment completed via ')) {
    return note
      .replace(/Payment of EGP [\d,]+ completed via /, 'Payment completed via ')
      .replace(/\s*Approved \+\d+ credit hours are active on student schedule\./, '')
      .replace(/\s*\+\d+ approved credit hours registered and active in student term schedule\./, '');
  }
  if (note.startsWith('Overload tuition of EGP ') || note.startsWith('Settlement deferred to ')) {
    return note
      .replace(
        /Overload tuition of EGP [\d,]+ deferred to upcoming university installment bill\. Reference: ([^\.\s]+).*/,
        'Settlement deferred to upcoming university installment. Deferral Reference: $1.'
      )
      .replace(/\s*Approved \+\d+ credit hours are active on student schedule\./, '');
  }
  return note;
}

/**
 * Status and decision history of one financial record or extra hours request (Req. 95), on its own page:
 * one list, newest event first, no boxes inside boxes. The Coordinator's Extra Hours request details open the
 * same page from the history icon of their Requested courses tab.
 */
export function FinancialRecordHistory({ record }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  usePageTitleSuffix(record.student?.user?.fullName);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    extraHoursService
      .getRequestHistory(record._id)
      .then((response) => {
        if (!isCurrent) return;
        const timeline = Array.isArray(response?.data?.timeline) ? response.data.timeline : [];
        setEvents([...timeline].reverse().map((event, index) => ({ ...event, _key: index })));
      })
      .catch((err) => {
        if (isCurrent) setError(err.response?.data?.message || 'Could not load the history. Please try again.');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [record._id, reloadKey]);

  if (error) {
    return (
      <div className="eh-financials__state is-error" role="alert">
        <p>{error}</p>
        <button type="button" className="btn btn--primary" onClick={() => setReloadKey((key) => key + 1)}>Try Again</button>
      </div>
    );
  }

  if (loading) return <div className="eh-financials__state">Loading history…</div>;

  if (events.length === 0) {
    return <div className="eh-financials__state">No events have been recorded for this record yet.</div>;
  }

  // Same look as the notification list: one outlined list, a dot, title with the time beside it, then the text.
  return (
    <ul className="eh-financials__events">
      {events.map((event, index) => {
        const actor = event.actor?.name === 'Academic Coordinator' ? 'Minerva McGonagall' : event.actor?.name;
        const title = event.title?.startsWith('Coordinator Decision')
          ? 'Coordinator Decision'
          : (event.title || event.status || 'Event');
        return (
          <li key={event._key} className={`eh-financials__event${index === 0 ? ' is-latest' : ''}`}>
            <span className="eh-financials__event-dot" aria-hidden="true" />
            <div className="eh-financials__event-copy">
              <div className="eh-financials__event-head">
                <span className="eh-financials__event-title">{actor ? `${title} · ${actor}` : title}</span>
                <time className="eh-financials__event-time" dateTime={event.timestamp || undefined}>
                  {formatDate(event.timestamp, true)}
                </time>
              </div>
              <p className="eh-financials__event-note">{cleanEventNote(event.note) || '—'}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Extra hours financial records for the Coordinator and Administrator portals
 * (Reqs 98-102): list, search, filter by date / settlement option / status, open a record,
 * and refund a paid charge or cancel an unpaid deferred charge.
 *
 * Props:
 *  - userRole  role passed to the decision history ('COORDINATOR' | 'ADMINISTRATOR')
 */
export default function ExtraHoursFinancialsView({ userRole = 'COORDINATOR' }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = useLocation().pathname;
  const [searchQuery, setSearchQuery] = useSessionState(`${pathname}:search`, '');
  const [settlementOption, setSettlementOption] = useSessionState(`${pathname}:settlementOption`, '');
  const [status, setStatus] = useSessionState(`${pathname}:status`, '');
  const [date, setDate] = useSessionState(`${pathname}:date`, '');

  // Details page: flagged in the URL (?record=<id>) so the shell's Back
  // button (and the browser's) returns to the records list.
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedRecordId = searchParams.get('record');

  // Refund / cancel-deferred-charge flow
  const [detailTab, setDetailTab] = useState('record'); // 'record' | 'cost'
  const [isConfirmingRefund, setIsConfirmingRefund] = useState(false);
  // 'reverse': refund or cancel the deferred charge (cancelling an approved request too);
  // 'cancel': cancel an approved request that is not paid yet.
  const [actionKind, setActionKind] = useState('reverse');
  const [actionReason, setActionReason] = useState('');
  const [refundStatus, setRefundStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [refundError, setRefundError] = useState('');

  const fetchRecords = async () => {
    setLoading(true);
    setError('');
    try {
      const responseData = await extraHoursService.getFinancialRecords();
      setRecords(responseData.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load financial records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  // A different record opens on its first tab.
  useEffect(() => {
    setDetailTab('record');
  }, [selectedRecordId]);

  const hasFilters = Boolean(searchQuery.trim() || settlementOption || status || date);

  const clearFilters = () => {
    setSearchQuery('');
    setSettlementOption('');
    setStatus('');
    setDate('');
  };

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (settlementOption && rec.settlementOption !== settlementOption) return false;
      if (status && financialStatus(rec) !== status) return false;

      // Only the records of the chosen day.
      if (date && localDay(relevantDate(rec)) !== date) return false;

      if (query) {
        // Req. 99: student ID, request ID, transaction reference or deferred-charge reference.
        const haystack = [
          rec.student?.studentId,
          rec._id,
          requestRef(rec._id),
          settlementReference(rec),
        ].map((value) => String(value || '').toLowerCase());
        if (!haystack.some((value) => value.includes(query))) return false;
      }

      return true;
    });
  }, [records, searchQuery, settlementOption, status, date]);

  const selectedRecord = selectedRecordId
    ? records.find((rec) => rec._id === selectedRecordId) || null
    : null;

  const handleRefundSubmit = async () => {
    if (!selectedRecord) return;
    setRefundStatus('loading');
    setRefundError('');
    try {
      const reason = actionReason.trim();
      if (actionKind === 'cancel') await extraHoursService.cancelRequest(selectedRecord._id, reason);
      else await extraHoursService.refundOrCancelRecord(selectedRecord._id, selectedRecord.status === 'APPROVED' ? reason : '');
      setRefundStatus('success');
      fetchRecords();
    } catch (err) {
      setRefundStatus('error');
      setRefundError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Failed to reverse the charge.'
      );
    }
  };

  const closeRefundFlow = () => {
    if (refundStatus === 'loading') return;
    setIsConfirmingRefund(false);
    setActionReason('');
    setRefundStatus('idle');
    setRefundError('');
  };

  useEffect(() => {
    if (!isConfirmingRefund) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeRefundFlow();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  });

  const columns = [
    {
      title: 'Student',
      key: 'studentName',
      minWidth: 170,
      render: (_, rec) => rec.student?.user?.fullName || 'N/A',
    },
    {
      title: 'Request',
      key: 'request',
      nowrap: true,
      render: (_, rec) => requestRef(rec._id),
    },
    {
      title: 'Amount',
      key: 'amount',
      nowrap: true,
      render: (_, rec) => formatAmount(rec),
    },
    {
      title: 'Reference',
      key: 'reference',
      render: (_, rec) => <span className="eh-financials__wrap">{settlementReference(rec) || '—'}</span>,
    },
    {
      title: 'Date',
      key: 'relevantDate',
      nowrap: true,
      render: (_, rec) => formatDate(relevantDate(rec)),
    },
    {
      title: 'Status',
      key: 'status',
      render: (_, rec) => <StatusText status={financialStatus(rec)} />,
    },
  ];

  // DETAILS VIEW
  if (selectedRecordId) {
    if (loading && !selectedRecord) {
      return (
        <section className="acct-page">
          <div className="acct-skeleton eh-financials__skeleton" aria-busy="true" />
        </section>
      );
    }

    if (!selectedRecord) {
      return (
        <section className="acct-page">
          <div className="eh-financials__state is-error" role="alert">
            <p>{error || 'This financial record could not be found.'}</p>
            <button type="button" className="btn btn--primary" onClick={fetchRecords}>Try Again</button>
          </div>
        </section>
      );
    }

    if (searchParams.get('view') === 'history') return <FinancialRecordHistory record={selectedRecord} />;

    const hours = Number(selectedRecord.requestedCreditHours) || 0;
    const subtotals = selectedRecord.itemizedCost?.subtotals || [];
    // A paid or deferred request (approved, or cancelled and waiting) is reversed; reversing an approved one
    // cancels it in the same step. An approved request that is not paid yet is only cancelled.
    const canReverse = ['APPROVED', 'CANCELLED'].includes(selectedRecord.status)
      && ['Paid', 'Deferred to Next Installment'].includes(selectedRecord.settlementStatus);
    const canCancel = selectedRecord.status === 'APPROVED'
      && (!selectedRecord.settlementStatus || ['Awaiting Payment Choice', 'Failed'].includes(selectedRecord.settlementStatus));
    const cancelsNow = selectedRecord.status === 'APPROVED';
    const isPaid = selectedRecord.settlementStatus === 'Paid';
    const studentName = selectedRecord.student?.user?.fullName || 'Unknown student';
    const isCancelAction = actionKind === 'cancel';
    const reverseLabel = isPaid ? 'Refund to Wallet' : 'Cancel Deferred Charge';
    const actionLabel = isCancelAction ? 'Cancel Request' : reverseLabel;
    const openAction = (kind) => {
      setActionKind(kind);
      setActionReason('');
      setIsConfirmingRefund(true);
    };
    const confirmTitle = isCancelAction
      ? 'Cancel this request?'
      : isPaid ? 'Refund this charge to the wallet?' : 'Cancel this deferred charge?';
    const confirmDescription = isCancelAction
      ? `The approved extra hours request of ${studentName} will be cancelled before payment, so nothing is charged. This cannot be undone.`
      : `${cancelsNow ? 'The request will be cancelled, and the' : 'The'} extra hours and the courses added to ${studentName}'s schedule will be revoked. This cannot be undone.`;

    const receiptColumns = [
      { title: 'Course', key: 'course', nowrap: true },
      { title: 'Hours', key: 'hours', nowrap: true },
      { title: 'Price per hour', key: 'rate', nowrap: true },
      { title: 'Subtotal', key: 'amount', nowrap: true },
    ];

    const fields = [
      { label: 'Student ID', value: selectedRecord.student?.studentId },
      { label: 'Request', value: requestRef(selectedRecord._id) },
      { label: 'Requested hours', value: `${hours} ${hours === 1 ? 'hour' : 'hours'}` },
      { label: 'Amount', value: formatAmount(selectedRecord) },
      { label: 'Settlement option', value: settlementOptionLabel(selectedRecord) },
      { label: 'Reference', value: settlementReference(selectedRecord) },
      { label: 'Date', value: formatDate(relevantDate(selectedRecord), true) },
    ];
    // Req. 102: a cancelled deferred charge is kept, with when, by whom and why.
    const deferralCancellation = (selectedRecord.refundHistory || []).find((entry) => entry.type === 'DEFERRED_CANCEL');
    if (deferralCancellation) {
      fields.push(
        { label: 'Deferred charge cancelled on', value: formatDate(deferralCancellation.refundedAt, true) },
        { label: 'Cancelled by', value: deferralCancellation.refundedBy?.fullName },
        { label: 'Cancellation reason', value: selectedRecord.cancellationReason },
      );
    }

    return (
      <section className="acct-page">
        <article className="acct-card">
          <div className="acct-identity acct-identity--in-card">
            <div className="acct-identity__avatar" aria-hidden="true">{getInitials(studentName)}</div>
            <div className="acct-identity__copy eh-financials__identity-copy">
              <div className="eh-financials__name-row">
                <h3 className="acct-identity__name">{studentName}</h3>
                <StatusText status={financialStatus(selectedRecord)} />
              </div>
              <p className="acct-identity__meta">{selectedRecord.student?.user?.email || '—'}</p>
            </div>
          </div>

          <div className="acct-tabs" role="tablist" aria-label="Record sections">
            {[['record', 'Record details'], ['cost', 'Itemized cost']].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`eh-tab-${key}`}
                aria-selected={detailTab === key}
                aria-controls="eh-tabpanel"
                tabIndex={detailTab === key ? 0 : -1}
                className={`acct-tab${detailTab === key ? ' is-active' : ''}`}
                onClick={() => setDetailTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div id="eh-tabpanel" role="tabpanel" aria-labelledby={`eh-tab-${detailTab}`} className="acct-panel eh-financials__panel">
            {detailTab === 'record' ? (
              <>
                <dl className="acct-grid">
                  {fields.map((field) => (
                    <div key={field.label} className="acct-field">
                      <dt className="acct-label">{field.label}</dt>
                      <dd className="acct-value">{field.value || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <>
                {/* History icon: on the Subtotal header line, at the right edge. */}
                <button
                  type="button"
                  className="icon-btn eh-financials__history-btn"
                  title="View history"
                  aria-label="View the status and decision history of this record"
                  onClick={() => setSearchParams({ record: selectedRecord._id, view: 'history' })}
                >
                  <HistoryIcon />
                </button>
                {subtotals.length === 0 ? (
                  <p className="eh-financials__empty">No itemized cost recorded.</p>
                ) : (
              <Table
                columns={receiptColumns}
                data={[
                  ...subtotals.map((sub) => ({
                    key: sub.courseCode,
                    course: sub.courseCode,
                    hours: sub.creditHours,
                    rate: sub.pricePerHour ? `EGP ${Number(sub.pricePerHour).toLocaleString()}` : '—',
                    amount: `EGP ${(sub.subtotal || 0).toLocaleString()}`,
                  })),
                  {
                    key: 'total',
                    course: 'Total',
                    hours,
                    rate: '',
                    amount: formatAmount(selectedRecord),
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

            {(canReverse || canCancel) && (
              <div className="eh-financials__card-actions">
                <button type="button" className="eh-financials__reverse" onClick={() => openAction(canReverse ? 'reverse' : 'cancel')}>
                  {canReverse ? reverseLabel : 'Cancel Request'}
                </button>
              </div>
            )}
          </div>
        </article>

        {isConfirmingRefund && (refundStatus === 'success' ? (
          <ConfirmDialog
            idPrefix="eh-reverse"
            eyebrow="Extra Hours Financials"
            title={isCancelAction ? 'Request cancelled' : 'Charge reversed'}
            description={isCancelAction
              ? 'The request is cancelled and the student will not be charged.'
              : "The record is updated and the student's schedule has been adjusted."}
            cancelLabel={null}
            confirmLabel="Done"
            onCancel={closeRefundFlow}
            onConfirm={closeRefundFlow}
          />
        ) : (
          <ConfirmDialog
            idPrefix="eh-reverse"
            eyebrow="Extra Hours Financials"
            title={refundStatus === 'error'
              ? (isCancelAction ? 'Could not cancel the request' : 'Could not reverse the charge')
              : confirmTitle}
            description={refundStatus === 'error' ? refundError : confirmDescription}
            tone="danger"
            cancelLabel="Go Back"
            confirmLabel={refundStatus === 'loading' ? 'Processing…' : refundStatus === 'error' ? 'Try Again' : actionLabel}
            busy={refundStatus === 'loading'}
            onCancel={closeRefundFlow}
            onConfirm={handleRefundSubmit}
          >
            {cancelsNow && refundStatus !== 'error' && (
              <div className="confirm-dialog__field">
                <label htmlFor="eh-reverse-reason">Reason for cancellation (optional)</label>
                <textarea
                  id="eh-reverse-reason"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="For example, the student dropped the course"
                  rows={3}
                />
              </div>
            )}
          </ConfirmDialog>
        ))}
      </section>
    );
  }

  // LIST VIEW
  const emptyMessage = hasFilters
    ? 'No financial records match these filters.'
    : 'There are no extra hours financial records yet.';

  return (
    <div className="eh-financials">
      <div className="filter-bar" aria-label="Extra hours financial record filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="extra-hours-financials-search">Search records</label>
          <SearchBar
            id="extra-hours-financials-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Student ID, request ID, or reference"
          />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--wide"
          label="Status"
          options={STATUS_OPTIONS}
          selected={status}
          onChange={setStatus}
        />
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Settlement"
          options={SETTLEMENT_OPTIONS}
          selected={settlementOption}
          onChange={setSettlementOption}
        />
        <div className="filter-bar__field filter-bar__field--date">
          <label htmlFor="extra-hours-financials-date">Date:</label>
          <DatePicker
            id="extra-hours-financials-date"
            ariaLabel="Date"
            value={date}
            onChange={setDate}
          />
        </div>
        <div className="filter-bar__actions">
          <ExportIconButton
            className="filter-bar__icon-btn"
            onClick={() => exportExtraHoursFinancialCsv(filteredRecords)}
            disabled={loading || filteredRecords.length === 0}
            title="Export CSV"
            label="Export the displayed financial records as CSV"
          />
        </div>
      </div>

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {searchQuery.trim() && (
            <span className="active-filters__chip">
              Search: {searchQuery.trim()}
              <button type="button" aria-label="Remove search filter" onClick={() => setSearchQuery('')}>×</button>
            </span>
          )}
          {status && (
            <span className="active-filters__chip">
              Status: {labelOf(STATUS_OPTIONS, status)}
              <button type="button" aria-label="Remove status filter" onClick={() => setStatus('')}>×</button>
            </span>
          )}
          {settlementOption && (
            <span className="active-filters__chip">
              Settlement: {labelOf(SETTLEMENT_OPTIONS, settlementOption)}
              <button type="button" aria-label="Remove settlement filter" onClick={() => setSettlementOption('')}>×</button>
            </span>
          )}
          {date && (
            <span className="active-filters__chip">
              Date: {formatDate(`${date}T00:00:00`)}
              <button type="button" aria-label="Remove date filter" onClick={() => setDate('')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearFilters}>
            Clear All
          </button>
        </div>
      )}

      {error ? (
        <div className="eh-financials__state is-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn--primary" onClick={fetchRecords}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="eh-financials__state">Loading financial records…</div>
      ) : (
        <Table
          columns={columns}
          data={filteredRecords}
          keyField="_id"
          className="eh-financials__table"
          onRowClick={(rec) => setSearchParams({ record: rec._id })}
          emptyMessage={emptyMessage}
        />
      )}
    </div>
  );
}
