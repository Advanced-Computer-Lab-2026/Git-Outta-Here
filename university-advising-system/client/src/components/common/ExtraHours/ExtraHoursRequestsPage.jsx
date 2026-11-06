import React, { useEffect, useState } from 'react';
import './extraHours.css';

export default function ExtraHoursRequestsPage({ service, showAdvisorFilter = true }) {
  const [requests, setRequests] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states
  const [searchStudentId, setSearchStudentId] = useState('');
  const [selectedAdvisor, setSelectedAdvisor] = useState('');
  const [selectedDecision, setSelectedDecision] = useState('');
  
  // Advanced filters controlled via the "All Filters" modal
  const [selectedSettlementOption, setSelectedSettlementOption] = useState('');
  const [selectedSettlementStatus, setSelectedSettlementStatus] = useState('');

  // Modal states
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalSettlementOption, setModalSettlementOption] = useState('');
  const [modalSettlementStatus, setModalSettlementStatus] = useState('');

  // Action modal state for review/approval
  const [activeModalRequest, setActiveModalRequest] = useState(null);
  const [responseNote, setResponseNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Fetch advisors list for the advisor dropdown filter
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
      if (selectedDecision) params.decision = selectedDecision;
      if (selectedSettlementOption) params.settlementOption = selectedSettlementOption;
      if (selectedSettlementStatus) params.settlementStatus = selectedSettlementStatus;

      const res = await service.getExtraHoursRequests(params);
      const dataList = Array.isArray(res) ? res : (res?.data || []);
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
  }, [selectedAdvisor, selectedDecision, selectedSettlementOption, selectedSettlementStatus]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchRequests();
  };

  const handleOpenFilterModal = () => {
    setModalSettlementOption(selectedSettlementOption);
    setModalSettlementStatus(selectedSettlementStatus);
    setIsFilterModalOpen(true);
  };

  const handleSaveModalFilters = () => {
    setSelectedSettlementOption(modalSettlementOption);
    setSelectedSettlementStatus(modalSettlementStatus);
    setIsFilterModalOpen(false);
  };

  const handleDecisionAction = async (status) => {
    if (!activeModalRequest) return;
    try {
      setActionLoading(true);
      await service.updateExtraHoursRequest(activeModalRequest._id, {
        status,
        coordinatorResponse: responseNote
      });
      setActiveModalRequest(null);
      setResponseNote('');
      fetchRequests();
    } catch (err) {
      alert(err.message || 'Failed to update request');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Extra Credit Hours Requests</h2>
          <p>Review, search, filter, and decide on extra credit hour petitions.</p>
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

          <select value={selectedDecision} onChange={(e) => setSelectedDecision(e.target.value)}>
            <option value="">All Decisions</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <button type="button" className="btn-secondary all-filters-btn" onClick={handleOpenFilterModal}>
            All Filters {(selectedSettlementOption || selectedSettlementStatus) && <span className="filter-badge-dot" />}
          </button>
        </div>
      </form>

      {/* Active Filter Chips Bar */}
      {(searchStudentId || selectedAdvisor || selectedDecision || selectedSettlementOption || selectedSettlementStatus) && (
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
              Advisor Filter Active
              <button type="button" onClick={() => setSelectedAdvisor('')}>×</button>
            </span>
          )}
          {selectedDecision && (
            <span className="filter-chip">
              Decision: {selectedDecision}
              <button type="button" onClick={() => setSelectedDecision('')}>×</button>
            </span>
          )}
          {selectedSettlementOption && (
            <span className="filter-chip">
              Settlement Option: {selectedSettlementOption}
              <button type="button" onClick={() => setSelectedSettlementOption('')}>×</button>
            </span>
          )}
          {selectedSettlementStatus && (
            <span className="filter-chip">
              Settlement Status: {selectedSettlementStatus}
              <button type="button" onClick={() => setSelectedSettlementStatus('')}>×</button>
            </span>
          )}
          <button
            type="button"
            className="clear-all-filters"
            onClick={() => {
              setSearchStudentId('');
              setSelectedAdvisor('');
              setSelectedDecision('');
              setSelectedSettlementOption('');
              setSelectedSettlementStatus('');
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
              <th>Actions</th>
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
                return (
                  <tr
                    key={req._id}
                    className={isPending ? 'clickable-row' : ''}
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
                        {req.settlementStatus || 'UNSETTLED'}
                      </span>
                    </td>
                    <td>
                      {isPending ? (
                        <div className="action-cell-wrapper">
                          <button
                            type="button"
                            className="btn-primary-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveModalRequest(req);
                              setResponseNote('');
                            }}
                          >
                            Review
                          </button>
                          <span className="click-review-hint">Click to Review Request</span>
                        </div>
                      ) : (
                        <span className="sub-text">Processed</span>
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
            <h3>Advanced Filters</h3>
            <p>Select secondary options for filtering extra-hours requests:</p>

            <div className="filter-section-group">
              <label className="filter-section-title">Settlement Option</label>
              <div className="filter-options-grid">
                {['ONLINE', 'BANK', 'INSTALLMENT'].map((opt) => (
                  <button
                    type="button"
                    key={opt}
                    className={`filter-option-pill${modalSettlementOption === opt ? ' is-selected' : ''}`}
                    onClick={() => setModalSettlementOption(modalSettlementOption === opt ? '' : opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-section-group">
              <label className="filter-section-title">Settlement Status</label>
              <div className="filter-options-grid">
                {['UNSETTLED', 'PAID', 'DEFERRED'].map((status) => (
                  <button
                    type="button"
                    key={status}
                    className={`filter-option-pill${modalSettlementStatus === status ? ' is-selected' : ''}`}
                    onClick={() => setModalSettlementStatus(modalSettlementStatus === status ? '' : status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setModalSettlementOption('');
                  setModalSettlementStatus('');
                }}
              >
                Reset
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleSaveModalFilters}
              >
                Save Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review / Decision Modal */}
      {activeModalRequest && (
        <div className="admin-modal-backdrop" onClick={() => setActiveModalRequest(null)}>
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>Review Extra Hours Petition</h3>
            <p>
              Student: <strong>{activeModalRequest.student?.user?.fullName}</strong> ({activeModalRequest.requestedCreditHours} hours, Total: EGP {activeModalRequest.itemizedCost?.totalCost})
            </p>

            <div className="modal-courses-list">
              <h4>Requested Courses & Pricing:</h4>
              <ul>
                {activeModalRequest.itemizedCost?.subtotals?.map((sub, idx) => (
                  <li key={idx}>
                    {sub.courseCode} — {sub.creditHours} hrs @ EGP {sub.pricePerHour}/hr = <strong>EGP {sub.subtotal}</strong>
                  </li>
                ))}
              </ul>
            </div>

            <div className="form-group">
              <label>Response Note / Justification:</label>
              <textarea
                rows="3"
                placeholder="Provide feedback or approval notes..."
                value={responseNote}
                onChange={(e) => setResponseNote(e.target.value)}
              />
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="btn-danger"
                disabled={actionLoading}
                onClick={() => handleDecisionAction('REJECTED')}
              >
                Reject
              </button>
              <button
                type="button"
                className="btn-success"
                disabled={actionLoading}
                onClick={() => handleDecisionAction('APPROVED')}
              >
                Approve
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setActiveModalRequest(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}