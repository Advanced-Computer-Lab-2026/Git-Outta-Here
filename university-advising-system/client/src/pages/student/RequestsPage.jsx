import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import Payment from '../../components/extraHours/Payment';

const YELLOW = '#FFCB05';
const BORDER = '#111827';
const FONT = "'Kantumruy Pro', system-ui, sans-serif";

export default function RequestsPage() {
  const [requests, setRequests] = useState([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeRequestToSettle, setActiveRequestToSettle] = useState(null);

  const fetchRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await extraHoursService.getMyRequests();
      setRequests(res.data?.requests || []);
      setWalletBalance(res.data?.walletBalance || 0);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const getStatusBadge = (req) => {
    if (req.settlementStatus === 'PAID') {
      return (
        <span style={{ background: '#DCFCE7', color: '#166534', padding: '4px 10px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600 }}>
          ✓ Settled (Paid)
        </span>
      );
    }
    if (req.settlementStatus === 'DEFERRED') {
      return (
        <span style={{ background: '#DBEAFE', color: '#1E40AF', padding: '4px 10px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600 }}>
          🏛️ Deferred to Installment
        </span>
      );
    }
    if (req.status === 'APPROVED') {
      return (
        <span style={{ background: '#FEF3C7', color: '#92400E', padding: '4px 10px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600 }}>
          ⏳ Awaiting Payment Choice
        </span>
      );
    }
    if (req.status === 'PENDING') {
      return (
        <span style={{ background: '#F3F4F6', color: '#4B5563', padding: '4px 10px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600 }}>
          ⏳ Under Advisor/Coordinator Review
        </span>
      );
    }
    if (req.status === 'REJECTED') {
      return (
        <span style={{ background: '#FEE2E2', color: '#991B1B', padding: '4px 10px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600 }}>
          ✕ Rejected
        </span>
      );
    }
    return (
      <span style={{ background: '#F3F4F6', color: '#4B5563', padding: '4px 10px', borderRadius: 20, fontSize: '0.8rem' }}>
        {req.status}
      </span>
    );
  };

  if (activeRequestToSettle) {
    return (
      <div style={{ padding: '1rem', fontFamily: FONT }}>
        <Payment
          request={activeRequestToSettle}
          walletBalance={walletBalance}
          onBack={() => {
            setActiveRequestToSettle(null);
            fetchRequests();
          }}
          onSettlementComplete={() => {
            fetchRequests();
          }}
        />
      </div>
    );
  }

  return (
    <div style={{ padding: '1.5rem', maxWidth: 1000, margin: '0 auto', fontFamily: FONT }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ margin: '0 0 4px 0', color: '#111827', fontSize: '1.5rem' }}>
            My Extra Credit Hours & Petitions
          </h2>
          <p style={{ margin: 0, color: '#6B7280', fontSize: '0.9rem' }}>
            Track and settle advisor requests for overload and repeated credit hours (Req. 90 & 91).
          </p>
        </div>
        <div style={{
          background: '#F9FAFB',
          border: `1px solid #E5E7EB`,
          borderRadius: 12,
          padding: '8px 16px',
          textAlign: 'right'
        }}>
          <span style={{ fontSize: '0.8rem', color: '#6B7280', display: 'block' }}>Wallet Balance</span>
          <strong style={{ color: '#111827', fontSize: '1.1rem' }}>EGP {walletBalance.toLocaleString()}</strong>
        </div>
      </div>

      {error && (
        <div style={{
          background: '#FEE2E2',
          border: '1px solid #EF4444',
          color: '#991B1B',
          padding: '12px 16px',
          borderRadius: 8,
          marginBottom: '1.5rem'
        }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#6B7280' }}>
          Loading your advising requests...
        </div>
      ) : requests.length === 0 ? (
        <div style={{
          background: '#FFFFFF',
          border: `1px solid #E5E7EB`,
          borderRadius: 16,
          padding: '3rem',
          textAlign: 'center',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📋</div>
          <h3 style={{ margin: '0 0 0.5rem 0', color: '#374151' }}>No Extra Hours Requests Yet</h3>
          <p style={{ margin: 0, color: '#6B7280', fontSize: '0.9rem' }}>
            When your academic advisor requests extra credit hours for your schedule, they will appear here for review and settlement.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {requests.map((req) => {
            const isApprovedAwaitingChoice = req.status === 'APPROVED' && req.settlementStatus !== 'PAID' && req.settlementStatus !== 'DEFERRED';

            return (
              <div
                key={req._id}
                style={{
                  background: '#FFFFFF',
                  border: `2px solid ${isApprovedAwaitingChoice ? '#F59E0B' : '#E5E7EB'}`,
                  borderRadius: 14,
                  padding: '1.5rem',
                  boxShadow: isApprovedAwaitingChoice ? '3px 3px 0px #000000' : '0 1px 3px rgba(0,0,0,0.05)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <span style={{ fontSize: '0.85rem', color: '#6B7280', fontWeight: 500 }}>
                      Term: {req.term?.name || 'Current Term'}
                    </span>
                    <h3 style={{ margin: '4px 0 0 0', color: '#111827', fontSize: '1.15rem' }}>
                      Request for +{req.requestedCreditHours} Extra Credit Hours
                    </h3>
                  </div>
                  <div>{getStatusBadge(req)}</div>
                </div>

                {/* Course List & Itemized Subtotals */}
                <div style={{ background: '#F9FAFB', borderRadius: 8, padding: '0.75rem 1rem' }}>
                  <span style={{ fontSize: '0.8rem', color: '#6B7280', textTransform: 'uppercase', fontWeight: 600 }}>
                    Requested Courses
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: 4 }}>
                    {req.courses?.map((c, i) => (
                      <span
                        key={i}
                        style={{
                          background: '#FFFFFF',
                          border: '1px solid #D1D5DB',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: '0.85rem',
                          color: '#374151'
                        }}
                      >
                        <strong>{c.courseCode}</strong> ({c.creditHours} hrs) {c.isRepeated ? '• Repeated' : '• New'}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Footer with Cost and Action Button */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #F3F4F6', paddingTop: '0.75rem' }}>
                  <div>
                    <span style={{ fontSize: '0.85rem', color: '#6B7280' }}>Total Cost: </span>
                    <strong style={{ fontSize: '1.1rem', color: '#111827' }}>
                      EGP {req.itemizedCost?.totalCost?.toLocaleString() || 0}
                    </strong>
                  </div>

                  {isApprovedAwaitingChoice && (
                    <button
                      onClick={() => setActiveRequestToSettle(req)}
                      style={{
                        background: YELLOW,
                        border: `2px solid ${BORDER}`,
                        borderRadius: 50,
                        padding: '8px 22px',
                        fontFamily: FONT,
                        fontWeight: 600,
                        fontSize: '0.9rem',
                        cursor: 'pointer',
                        boxShadow: '2px 2px 0px #000000'
                      }}
                    >
                      Choose Settlement Option (Req. 90 & 91) →
                    </button>
                  )}

                  {req.settlementStatus === 'PAID' && (
                    <span style={{ color: '#059669', fontSize: '0.85rem', fontWeight: 600 }}>
                      Paid via {req.settlementOption === 'WALLET' ? 'Wallet' : 'Payment Gateway'}
                    </span>
                  )}

                  {req.settlementStatus === 'DEFERRED' && (
                    <span style={{ color: '#1E40AF', fontSize: '0.85rem', fontWeight: 600 }}>
                      Deferred to Next Tuition Installment
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
