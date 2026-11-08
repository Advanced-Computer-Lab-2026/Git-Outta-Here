import React, { useEffect, useState, useRef } from 'react';
import './extraHours.css';

export default function ExtraHoursRequestsPage({ service, showAdvisorFilter = true }) {
  const [requests, setRequests] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  // Kebab Dropdown Menu state
  const [openMenuRequestId, setOpenMenuRequestId] = useState(null);
  const menuRef = useRef(null);

  // Review modal state
  const [activeModalRequest, setActiveModalRequest] = useState(null);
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

  // Close kebab menu on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpenMenuRequestId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

      // Union (OR) Filtering Logic: Show any record that matches at least one selected filter criteria across sections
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

  const handleDecisionAction = async (requestId, status, note = responseNote) => {
    try {
      setActionLoading(true);
      await service.updateExtraHoursRequest(requestId, {
        status,
        coordinatorResponse: note
      });
      setActiveModalRequest(null);
      setResponseNote('');
      fetchRequests();
    } catch (err) {
      showAlert('Error', err.message || 'Failed to update request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveWithConfirmation = (req) => {
    setOpenMenuRequestId(null);
    showConfirm(
      'Approve Request',
      `Are you sure you want to approve the petition for ${req.requestedCreditHours} extra hours for student ${req.student?.user?.fullName || req.student?.studentId}?`,
      () => handleDecisionAction(req._id, 'APPROVED', 'Approved via quick action menu')
    );
  };

  const handleRejectWithConfirmation = (req) => {
    setOpenMenuRequestId(null);
    showConfirm(
      'Reject Request',
      `Are you sure you want to reject the extra credit hours petition for student ${req.student?.user?.fullName || req.student?.studentId}?`,
      () => handleDecisionAction(req._id, 'REJECTED', 'Rejected via quick action menu')
    );
  };

  const handleModalApprove = () => {
    if (!activeModalRequest) return;
    showConfirm(
      'Approve Request',
      `Are you sure you want to approve this extra hours request with the provided justification note?`,
      () => handleDecisionAction(activeModalRequest._id, 'APPROVED', responseNote)
    );
  };

  const handleModalReject = () => {
    if (!activeModalRequest) return;
    showConfirm(
      'Reject Request',
      `Are you sure you want to reject this extra hours request?`,
      () => handleDecisionAction(activeModalRequest._id, 'REJECTED', responseNote)
    );
  };

  const activeFiltersCount = selectedDecisions.length + selectedSettlementOptions.length + selectedSettlementStatuses.length;

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Manage Extra Credit Hours Requests</h2>
          <p>Review student petitions for extra credit hours. Click any pending row or use the action menu to process.</p>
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
              <th className="text-right" style={{ width: '90px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" className="text-center">Loading requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="7" className="text-center">No extra-hours requests found.</td></tr>
            ) : (
              requests.map((req) => {
                const isPending = req.status === 'PENDING';
                const isMenuOpen = openMenuRequestId === req._id;

                return (
                  <tr
                    key={req._id}
                    className={isPending ? 'clickable-row' : 'disabled-row'}
                    onClick={() => {
                      if (isPending) {
                        setActiveModalRequest(req);
                        setResponseNote('');
                      }
                    }}
                    title={isPending ? "Click to Review Request" : "Request already processed"}
                  >
                    <td>
                      <strong>{req.student?.user?.fullName || 'N/A'}</strong>
                      <span className="sub-text">{req.student?.studentId}</span>
                      {isPending ? (
                        <span className="click-review-hint">Click to Review Request</span>
                      ) : (
                        <span className="processed-hint">Processed</span>
                      )}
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
                    <td className="text-right" style={{ position: 'relative' }}>
                      {isPending ? (
                        <div className="kebab-menu-wrapper" ref={isMenuOpen ? menuRef : null}>
                          <button
                            type="button"
                            className="kebab-trigger-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuRequestId(isMenuOpen ? null : req._id);
                            }}
                            title="Actions"
                          >
                            ⋮
                          </button>

                          {isMenuOpen && (
                            <div className="kebab-dropdown-panel">
                              <button
                                type="button"
                                className="kebab-dropdown-item"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuRequestId(null);
                                  setActiveModalRequest(req);
                                  setResponseNote('');
                                }}
                              >
                                Review Petition
                              </button>
                              <button
                                type="button"
                                className="kebab-dropdown-item"
                                style={{ color: 'var(--admin-success, #2e7d32)', fontWeight: '600' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleApproveWithConfirmation(req);
                                }}
                              >
                                Approve Request
                              </button>
                              <div className="kebab-dropdown-divider"></div>
                              <button
                                type="button"
                                className="kebab-dropdown-item"
                                style={{ color: 'var(--admin-danger, #e74c3c)', fontWeight: '600' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRejectWithConfirmation(req);
                                }}
                              >
                                Reject Request
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="processed-hint">Locked</span>
                      )}
                    </td>
                  </tr>
                );
              })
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

      {/* Restructured Review & Decision Modal */}
      {activeModalRequest && (
        <div className="admin-modal-backdrop" onClick={() => setActiveModalRequest(null)}>
          <div className="admin-modal-card review-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <div>
                <h3>Review Extra Hours Petition</h3>
                <span className="sub-text">Request ID: {activeModalRequest._id}</span>
              </div>
              <button type="button" className="close-modal-x" onClick={() => setActiveModalRequest(null)}>×</button>
            </div>

            <div className="review-modal-body">
              <div className="review-meta-grid">
                <div className="review-meta-item">
                  <span className="review-meta-label">Student Name</span>
                  <span className="review-meta-value">{activeModalRequest.student?.user?.fullName || 'N/A'}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Student ID</span>
                  <span className="review-meta-value">{activeModalRequest.student?.studentId || 'N/A'}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Requesting Advisor</span>
                  <span className="review-meta-value">{activeModalRequest.advisor?.user?.fullName || 'N/A'}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Total Hours Requested</span>
                  <span className="review-meta-value highlight-hours">{activeModalRequest.requestedCreditHours} Hours</span>
                </div>
              </div>

              <div className="review-section-block">
                <span className="review-section-title">Itemized Course Pricing Breakdown</span>
                <div className="review-courses-table-wrapper">
                  <table className="review-courses-table">
                    <thead>
                      <tr>
                        <th>Course Code</th>
                        <th>Credits</th>
                        <th>Rate / Hr</th>
                        <th className="text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeModalRequest.itemizedCost?.subtotals?.map((sub, idx) => (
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
                        <td className="text-right total-cost-val"><strong>EGP {activeModalRequest.itemizedCost?.totalCost}</strong></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <div className="review-section-block">
                <label className="review-section-title" htmlFor="coordinator-response-note">Coordinator Response / Justification Note</label>
                <textarea
                  id="coordinator-response-note"
                  rows="3"
                  placeholder="Provide feedback, approval notes, or rejection reasoning..."
                  value={responseNote}
                  onChange={(e) => setResponseNote(e.target.value)}
                />
              </div>
            </div>

            <div className="admin-modal-actions review-modal-actions-bar">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setActiveModalRequest(null)}
              >
                Cancel
              </button>
              <div className="review-decision-buttons">
                <button
                  type="button"
                  className="btn-danger"
                  disabled={actionLoading}
                  onClick={handleModalReject}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="btn-success"
                  disabled={actionLoading}
                  onClick={handleModalApprove}
                >
                  Approve
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation & Alert Popup Dialog */}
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