import React, { useEffect, useState } from 'react';
import { advisorService } from '../../services/advisorService';
import '../../components/common/ExtraHours/extraHours.css';

export default function AdvisorExitExamRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states (applied)
  const [searchStudentId, setSearchStudentId] = useState('');
  const [selectedDecisions, setSelectedDecisions] = useState([]);

  // Modal temporary filter states
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalDecisions, setModalDecisions] = useState([]);

  // Modal State for New Exit Exam Request
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [reason, setReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await advisorService.getExitExamRequests();
      let dataList = Array.isArray(res) ? res : (res?.data || []);

      // Filter by student ID search if present
      if (searchStudentId.trim()) {
        dataList = dataList.filter(req => 
          req.student?.studentId?.toLowerCase().includes(searchStudentId.trim().toLowerCase()) ||
          req.student?.user?.fullName?.toLowerCase().includes(searchStudentId.trim().toLowerCase())
        );
      }

      // OR-filtering for selected status decisions
      if (selectedDecisions.length > 0) {
        dataList = dataList.filter(req => selectedDecisions.includes(req.status));
      }

      // Sort: PENDING requests at the top, processed ones sent to the bottom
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

  const fetchStudents = async () => {
    try {
      const stds = await advisorService.getAdvisees();
      setStudents(Array.isArray(stds) ? stds : (stds?.data || []));
    } catch (err) {
      console.error('Failed to load advisor students', err);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [selectedDecisions]);

  useEffect(() => {
    fetchStudents();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchRequests();
  };

  const handleOpenFilterModal = () => {
    setModalDecisions([...selectedDecisions]);
    setIsFilterModalOpen(true);
  };

  const handleSaveModalFilters = () => {
    setSelectedDecisions(modalDecisions);
    setIsFilterModalOpen(false);
  };

  const toggleMultiSelect = (list, setList, item) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!studentId || !courseId || !reason.trim()) {
      alert('Please fill in all required fields.');
      return;
    }
    try {
      setActionLoading(true);
      await advisorService.createExitExamRequest({ studentId, courseId, reason });
      setIsModalOpen(false);
      setStudentId('');
      setCourseId('');
      setReason('');
      fetchRequests();
    } catch (err) {
      alert(err.message || 'Failed to create exit exam request');
    } finally {
      setActionLoading(false);
    }
  };

  const activeFiltersCount = selectedDecisions.length;

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Senior Exit Exam Requests (Req 108)</h2>
          <p>Submit and track exit exam registration petitions for your advising students.</p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setIsModalOpen(true)}
        >
          + Request Exit Exam
        </button>
      </div>

      {/* Search & Main Filter Toolbar */}
      <form onSubmit={handleSearchSubmit} className="extra-hours-toolbar">
        <div className="search-input-group">
          <input
            type="text"
            placeholder="Search by Student ID or Name..."
            value={searchStudentId}
            onChange={(e) => setSearchStudentId(e.target.value)}
          />
          <button type="submit" className="btn-secondary">Search</button>
        </div>

        <div className="filter-group">
          <button type="button" className="btn-secondary all-filters-btn" onClick={handleOpenFilterModal}>
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

      {/* Active Filter Chips Bar */}
      {(searchStudentId || selectedDecisions.length > 0) && (
        <div className="active-filters-bar">
          <span className="active-filters-label">Active Filters:</span>
          {searchStudentId && (
            <span className="filter-chip">
              Search: {searchStudentId}
              <button type="button" onClick={() => { setSearchStudentId(''); fetchRequests(); }}>×</button>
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
            onClick={() => {
              setSearchStudentId('');
              setSelectedDecisions([]);
            }}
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
              <th>Reason</th>
              <th>Status</th>
              <th>Coordinator Response</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" className="text-center">Loading requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="5" className="text-center">No exit exam requests found.</td></tr>
            ) : (
              requests.map((req) => {
                const isPending = req.status === 'PENDING';
                return (
                  <tr key={req._id} className={!isPending ? 'disabled-row' : ''} title={!isPending ? "Request already processed" : ""}>
                    <td>
                      <strong>{req.student?.user?.fullName || 'N/A'}</strong>
                      <span className="sub-text">{req.student?.studentId}</span>
                      {!isPending && <span className="processed-hint">Processed ({req.status})</span>}
                    </td>
                    <td><strong>{req.courseCode}</strong></td>
                    <td>{req.reason}</td>
                    <td>
                      <span className={`status-badge status-${req.status?.toLowerCase()}`}>
                        {req.status}
                      </span>
                    </td>
                    <td>{req.coordinatorResponse || 'Pending review'}</td>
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
              <h3>Filter Exit Exam Requests</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
            </div>

            <div className="filter-checklist-container">
              <div className="filter-section-block">
                <span className="filter-section-heading">Request Status</span>
                <div className="filter-checkbox-list">
                  {['PENDING', 'APPROVED', 'REJECTED'].map((dec) => (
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
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setModalDecisions([])}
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

      {isModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="admin-modal-card review-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <h3>New Senior Exit Exam Request</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsModalOpen(false)}>×</button>
            </div>

            <form onSubmit={handleCreateRequest} className="review-modal-body">
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label className="review-meta-label">Student</label>
                <select
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  style={{ padding: '8px', borderRadius: '8px', border: '1px solid var(--admin-border)' }}
                  required
                >
                  <option value="">-- Select Advising Student --</option>
                  {students.map((st) => (
                    <option key={st._id} value={st._id}>
                      {st.user?.fullName} ({st.studentId})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '12px' }}>
                <label className="review-meta-label">Course MongoDB ID</label>
                <input
                  type="text"
                  placeholder="Enter Course ID (e.g., MongoDB ObjectId)"
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  style={{ padding: '8px', borderRadius: '8px', border: '1px solid var(--admin-border)' }}
                  required
                />
              </div>

              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '12px' }}>
                <label className="review-meta-label">Reason for Exit Exam</label>
                <textarea
                  rows="3"
                  placeholder="Provide justification..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  style={{ padding: '8px', borderRadius: '8px', border: '1px solid var(--admin-border)' }}
                  required
                />
              </div>

              <div className="admin-modal-actions" style={{ marginTop: '16px' }}>
                <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={actionLoading}>Submit Request</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}