import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import './AdvisingStudentsList.css';

const CoordinatorStudentsList = () => {
  const navigate = useNavigate();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Academic History Modal State (Req 54 / Req 5)
  const [academicHistory, setAcademicHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [activeHistoryTab, setActiveHistoryTab] = useState('completed');

  // Fetch all students for Coordinator
  const fetchAllStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      // Use general student endpoint accessible by Coordinator
      const response = await fetch('/api/students', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch students');
      }

      setStudents(result.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // View Academic History handler (Req 54 / Req 5)
  const handleViewAcademicHistory = async (e, studentIdentifier) => {
    e.stopPropagation();
    setHistoryLoading(true);
    setHistoryError(null);
    setAcademicHistory(null);
    setActiveHistoryTab('completed');

    try {
      const token = localStorage.getItem('token');
      // Use student academic-history route configured for COORDINATOR, ADVISOR, and STUDENT
      const response = await fetch(`/api/students/academic-history/${studentIdentifier}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to load academic history');
      }

      setAcademicHistory(result.data);
    } catch (err) {
      setHistoryError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  // Action Button Handlers
  const handleSelectStudent = (studentId) => {
    if (studentId) {
      navigate(`/coordinator/students/${studentId}`);
    }
  };

  const handleOpenPreferences = (e, studentId) => {
    e.stopPropagation();
    // Logic for student preferences
  };

  const handleOpenTranscript = (e, studentId) => {
    e.stopPropagation();
    // Logic for transcript view
  };

  const handleOpenMandatoryCandidates = (e, studentId) => {
    e.stopPropagation();
    // Logic for mandatory candidates
  };

  useEffect(() => {
    fetchAllStudents();
  }, [fetchAllStudents]);

  return (
    <div className="dashboard-card students-card-container">
      {/* Header */}
      <div className="students-card-header">
        <h2 className="students-title">DEPARTMENTAL STUDENT RECORDS</h2>
      </div>

      {/* Content Area */}
      {loading && <div className="state-message">Loading students...</div>}
      {error && <div className="state-message error-message">{error}</div>}

      {!loading && !error && (
        <div className="students-list">
          {students.length === 0 ? (
            <div className="state-message">No student records found.</div>
          ) : (
            students.map((student, index) => {
              const studentID = student.studentId || student.studentID || student._id;
              const email = student.gucEmail || student.user?.email || 'N/A';
              const name = student.studentName || student.user?.fullName || 'N/A';

              return (
                <div
                  key={studentID || index}
                  className="dashboard-item-pill student-item clickable-pill"
                  onClick={() => handleSelectStudent(studentID)}
                >
                  <div className="icon-box-yellow">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                      <polyline points="22,6 12,13 2,6"></polyline>
                    </svg>
                  </div>
                  <div className="student-details">
                    <div className="student-name-row">
                      <span className="student-email">{email.toUpperCase()}</span>
                      <div className="student-action-btns">
                        <button
                          type="button"
                          className="btn-pref-tag"
                          onClick={(e) => handleOpenPreferences(e, studentID)}
                        >
                          Preferences
                        </button>
                        <button
                          type="button"
                          className="btn-history-tag"
                          onClick={(e) => handleViewAcademicHistory(e, studentID)}
                        >
                          History
                        </button>
                        <button
                          type="button"
                          className="btn-transcript-tag"
                          onClick={(e) => handleOpenTranscript(e, studentID)}
                        >
                          Transcript
                        </button>
                        <button
                          type="button"
                          className="btn-mandatory-tag"
                          onClick={(e) => handleOpenMandatoryCandidates(e, studentID)}
                        >
                          Mandatory
                        </button>
                      </div>
                    </div>
                    <span className="student-subtitle">
                      {name !== 'N/A' ? `${name.toUpperCase()} | ` : ''}
                      {student.major ? `${student.major} | ` : ''}
                      {student.studentType || 'STUDENT'}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Academic History Overlay */}
      {(academicHistory || historyLoading || historyError) && (
        <div className="modal-backdrop" onClick={() => setAcademicHistory(null)}>
          <div
            className="modal-card dashboard-card history-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 className="modal-title">ACADEMIC HISTORY</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setAcademicHistory(null)}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            {historyLoading && (
              <div className="state-message">Loading academic history...</div>
            )}
            {historyError && (
              <div className="state-message error-message">{historyError}</div>
            )}

            {academicHistory && (
              <div className="modal-body">
                <div className="history-summary-grid">
                  <div className="summary-item">
                    <span className="summary-label">Student</span>
                    <span className="summary-value">
                      {academicHistory.summary.studentName}
                    </span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">ID / Major</span>
                    <span className="summary-value">
                      {academicHistory.summary.studentId} ({academicHistory.summary.major})
                    </span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">GPA</span>
                    <span className="summary-value">{academicHistory.summary.gpa}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Completed Hours</span>
                    <span className="summary-value">
                      {academicHistory.summary.completedHours} hrs
                    </span>
                  </div>
                </div>

                <div className="history-tabs">
                  <button
                    type="button"
                    className={`history-tab-btn ${
                      activeHistoryTab === 'completed' ? 'active' : ''
                    }`}
                    onClick={() => setActiveHistoryTab('completed')}
                  >
                    Completed ({academicHistory.completedCourses?.length || 0})
                  </button>
                  <button
                    type="button"
                    className={`history-tab-btn ${
                      activeHistoryTab === 'current' ? 'active' : ''
                    }`}
                    onClick={() => setActiveHistoryTab('current')}
                  >
                    Current ({academicHistory.currentCourses?.length || 0})
                  </button>
                  <button
                    type="button"
                    className={`history-tab-btn ${
                      activeHistoryTab === 'remaining' ? 'active' : ''
                    }`}
                    onClick={() => setActiveHistoryTab('remaining')}
                  >
                    Remaining ({academicHistory.remainingCourses?.length || 0})
                  </button>
                </div>

                <div className="history-course-list">
                  {activeHistoryTab === 'completed' &&
                    (academicHistory.completedCourses?.length === 0 ? (
                      <div className="state-message">No completed courses recorded.</div>
                    ) : (
                      academicHistory.completedCourses.map((c, i) => (
                        <div key={i} className="history-course-row">
                          <div className="course-main-info">
                            <span className="course-code">
                              {c.courseCode} - {c.courseName}
                            </span>
                            <span className="course-sub">
                              Semester: {c.semesterTaken} | Hours: {c.creditHours}
                            </span>
                          </div>
                          <span className="grade-badge">{c.grade}</span>
                        </div>
                      ))
                    ))}

                  {activeHistoryTab === 'current' &&
                    (academicHistory.currentCourses?.length === 0 ? (
                      <div className="state-message">No current courses enrolled.</div>
                    ) : (
                      academicHistory.currentCourses.map((c, i) => (
                        <div key={i} className="history-course-row">
                          <div className="course-main-info">
                            <span className="course-code">
                              {c.courseCode} - {c.courseName}
                            </span>
                            <span className="course-sub">
                              Semester: {c.semester} | Hours: {c.creditHours}
                            </span>
                          </div>
                          <span className="current-badge">IN PROGRESS</span>
                        </div>
                      ))
                    ))}

                  {activeHistoryTab === 'remaining' &&
                    (academicHistory.remainingCourses?.length === 0 ? (
                      <div className="state-message">
                        No remaining courses. All requirements met!
                      </div>
                    ) : (
                      academicHistory.remainingCourses.map((c, i) => (
                        <div key={i} className="history-course-row">
                          <div className="course-main-info">
                            <span className="course-code">
                              {c.courseCode} - {c.courseName}
                            </span>
                            <span className="course-sub">
                              Hours: {c.creditHours} | Season:{' '}
                              {Array.isArray(c.offeringSeason)
                                ? c.offeringSeason.join(', ')
                                : c.offeringSeason}
                            </span>
                          </div>
                          <span className="remaining-badge">REMAINING</span>
                        </div>
                      ))
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CoordinatorStudentsList;