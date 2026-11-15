import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { requestRef, formatDate, courseLines, topStripeStyle } from '../../utils/extraHoursFormat';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import extraHoursService from '../../services/extraHoursService';
import Payment from '../../components/extraHours/Payment';
import PaymentReceipt from '../../components/extraHours/PaymentReceipt';
import ExtraHoursDecisionHistory from '../../components/extraHours/ExtraHoursDecisionHistory';

export default function StudentFinancialHub({ mode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isExtraHours = mode === 'extra-hours' || location.pathname.includes('extra-hours');
  const { user, loading: authLoading } = useAuth();
  const defaultCardholder = user?.name || user?.fullName || '';
  const studentId = user?.studentId;

  // Shared Data States
  const [walletData, setWalletData] = useState(null);
  const [requests, setRequests] = useState([]);
  const [settlementHistory, setSettlementHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [failed, setFailed] = useState({ requests: false, wallet: false, settlements: false });
  const [walletLoaded, setWalletLoaded] = useState(false);
  const [persistedCardData, setPersistedCardData] = useState({
    cardholderName: defaultCardholder,
    cardNumber: '',
    expiry: '',
    cvv: '',
    selectedMethod: null
  });
  const [selectedTimelineReqId, setSelectedTimelineReqId] = useState(null);
  const [activeDocumentModal, setActiveDocumentModal] = useState(null);
  const [downloadingDocModal, setDownloadingDocModal] = useState(false);
  const [docModalError, setDocModalError] = useState(null);
  const [recordFilter, setRecordFilter] = useState('ALL');
  const [extraHoursFilter, setExtraHoursFilter] = useState('ALL');

  // `loading` starts true, so only the first load shows the loading state; later refreshes update silently.
  // A request that fails is recorded in `failed` so the page shows an error instead of "no data".
  const fetchData = async () => {
    setError(null);
    try {
      const [reqRes, walRes, setRes] = await Promise.allSettled([
        extraHoursService.getMyRequests(),
        studentId ? api.get(`/wallet/history/${studentId}`) : Promise.resolve({ data: { data: null } }),
        extraHoursService.getMySettlements()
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

  // The Pay or Defer page is a real history entry (?pay=<request id>), so the browser Back button
  // and the top-bar Back button return to the list the student came from.
  const payId = searchParams.get('pay');
  const activeRequestToSettle = payId ? requests.find((r) => r._id === payId) || null : null;
  const openPayment = (req) => navigate(`${location.pathname}?pay=${req._id}`, { state: { fromList: true } });
  const closePayment = () => {
    if (location.state?.fromList) navigate(-1);
    else navigate(location.pathname, { replace: true });
  };
  const pendingRequests = requests.filter(
    (r) => r.status === 'APPROVED' && r.settlementStatus !== 'PAID' && r.settlementStatus !== 'DEFERRED'
  );
  const settledRequests = requests.filter(
    (r) => r.settlementStatus === 'PAID' || r.settlementStatus === 'DEFERRED'
  );

  const displaySettlements = settlementHistory.length > 0 ? settlementHistory : settledRequests.map((r) => {
    const isPaid = r.settlementStatus === 'PAID';
    return {
      _id: r._id,
      termName: r.term?.name || 'Winter 2026',
      reference: isPaid ? (r.paymentDetails?.transactionReference || 'PAY-0042') : (r.deferredDetails?.installmentReference || 'DEF-INST-0017'),
      requestedCreditHours: r.requestedCreditHours || 4,
      courses: r.courses || [],
      amount: r.itemizedCost?.totalCost || 0,
      settlementOption: r.settlementOption || (isPaid ? 'WALLET' : 'INSTALLMENT'),
      settlementOptionLabel: r.settlementOption === 'GATEWAY' ? 'Payment Gateway (Card)' : (r.settlementOption === 'WALLET' ? 'Student Digital Wallet' : 'Next University Installment'),
      settlementStatus: r.settlementStatus || (isPaid ? 'PAID' : 'DEFERRED'),
      settlementStatusLabel: isPaid ? 'Paid' : 'Deferred to Next Installment',
      settledAt: isPaid ? r.paymentDetails?.paidAt : r.deferredDetails?.confirmedAt,
      canViewReceipt: isPaid,
      canViewVoucher: !isPaid
    };
  });

  const settledCount = displaySettlements.length;

  const isPaidRecord = (r) => r.settlementStatus === 'PAID' || r.settlementStatus === 'Paid';
  const isDeferredRecord = (r) => r.settlementStatus === 'DEFERRED' || r.settlementStatus === 'Deferred to Next Installment';
  const isRefundedRecord = (r) => r.settlementStatus === 'REFUNDED' || r.settlementStatus === 'Refunded';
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

  const stripeStyle = { height: 3, borderRadius: '13px 13px 0 0', background: 'linear-gradient(90deg, #171717 0%, #171717 33.33%, #b91c1c 33.33%, #b91c1c 66.66%, #e2be42 66.66%, #e2be42 100%)' };
  const docButtonStyle = { display: 'inline-block', background: '#FFFFFF', border: '1px solid #e8e6e0', borderRadius: 8, padding: '8px 14px', fontSize: '14px', fontWeight: 600, color: '#171717', cursor: 'pointer', textDecoration: 'none', width: 160, maxWidth: '100%', boxSizing: 'border-box', textAlign: 'center', lineHeight: 1.3 };
  const headCell = { padding: '14px 16px', color: '#737373', fontWeight: 600, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em' };

  const getSettlementOptionStyle = (option) => {
    switch (option) {
      case 'WALLET':
      case 'Student Digital Wallet':
        return { color: '#171717', label: 'Student Digital Wallet' };
      case 'GATEWAY':
      case 'Payment Gateway (Card)':
        return { color: '#2563EB', label: 'Payment Gateway (Card)' };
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
      return r.status === 'APPROVED' && r.settlementStatus !== 'PAID' && r.settlementStatus !== 'DEFERRED';
    }
    if (extraHoursFilter === 'SETTLED') {
      return r.settlementStatus === 'PAID' || r.settlementStatus === 'DEFERRED';
    }
    return true;
  });

  const isAwaitingPayment = (r) =>
    r.status === 'APPROVED' && r.settlementStatus !== 'PAID' && r.settlementStatus !== 'DEFERRED';

  // Status is plain text; only "Awaiting Payment" is coloured because it needs the student to act.
  const getRequestStatus = (req) => {
    if (req.settlementStatus === 'PAID') return { label: 'Paid', color: '#171717' };
    if (req.settlementStatus === 'DEFERRED') return { label: 'Deferred', color: '#171717' };
    if (req.settlementStatus === 'REFUNDED') return { label: 'Refunded', color: '#171717' };
    if (isAwaitingPayment(req)) return { label: 'Awaiting Payment', color: '#B45309' };
    if (req.status === 'PENDING') return { label: 'Under Review', color: '#171717' };
    const raw = String(req.status || '');
    return { label: raw.charAt(0) + raw.slice(1).toLowerCase(), color: '#171717' };
  };

  const sortedExtraHoursRequests = [...filteredExtraHoursRequests].sort(
    (a, b) =>
      Number(isAwaitingPayment(b)) - Number(isAwaitingPayment(a)) ||
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  const extraHoursCounts = {
    ALL: requests.length,
    PENDING: requests.filter(isAwaitingPayment).length,
    SETTLED: requests.filter((r) => r.settlementStatus === 'PAID' || r.settlementStatus === 'DEFERRED').length
  };

  const emptyState =
    extraHoursFilter === 'PENDING'
      ? { title: 'No requests need action.', body: 'You have no pending extra-hours payments.' }
      : extraHoursFilter === 'SETTLED'
      ? { title: 'No settled requests yet.', body: 'Paid and deferred requests appear here once you settle one.' }
      : { title: 'No extra-hour requests yet.', body: 'When your advisor requests extra hours for you, they appear here.' };

  const actionButtonStyle = {
    width: 160,
    maxWidth: '100%',
    boxSizing: 'border-box',
    background: '#FFFFFF',
    color: '#171717',
    border: '1px solid #e8e6e0',
    borderRadius: 8,
    padding: '8px 14px',
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    textAlign: 'center'
  };
  const primaryButtonStyle = { ...actionButtonStyle, background: '#f4e7a1', fontWeight: 650 };
  const cardButtonStyle = { ...actionButtonStyle, width: 132 };
  const cardPrimaryStyle = { ...primaryButtonStyle, width: 132 };

  return (
    <div style={{
      maxWidth: 1000,
      margin: '2rem auto',
      padding: '0 1.5rem',
      width: '100%',
      fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      boxSizing: 'border-box'
    }}>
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

      {/* Page Header: Single Unified Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.75rem',
        paddingBottom: '1rem',
        borderBottom: '1px solid #e8e6e0',
        flexWrap: 'wrap',
        gap: 16
      }}>
        <div>
          <h1 style={{ fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 650, color: '#171717', margin: 0, letterSpacing: '-0.035em', lineHeight: 1.15 }}>
            {isExtraHours ? 'Extra-Hour Requests' : 'Wallet Balance'}
          </h1>
          {isExtraHours && !activeRequestToSettle && extraHoursCounts.PENDING > 0 && (
            <div style={{ marginTop: 8, fontSize: '14px', color: '#737373' }}>
              Wallet balance: <strong style={{ color: '#171717' }}>EGP {walletBalance.toLocaleString()}</strong>
              {' · '}
              <Link to="/student/wallet" style={{ color: '#171717', fontWeight: 600 }}>View wallet</Link>
            </div>
          )}
          {!isExtraHours && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 'clamp(36px, 4.5vw, 48px)', fontWeight: 650, color: '#171717', letterSpacing: '-0.03em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
                {walletReady ? `EGP ${walletBalance.toLocaleString()}` : '—'}
              </div>
            </div>
          )}
        </div>

        {isExtraHours && !activeRequestToSettle && (
          <div style={{ display: 'flex', gap: 6, background: '#f7f7f4', padding: 4, borderRadius: 10 }}>
            {[
              { key: 'ALL', label: 'All' },
              { key: 'PENDING', label: 'Action Required' },
              { key: 'SETTLED', label: 'Settled' }
            ].map((filterOption) => (
              <button
                key={filterOption.key}
                type="button"
                onClick={() => setExtraHoursFilter(filterOption.key)}
                style={{
                  background: extraHoursFilter === filterOption.key ? '#FFFFFF' : 'transparent',
                  border: 'none',
                  borderRadius: 8,
                  padding: '6px 14px',
                  fontSize: '14px',
                  fontWeight: extraHoursFilter === filterOption.key ? 650 : 500,
                  color: extraHoursFilter === filterOption.key ? '#171717' : '#737373',
                  cursor: 'pointer',
                  boxShadow: extraHoursFilter === filterOption.key ? '0 2px 6px rgba(24, 24, 24, 0.05)' : 'none'
                }}
              >
                {loading ? filterOption.label : `${filterOption.label} (${extraHoursCounts[filterOption.key]})`}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Error state: what failed and how to recover */}
      {(error || loadError) && (
        <div role="alert" style={{
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          color: '#991B1B',
          padding: '12px 16px',
          borderRadius: 8,
          marginBottom: 24,
          fontSize: '14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap'
        }}>
          <span>{error || loadError}</span>
          <button
            type="button"
            onClick={fetchData}
            style={{ background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: 8, padding: '6px 16px', fontSize: '14px', fontWeight: 600, color: '#991B1B', cursor: 'pointer' }}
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
          <h2 style={{ fontSize: '1.15rem', fontWeight: 650, color: '#171717', margin: '0 0 12px 0', letterSpacing: '-0.02em' }}>
            Wallet Transactions
          </h2>
          {/* Ledger Table: Full width, spacious, clear */}
          <div style={{
            background: '#FFFFFF',
            borderRadius: 14,
            border: '1px solid #e8e6e0',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
            overflow: 'hidden',
            width: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={stripeStyle} />
            {!walletReady ? (
              <div style={{ padding: '3.5rem 2rem', textAlign: 'center', color: '#737373', fontSize: '14px' }}>
                {failed.wallet ? "Couldn't load your wallet transactions." : 'Loading wallet transactions...'}
              </div>
            ) : walletData?.transactions?.length > 0 ? (
              <div className="stack-wrap">
                <table className="stack-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontVariantNumeric: 'tabular-nums' }}>
                  <thead>
                    <tr style={{ background: '#faf9f5', borderBottom: '1px solid #e8e6e0' }}>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Date</th>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Type</th>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Description</th>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right', whiteSpace: 'nowrap' }}>Resulting Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {walletData.transactions.map((tx) => {
                      const isCredit = tx.type === 'refund' || tx.type === 'deposit' || (tx.amount > 0 && tx.type !== 'debit');
                      return (
                        <tr key={tx._id} className="table-row-hover" style={{ borderBottom: '1px solid #f0efeb', transition: 'background 0.1s ease' }}>
                          <td data-label="Date" style={{ padding: '14px 18px', color: '#171717', fontSize: '14px', whiteSpace: 'nowrap' }}>
                            {formatDisplayDate(tx.createdAt)}
                          </td>
                          <td data-label="Type" style={{ padding: '14px 18px' }}>
                            <span style={{
                              padding: '3px 10px',
                              borderRadius: 999,
                              fontSize: '12px',
                              fontWeight: 600,
                              backgroundColor: isCredit ? '#DCFCE7' : '#F1F5F9',
                              color: isCredit ? '#166534' : '#334155',
                              border: `1px solid ${isCredit ? '#BBF7D0' : '#E2E8F0'}`
                            }}>
                              {tx.type ? tx.type.charAt(0).toUpperCase() + tx.type.slice(1) : 'Transfer'}
                            </span>
                          </td>
                          <td data-label="Description" style={{ padding: '14px 18px', color: '#171717', fontSize: '14px' }}>
                            {formatLedgerDescription(tx.relatedRequest || tx.description)}
                          </td>
                          <td data-label="Amount" style={{ padding: '14px 18px', fontWeight: 600, fontSize: '14px', textAlign: 'right', color: '#171717', whiteSpace: 'nowrap' }}>
                            {isCredit ? '+' : '-'} EGP {Math.abs(tx.amount).toLocaleString()}
                          </td>
                          <td data-label="Resulting Balance" style={{ padding: '14px 18px', color: '#171717', fontWeight: 600, fontSize: '14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            EGP {tx.resultingBalance.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{
                padding: '3.5rem 2rem',
                textAlign: 'center',
                color: '#737373',
                fontSize: '14px'
              }}>
                No transactions recorded yet.
              </div>
            )}
          </div>
        </div>

        {/* Part 2: Settlement Records & Vouchers (Req 94 & 97) */}
        <div style={{ marginTop: '2.5rem' }}>
          {/* Filter Bar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: '1rem',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid #e8e6e0'
          }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 650, color: '#171717', margin: 0, letterSpacing: '-0.02em' }}>
                Settlement Records & Vouchers
              </h2>
            </div>
            <div style={{ display: 'flex', gap: 6, background: '#f7f7f4', padding: 4, borderRadius: 10 }}>
              {['ALL', 'PAID', 'DEFERRED'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setRecordFilter(mode)}
                  style={{
                    background: recordFilter === mode ? '#FFFFFF' : 'transparent',
                    border: 'none',
                    borderRadius: 8,
                    padding: '6px 14px',
                    fontSize: '14px',
                    fontWeight: recordFilter === mode ? 650 : 500,
                    color: recordFilter === mode ? '#171717' : '#737373',
                    cursor: 'pointer',
                    boxShadow: recordFilter === mode ? '0 2px 6px rgba(24, 24, 24, 0.05)' : 'none'
                  }}
                >
                  {(mode === 'ALL' ? 'All' : mode === 'PAID' ? 'Paid' : 'Deferred') + (loading ? '' : ` (${recordCount(mode)})`)}
                </button>
              ))}
            </div>
          </div>

          {/* Records Table: 5 columns, fits the content width without horizontal scrolling */}
          <div className="stack-wrap" style={{
            background: '#FFFFFF',
            borderRadius: 14,
            border: '1px solid #e8e6e0',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
            width: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={stripeStyle} />
            <table className="settle-table stack-table" style={{ borderCollapse: 'collapse', textAlign: 'left', fontVariantNumeric: 'tabular-nums' }}>
              <colgroup>
                <col style={{ width: '37%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '24%' }} />
                <col style={{ width: '25%' }} />
              </colgroup>
              <thead>
                <tr style={{ background: '#faf9f5', borderBottom: '1px solid #e8e6e0' }}>
                  <th style={headCell}>Record</th>
                  <th style={headCell}>Amount</th>
                  <th style={headCell}>Settlement</th>
                  <th style={{ ...headCell, textAlign: 'right' }}>Document</th>
                </tr>
              </thead>
              <tbody>
                {filteredSettlements.map((r) => {
                  const isPaid = isPaidRecord(r);
                  const isDeferred = isDeferredRecord(r);
                  const isRefunded = isRefundedRecord(r);
                  const isAwaiting = !isPaid && !isDeferred && !isRefunded &&
                    !['CANCELLED', 'Cancelled', 'WITHDRAWN', 'Withdrawn'].includes(r.settlementStatus);
                  const optStyle = getSettlementOptionStyle(r.settlementOptionLabel || r.settlementOption);
                  const statStyle = getSettlementStatusStyle(r.settlementStatusLabel || r.settlementStatus);
                  const secondary = { fontSize: '13px', color: '#737373', marginTop: 2 };

                  return (
                    <tr key={r._id} className="table-row-hover" style={{ borderBottom: '1px solid #f0efeb' }}>
                      <td data-label="Record" style={{ padding: '14px 16px', fontSize: '14px', color: '#171717' }}>
                        <div style={{ fontWeight: 600 }}>{r.reference}</div>
                        <div style={secondary}>{formatDisplayDate(r.settledAt)} · {r.termName}</div>
                      </td>
                      <td data-label="Amount" style={{ padding: '14px 16px', fontSize: '14px', color: '#171717' }}>
                        <div style={{ fontWeight: 650, whiteSpace: 'nowrap' }}>EGP {(r.amount || 0).toLocaleString()}</div>
                        <div style={secondary}>+{r.requestedCreditHours} credits</div>
                      </td>
                      <td data-label="Settlement" style={{ padding: '14px 16px', fontSize: '14px' }}>
                        <div style={{ fontWeight: 600, color: statStyle.color }}>{statStyle.label}</div>
                        {!statStyle.label.toLowerCase().includes(optStyle.label.toLowerCase()) && (
                          <div style={secondary}>{optStyle.label}</div>
                        )}
                      </td>
                      <td data-label="Document" style={{ padding: '14px 16px 14px 8px', textAlign: 'right' }}>
                        {isAwaiting ? (
                          <Link to="/student/extra-hours" style={docButtonStyle}>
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
                            style={docButtonStyle}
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
                    <td colSpan={5} style={{ padding: '3.5rem 1rem', textAlign: 'center', color: '#737373', fontSize: '14px' }}>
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

    {/* ========================================================= */}
    {/* VIEW 2: EXTRA-HOUR REQUESTS PAGE                          */}
    {/* ========================================================= */}
    {isExtraHours && (
      <div>
        {activeRequestToSettle ? (
          <Payment
            request={activeRequestToSettle}
            walletBalance={walletBalance}
            persistedCardData={persistedCardData}
            onCardDataChange={setPersistedCardData}
            onBack={() => {
              closePayment();
              setPersistedCardData({ cardholderName: defaultCardholder, cardNumber: '', expiry: '', cvv: '', selectedMethod: null });
              fetchData();
            }}
            onSettlementComplete={() => {
              setPersistedCardData({ cardholderName: defaultCardholder, cardNumber: '', expiry: '', cvv: '', selectedMethod: null });
              fetchData();
            }}
            onViewDocument={(type, ref, amount, term) => {
              setActiveDocumentModal({
                type,
                reference: ref,
                amount,
                term,
                courses: activeRequestToSettle?.courses || [],
                requestId: activeRequestToSettle?._id,
                date: new Date().toLocaleDateString()
              });
              setDocModalError(null);
            }}
          />
        ) : (
          <div>
            {loading ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#737373', fontSize: '14px' }}>
                Loading extra-hour requests...
              </div>
            ) : sortedExtraHoursRequests.length === 0 ? (
              <div style={{
                background: '#FFFFFF',
                border: '1px solid #e8e6e0',
                borderRadius: 14,
                padding: '3rem 2rem',
                textAlign: 'center',
                width: '100%',
                boxSizing: 'border-box'
              }}>
                <div style={{ fontSize: '16px', fontWeight: 650, color: '#171717', marginBottom: 4 }}>
                  {failed.requests ? "Couldn't load your requests." : emptyState.title}
                </div>
                <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: '#737373' }}>
                  {failed.requests ? 'Check your connection and try again.' : emptyState.body}
                </p>
                {failed.requests && (
                  <button type="button" onClick={fetchData} style={actionButtonStyle}>
                    Try again
                  </button>
                )}
                {!failed.requests && extraHoursFilter !== 'ALL' && (
                  <button type="button" onClick={() => setExtraHoursFilter('ALL')} style={actionButtonStyle}>
                    Show all requests
                  </button>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}>
                {sortedExtraHoursRequests.map((req) => {
                  const awaiting = isAwaitingPayment(req);
                  const isTimelineOpen = selectedTimelineReqId === req._id;
                  const termName = req.term?.name || 'Winter 2026';
                  const totalCost = req.itemizedCost?.totalCost || 0;
                  const isPaid = req.settlementStatus === 'PAID';
                  const isDeferred = req.settlementStatus === 'DEFERRED';
                  const status = getRequestStatus(req);
                  const lines = courseLines(req);

                  const openDocument = () => {
                    setActiveDocumentModal({
                      type: req.settlementStatus,
                      reference: isPaid
                        ? (req.paymentDetails?.transactionReference || 'PAY-0042')
                        : (req.deferredDetails?.installmentReference || 'DEF-INST-0017'),
                      amount: totalCost,
                      term: termName,
                      hours: req.requestedCreditHours || 4,
                      requestId: req._id,
                      method: req.settlementOption === 'WALLET'
                        ? 'Student Digital Wallet'
                        : (isDeferred
                            ? 'Next University Installment'
                            : (req.paymentDetails?.cardBrand ? `${req.paymentDetails.cardBrand} Gateway` : 'Credit / Debit Card')),
                      date: req.paymentDetails?.paidAt
                        ? new Date(req.paymentDetails.paidAt).toLocaleDateString()
                        : (req.deferredDetails?.deferredAt
                            ? new Date(req.deferredDetails.deferredAt).toLocaleDateString()
                            : new Date().toLocaleDateString()),
                      courses: req.courses || []
                    });
                    setDocModalError(null);
                  };

                  const actionGroup = (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 16, flexWrap: 'wrap', marginLeft: 'auto' }}>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        {awaiting && (
                          <button
                            type="button"
                            onClick={() => openPayment(req)}
                            style={cardPrimaryStyle}
                            onMouseEnter={(e) => { e.currentTarget.style.background = '#e5ce63'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = '#f4e7a1'; }}
                          >
                            Pay or defer
                          </button>
                        )}
                        {(isPaid || isDeferred) && (
                          <button type="button" onClick={openDocument} style={cardButtonStyle}>
                            {isPaid ? 'View receipt' : 'View voucher'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedTimelineReqId(isTimelineOpen ? null : req._id)}
                          style={cardButtonStyle}
                        >
                          {isTimelineOpen ? 'Hide history' : 'View history'}
                        </button>
                      </div>
                    </div>
                  );
                  const singleCourse = lines.length === 1;

                  return (
                    <div
                      key={req._id}
                      className="eh-card"
                      style={{
                        position: 'relative',
                        background: '#FFFFFF',
                        border: '1px solid #e8e6e0',
                        borderRadius: 14,
                        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
                        overflow: 'hidden',
                        width: '100%',
                        boxSizing: 'border-box'
                      }}
                    >
                      <div style={topStripeStyle(14)} />
                      <div style={{ padding: '20px 26px', display: 'grid', gap: 14 }}>
                        {/* Row 1: title, reference and date on one line; status on the right */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', columnGap: 12, rowGap: 2, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '1.15rem', fontWeight: 650, color: '#171717', letterSpacing: '-0.02em' }}>
                              {termName} Overload
                            </span>
                            <span style={{ fontSize: '14px', color: '#737373' }}>
                              {requestRef(req._id)} · Submitted {formatDate(req.createdAt)}
                            </span>
                          </div>
                          {/* Amount to be paid sits next to the status */}
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
                            <span aria-label="Total" style={{ fontSize: '1.25rem', fontWeight: 650, color: '#171717', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                              EGP {totalCost.toLocaleString()}
                            </span>
                            <span style={{ fontSize: '14px', fontWeight: 600, color: status.color, whiteSpace: 'nowrap' }}>{status.label}</span>
                          </div>
                        </div>

                        {/* Row 2: course line items (Req 88). One course: its row also holds the total and actions */}
                        <div style={{ borderTop: '1px solid #f0efeb', paddingTop: 14, display: 'grid', gap: 14 }}>
                          {lines.map((l, idx) => (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                              <div>
                                <div style={{ fontSize: '14px', color: '#171717' }}>
                                  <span style={{ fontWeight: 650 }}>{l.code}</span> {l.name}
                                </div>
                                <div style={{ fontSize: '14px', color: '#737373', marginTop: 2 }}>
                                  {l.isRepeated ? 'Repeated course' : 'New course'} · {l.hours} hrs at EGP {l.rate.toLocaleString()} per hour
                                </div>
                              </div>
                              {singleCourse ? actionGroup : (
                                <span style={{ fontSize: '14px', fontWeight: 650, color: '#171717', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                                  EGP {l.subtotal.toLocaleString()}
                                </span>
                              )}
                            </div>
                          ))}
                          {!singleCourse && (
                            <div style={{ borderTop: '1px solid #f0efeb', paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                              {lines.length === 0 && (
                                <span style={{ fontSize: '14px', color: '#737373' }}>
                                  {req.requestedCreditHours || 0} extra credit hours requested
                                </span>
                              )}
                              {actionGroup}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Expandable Lifecycle Timeline (Req. 95) */}
                      {isTimelineOpen && (
                        <div style={{ borderTop: '1px solid #f0efeb', background: '#faf9f5', padding: '16px 26px' }}>
                          <ExtraHoursDecisionHistory
                            requestId={req._id}
                            request={req}
                            isModal={false}
                            userRole="STUDENT"
                            onProceedToPayment={(r) => openPayment(r)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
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
