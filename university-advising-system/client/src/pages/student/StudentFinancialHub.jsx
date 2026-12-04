import React, { useState, useEffect } from 'react';
import { DownloadIcon } from '../../components/common/TransferIcons/TransferIcons';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { requestRef, formatDate, courseLines, settlementOptionName } from '../../utils/extraHoursFormat';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import extraHoursService from '../../services/extraHoursService';
import PaymentReceipt from '../../components/extraHours/PaymentReceipt';
import ExtraHoursDecisionHistory from '../../components/extraHours/ExtraHoursDecisionHistory';
import Table from '../../components/common/Table/Table';
import StatusText from '../../components/common/StatusText/StatusText';
import { FinancialRecordHistory, HistoryIcon } from '../../components/common/ExtraHours/ExtraHoursFinancialsView';
import { usePageTitleSuffix } from '../../components/layout/PageTitleContext';
import '../administrator/adminStudents.css';
import '../../components/common/ExtraHours/extraHours.css';
import '../../components/common/ProfileView/ProfileView.css';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../../components/common/ExtraHours/extraHoursFinancials.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestDetails.css';
import '../../components/common/SlotChangeRequests/slotChangeStatus.css';
import '../../components/common/ExtraHours/extraHoursRequestDetails.css';
import './studentExtraHours.css';
import { useSessionState } from '../../hooks/useSessionState';

// Coordinator decision label + tone (same wording as the advisor / coordinator pages).
const DECISION_DISPLAY = {
  PENDING: { label: 'Pending', tone: 'pending' },
  APPROVED: { label: 'Accepted', tone: 'active' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  WITHDRAWN: { label: 'Withdrawn before decision', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
};

const DETAIL_TABS = [['request', 'Request details'], ['courses', 'Requested courses']];

// StatusText tones for the list: done is green, waiting is olive, rejected is red, the rest is grey.
const LIST_TONES = { approved: 'active', pending: 'pending', rejected: 'danger', withdrawn: 'muted' };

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

function DetailField({ label, value, className = '' }) {
  return (
    <div className={`acct-field ${className}`.trim()}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">{value || '—'}</dd>
    </div>
  );
}

export default function StudentFinancialHub({ mode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isExtraHours = mode === 'extra-hours' || location.pathname.includes('extra-hours');
  const { user, loading: authLoading } = useAuth();
  const studentId = user?.studentId;

  // Shared Data States
  const [walletData, setWalletData] = useState(null);
  const [requests, setRequests] = useState([]);
  const [settlementHistory, setSettlementHistory] = useState([]);
  const [summerRegistrations, setSummerRegistrations] = useState([]);
  const [summerPaymentError, setSummerPaymentError] = useState('');
  const [summerLoadError, setSummerLoadError] = useState('');
  const [payingSummerId, setPayingSummerId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [failed, setFailed] = useState({ requests: false, wallet: false, settlements: false });
  const [walletLoaded, setWalletLoaded] = useState(false);
  const [downloadingDetailsPdf, setDownloadingDetailsPdf] = useState(false);
  const [detailsPdfError, setDetailsPdfError] = useState(null);
  const [activeDocumentModal, setActiveDocumentModal] = useState(null);
  const [downloadingDocModal, setDownloadingDocModal] = useState(false);
  const [docModalError, setDocModalError] = useState(null);
  const [recordFilter, setRecordFilter] = useSessionState('student:financial:records', 'ALL');
  const [extraHoursFilter, setExtraHoursFilter] = useSessionState('student:financial:extraHours', 'ALL');
  const [detailTab, setDetailTab] = useState('request');

  // `loading` starts true, so only the first load shows the loading state; later refreshes update silently.
  // A request that fails is recorded in `failed` so the page shows an error instead of "no data".
  const fetchData = async () => {
    setError(null);
    try {
     const [reqRes, walRes, setRes, summerRes] = await Promise.allSettled([
  extraHoursService.getMyRequests(),
  studentId ? api.get(`/wallet/history/${studentId}`) : Promise.resolve({ data: { data: null } }),
  extraHoursService.getMySettlements(),
  api.get('/summer/my-pending-registrations')
]);
      if (reqRes.status === 'fulfilled') {
        const fetchedReqs = reqRes.value.data?.requests || [];
        setRequests(fetchedReqs);
      }
      if (walRes.status === 'fulfilled') {
        setWalletData(walRes.value.data?.data || null);
        if (studentId) setWalletLoaded(true);
      }
      if (setRes.status === 'fulfilled') {
        setSettlementHistory(setRes.value.data?.data || setRes.value.data || []);
      }
      if (summerRes.status === 'fulfilled') {
  const data = summerRes.value.data?.data ?? summerRes.value.data;
  setSummerRegistrations(Array.isArray(data) ? data : []);
  setSummerLoadError('');
} else {
  setSummerRegistrations([]);
  setSummerLoadError(
    summerRes.reason?.response?.data?.message ||
    'Could not load pending Summer payments.'
  );
}
      setFailed({
        requests: reqRes.status === 'rejected',
        wallet: Boolean(studentId) && walRes.status === 'rejected',
        settlements: setRes.status === 'rejected'
      });
    } catch (err) {
      setError(err.message || 'Failed to load financial records');
    } finally {
      setLoading(false);
    }
  };

  // Wait until the logged-in user is known, otherwise the first load runs without a student id.
  useEffect(() => {
    if (authLoading) return;
    fetchData();
  }, [studentId, authLoading]);
  const handleSummerPayment = async (registrationId) => {
  setPayingSummerId(registrationId);
  setSummerPaymentError('');

  try {
   await api.post('/summer/pay', {
  registrationId,
  method: 'wallet',
});

setSummerPaymentError('');
await fetchData();
  } catch (err) {
    setSummerPaymentError(
      err.response?.data?.message || 'Summer payment failed.'
    );
  } finally {
    setPayingSummerId(null);
  }
};

  const handleDownloadModalDoc = async () => {
    if (!activeDocumentModal) return;
    setDownloadingDocModal(true);
    setDocModalError(null);
    try {
      let targetId = activeDocumentModal.requestId;
      if (!targetId) {
        const found =
          requests.find(
            (r) =>
              r.paymentDetails?.transactionReference === activeDocumentModal.reference ||
              r.deferredDetails?.installmentReference === activeDocumentModal.reference ||
              r._id === activeDocumentModal.reference
          ) ||
          settlementHistory.find(
            (s) => s.reference === activeDocumentModal.reference || s._id === activeDocumentModal.reference
          ) ||
          displaySettlements.find(
            (d) => d.reference === activeDocumentModal.reference || d._id === activeDocumentModal.reference
          );
        targetId = found?._id;
      }

      if (!targetId) {
        throw new Error('Unable to resolve record identifier for download.');
      }

      const isDeferred = activeDocumentModal.type === 'DEFERRED';
      const fallbackName = isDeferred
        ? `Deferred_Confirmation_${activeDocumentModal.reference}.pdf`
        : `Payment_Receipt_${activeDocumentModal.reference}.pdf`;

      await extraHoursService.downloadSettlementDocumentPDF(targetId, fallbackName);
    } catch (err) {
      setDocModalError(err.message || 'Failed to download official document PDF.');
    } finally {
      setDownloadingDocModal(false);
    }
  };

  const walletBalance = walletData?.balance ?? 0;
  const walletReady = walletLoaded && !failed.wallet;
  const loadError = failed.requests || failed.wallet || failed.settlements
    ? "Some of your financial records couldn't be loaded. Check your connection and try again."
    : null;

  // The request details page is also a real history entry (?request=<request id>), so Back returns to the list.
  const detailsId = searchParams.get('request');
  const detailsRequest = detailsId ? requests.find((r) => r._id === detailsId) || null : null;
  usePageTitleSuffix(detailsRequest ? requestRef(detailsRequest._id) : '');
  const openDetails = (req) => {
    setDetailsPdfError(null);
    navigate(`${location.pathname}?request=${req._id}`);
  };

  // Receipt (paid / refunded) or deferral confirmation as a PDF, from the details page.
  const handleDownloadRequestPdf = async (req) => {
    setDownloadingDetailsPdf(true);
    setDetailsPdfError(null);
    try {
      const ref = requestRef(req._id);
      const fallbackName = req.settlementStatus === 'Deferred to Next Installment'
        ? `Deferred_Confirmation_${ref}.pdf`
        : `Payment_Receipt_${ref}.pdf`;
      await extraHoursService.downloadSettlementDocumentPDF(req._id, fallbackName);
    } catch (err) {
      setDetailsPdfError(err.message || 'Failed to download the PDF document.');
    } finally {
      setDownloadingDetailsPdf(false);
    }
  };

  const pendingRequests = requests.filter(
    (r) => r.status === 'APPROVED' && r.settlementStatus !== 'Paid' && r.settlementStatus !== 'Deferred to Next Installment'
  );
  const settledRequests = requests.filter(
    (r) => r.settlementStatus === 'Paid' || r.settlementStatus === 'Deferred to Next Installment'
  );

  const displaySettlements = settlementHistory.length > 0 ? settlementHistory : settledRequests.map((r) => {
    const isPaid = r.settlementStatus === 'Paid';
    return {
      _id: r._id,
      termName: r.term?.name || 'Winter 2026',
      reference: isPaid ? (r.paymentDetails?.transactionReference || 'PAY-0042') : (r.deferredDetails?.installmentReference || 'DEF-INST-0017'),
      requestedCreditHours: r.requestedCreditHours || 4,
      courses: r.courses || [],
      amount: r.itemizedCost?.totalCost || 0,
      settlementOption: r.settlementOption || (isPaid ? 'WALLET' : 'INSTALLMENT'),
      settlementOptionLabel: r.settlementOption === 'GATEWAY' ? 'Card' : (r.settlementOption === 'WALLET' ? 'Student Digital Wallet' : 'Next University Installment'),
      settlementStatus: r.settlementStatus || (isPaid ? 'Paid' : 'Deferred to Next Installment'),
      settlementStatusLabel: isPaid ? 'Paid' : 'Deferred to Next Installment',
      settledAt: isPaid ? r.paymentDetails?.paidAt : r.deferredDetails?.confirmedAt,
      canViewReceipt: isPaid,
      canViewVoucher: !isPaid
    };
  });

  const settledCount = displaySettlements.length;

  const isPaidRecord = (r) => r.settlementStatus === 'Paid' || r.settlementStatus === 'Paid';
  const isDeferredRecord = (r) => r.settlementStatus === 'Deferred to Next Installment' || r.settlementStatus === 'Deferred to Next Installment';
  const isRefundedRecord = (r) => r.settlementStatus === 'Refunded' || r.settlementStatus === 'Refunded';
  const matchesRecordFilter = (r, filter) => {
    if (filter === 'PAID') return isPaidRecord(r);
    if (filter === 'DEFERRED') return isDeferredRecord(r);
    if (filter === 'REFUNDED') return isRefundedRecord(r);
    return true;
  };
  const filteredSettlements = displaySettlements.filter((r) => matchesRecordFilter(r, recordFilter));
  const recordCount = (filter) => displaySettlements.filter((r) => matchesRecordFilter(r, filter)).length;

  const formatDisplayDate = (value) =>
    value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

  // Show Mongo ObjectIds embedded in ledger descriptions as the same REQ-###### reference used in settlement records.
  const formatLedgerDescription = (text) =>
    String(text || 'Tuition transaction').replace(/#?\b[0-9a-f]{24}\b/gi, (id) => `REQ-${id.replace('#', '').slice(-6)}`);

      
  const getSettlementOptionStyle = (option) => {
    switch (option) {
      case 'WALLET':
      case 'Student Digital Wallet':
        return { color: '#171717', label: 'Student Digital Wallet' };
      case 'GATEWAY':
      case 'Card':
        return { color: '#2563EB', label: 'Card' };
      case 'INSTALLMENT':
      case 'Next University Installment':
        return { color: '#B45309', label: 'Next University Installment' };
      default:
        return { color: '#737373', label: option || 'Not Selected' };
    }
  };

  const getSettlementStatusStyle = (status) => {
    switch (status) {
      case 'PAID':
      case 'Paid':
        return { color: '#171717', label: 'Paid' };
      case 'DEFERRED':
      case 'Deferred to Next Installment':
        return { color: '#171717', label: 'Deferred' };
      case 'REFUNDED':
      case 'Refunded':
        return { color: '#171717', label: 'Refunded' };
      case 'CANCELLED':
      case 'Cancelled':
      case 'WITHDRAWN':
      case 'Withdrawn':
        return { color: '#171717', label: status === 'WITHDRAWN' ? 'Withdrawn' : 'Cancelled' };
      default:
        return { color: '#B45309', label: status || 'Action Required' };
    }
  };
  const filteredExtraHoursRequests = requests.filter((r) => {
    if (extraHoursFilter === 'PENDING') {
      return r.status === 'APPROVED' && r.settlementStatus !== 'Paid' && r.settlementStatus !== 'Deferred to Next Installment';
    }
    if (extraHoursFilter === 'SETTLED') {
      return r.settlementStatus === 'Paid' || r.settlementStatus === 'Deferred to Next Installment';
    }
    return true;
  });

  const isAwaitingPayment = (r) =>
    r.status === 'APPROVED' && r.settlementStatus !== 'Paid' && r.settlementStatus !== 'Deferred to Next Installment';

  // Status is plain text; only "Awaiting Payment" is coloured because it needs the student to act.
  const getRequestStatus = (req) => {
    if (req.settlementStatus === 'Paid') return { label: 'Paid', color: '#171717' };
    if (req.settlementStatus === 'Deferred to Next Installment') return { label: 'Deferred', color: '#171717' };
    if (req.settlementStatus === 'Refunded') return { label: 'Refunded', color: '#171717' };
    if (isAwaitingPayment(req)) return { label: 'Awaiting Payment', color: '#B45309' };
    if (req.status === 'PENDING') return { label: 'Under Review', color: '#171717' };
    const raw = String(req.status || '');
    return { label: raw.charAt(0) + raw.slice(1).toLowerCase(), color: '#171717' };
  };

  // Status shown on the list rows and the details header (dot + label, like the other request pages).
  const getRequestDisplay = (req) => {
    if (req.settlementStatus === 'Paid') return { label: 'Paid', tone: 'approved' };
    if (req.settlementStatus === 'Deferred to Next Installment') return { label: 'Deferred', tone: 'pending' };
    if (req.settlementStatus === 'Refunded') return { label: 'Refunded', tone: 'withdrawn' };
    if (isAwaitingPayment(req)) return { label: 'Awaiting Payment', tone: 'pending' };
    if (req.status === 'PENDING') return { label: 'Under Review', tone: 'pending' };
    if (req.status === 'REJECTED') return { label: 'Rejected', tone: 'rejected' };
    if (req.status === 'WITHDRAWN') return { label: 'Withdrawn', tone: 'withdrawn' };
    if (req.status === 'CANCELLED') return { label: 'Cancelled', tone: 'withdrawn' };
    return { label: titleCase(req.status) || 'Pending', tone: 'pending' };
  };

  const sortedExtraHoursRequests = [...filteredExtraHoursRequests].sort(
    (a, b) =>
      Number(isAwaitingPayment(b)) - Number(isAwaitingPayment(a)) ||
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  const extraHoursCounts = {
    ALL: requests.length,
    PENDING: requests.filter(isAwaitingPayment).length,
    SETTLED: requests.filter((r) => r.settlementStatus === 'Paid' || r.settlementStatus === 'Deferred to Next Installment').length
  };

  const emptyState =
    extraHoursFilter === 'PENDING'
      ? { title: 'No extra hours requests need action.', body: 'You have no pending extra hours payments.' }
      : extraHoursFilter === 'SETTLED'
      ? { title: 'No settled extra hours requests found.', body: 'Paid and deferred requests appear here once you settle one.' }
      : { title: 'No extra hours requests found.', body: 'When your advisor requests extra hours for you, they appear here.' };

  // =========================================================
  // EXTRA HOURS REQUESTS: list + details (no payment action here).
  // =========================================================
  // Paying and deferring happen only on Payments (Pay or Defer, /student/awaiting-payments/:id).
  if (isExtraHours) {
    const receiptModal = activeDocumentModal && (
      <PaymentReceipt
        document={activeDocumentModal}
        isModal
        onClose={() => {
          setActiveDocumentModal(null);
          setDocModalError(null);
        }}
      />
    );

    // ---------- Details view (?request=<id>) ----------
    if (detailsId) {
      if (!detailsRequest) {
        return (
          <section className="acct-page">
            <div className="eh-financials__state">{loading ? 'Loading extra hours request…' : 'Extra hours request not found.'}</div>
          </section>
        );
      }

      const req = detailsRequest;

      // The status and decision history is its own page (?view=history), the same as the Coordinator's.
      if (searchParams.get('view') === 'history') return <FinancialRecordHistory record={req} />;

      const hours = Number(req.requestedCreditHours) || 0;
      const lines = courseLines(req);
      const decision = DECISION_DISPLAY[req.status] || { label: titleCase(req.status) || 'Pending', tone: 'pending' };
      const settlement = req.settlementStatus || '-';
      const awaiting = isAwaitingPayment(req);
      // Refunded requests have no receipt to download, so the button is hidden.
      const canDownload = ['Paid', 'Deferred to Next Installment'].includes(req.settlementStatus);

      return (
        <section className="acct-page">
          <article className="acct-card student-eh__card">
            {canDownload && (
              <button
                type="button"
                className="icon-btn icon-btn--outlined student-eh__download"
                title={req.settlementStatus === 'Paid' ? 'Download receipt' : 'Download confirmation'}
                aria-label={req.settlementStatus === 'Paid' ? 'Download the payment receipt' : 'Download the deferral confirmation'}
                onClick={() => handleDownloadRequestPdf(req)}
                disabled={downloadingDetailsPdf}
              >
                <DownloadIcon />
              </button>
            )}
            <div className="acct-tabs" role="tablist" aria-label="Request sections">
              {DETAIL_TABS.map(([key, label]) => (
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
              {detailTab === 'request' && (
                <dl className="acct-grid">
                  <DetailField label="Term" value={req.term?.name || 'Current Term'} />
                  <DetailField label="Requested hours" value={`${hours} ${hours === 1 ? 'hour' : 'hours'}`} />
                  <DetailField label="Coordinator decision" value={<span className={`acct-status acct-status--${decision.tone}`}>{decision.label}</span>} />
                  <DetailField label="Settlement status" value={<span className={`acct-status acct-status--${SETTLEMENT_TONES[req.settlementStatus] || 'pending'}`}>{settlement}</span>} />
                  <DetailField label="Settlement option" value={awaiting ? '-' : (settlementOptionName(req.settlementOption) || '-')} />
                  <DetailField label="Submitted at" value={formatDate(req.createdAt, true)} />
                  {req.status !== 'PENDING' && req.coordinatorResponse && (
                    <>
                      <div className="slot-request__rule" role="separator" />
                      <DetailField label="Response note" value={req.coordinatorResponse} className="slot-request__wide" />
                    </>
                  )}
                </dl>
              )}

              {detailTab === 'courses' && (
                <>
                  <button
                    type="button"
                    className="icon-btn eh-financials__history-btn"
                    title="View history"
                    aria-label="View the status and decision history of this request"
                    onClick={() => navigate(`${location.pathname}?request=${req._id}&view=history`)}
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
                        { title: 'Course Type', key: 'type', nowrap: true },
                        { title: 'Hours', key: 'hours', nowrap: true },
                        { title: 'Price per hour', key: 'rate', nowrap: true },
                        { title: 'Subtotal', key: 'amount', nowrap: true, minWidth: 160 }, // room for the history icon at the right edge
                      ]}
                      data={[
                        ...lines.map((line) => ({
                          key: line.code,
                          course: line.code,
                          name: line.name || '—',
                          type: line.isRepeated ? 'Repeated' : 'New',
                          hours: line.hours,
                          rate: `EGP ${Number(line.rate).toLocaleString()}`,
                          amount: `EGP ${Number(line.subtotal).toLocaleString()}`,
                        })),
                        { key: 'total', course: 'Total', name: '', type: '', hours, rate: '', amount: `EGP ${(req.itemizedCost?.totalCost || 0).toLocaleString()}`, isTotal: true },
                      ]}
                      keyField="key"
                      className="eh-financials__receipt"
                      rowClassName={(row) => (row.isTotal ? 'is-total' : '')}
                    />
                  )}
                </>
              )}
            </div>

            {/* Paying or deferring happens only on Payments (Awaiting payment tab), not here. */}
            {detailsPdfError && (
              <div className="student-eh__card-footer">
                <p className="student-eh__error" role="alert">{detailsPdfError}</p>
              </div>
            )}
          </article>
          {receiptModal}
        </section>
      );
    }

    // ---------- List view ----------
    const columns = [
      { key: 'ref', title: 'Request', nowrap: true, width: '14%' },
      { key: 'term', title: 'Term', nowrap: true, width: '16%' },
      { key: 'hours', title: 'Hours', nowrap: true, width: '9%' },
      { key: 'amount', title: 'Total Cost', nowrap: true, width: '14%' },
      { key: 'status', title: 'Status', nowrap: true, width: '18%', render: (value) => <StatusText tone={value.tone}>{value.label}</StatusText> },
      { key: 'date', title: 'Submitted', nowrap: true, width: '13%' },
    ];
    const rows = sortedExtraHoursRequests.map((req) => {
      const display = getRequestDisplay(req);
      return {
        id: req._id,
        ref: requestRef(req._id),
        term: req.term?.name || 'Current Term',
        hours: Number(req.requestedCreditHours) || 0,
        amount: `EGP ${(req.itemizedCost?.totalCost || 0).toLocaleString()}`,
        status: { label: display.label, tone: LIST_TONES[display.tone] || 'muted' },
        date: formatDate(req.createdAt),
      };
    });

    return (
      <div className="student-eh">
        {(error || loadError) && (
          <div className="slot-request__state" role="alert">
            <p>{error || loadError}</p>
            <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={fetchData}>Try Again</button>
          </div>
        )}

        <div className="student-eh__filters" role="group" aria-label="Filter extra hours requests">
          {[
            { key: 'ALL', label: 'All' },
            { key: 'PENDING', label: 'Action Required' },
            { key: 'SETTLED', label: 'Settled' },
          ].map((filterOption) => (
            <button
              key={filterOption.key}
              type="button"
              className={`chip${extraHoursFilter === filterOption.key ? ' is-active' : ''}`}
              aria-pressed={extraHoursFilter === filterOption.key}
              onClick={() => setExtraHoursFilter(filterOption.key)}
            >
              {loading ? filterOption.label : `${filterOption.label} (${extraHoursCounts[filterOption.key]})`}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="eh-financials__state">Loading extra hours requests…</div>
        ) : (
          <Table
            columns={columns}
            data={rows}
            keyField="id"
            onRowClick={(row) => openDetails({ _id: row.id })}
            emptyMessage={failed.requests ? "Couldn't load your requests." : emptyState.title}
          />
        )}

        {receiptModal}
      </div>
    );
  }

  return (
    <div className={`student-financial-hub__div-2${isExtraHours ? ' student-eh__pay' : ''}`}>
      <style>{`
        .nav-tab-item {
          flex: 1;
          background: #FFFFFF;
          border: 1px solid #e8e6e0;
          border-radius: 14px;
          padding: 14px 18px;
          cursor: pointer;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          justifyContent: space-between;
          gap: 12px;
          text-align: left;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
          box-sizing: border-box;
          min-height: 56px;
        }
        .nav-tab-item:hover {
          border-color: #171717;
          box-shadow: 0 4px 14px rgba(24, 24, 24, 0.05);
        }
        .nav-tab-item[aria-selected="true"] {
          border-color: #171717;
          box-shadow: 0 0 0 2px #171717;
          background: #FFFFFF;
        }
        .table-row-hover:hover {
          background-color: #faf9f5;
        }
        .settle-table { table-layout: fixed; width: 100%; }
        .settle-table td, .settle-table th { vertical-align: top; overflow-wrap: anywhere; }
        .eh-card { container-type: inline-size; }
        .stack-wrap { container-type: inline-size; }
        @container (max-width: 840px) {
          .stack-table, .stack-table tbody, .stack-table tr, .stack-table td { display: block; width: 100%; box-sizing: border-box; }
          .stack-table thead { display: none; }
          .stack-table tr { padding: 12px 0; border-bottom: 1px solid #f0efeb; }
          .stack-table td { padding: 4px 16px !important; text-align: left !important; white-space: normal !important; }
          .stack-table td::before { content: attr(data-label); display: block; font-size: 12px; font-weight: 600; color: #737373; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 2px; }
        }
        @media (max-width: 768px) {
          .nav-tabs-wrapper {
            flex-direction: column !important;
            gap: 8px !important;
          }
        }
      `}</style>

      {/* Page Header (Wallet only: the Extra Hours pages have their name in the top bar) */}
      {!isExtraHours && (      <div className="student-financial-hub__div-3">
        <div>
          <p className="student-financial-hub__p-1">Financials &amp; Fees</p>
          <h1 className="student-financial-hub__h1-1">
            {isExtraHours ? 'Extra Hours Financials' : 'Wallet & Receipts'}
          </h1>
          {!isExtraHours && (
            <div className="student-financial-hub__div-4">
              <div className="student-financial-hub__div-5">
                {walletReady ? `EGP ${walletBalance.toLocaleString()}` : '—'}
              </div>
            </div>
          )}
        </div>

      </div>)}

      {/* Error state: what failed and how to recover */}
      {(error || loadError) && (
        <div role="alert" className="student-financial-hub__div-6">
          <span>{error || loadError}</span>
          <button
            type="button"
            onClick={fetchData}
            className="student-financial-hub__button-2"
          >
            Try again
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 1: WALLET & RECEIPTS PAGE                            */}
      {/* ========================================================= */}
      {!isExtraHours && (
        <div>
          {/* Part 1: Digital Wallet Ledger */}
          <div>
          <h2 className="student-financial-hub__h2-1">
            Wallet Transactions
          </h2>
          {/* Ledger Table: Full width, spacious, clear */}
          <div className="student-financial-hub__div-7">
            <div className="student-financial-hub__stripe"/>
            {!walletReady ? (
              <div className="student-financial-hub__div-8">
                {failed.wallet ? "Couldn't load your wallet transactions." : 'Loading wallet transactions...'}
              </div>
            ) : walletData?.transactions?.length > 0 ? (
              <div className="stack-wrap">
                <table className="stack-table student-financial-hub__table-1">
                  <thead>
                    <tr className="student-financial-hub__tr-1">
                      <th className="student-financial-hub__th-1">Date</th>
                      <th className="student-financial-hub__th-1">Type</th>
                      <th className="student-financial-hub__th-1">Description</th>
                      <th className="student-financial-hub__th-2">Amount</th>
                      <th className="student-financial-hub__th-3">Resulting Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {walletData.transactions.map((tx) => {
                      const isCredit = tx.type === 'refund' || tx.type === 'deposit' || (tx.amount > 0 && tx.type !== 'debit');
                      return (
                        <tr key={tx._id} className="table-row-hover student-financial-hub__tr-2">
                          <td data-label="Date" className="student-financial-hub__td-1">
                            {formatDisplayDate(tx.createdAt)}
                          </td>
                          <td data-label="Type" className="student-financial-hub__td-2">
                            <span className="student-financial-hub__span-1" style={{ '--background-color': isCredit ? '#DCFCE7' : '#F1F5F9', '--color': isCredit ? '#166534' : '#334155', '--border': `1px solid ${isCredit ? '#BBF7D0' : '#E2E8F0'}` }}>
                              {tx.type ? tx.type.charAt(0).toUpperCase() + tx.type.slice(1) : 'Transfer'}
                            </span>
                          </td>
                          <td data-label="Description" className="student-financial-hub__td-3">
                            {formatLedgerDescription(tx.relatedRequest || tx.description)}
                          </td>
                          <td data-label="Amount" className="student-financial-hub__td-4">
                            {isCredit ? '+' : '-'} EGP {Math.abs(tx.amount).toLocaleString()}
                          </td>
                          <td data-label="Resulting Balance" className="student-financial-hub__td-5">
                            EGP {tx.resultingBalance.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="student-financial-hub__div-8">
                No transactions recorded yet.
              </div>
            )}
                  </div>
        </div>

        {/* Summer registrations awaiting payment */}
        <div className="student-financial-hub__div-9">
          <h2 className="student-financial-hub__h2-2">
            Summer Payments Awaiting Payment
          </h2>

          {summerPaymentError && (
            <div role="alert" className="student-financial-hub__div-6">
              {summerPaymentError}
            </div>
          )}

          {summerLoadError ? (
            <div role="alert" className="student-financial-hub__div-8">
              {summerLoadError}
            </div>
          ) : summerRegistrations.length === 0 ? (
            <div className="student-financial-hub__div-8">
              No Summer registrations are currently awaiting payment.
            </div>
          ) : (
            <div className="student-financial-hub__div-12">
              {summerRegistrations.map((registration) => {
                const offering = registration.courseOffering;
                const course = offering?.course;

                return (
                  <div
                    key={registration._id}
                    className="student-financial-hub__div-7"
                    style={{ padding: '18px', marginBottom: '12px' }}
                  >
                    <div className="student-financial-hub__div-13">
                      {course?.courseCode || 'Summer Course'}
                    </div>

                    <div className="student-financial-hub__secondary">
                      {course?.courseName || 'Course name unavailable'}
                    </div>

                    <div style={{ marginTop: '10px' }}>
                      Term: {offering?.term?.name || 'Summer'}
                    </div>

                    <div>
                      Amount due: EGP{' '}
                      {Number(offering?.price || 0).toLocaleString()}
                    </div>

                    <div>
                      Payment deadline:{' '}
                      {registration.paymentDeadline
                        ? new Date(registration.paymentDeadline).toLocaleString()
                        : '—'}
                    </div>

                    <button
                      type="button"
                      className="student-financial-hub__doc-button"
                      onClick={() => handleSummerPayment(registration._id)}
                      disabled={payingSummerId === registration._id}
                      style={{ marginTop: '14px' }}
                    >
                      {payingSummerId === registration._id
                        ? 'Processing...'
                        : 'Pay using Wallet'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Part 2: Settlement Records & Vouchers (Req 94 & 97) */}
        <div className="student-financial-hub__div-9">
          {/* Filter Bar */}
          <div className="student-financial-hub__div-10">
            <div>
              <h2 className="student-financial-hub__h2-2">
                Settlement Records & Vouchers
              </h2>
            </div>
            <div className="student-financial-hub__div-11">
              {['ALL', 'PAID', 'DEFERRED'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setRecordFilter(mode)}
                  className="student-financial-hub__button-3" style={{ '--background': recordFilter === mode ? '#FFFFFF' : 'transparent', '--font-weight': recordFilter === mode ? 650 : 500, '--color': recordFilter === mode ? '#171717' : '#737373', '--box-shadow': recordFilter === mode ? '0 2px 6px rgba(24, 24, 24, 0.05)' : 'none' }}
                >
                  {(mode === 'ALL' ? 'All' : mode === 'PAID' ? 'Paid' : 'Deferred') + (loading ? '' : ` (${recordCount(mode)})`)}
                </button>
              ))}
            </div>
          </div>

          {/* Records Table: 5 columns, fits the content width without horizontal scrolling */}
          <div className="stack-wrap student-financial-hub__div-12">
            <div className="student-financial-hub__stripe"/>
            <table className="settle-table stack-table student-financial-hub__table-2">
              <colgroup>
                <col className="student-financial-hub__col-1"/>
                <col className="student-financial-hub__col-2"/>
                <col className="student-financial-hub__col-3"/>
                <col className="student-financial-hub__col-4"/>
              </colgroup>
              <thead>
                <tr className="student-financial-hub__tr-1">
                  <th className="student-financial-hub__head-cell">Record</th>
                  <th className="student-financial-hub__head-cell">Amount</th>
                  <th className="student-financial-hub__head-cell">Settlement</th>
                  <th className="student-financial-hub__th-document">Document</th>
                </tr>
              </thead>
              <tbody>
                {filteredSettlements.map((r) => {
                  const isPaid = isPaidRecord(r);
                  const isDeferred = isDeferredRecord(r);
                  const isRefunded = isRefundedRecord(r);
                  const isAwaiting = !isPaid && !isDeferred && !isRefunded &&
                    !['Cancelled', 'Cancelled', 'WITHDRAWN', 'Withdrawn'].includes(r.settlementStatus);
                  const optStyle = getSettlementOptionStyle(r.settlementOptionLabel || r.settlementOption);
                  const statStyle = getSettlementStatusStyle(r.settlementStatusLabel || r.settlementStatus);
                  
                  return (
                    <tr key={r._id} className="table-row-hover student-financial-hub__tr-3">
                      <td data-label="Record" className="student-financial-hub__td-6">
                        <div className="student-financial-hub__div-13">{r.reference}</div>
                        <div className="student-financial-hub__secondary">{formatDisplayDate(r.settledAt)} · {r.termName}</div>
                      </td>
                      <td data-label="Amount" className="student-financial-hub__td-6">
                        <div className="student-financial-hub__div-14">EGP {(r.amount || 0).toLocaleString()}</div>
                        <div className="student-financial-hub__secondary">+{r.requestedCreditHours} credits</div>
                      </td>
                      <td data-label="Settlement" className="student-financial-hub__td-7">
                        <div className="student-financial-hub__div-15" style={{ '--color': statStyle.color }}>{statStyle.label}</div>
                        {!statStyle.label.toLowerCase().includes(optStyle.label.toLowerCase()) && (
                          <div className="student-financial-hub__secondary">{optStyle.label}</div>
                        )}
                      </td>
                      <td data-label="Document" className="student-financial-hub__td-8">
                        {isAwaiting ? (
                          <Link to="/student/extra-hours" className="student-financial-hub__doc-button">
                            Choose payment
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveDocumentModal({
                                type: isPaid ? 'PAID' : (isDeferred ? 'DEFERRED' : 'REFUNDED'),
                                reference: r.reference,
                                amount: r.amount || 0,
                                term: r.termName,
                                hours: r.requestedCreditHours || 4,
                                courses: r.courses || [],
                                requestId: r._id,
                                method: r.settlementOptionLabel || optStyle.label,
                                date: r.settledAt ? new Date(r.settledAt).toLocaleDateString() : new Date().toLocaleDateString()
                              });
                              setDocModalError(null);
                            }}
                            className="student-financial-hub__doc-button"
                          >
                            {isPaid ? 'View Receipt' : isDeferred ? 'View Voucher' : 'View Details'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {filteredSettlements.length === 0 && (
                  <tr>
                    <td colSpan={5} className="student-financial-hub__td-9">
                      {loading
                        ? 'Loading settlement records...'
                        : failed.requests && failed.settlements
                        ? "Couldn't load your settlement records."
                        : displaySettlements.length === 0
                        ? 'No settled payments or deferred vouchers yet.'
                        : `No ${recordFilter === 'PAID' ? 'paid' : recordFilter === 'DEFERRED' ? 'deferred' : 'matching'} records. Choose "All" to see every record.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )}

    {/* Receipt / deferred confirmation (Req 94): one shared component */}
      {activeDocumentModal && (
        <PaymentReceipt
          document={activeDocumentModal}
          isModal
          onClose={() => {
            setActiveDocumentModal(null);
            setDocModalError(null);
          }}
        />
      )}
    </div>
  );
}
