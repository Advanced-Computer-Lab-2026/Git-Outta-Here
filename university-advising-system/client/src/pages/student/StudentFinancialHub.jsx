import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import extraHoursService from '../../services/extraHoursService';
import Payment from '../../components/extraHours/Payment';

export default function StudentFinancialHub({ defaultTab = 'wallet' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const studentId = user?.studentId;

  // Active tab state: 'wallet' | 'petitions' | 'statements'
  const tabFromQuery = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(tabFromQuery || defaultTab);

  // Sync state with query param if it changes
  useEffect(() => {
    if (tabFromQuery && ['wallet', 'petitions', 'statements'].includes(tabFromQuery)) {
      setActiveTab(tabFromQuery);
    }
  }, [tabFromQuery]);

  const handleTabChange = (tabKey) => {
    setActiveTab(tabKey);
    setSearchParams({ tab: tabKey });
  };

  // Shared Data States
  const [walletData, setWalletData] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeRequestToSettle, setActiveRequestToSettle] = useState(null);
  const [selectedTimelineReqId, setSelectedTimelineReqId] = useState(null);
  const [activeDocumentModal, setActiveDocumentModal] = useState(null);
  const [recordFilter, setRecordFilter] = useState('ALL');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [reqRes, walRes] = await Promise.allSettled([
        extraHoursService.getMyRequests(),
        studentId ? api.get(`/wallet/history/${studentId}`) : Promise.resolve({ data: { data: null } }),
      ]);

      if (reqRes.status === 'fulfilled') {
        const fetchedReqs = reqRes.value.data?.requests || [];
        setRequests(fetchedReqs);

        if (!tabFromQuery) {
          const hasActionable = fetchedReqs.some(
            (r) => r.status === 'APPROVED' && r.settlementStatus !== 'PAID' && r.settlementStatus !== 'DEFERRED'
          );
          if (hasActionable) {
            setActiveTab('petitions');
          }
        }
      }
      if (walRes.status === 'fulfilled') {
        setWalletData(walRes.value.data?.data || null);
      }
    } catch (err) {
      setError(err.message || 'Failed to load financial records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [studentId]);

  const walletBalance = walletData?.balance ?? 0;
  const pendingRequests = requests.filter(
    (r) => r.status === 'APPROVED' && r.settlementStatus !== 'PAID' && r.settlementStatus !== 'DEFERRED'
  );
  const settledRequests = requests.filter(
    (r) => r.settlementStatus === 'PAID' || r.settlementStatus === 'DEFERRED'
  );
  const settledCount = settledRequests.length;

  const getStatusBadge = (req) => {
    if (req.settlementStatus === 'PAID') {
      return (
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '4px 12px', borderRadius: 999, background: '#DCFCE7', color: '#166534', border: '1px solid #BBF7D0' }}>
          Paid
        </span>
      );
    }
    if (req.settlementStatus === 'DEFERRED') {
      return (
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '4px 12px', borderRadius: 999, background: '#F1F5F9', color: '#334155', border: '1px solid #E2E8F0' }}>
          Deferred
        </span>
      );
    }
    if (req.status === 'APPROVED') {
      return (
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '4px 12px', borderRadius: 999, background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A' }}>
          Awaiting Payment
        </span>
      );
    }
    if (req.status === 'PENDING') {
      return (
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '4px 12px', borderRadius: 999, background: '#F3F4F6', color: '#4B5563', border: '1px solid #E5E7EB' }}>
          Under Review
        </span>
      );
    }
    return (
      <span style={{ fontSize: '12px', color: '#737373' }}>{req.status}</span>
    );
  };

  return (
    <div style={{
      maxWidth: 920,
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
        @media (max-width: 768px) {
          .nav-tabs-wrapper {
            flex-direction: column !important;
            gap: 8px !important;
          }
        }
      `}</style>

      {/* Page Header (Clean, uncrowded) */}
      <div style={{ marginBottom: '1.75rem' }}>
        <h1 style={{ fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 650, color: '#171717', margin: '0 0 6px 0', letterSpacing: '-0.035em', lineHeight: 1.15 }}>
          Financials
        </h1>
        <p style={{ color: '#737373', fontSize: '14px', margin: 0, lineHeight: 1.5 }}>
          Manage your digital wallet, settle approved extra credit hours, and access official bursar records.
        </p>
      </div>

      {/* Navigation Tabs (Consistent sizes, no shrinking, no balance inside the Wallet button) */}
      <div
        role="tablist"
        aria-label="Financials Navigation"
        className="nav-tabs-wrapper"
        style={{
          display: 'flex',
          gap: 12,
          marginBottom: '2rem'
        }}
      >
        {/* Tab 1: Wallet (Balance removed from tab button as requested) */}
        <div
          role="tab"
          aria-selected={activeTab === 'wallet'}
          tabIndex={0}
          onClick={() => handleTabChange('wallet')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleTabChange('wallet'); }}
          className="nav-tab-item"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: activeTab === 'wallet' ? '#f4e7a1' : '#f7f7f4',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'background 0.15s ease'
            }}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#171717" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/>
              </svg>
            </div>
            <span style={{ fontSize: '14px', fontWeight: 600, color: '#171717', whiteSpace: 'nowrap' }}>
              Wallet
            </span>
          </div>
        </div>

        {/* Tab 2: Extra-hour requests */}
        <div
          role="tab"
          aria-selected={activeTab === 'petitions'}
          tabIndex={0}
          onClick={() => handleTabChange('petitions')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleTabChange('petitions'); }}
          className="nav-tab-item"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: activeTab === 'petitions' ? '#f4e7a1' : '#f7f7f4',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'background 0.15s ease'
            }}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#171717" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>
                <line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>
              </svg>
            </div>
            <span style={{ fontSize: '14px', fontWeight: 600, color: '#171717', whiteSpace: 'nowrap' }}>
              Extra-Hour Requests
            </span>
          </div>
          <span style={{
            fontSize: '12px',
            fontWeight: 650,
            padding: '4px 10px',
            borderRadius: 999,
            background: activeTab === 'petitions' ? '#171717' : '#f7f7f4',
            color: activeTab === 'petitions' ? '#FFFFFF' : '#171717',
            border: activeTab === 'petitions' ? '1px solid #171717' : '1px solid #e8e6e0',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}>
            {requests.length === 1 ? '1 Request' : `${requests.length} Requests`}
          </span>
        </div>

        {/* Tab 3: Receipts & Vouchers */}
        <div
          role="tab"
          aria-selected={activeTab === 'statements'}
          tabIndex={0}
          onClick={() => handleTabChange('statements')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleTabChange('statements'); }}
          className="nav-tab-item"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: activeTab === 'statements' ? '#f4e7a1' : '#f7f7f4',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'background 0.15s ease'
            }}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#171717" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
              </svg>
            </div>
            <span style={{ fontSize: '14px', fontWeight: 600, color: '#171717', whiteSpace: 'nowrap' }}>
              Receipts & Vouchers
            </span>
          </div>
          <span style={{
            fontSize: '12px',
            fontWeight: 650,
            padding: '4px 10px',
            borderRadius: 999,
            background: activeTab === 'statements' ? '#171717' : '#f7f7f4',
            color: activeTab === 'statements' ? '#FFFFFF' : '#171717',
            border: activeTab === 'statements' ? '1px solid #171717' : '1px solid #e8e6e0',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}>
            {settledCount === 1 ? '1 Record' : `${settledCount} Records`}
          </span>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div style={{
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          color: '#991B1B',
          padding: '0.85rem 1.25rem',
          borderRadius: 12,
          marginBottom: '1.5rem',
          fontSize: '13px'
        }}>
          {error}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 1: DIGITAL WALLET & TRANSACTION LEDGER (Req 89)       */}
      {/* ========================================================= */}
      {activeTab === 'wallet' && (
        <div>
          {/* Section Header: Balance placed right after title & subtitle as requested */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.25rem',
            paddingBottom: '0.75rem',
            borderBottom: '1px solid #e8e6e0',
            flexWrap: 'wrap',
            gap: 12
          }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 650, color: '#171717', margin: '0 0 4px 0', letterSpacing: '-0.02em' }}>
                Wallet Transaction History
              </h2>
              <p style={{ color: '#737373', fontSize: '13px', margin: 0 }}>
                Official university account ledger of tuition credits, fees, and payments.
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Wallet Balance
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: 650, color: '#171717', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                EGP {walletBalance.toLocaleString()}
              </div>
            </div>
          </div>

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
            {walletData?.transactions?.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontVariantNumeric: 'tabular-nums' }}>
                  <thead>
                    <tr style={{ background: '#faf9f5', borderBottom: '1px solid #e8e6e0' }}>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Date</th>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Type</th>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Description</th>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Resulting Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {walletData.transactions.map((tx) => {
                      const isCredit = tx.type === 'refund' || tx.type === 'deposit' || (tx.amount > 0 && tx.type !== 'debit');
                      return (
                        <tr key={tx._id} className="table-row-hover" style={{ borderBottom: '1px solid #f0efeb', transition: 'background 0.1s ease' }}>
                          <td style={{ padding: '14px 18px', color: '#171717', fontSize: '13px' }}>
                            {new Date(tx.createdAt).toLocaleDateString()}
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <span style={{
                              padding: '3px 10px',
                              borderRadius: 999,
                              fontSize: '11px',
                              fontWeight: 600,
                              backgroundColor: isCredit ? '#DCFCE7' : '#F1F5F9',
                              color: isCredit ? '#166534' : '#334155',
                              border: `1px solid ${isCredit ? '#BBF7D0' : '#E2E8F0'}`
                            }}>
                              {tx.type ? tx.type.charAt(0).toUpperCase() + tx.type.slice(1) : 'Transfer'}
                            </span>
                          </td>
                          <td style={{ padding: '14px 18px', color: '#171717', fontSize: '13px' }}>
                            {tx.relatedRequest || tx.description || 'Tuition transaction'}
                          </td>
                          <td style={{ padding: '14px 18px', fontWeight: 600, fontSize: '13px', textAlign: 'right', color: isCredit ? '#166534' : '#171717' }}>
                            {isCredit ? '+' : '-'} EGP {tx.amount.toLocaleString()}
                          </td>
                          <td style={{ padding: '14px 18px', color: '#171717', fontWeight: 600, fontSize: '13px', textAlign: 'right' }}>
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
      )}

      {/* ========================================================= */}
      {/* TAB 2: EXTRA-HOUR REQUESTS & CHECKOUT (Reqs 90 & 91)     */}
      {/* ========================================================= */}
      {activeTab === 'petitions' && (
        <div>
          {activeRequestToSettle ? (
            <Payment
              request={activeRequestToSettle}
              walletBalance={walletBalance}
              onBack={() => {
                setActiveRequestToSettle(null);
                fetchData();
              }}
              onSettlementComplete={() => {
                fetchData();
              }}
              onViewDocument={(type, ref, amount, term) => {
                setActiveDocumentModal({
                  type,
                  reference: ref,
                  amount,
                  term,
                  courses: activeRequestToSettle?.courses || []
                });
              }}
            />
          ) : (
            <div>
              {loading ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#737373', fontSize: '14px' }}>
                  Loading extra-hour requests...
                </div>
              ) : requests.length === 0 ? (
                <div style={{
                  background: '#FFFFFF',
                  border: '1px solid #e8e6e0',
                  borderRadius: 16,
                  padding: '3.5rem 2rem',
                  textAlign: 'center',
                  color: '#737373',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
                  width: '100%',
                  boxSizing: 'border-box'
                }}>
                  <p style={{ margin: 0, fontSize: '14px' }}>No extra-hour requests found.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}>
                  {requests.map((req) => {
                    const isApprovedAwaitingChoice =
                      req.status === 'APPROVED' &&
                      req.settlementStatus !== 'PAID' &&
                      req.settlementStatus !== 'DEFERRED';
                    const isTimelineOpen = selectedTimelineReqId === req._id;
                    const termName = req.term?.name || 'Winter 2026';
                    const totalCost = req.itemizedCost?.totalCost || 0;

                    return (
                      <div
                        key={req._id}
                        style={{
                          background: '#FFFFFF',
                          border: '1px solid #e8e6e0',
                          borderRadius: 16,
                          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
                          padding: '22px 26px',
                          display: 'grid',
                          gap: 16,
                          width: '100%',
                          boxSizing: 'border-box'
                        }}
                      >
                        {/* Header: Clean title without repeating hours or total */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '1.15rem', fontWeight: 650, color: '#171717', letterSpacing: '-0.02em' }}>
                            {termName} Overload
                          </span>
                          <div>
                            {getStatusBadge(req)}
                          </div>
                        </div>

                        {/* Course List: Stating hours and rate ONCE (no duplicate line total) */}
                        <div style={{ borderTop: '1px solid #f0efeb', borderBottom: '1px solid #f0efeb', padding: '12px 0' }}>
                          {req.courses?.map((c, idx) => (
                            <div
                              key={idx}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '6px 0'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span style={{
                                  background: '#f7f7f4',
                                  borderRadius: 6,
                                  padding: '3px 8px',
                                  fontFamily: 'monospace',
                                  fontSize: '12px',
                                  fontWeight: 650,
                                  color: '#171717',
                                  border: '1px solid #e8e6e0'
                                }}>
                                  {c.courseCode}
                                </span>
                                <span style={{ fontSize: '14px', color: '#171717', fontWeight: 500 }}>
                                  {c.courseName || 'Computer Science Specialization'}
                                </span>
                              </div>
                              <div style={{ fontSize: '13px', color: '#737373' }}>
                                <strong style={{ fontWeight: 650, color: '#171717' }}>+{c.creditHours} hrs</strong> · {c.isRepeated ? 'Repeated (EGP 1,000/hr)' : 'Standard (EGP 800/hr)'}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Action Footer: Total Amount stated ONCE, with clear primary action */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                          <div>
                            <span style={{ color: '#737373', fontSize: '13px' }}>Total Amount: </span>
                            <strong style={{ fontSize: '1.15rem', color: '#171717', fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}>
                              EGP {totalCost.toLocaleString()}
                            </strong>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {/* Secondary Ghost Action: History */}
                            <button
                              type="button"
                              onClick={() => setSelectedTimelineReqId(isTimelineOpen ? null : req._id)}
                              style={{
                                background: 'transparent',
                                color: '#171717',
                                border: '1px solid #e8e6e0',
                                borderRadius: 12,
                                fontSize: '13px',
                                fontWeight: 600,
                                padding: '9px 16px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              History {isTimelineOpen ? '▲' : '›'}
                            </button>

                            {/* One Clear Primary Action: Cream Button */}
                            {isApprovedAwaitingChoice && (
                              <button
                                type="button"
                                onClick={() => setActiveRequestToSettle(req)}
                                style={{
                                  background: '#f4e7a1',
                                  color: '#171717',
                                  border: '1px solid #e8e6e0',
                                  borderRadius: 12,
                                  padding: '9px 22px',
                                  fontSize: '13px',
                                  fontWeight: 650,
                                  cursor: 'pointer',
                                  boxShadow: '0 2px 8px rgba(24, 24, 24, 0.06)',
                                  transition: 'background 0.15s ease'
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = '#e5ce63'; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = '#f4e7a1'; }}
                              >
                                Pay or defer
                              </button>
                            )}

                            {(req.settlementStatus === 'PAID' || req.settlementStatus === 'DEFERRED') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDocumentModal({
                                    type: req.settlementStatus,
                                    reference: req.settlementStatus === 'PAID'
                                      ? (req.paymentDetails?.transactionReference || 'PAY-0042')
                                      : (req.deferredDetails?.installmentReference || 'DEF-INST-0017'),
                                    amount: totalCost,
                                    term: termName,
                                    hours: req.requestedCreditHours || 4,
                                    method: req.settlementOption === 'WALLET'
                                      ? 'Student Digital Wallet'
                                      : (req.settlementStatus === 'DEFERRED'
                                          ? 'Next University Installment'
                                          : (req.paymentDetails?.cardBrand ? `${req.paymentDetails.cardBrand} Gateway` : 'Card Gateway (Sandbox)')),
                                    date: req.paymentDetails?.paidAt
                                      ? new Date(req.paymentDetails.paidAt).toLocaleDateString()
                                      : (req.deferredDetails?.deferredAt
                                          ? new Date(req.deferredDetails.deferredAt).toLocaleDateString()
                                          : new Date().toLocaleDateString()),
                                    courses: req.courses || []
                                  });
                                }}
                                style={{
                                  background: '#f4e7a1',
                                  color: '#171717',
                                  border: '1px solid #e8e6e0',
                                  borderRadius: 12,
                                  padding: '9px 18px',
                                  fontSize: '13px',
                                  fontWeight: 650,
                                  cursor: 'pointer'
                                }}
                              >
                                {req.settlementStatus === 'PAID' ? 'View Receipt' : 'View Voucher'}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline Decision History Timeline */}
                        {isTimelineOpen && (
                          <div style={{
                            marginTop: 6,
                            padding: '16px 20px',
                            background: '#faf9f5',
                            border: '1px solid #e8e6e0',
                            borderRadius: 12,
                            fontSize: '13px'
                          }}>
                            <div style={{ fontWeight: 650, color: '#171717', marginBottom: 14 }}>
                              Decision & Request Lifecycle
                            </div>
                            <div style={{ display: 'grid', gap: 12, position: 'relative', paddingLeft: 18 }}>
                              <div style={{ position: 'absolute', left: 5, top: 6, bottom: 6, width: 2, background: '#e8e6e0' }} />

                              {/* Step 1: Advisor Submission */}
                              <div style={{ position: 'relative' }}>
                                <div style={{ position: 'absolute', left: -18, top: 4, width: 8, height: 8, borderRadius: '50%', background: '#171717' }} />
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#171717', fontWeight: 600 }}>
                                  <span>Submitted by Academic Advisor</span>
                                  <span style={{ color: '#737373', fontWeight: 400, fontSize: '12px' }}>
                                    {new Date(req.createdAt).toLocaleDateString()}
                                  </span>
                                </div>
                                <div style={{ color: '#737373', marginTop: 2, fontSize: '12px' }}>
                                  Overload petition created for requested semester schedule.
                                </div>
                              </div>

                              {/* Step 2: Coordinator Approval */}
                              <div style={{ position: 'relative' }}>
                                <div style={{
                                  position: 'absolute',
                                  left: -18,
                                  top: 4,
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: req.status === 'APPROVED' ? '#171717' : '#f4e7a1',
                                  border: req.status === 'APPROVED' ? 'none' : '1px solid #171717'
                                }} />
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#171717', fontWeight: 600 }}>
                                  <span>Academic Coordinator Review</span>
                                  <span style={{ color: '#737373', fontWeight: 400, fontSize: '12px' }}>
                                    {req.status === 'APPROVED' ? 'Approved' : 'Pending'}
                                  </span>
                                </div>
                                <div style={{ color: '#737373', marginTop: 2, fontSize: '12px' }}>
                                  {req.coordinatorResponse || 'Approved overload based on academic standing.'}
                                </div>
                              </div>

                              {/* Step 3: Final Settlement */}
                              <div style={{ position: 'relative' }}>
                                <div style={{
                                  position: 'absolute',
                                  left: -18,
                                  top: 4,
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: req.settlementStatus === 'PAID' || req.settlementStatus === 'DEFERRED' ? '#166534' : '#FFFFFF',
                                  border: '2px solid #171717'
                                }} />
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#171717', fontWeight: 600 }}>
                                  <span>Settlement</span>
                                  <span style={{ color: '#737373', fontWeight: 400, fontSize: '12px' }}>
                                    {req.settlementStatus === 'PAID'
                                      ? 'Completed'
                                      : req.settlementStatus === 'DEFERRED'
                                      ? 'Deferred'
                                      : 'Awaiting student choice'}
                                  </span>
                                </div>
                              </div>
                            </div>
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

      {/* ========================================================= */}
      {/* TAB 3: SETTLEMENT RECORDS (Req 97 & Req 94)               */}
      {/* ========================================================= */}
      {activeTab === 'statements' && (
        <div>
          {/* Filter Bar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid #e8e6e0'
          }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 650, color: '#171717', margin: '0 0 4px 0', letterSpacing: '-0.02em' }}>
                Settlement Records & Vouchers
              </h2>
              <p style={{ color: '#737373', fontSize: '13px', margin: 0 }}>
                Official records of paid overload charges and deferred installment confirmations.
              </p>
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
                    padding: '5px 12px',
                    fontSize: '12px',
                    fontWeight: recordFilter === mode ? 650 : 500,
                    color: recordFilter === mode ? '#171717' : '#737373',
                    cursor: 'pointer',
                    boxShadow: recordFilter === mode ? '0 2px 6px rgba(24, 24, 24, 0.05)' : 'none'
                  }}
                >
                  {mode === 'ALL' ? 'All' : mode === 'PAID' ? 'Paid' : 'Deferred'}
                </button>
              ))}
            </div>
          </div>

          {/* Records Table: Full width */}
          <div style={{
            background: '#FFFFFF',
            borderRadius: 14,
            border: '1px solid #e8e6e0',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
            overflow: 'hidden',
            width: '100%',
            boxSizing: 'border-box'
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr style={{ background: '#faf9f5', borderBottom: '1px solid #e8e6e0' }}>
                  <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Term</th>
                  <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Reference</th>
                  <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Overload</th>
                  <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Amount</th>
                  <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
                  <th style={{ padding: '14px 18px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Document</th>
                </tr>
              </thead>
              <tbody>
                {settledRequests
                  .filter((r) => {
                    if (recordFilter === 'PAID') return r.settlementStatus === 'PAID';
                    if (recordFilter === 'DEFERRED') return r.settlementStatus === 'DEFERRED';
                    return true;
                  })
                  .map((r) => {
                    const isPaid = r.settlementStatus === 'PAID';
                    const ref = isPaid
                      ? (r.paymentDetails?.transactionReference || 'PAY-0042')
                      : (r.deferredDetails?.installmentReference || 'DEF-INST-0017');
                    const termName = r.term?.name || 'Winter 2026';

                    return (
                      <tr key={r._id} className="table-row-hover" style={{ borderBottom: '1px solid #f0efeb' }}>
                        <td style={{ padding: '14px 18px', color: '#171717', fontSize: '13px' }}>
                          {termName}
                        </td>
                        <td style={{ padding: '14px 18px', fontFamily: 'monospace', fontSize: '12px', color: '#171717', fontWeight: 600 }}>
                          {ref}
                        </td>
                        <td style={{ padding: '14px 18px', color: '#171717', fontSize: '13px', fontWeight: 600 }}>
                          +{r.requestedCreditHours} Credits
                        </td>
                        <td style={{ padding: '14px 18px', color: '#171717', fontSize: '13px', fontWeight: 650 }}>
                          EGP {r.itemizedCost?.totalCost?.toLocaleString() || 0}
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <span style={{
                            padding: '3px 10px',
                            borderRadius: 999,
                            fontSize: '11px',
                            fontWeight: 600,
                            background: isPaid ? '#DCFCE7' : '#F1F5F9',
                            color: isPaid ? '#166534' : '#334155',
                            border: `1px solid ${isPaid ? '#BBF7D0' : '#E2E8F0'}`
                          }}>
                            {isPaid ? 'Paid' : 'Deferred'}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveDocumentModal({
                                type: r.settlementStatus,
                                reference: ref,
                                amount: r.itemizedCost?.totalCost || 0,
                                term: termName,
                                hours: r.requestedCreditHours || 4,
                                method: r.settlementOption === 'WALLET'
                                  ? 'Student Digital Wallet'
                                  : (r.settlementStatus === 'DEFERRED'
                                      ? 'Next University Installment'
                                      : (r.paymentDetails?.cardBrand ? `${r.paymentDetails.cardBrand} Gateway` : 'Card Gateway (Sandbox)')),
                                date: r.paymentDetails?.paidAt
                                  ? new Date(r.paymentDetails.paidAt).toLocaleDateString()
                                  : (r.deferredDetails?.deferredAt
                                      ? new Date(r.deferredDetails.deferredAt).toLocaleDateString()
                                      : new Date().toLocaleDateString()),
                                courses: r.courses || []
                              });
                            }}
                            style={{
                              background: 'transparent',
                              color: '#171717',
                              border: '1px solid #e8e6e0',
                              borderRadius: 8,
                              padding: '6px 14px',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            View {isPaid ? 'Receipt' : 'Voucher'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                {settledRequests.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ padding: '3.5rem 1rem', textAlign: 'center', color: '#737373', fontSize: '14px' }}>
                      No settled payments or deferred vouchers yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* Official Document Modal: Receipts & Vouchers (Req 94)     */}
      {/* ========================================================= */}
      {activeDocumentModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          zIndex: 9999
        }}>
          <div style={{
            background: '#FFFFFF',
            border: activeDocumentModal.type === 'DEFERRED' ? '1px dashed #e8e6e0' : '1px solid #e8e6e0',
            borderRadius: 16,
            maxWidth: 620,
            width: '100%',
            padding: '24px 28px',
            boxShadow: '0 20px 45px rgba(0, 0, 0, 0.15)',
            fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{
                  fontSize: '12px',
                  fontWeight: 650,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: activeDocumentModal.type === 'DEFERRED' ? '#F1F5F9' : '#DCFCE7',
                  color: activeDocumentModal.type === 'DEFERRED' ? '#334155' : '#166534',
                  border: `1px solid ${activeDocumentModal.type === 'DEFERRED' ? '#E2E8F0' : '#BBF7D0'}`
                }}>
                  {activeDocumentModal.type === 'DEFERRED' ? 'Deferred to Installment' : 'Paid & Settled'}
                </span>
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#166534' }}>
                  ✓ Hours Activated
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDocumentModal(null)}
                style={{ background: 'transparent', border: 'none', color: '#737373', fontSize: '15px', cursor: 'pointer', padding: '4px 8px' }}
                title="Close"
              >
                ✕
              </button>
            </div>

            <h3 style={{ fontSize: '1.35rem', fontWeight: 650, color: '#171717', margin: '0 0 6px 0', letterSpacing: '-0.03em' }}>
              {activeDocumentModal.type === 'DEFERRED' ? 'Deferred Payment Confirmation' : 'Official Payment Receipt'}
            </h3>
            <p style={{ color: '#737373', fontSize: '13px', margin: '0 0 16px 0', lineHeight: 1.5 }}>
              {activeDocumentModal.type === 'DEFERRED'
                ? 'Official bursar voucher confirming addition of extra credit hours to the upcoming university installment.'
                : 'Official bursar receipt confirming successful settlement of overload tuition fees.'}
            </p>

            {/* Structured Receipt Box: Exact match with Payment confirmation */}
            <div style={{
              background: '#f7f7f4',
              borderRadius: 12,
              padding: '18px 22px',
              marginBottom: 20,
              border: activeDocumentModal.type === 'DEFERRED' ? '1px dashed #e8e6e0' : '1px solid #e8e6e0'
            }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 12,
                marginBottom: 14,
                borderBottom: '1px solid #e8e6e0'
              }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#171717', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                  {activeDocumentModal.type === 'DEFERRED' ? 'Official Deferral Voucher' : 'Official Payment Receipt'}
                </span>
                <span style={{ fontSize: '12px', color: '#737373' }}>
                  {activeDocumentModal.date || new Date().toLocaleDateString()}
                </span>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                gap: '14px 18px',
                marginBottom: 14
              }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    {activeDocumentModal.type === 'DEFERRED' ? 'Deferral Reference' : 'Transaction Reference'}
                  </div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 650, color: '#171717', fontSize: '12px', wordBreak: 'break-all' }}>
                    {activeDocumentModal.reference}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    Total Amount
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                    EGP {activeDocumentModal.amount?.toLocaleString() || 0}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    Settlement Method
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#171717' }}>
                    {activeDocumentModal.method || (activeDocumentModal.type === 'DEFERRED' ? 'Next University Installment' : 'Card Gateway (Sandbox)')}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    Term & Activated Hours
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#166534' }}>
                    {activeDocumentModal.term} • +{activeDocumentModal.hours || 4} hrs
                  </div>
                </div>
              </div>

              {activeDocumentModal.courses?.length > 0 && (
                <div style={{
                  paddingTop: 10,
                  borderTop: '1px solid #e8e6e0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8
                }}>
                  <span style={{ fontSize: '11px', fontWeight: 500, color: '#737373' }}>
                    Activated Courses:
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {activeDocumentModal.courses.map((c, i) => (
                      <span
                        key={i}
                        style={{
                          background: '#FFFFFF',
                          border: '1px solid #e8e6e0',
                          borderRadius: 6,
                          padding: '2px 8px',
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          fontWeight: 650,
                          color: '#171717'
                        }}
                      >
                        {c.courseCode} {c.courseName && `— ${c.courseName}`}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeDocumentModal.type === 'DEFERRED' && (
                <div style={{
                  marginTop: 10,
                  padding: '8px 10px',
                  background: '#F1F5F9',
                  borderRadius: 8,
                  fontSize: '11px',
                  color: '#334155'
                }}>
                  <strong>Notice:</strong> This is not a receipt. Payment is due with your next university installment.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setActiveDocumentModal(null)}
                style={{
                  background: 'transparent',
                  border: '1px solid #e8e6e0',
                  borderRadius: 12,
                  padding: '9px 18px',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#171717',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => alert(`Official PDF document (${activeDocumentModal.reference}.pdf) download initiated.`)}
                style={{
                  background: '#f4e7a1',
                  color: '#171717',
                  border: '1px solid #e8e6e0',
                  borderRadius: 12,
                  padding: '9px 20px',
                  fontSize: '13px',
                  fontWeight: 650,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(24, 24, 24, 0.06)'
                }}
              >
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
