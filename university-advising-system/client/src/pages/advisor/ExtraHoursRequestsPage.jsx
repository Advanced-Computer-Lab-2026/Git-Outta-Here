import React, { useEffect, useState, useCallback } from 'react';
import { advisorService } from '../../services/advisorService';
import Table from '../../components/common/Table/Table';
import Loading from '../../components/common/Loading/Loading';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import ExtraHoursDecisionHistory from '../../components/extraHours/ExtraHoursDecisionHistory';
import '../../components/common/ExtraHours/extraHours.css';
import '../../pages/administrator/adminOfferings.css';

export default function AdvisorExtraHoursRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]);
  const [studentRecords, setStudentRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedDetailsRequest, setSelectedDetailsRequest] = useState(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDecisions, setSelectedDecisions] = useState([]);

  // Workspace View Mode: 'LIST' | 'CREATE'
  const [viewMode, setViewMode] = useState('LIST');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedTermId, setSelectedTermId] = useState('');
  const [requestedCourses, setRequestedCourses] = useState([]);
  const [courseSearch, setCourseSearch] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [draggingCourseId, setDraggingCourseId] = useState(null);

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
      setDialogState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });
      setWithdrawingRequest(null);
      fetchRequests();
    } catch (err) {
      setDialogState({
        isOpen: true,
        title: 'Withdrawal Failed',
        message: err.response?.data?.message || err.message || 'Failed to withdraw extra-hours petition',
        type: 'alert',
        onConfirm: null,
      });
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
        advisorService.getAcademicTerms ? advisorService.getAcademicTerms() : Promise.resolve([]),
      ]);

      let dataList = Array.isArray(res) ? res : (res?.data || []);
      setStudents(Array.isArray(studentsRes) ? studentsRes : (studentsRes?.data || []));
      setCourses(Array.isArray(coursesRes) ? coursesRes : (coursesRes?.data || []));
      setAcademicTerms(Array.isArray(termsRes) ? termsRes : (termsRes?.data || []));

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        dataList = dataList.filter(
          (req) =>
            req.student?.studentId?.toLowerCase().includes(q) ||
            req.student?.user?.fullName?.toLowerCase().includes(q)
        );
      }

      if (selectedDecisions.length > 0) {
        dataList = dataList.filter((req) => selectedDecisions.includes(req.status));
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

  const selectedStudentObj = students.find((st) => st._id === selectedStudentId);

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

  const studentAllowanceInfo = selectedStudentObj
    ? calculateStudentMaxAllowance(selectedStudentObj)
    : { standardAllowance: 30, maxAllowed: 34, isGraduatingWithinOneYear: false };

  const attemptedCourseCodes = new Set(
    studentRecords.map((r) => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null)).filter(Boolean)
  );

  const passedCourseCodes = new Set(
    studentRecords
      .filter((r) => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF'].includes(r.grade?.toUpperCase()))
      .map((r) => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))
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

  const handleOpenDetailsView = (req) => {
    setSelectedDetailsRequest(req);
    setViewMode('DETAILS');
  };

  const handleAddCourse = (course) => {
    if (!selectedStudentId) {
      showAlert('Selection Required', 'Please select an advising student first before adding courses.');
      return;
    }
    if (requestedCourses.some((rc) => rc.courseId === course._id)) return;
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
        isRepeated,
      },
    ]);
  };

  const handleRemoveCourse = (courseId) => {
    setRequestedCourses(requestedCourses.filter((rc) => rc.courseId !== courseId));
  };

  const executeSubmitRequest = async () => {
    try {
      setActionLoading(true);
      const payload = {
        studentId: selectedStudentId,
        termId: selectedTermId,
        requestedCourses: requestedCourses.map((rc) => ({
          courseId: rc.courseId,
          isRepeated: rc.isRepeated,
        })),
      };

      if (typeof advisorService.createExtraHoursRequest === 'function') {
        await advisorService.createExtraHoursRequest(payload);
      } else {
        const token = localStorage.getItem('token');
        const res = await fetch('/api/extra-hours', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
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
    return sum + rc.creditHours * rate;
  }, 0);

  const totalCalculatedHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);

  const requestedCourseIds = new Set(requestedCourses.map((rc) => rc.courseId));
  const requestedCourseCodes = new Set(requestedCourses.map((rc) => rc.courseCode));

  const filteredCatalogCourses = courses.filter((c) => {
    const matchesSearch =
      c.courseCode?.toLowerCase().includes(courseSearch.toLowerCase()) ||
      c.courseName?.toLowerCase().includes(courseSearch.toLowerCase());
    const isPassed = passedCourseCodes.has(c.courseCode);
    const isAlreadyRequested = requestedCourseIds.has(c._id) || requestedCourseCodes.has(c.courseCode);
    return matchesSearch && !isPassed && !isAlreadyRequested;
  });

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedDecisions([]);
  };

  const columns = [
    {
      title: 'Student Name',
      key: 'studentName',
      render: (_, req) => <strong>{req.student?.user?.fullName || 'N/A'}</strong>,
    },
    {
      title: 'Student ID',
      key: 'studentId',
      render: (_, req) => <span>{req.student?.studentId}</span>,
    },
    {
      title: 'Term',
      key: 'term',
      render: (_, req) => <>{req.term?.name || 'Current Term'}</>,
    },
    {
      title: 'Requested Hours',
      key: 'requestedCreditHours',
      render: (_, req) => <>{req.requestedCreditHours} hrs</>,
    },
    {
      title: 'Course Count',
      key: 'courseCount',
      render: (_, req) => <>{req.itemizedCost?.subtotals?.length || 0} courses</>,
    },
    {
      title: 'Status',
      key: 'status',
      render: (_, req) => {
        const statusKey = String(req.status || '').toLowerCase();
        return (
          <span className={`admin-offerings__status-text ${statusKey ? `is-${statusKey}` : 'is-draft'}`}>
            <span className="admin-offerings__status-dot" aria-hidden="true" />
            {req.status}
          </span>
        );
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      align: 'center',
      render: (_, req) => (
        <div className="admin-offerings__row-actions">
          <button type="button" className="admin-offerings__small-button is-primary" onClick={() => handleOpenDetailsView(req)}>
            Details
          </button>
          {req.status === 'PENDING' && (
            <button type="button" className="admin-offerings__small-button is-danger" onClick={() => handleOpenWithdrawModal(req)}>
              Withdraw
            </button>
          )}
        </div>
      ),
    },
  ];

  // CREATE WORKSPACE VIEW
  if (viewMode === 'CREATE') {
    return (
      <div className="admin-offerings">
        <header className="admin-offerings__heading">
          <div>
            <p className="admin-offerings__eyebrow">Academic</p>
            <h2>Request Extra Credit Hours Workspace</h2>
          </div>
          <div className="admin-offerings__heading-actions">
            <button type="button" className="admin-offerings__secondary-action" onClick={() => setViewMode('LIST')}>
              Cancel / Back
            </button>
            <button type="button" className="admin-offerings__create" onClick={handleSubmitRequestClick} disabled={actionLoading}>
              {actionLoading ? 'Submitting...' : 'Submit Petition'}
            </button>
          </div>
        </header>

        <div className="admin-offerings__create-card">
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
                  {st.user?.fullName || st.fullName} ({st.studentId})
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

        {selectedStudentId && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 650, color: 'var(--admin-ink)' }}>
              {selectedStudentObj?.user?.fullName || selectedStudentObj?.fullName} — ID: {selectedStudentObj?.studentId} — Sem {selectedStudentObj?.currentSemester || 5}
            </span>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', marginBottom: '16px' }}>
          <span className="active-term-label">Catalog filtered to unattended/failed courses for selected student.</span>
          <span style={{ fontSize: '12px', fontWeight: 650, color: 'var(--admin-ink)' }}>
            Total: {totalCalculatedHours} / {studentAllowanceInfo.maxAllowed} hrs max | EGP {totalCalculatedCost.toLocaleString()}
          </span>
        </div>

        <div className="grad-modal-split-grid" style={{ minHeight: '320px' }}>
          <div className="course-bank-panel" style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}>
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
                  <div
                    key={c._id}
                    className="catalog-course-card"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', c._id);
                      e.dataTransfer.effectAllowed = 'copy';
                      setDraggingCourseId(c._id);
                    }}
                    onDragEnd={() => setDraggingCourseId(null)}
                  >
                    <div>
                      <strong>{c.courseCode}</strong>
                      <span className="sub-text">{c.courseName} • {c.creditHours || 4} cr</span>
                    </div>
                    <button type="button" className="admin-offerings__small-button is-primary" onClick={() => handleAddCourse(c)}>
                      + Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mapped-term-panel" style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}>
            <h4>Requested Courses ({requestedCourses.length})</h4>
            <div
              className="course-list-scroll"
              style={{ maxHeight: '260px' }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const courseId = e.dataTransfer.getData('text/plain');
                const droppedCourse = courses.find((c) => String(c._id) === String(courseId));
                if (droppedCourse) handleAddCourse(droppedCourse);
              }}
            >
              {requestedCourses.length === 0 ? (
                <div className="mapped-empty-box" style={{ padding: '30px 16px', marginTop: '10px' }}>
                  Click <strong>+ Add</strong> from the catalog.
                </div>
              ) : (
                requestedCourses.map((rc) => {
                  const rate = rc.isRepeated ? 1000 : 800;
                  return (
                    <div
                      key={rc.courseId}
                      className="mapped-course-card"
                      style={{ padding: '8px 12px', background: '#fff', border: '1px solid var(--admin-border)', borderRadius: '6px', marginBottom: '6px' }}
                    >
                      <div className="mapped-course-header">
                        <div>
                        <strong>{rc.courseName}</strong>
                        <strong style={{ display: 'block', fontSize: '12px', margin: '4px 0' }}>{rc.creditHours} cr</strong>
                        </div>
                        <button type="button" className="admin-offerings__small-button is-danger" onClick={() => handleRemoveCourse(rc.courseId)}>
                          Remove
                        </button>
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
                  <button type="button" className="btn-secondary" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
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
      </div>
    );
  }

  // DETAILS VIEW
  if (viewMode === 'DETAILS') {
    return (
      <div className="admin-offerings">
        <header className="admin-offerings__heading">
          <div>
            <p className="admin-offerings__eyebrow">Academic</p>
            <h2>Extra Credit Hours Request Details</h2>
          </div>
          <div className="admin-offerings__heading-actions">
            {selectedDetailsRequest?.status === 'PENDING' && (
              <button type="button" className="admin-offerings__small-button is-danger" onClick={() => handleOpenWithdrawModal(selectedDetailsRequest)}>
                Withdraw
              </button>
            )}
            <button type="button" className="admin-offerings__secondary-action" onClick={() => setViewMode('LIST')}>
              Back to Requests
            </button>
          </div>
        </header>

        {/* Request information that does not fit in the table */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 16px', marginBottom: 16 }}>
          <div>
            <span style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#737373', letterSpacing: '0.04em', marginBottom: 2 }}>Student</span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>{selectedDetailsRequest.student?.user?.fullName || 'N/A'}</span>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#737373', letterSpacing: '0.04em', marginBottom: 2 }}>Student ID</span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>{selectedDetailsRequest.student?.studentId}</span>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#737373', letterSpacing: '0.04em', marginBottom: 2 }}>Term</span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>{selectedDetailsRequest.term?.name || 'Current Term'}</span>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#737373', letterSpacing: '0.04em', marginBottom: 2 }}>Requested Hours</span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>{selectedDetailsRequest.requestedCreditHours} hrs</span>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#737373', letterSpacing: '0.04em', marginBottom: 2 }}>Course Count</span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>{selectedDetailsRequest.itemizedCost?.subtotals?.length || 0} courses</span>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#737373', letterSpacing: '0.04em', marginBottom: 2 }}>Itemized Cost</span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>EGP {(selectedDetailsRequest.itemizedCost?.totalCost || 0).toLocaleString()}</span>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#737373', letterSpacing: '0.04em', marginBottom: 2 }}>Coordinator Response</span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>
              {selectedDetailsRequest.coordinatorResponse ||
                (selectedDetailsRequest.status === 'WITHDRAWN' ? 'Withdrawn before review' : selectedDetailsRequest.status === 'CANCELLED' ? 'Cancelled before review' : 'Pending review')}
            </span>
          </div>
        </div>

        {/* Decision history */}
        <ExtraHoursDecisionHistory
          isModal={false}
          requestId={selectedDetailsRequest._id}
          request={selectedDetailsRequest}
          onClose={() => setViewMode('LIST')}
          userRole="ADVISOR"
        />
      </div>
    );
  }

  // LIST VIEW
  return (
    <div className="admin-offerings">
      <header className="admin-offerings__heading">
        <div>
          <p className="admin-offerings__eyebrow">Academic</p>
          <h2>Extra Credit Hours Requests</h2>
        </div>
        <div className="admin-offerings__heading-actions">
          <button type="button" className="admin-offerings__create" onClick={handleOpenCreateWorkspace}>
            + Request Extra Hours
          </button>
        </div>
      </header>

      {error && (
        <div className="admin-offerings__error" role="alert">
          {error}
        </div>
      )}

      <section className="admin-offerings__filters" aria-label="Extra credit hours request filters">
        <div className="admin-offerings__search">
          <label htmlFor="extra-hours-requests-search">Search Requests</label>
          <SearchBar
            id="extra-hours-requests-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by student ID or name"
          />
        </div>

        <div className="admin-offerings__filter-field">
          <span className="admin-offerings__filter-label">Decision Status:</span>
          <div className="admin-offerings__status-btn-group" role="group" aria-label="Filter by decision status">
            <button
              type="button"
              className={`admin-offerings__status-btn ${selectedDecisions.length === 0 ? 'is-active' : ''}`}
              onClick={() => setSelectedDecisions([])}
            >
              All
            </button>
            {['PENDING', 'APPROVED', 'REJECTED'].map((dec) => (
              <button
                key={dec}
                type="button"
                className={`admin-offerings__status-btn ${selectedDecisions.includes(dec) ? 'is-active' : ''}`}
                onClick={() =>
                  setSelectedDecisions(selectedDecisions.includes(dec) ? selectedDecisions.filter((d) => d !== dec) : [...selectedDecisions, dec])
                }
              >
                {dec}
              </button>
            ))}
          </div>
        </div>

        <button type="button" className="admin-offerings__clear" onClick={clearFilters}>
          Clear Filters
        </button>
      </section>

      {loading ? (
        <div className="admin-offerings__state">
          <Loading message="Loading extra credit hours requests..." />
        </div>
      ) : requests.length === 0 ? (
        <div className="admin-offerings__empty-state">
          <h3>No Extra Credit Hours Requests Found</h3>
          <p>
            {searchQuery || selectedDecisions.length > 0
              ? 'No extra-hours requests match your filter criteria.'
              : 'There are no extra credit hours requests yet.'}
          </p>
        </div>
      ) : (
        <Table
          columns={columns}
          data={requests}
          keyField="_id"
          className="admin-offerings__table"
          onRowClick={(req) => handleOpenDetailsView(req)}
        />
      )}

      {/* Req. 96: Advisor Withdraw Petition Confirmation Modal */}
      {withdrawingRequest && (
        <div className="admin-modal-backdrop" onClick={() => setWithdrawingRequest(null)}>
          <div className="admin-modal-card" style={{ maxWidth: 480, borderRadius: 12, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', color: '#0F172A', fontWeight: 650 }}>
              Withdraw Overload Petition?
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
              Are you sure you want to withdraw this extra-hours petition for{' '}
              <strong>{withdrawingRequest.student?.user?.fullName || 'the student'}</strong>{' '}
              ({withdrawingRequest.requestedCreditHours} credit hours, EGP {withdrawingRequest.itemizedCost?.totalCost?.toLocaleString() || 0})
              ? This will cancel the petition before coordinator evaluation and cannot be undone.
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
                  fontFamily: 'inherit',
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
                  opacity: withdrawLoading ? 0.75 : 1,
                }}
              >
                {withdrawLoading ? 'Withdrawing...' : 'Withdraw Petition'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation & Alert Popup Dialog */}
      {dialogState.isOpen && (
        <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
          <div className="admin-modal-card alert-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>{dialogState.title}</h3>
            <p>{dialogState.message}</p>
            <div className="admin-modal-actions" style={{ justifyContent: 'center', gap: '8px' }}>
              {dialogState.type === 'confirm' && (
                <button type="button" className="btn-secondary" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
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
