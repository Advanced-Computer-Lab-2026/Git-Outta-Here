import React, { useEffect, useRef, useState } from 'react';
import { mandatoryCourseService } from '../../services/mandatoryCourseService';
// import '../..components/common/ExtraHours/ExtraHoursRequestsPage.css';

const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED'];
const KEBAB_PANEL_WIDTH = 180; // keep in sync with .kebab-dropdown-panel width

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

  // Kebab menu — { id, rect } of the clicked trigger button
  const [openMenu, setOpenMenu] = useState(null); // { id, top, left } | null
  const menuPanelRef = useRef(null);
  const menuTriggerRef = useRef(null);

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

  // Close kebab menu on outside click
  useEffect(() => {
    if (!openMenu) return undefined;
    const handler = (e) => {
      const inTrigger = menuTriggerRef.current && menuTriggerRef.current.contains(e.target);
      const inPanel = menuPanelRef.current && menuPanelRef.current.contains(e.target);
      if (!inTrigger && !inPanel) setOpenMenu(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [openMenu]);

  // Close kebab menu on scroll/resize so the fixed-positioned panel
  // doesn't drift away from its trigger button.
  useEffect(() => {
    if (!openMenu) return undefined;
    const close = () => setOpenMenu(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [openMenu]);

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

  const handleApproveWithConfirmation = (req) => {
    setOpenMenu(null);
    showConfirm(
      'Approve Request',
      `Approve the mandatory course removal request for ${req.course?.courseCode} (${req.student?.user?.fullName || req.student?.studentId})?`,
      () => handleDecisionAction(req.id, 'APPROVED', 'Approved via quick action menu')
    );
  };

  const handleRejectWithConfirmation = (req) => {
    setOpenMenu(null);
    showConfirm(
      'Reject Request',
      `Reject the mandatory course removal request for ${req.course?.courseCode} (${req.student?.user?.fullName || req.student?.studentId})?`,
      () => handleDecisionAction(req.id, 'REJECTED', 'Rejected via quick action menu')
    );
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
          <p>Review advisor petitions to drop a mandatory course. Click a pending row or use the action menu to process.</p>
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
              <th className="text-right" style={{ width: '90px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" className="text-center">Loading requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="7" className="text-center">No mandatory-course removal requests found.</td></tr>
            ) : (
              requests.map((req) => {
                const isPending = req.status === 'PENDING';
                const isMenuOpen = openMenu?.id === req.id;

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
                    <td title={req.reason}>
                      <span
                        style={{
                          display: 'inline-block',
                          maxWidth: 220,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {req.reason || '—'}
                      </span>
                    </td>
                    <td>{req.submittedAt ? new Date(req.submittedAt).toLocaleDateString() : '—'}</td>
                    <td>
                      <span className={`status-badge status-${req.status?.toLowerCase()}`}>
                        {req.status}
                      </span>
                    </td>
                    <td className="text-right">
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            className="kebab-trigger-btn"
                            ref={isMenuOpen ? menuTriggerRef : null}
                            onClick={(e) => {
                                e.stopPropagation();
                                if (isMenuOpen) {
                                    setOpenMenu(null);
                                    return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const PANEL_LEFT_OFFSET = 25; // ← tweak this number to shift further left
                                setOpenMenu({
                                    id: req.id,
                                    top: rect.bottom + 4,
                                    left: Math.min(
                                    rect.right - KEBAB_PANEL_WIDTH - PANEL_LEFT_OFFSET,
                                    window.innerWidth - KEBAB_PANEL_WIDTH - 8
                                    ),
                                });
                            }}
                            title="Actions"
                            aria-haspopup="menu"
                            aria-expanded={isMenuOpen}
                          >
                            ⋮
                          </button>

                          {isMenuOpen && (
                            <div
                              ref={menuPanelRef}
                              className="kebab-dropdown-panel"
                              style={{
                                position: 'fixed',
                                top: openMenu.top,
                                left: openMenu.left,
                                zIndex: 3000,
                              }}
                            >
                              <button
                                type="button"
                                className="kebab-dropdown-item"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenu(null);
                                  openReview(req);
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
                        </>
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

      {/* All Filters Modal — every filter lives here now */}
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

      {/* Review & Decision Modal (unchanged) */}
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
                  {activeModalRequest.reason || '—'}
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

      {/* Alert / Confirm dialog (unchanged) */}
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