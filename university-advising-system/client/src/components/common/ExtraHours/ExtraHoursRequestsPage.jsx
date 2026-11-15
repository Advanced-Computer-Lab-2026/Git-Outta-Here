import React, { useEffect, useState, useRef } from 'react';
import ExtraHoursDecisionHistory from '../../extraHours/ExtraHoursDecisionHistory';
import './extraHours.css';

export default function ExtraHoursRequestsPage({ service, showAdvisorFilter = true }) {
  const [requests, setRequests] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedHistoryRequest, setSelectedHistoryRequest] = useState(null);

  // Search & Filter states (applied)
  const [searchStudentId, setSearchStudentId] = useState('');
  const [selectedAdvisor, setSelectedAdvisor] = useState('');
  const [selectedDecisions, setSelectedDecisions] = useState([]);
  const [selectedSettlementOptions, setSelectedSettlementOptions] = useState([]);
  const [selectedSettlementStatuses, setSelectedSettlementStatuses] = useState([]);

  // Modal temporary filter states (multi-select arrays)
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalDecisions, setModalDecisions] = useState([]);
  const [modalSettlementOptions, setModalSettlementOptions] = useState([]);
  const [modalSettlementStatuses, setModalSettlementStatuses] = useState([]);

  // Workspace View Mode: 'LIST' vs 'REVIEW'
  const [viewMode, setViewMode] = useState('LIST'); // 'LIST' | 'REVIEW'
  const [activeReviewRequest, setActiveReviewRequest] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROVED');
  const [responseNote, setResponseNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Alert & Confirmation Dialog State
  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });

  const showAlert = (title, message) => {
    setDialogState({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  };

  const showConfirm = (title, message, onConfirm) => {
    setDialogState({ isOpen: true, title, message, type: 'confirm', onConfirm });
  };

  // Fetch advisors list
  useEffect(() => {
    async function fetchAdvisorsList() {
      try {
        if (typeof service.getAdvisors === 'function') {
          const advs = await service.getAdvisors();
          setAdvisors(Array.isArray(advs) ? advs : (advs?.data || []));
        }
      } catch (err) {
        console.error('Failed to load advisors list', err);
      }
    }
    if (showAdvisorFilter) {
      fetchAdvisorsList();
    }
  }, [service, showAdvisorFilter]);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (searchStudentId.trim()) params.studentId = searchStudentId.trim();
      if (selectedAdvisor) params.advisorId = selectedAdvisor;

      const res = await service.getExtraHoursRequests(params);
      let dataList = Array.isArray(res) ? res : (res?.data || []);

      const hasAnyFilter = selectedDecisions.length > 0 || selectedSettlementOptions.length > 0 || selectedSettlementStatuses.length > 0;
      if (hasAnyFilter) {
        dataList = dataList.filter(req => {
          const matchDecision = selectedDecisions.length > 0 && selectedDecisions.includes(req.status);
          const matchOption = selectedSettlementOptions.length > 0 && selectedSettlementOptions.includes(req.settlementOption);
          const matchStatus = selectedSettlementStatuses.length > 0 && selectedSettlementStatuses.includes(req.settlementStatus);

          return matchDecision || matchOption || matchStatus;
        });
      }

      dataList.sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

      setRequests(dataList);
    } catch (err) {
      setError(err.message || 'Failed to fetch extra-hours requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [selectedAdvisor, selectedDecisions, selectedSettlementOptions, selectedSettlementStatuses]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchRequests();
  };

  const handleOpenFilterModal = () => {
    setModalDecisions([...selectedDecisions]);
    setModalSettlementOptions([...selectedSettlementOptions]);
    setModalSettlementStatuses([...selectedSettlementStatuses]);
    setIsFilterModalOpen(true);
  };

  const handleSaveModalFilters = () => {
    setSelectedDecisions(modalDecisions);
    setSelectedSettlementOptions(modalSettlementOptions);
    setSelectedSettlementStatuses(modalSettlementStatuses);
    setIsFilterModalOpen(false);
  };

  const toggleMultiSelect = (list, setList, item) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleOpenReviewPage = (req) => {
    setActiveReviewRequest(req);
    setDecisionAction(req.status === 'REJECTED' ? 'REJECTED' : 'APPROVED');
    setResponseNote(req.coordinatorResponse || '');
    setViewMode('REVIEW');
  };

  const executeUpdateDecision = async () => {
    if (!activeReviewRequest) return;
    try {
      setActionLoading(true);
      await service.updateExtraHoursRequest(activeReviewRequest._id, {
        status: decisionAction,
        coordinatorResponse: responseNote
      });
      setViewMode('LIST');
      setActiveReviewRequest(null);
      fetchRequests();
    } catch (err) {
      showAlert('Error', err.message || 'Failed to update request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateDecisionSubmit = (e) => {
    e.preventDefault();
    if (!activeReviewRequest) return;
    showConfirm(
      `${decisionAction === 'APPROVED' ? 'Approve' : 'Reject'} Request`,
      `Are you sure you want to ${decisionAction.toLowerCase()} this extra hours petition?`,
      executeUpdateDecision
    );
  };

  const activeFiltersCount = selectedDecisions.length + selectedSettlementOptions.length + selectedSettlementStatuses.length;

  // ==========================================
  // REVIEW PAGE VIEW MODE
  // ==========================================
  if (viewMode === 'REVIEW' && activeReviewRequest) {
    return (
      <div className="extra-hours-container" style={{ gap: '16px' }}>
        <div className="extra-hours-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '0' }}>
          <div>
            <h2 style={{ fontSize: '18px', margin: '0 0 2px 0' }}>Review Extra Credit Hours Petition</h2>
            <p style={{ fontSize: '12px', margin: 0 }}>Request ID: {activeReviewRequest._id}</p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setViewMode('LIST')}
          >
            ← Back to Requests List
          </button>
        </div>

        <form onSubmit={handleUpdateDecisionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="review-meta-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', background: '#fff', padding: '16px', borderRadius: '8px', border: '1px solid var(--admin-border)' }}>
            <div className="review-meta-item">
              <span className="review-meta-label">Student Name</span>
              <span className="review-meta-value"><strong>{activeReviewRequest.student?.user?.fullName || 'N/A'}</strong></span>
            </div>
            <div className="review-meta-item">
              <span className="review-meta-label">Student ID</span>
              <span className="review-meta-value"><strong>{activeReviewRequest.student?.studentId || 'N/A'}</strong></span>
            </div>
            <div className="review-meta-item">
              <span className="review-meta-label">Requesting Advisor</span>
              <span className="review-meta-value"><strong>{activeReviewRequest.advisor?.user?.fullName || 'N/A'}</strong></span>
            </div>
            <div className="review-meta-item">
              <span className="review-meta-label">Requested Hours</span>
              <span className="review-meta-value highlight-hours"><strong>{activeReviewRequest.requestedCreditHours} Hours</strong></span>
            </div>
          </div>

          <div style={{ background: '#fff', padding: '16px', borderRadius: '8px', border: '1px solid var(--admin-border)' }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '14px', color: 'var(--admin-ink)' }}>Itemized Course Pricing Breakdown</h4>
            <div className="review-courses-table-wrapper">
              <table className="review-courses-table" style={{ fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Course Code</th>
                    <th>Credits</th>
                    <th>Rate / Hr</th>
                    <th className="text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {activeReviewRequest.itemizedCost?.subtotals?.map((sub, idx) => (
                    <tr key={idx}>
                      <td><strong>{sub.courseCode}</strong></td>
                      <td>{sub.creditHours} hrs</td>
                      <td>EGP {sub.pricePerHour}</td>
                      <td className="text-right"><strong>EGP {sub.subtotal}</strong></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan="3" className="text-right"><strong>Total Cost:</strong></td>
                    <td className="text-right total-cost-val"><strong>EGP {activeReviewRequest.itemizedCost?.totalCost}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div style={{ background: 'var(--admin-surface-tint, #f8f9fa)', padding: '16px', borderRadius: '8px', border: '1px solid var(--admin-border)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h4 style={{ margin: 0, fontSize: '14px', color: 'var(--admin-ink)' }}>Coordinator Decision & Feedback</h4>
            <div style={{ display: 'flex', gap: '24px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer', fontWeight: '500' }}>
                <input
                  type="radio"
                  name="decisionAction"
                  value="APPROVED"
                  checked={decisionAction === 'APPROVED'}
                  onChange={(e) => setDecisionAction(e.target.value)}
                />
                Approve Petition
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer', fontWeight: '500' }}>
                <input
                  type="radio"
                  name="decisionAction"
                  value="REJECTED"
                  checked={decisionAction === 'REJECTED'}
                  onChange={(e) => setDecisionAction(e.target.value)}
                />
                Reject Petition
              </label>
            </div>

            <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: 0 }}>
              <label className="review-meta-label" style={{ fontSize: '12px' }}>Coordinator Feedback / Response Note</label>
              <textarea
                rows="4"
                placeholder="Provide feedback, approval notes, or rejection reasoning..."
                value={responseNote}
                onChange={(e) => setResponseNote(e.target.value)}
                style={{ padding: '10px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '13px', background: '#fff' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setViewMode('LIST')}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={actionLoading}
            >
              {actionLoading ? 'Saving Decision...' : 'Submit Decision'}
            </button>
          </div>
        </form>

        {dialogState.isOpen && (
          <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
            <div className="admin-modal-card" style={{ width: '380px', padding: '20px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
              <h3 style={{ margin: '8px 0 6px 0', fontSize: '16px' }}>{dialogState.title}</h3>
              <p style={{ color: 'var(--admin-body)', fontSize: '13px', marginBottom: '16px' }}>{dialogState.message}</p>
              <div className="admin-modal-actions" style={{ justifyContent: 'center', gap: '8px' }}>
                {dialogState.type === 'confirm' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setDialogState({ ...dialogState, isOpen: false })}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    const cb = dialogState.onConfirm;
                    setDialogState({ ...dialogState, isOpen: false });
                    if (cb) cb();
                  }}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // LIST VIEW MODE
  // ==========================================
  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Manage Extra Credit Hours Requests</h2>
          <p>Review student petitions for extra credit hours. Click any row or click Review to inspect and process.</p>
        </div>
      </div>

      {/* Search & Main Filter Toolbar */}
      <form onSubmit={handleSearchSubmit} className="extra-hours-toolbar">
        <div className="search-input-group">
          <input
            type="text"
            placeholder="Search by Student ID (e.g. 64-10001)..."
            value={searchStudentId}
            onChange={(e) => setSearchStudentId(e.target.value)}
          />
          <button type="submit" className="btn-secondary">Search</button>
        </div>

        <div className="filter-group">
          {showAdvisorFilter && (
            <select value={selectedAdvisor} onChange={(e) => setSelectedAdvisor(e.target.value)}>
              <option value="">All Advisors</option>
              {advisors.map((adv) => (
                <option key={adv._id} value={adv._id}>
                  {adv.user?.fullName || adv.email || 'Advisor'}
                </option>
              ))}
            </select>
          )}

          <button type="button" className="btn-secondary all-filters-btn" onClick={handleOpenFilterModal}>
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

      {/* Active Filter Chips Bar */}
      {(searchStudentId || selectedAdvisor || selectedDecisions.length > 0 || selectedSettlementOptions.length > 0 || selectedSettlementStatuses.length > 0) && (
        <div className="active-filters-bar">
          <span className="active-filters-label">Active Filters:</span>
          {searchStudentId && (
            <span className="filter-chip">
              Student ID: {searchStudentId}
              <button type="button" onClick={() => { setSearchStudentId(''); fetchRequests(); }}>×</button>
            </span>
          )}
          {selectedAdvisor && (
            <span className="filter-chip">
              Advisor Selected
              <button type="button" onClick={() => setSelectedAdvisor('')}>×</button>
            </span>
          )}
          {selectedDecisions.map((dec) => (
            <span key={dec} className="filter-chip">
              Decision: {dec}
              <button type="button" onClick={() => setSelectedDecisions(selectedDecisions.filter(d => d !== dec))}>×</button>
            </span>
          ))}
          {selectedSettlementOptions.map((opt) => (
            <span key={opt} className="filter-chip">
              Option: {opt}
              <button type="button" onClick={() => setSelectedSettlementOptions(selectedSettlementOptions.filter(o => o !== opt))}>×</button>
            </span>
          ))}
          {selectedSettlementStatuses.map((stat) => (
            <span key={stat} className="filter-chip">
              Status: {stat}
              <button type="button" onClick={() => setSelectedSettlementStatuses(selectedSettlementStatuses.filter(s => s !== stat))}>×</button>
            </span>
          ))}
          <button
            type="button"
            className="clear-all-filters"
            onClick={() => {
              setSearchStudentId('');
              setSelectedAdvisor('');
              setSelectedDecisions([]);
              setSelectedSettlementOptions([]);
              setSelectedSettlementStatuses([]);
            }}
          >
            Clear All
          </button>
        </div>
      )}

      {error && <div className="admin-alert-error">{error}</div>}

      {/* Requests Table */}
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Advisor</th>
              <th>Requested Hours</th>
              <th>Itemized Cost</th>
              <th>Decision</th>
              <th>Settlement</th>
              <th className="text-right" style={{ width: '100px' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" className="text-center">Loading requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="7" className="text-center">No extra-hours requests found.</td></tr>
            ) : (
              requests.map((req) => (
                <tr
                  key={req._id}
                  className="clickable-row"
                  onClick={() => handleOpenReviewPage(req)}
                  title="Click to review or update decision"
                >
                  <td>
                    <strong>{req.student?.user?.fullName || 'N/A'}</strong>
                    <span className="sub-text">{req.student?.studentId}</span>
                    <span className="click-review-hint">Click to Review Petition</span>
                  </td>
                  <td>{req.advisor?.user?.fullName || 'N/A'}</td>
                  <td>
                    <span className="badge-hours">{req.requestedCreditHours} hrs</span>
                  </td>
                  <td>
                    <div className="cost-breakdown">
                      <strong>EGP {req.itemizedCost?.totalCost}</strong>
                      <span className="sub-text">({req.itemizedCost?.subtotals?.length || 0} course items)</span>
                    </div>
                  </td>
                  <td>
                    <span className={`status-badge status-${req.status?.toLowerCase()}`}>
                      {req.status}
                    </span>
                  </td>
                  <td>
                    <span className={`settlement-badge status-${req.settlementStatus?.toLowerCase()}`}>
                      {req.settlementStatus}
                    </span>
                    <span className="sub-text">Option: {req.settlementOption}</span>
                  </td>
                  <td className="text-right" style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedHistoryRequest(req);
                        }}
                        style={{
                          background: '#FFFFFF',
                          color: '#334155',
                          border: '1px solid #CBD5E1',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        History
                      </button>
                      <button
                        type="button"
                        className="btn-primary-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenReviewPage(req);
                        }}
                      >
                        Review
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* All Filters Modal */}
      {isFilterModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsFilterModalOpen(false)}>
          <div className="admin-modal-card filter-popup-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <h3>Filter Extra-Hours Requests</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
            </div>

            <div className="filter-checklist-container">
              <div className="filter-section-block">
                <span className="filter-section-heading">Coordinator Decision (Shows any selected match)</span>
                <div className="filter-checkbox-list">
                  {['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'].map((dec) => (
                    <label key={dec} className="filter-checkbox-item">
                      <input
                        type="checkbox"
                        checked={modalDecisions.includes(dec)}
                        onChange={() => toggleMultiSelect(modalDecisions, setModalDecisions, dec)}
                      />
                      <span>{dec}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="filter-section-block">
                <span className="filter-section-heading">Settlement Option</span>
                <div className="filter-checkbox-list">
                  {['WALLET', 'INSTALLMENT', 'PENDING'].map((opt) => (
                    <label key={opt} className="filter-checkbox-item">
                      <input
                        type="checkbox"
                        checked={modalSettlementOptions.includes(opt)}
                        onChange={() => toggleMultiSelect(modalSettlementOptions, setModalSettlementOptions, opt)}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="filter-section-block">
                <span className="filter-section-heading">Settlement Status</span>
                <div className="filter-checkbox-list">
                  {['UNSETTLED', 'PAID', 'DEFERRED'].map((status) => (
                    <label key={status} className="filter-checkbox-item">
                      <input
                        type="checkbox"
                        checked={modalSettlementStatuses.includes(status)}
                        onChange={() => toggleMultiSelect(modalSettlementStatuses, setModalSettlementStatuses, status)}
                      />
                      <span>{status}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setModalDecisions([]);
                  setModalSettlementOptions([]);
                  setModalSettlementStatuses([]);
                }}
              >
                Clear All
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleSaveModalFilters}
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {dialogState.isOpen && (
        <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
          <div className="admin-modal-card" style={{ width: '380px', padding: '20px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '8px 0 6px 0', fontSize: '16px' }}>{dialogState.title}</h3>
            <p style={{ color: 'var(--admin-body)', fontSize: '13px', marginBottom: '16px' }}>{dialogState.message}</p>
            <div className="admin-modal-actions" style={{ justifyContent: 'center', gap: '8px' }}>
              {dialogState.type === 'confirm' && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setDialogState({ ...dialogState, isOpen: false })}
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const cb = dialogState.onConfirm;
                  setDialogState({ ...dialogState, isOpen: false });
                  if (cb) cb();
                }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Requirement 95: Decision & Status History Modal for Academic Coordinator */}
      {selectedHistoryRequest && (
        <ExtraHoursDecisionHistory
          isModal={true}
          requestId={selectedHistoryRequest._id}
          request={selectedHistoryRequest}
          onClose={() => setSelectedHistoryRequest(null)}
          userRole="COORDINATOR"
        />
      )}
    </div>
  );
}