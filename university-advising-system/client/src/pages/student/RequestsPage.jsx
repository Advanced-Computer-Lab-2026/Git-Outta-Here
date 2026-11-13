import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import Payment from '../../components/extraHours/Payment';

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
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '3px 10px', borderRadius: 999, background: '#F0FDF4', color: '#166534', border: '1px solid #DCFCE7' }}>
          Paid
        </span>
      );
    }
    if (req.settlementStatus === 'DEFERRED') {
      return (
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '3px 10px', borderRadius: 999, background: '#F8FAFC', color: '#334155', border: '1px solid #E2E8F0' }}>
          Deferred to Installment
        </span>
      );
    }
    if (req.status === 'APPROVED') {
      return (
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '3px 10px', borderRadius: 999, background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A' }}>
          Awaiting Payment
        </span>
      );
    }
    if (req.status === 'PENDING') {
      return (
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '3px 10px', borderRadius: 999, background: '#F3F4F6', color: '#4B5563', border: '1px solid #E5E7EB' }}>
          Under Review
        </span>
      );
    }
    if (req.status === 'REJECTED') {
      return (
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '3px 10px', borderRadius: 999, background: '#FEE2E2', color: '#991B1B', border: '1px solid #FECACA' }}>
          Rejected
        </span>
      );
    }
    return (
      <span style={{ fontSize: '12px', color: '#737373' }}>{req.status}</span>
    );
  };

  if (activeRequestToSettle) {
    return (
      <div style={{ maxWidth: 760, margin: '2rem auto', padding: '0 1rem' }}>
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
    <div style={{ maxWidth: 840, margin: '2rem auto', padding: '0 1rem', fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}>
      {/* Minimal Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingBottom: '1.25rem',
        marginBottom: '1.75rem',
        borderBottom: '1px solid #e8e6e0'
      }}>
        <div>
          <h1 style={{ fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 650, color: '#171717', margin: 0, letterSpacing: '-0.04em', lineHeight: 1.15 }}>
            Extra Hours Requests
          </h1>
        </div>
        <div style={{
          fontSize: '13px',
          color: '#737373',
          background: '#ffffff',
          border: '1px solid #e8e6e0',
          borderRadius: 12,
          padding: '8px 16px',
          boxShadow: '0 3px 8px rgba(24, 24, 24, 0.045)'
        }}>
          Wallet Balance: <strong style={{ color: '#171717', fontWeight: 650 }}>EGP {walletBalance.toLocaleString()}</strong>
        </div>
      </div>

      {error && (
        <div style={{
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          color: '#991B1B',
          padding: '0.75rem 1rem',
          borderRadius: 10,
          marginBottom: '1.5rem',
          fontSize: '0.875rem'
        }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#737373', fontSize: '0.9rem' }}>
          Loading requests...
        </div>
      ) : requests.length === 0 ? (
        <div style={{
          background: '#FFFFFF',
          border: '1px solid #e8e6e0',
          borderRadius: 16,
          boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
          padding: '3rem 2rem',
          textAlign: 'center',
          color: '#737373'
        }}>
          <p style={{ margin: 0, fontSize: '0.9rem' }}>No extra hours requests found.</p>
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
                  border: '1px solid #e8e6e0',
                  borderRadius: 16,
                  boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
                  padding: '1.25rem 1.5rem',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                }}
              >
                {/* Request Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: '1rem', fontWeight: 650, color: '#171717', letterSpacing: '-0.02em' }}>
                      +{req.requestedCreditHours} Credit Hours
                    </span>
                    <span style={{ color: '#d1cfc7', fontSize: '0.85rem' }}>•</span>
                    <span style={{ fontSize: '0.85rem', color: '#737373', fontWeight: 500 }}>
                      {req.term?.name || 'Winter 2026'}
                    </span>
                  </div>
                  <div>{getStatusBadge(req)}</div>
                </div>

                {/* Course List */}
                <div style={{ borderTop: '1px solid #f0efeb', borderBottom: '1px solid #f0efeb', padding: '0.75rem 0', marginBottom: '1rem' }}>
                  {req.courses?.map((c, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.875rem',
                        padding: '4px 0'
                      }}
                    >
                      <span style={{ color: '#171717' }}>
                        <strong style={{ fontWeight: 600 }}>{c.courseCode}</strong> {c.courseName && `— ${c.courseName}`}
                      </span>
                      <span style={{ color: '#737373', fontSize: '0.8rem' }}>
                        {c.creditHours} hrs · {c.isRepeated ? 'Repeated (EGP 1,000/hr)' : 'Standard (EGP 800/hr)'}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Footer with Total and Settle Action */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.9rem' }}>
                    <span style={{ color: '#737373' }}>Total: </span>
                    <strong style={{ color: '#171717', fontWeight: 650 }}>
                      EGP {req.itemizedCost?.totalCost?.toLocaleString() || 0}
                    </strong>
                  </div>

                  {isApprovedAwaitingChoice && (
                    <button
                      onClick={() => setActiveRequestToSettle(req)}
                      style={{
                        background: '#f4e7a1',
                        color: '#171717',
                        border: '1px solid #e8e6e0',
                        borderRadius: 12,
                        padding: '8px 20px',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        boxShadow: '0 3px 8px rgba(24, 24, 24, 0.06)',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#e5ce63'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = '#f4e7a1'; }}
                    >
                      Settle Request
                    </button>
                  )}

                  {req.settlementStatus === 'PAID' && (
                    <span style={{ fontSize: '0.85rem', color: '#166534', fontWeight: 500 }}>
                      Paid via {req.settlementOption === 'WALLET' ? 'Wallet' : 'Card'}
                    </span>
                  )}

                  {req.settlementStatus === 'DEFERRED' && (
                    <span style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
                      Added to next installment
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
