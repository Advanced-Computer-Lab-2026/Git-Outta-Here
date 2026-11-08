import React, { useEffect, useState } from 'react';
import { coordinatorService } from '../../services/coordinatorService';
import '../../components/common/ExtraHours/extraHours.css';

export default function CoordinatorExitExamRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDecisions, setSelectedDecisions] = useState([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalDecisions, setModalDecisions] = useState([]);

  // Review Modal State (Req. 109)
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROVED');
  const [coordinatorResponse, setCoordinatorResponse] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await coordinatorService.getExitExamRequests();
      let dataList = Array.isArray(res) ? res : (res?.data || []);

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        dataList = dataList.filter(req =>
          req.student?.studentId?.toLowerCase().includes(q) ||
          req.student?.user?.fullName?.toLowerCase().includes(q) ||
          req.courseCode?.toLowerCase().includes(q)
        );
      }

      if (selectedDecisions.length > 0) {
        dataList = dataList.filter(req => selectedDecisions.includes(req.status));
      }

      dataList.sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

      setRequests(dataList);
    } catch (err) {
      setError(err.message || 'Failed to fetch exit exam requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [searchQuery, selectedDecisions]);

  const handleOpenReviewModal = (req) => {
    setSelectedRequest(req);
    setDecisionAction('APPROVED');
    setCoordinatorResponse(req.coordinatorResponse || '');
  };

  const handleUpdateDecision = async (e) => {
    e.preventDefault();
    if (!selectedRequest) return;

    try {
      setActionLoading(true);
      await coordinatorService.updateExitExamDecision(selectedRequest._id, {
        status: decisionAction,
        coordinatorResponse
      });
      setSelectedRequest(null);
      fetchRequests();
    } catch (err) {
      alert(err.message || 'Failed to update exit exam decision');
    } finally {
      setActionLoading(false);
    }
  };

  const activeFiltersCount = selectedDecisions.length;

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Senior Exit Exam Petitions Oversight</h2>
          <p>Review, approve, or reject advisor-submitted exit exam registration petitions for graduating students (Req. 109)[cite: 21].</p>
        </div>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); fetchRequests(); }} className="extra-hours-toolbar">
        <div className="search-input-group">
          <input
            type="text"
            placeholder="Search by student ID, name, or course code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit" className="btn-secondary">Search</button>
        </div>

        <div className="filter-group">
          <button type="button" className="btn-secondary all-filters-btn" onClick={() => setIsFilterModalOpen(true)}>
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

      {(searchQuery || selectedDecisions.length > 0) && (
        <div className="active-filters-bar">
          <span className="active-filters-label">Active Filters:</span>
          {searchQuery && (
            <span className="filter-chip">
              Search: {searchQuery}
              <button type="button" onClick={() => { setSearchQuery(''); fetchRequests(); }}>×</button>
            </span>
          )}
          {selectedDecisions.map((dec) => (
            <span key={dec} className="filter-chip">
              Status: {dec}
              <button type="button" onClick={() => setSelectedDecisions(selectedDecisions.filter(d => d !== dec))}>×</button>
            </span>
          ))}
          <button
            type="button"
            className="clear-all-filters"
            onClick={() => { setSearchQuery(''); setSelectedDecisions([]); }}
          >
            Clear All
          </button>
        </div>
      )}

      {error && <div className="admin-alert-error">{error}</div>}

      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Course Code</th>
              <th>Submitted By (Advisor)</th>
              <th>Reason / Justification</th>
              <th>Status</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" className="text-center">Loading exit exam petitions...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="6" className="text-center">No exit exam petitions found.</td></tr>
            ) : (
              requests.map((req) => (
                <tr 
                  key={req._id} 
                  className="clickable-row" 
                  onClick={() => handleOpenReviewModal(req)}
                  title="Click to review petition"
                >
                  <td>
                    <strong>{req.student?.user?.fullName || 'N/A'}</strong>
                    <span className="sub-text">{req.student?.studentId}</span>
                    <span className="click-review-hint">Click to Review Petition</span>
                  </td>
                  <td><strong>{req.courseCode}</strong></td>
                  <td>{req.advisor?.user?.fullName || 'Assigned Advisor'}</td>
                  <td>{req.reason}</td>
                  <td>
                    <span className={`status-badge status-${req.status?.toLowerCase()}`}>
                      {req.status}
                    </span>
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenReviewModal(req);
                      }}
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Filter Modal */}
      {isFilterModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsFilterModalOpen(false)}>
          <div className="admin-modal-card filter-popup-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <h3>Filter Exit Exam Petitions</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
            </div>

            <div className="filter-checklist-container">
              <div className="filter-section-block">
                <span className="filter-section-heading">Decision Status</span>
                <div className="filter-checkbox-list">
                  {['PENDING', 'APPROVED', 'REJECTED'].map((dec) => (
                    <label key={dec} className="filter-checkbox-item">
                      <input
                        type="checkbox"
                        checked={modalDecisions.includes(dec)}
                        onChange={() => {
                          if (modalDecisions.includes(dec)) setModalDecisions(modalDecisions.filter(d => d !== dec));
                          else setModalDecisions([...modalDecisions, dec]);
                        }}
                      />
                      <span>{dec}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="admin-modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setModalDecisions([])}>Clear All</button>
              <button type="button" className="btn-primary" onClick={() => { setSelectedDecisions(modalDecisions); setIsFilterModalOpen(false); }}>Apply Filters</button>
            </div>
          </div>
        </div>
      )}

      {/* Coordinator Review Modal (Req. 109) */}
      {selectedRequest && (
        <div className="admin-modal-backdrop" onClick={() => setSelectedRequest(null)}>
          <div className="admin-modal-card review-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <div>
                <h3>Review Exit Exam Petition</h3>
                <span className="sub-text">Student: {selectedRequest.student?.user?.fullName} ({selectedRequest.student?.studentId})</span>
              </div>
              <button type="button" className="close-modal-x" onClick={() => setSelectedRequest(null)}>×</button>
            </div>

            <form onSubmit={handleUpdateDecision} className="review-modal-body">
              <div className="review-meta-grid">
                <div className="review-meta-item">
                  <span className="review-meta-label">Course Code</span>
                  <span className="review-meta-value highlight-hours">{selectedRequest.courseCode}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Current Status</span>
                  <span className={`status-badge status-${selectedRequest.status?.toLowerCase()}`}>
                    {selectedRequest.status}
                  </span>
                </div>
              </div>

              <div className="review-section-block">
                <span className="review-section-title">Advisor Justification</span>
                <div className="modal-courses-list" style={{ background: 'var(--admin-surface)', border: '1px solid var(--admin-border)' }}>
                  <p style={{ margin: 0, color: 'var(--admin-ink)', fontSize: '13px' }}>{selectedRequest.reason}</p>
                </div>
              </div>

              <div className="review-section-block" style={{ background: 'var(--admin-surface-tint)', padding: '14px', borderRadius: '8px' }}>
                <span className="review-section-title" style={{ marginBottom: '8px', display: 'block' }}>Coordinator Decision (Req. 109)[cite: 21]</span>
                <div style={{ display: 'flex', gap: '16px', marginBottom: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="decisionAction"
                      value="APPROVED"
                      checked={decisionAction === 'APPROVED'}
                      onChange={(e) => setDecisionAction(e.target.value)}
                    />
                    Approve Petition
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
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

                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label className="review-meta-label">Coordinator Feedback / Response</label>
                  <textarea
                    rows="3"
                    placeholder="Provide justification or notes for your decision..."
                    value={coordinatorResponse}
                    onChange={(e) => setCoordinatorResponse(e.target.value)}
                    style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '13px', resize: 'none', background: '#fff' }}
                  />
                </div>
              </div>

              <div className="admin-modal-actions" style={{ marginTop: '14px' }}>
                <button type="button" className="btn-secondary" onClick={() => setSelectedRequest(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={actionLoading}>
                  {actionLoading ? 'Saving...' : 'Submit Decision'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}