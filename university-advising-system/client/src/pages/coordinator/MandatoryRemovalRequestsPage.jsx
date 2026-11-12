import React, { useEffect, useState } from 'react';
import { mandatoryCourseService } from '../../services/mandatoryCourseService';

const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED'];

const REMOVAL_REASONS = [
  {
    key: 'FIRST_MAKEUP',
    label: 'First makeup eligibility',
    description: 'Incorrect mandatory designation — student is eligible for a first makeup.',
  },
  {
    key: 'SECOND_MAKEUP',
    label: 'Second makeup eligibility',
    description: 'Only available when the student has 1 or 2 failed courses in semesters 1–6.',
  },
  {
    key: 'INCORRECT_DESIGNATION',
    label: 'Incorrect mandatory designation',
    description: 'Course was flagged as mandatory in error.',
  },
  {
    key: 'HOURS_EXCEEDED',
    label: 'Completed more than 157 hours',
    description: 'Deferral because the student has already exceeded 157 completed credit hours.',
  },
  {
    key: 'RESTRICTED_PAIR',
    label: 'Restricted pair deferral',
    description: 'Deferral to avoid taking restricted pairs of CS, Math, or Physics in the same term.',
  },
];

const REMOVAL_REASON_LABELS = REMOVAL_REASONS.reduce((acc, r) => {
  acc[r.key] = r.label;
  return acc;
}, {});

export default function MandatoryRemovalRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Applied search & filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAdvisor, setSelectedAdvisor] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Filter modal temp states (mirror the applied state while editing)
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalAdvisor, setModalAdvisor] = useState('');
  const [modalStatuses, setModalStatuses] = useState([]);
  const [modalDateFrom, setModalDateFrom] = useState('');
  const [modalDateTo, setModalDateTo] = useState('');

  // Review modal
  const [activeModalRequest, setActiveModalRequest] = useState(null);
  const [responseNote, setResponseNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Alert / confirm dialog
  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });
  const showAlert = (title, message) =>
    setDialogState({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  const showConfirm = (title, message, onConfirm) =>
    setDialogState({ isOpen: true, title, message, type: 'confirm', onConfirm });

  // Load advisors for filter dropdown
  useEffect(() => {
    (async () => {
      try {
        const advs = await mandatoryCourseService.getAdvisors();
        setAdvisors(Array.isArray(advs) ? advs : []);
      } catch (err) {
        console.error('Failed to load advisors', err);
      }
    })();
  }, []);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (selectedAdvisor) params.advisorId = selectedAdvisor;
      if (selectedStatuses.length === 1) params.status = selectedStatuses[0];
      if (dateFrom) params.from = dateFrom;
      if (dateTo) params.to = dateTo;

      const result = await mandatoryCourseService.getMandatoryRemovalRequests(params);
      let list = result.items || [];

      // Multi-status filtering on the client (OR semantics)
      if (selectedStatuses.length > 1) {
        list = list.filter((r) => selectedStatuses.includes(r.status));
      }

      // Pending first, then newest
      list.sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return new Date(b.submittedAt) - new Date(a.submittedAt);
      });

      setRequests(list);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to fetch requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRequests(); }, [selectedAdvisor, selectedStatuses, dateFrom, dateTo]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchRequests();
  };

  // Open filter modal: seed temp state from applied state
  const handleOpenFilterModal = () => {
    setModalAdvisor(selectedAdvisor);
    setModalStatuses([...selectedStatuses]);
    setModalDateFrom(dateFrom);
    setModalDateTo(dateTo);
    setIsFilterModalOpen(true);
  };

  // Save modal → applied state (triggers refetch via useEffect above)
  const handleSaveModalFilters = () => {
    setSelectedAdvisor(modalAdvisor);
    setSelectedStatuses(modalStatuses);
    setDateFrom(modalDateFrom);
    setDateTo(modalDateTo);
    setIsFilterModalOpen(false);
  };

  const handleClearModalFilters = () => {
    setModalAdvisor('');
    setModalStatuses([]);
    setModalDateFrom('');
    setModalDateTo('');
  };

  const toggleMultiSelect = (list, setList, item) => {
    if (list.includes(item)) setList(list.filter((i) => i !== item));
    else setList([...list, item]);
  };

  const handleDecisionAction = async (requestId, status, note = responseNote) => {
    try {
      setActionLoading(true);
      await mandatoryCourseService.respondToMandatoryRemoval(requestId, { status, note });
      setActiveModalRequest(null);
      setResponseNote('');
      fetchRequests();
    } catch (err) {
      showAlert('Error', err.response?.data?.message || err.message || 'Failed to update request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleModalApprove = () => {
    if (!activeModalRequest) return;
    if (!responseNote.trim()) {
      showAlert('Missing Note', 'Please provide a response note before approving.');
      return;
    }
    showConfirm(
      'Approve Request',
      'Are you sure you want to approve this mandatory course removal request with the provided justification note?',
      () => handleDecisionAction(activeModalRequest.id, 'APPROVED', responseNote)
    );
  };

  const handleModalReject = () => {
    if (!activeModalRequest) return;
    if (!responseNote.trim()) {
      showAlert('Missing Note', 'Please provide a response note before rejecting.');
      return;
    }
    showConfirm(
      'Reject Request',
      'Are you sure you want to reject this mandatory course removal request?',
      () => handleDecisionAction(activeModalRequest.id, 'REJECTED', responseNote)
    );
  };

  const openReview = (req) => {
    setActiveModalRequest(req);
    setResponseNote(req.responseNote || '');
  };

  const activeFiltersCount =
    selectedStatuses.length +
    (selectedAdvisor ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0);

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Manage Mandatory Course Removal Requests</h2>
          <p>Review advisor petitions to drop a mandatory course. Click a pending row to open the review panel.</p>
        </div>
      </div>

      {/* Toolbar — search + All Filters only */}
      <form onSubmit={handleSearchSubmit} className="extra-hours-toolbar">
        <div
          className="search-input-group"
          style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <input
            type="text"
            placeholder="Search by Student ID, course code, advisor name or GUC email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ flex: '1 1 auto', minWidth: 520, width: '100%' }}
          />
          <button type="submit" className="btn-secondary" style={{ flex: '0 0 auto', whiteSpace: 'nowrap' }}>
            Search
          </button>
        </div>

        <div className="filter-group" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="btn-secondary all-filters-btn" onClick={handleOpenFilterModal}>
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

      {/* Active filter chips */}
      {(searchQuery || selectedAdvisor || selectedStatuses.length > 0 || dateFrom || dateTo) && (
        <div className="active-filters-bar">
          <span className="active-filters-label">Active Filters:</span>
          {searchQuery && (
            <span className="filter-chip">
              Search: {searchQuery}
              <button type="button" onClick={() => { setSearchQuery(''); fetchRequests(); }}>×</button>
            </span>
          )}
          {selectedAdvisor && (
            <span className="filter-chip">
              Advisor: {advisors.find((a) => a._id === selectedAdvisor)?.user?.fullName || 'Selected'}
              <button type="button" onClick={() => setSelectedAdvisor('')}>×</button>
            </span>
          )}
          {selectedStatuses.map((s) => (
            <span key={s} className="filter-chip">
              Status: {s}
              <button type="button" onClick={() => setSelectedStatuses(selectedStatuses.filter((x) => x !== s))}>×</button>
            </span>
          ))}
          {dateFrom && (
            <span className="filter-chip">
              From: {dateFrom}
              <button type="button" onClick={() => setDateFrom('')}>×</button>
            </span>
          )}
          {dateTo && (
            <span className="filter-chip">
              To: {dateTo}
              <button type="button" onClick={() => setDateTo('')}>×</button>
            </span>
          )}
          <button
            type="button"
            className="clear-all-filters"
            onClick={() => {
              setSearchQuery('');
              setSelectedAdvisor('');
              setSelectedStatuses([]);
              setDateFrom('');
              setDateTo('');
            }}
          >
            Clear All
          </button>
        </div>
      )}

      {error && <div className="admin-alert-error">{error}</div>}

      {/* Table */}
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Advisor</th>
              <th>Course</th>
              <th>Reason</th>
              <th>Submitted</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" className="text-center">Loading requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="6" className="text-center">No mandatory-course removal requests found.</td></tr>
            ) : (
              requests.map((req) => {
                const isPending = req.status === 'PENDING';

                return (
                  <tr
                    key={req.id}
                    className={isPending ? 'clickable-row' : 'disabled-row'}
                    onClick={() => { if (isPending) openReview(req); }}
                    title={isPending ? 'Click to Review Request' : 'Request already processed'}
                  >
                    <td>
                      <strong>{req.student?.fullName || 'N/A'}</strong>
                      <span className="sub-text">{req.student?.studentId}</span>
                      {isPending ? (
                        <span className="click-review-hint">Click to Review Request</span>
                      ) : (
                        <span className="processed-hint">Processed</span>
                      )}
                    </td>
                    <td>
                      {req.advisor?.fullName || 'N/A'}
                      {req.advisor?.gucEmail && (
                        <span className="sub-text">{req.advisor.gucEmail}</span>
                      )}
                    </td>
                    <td>
                      <strong>{req.course?.courseCode || '—'}</strong>
                      <span className="sub-text">{req.course?.courseName}</span>
                    </td>
                    <td title={REMOVAL_REASON_LABELS[req.reason] || req.reason}>
                      <span
                        style={{
                          display: 'inline-block',
                          maxWidth: 220,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {REMOVAL_REASON_LABELS[req.reason] || req.reason || '—'}
                      </span>
                    </td>
                    <td>{req.submittedAt ? new Date(req.submittedAt).toLocaleDateString() : '—'}</td>
                    <td>
                      <span className={`status-badge status-${req.status?.toLowerCase()}`}>
                        {req.status}
                      </span>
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
              <h3>Filter Mandatory-Course Removal Requests</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
            </div>

            <div className="filter-checklist-container">
              {/* Advisor */}
              <div className="filter-section-block">
                <span className="filter-section-heading">Advisor</span>
                <select
                  value={modalAdvisor}
                  onChange={(e) => setModalAdvisor(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                >
                  <option value="">All Advisors</option>
                  {advisors.map((adv) => (
                    <option key={adv._id} value={adv._id}>
                      {adv.user?.fullName || adv.user?.email || 'Advisor'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status */}
              <div className="filter-section-block">
                <span className="filter-section-heading">Request Status</span>
                <div className="filter-checkbox-list">
                  {STATUS_OPTIONS.map((s) => (
                    <label key={s} className="filter-checkbox-item">
                      <input
                        type="checkbox"
                        checked={modalStatuses.includes(s)}
                        onChange={() => toggleMultiSelect(modalStatuses, setModalStatuses, s)}
                      />
                      <span>{s}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Date range */}
              <div className="filter-section-block">
                <span className="filter-section-heading">Submission Date</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ flex: 1 }}>
                    <label className="review-meta-label" style={{ fontSize: 11 }}>From</label>
                    <input
                      type="date"
                      value={modalDateFrom}
                      onChange={(e) => setModalDateFrom(e.target.value)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="review-meta-label" style={{ fontSize: 11 }}>To</label>
                    <input
                      type="date"
                      value={modalDateTo}
                      onChange={(e) => setModalDateTo(e.target.value)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="admin-modal-actions">
              <button type="button" className="btn-secondary" onClick={handleClearModalFilters}>
                Clear All
              </button>
              <button type="button" className="btn-primary" onClick={handleSaveModalFilters}>
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review & Decision Modal */}
      {activeModalRequest && (
        <div className="admin-modal-backdrop" onClick={() => setActiveModalRequest(null)}>
          <div className="admin-modal-card review-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <div>
                <h3>Review Mandatory Course Removal</h3>
              </div>
              <button type="button" className="close-modal-x" onClick={() => setActiveModalRequest(null)}>×</button>
            </div>

            <div className="review-modal-body">
              <div className="review-meta-grid">
                <div className="review-meta-item">
                  <span className="review-meta-label">Student Name</span>
                  <span className="review-meta-value">{activeModalRequest.student?.fullName || 'N/A'}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Student ID</span>
                  <span className="review-meta-value">{activeModalRequest.student?.studentId || 'N/A'}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Requesting Advisor</span>
                  <span className="review-meta-value">{activeModalRequest.advisor?.fullName || 'N/A'}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Advisor Email</span>
                  <span className="review-meta-value">{activeModalRequest.advisor?.gucEmail || '—'}</span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Course</span>
                  <span className="review-meta-value">
                    {activeModalRequest.course?.courseCode} — {activeModalRequest.course?.courseName}
                  </span>
                </div>
                <div className="review-meta-item">
                  <span className="review-meta-label">Submitted</span>
                  <span className="review-meta-value">
                    {activeModalRequest.submittedAt
                      ? new Date(activeModalRequest.submittedAt).toLocaleString()
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="review-section-block">
                <span className="review-section-title">Reason Provided by Advisor</span>
                <div
                  style={{
                    padding: '10px 12px',
                    background: '#f8fafc',
                    borderRadius: 6,
                    border: '1px solid #e2e8f0',
                    fontSize: 13,
                  }}
                >
                  {REMOVAL_REASON_LABELS[activeModalRequest.reason] || activeModalRequest.reason || '—'}
                </div>
              </div>

              {activeModalRequest.responseNote && activeModalRequest.status !== 'PENDING' && (
                <div className="review-section-block">
                  <span className="review-section-title">Previous Response Note</span>
                  <div
                    style={{
                      padding: '10px 12px',
                      background: '#fffbeb',
                      borderRadius: 6,
                      border: '1px solid #fef3c7',
                      fontSize: 13,
                    }}
                  >
                    {activeModalRequest.responseNote}
                  </div>
                </div>
              )}

              {activeModalRequest.status === 'PENDING' && (
                <div className="review-section-block">
                  <label className="review-section-title" htmlFor="mandatory-response-note">
                    Coordinator Response / Justification Note
                  </label>
                  <textarea
                    id="mandatory-response-note"
                    rows="3"
                    placeholder="Provide the rationale for approving or rejecting this request..."
                    value={responseNote}
                    onChange={(e) => setResponseNote(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="admin-modal-actions review-modal-actions-bar">
              <button type="button" className="btn-secondary" onClick={() => setActiveModalRequest(null)}>
                Cancel
              </button>
              {activeModalRequest.status === 'PENDING' && (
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
              )}
            </div>
          </div>
        </div>
      )}

      {/* Alert / Confirm dialog */}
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