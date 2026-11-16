import React, { useEffect, useState, useCallback } from 'react';
import { advisorService } from '../../services/advisorService';
import '../../components/common/ExtraHours/extraHours.css';

export default function AdvisorExitExamRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [students, setStudents] = useState([]);
  const [graduationPlans, setGraduationPlans] = useState([]);
  const [courses, setCourses] = useState([]);
  const [studentRecords, setStudentRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states
  const [searchStudentId, setSearchStudentId] = useState('');
  const [selectedDecisions, setSelectedDecisions] = useState([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalDecisions, setModalDecisions] = useState([]);

  // Workspace View Mode: 'LIST' vs 'CREATE'
  const [viewMode, setViewMode] = useState('LIST'); // 'LIST' | 'CREATE'
  const [studentId, setStudentId] = useState('');
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseSearch, setCourseSearch] = useState('');
  const [reason, setReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });

  const showAlert = (title, message) => {
    setDialogState({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  };

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [res, plansRes, studentsRes, coursesRes] = await Promise.all([
        advisorService.getExitExamRequests ? advisorService.getExitExamRequests() : Promise.resolve([]),
        advisorService.getGraduationPlans ? advisorService.getGraduationPlans() : Promise.resolve([]),
        advisorService.getAdvisorStudents ? advisorService.getAdvisorStudents() : (advisorService.getAdvisees ? advisorService.getAdvisees() : Promise.resolve([])),
        advisorService.getCourses ? advisorService.getCourses() : Promise.resolve([])
      ]);

      let dataList = Array.isArray(res) ? res : (res?.data || []);
      const plansList = Array.isArray(plansRes) ? plansRes : (plansRes?.data || []);
      const studentsList = Array.isArray(studentsRes) ? studentsRes : (studentsRes?.data || []);
      setGraduationPlans(plansList);
      setStudents(studentsList);
      setCourses(Array.isArray(coursesRes) ? coursesRes : (coursesRes?.data || []));

      // Workflow rule: Only show students / requests for students who have a graduation plan created or being created
      const studentsWithPlans = new Set(plansList.map(p => String(p.student?._id || p.student)));
      dataList = dataList.filter(req => studentsWithPlans.has(String(req.student?._id || req.student)));

      if (searchStudentId.trim()) {
        const q = searchStudentId.trim().toLowerCase();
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
      setError(err.message || 'Failed to fetch exit exam requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [searchStudentId, selectedDecisions]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    if (!studentId) {
      setStudentRecords([]);
      setSelectedCourse(null);
      return;
    }
    const fetchStudentTranscript = async () => {
      try {
        const res = advisorService.getStudentTranscript ? await advisorService.getStudentTranscript(studentId) : { data: [] };
        setStudentRecords(Array.isArray(res) ? res : (res?.data || []));
      } catch (err) {
        console.error('Failed to load student transcript', err);
        setStudentRecords([]);
      }
    };
    fetchStudentTranscript();
    setSelectedCourse(null);
  }, [studentId]);

  // Filter students who have a graduation plan created or being created
  const studentIdsWithGradPlans = new Set(graduationPlans.map(p => String(p.student?._id || p.student)));
  const eligibleStudentsWithPlans = students.filter(st => studentIdsWithGradPlans.has(String(st._id)));

  const handleOpenCreateWorkspace = () => {
    setStudentId('');
    setSelectedCourse(null);
    setReason('');
    setCourseSearch('');
    setViewMode('CREATE');
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!studentId || !selectedCourse || !reason.trim()) {
      showAlert('Validation Error', 'Please select an advising student, pick the failed course, and provide justification.');
      return;
    }
    try {
      setActionLoading(true);
      await advisorService.createExitExamRequest({ 
        studentId, 
        courseId: selectedCourse._id || selectedCourse.courseId, 
        reason 
      });
      setViewMode('LIST');
      fetchRequests();
    } catch (err) {
      showAlert('Error', err.response?.data?.message || err.message || 'Failed to create exit exam request');
    } finally {
      setActionLoading(false);
    }
  };

  const failedCoursesList = studentRecords
    .filter(r => r.grade === 'F' || r.grade === 'FF' || r.status === 'FAILED')
    .map(r => {
      const cCode = r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null);
      const matchedCatalogCourse = courses.find(c => c.courseCode === cCode) || (typeof r.course === 'object' ? r.course : null);
      return {
        _id: matchedCatalogCourse?._id || r.courseId || r._id,
        courseCode: cCode || 'UNKNOWN',
        courseName: matchedCatalogCourse?.courseName || r.courseName || 'Failed Course',
        creditHours: matchedCatalogCourse?.creditHours || r.creditHours || 4
      };
    })
    .filter(c => c.courseCode !== 'UNKNOWN');

  const filteredFailedCourses = failedCoursesList.filter(c =>
    c.courseCode.toLowerCase().includes(courseSearch.toLowerCase()) ||
    c.courseName.toLowerCase().includes(courseSearch.toLowerCase())
  );

  const activeFiltersCount = selectedDecisions.length;

  // CREATE WORKSPACE VIEW
  if (viewMode === 'CREATE') {
    return (
      <div className="extra-hours-container" style={{ gap: '12px' }}>
        <div className="extra-hours-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
          <div>
            <h2 style={{ fontSize: '18px', margin: '0 0 2px 0' }}>New Senior Exit Exam Request Workspace</h2>
            <p style={{ fontSize: '12px', margin: 0 }}>Restricted to students with an active graduation plan created or being created.</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button type="button" className="btn-secondary" onClick={() => setViewMode('LIST')}>Cancel / Back</button>
            <button type="button" className="btn-primary" onClick={handleCreateRequest} disabled={actionLoading}>
              {actionLoading ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </div>

        <div className="form-group grad-field-group" style={{ marginBottom: '8px' }}>
          <label className="review-meta-label" style={{ fontSize: '11px' }}>Advising Student (Must have a graduation plan)</label>
          <select
            className="grad-select-control"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
            style={{ padding: '8px 10px', fontSize: '12px' }}
          >
            <option value="">-- Choose Student with Graduation Plan --</option>
            {eligibleStudentsWithPlans.map((st) => {
              const fullName = st.user?.fullName || st.fullName || 'Unknown Student';
              const sId = st.studentId || '';
              return (
                <option key={st._id} value={st._id}>
                  {fullName} (ID: {sId}) {st.major ? `- ${st.major}` : ''}
                </option>
              );
            })}
          </select>
        </div>

        <div className="grad-modal-split-grid" style={{ minHeight: '320px' }}>
          <div className="course-bank-panel">
            <h4>Failed Courses Bank</h4>
            <input
              type="text"
              className="grad-search-input"
              placeholder="Search failed courses..."
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
            />
            <div className="course-list-scroll" style={{ maxHeight: '240px' }}>
              {!studentId ? (
                <p className="bank-placeholder" style={{ marginTop: '40px' }}>Select an advising student above.</p>
              ) : filteredFailedCourses.length === 0 ? (
                <p className="bank-placeholder" style={{ marginTop: '40px' }}>No failed courses found.</p>
              ) : (
                filteredFailedCourses.map((c) => (
                  <div key={c._id} className="catalog-course-card">
                    <div>
                      <strong>{c.courseCode}</strong>
                      <span className="sub-text">{c.courseName} • {c.creditHours} cr</span>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-sm-action"
                      onClick={() => setSelectedCourse(c)}
                    >
                      Select
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mapped-term-panel">
            <h4>Selected Failed Course</h4>
            <div className="course-list-scroll" style={{ maxHeight: '260px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {!selectedCourse ? (
                <div className="mapped-empty-box" style={{ padding: '30px 16px' }}>Click <strong>Select</strong> from the left failed courses bank.</div>
              ) : (
                <div className="mapped-course-card selected-exit-card" style={{ width: '100%', padding: '12px' }}>
                  <div className="mapped-course-header">
                    <strong>{selectedCourse.courseCode}</strong>
                    <button
                      type="button"
                      className="remove-course-btn"
                      onClick={() => setSelectedCourse(null)}
                    >
                      Change
                    </button>
                  </div>
                  <span className="sub-text" style={{ display: 'block', fontSize: '11px', margin: '4px 0' }}>{selectedCourse.courseName}</span>
                  <span className="badge-hours">{selectedCourse.creditHours} Credits</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="form-group grad-field-group" style={{ marginTop: '8px' }}>
          <label className="review-meta-label" style={{ fontSize: '11px' }}>Justification (Why placement is impossible before graduation)</label>
          <textarea
            className="grad-textarea-control"
            rows="3"
            placeholder="Explain why placement is impossible in next Winter, Spring or Summer terms..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </div>

        {dialogState.isOpen && (
          <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
            <div className="admin-modal-card alert-modal-card" onClick={(e) => e.stopPropagation()}>
              <h3>{dialogState.title}</h3>
              <p>{dialogState.message}</p>
              <div className="admin-modal-actions" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn-primary" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>OK</button>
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
          <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Manage Requests</p>
          <h2 style={{ margin: 0 }}>Exit Exam Requests</h2>
          <p style={{ margin: '4px 0 0', color: '#64748b' }}>Showing exit exam petitions for students with an active graduation plan created or being created.</p>
        </div>
        <button type="button" className="btn-primary" onClick={handleOpenCreateWorkspace}>
          + Request Exit Exam
        </button>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); fetchRequests(); }} className="extra-hours-toolbar">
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
          <button type="button" className="btn-secondary all-filters-btn" onClick={() => { setModalDecisions([...selectedDecisions]); setIsFilterModalOpen(true); }}>
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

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
            onClick={() => { setSearchStudentId(''); setSelectedDecisions([]); }}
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
              <tr>
                <td colSpan="5">
                  <div className="empty-state-box">
                    <p style={{ margin: '0 0 10px 0' }}>No exit exam requests found for students with graduation plans.</p>
                    <button type="button" className="btn-primary" onClick={handleOpenCreateWorkspace}>
                      Request Exit Exam Now
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              requests.map((req) => {
                const isPending = req.status === 'PENDING';
                return (
                  <tr key={req._id} className={!isPending ? 'disabled-row' : ''} title={!isPending ? "Request already processed" : ""}>
                    <td>
                      <strong>{req.student?.user?.fullName || req.student?.fullName || 'N/A'}</strong>
                      <span className="sub-text">ID: {req.student?.studentId}</span>
                      {!isPending && <span className="processed-hint">Processed ({req.status})</span>}
                    </td>
                    <td><strong>{req.courseCode || req.course?.courseCode}</strong></td>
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

      {/* Filter Modal */}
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
                onClick={() => { setSelectedDecisions(modalDecisions); setIsFilterModalOpen(false); }}
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {dialogState.isOpen && (
        <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
          <div className="admin-modal-card alert-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>{dialogState.title}</h3>
            <p>{dialogState.message}</p>
            <div className="admin-modal-actions" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn-primary" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>OK</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}