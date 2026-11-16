import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import { scheduleService } from '../../services/scheduleService';
import Payment from '../../components/extraHours/Payment';
import Table from '../../components/common/Table/Table';
import SlotChangeStatus from '../../components/common/SlotChangeRequests/SlotChangeStatus';
import SlotRequestDetailsModal from '../../components/common/SlotChangeRequests/SlotRequestDetailsModal';
import { useToast } from '../../context/ToastContext';
import '../administrator/adminStudents.css';

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function RequestsPage() {
  const [requests, setRequests] = useState([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeRequestToSettle, setActiveRequestToSettle] = useState(null);

  const [slotRequests, setSlotRequests] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotToWithdraw, setSlotToWithdraw] = useState(null);
  const [selectedDetailRequest, setSelectedDetailRequest] = useState(null);
  const [activeTab, setActiveTab] = useState(() => {
    const p = new URLSearchParams(window.location.search).get('tab');
    return p === 'extra-hours' ? 'extra-hours' : 'slots';
  });
  const { showToast } = useToast?.() || {};

  const fetchSlotRequests = async () => {
    setLoadingSlots(true);
    try {
      const res = await scheduleService.getMySlotRequests();
      setSlotRequests(Array.isArray(res.data) ? res.data : Array.isArray(res) ? res : []);
    } catch (err) {
      console.error('Failed to load slot requests', err);
    } finally {
      setLoadingSlots(false);
    }
  };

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
    fetchSlotRequests();
  }, []);

  const handleConfirmWithdraw = async () => {
    if (!slotToWithdraw?._id) return;
    try {
      await scheduleService.withdrawSlotRequest(slotToWithdraw._id);
      showToast?.('success', 'Slot change request withdrawn.');
      setSlotToWithdraw(null);
      fetchSlotRequests();
    } catch (err) {
      showToast?.('error', err.response?.data?.message || 'Failed to withdraw slot request.');
    }
  };

  const slotRequestColumns = [
    {
      key: 'courseName',
      title: 'Course Name',
      minWidth: 160,
      render: (val, row) => {
        const name = row.courseName || row.courseCode;
        const showSub = row.courseName && row.courseCode && row.courseName !== row.courseCode;
        return (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 650, color: '#171717' }}>{name}</span>
            {showSub && (
              <span style={{ fontSize: '11.5px', color: '#737373', fontWeight: 500 }}>
                {row.courseCode}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'componentType',
      title: 'Component',
      minWidth: 120,
      render: (val) => (
        <span style={{ textTransform: 'capitalize', color: '#171717', fontWeight: 500 }}>
          {val || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      minWidth: 130,
      render: (val) => <SlotChangeStatus status={val} />,
    },
    {
      key: 'createdAt',
      title: 'Date',
      minWidth: 130,
      render: (val, row) => (
        <span style={{ color: '#525252', fontWeight: 500 }}>
          {formatDate(val || row.submittedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: 'Action',
      minWidth: 120,
      align: 'right',
      render: (_, req) =>
        req.status === 'Pending' ? (
          <button
            type="button"
            className="coordinator-advisor__action coordinator-advisor__action--remove"
            onClick={(e) => {
              e.stopPropagation();
              setSlotToWithdraw(req);
            }}
          >
            Withdraw
          </button>
        ) : (
          <span style={{ color: '#a3a3a3' }}>—</span>
        ),
    },
  ];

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
      {/* Tab Switcher */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24, borderBottom: '1px solid #e8e6e0', paddingBottom: 12 }}>
        <button
          type="button"
          onClick={() => setActiveTab('slots')}
          style={{
            padding: '8px 18px',
            borderRadius: 10,
            border: activeTab === 'slots' ? '1px solid #171717' : '1px solid #e8e6e0',
            background: activeTab === 'slots' ? '#171717' : '#ffffff',
            color: activeTab === 'slots' ? '#ffffff' : '#555555',
            fontWeight: 650,
            fontSize: 13,
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          Slot Change Requests {slotRequests.length > 0 ? `(${slotRequests.length})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('extra-hours')}
          style={{
            padding: '8px 18px',
            borderRadius: 10,
            border: activeTab === 'extra-hours' ? '1px solid #171717' : '1px solid #e8e6e0',
            background: activeTab === 'extra-hours' ? '#171717' : '#ffffff',
            color: activeTab === 'extra-hours' ? '#ffffff' : '#555555',
            fontWeight: 650,
            fontSize: 13,
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          Extra Hours Requests {requests.length > 0 ? `(${requests.length})` : ''}
        </button>
      </div>

      {activeTab === 'slots' && (
        <div className="admin-students" style={{ paddingBottom: '2rem' }}>
          <header className="admin-students__heading" style={{ padding: 0 }}>
            <p>Petitions</p>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
              <h2>My Slot Change Requests</h2>
              {slotRequests.length > 0 && (
                <span style={{ color: '#737373', fontSize: '16px', fontWeight: 600 }}>
                  · {slotRequests.length} {slotRequests.length === 1 ? 'Request' : 'Requests'}
                </span>
              )}
            </div>
          </header>

          {loadingSlots ? (
            <div className="admin-students__loading">Loading slot change requests...</div>
          ) : (
            <Table
              columns={slotRequestColumns}
              data={slotRequests}
              keyField="_id"
              className="admin-students__table"
              onRowClick={(row) => setSelectedDetailRequest(row)}
              emptyMessage="No slot change requests found."
            />
          )}
        </div>
      )}

      {activeTab === 'extra-hours' && (
        <div>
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
      )}

      {slotToWithdraw && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 20 }}>
          <div style={{ background: '#fff', padding: 32, borderRadius: 20, width: 400, maxWidth: '100%', boxShadow: '0 24px 70px rgba(0, 0, 0, 0.2)', border: '1px solid #e8e6e0', fontFamily: 'Inter, system-ui, sans-serif' }}>
            <h3 style={{ marginTop: 0, fontSize: 22, fontWeight: 650 }}>Withdraw Request</h3>
            <p style={{ color: '#62615c', fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>
              Are you sure you want to withdraw your request for <strong>{slotToWithdraw.courseCode} ({slotToWithdraw.componentType})</strong>? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button
                type="button"
                onClick={() => setSlotToWithdraw(null)}
                style={{
                  background: '#fff',
                  color: '#393939',
                  border: '1px solid #e1dfd8',
                  borderRadius: 10,
                  padding: '12px 0',
                  flex: 1,
                  fontWeight: 600,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmWithdraw}
                style={{
                  background: '#991B1B',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '12px 0',
                  flex: 1,
                  fontWeight: 650,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                Confirm Withdraw
              </button>
            </div>
          </div>
        </div>
      )}

      <SlotRequestDetailsModal
        isOpen={Boolean(selectedDetailRequest)}
        onClose={() => setSelectedDetailRequest(null)}
        request={selectedDetailRequest}
        onWithdraw={(req) => {
          setSelectedDetailRequest(null);
          setSlotToWithdraw(req);
        }}
      />
    </div>
  );
}
