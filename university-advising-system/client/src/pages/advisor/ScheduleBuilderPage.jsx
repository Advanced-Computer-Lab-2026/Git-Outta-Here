// // import React from 'react';

// // export default function ScheduleBuilderPage() {
// //   return (
// //     <div className="page-container" style={{ padding: '2rem' }}>
// //       <h2 style={{ marginBottom: '1rem', color: '#1e3a8a' }}>Collaborative Schedule Builder</h2>
// //       <p style={{ color: '#64748b' }}>Welcome to your collaborative schedule builder view.</p>
// //     </div>
// //   );
// // }
// import React, { useState, useEffect, useCallback } from 'react';
// import { useSearchParams, useNavigate } from 'react-router-dom';
// import './AdvisingStudentsList.css';

// const ScheduleBuilderPage = () => {
//   const [searchParams] = useSearchParams();
//   const navigate = useNavigate();
//   const studentIdParam = searchParams.get('studentId');

//   const [studentIdentifier, setStudentIdentifier] = useState(studentIdParam || '');
//   const [preferenceData, setPreferenceData] = useState(null);
//   const [prefLoading, setPrefLoading] = useState(false);
//   const [prefError, setPrefError] = useState(null);

//   const [mandatoryData, setMandatoryData] = useState(null);
//   const [mandatoryLoading, setMandatoryLoading] = useState(false);

//   // State to store placed courses on the schedule grid (e.g. { "Mon-1": courseObject })
//   const [scheduledSlots, setScheduledSlots] = useState({});

//   // Triggered when user starts dragging a mandatory course chip
//   const handleDragStart = (e, course, type) => {
//     const payload = JSON.stringify({ ...course, candidateType: type });
//     e.dataTransfer.setData('application/json', payload);
//     e.dataTransfer.effectAllowed = 'copy';
//   };

//   // Allow drop on timetable cells
//   const handleDragOver = (e) => {
//     e.preventDefault();
//     e.dataTransfer.dropEffect = 'copy';
//   };

//   // Handle dropping a course into a specific schedule slot
//   const handleDropSlot = (e, slotKey) => {
//     e.preventDefault();
//     const rawData = e.dataTransfer.getData('application/json');
//     if (!rawData) return;

//     try {
//       const courseData = JSON.parse(rawData);
//       setScheduledSlots((prev) => ({
//         ...prev,
//         [slotKey]: courseData,
//       }));
//     } catch (err) {
//       console.error('Failed to drop course slot:', err);
//     }
//   };

//   // Fetch student preferences safely
//   const fetchStudentPreferences = useCallback(async (idToFetch) => {
//     if (!idToFetch) return;

//     // 1. Check Auth Token first before making request
//     const token = localStorage.getItem('token');
//     if (!token) {
//       console.warn('No auth token found, redirecting to login...');
//       navigate('/login', { replace: true });
//       return;
//     }

//     setPrefLoading(true);
//     setPrefError(null);
//     try {
//       const response = await fetch(`/api/advisors/scheduling-preferences/${idToFetch}`, {
//         method: 'GET',
//         headers: {
//           'Content-Type': 'application/json',
//           'Authorization': `Bearer ${token}` // Ensure Bearer token is attached
//         }
//       });

//       // 2. Prevent instant redirect on 401/403 - handle gracefully or refresh
//       if (response.status === 401) {
//         throw new Error('Session expired. Please log in again.');
//       }

//       const result = await response.json();
//       if (!response.ok) {
//         throw new Error(result.message || 'Failed to fetch student scheduling preferences');
//       }

//       setPreferenceData(result.data);
//     } catch (err) {
//       setPrefError(err.message);
//       if (err.message.includes('Session expired')) {
//         localStorage.removeItem('token');
//         navigate('/login', { replace: true });
//       }
//     } finally {
//       setPrefLoading(false);
//     }
//   }, [navigate]);

  

//   const fetchMandatoryCandidates = useCallback(async (idToFetch) => {
//     if (!idToFetch) return;
//     setMandatoryLoading(true);
//     try {
//       const token = localStorage.getItem('token');
//       const response = await fetch(`/api/advisors/mandatory-candidates/${idToFetch}`, {
//         headers: {
//           'Content-Type': 'application/json',
//           'Authorization': `Bearer ${token}`
//         }
//       });
//       const result = await response.json();
//       if (response.ok) setMandatoryData(result.data);
//     } catch (_) {
//     } finally {
//       setMandatoryLoading(false);
//     }
//   }, []);

//   useEffect(() => {
//     if (studentIdParam) {
//       setStudentIdentifier(studentIdParam);
//       fetchStudentPreferences(studentIdParam);
//       fetchMandatoryCandidates(studentIdParam);
//     }
//   }, [studentIdParam, fetchStudentPreferences, fetchMandatoryCandidates]);

//   const handleManualSearch = (e) => {
//     e.preventDefault();
//     if (studentIdentifier.trim()) {
//       fetchStudentPreferences(studentIdentifier.trim());
//     }
//   };

//   return (
//     <div className="schedule-builder-container">
//       <div className="builder-header">
//         <h1>SCHEDULE BUILDER</h1>
//         <p className="builder-subtitle">Construct and optimize student schedules based on academic rules & submitted preferences.</p>
//       </div>

//       <form onSubmit={handleManualSearch} className="builder-lookup-bar">
//         <label className="filter-label">Student ID / Identifier:</label>
//         <input
//           type="text"
//           className="search-input builder-id-input"
//           placeholder="Enter Student ID..."
//           value={studentIdentifier}
//           onChange={(e) => setStudentIdentifier(e.target.value)}
//         />
//         <button type="submit" className="search-submit-btn">
//           Load Student
//         </button>
//       </form>

//       {prefLoading && <div className="state-message">Loading student scheduling preferences...</div>}
//       {prefError && <div className="state-message error-message">{prefError}</div>}

//       <div className="builder-workspace">
//         {preferenceData && !prefLoading && (
//           <div className="dashboard-card preferences-side-panel">
//             <h3 className="modal-title">SUBMITTED PREFERENCES</h3>
            
//             <div className="pref-student-summary">
//               <span className="student-name">{preferenceData.studentDetails.studentName}</span>
//               <span className="student-id-major">
//                 {preferenceData.studentDetails.studentId} | {preferenceData.studentDetails.major}
//               </span>
//             </div>

//             {!preferenceData.hasSubmittedPreferences ? (
//               <div className="pref-notice-box">
//                 <p className="pref-notice-text">
//                   No preferences submitted. Construct schedule using standard rules.
//                 </p>
//               </div>
//             ) : (
//               <div className="pref-details-container">
//                 <div className="pref-section">
//                   <span className="pref-label">Days Off:</span>
//                   <div className="pref-tags-row">
//                     {preferenceData.preferences.preferredDaysOff.map((day, i) => (
//                       <span key={i} className="pref-pill-tag">{day}</span>
//                     ))}
//                   </div>
//                 </div>

//                 <div className="pref-section">
//                   <span className="pref-label">Time Slots:</span>
//                   <div className="pref-tags-row">
//                     {preferenceData.preferences.preferredTimeSlots.map((slot, i) => (
//                       <span key={i} className="pref-pill-tag">{slot}</span>
//                     ))}
//                   </div>
//                 </div>

//                 <div className="pref-section">
//                   <span className="pref-label">Priority Order:</span>
//                   <ol className="pref-priority-list">
//                     {preferenceData.preferences.priorityOrder.map((p, i) => (
//                       <li key={i}>{p}</li>
//                     ))}
//                   </ol>
//                 </div>
//               </div>
//             )}
//           </div>
//         )}

//         {mandatoryData && !mandatoryLoading && (
//           <div className="dashboard-card mandatory-side-panel">
//             <h3 className="modal-title">MANDATORY COURSES</h3>
            
//             {/* Failed Courses (Draggable) */}
//             <div className="pref-section">
//               <span className="pref-label">
//                 Failed Courses ({mandatoryData.summary.totalFailedCandidates}):
//               </span>
//               <div className="mandatory-course-stack">
//                 {mandatoryData.mandatoryCandidates.failedCourses.length > 0 ? (
//                   mandatoryData.mandatoryCandidates.failedCourses.map((c, i) => (
//                     <div
//                       key={i}
//                       className="mandatory-course-card failed-card draggable-card"
//                       draggable
//                       onDragStart={(e) => handleDragStart(e, c, 'FAILED')}
//                     >
//                       <div className="course-header-row">
//                         <span className="course-code-bold">⋮⋮ {c.courseCode}</span>
//                         <span className="grade-badge-sm">{c.grade}</span>
//                       </div>
//                       <span className="course-title">{c.courseName}</span>
//                     </div>
//                   ))
//                 ) : (
//                   <span className="pref-none">No failed courses</span>
//                 )}
//               </div>
//             </div>

//             {/* Unattended Courses (Draggable) */}
//             <div className="pref-section" style={{ marginTop: '12px' }}>
//               <span className="pref-label">
//                 Unattended Core Courses ({mandatoryData.summary.totalUnattendedCandidates}):
//               </span>
//               <div className="mandatory-course-stack">
//                 {mandatoryData.mandatoryCandidates.unattendedCourses.length > 0 ? (
//                   mandatoryData.mandatoryCandidates.unattendedCourses.map((c, i) => (
//                     <div
//                       key={i}
//                       className="mandatory-course-card unattended-card draggable-card"
//                       draggable
//                       onDragStart={(e) => handleDragStart(e, c, 'UNATTENDED')}
//                     >
//                       <div className="course-header-row">
//                         <span className="course-code-bold">⋮⋮ {c.courseCode}</span>
//                       </div>
//                       <span className="course-title">{c.courseName}</span>
//                     </div>
//                   ))
//                 ) : (
//                   <span className="pref-none">No unattended core courses</span>
//                 )}
//               </div>
//             </div>
//           </div>
//         )}

//         {/* Right Canvas: Interactive Timetable Grid */}
//         <div className="dashboard-card schedule-canvas-panel">
//           <h3 className="modal-title">WEEKLY SCHEDULE CANVAS</h3>
//           <div className="schedule-grid">
//             {['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'].map((day) => (
//               <div key={day} className="grid-day-column">
//                 <div className="grid-day-header">{day}</div>
//                 {[1, 2, 3, 4, 5].map((slotNum) => {
//                   const slotKey = `${day}-Slot${slotNum}`;
//                   const placedCourse = scheduledSlots[slotKey];

//                   return (
//                     <div
//                       key={slotKey}
//                       className={`grid-slot-cell ${placedCourse ? 'slot-occupied' : ''}`}
//                       onDragOver={handleDragOver}
//                       onDrop={(e) => handleDropSlot(e, slotKey)}
//                     >
//                       {placedCourse ? (
//                         <div className={`placed-chip ${placedCourse.candidateType === 'FAILED' ? 'chip-failed' : 'chip-unattended'}`}>
//                           <strong>{placedCourse.courseCode}</strong>
//                           <span>{placedCourse.courseName}</span>
//                         </div>
//                       ) : (
//                         <span className="slot-placeholder">Slot {slotNum}</span>
//                       )}
//                     </div>
//                   );
//                 })}
//               </div>
//             ))}
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// };

// export default ScheduleBuilderPage;

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import './AdvisingStudentsList.css';

const ScheduleBuilderPage = () => {
  const [searchParams] = useSearchParams();
  const studentIdParam = searchParams.get('studentId');

  const [studentIdentifier, setStudentIdentifier] = useState(studentIdParam || '');
  const [preferenceData, setPreferenceData] = useState(null);
  const [mandatoryData, setMandatoryData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // State to store placed courses on the schedule grid (e.g. { "Saturday-Slot1": courseObject })
  const [scheduledSlots, setScheduledSlots] = useState({});

  // Fetch Student Preferences & Mandatory Candidates
  const fetchStudentData = useCallback(async (idToFetch) => {
    if (!idToFetch) return;

    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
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

  // --- DRAG & DROP HANDLERS ---

  // Triggered when user starts dragging a mandatory course chip
  const handleDragStart = (e, course, type) => {
    const payload = JSON.stringify({ ...course, candidateType: type });
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  // Handle dropping a course into a timetable cell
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

  // Remove a single course from a specific slot
  const handleRemoveFromSlot = (e, slotKey) => {
    e.stopPropagation();
    setScheduledSlots((prev) => {
      const updated = { ...prev };
      delete updated[slotKey];
      return updated;
    });
  };

  // Reset the entire schedule grid
  const handleResetSchedule = () => {
    setScheduledSlots({});
  };

  return (
    <div className="schedule-builder-container">
      <div className="builder-header">
        <h1>SCHEDULE BUILDER</h1>
        <p className="builder-subtitle">Construct and optimize student schedules based on academic rules & submitted preferences.</p>
      </div>

      {/* Student Lookup Bar */}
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
          {/* Top Panel: 3 Columns Side-By-Side for Draggable Candidates & Preferences */}
          <div className="three-column-tray">
            {/* Column 1: Failed Courses (Draggable) */}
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

            {/* Column 2: Unattended Core Courses (Draggable) */}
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

            {/* Column 3: Submitted Student Preferences */}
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

          {/* Bottom Panel: Interactive Timetable Grid */}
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

export default ScheduleBuilderPage;