import React, { useEffect, useState, useCallback } from 'react';
import { advisorService } from '../../services/advisorService';
import ExtraHoursDecisionHistory from '../../components/extraHours/ExtraHoursDecisionHistory';
import '../../components/common/ExtraHours/extraHours.css';

export default function AdvisorExtraHoursRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]);
  const [studentRecords, setStudentRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedHistoryRequest, setSelectedHistoryRequest] = useState(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDecisions, setSelectedDecisions] = useState([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalDecisions, setModalDecisions] = useState([]);

  // Workspace View Mode: 'LIST' vs 'CREATE'
  const [viewMode, setViewMode] = useState('LIST'); // 'LIST' | 'CREATE'
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedTermId, setSelectedTermId] = useState('');
  const [requestedCourses, setRequestedCourses] = useState([]); 
  const [courseSearch, setCourseSearch] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Confirmation & Alert Popup Dialog State
  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });

  // Req. 96: Advisor Withdraw Petition State
  const [withdrawingRequest, setWithdrawingRequest] = useState(null);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);

  const handleOpenWithdrawModal = (req) => {
    setWithdrawingRequest(req);
    setWithdrawReason('');
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawingRequest) return;
    setWithdrawLoading(true);
    try {
      await advisorService.withdrawExtraHoursRequest(withdrawingRequest._id, withdrawReason);
      showAlert('Petition Withdrawn', `Extra-hours request for ${withdrawingRequest.student?.user?.fullName || 'the student'} has been withdrawn successfully.`);
      setWithdrawingRequest(null);
      fetchRequests();
    } catch (err) {
      showAlert('Withdrawal Failed', err.response?.data?.message || err.message || 'Failed to withdraw extra-hours petition');
    } finally {
      setWithdrawLoading(false);
    }
  };

  const showAlert = (title, message) => {
    setDialogState({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  };

  const showConfirm = (title, message, onConfirm) => {
    setDialogState({ isOpen: true, title, message, type: 'confirm', onConfirm });
  };

  const fetchRequests = useCallback(async () => {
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
  }, [searchQuery, selectedDecisions]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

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

  // Selected student profile lookup
  const selectedStudentObj = students.find(st => st._id === selectedStudentId);

  // Compute student-specific maximum allowed credit hours (matching backend controller logic)
  const calculateStudentMaxAllowance = (student) => {
    const sem = student?.currentSemester || 5;
    let standardAllowance = 30;
    if (sem <= 4) standardAllowance = 34;
    else if (sem <= 6) standardAllowance = 30;
    else if (sem === 7) standardAllowance = 28;
    else standardAllowance = 24;

    const isGraduatingWithinOneYear = sem >= 9;
    const maxAllowed = isGraduatingWithinOneYear ? 34 : Math.min(34, standardAllowance + 3);
    return { standardAllowance, maxAllowed, isGraduatingWithinOneYear };
  };

  const studentAllowanceInfo = selectedStudentObj ? calculateStudentMaxAllowance(selectedStudentObj) : { standardAllowance: 30, maxAllowed: 34, isGraduatingWithinOneYear: false };
  // Set of attempted course codes for automatic repetition detection
  const attemptedCourseCodes = new Set(
    studentRecords.map(r => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null)).filter(Boolean)
  );

  // Set of successfully passed course codes (excluded from course catalog)
  const passedCourseCodes = new Set(
    studentRecords
      .filter(r => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF'].includes(r.grade?.toUpperCase()))
      .map(r => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))
      .filter(Boolean)
  );

  const handleOpenCreateWorkspace = () => {
    setSelectedStudentId('');
    setSelectedTermId(academicTerms[0]?._id || '');
    setRequestedCourses([]);
    setStudentRecords([]);
    setCourseSearch('');
    setViewMode('CREATE');
  };

  const handleAddCourse = (course) => {
    if (!selectedStudentId) {
      showAlert('Selection Required', 'Please select an advising student first before adding courses.');
      return;
    }
    if (requestedCourses.some(rc => rc.courseId === course._id)) return;
    const currentTotalHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);
    const addedHours = course.creditHours || 4;

    if (currentTotalHours + addedHours > studentAllowanceInfo.maxAllowed) {
      showAlert(
        'Credit Limit Exceeded',
        studentAllowanceInfo.isGraduatingWithinOneYear
          ? `Students graduating within one year cannot exceed the absolute 34 total credit hours limit (requested total: ${currentTotalHours + addedHours} hrs).`
          : `Semester ${selectedStudentObj?.currentSemester || 5} student has a standard allowance of ${studentAllowanceInfo.standardAllowance} hrs and may add at most 3 extra hours (maximum allowed: ${studentAllowanceInfo.maxAllowed} hrs, requested total: ${currentTotalHours + addedHours} hrs).`
      );
      return;
    }

    const isRepeated = attemptedCourseCodes.has(course.courseCode);

    setRequestedCourses([
      ...requestedCourses,
      {
        courseId: course._id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        creditHours: addedHours,
        isRepeated
      }
    ]);
  };

  const handleRemoveCourse = (courseId) => {
    setRequestedCourses(requestedCourses.filter(rc => rc.courseId !== courseId));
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

      setViewMode('LIST');
      fetchRequests();
    } catch (err) {
      showAlert('Error', err.response?.data?.message || err.message || 'Failed to submit extra hours request');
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
    if (totalHours > studentAllowanceInfo.maxAllowed) {
      showAlert(
        'Validation Error',
        `Total requested hours (${totalHours} hrs) exceed the maximum allowed limit of ${studentAllowanceInfo.maxAllowed} hrs for this student.`
      );
      return;
    }

    showConfirm(
      'Submit Extra Hours Petition',
      `Are you sure you want to submit this extra credit hours petition for ${totalHours} total credit hours (Max allowed: ${studentAllowanceInfo.maxAllowed} hrs)?`,
      executeSubmitRequest
    );
  };

  const totalCalculatedCost = requestedCourses.reduce((sum, rc) => {
    const rate = rc.isRepeated ? 1000 : 800;
    return sum + (rc.creditHours * rate);
  }, 0);

  const totalCalculatedHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);
  const activeFiltersCount = selectedDecisions.length;

  // Course Catalog Filter: Show unattended or failed courses ONLY (exclude successfully passed courses)
  // Course Catalog Filter: Exclude successfully passed courses AND any course currently added to requested courses
  const requestedCourseIds = new Set(requestedCourses.map(rc => rc.courseId));
  const requestedCourseCodes = new Set(requestedCourses.map(rc => rc.courseCode));

  const filteredCatalogCourses = courses.filter(c => {
    const matchesSearch = c.courseCode?.toLowerCase().includes(courseSearch.toLowerCase()) ||
                          c.courseName?.toLowerCase().includes(courseSearch.toLowerCase());
    const isPassed = passedCourseCodes.has(c.courseCode);
    const isAlreadyRequested = requestedCourseIds.has(c._id) || requestedCourseCodes.has(c.courseCode);
    return matchesSearch && !isPassed && !isAlreadyRequested;
  });

  // CREATE WORKSPACE VIEW
  if (viewMode === 'CREATE') {
    return (
      <div className="extra-hours-container" style={{ gap: '12px' }}>
        <div className="extra-hours-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
          <div>
            <h2 style={{ fontSize: '18px', margin: '0 0 2px 0' }}>Request Extra Credit Hours Workspace</h2>
            <p style={{ fontSize: '12px', margin: 0 }}>
              {selectedStudentObj
                ? `Student Semester: ${selectedStudentObj.currentSemester || 5} | Standard Allowance: ${studentAllowanceInfo.standardAllowance} hrs | Max Allowed: ${studentAllowanceInfo.maxAllowed} hrs`
                : 'Select an advising student to view credit limits.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button type="button" className="btn-secondary" onClick={() => setViewMode('LIST')}>Cancel / Back</button>
            <button type="button" className="btn-primary" onClick={handleSubmitRequestClick} disabled={actionLoading}>
              {actionLoading ? 'Submitting...' : 'Submit Petition'}
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '8px' }}>
          <div className="form-group grad-field-group" style={{ margin: 0 }}>
            <label className="review-meta-label" style={{ fontSize: '11px' }}>Advising Student</label>
            <select
              className="grad-select-control"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              required
              style={{ padding: '8px 10px', fontSize: '12px' }}
            >
              <option value="">-- Choose Advising Student --</option>
              {students.map((st) => (
                <option key={st._id} value={st._id}>
                  {st.user?.fullName || st.fullName} ({st.studentId}) — Sem {st.currentSemester || 5}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group grad-field-group" style={{ margin: 0 }}>
            <label className="review-meta-label" style={{ fontSize: '11px' }}>Academic Term</label>
            <select
              className="grad-select-control"
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              required
              style={{ padding: '8px 10px', fontSize: '12px' }}
            >
              <option value="">-- Choose Term --</option>
              {academicTerms.map((t) => (
                <option key={t._id} value={t._id}>{t.name || t.termName}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="active-term-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="active-term-label">Catalog filtered to unattended/failed courses for selected student.</span>
          <span className="badge-hours">
            Total: {totalCalculatedHours} / {studentAllowanceInfo.maxAllowed} hrs max | EGP {totalCalculatedCost.toLocaleString()}
          </span>
        </div>

        <div className="grad-modal-split-grid" style={{ minHeight: '320px' }}>
          <div className="course-bank-panel">
            <h4>Unattended / Failed Courses Catalog</h4>
            <input
              type="text"
              className="grad-search-input"
              placeholder="Search catalog..."
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
            />
            <div className="course-list-scroll" style={{ maxHeight: '240px' }}>
              {!selectedStudentId ? (
                <p className="bank-placeholder" style={{ marginTop: '40px' }}>Select an advising student above first.</p>
              ) : filteredCatalogCourses.length === 0 ? (
                <p className="bank-placeholder" style={{ marginTop: '40px' }}>No unattended or failed courses found.</p>
              ) : (
                filteredCatalogCourses.map((c) => (
                  <div key={c._id} className="catalog-course-card">
                    <div>
                      <strong>{c.courseCode}</strong>
                      <span className="sub-text">{c.courseName} • {c.creditHours || 4} cr</span>
                    </div>
                    <button type="button" className="btn-secondary btn-sm-action" onClick={() => handleAddCourse(c)}>+ Add</button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mapped-term-panel">
            <h4>Requested Courses ({requestedCourses.length})</h4>
            <div className="course-list-scroll" style={{ maxHeight: '260px' }}>
              {requestedCourses.length === 0 ? (
                <div className="mapped-empty-box" style={{ padding: '30px 16px', marginTop: '10px' }}>
                  Click <strong>+ Add</strong> from the catalog.
                </div>
              ) : (
                requestedCourses.map((rc) => {
                  const rate = rc.isRepeated ? 1000 : 800;
                  return (
                    <div key={rc.courseId} className="mapped-course-card" style={{ padding: '8px 12px', background: '#fff', border: '1px solid var(--admin-border)', borderRadius: '6px', marginBottom: '6px' }}>
                      <div className="mapped-course-header">
                        <strong>{rc.courseCode} ({rc.creditHours} cr)</strong>
                        <button type="button" className="remove-course-btn" onClick={() => handleRemoveCourse(rc.courseId)} style={{ background: '#fce8e6', color: '#c5221f', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>Remove</button>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '11px' }}>
                        <span className={`status-badge ${rc.isRepeated ? 'status-rejected' : 'status-accepted'}`} style={{ fontSize: '10px', padding: '2px 6px' }}>
                          {rc.isRepeated ? 'Repeated Course (EGP 1,000/hr)' : 'New Course (EGP 800/hr)'}
                        </span>
                        <strong style={{ color: 'var(--admin-ink)' }}>EGP {rc.creditHours * rate}</strong>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {dialogState.isOpen && (
          <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
            <div className="admin-modal-card alert-modal-card" onClick={(e) => e.stopPropagation()}>
              <h3>{dialogState.title}</h3>
              <p>{dialogState.message}</p>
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

  // LIST VIEW
  return (
    <div className="extra-hours-container" style={{ gap: '14px' }}>
      <div className="extra-hours-header" style={{ marginBottom: '0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h2>Extra Credit Hours Requests</h2>
          <p>Submit and track petitions for extra credit hours for your advising students.</p>
        </div>
        <button type="button" className="btn-primary" onClick={handleOpenCreateWorkspace}>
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
          <button type="button" className="btn-secondary all-filters-btn" onClick={() => { setModalDecisions([...selectedDecisions]); setIsFilterModalOpen(true); }}>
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
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" className="text-center">Loading requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr>
                <td colSpan="7">
                  <div className="empty-state-box">
                    <p style={{ margin: '0 0 10px 0' }}>No extra-hours requests submitted matching your criteria.</p>
                    <button type="button" className="btn-primary" onClick={handleOpenCreateWorkspace}>
                      Request Extra Hours Now
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              requests.map((req) => {
                const isPending = req.status === 'PENDING';
                return (
                  <tr key={req._id} className={!isPending ? 'disabled-row' : ''}>
                    <td>
                      <strong>{req.student?.user?.fullName || 'N/A'}</strong>
                      <span className="sub-text">ID: {req.student?.studentId}</span>
                      {!isPending && <span className="processed-hint">Processed</span>}
                    </td>
                    <td>{req.term?.name || 'Current Term'}</td>
                    <td>
                      <span className="badge-hours">{req.requestedCreditHours} hrs</span>
                    </td>
                    <td>
                      <strong>EGP {(req.itemizedCost?.totalCost || 0).toLocaleString()}</strong>
                      <span className="sub-text">({req.itemizedCost?.subtotals?.length || 0} courses)</span>
                    </td>
                    <td>
                      <span className={`status-badge status-${req.status?.toLowerCase()}`}>
                        {req.status}
                      </span>
                    </td>
                    <td>
                      {req.coordinatorResponse || (
                        req.status === 'WITHDRAWN' ? 'Withdrawn before review' :
                        req.status === 'CANCELLED' ? 'Cancelled before review' :
                        'Pending review'
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedHistoryRequest(req)}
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
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => handleOpenWithdrawModal(req)}
                            style={{
                              background: '#FFFFFF',
                              color: '#DC2626',
                              border: '1px solid #FECACA',
                              borderRadius: 6,
                              padding: '4px 10px',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              transition: 'background 0.15s ease'
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF2F2'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; }}
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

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

      {dialogState.isOpen && (
        <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
          <div className="admin-modal-card alert-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>{dialogState.title}</h3>
            <p>{dialogState.message}</p>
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

      {/* Requirement 96: Advisor Withdraw Confirmation Modal */}
      {withdrawingRequest && (
        <div className="admin-modal-backdrop" onClick={() => setWithdrawingRequest(null)}>
          <div
            className="admin-modal-card"
            style={{ maxWidth: 480, borderRadius: 12, padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', color: '#0F172A', fontWeight: 650 }}>
              Withdraw Overload Petition?
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
              Are you sure you want to withdraw this extra-hours petition for{' '}
              <strong>{withdrawingRequest.student?.user?.fullName || 'the student'}</strong> (
              +{withdrawingRequest.requestedCreditHours} credit hours, EGP {withdrawingRequest.itemizedCost?.totalCost?.toLocaleString() || 0}
              )? This will cancel the petition before coordinator evaluation and cannot be undone.
            </p>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                Reason for Withdrawal (Optional)
              </label>
              <textarea
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder="e.g., Student revised schedule course selections..."
                rows={3}
                style={{
                  width: '100%',
                  borderRadius: 6,
                  border: '1px solid #CBD5E1',
                  padding: '8px 12px',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                  fontFamily: 'inherit'
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={withdrawLoading}
                onClick={() => setWithdrawingRequest(null)}
                style={{ borderRadius: 6, padding: '8px 16px', fontSize: '13px' }}
              >
                Keep Petition
              </button>
              <button
                type="button"
                disabled={withdrawLoading}
                onClick={handleConfirmWithdraw}
                style={{
                  background: '#DC2626',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: 6,
                  padding: '8px 18px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: withdrawLoading ? 'not-allowed' : 'pointer',
                  opacity: withdrawLoading ? 0.75 : 1
                }}
              >
                {withdrawLoading ? 'Withdrawing...' : 'Withdraw Petition'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Requirement 95: Decision & Status History Modal for Academic Advisor */}
      {selectedHistoryRequest && (
        <ExtraHoursDecisionHistory
          isModal={true}
          requestId={selectedHistoryRequest._id}
          request={selectedHistoryRequest}
          onClose={() => setSelectedHistoryRequest(null)}
          userRole="ADVISOR"
        />
      )}
    </div>
  );
}