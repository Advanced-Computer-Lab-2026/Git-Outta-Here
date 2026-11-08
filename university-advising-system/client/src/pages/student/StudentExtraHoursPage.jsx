import React, { useEffect, useState } from 'react';
import { getAuthToken } from '../../services/authStorage';
import '../../components/common/ExtraHours/extraHours.css';

export default function StudentExtraHoursRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Selected request for itemized details modal
  const [selectedRequest, setSelectedRequest] = useState(null);

  const fetchMyApprovedExtraHoursRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      const response = await fetch('/api/extra-hours', {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch extra-hours requests');
      }
      
      const allRequests = Array.isArray(result.data) ? result.data : [];
      
      // Filter strictly for coordinator-approved extra-hours requests (Req. 88)
      const approvedRequests = allRequests.filter(req => req.status === 'APPROVED');
      
      setRequests(approvedRequests);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyApprovedExtraHoursRequests();
  }, []);

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>My Approved Extra Credit Hours Petitions</h2>
          <p>Click any row to view full details.</p>
        </div>
      </div>

      {error && <div className="admin-alert-error">{error}</div>}

      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Request ID</th>
              <th>Term</th>
              <th>Requested Hours</th>
              <th>Total Cost</th>
              <th>Decision Status</th>
              <th>Settlement Option & Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" className="text-center">Loading your approved requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="6" className="text-center">No coordinator-approved extra-hours requests found.</td></tr>
            ) : (
              requests.map((req) => (
                <tr 
                  key={req._id} 
                  className="clickable-row" 
                  onClick={() => setSelectedRequest(req)}
                  title="Click to view petition details"
                >
                  <td>
                    <strong>#{req._id.slice(-6).toUpperCase()}</strong>
                    <span className="sub-text">{new Date(req.createdAt).toLocaleDateString()}</span>
                    <span className="click-review-hint">Click to view petition details</span>
                  </td>
                  <td>{req.term?.name || 'Current Term'}</td>
                  <td>
                    <span className="badge-hours">{req.requestedCreditHours} hrs</span>
                  </td>
                  <td>
                    <strong>EGP {req.itemizedCost?.totalCost || 0}</strong>
                    <span className="sub-text">({req.itemizedCost?.subtotals?.length || 0} courses)</span>
                  </td>
                  <td>
                    <span className="status-badge status-approved">
                      APPROVED
                    </span>
                  </td>
                  <td>
                    <span className={`settlement-badge status-${req.settlementStatus?.toLowerCase()}`}>
                      {req.settlementStatus || 'UNSETTLED'}
                    </span>
                    <span className="sub-text">Option: {req.settlementOption || 'PENDING'}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detailed Itemized View Modal (Read-Only) */}
      {selectedRequest && (
        <div className="admin-modal-backdrop" onClick={() => setSelectedRequest(null)}>
          <div className="admin-modal-card review-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <div>
                <h3>Approved Extra Hours Details</h3>
                <span className="sub-text">Request ID: {selectedRequest._id}</span>
              </div>
              <button type="button" className="close-modal-x" onClick={() => setSelectedRequest(null)}>×</button>
            </div>

            <div className="review-modal-body">
              <div className="review-meta-grid">
                <div className="review-meta-item">
                  <span className="review-meta-label">Decision Status</span>
                  <span className="status-badge status-approved">
                    APPROVED
                  </span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Total Hours</span>
                  <span className="review-meta-value highlight-hours">{selectedRequest.requestedCreditHours} Hours</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Settlement Status</span>
                  <span className="review-meta-value">{selectedRequest.settlementStatus || 'UNSETTLED'}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Selected Option</span>
                  <span className="review-meta-value">{selectedRequest.settlementOption || 'PENDING'}</span>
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
                      {selectedRequest.itemizedCost?.subtotals?.map((sub, idx) => (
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
                        <td className="text-right total-cost-val"><strong>EGP {selectedRequest.itemizedCost?.totalCost}</strong></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {selectedRequest.coordinatorResponse && (
                <div className="review-section-block">
                  <span className="review-section-title">Coordinator Feedback</span>
                  <div className="modal-courses-list" style={{ background: 'var(--admin-surface)', border: '1px solid var(--admin-border)' }}>
                    <p style={{ margin: 0, color: 'var(--admin-ink)', fontSize: '13px' }}>{selectedRequest.coordinatorResponse}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedRequest(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}