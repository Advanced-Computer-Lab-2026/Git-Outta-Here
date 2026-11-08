import React, { useEffect, useState } from 'react';
import { advisorService } from '../../services/advisorService';
import '../../components/common/ExtraHours/extraHours.css';

export default function AdvisorExtraHoursRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]);
  const [studentRecords, setStudentRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDecisions, setSelectedDecisions] = useState([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalDecisions, setModalDecisions] = useState([]);

  // Modal State for Submitting New Extra Hours Request
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedTermId, setSelectedTermId] = useState('');
  const [requestedCourses, setRequestedCourses] = useState([]); // [{ courseId, courseCode, courseName, creditHours, isRepeated }]
  const [courseSearch, setCourseSearch] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Confirmation & Alert Popup Dialog State
  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });

  const showAlert = (title, message) => {
    setDialogState({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  };

  const showConfirm = (title, message, onConfirm) => {
    setDialogState({ isOpen: true, title, message, type: 'confirm', onConfirm });
  };

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError(null);
      const [res, studentsRes, coursesRes, termsRes] = await Promise.all([
        advisorService.getExtraHoursRequests ? advisorService.getExtraHoursRequests() : Promise.resolve([]),
        advisorService.getAdvisorStudents ? advisorService.getAdvisorStudents() : Promise.resolve([]),
        advisorService.getCourses ? advisorService.getCourses() : Promise.resolve([]),
        advisorService.getAcademicTerms ? advisorService.getAcademicTerms() : Promise.resolve([])
      ]);

      let dataList = Array.isArray(res) ? res : (res?.data || []);
      setStudents(Array.isArray(studentsRes) ? studentsRes : (studentsRes?.data || []));
      setCourses(Array.isArray(coursesRes) ? coursesRes : (coursesRes?.data || []));
      setAcademicTerms(Array.isArray(termsRes) ? termsRes : (termsRes?.data || []));

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        dataList = dataList.filter(req =>
          req.student?.studentId?.toLowerCase().includes(q) ||
          req.student?.user?.fullName?.toLowerCase().includes(q)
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
      setError(err.message || 'Failed to fetch extra-hours requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [searchQuery, selectedDecisions]);

  useEffect(() => {
    if (!selectedStudentId) {
      setStudentRecords([]);
      setRequestedCourses([]);
      return;
    }
    const fetchStudentTranscript = async () => {
      try {
        const res = advisorService.getStudentTranscript ? await advisorService.getStudentTranscript(selectedStudentId) : { data: [] };
        setStudentRecords(Array.isArray(res) ? res : (res?.data || []));
      } catch (err) {
        console.error('Failed to load student transcript', err);
        setStudentRecords([]);
      }
    };
    fetchStudentTranscript();
    setRequestedCourses([]);
  }, [selectedStudentId]);

  const handleOpenCreateModal = () => {
    setSelectedStudentId('');
    setSelectedTermId(academicTerms[0]?._id || '');
    setRequestedCourses([]);
    setStudentRecords([]);
    setIsModalOpen(true);
  };

  const handleAddCourse = (course) => {
    if (requestedCourses.some(rc => rc.courseId === course._id)) return;
    const currentTotalHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);
    const addedHours = course.creditHours || 4;

    if (currentTotalHours + addedHours > 34) {
      showAlert('Absolute Ceiling Exceeded', 'Total requested extra hours cannot exceed the absolute 34-hour ceiling.');
      return;
    }

    setRequestedCourses([
      ...requestedCourses,
      {
        courseId: course._id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        creditHours: addedHours,
        isRepeated: false
      }
    ]);
  };

  const handleRemoveCourse = (courseId) => {
    setRequestedCourses(requestedCourses.filter(rc => rc.courseId !== courseId));
  };

  const handleToggleRepeat = (courseId) => {
    setRequestedCourses(requestedCourses.map(rc => {
      if (rc.courseId === courseId) {
        return { ...rc, isRepeated: !rc.isRepeated };
      }
      return rc;
    }));
  };

  const executeSubmitRequest = async () => {
    try {
      setActionLoading(true);
      const payload = {
        studentId: selectedStudentId,
        termId: selectedTermId,
        requestedCourses: requestedCourses.map(rc => ({
          courseId: rc.courseId,
          isRepeated: rc.isRepeated
        }))
      };

      if (typeof advisorService.createExtraHoursRequest === 'function') {
        await advisorService.createExtraHoursRequest(payload);
      } else {
        const token = localStorage.getItem('token');
        const res = await fetch('/api/extra-hours', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || 'Failed to submit extra hours request');
      }

      setIsModalOpen(false);
      fetchRequests();
    } catch (err) {
      showAlert('Error', err.message || 'Failed to submit extra hours request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitRequestClick = (e) => {
    e.preventDefault();
    if (!selectedStudentId || !selectedTermId || requestedCourses.length === 0) {
      showAlert('Validation Error', 'Please select an advising student, academic term, and add at least one course.');
      return;
    }

    const totalHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);
    if (totalHours > 34) {
      showAlert('Validation Error', 'Total requested hours exceed 34.');
      return;
    }

    // Trigger confirmation popup before submitting
    showConfirm(
      'Submit Extra Hours Petition',
      `Are you sure you want to submit this extra credit hours petition for ${totalHours} total credit hours?`,
      executeSubmitRequest
    );
  };

  const totalCalculatedCost = requestedCourses.reduce((sum, rc) => {
    const rate = rc.isRepeated ? 1000 : 800;
    return sum + (rc.creditHours * rate);
  }, 0);

  const totalCalculatedHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);
  const activeFiltersCount = selectedDecisions.length;

  const filteredCatalogCourses = courses.filter(c =>
    c.courseCode?.toLowerCase().includes(courseSearch.toLowerCase()) ||
    c.courseName?.toLowerCase().includes(courseSearch.toLowerCase())
  );

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Extra Credit Hours Requests</h2>
          <p>Submit and track petitions for extra credit hours for your advising students.</p>
        </div>
        <button type="button" className="btn-primary" onClick={handleOpenCreateModal}>
          + Request Extra Hours
        </button>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); fetchRequests(); }} className="extra-hours-toolbar">
        <div className="search-input-group">
          <input
            type="text"
            placeholder="Search by student ID or name..."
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
              <th>Term</th>
              <th>Requested Hours</th>
              <th>Itemized Cost</th>
              <th>Decision Status</th>
              <th>Coordinator Response</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" className="text-center">Loading requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="6" className="text-center">No extra-hours requests submitted.</td></tr>
            ) : (
              requests.map((req) => {
                const isPending = req.status === 'PENDING';
                return (
                  <tr key={req._id} className={!isPending ? 'disabled-row' : ''}>
                    <td>
                      <strong>{req.student?.user?.fullName || 'N/A'}</strong>
                      <span className="sub-text">{req.student?.studentId}</span>
                      {!isPending && <span className="processed-hint">Processed</span>}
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

      {/* Filter Modal */}
      {isFilterModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsFilterModalOpen(false)}>
          <div className="admin-modal-card filter-popup-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <h3>Filter Extra Hours Requests</h3>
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

      {/* Create Request Modal */}
      {isModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="admin-modal-card" style={{ width: '840px', maxWidth: '95vw', padding: '20px' }} onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header" style={{ marginBottom: '14px' }}>
              <h3>Request Extra Credit Hours (Req. 83)</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsModalOpen(false)}>×</button>
            </div>

            <form onSubmit={handleSubmitRequestClick} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label className="review-meta-label">Advising Student</label>
                  <select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '13px' }}
                    required
                  >
                    <option value="">-- Choose Advising Student --</option>
                    {students.map((st) => (
                      <option key={st._id} value={st._id}>
                        {st.user?.fullName || st.fullName} ({st.studentId})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label className="review-meta-label">Academic Term</label>
                  <select
                    value={selectedTermId}
                    onChange={(e) => setSelectedTermId(e.target.value)}
                    style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '13px' }}
                    required
                  >
                    <option value="">-- Choose Term --</option>
                    {academicTerms.map((t) => (
                      <option key={t._id} value={t._id}>{t.name || t.termName}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f7f7f5', padding: '10px 14px', borderRadius: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: '650' }}>Pricing Rules: New courses = EGP 800/hr | Repeated courses = EGP 1,000/hr</span>
                <span className="badge-hours" style={{ fontSize: '11px' }}>
                  Total: {totalCalculatedHours} hrs | EGP {totalCalculatedCost}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', minHeight: '260px' }}>
                <div style={{ border: '1px solid var(--admin-border)', borderRadius: '8px', padding: '12px', background: '#fafaf8', display: 'flex', flexDirection: 'column' }}>
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '650' }}>Course Catalog</h4>
                  <input
                    type="text"
                    placeholder="Search courses..."
                    value={courseSearch}
                    onChange={(e) => setCourseSearch(e.target.value)}
                    style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--admin-border)', marginBottom: '10px', fontSize: '12px', background: '#fff' }}
                  />
                  <div style={{ flex: 1, overflowY: 'auto', maxHeight: '190px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {filteredCatalogCourses.map((c) => (
                      <div key={c._id} style={{ padding: '8px 10px', background: '#fff', border: '1px solid var(--admin-border)', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <strong style={{ fontSize: '12px', display: 'block' }}>{c.courseCode}</strong>
                          <span style={{ fontSize: '10px', color: 'var(--admin-muted)' }}>{c.courseName} • {c.creditHours || 4} cr</span>
                        </div>
                        <button type="button" className="btn-secondary" style={{ padding: '3px 8px', fontSize: '10px' }} onClick={() => handleAddCourse(c)}>+ Add</button>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ border: '1px solid var(--admin-border)', borderRadius: '8px', padding: '12px', background: '#fff', display: 'flex', flexDirection: 'column' }}>
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '650' }}>Requested Courses ({requestedCourses.length})</h4>
                  <div style={{ flex: 1, overflowY: 'auto', maxHeight: '220px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {requestedCourses.length === 0 ? (
                      <div style={{ border: '2px dashed var(--admin-border)', borderRadius: '6px', padding: '20px 10px', textAlign: 'center', color: 'var(--admin-muted)', fontSize: '11px', marginTop: '20px' }}>
                        Click <strong>+ Add</strong> from the catalog.
                      </div>
                    ) : (
                      requestedCourses.map((rc) => (
                        <div key={rc.courseId} style={{ padding: '8px 10px', background: 'var(--admin-surface-tint)', border: '1px solid var(--admin-border)', borderRadius: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: '12px' }}>{rc.courseCode} ({rc.creditHours} cr)</strong>
                            <button type="button" onClick={() => handleRemoveCourse(rc.courseId)} style={{ background: 'transparent', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '12px', fontWeight: '650' }}>Remove</button>
                          </div>
                          <label style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                            <input type="checkbox" checked={rc.isRepeated} onChange={() => handleToggleRepeat(rc.courseId)} />
                            Is Repeated Course (EGP 1,000 / hr)
                          </label>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="admin-modal-actions" style={{ marginTop: '10px' }}>
                <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={actionLoading}>
                  {actionLoading ? 'Submitting...' : 'Submit Extra Hours Petition'}
                </button>
              </div>
            </form>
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