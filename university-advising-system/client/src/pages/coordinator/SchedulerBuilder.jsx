import React, { useState, useEffect, useCallback } from 'react';
import { getAuthToken } from '../../services/authStorage';
import { useSearchParams } from 'react-router-dom';
import '../Advisor/AdvisingStudentsList.css';

const CoordinatorScheduleBuilderPage = () => {
  const [searchParams] = useSearchParams();
  const studentIdParam = searchParams.get('studentId');

  const [studentIdentifier, setStudentIdentifier] = useState(studentIdParam || '');
  const [preferenceData, setPreferenceData] = useState(null);
  const [mandatoryData, setMandatoryData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [scheduledSlots, setScheduledSlots] = useState({});

  const fetchStudentData = useCallback(async (idToFetch) => {
    if (!idToFetch) return;
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      const [prefRes, mandRes] = await Promise.all([
        fetch(`/api/advisors/scheduling-preferences/${idToFetch}`, { headers }),
        fetch(`/api/advisors/mandatory-candidates/${idToFetch}`, { headers }),
      ]);

      const prefJson = await prefRes.json();
      const mandJson = await mandRes.json();

      if (!prefRes.ok) throw new Error(prefJson.message || 'Failed to load preferences');
      if (!mandRes.ok) throw new Error(mandJson.message || 'Failed to load mandatory candidates');

      setPreferenceData(prefJson.data);
      setMandatoryData(mandJson.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (studentIdParam) {
      setStudentIdentifier(studentIdParam);
      fetchStudentData(studentIdParam);
    }
  }, [studentIdParam, fetchStudentData]);

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (studentIdentifier.trim()) {
      fetchStudentData(studentIdentifier.trim());
    }
  };

  const handleDragStart = (e, course, type) => {
    const payload = JSON.stringify({ ...course, candidateType: type });
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDropSlot = (e, slotKey) => {
    e.preventDefault();
    const rawData = e.dataTransfer.getData('application/json');
    if (!rawData) return;
    try {
      const courseData = JSON.parse(rawData);
      setScheduledSlots((prev) => ({
        ...prev,
        [slotKey]: courseData,
      }));
    } catch (err) {
      console.error('Failed to drop course slot:', err);
    }
  };

  const handleRemoveFromSlot = (e, slotKey) => {
    e.stopPropagation();
    setScheduledSlots((prev) => {
      const updated = { ...prev };
      delete updated[slotKey];
      return updated;
    });
  };

  const handleResetSchedule = () => {
    setScheduledSlots({});
  };

  return (
    <div className="schedule-builder-container">
      <div className="builder-header">
        <h1>COORDINATOR SCHEDULE BUILDER</h1>
        <p className="builder-subtitle">Construct and optimize student schedules based on academic rules & submitted preferences.</p>
      </div>

      <form onSubmit={handleManualSearch} className="builder-lookup-bar">
        <label className="filter-label">Student ID / Identifier:</label>
        <input
          type="text"
          className="search-input builder-id-input"
          placeholder="Enter Student ID..."
          value={studentIdentifier}
          onChange={(e) => setStudentIdentifier(e.target.value)}
        />
        <button type="submit" className="search-submit-btn">
          Load Student
        </button>
      </form>

      {loading && <div className="state-message">Loading student workspace...</div>}
      {error && <div className="state-message error-message">{error}</div>}

      {mandatoryData && preferenceData && !loading && (
        <div className="builder-workspace-vertical">
          <div className="three-column-tray">
            <div className="dashboard-card tray-column">
              <h3 className="column-title title-failed">
                FAILED COURSES ({mandatoryData.summary.totalFailedCandidates})
              </h3>
              <div className="mandatory-course-stack">
                {mandatoryData.mandatoryCandidates.failedCourses.length > 0 ? (
                  mandatoryData.mandatoryCandidates.failedCourses.map((c, i) => (
                    <div
                      key={i}
                      className="mandatory-course-card failed-card draggable-card"
                      draggable
                      onDragStart={(e) => handleDragStart(e, c, 'FAILED')}
                    >
                      <div className="course-header-row">
                        <span className="course-code-bold">⋮⋮ {c.courseCode}</span>
                        <span className="grade-badge-sm">{c.grade}</span>
                      </div>
                      <span className="course-title">{c.courseName}</span>
                    </div>
                  ))
                ) : (
                  <span className="pref-none">No failed courses</span>
                )}
              </div>
            </div>

            <div className="dashboard-card tray-column">
              <h3 className="column-title title-unattended">
                UNATTENDED CORE ({mandatoryData.summary.totalUnattendedCandidates})
              </h3>
              <div className="mandatory-course-stack">
                {mandatoryData.mandatoryCandidates.unattendedCourses.length > 0 ? (
                  mandatoryData.mandatoryCandidates.unattendedCourses.map((c, i) => (
                    <div
                      key={i}
                      className="mandatory-course-card unattended-card draggable-card"
                      draggable
                      onDragStart={(e) => handleDragStart(e, c, 'UNATTENDED')}
                    >
                      <div className="course-header-row">
                        <span className="course-code-bold">⋮⋮ {c.courseCode}</span>
                      </div>
                      <span className="course-title">{c.courseName}</span>
                    </div>
                  ))
                ) : (
                  <span className="pref-none">No unattended core courses</span>
                )}
              </div>
            </div>

            <div className="dashboard-card tray-column">
              <h3 className="column-title title-pref">STUDENT PREFERENCES</h3>
              {!preferenceData.hasSubmittedPreferences ? (
                <div className="pref-notice-box">
                  <p className="pref-notice-text">No preferences submitted. Follow standard rules.</p>
                </div>
              ) : (
                <div className="pref-details-container">
                  <div className="pref-section">
                    <span className="pref-label">Days Off:</span>
                    <div className="pref-tags-row">
                      {preferenceData.preferences.preferredDaysOff.map((day, i) => (
                        <span key={i} className="pref-pill-tag">{day}</span>
                      ))}
                    </div>
                  </div>
                  <div className="pref-section">
                    <span className="pref-label">Time Slots:</span>
                    <div className="pref-tags-row">
                      {preferenceData.preferences.preferredTimeSlots.map((slot, i) => (
                        <span key={i} className="pref-pill-tag">{slot}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="dashboard-card schedule-canvas-panel">
            <div className="canvas-header-bar">
              <h3 className="modal-title">WEEKLY SCHEDULE CANVAS</h3>
              <button
                type="button"
                className="btn-reset-schedule"
                onClick={handleResetSchedule}
                disabled={Object.keys(scheduledSlots).length === 0}
              >
                Reset Schedule
              </button>
            </div>
            <div className="schedule-grid">
              {['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'].map((day) => (
                <div key={day} className="grid-day-column">
                  <div className="grid-day-header">{day}</div>
                  {[1, 2, 3, 4, 5].map((slotNum) => {
                    const slotKey = `${day}-Slot${slotNum}`;
                    const placedCourse = scheduledSlots[slotKey];
                    return (
                      <div
                        key={slotKey}
                        className={`grid-slot-cell ${placedCourse ? 'slot-occupied' : ''}`}
                        onDragOver={handleDragOver}
                        onDrop={(e) => handleDropSlot(e, slotKey)}
                      >
                        {placedCourse ? (
                          <div className={`placed-chip ${placedCourse.candidateType === 'FAILED' ? 'chip-failed' : 'chip-unattended'}`}>
                            <div className="chip-header">
                              <strong>{placedCourse.courseCode}</strong>
                              <button
                                type="button"
                                className="remove-chip-btn"
                                onClick={(e) => handleRemoveFromSlot(e, slotKey)}
                                title="Remove from schedule"
                              >
                                ×
                              </button>
                            </div>
                            <span className="chip-name">{placedCourse.courseName}</span>
                          </div>
                        ) : (
                          <span className="slot-placeholder">Slot {slotNum}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoordinatorScheduleBuilderPage;