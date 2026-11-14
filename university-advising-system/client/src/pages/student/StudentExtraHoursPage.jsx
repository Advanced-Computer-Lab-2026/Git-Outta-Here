import React, { useEffect, useState } from 'react';
import { getAuthToken } from '../../services/authStorage';
import extraHoursService from '../../services/extraHoursService';
import PaymentReceipt from '../../components/extraHours/PaymentReceipt';
import ExtraHoursDecisionHistory from '../../components/extraHours/ExtraHoursDecisionHistory';
import '../../components/common/ExtraHours/extraHours.css';

export default function StudentExtraHoursRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeReceiptDoc, setActiveReceiptDoc] = useState(null);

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
              <tr><td colSpan="6" className="text-center" style={{ padding: '2rem' }}>Loading your approved requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ padding: '3.5rem 2rem', textAlign: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                    <div style={{ fontSize: '15px', fontWeight: 650, color: '#0F172A' }}>No Approved Extra-Hours Petitions</div>
                    <div style={{ fontSize: '13px', color: '#64748B', maxWidth: 460, lineHeight: 1.5 }}>
                      When your academic advisor petitions for overload credit hours and they receive coordinator approval, they will appear here with full pricing breakdowns and settlement options.
                    </div>
                  </div>
                </td>
              </tr>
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
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span className={`settlement-badge status-${req.settlementStatus?.toLowerCase()}`}>
                        {req.settlementStatus || 'UNSETTLED'}
                      </span>
                      <span className="sub-text">Option: {req.settlementOption || 'PENDING'}</span>
                      {['PAID', 'DEFERRED'].includes(req.settlementStatus) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveReceiptDoc({
                              type: req.settlementStatus,
                              isDeferred: req.settlementStatus === 'DEFERRED',
                              reference: req.settlementStatus === 'PAID'
                                ? (req.paymentDetails?.transactionReference || `PAY-${req._id.slice(-6).toUpperCase()}`)
                                : (req.deferredDetails?.installmentReference || `DEF-INST-${req._id.slice(-6).toUpperCase()}`),
                              amount: req.itemizedCost?.totalCost || 0,
                              term: req.term?.name || 'Winter 2026',
                              hours: req.requestedCreditHours,
                              courses: req.courses || [],
                              requestId: req._id,
                              method: req.settlementOption === 'WALLET' ? 'Student Digital Wallet' : req.settlementStatus === 'DEFERRED' ? 'Next University Installment' : 'Payment Gateway (Sandbox)'
                            });
                          }}
                          style={{
                            marginTop: 4,
                            padding: '3px 8px',
                            background: '#FFFFFF',
                            border: '1px solid #CBD5E1',
                            borderRadius: 6,
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            color: req.settlementStatus === 'PAID' ? '#166534' : '#334155'
                          }}
                        >
                          {req.settlementStatus === 'PAID' ? 'View Receipt' : 'View Confirmation'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detailed Status & Decision History Modal (Req. 95) */}
      {selectedRequest && (
        <ExtraHoursDecisionHistory
          isModal={true}
          requestId={selectedRequest._id}
          request={selectedRequest}
          onClose={() => setSelectedRequest(null)}
          userRole="STUDENT"
          onDownloadDocument={(r) => {
            const isDef = r.settlementStatus === 'DEFERRED';
            setActiveReceiptDoc({
              type: r.settlementStatus,
              isDeferred: isDef,
              reference: r.settlementStatus === 'PAID'
                ? (r.paymentDetails?.transactionReference || `PAY-${r._id.slice(-6).toUpperCase()}`)
                : (r.deferredDetails?.installmentReference || `DEF-INST-${r._id.slice(-6).toUpperCase()}`),
              amount: r.itemizedCost?.totalCost || 0,
              term: r.term?.name || 'Winter 2026',
              hours: r.requestedCreditHours,
              courses: r.courses || [],
              requestId: r._id,
              method: r.settlementOption === 'WALLET' ? 'Student Digital Wallet' : isDef ? 'Next University Installment' : 'Payment Gateway (Sandbox)'
            });
            setSelectedRequest(null);
          }}
        />
      )}

      {/* Official Document Viewer Modal (Req. 94) */}
      {activeReceiptDoc && (
        <PaymentReceipt
          document={activeReceiptDoc}
          onClose={() => setActiveReceiptDoc(null)}
        />
      )}
    </div>
  );
}