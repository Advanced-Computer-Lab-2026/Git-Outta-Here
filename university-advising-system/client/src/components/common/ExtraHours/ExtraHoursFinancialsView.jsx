import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminCard } from '../../administrator/ui';
import Table from '../Table/Table';
import Loading from '../Loading/Loading';
import Modal from '../Modal/Modal';
import ExtraHoursDecisionHistory from '../../extraHours/ExtraHoursDecisionHistory';
import { extraHoursService } from '../../../services/extraHoursService';
import { exportExtraHoursFinancialCsv } from '../../../utils/extraHoursFinancialCsv';
import './extraHours.css';
import '../../../pages/administrator/adminOfferings.css';
import '../SlotChangeRequests/slotChangeRequests.css';
import '../SlotChangeRequests/slotChangeStatus.css';
import '../SlotChangeRequests/slotChangeRequestDetails.css';
import '../ProfileView/ProfileView.css';
import './extraHoursRequestDetails.css';
import './extraHoursFinancials.css';
import StudentFilterDrawer, { StudentFilterTrigger } from '../../common/StudentFilters/StudentFilterDrawer';
import '../../common/StudentFilters/StudentFilterDrawer.css';

const SETTLEMENT_OPTION_OPTIONS = [
  { value: 'WALLET', label: 'Wallet' },
  { value: 'GATEWAY', label: 'Gateway' },
  { value: 'INSTALLMENT', label: 'Installment' },
  { value: 'PENDING', label: 'Pending' },
];

const STATUS_OPTIONS = [
  { value: 'UNSETTLED', label: 'Unsettled' },
  { value: 'PAID', label: 'Paid' },
  { value: 'DEFERRED', label: 'Deferred' },
  { value: 'REFUNDED', label: 'Refunded' },
];

const DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 Days' },
  { value: 'month', label: 'Last 30 Days' },
];

// Same tones as the settlement column on the extra credit hours requests pages.
const SETTLEMENT_TONES = {
  PAID: 'approved',
  DEFERRED: 'rejected',
  REFUNDED: 'withdrawn',
};

function titleCase(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Request shown as REQ-###### (last six characters of the id). */
function requestRef(id) {
  return id ? `REQ-${String(id).slice(-6).toUpperCase()}` : '—';
}

/**
 * Transaction reference (payments) or deferred-charge reference (deferrals).
 * The record itself does not carry it, so it is read from the settlement event
 * in the request's history.
 */
function settlementReference(record) {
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

function StatusText({ status }) {
  return (
    <span className={`slot-change-status is-${SETTLEMENT_TONES[status] || 'pending'}`}>
      <span aria-hidden="true" />
      {titleCase(status) || 'Unsettled'}
    </span>
  );
}

/** There is no settlement option until the student chooses one. */
function settlementOptionLabel(record) {
  const option = record?.settlementOption;
  return !option || option === 'PENDING' ? '-' : titleCase(option);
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
 * Extra hours financial records for the Coordinator and Administrator portals.
 * The list and the details page follow the advisor Extra Credit Hours Requests
 * page (same header, filter card, table and status styles).
 *
 * Props:
 *  - eyebrow   small label above the title (the sidebar group)
 *  - hiddenColumns  table column keys to leave out (e.g. ['request', 'reference'])
 *  - userRole  role passed to the decision history ('COORDINATOR' | 'ADMINISTRATOR')
 */
export default function ExtraHoursFinancialsView({ eyebrow = 'Financials & Fees', title, userRole = 'COORDINATOR', hiddenColumns = [] }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [settlementOption, setSettlementOption] = useState('');
  const [status, setStatus] = useState('');
  const [dateRange, setDateRange] = useState('all');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState({ settlementOption: [], status: [], dateRange: [] });

  // Details page: flagged in the URL (?record=<id>) so the shell's Back
  // button (and the browser's) returns to the records list.
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedRecordId = searchParams.get('record');

  // Refund / cancel-deferred-charge flow
  const [isConfirmingRefund, setIsConfirmingRefund] = useState(false);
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

  const hasFilters = Boolean(searchQuery || settlementOption || status || dateRange !== 'all');

  const activeFilterCount =
    (Boolean(searchQuery.trim()) ? 1 : 0) +
    (Boolean(settlementOption) ? 1 : 0) +
    (Boolean(status) ? 1 : 0) +
    (Boolean(dateRange && dateRange !== 'all') ? 1 : 0);

  const clearFilters = () => {
    setSearchQuery('');
    setSettlementOption('');
    setStatus('');
    setDateRange('all');
    setDraftFilters({ settlementOption: [], status: [], dateRange: [] });
  };

  const filterGroups = [
    {
      key: 'settlementOption',
      label: 'Settlement Option',
      options: SETTLEMENT_OPTION_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
    },
    {
      key: 'status',
      label: 'Status',
      options: STATUS_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
    },
    {
      key: 'dateRange',
      label: 'Date',
      options: DATE_RANGE_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
    },
  ];

  const selectedFilters = {
    settlementOption: settlementOption ? [settlementOption] : [],
    status: status ? [status] : [],
    dateRange: dateRange && dateRange !== 'all' ? [dateRange] : [],
  };

  const canApplyFilters =
    JSON.stringify([...draftFilters.settlementOption].sort()) !== JSON.stringify(selectedFilters.settlementOption.slice().sort()) ||
    JSON.stringify([...draftFilters.status].sort()) !== JSON.stringify(selectedFilters.status.slice().sort()) ||
    JSON.stringify([...draftFilters.dateRange].sort()) !== JSON.stringify(selectedFilters.dateRange.slice().sort());

  const handleToggleFilters = (key, value) => {
    setDraftFilters((prev) => {
      const list = prev[key] || [];
      const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
      return { ...prev, [key]: next };
    });
  };

  const handleApplyFilters = () => {
    const settlementOptionValue = draftFilters.settlementOption?.[0];
    const statusValue = draftFilters.status?.[0];
    const dateRangeValue = draftFilters.dateRange?.[0];
    setSettlementOption(settlementOptionValue || '');
    setStatus(statusValue || '');
    setDateRange(dateRangeValue || 'all');
    setIsFilterPanelOpen(false);
  };

  const handleCloseFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setDraftFilters({
      settlementOption: settlementOption ? [settlementOption] : [],
      status: status ? [status] : [],
      dateRange: dateRange && dateRange !== 'all' ? [dateRange] : [],
    });
  };

  const handleClearFiltersDraft = () => setDraftFilters({ settlementOption: [], status: [], dateRange: [] });

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (settlementOption && rec.settlementOption !== settlementOption) return false;
      if (status && rec.settlementStatus !== status) return false;

      if (dateRange !== 'all') {
        const diffDays = Math.ceil(Math.abs(new Date() - new Date(relevantDate(rec))) / (1000 * 60 * 60 * 24));
        if (dateRange === 'today' && diffDays > 1) return false;
        if (dateRange === 'week' && diffDays > 7) return false;
        if (dateRange === 'month' && diffDays > 30) return false;
      }

      if (query) {
        // Student ID, request ID, transaction reference or deferred-charge reference.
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
  }, [records, searchQuery, settlementOption, status, dateRange]);

  const selectedRecord = selectedRecordId
    ? records.find((rec) => rec._id === selectedRecordId) || null
    : null;

  const handleRefundSubmit = async () => {
    if (!selectedRecord) return;
    setRefundStatus('loading');
    setRefundError('');
    try {
      await extraHoursService.refundOrCancelRecord(selectedRecord._id);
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
    setIsConfirmingRefund(false);
    setRefundStatus('idle');
    setRefundError('');
  };

  const allColumns = [
    {
      title: 'Student',
      key: 'studentName',
      render: (_, rec) => <span className="slot-requests__name">{rec.student?.user?.fullName || 'N/A'}</span>,
    },
    {
      title: 'Student ID',
      key: 'studentId',
      render: (_, rec) => <span>{rec.student?.studentId || '—'}</span>,
    },
    {
      title: 'Request',
      key: 'request',
      render: (_, rec) => <>{requestRef(rec._id)}</>,
    },
    {
      title: 'Amount',
      key: 'amount',
      render: (_, rec) => <>EGP {(rec.itemizedCost?.totalCost || 0).toLocaleString()}</>,
    },
    {
      title: 'Settlement Option',
      key: 'settlementOption',
      render: (_, rec) => <>{settlementOptionLabel(rec)}</>,
    },
    {
      title: 'Reference',
      key: 'reference',
      render: (_, rec) => <span className="eh-financials__wrap">{settlementReference(rec) || '-'}</span>,
    },
    {
      title: 'Relevant Date',
      key: 'relevantDate',
      render: (_, rec) => <>{formatDate(relevantDate(rec))}</>,
    },
    {
      title: 'Status',
      key: 'status',
      render: (_, rec) => <StatusText status={rec.settlementStatus} />,
    },
  ];

  const columns = allColumns.filter((column) => !hiddenColumns.includes(column.key));

  const refundModal = (
    <Modal
      isOpen={isConfirmingRefund}
      onClose={refundStatus === 'loading' ? undefined : closeRefundFlow}
      title={refundStatus === 'success' ? 'Success' : 'Confirm Reversal'}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {refundStatus === 'idle' && (
          <>
            <p style={{ margin: 0, fontSize: '15px', color: '#171717' }}>
              Are you sure you want to {selectedRecord?.settlementStatus === 'PAID' ? "refund this to the student's wallet" : 'cancel this deferred charge'}?
            </p>
            <p style={{ margin: 0, fontSize: '14px', color: '#b91c1c', fontWeight: 500 }}>
              This will also revoke the extra hours and remove the courses from the student's schedule. This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
              <button type="button" className="btn btn--secondary admin-offerings__secondary-action" onClick={closeRefundFlow}>
                Go Back
              </button>
              <button type="button" className="btn btn--accent admin-offerings__small-button is-danger eh-financials__confirm" onClick={handleRefundSubmit}>
                Yes, Confirm
              </button>
            </div>
          </>
        )}

        {refundStatus === 'loading' && (
          <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b' }}>
            Processing reversal...
          </div>
        )}

        {refundStatus === 'success' && (
          <>
            <div style={{ textAlign: 'center', padding: '16px 0', color: '#39724b', fontSize: '18px', fontWeight: 600 }}>
              Reversal Successful
            </div>
            <p style={{ margin: 0, textAlign: 'center', fontSize: '14px', color: '#475569' }}>
              The financial record has been updated and the schedule has been adjusted.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '16px' }}>
              <button type="button" className="admin-offerings__clear" onClick={closeRefundFlow}>
                Done
              </button>
            </div>
          </>
        )}

        {refundStatus === 'error' && (
          <>
            <div className="admin-offerings__error" role="alert" style={{ margin: 0 }}>
              {refundError}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
              <button type="button" className="btn btn--secondary admin-offerings__secondary-action" onClick={closeRefundFlow}>
                Cancel
              </button>
              <button type="button" className="btn btn--accent admin-offerings__small-button is-danger eh-financials__confirm" onClick={handleRefundSubmit}>
                Try Again
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );

  // DETAILS VIEW — same layout as the coordinator extra credit hours request details
  if (selectedRecord) {
    const hours = Number(selectedRecord.requestedCreditHours) || 0;
    const subtotals = selectedRecord.itemizedCost?.subtotals || [];
    const canReverse = ['PAID', 'DEFERRED'].includes(selectedRecord.settlementStatus);
    const studentName = selectedRecord.student?.user?.fullName || 'Unknown student';

    return (
      <div className="profile-page slot-details">
        <header className="admin-offerings__heading eh-financials__heading">
          <div>
            <p className="admin-offerings__eyebrow">{eyebrow}</p>
            <h2>Extra Hours Financial Record Details</h2>
          </div>
          {canReverse && (
            <div className="admin-offerings__heading-actions">
              <button
                type="button"
                className="btn btn--accent admin-offerings__small-button is-danger"
                onClick={() => setIsConfirmingRefund(true)}
              >
                {selectedRecord.settlementStatus === 'PAID' ? 'Refund to Wallet' : 'Cancel Deferred Charge'}
              </button>
            </div>
          )}
        </header>

        <article className="profile-dossier slot-details__profile">
          <div className="profile-dossier__header">
            <div className="profile-dossier__identity">
              <div className="profile-dossier__avatar" aria-hidden="true">
                {getInitials(studentName)}
              </div>
              <div className="profile-dossier__identity-copy">
                <h3 className="profile-dossier__name">{studentName}</h3>
                <p className="profile-dossier__email">
                  {selectedRecord.student?.user?.email || 'Student email unavailable'}
                </p>
              </div>
            </div>
            <div className="profile-dossier__chips">
              <StatusText status={selectedRecord.settlementStatus} />
            </div>
          </div>
          <div className="profile-dossier__section">
            <dl className="profile-dossier__grid slot-details__fields eh-details__fields">
              <DetailField label="Student ID" value={selectedRecord.student?.studentId} />
              <DetailField label="Request" value={requestRef(selectedRecord._id)} />
              <DetailField label="Requested Hours" value={`${hours} ${hours === 1 ? 'Hour' : 'Hours'}`} />
              <DetailField label="Amount" value={`EGP ${(selectedRecord.itemizedCost?.totalCost || 0).toLocaleString()}`} />
              <DetailField label="Settlement Option" value={settlementOptionLabel(selectedRecord)} />
              <DetailField label="Transaction / Deferred Charge Reference" value={settlementReference(selectedRecord) || '-'} />
              <DetailField label="Relevant Date" value={formatDate(relevantDate(selectedRecord), true)} />
              <DetailField label="Status" value={<StatusText status={selectedRecord.settlementStatus} />} />
            </dl>
          </div>
        </article>

        {/* ── Itemized cost receipt ─────────────────────────────────────────── */}
        <AdminCard className="slot-details__card">
          <header className="slot-details__header">
            <div>
              <p className="slot-details__eyebrow">Payment</p>
              <h2>Itemized cost</h2>
            </div>
          </header>
          <div className="eh-details__receipt">
            {subtotals.length === 0 ? (
              <p className="slot-details__missing">No itemized cost recorded.</p>
            ) : (
              subtotals.map((sub) => (
                <div key={sub.courseCode} className="eh-details__receipt-row">
                  <div className="eh-details__receipt-item">
                    <strong>{sub.courseCode}</strong>
                    <span>
                      {sub.creditHours} {sub.creditHours === 1 ? 'Hour' : 'Hours'}
                      {sub.pricePerHour ? ` × EGP ${Number(sub.pricePerHour).toLocaleString()}` : ''}
                    </span>
                  </div>
                  <span className="eh-details__receipt-amount">EGP {(sub.subtotal || 0).toLocaleString()}</span>
                </div>
              ))
            )}
            <div className="eh-details__receipt-row eh-details__receipt-total">
              <span>Total ({hours} {hours === 1 ? 'Hour' : 'Hours'})</span>
              <span className="eh-details__receipt-amount">EGP {(selectedRecord.itemizedCost?.totalCost || 0).toLocaleString()}</span>
            </div>
          </div>
        </AdminCard>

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
              requestId={selectedRecord._id}
              request={selectedRecord}
              userRole={userRole}
              hideHeading
              newestFirst
              actorInTitle
            />
          </div>
        </AdminCard>

        {refundModal}
      </div>
    );
  }

  // LIST VIEW
  return (
    <div className="admin-offerings">
      <header className="admin-offerings__heading eh-financials__heading">
        <div>
          <p className="admin-offerings__eyebrow">{eyebrow}</p>
          <h2>{title || 'Extra Hours Financials'}</h2>
        </div>
        <div className="admin-offerings__heading-actions">
          <button
            type="button"
            className="btn btn--accent admin-offerings__create"
            onClick={() => exportExtraHoursFinancialCsv(filteredRecords)}
            disabled={loading || filteredRecords.length === 0}
            aria-label="Export filtered extra hours financial records as CSV"
          >
            Export CSV
          </button>
        </div>
      </header>

      {error && (
        <div className="admin-offerings__error" role="alert">
          {error}
        </div>
      )}

      <section className="admin-offerings__filters eh-financials__filters filter-bar" aria-label="Extra hours financial record filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="extra-hours-financials-search">Search</label>
          <input
            id="extra-hours-financials-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by student ID, request ID or reference"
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
        selected={selectedFilters}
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
          {settlementOption && (
            <span className="active-filters__chip">
              Settlement Option: {SETTLEMENT_OPTION_OPTIONS.find((option) => option.value === settlementOption)?.label || settlementOption}
              <button type="button" aria-label="Remove settlement option filter" onClick={() => setSettlementOption('')}>×</button>
            </span>
          )}
          {status && (
            <span className="active-filters__chip">
              Status: {STATUS_OPTIONS.find((option) => option.value === status)?.label || status}
              <button type="button" aria-label="Remove status filter" onClick={() => setStatus('')}>×</button>
            </span>
          )}
          {dateRange && dateRange !== 'all' && (
            <span className="active-filters__chip">
              Date: {DATE_RANGE_OPTIONS.find((option) => option.value === dateRange)?.label || dateRange}
              <button type="button" aria-label="Remove date filter" onClick={() => setDateRange('all')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearFilters}>
            Clear All
          </button>
        </div>
      )}

      {loading ? (
        <div className="admin-offerings__state">
          <Loading message="Loading extra hours financial records..." />
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="admin-offerings__empty-state">
          <h3>No Extra Hours Financial Records Found</h3>
          <p>
            {hasFilters
              ? 'No extra hours financial records match your filter criteria.'
              : 'There are no extra hours financial records yet.'}
          </p>
        </div>
      ) : (
        <Table
          columns={columns}
          data={filteredRecords}
          keyField="_id"
          className="admin-offerings__table eh-financials__table"
          onRowClick={(rec) => setSearchParams({ record: rec._id })}
        />
      )}
    </div>
  );
}
