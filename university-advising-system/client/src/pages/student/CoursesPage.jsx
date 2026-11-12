import React, { useState, useEffect, useCallback } from 'react';
import { getAuthToken } from '../../services/authStorage';
import './AdvisingStudentsList.css';

const CoursePage = () => {
  const [academicHistory, setAcademicHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeHistoryTab, setActiveHistoryTab] = useState('completed');

  // Fetch student's own academic history on mount (Requirement 4 / 5)
  const fetchMyAcademicHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      // Calls the endpoint using 'me' or self identifier for student's own session
      const response = await fetch('/api/students/academic-history/me', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to load your academic history');
      }
      setAcademicHistory(result.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMyAcademicHistory();
  }, [fetchMyAcademicHistory]);

  return (
    <div className="page-container" style={{ padding: '2rem' }}>
      <div className="dashboard-card" style={{ maxWidth: '1000px', margin: '0 auto', padding: '1.5rem' }}>
        <div style={{ marginBottom: '1.5rem', borderBottom: '1px solid var(--surface-border)', paddingBottom: '1rem' }}>
          <h2 style={{ color: 'var(--text-main)', fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 700, lineHeight: 1.15, margin: 0 }}>
            MY ACADEMIC HISTORY & DEGREE REQUIREMENTS
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '4px' }}>
            View completed coursework, currently enrolled classes, and remaining curriculum requirements.
          </p>
        </div>

        {loading && <div className="state-message">Loading your academic history...</div>}
        {error && <div className="state-message error-message">{error}</div>}

        {academicHistory && !loading && (
          <div className="modal-body" style={{ padding: 0 }}>
            {/* Student Summary Header Grid - Updated to satisfy all required fields */}
            <div className="history-summary-grid">
              <div className="summary-item">
                <span className="summary-label">Student</span>
                <span className="summary-value">{academicHistory.summary.studentName}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">ID / Major</span>
                <span className="summary-value">
                  {academicHistory.summary.studentId} ({academicHistory.summary.major})
                </span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Advisor</span>
                <span className="summary-value">{academicHistory.summary.advisor || 'Unassigned'}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Current Semester</span>
                <span className="summary-value">Semester {academicHistory.summary.currentSemester}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Cumulative GPA</span>
                <span className="summary-value">{academicHistory.summary.gpa}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Completed Hours</span>
                <span className="summary-value">{academicHistory.summary.completedHours} hrs</span>
              </div>
            </div>

            {/* History Category Tabs */}
            <div className="history-tabs">
              <button
                type="button"
                className={`history-tab-btn ${activeHistoryTab === 'completed' ? 'active' : ''}`}
                onClick={() => setActiveHistoryTab('completed')}
              >
                Completed ({academicHistory.completedCourses?.length || 0})
              </button>
              <button
                type="button"
                className={`history-tab-btn ${activeHistoryTab === 'current' ? 'active' : ''}`}
                onClick={() => setActiveHistoryTab('current')}
              >
                In Progress ({academicHistory.currentCourses?.length || 0})
              </button>
              <button
                type="button"
                className={`history-tab-btn ${activeHistoryTab === 'remaining' ? 'active' : ''}`}
                onClick={() => setActiveHistoryTab('remaining')}
              >
                Remaining Requirements ({academicHistory.remainingCourses?.length || 0})
              </button>
            </div>

            {/* Course List Tab Contents */}
            <div className="history-course-list">
              {activeHistoryTab === 'completed' && (
                academicHistory.completedCourses.length === 0 ? (
                  <div className="state-message">No completed courses recorded yet.</div>
                ) : (
                  academicHistory.completedCourses.map((c, i) => (
                    <div key={i} className="history-course-row">
                      <div className="course-main-info">
                        <span className="course-code">{c.courseCode} - {c.courseName}</span>
                        <span className="course-sub">Semester: {c.semesterTaken} | Hours: {c.creditHours}</span>
                      </div>
                      <span className="grade-badge">{c.grade}</span>
                    </div>
                  ))
                )
              )}

              {activeHistoryTab === 'current' && (
                academicHistory.currentCourses.length === 0 ? (
                  <div className="state-message">No current courses enrolled in this semester.</div>
                ) : (
                  academicHistory.currentCourses.map((c, i) => (
                    <div key={i} className="history-course-row">
                      <div className="course-main-info">
                        <span className="course-code">{c.courseCode} - {c.courseName}</span>
                        <span className="course-sub">Semester: {c.semester} | Hours: {c.creditHours}</span>
                      </div>
                      <span className="current-badge">IN PROGRESS</span>
                    </div>
                  ))
                )
              )}

              {activeHistoryTab === 'remaining' && (
                academicHistory.remainingCourses.length === 0 ? (
                  <div className="state-message">No remaining courses. All degree requirements met!</div>
                ) : (
                  academicHistory.remainingCourses.map((c, i) => {
                    const prereqsText = Array.isArray(c.prerequisites) && c.prerequisites.length > 0
                      ? c.prerequisites.join(', ')
                      : 'None';
                      
                    const seasonText = Array.isArray(c.offeringSeason) && c.offeringSeason.length > 0
                      ? c.offeringSeason.join(', ')
                      : (c.offeringSeason || 'N/A');

                    return (
                      <div key={i} className="history-course-row">
                        <div className="course-main-info">
                          <span className="course-code">{c.courseCode} - {c.courseName}</span>
                          <span className="course-sub">
                            Hours: {c.creditHours} | Offering Season: {seasonText} | Prerequisites: {prereqsText}
                          </span>
                        </div>
                        <span className="remaining-badge">REMAINING</span>
                      </div>
                    );
                  })
                )
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CoursePage;