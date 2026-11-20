import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import { scheduleService } from '../../services/scheduleService';
import Payment from '../../components/extraHours/Payment';
import Table from '../../components/common/Table/Table';
import SlotChangeStatus from '../../components/common/SlotChangeRequests/SlotChangeStatus';
import SlotRequestDetailsModal from '../../components/common/SlotChangeRequests/SlotRequestDetailsModal';
import { useToast } from '../../context/ToastContext';
import '../administrator/adminStudents.css';

import './RequestsPage.css';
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
          <div className="student-requests-page__div-1">
            <span className="student-requests-page__span-1">{name}</span>
            {showSub && (
              <span className="student-requests-page__span-2">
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
        <span className="student-requests-page__span-3">
          {val || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      minWidth: 130,
      render: (val) => <SlotChangeStatus status={val}/>,
    },
    {
      key: 'createdAt',
      title: 'Date',
      minWidth: 130,
      render: (val, row) => (
        <span className="student-requests-page__span-4">
          {formatDate(val || row.submittedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: 'Action',
      minWidth: 120,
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
          <span className="student-requests-page__span-5">—</span>
        ),
    },
  ];

  const getStatusBadge = (req) => {
    if (req.settlementStatus === 'Paid') {
      return (
        <span className="student-requests-page__span-6">
          Paid
        </span>
      );
    }
    if (req.settlementStatus === 'Deferred to Next Installment') {
      return (
        <span className="student-requests-page__span-7">
          Deferred to Installment
        </span>
      );
    }
    if (req.status === 'APPROVED') {
      return (
        <span className="student-requests-page__span-8">
          Awaiting Payment
        </span>
      );
    }
    if (req.status === 'PENDING') {
      return (
        <span className="student-requests-page__span-9">
          Under Review
        </span>
      );
    }
    if (req.status === 'REJECTED') {
      return (
        <span className="student-requests-page__span-10">
          Rejected
        </span>
      );
    }
    return (
      <span className="student-requests-page__span-11">{req.status}</span>
    );
  };

  if (activeRequestToSettle) {
    return (
      <div className="student-requests-page__div-2">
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
    <div className="student-requests-page__div-3">
      {/* Tab Switcher */}
      <div className="student-requests-page__div-4">
        <button
          type="button"
          onClick={() => setActiveTab('slots')}
          className="student-requests-page__button-1" style={{ '--border': activeTab === 'slots' ? '1px solid #171717' : '1px solid #e8e6e0', '--background': activeTab === 'slots' ? '#171717' : '#ffffff', '--color': activeTab === 'slots' ? '#ffffff' : '#555555' }}
        >
          Slot Change Requests {slotRequests.length > 0 ? `(${slotRequests.length})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('extra-hours')}
          className="student-requests-page__button-1" style={{ '--border': activeTab === 'extra-hours' ? '1px solid #171717' : '1px solid #e8e6e0', '--background': activeTab === 'extra-hours' ? '#171717' : '#ffffff', '--color': activeTab === 'extra-hours' ? '#ffffff' : '#555555' }}
        >
          Extra Hours Requests {requests.length > 0 ? `(${requests.length})` : ''}
        </button>
      </div>

      {activeTab === 'slots' && (
        <div className="admin-students student-requests-page__div-5">
          <header className="admin-students__heading student-requests-page__header-1">
            <p>Petitions</p>
            <div className="student-requests-page__div-6">
              <h2>My Slot Change Requests</h2>
              {slotRequests.length > 0 && (
                <span className="student-requests-page__span-12">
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
          <div className="student-requests-page__div-7">
            <div>
              <h1 className="student-requests-page__h1-1">
                Extra Hours Requests
              </h1>
            </div>
            <div className="student-requests-page__div-8">
              Wallet Balance: <strong className="student-requests-page__strong-1">EGP {walletBalance.toLocaleString()}</strong>
            </div>
          </div>

          {error && (
            <div className="student-requests-page__div-9">
              {error}
            </div>
          )}

          {loading ? (
            <div className="student-requests-page__div-10">
              Loading requests...
            </div>
          ) : requests.length === 0 ? (
            <div className="student-requests-page__div-11">
              <p className="student-requests-page__p-1">No extra hours requests found.</p>
            </div>
          ) : (
            <div className="student-requests-page__div-12">
              {requests.map((req) => {
                const isApprovedAwaitingChoice = req.status === 'APPROVED' && req.settlementStatus !== 'Paid' && req.settlementStatus !== 'Deferred to Next Installment';

                return (
                  <div
                    key={req._id}
                    className="student-requests-page__div-13"
                  >
                    {/* Request Header */}
                    <div className="student-requests-page__div-14">
                      <div className="student-requests-page__div-15">
                        <span className="student-requests-page__span-13">
                          +{req.requestedCreditHours} Credit Hours
                        </span>
                        <span className="student-requests-page__span-14">•</span>
                        <span className="student-requests-page__span-15">
                          {req.term?.name || 'Winter 2026'}
                        </span>
                      </div>
                      <div>{getStatusBadge(req)}</div>
                    </div>

                    {/* Course List */}
                    <div className="student-requests-page__div-16">
                      {req.courses?.map((c, i) => (
                        <div
                          key={i}
                          className="student-requests-page__div-17"
                        >
                          <span className="student-requests-page__span-16">
                            <strong className="student-requests-page__strong-2">{c.courseCode}</strong> {c.courseName && `— ${c.courseName}`}
                          </span>
                          <span className="student-requests-page__span-17">
                            {c.creditHours} hrs · {c.isRepeated ? 'Repeated (EGP 1,000/hr)' : 'Standard (EGP 800/hr)'}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Footer with Total and Settle Action */}
                    <div className="student-requests-page__div-18">
                      <div className="student-requests-page__div-19">
                        <span className="student-requests-page__span-18">Total: </span>
                        <strong className="student-requests-page__strong-1">
                          EGP {req.itemizedCost?.totalCost?.toLocaleString() || 0}
                        </strong>
                      </div>

                      {isApprovedAwaitingChoice && (
                        <button
                          onClick={() => setActiveRequestToSettle(req)}
                          className="student-requests-page__button-2"
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#e5ce63'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = '#f4e7a1'; }}
                        >
                          Settle Request
                        </button>
                      )}

                      {req.settlementStatus === 'Paid' && (
                        <span className="student-requests-page__span-19">
                          Paid via {req.settlementOption === 'WALLET' ? 'Wallet' : 'Card'}
                        </span>
                      )}

                      {req.settlementStatus === 'Deferred to Next Installment' && (
                        <span className="student-requests-page__span-20">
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
        <div className="student-requests-page__div-20">
          <div className="student-requests-page__div-21">
            <h3 className="student-requests-page__h3-1">Withdraw Request</h3>
            <p className="student-requests-page__p-2">
              Are you sure you want to withdraw your request for <strong>{slotToWithdraw.courseCode} ({slotToWithdraw.componentType})</strong>? This action cannot be undone.
            </p>
            <div className="student-requests-page__div-22">
              <button
                type="button"
                onClick={() => setSlotToWithdraw(null)}
                className="student-requests-page__button-3"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmWithdraw}
                className="student-requests-page__button-4"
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
