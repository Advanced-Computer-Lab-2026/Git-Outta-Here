// // // // import React from 'react';

// // // // export default function StudentsPage() {
// // // //   return (
// // // //     <div className="page-container" style={{ padding: '2rem' }}>
// // // //       <h2 style={{ marginBottom: '1rem', color: '#1e3a8a' }}>Assigned Advisee Roster</h2>
// // // //       <p style={{ color: '#64748b' }}>Welcome to your assigned advisee roster view.</p>
// // // //     </div>
// // // //   );
// // // // }
// import React, { useState, useEffect, useCallback } from 'react';
// import './AdvisingStudentsList.css';

// const AdvisingStudentsList = () => {
//   const [students, setStudents] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState(null);

//   // Toggle states for header overlays
//   const [searchOpen, setSearchOpen] = useState(false);
//   const [filterOpen, setFilterOpen] = useState(false);

//   // Search state (Req 51)
//   const [searchQuery, setSearchQuery] = useState('');

//   // Filter state (Req 52)
//   const [filterParams, setFilterParams] = useState({
//     advisor: '',
//     major: '',
//     advisingReason: '',
//     scheduleStatus: '',
//     pendingRequestType: ''
//   });

//   // Student Details Modal State (Req 53)
//   const [selectedStudent, setSelectedStudent] = useState(null);
//   const [detailLoading, setDetailLoading] = useState(false);
//   const [detailError, setDetailError] = useState(null);

//   // Academic History Modal State (Req 54 - Req 5)
//   const [academicHistory, setAcademicHistory] = useState(null);
//   const [historyLoading, setHistoryLoading] = useState(false);
//   const [historyError, setHistoryError] = useState(null);
//   const [activeHistoryTab, setActiveHistoryTab] = useState('completed');

//   // Academic Year Transcript State (Req 55 - Req 6)
//   const [transcriptData, setTranscriptData] = useState(null);
//   const [transcriptLoading, setTranscriptLoading] = useState(false);
//   const [transcriptError, setTranscriptError] = useState(null);
//   const [activeTranscriptStudent, setActiveTranscriptStudent] = useState(null);
//   const [selectedAcademicYear, setSelectedAcademicYear] = useState('2023-2024');

//   // PDF Download State (Req 56 - Req 7)
//   const [downloadingPdf, setDownloadingPdf] = useState(false);

//   // Fetch all advising students (Req 50)
//   const fetchAllStudents = useCallback(async () => {
//     setLoading(true);
//     setError(null);
//     try {
//       const token = localStorage.getItem('token');
//       const response = await fetch('/api/advisors/advising-students', {
//         method: 'GET',
//         headers: {
//           'Content-Type': 'application/json',
//           'Authorization': `Bearer ${token}`
//         }
//       });

//       const result = await response.json();
//       if (!response.ok) {
//         throw new Error(result.message || 'Failed to fetch advising students');
//       }

//       setStudents(result.data || []);
//     } catch (err) {
//       setError(err.message);
//     } finally {
//       setLoading(false);
//     }
//   }, []);

//   // Search submit handler (Req 51)
//   const handleSearchSubmit = async (e) => {
//     e.preventDefault();
//     if (!searchQuery.trim()) {
//       fetchAllStudents();
//       return;
//     }

//     setLoading(true);
//     setError(null);
//     try {
//       const token = localStorage.getItem('token');
//       const response = await fetch(
//         `/api/advisors/advising-students/search?query=${encodeURIComponent(searchQuery.trim())}`,
//         {
//           method: 'GET',
//           headers: {
//             'Content-Type': 'application/json',
//             'Authorization': `Bearer ${token}`
//           }
//         }
//       );

//       const result = await response.json();
//       if (!response.ok) {
//         throw new Error(result.message || 'Failed to search advising students');
//       }

//       setStudents(result.data || []);
//     } catch (err) {
//       setError(err.message);
//     } finally {
//       setLoading(false);
//     }
//   };

//   // Filter submit handler (Req 52)
//   const handleFilterSubmit = async (e) => {
//     if (e) e.preventDefault();

//     setLoading(true);
//     setError(null);
//     try {
//       const token = localStorage.getItem('token');
//       const queryParams = new URLSearchParams();

//       if (filterParams.advisor) queryParams.append('advisor', filterParams.advisor);
//       if (filterParams.major) queryParams.append('major', filterParams.major);
//       if (filterParams.advisingReason) queryParams.append('advisingReason', filterParams.advisingReason);
//       if (filterParams.scheduleStatus) queryParams.append('scheduleStatus', filterParams.scheduleStatus);
//       if (filterParams.pendingRequestType) queryParams.append('pendingRequestType', filterParams.pendingRequestType);

//       const response = await fetch(
//         `/api/advisors/advising-students/filter?${queryParams.toString()}`,
//         {
//           method: 'GET',
//           headers: {
//             'Content-Type': 'application/json',
//             'Authorization': `Bearer ${token}`
//           }
//         }
//       );

//       const result = await response.json();
//       if (!response.ok) {
//         throw new Error(result.message || 'Failed to filter advising students');
//       }

//       setStudents(result.data || []);
//     } catch (err) {
//       setError(err.message);
//     } finally {
//       setLoading(false);
//     }
//   };

//   // View specific advising student details handler (Req 53)
//   const handleSelectStudent = async (studentIdentifier) => {
//     setDetailLoading(true);
//     setDetailError(null);
//     setSelectedStudent(null);

//     try {
//       const token = localStorage.getItem('token');
//       const response = await fetch(`/api/advisors/advising-students/${studentIdentifier}`, {
//         method: 'GET',
//         headers: {
//           'Content-Type': 'application/json',
//           'Authorization': `Bearer ${token}`
//         }
//       });

//       const result = await response.json();
//       if (!response.ok) {
//         throw new Error(result.message || 'Failed to load student details');
//       }

//       setSelectedStudent(result.data);
//     } catch (err) {
//       setDetailError(err.message);
//     } finally {
//       setDetailLoading(false);
//     }
//   };

//   // View Academic History handler (Req 54 / Req 5)
//   const handleViewAcademicHistory = async (e, studentIdentifier) => {
//     e.stopPropagation();
//     setHistoryLoading(true);
//     setHistoryError(null);
//     setAcademicHistory(null);
//     setActiveHistoryTab('completed');

//     try {
//       const token = localStorage.getItem('token');
//       const response = await fetch(`/api/advisors/academic-history/${studentIdentifier}`, {
//         method: 'GET',
//         headers: {
//           'Content-Type': 'application/json',
//           'Authorization': `Bearer ${token}`
//         }
//       });

//       const result = await response.json();
//       if (!response.ok) {
//         throw new Error(result.message || 'Failed to load academic history');
//       }

//       setAcademicHistory(result.data);
//     } catch (err) {
//       setHistoryError(err.message);
//     } finally {
//       setHistoryLoading(false);
//     }
//   };

//   // Fetch Academic Year Transcript handler (Req 55 / Req 6)
//   const fetchTranscript = useCallback(async (studentId, year) => {
//     setTranscriptLoading(true);
//     setTranscriptError(null);

//     try {
//       const token = localStorage.getItem('token');
//       const response = await fetch(`/api/advisors/transcript/${studentId}/${year}`, {
//         method: 'GET',
//         headers: {
//           'Content-Type': 'application/json',
//           'Authorization': `Bearer ${token}`
//         }
//       });

//       const result = await response.json();
//       if (!response.ok) {
//         throw new Error(result.message || 'Failed to load transcript data');
//       }

//       setTranscriptData(result.data);
//     } catch (err) {
//       setTranscriptError(err.message);
//     } finally {
//       setTranscriptLoading(false);
//     }
//   }, []);

//   // Open Transcript Modal
//   const handleOpenTranscript = (e, studentIdentifier) => {
//     e.stopPropagation();
//     setActiveTranscriptStudent(studentIdentifier);
//     fetchTranscript(studentIdentifier, selectedAcademicYear);
//   };

//   // Handle Year Change inside Transcript Modal
//   const handleYearChange = (newYear) => {
//     setSelectedAcademicYear(newYear);
//     if (activeTranscriptStudent) {
//       fetchTranscript(activeTranscriptStudent, newYear);
//     }
//   };

//   // Download Transcript PDF handler (Req 56 / Req 7)
//   const handleDownloadPDF = async () => {
//     if (!activeTranscriptStudent || !selectedAcademicYear) return;

//     setDownloadingPdf(true);
//     try {
//       const token = localStorage.getItem('token');
//       const response = await fetch(
//         `/api/advisors/transcript/${activeTranscriptStudent}/${selectedAcademicYear}/pdf`,
//         {
//           method: 'GET',
//           headers: {
//             'Authorization': `Bearer ${token}`
//           }
//         }
//       );

//       if (!response.ok) {
//         // Handle error responses returned as JSON
//         let errorMessage = 'Failed to download PDF';
//         try {
//           const errorJson = await response.json();
//           errorMessage = errorJson.message || errorMessage;
//         } catch (_) {
//           // Response is binary or unparseable JSON
//         }
//         throw new Error(errorMessage);
//       }

//       // Convert response stream to blob & initiate download
//       const blob = await response.blob();
//       const url = window.URL.createObjectURL(blob);
//       const link = document.createElement('a');
//       link.href = url;
//       link.setAttribute(
//         'download',
//         `Transcript_${activeTranscriptStudent}_${selectedAcademicYear}.pdf`
//       );
//       document.body.appendChild(link);
//       link.click();
//       link.parentNode.removeChild(link);
//       window.URL.revokeObjectURL(url);
//     } catch (err) {
//       setTranscriptError(err.message);
//     } finally {
//       setDownloadingPdf(false);
//     }
//   };

//   // Reset search and filters
//   const handleResetAll = () => {
//     setSearchQuery('');
//     setFilterParams({
//       advisor: '',
//       major: '',
//       advisingReason: '',
//       scheduleStatus: '',
//       pendingRequestType: ''
//     });
//     setSearchOpen(false);
//     setFilterOpen(false);
//     fetchAllStudents();
//   };

//   useEffect(() => {
//     fetchAllStudents();
//   }, [fetchAllStudents]);

//   return (
//     <div className="dashboard-card students-card-container">
//       {/* Header */}
//       <div className="students-card-header">
//         <h2 className="students-title">STUDENTS</h2>
//         <div className="header-actions">
//           <button
//             type="button"
//             className={`icon-action-btn ${searchOpen ? 'active' : ''}`}
//             aria-label="Search"
//             onClick={() => {
//               setSearchOpen(!searchOpen);
//               if (filterOpen) setFilterOpen(false);
//             }}
//           >
//             <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
//               <circle cx="11" cy="11" r="8"></circle>
//               <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
//             </svg>
//           </button>
//           <button
//             type="button"
//             className={`icon-action-btn ${filterOpen ? 'active' : ''}`}
//             aria-label="Filter"
//             onClick={() => {
//               setFilterOpen(!filterOpen);
//               if (searchOpen) setSearchOpen(false);
//             }}
//           >
//             <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
//               <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
//             </svg>
//           </button>
//         </div>
//       </div>

//       {/* Search Input Bar */}
//       {searchOpen && (
//         <form onSubmit={handleSearchSubmit} className="search-bar-form">
//           <input
//             type="text"
//             className="search-input"
//             placeholder="Search by ID, name, or email..."
//             value={searchQuery}
//             onChange={(e) => setSearchQuery(e.target.value)}
//             autoFocus
//           />
//           <button type="submit" className="search-submit-btn">
//             Search
//           </button>
//           {searchQuery && (
//             <button type="button" className="search-reset-btn" onClick={handleResetAll}>
//               Reset
//             </button>
//           )}
//         </form>
//       )}

//       {/* Filter Panel */}
//       {filterOpen && (
//         <form onSubmit={handleFilterSubmit} className="filter-panel-form">
//           <div className="filter-grid">
//             <div className="filter-group">
//               <label className="filter-label">Advisor</label>
//               <select
//                 className="filter-select"
//                 value={filterParams.advisor}
//                 onChange={(e) => setFilterParams({ ...filterParams, advisor: e.target.value })}
//               >
//                 <option value="">All Advisors</option>
//                 <option value="me">Assigned to Me</option>
//               </select>
//             </div>

//             <div className="filter-group">
//               <label className="filter-label">Major</label>
//               <select
//                 className="filter-select"
//                 value={filterParams.major}
//                 onChange={(e) => setFilterParams({ ...filterParams, major: e.target.value })}
//               >
//                 <option value="">All Majors</option>
//                 <option value="CS">CS</option>
//                 <option value="DMET">DMET</option>
//               </select>
//             </div>

//             <div className="filter-group">
//               <label className="filter-label">Reason</label>
//               <input
//                 type="text"
//                 className="filter-input"
//                 placeholder="e.g. Overload"
//                 value={filterParams.advisingReason}
//                 onChange={(e) => setFilterParams({ ...filterParams, advisingReason: e.target.value })}
//               />
//             </div>

//             <div className="filter-group">
//               <label className="filter-label">Schedule Status</label>
//               <select
//                 className="filter-select"
//                 value={filterParams.scheduleStatus}
//                 onChange={(e) => setFilterParams({ ...filterParams, scheduleStatus: e.target.value })}
//               >
//                 <option value="">All Statuses</option>
//                 <option value="PENDING">PENDING</option>
//                 <option value="APPROVED">APPROVED</option>
//                 <option value="REJECTED">REJECTED</option>
//               </select>
//             </div>

//             <div className="filter-group filter-full-width">
//               <label className="filter-label">Pending Request</label>
//               <select
//                 className="filter-select"
//                 value={filterParams.pendingRequestType}
//                 onChange={(e) => setFilterParams({ ...filterParams, pendingRequestType: e.target.value })}
//               >
//                 <option value="">All Request Types</option>
//                 <option value="SWAP">SWAP</option>
//                 <option value="SLOT_CHANGE">SLOT CHANGE</option>
//                 <option value="EXTRA_HOURS">EXTRA HOURS</option>
//               </select>
//             </div>
//           </div>

//           <div className="filter-actions-bar">
//             <button type="submit" className="search-submit-btn">
//               Apply Filters
//             </button>
//             <button type="button" className="search-reset-btn" onClick={handleResetAll}>
//               Clear
//             </button>
//           </div>
//         </form>
//       )}

//       {/* Content Area */}
//       {loading && <div className="state-message">Loading students...</div>}
//       {error && <div className="state-message error-message">{error}</div>}

//       {!loading && !error && (
//         <>
//           <div className="students-list">
//             {students.length === 0 ? (
//               <div className="state-message">No matching advising students found.</div>
//             ) : (
//               students.map((student, index) => (
//                 <div
//                   key={student.studentID || index}
//                   className="dashboard-item-pill student-item clickable-pill"
//                   onClick={() => handleSelectStudent(student.studentID)}
//                 >
//                   <div className="icon-box-yellow">
//                     <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
//                       <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
//                       <polyline points="22,6 12,13 2,6"></polyline>
//                     </svg>
//                   </div>
//                   <div className="student-details">
//                     <div className="student-name-row">
//                       <span className="student-email">{student.gucEmail.toUpperCase()}</span>
//                       <div className="student-action-btns">
//                         <button
//                           type="button"
//                           className="btn-history-tag"
//                           onClick={(e) => handleViewAcademicHistory(e, student.studentID)}
//                         >
//                           History
//                         </button>
//                         <button
//                           type="button"
//                           className="btn-transcript-tag"
//                           onClick={(e) => handleOpenTranscript(e, student.studentID)}
//                         >
//                           Transcript
//                         </button>
//                       </div>
//                     </div>
//                     <span className="student-subtitle">
//                       {student.studentName !== 'N/A' ? `${student.studentName.toUpperCase()} | ` : ''}ADVISING STUDENT
//                     </span>
//                   </div>
//                 </div>
//               ))
//             )}
//           </div>

//           {/* Bottom Action */}
//           <div className="card-footer">
//             <button type="button" className="btn-yellow view-all-btn" onClick={handleResetAll}>
//               View All
//             </button>
//           </div>
//         </>
//       )}

//       {/* Student Details Overlay (Req 53) */}
//       {(selectedStudent || detailLoading || detailError) && (
//         <div className="modal-backdrop" onClick={() => setSelectedStudent(null)}>
//           <div className="modal-card dashboard-card" onClick={(e) => e.stopPropagation()}>
//             <div className="modal-header">
//               <h3 className="modal-title">STUDENT DETAILS</h3>
//               <button type="button" className="modal-close-btn" onClick={() => setSelectedStudent(null)}>
//                 <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
//                   <line x1="18" y1="6" x2="6" y2="18"></line>
//                   <line x1="6" y1="6" x2="18" y2="18"></line>
//                 </svg>
//               </button>
//             </div>

//             {detailLoading && <div className="state-message">Loading details...</div>}
//             {detailError && <div className="state-message error-message">{detailError}</div>}

//             {selectedStudent && (
//               <div className="modal-body">
//                 <div className="detail-row">
//                   <span className="detail-label">Full Name</span>
//                   <span className="detail-value">{selectedStudent.fullName}</span>
//                 </div>
//                 <div className="detail-row">
//                   <span className="detail-label">Student ID</span>
//                   <span className="detail-value">{selectedStudent.studentId}</span>
//                 </div>
//                 <div className="detail-row">
//                   <span className="detail-label">GUC Email</span>
//                   <span className="detail-value">{selectedStudent.gucEmail}</span>
//                 </div>
//                 <div className="detail-row">
//                   <span className="detail-label">Faculty / Major</span>
//                   <span className="detail-value">{selectedStudent.faculty} - {selectedStudent.major}</span>
//                 </div>
//                 <div className="detail-row">
//                   <span className="detail-label">Semester / Group</span>
//                   <span className="detail-value">Semester {selectedStudent.currentSemester} (Group {selectedStudent.studyGroup})</span>
//                 </div>
//                 <div className="detail-row">
//                   <span className="detail-label">GPA</span>
//                   <span className="detail-value">{selectedStudent.gpa != null ? selectedStudent.gpa : 'N/A'}</span>
//                 </div>
//                 <div className="detail-row">
//                   <span className="detail-label">Academic Standing</span>
//                   <span className="detail-value highlight-standing">{selectedStudent.academicStanding}</span>
//                 </div>
//                 <div className="detail-row">
//                   <span className="detail-label">Enrollment Status</span>
//                   <span className="detail-value">{selectedStudent.enrollmentStatus}</span>
//                 </div>
//                 <div className="detail-row">
//                   <span className="detail-label">Assigned Advisor</span>
//                   <span className="detail-value">
//                     {selectedStudent.assignedAdvisor ? selectedStudent.assignedAdvisor.name : 'Unassigned'}
//                   </span>
//                 </div>
//               </div>
//             )}
//           </div>
//         </div>
//       )}

//       {/* Academic History Overlay (Req 54 / Req 5) */}
//       {(academicHistory || historyLoading || historyError) && (
//         <div className="modal-backdrop" onClick={() => setAcademicHistory(null)}>
//           <div className="modal-card dashboard-card history-modal-card" onClick={(e) => e.stopPropagation()}>
//             <div className="modal-header">
//               <h3 className="modal-title">ACADEMIC HISTORY</h3>
//               <button type="button" className="modal-close-btn" onClick={() => setAcademicHistory(null)}>
//                 <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
//                   <line x1="18" y1="6" x2="6" y2="18"></line>
//                   <line x1="6" y1="6" x2="18" y2="18"></line>
//                 </svg>
//               </button>
//             </div>

//             {historyLoading && <div className="state-message">Loading academic history...</div>}
//             {historyError && <div className="state-message error-message">{historyError}</div>}

//             {academicHistory && (
//               <div className="modal-body">
//                 <div className="history-summary-grid">
//                   <div className="summary-item">
//                     <span className="summary-label">Student</span>
//                     <span className="summary-value">{academicHistory.summary.studentName}</span>
//                   </div>
//                   <div className="summary-item">
//                     <span className="summary-label">ID / Major</span>
//                     <span className="summary-value">{academicHistory.summary.studentId} ({academicHistory.summary.major})</span>
//                   </div>
//                   <div className="summary-item">
//                     <span className="summary-label">GPA</span>
//                     <span className="summary-value">{academicHistory.summary.gpa}</span>
//                   </div>
//                   <div className="summary-item">
//                     <span className="summary-label">Completed Hours</span>
//                     <span className="summary-value">{academicHistory.summary.completedHours} hrs</span>
//                   </div>
//                 </div>

//                 <div className="history-tabs">
//                   <button
//                     type="button"
//                     className={`history-tab-btn ${activeHistoryTab === 'completed' ? 'active' : ''}`}
//                     onClick={() => setActiveHistoryTab('completed')}
//                   >
//                     Completed ({academicHistory.completedCourses.length})
//                   </button>
//                   <button
//                     type="button"
//                     className={`history-tab-btn ${activeHistoryTab === 'current' ? 'active' : ''}`}
//                     onClick={() => setActiveHistoryTab('current')}
//                   >
//                     Current ({academicHistory.currentCourses.length})
//                   </button>
//                   <button
//                     type="button"
//                     className={`history-tab-btn ${activeHistoryTab === 'remaining' ? 'active' : ''}`}
//                     onClick={() => setActiveHistoryTab('remaining')}
//                   >
//                     Remaining ({academicHistory.remainingCourses.length})
//                   </button>
//                 </div>

//                 <div className="history-course-list">
//                   {activeHistoryTab === 'completed' && (
//                     academicHistory.completedCourses.length === 0 ? (
//                       <div className="state-message">No completed courses recorded.</div>
//                     ) : (
//                       academicHistory.completedCourses.map((c, i) => (
//                         <div key={i} className="history-course-row">
//                           <div className="course-main-info">
//                             <span className="course-code">{c.courseCode} - {c.courseName}</span>
//                             <span className="course-sub">Semester: {c.semesterTaken} | Hours: {c.creditHours}</span>
//                           </div>
//                           <span className="grade-badge">{c.grade}</span>
//                         </div>
//                       ))
//                     )
//                   )}

//                   {activeHistoryTab === 'current' && (
//                     academicHistory.currentCourses.length === 0 ? (
//                       <div className="state-message">No current courses enrolled.</div>
//                     ) : (
//                       academicHistory.currentCourses.map((c, i) => (
//                         <div key={i} className="history-course-row">
//                           <div className="course-main-info">
//                             <span className="course-code">{c.courseCode} - {c.courseName}</span>
//                             <span className="course-sub">Semester: {c.semester} | Hours: {c.creditHours}</span>
//                           </div>
//                           <span className="current-badge">IN PROGRESS</span>
//                         </div>
//                       ))
//                     )
//                   )}

//                   {activeHistoryTab === 'remaining' && (
//                     academicHistory.remainingCourses.length === 0 ? (
//                       <div className="state-message">No remaining courses. All requirements met!</div>
//                     ) : (
//                       academicHistory.remainingCourses.map((c, i) => (
//                         <div key={i} className="history-course-row">
//                           <div className="course-main-info">
//                             <span className="course-code">{c.courseCode} - {c.courseName}</span>
//                             <span className="course-sub">Hours: {c.creditHours} | Season: {c.offeringSeason}</span>
//                           </div>
//                           <span className="remaining-badge">REMAINING</span>
//                         </div>
//                       ))
//                     )
//                   )}
//                 </div>
//               </div>
//             )}
//           </div>
//         </div>
//       )}

//       {/* Academic Year Transcript Overlay (Req 55 & 56 / Req 6 & 7) */}
//       {(activeTranscriptStudent || transcriptLoading || transcriptError) && (
//         <div className="modal-backdrop" onClick={() => setActiveTranscriptStudent(null)}>
//           <div className="modal-card dashboard-card history-modal-card" onClick={(e) => e.stopPropagation()}>
//             <div className="modal-header">
//               <h3 className="modal-title">ACADEMIC TRANSCRIPT</h3>
//               <button
//                 type="button"
//                 className="modal-close-btn"
//                 onClick={() => setActiveTranscriptStudent(null)}
//               >
//                 <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
//                   <line x1="18" y1="6" x2="6" y2="18"></line>
//                   <line x1="6" y1="6" x2="18" y2="18"></line>
//                 </svg>
//               </button>
//             </div>

//             {/* Year Selection Dropdown & PDF Download Action */}
//             <div className="transcript-year-bar">
//               <div className="year-selector-group">
//                 <label className="filter-label">Academic Year</label>
//                 <select
//                   className="filter-select transcript-year-select"
//                   value={selectedAcademicYear}
//                   onChange={(e) => handleYearChange(e.target.value)}
//                 >
//                   <option value="2023-2024">2023-2024</option>
//                   <option value="2022-2023">2022-2023</option>
//                   <option value="2021-2022">2021-2022</option>
//                 </select>
//               </div>

//               <button
//                 type="button"
//                 className="btn-download-pdf"
//                 onClick={handleDownloadPDF}
//                 disabled={downloadingPdf || transcriptLoading}
//               >
//                 <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
//                   <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
//                   <polyline points="7 10 12 15 17 10"></polyline>
//                   <line x1="12" y1="15" x2="12" y2="3"></line>
//                 </svg>
//                 {downloadingPdf ? 'Downloading...' : 'Download PDF'}
//               </button>
//             </div>

//             {transcriptLoading && <div className="state-message">Loading transcript data...</div>}
//             {transcriptError && <div className="state-message error-message">{transcriptError}</div>}

//             {transcriptData && !transcriptLoading && (
//               <div className="modal-body">
//                 {/* Summary Banner */}
//                 <div className="history-summary-grid">
//                   <div className="summary-item">
//                     <span className="summary-label">Student</span>
//                     <span className="summary-value">{transcriptData.studentDetails.studentName}</span>
//                   </div>
//                   <div className="summary-item">
//                     <span className="summary-label">Cumulative GPA</span>
//                     <span className="summary-value">{transcriptData.studentDetails.cumulativeGPA}</span>
//                   </div>
//                   <div className="summary-item">
//                     <span className="summary-label">Year GPA</span>
//                     <span className="summary-value">{transcriptData.summary.academicYearGPA}</span>
//                   </div>
//                   <div className="summary-item">
//                     <span className="summary-label">Credits (Earned / Attempted)</span>
//                     <span className="summary-value">
//                       {transcriptData.summary.totalCreditsEarned} / {transcriptData.summary.totalCreditsAttempted} hrs
//                     </span>
//                   </div>
//                 </div>

//                 {/* Term Season Sections */}
//                 <div className="transcript-terms-container">
//                   {Object.entries(transcriptData.transcript).map(([seasonKey, courses]) => {
//                     if (!courses || courses.length === 0) return null;
//                     return (
//                       <div key={seasonKey} className="transcript-season-block">
//                         <div className="season-title">{seasonKey.replace('_', ' ')} SEMESTER</div>
//                         <div className="history-course-list">
//                           {courses.map((c, i) => (
//                             <div key={i} className="history-course-row">
//                               <div className="course-main-info">
//                                 <span className="course-code">{c.courseCode} - {c.courseName}</span>
//                                 <span className="course-sub">Semester {c.semester} | Hours: {c.creditHours}</span>
//                               </div>
//                               <span className="grade-badge">{c.grade}</span>
//                             </div>
//                           ))}
//                         </div>
//                       </div>
//                     );
//                   })}

//                   {Object.values(transcriptData.transcript).every((arr) => !arr || arr.length === 0) && (
//                     <div className="state-message">No course records found for {selectedAcademicYear}.</div>
//                   )}
//                 </div>
//               </div>
//             )}
//           </div>
//         </div>
//       )}
//     </div>
//   );
// };

// export default AdvisingStudentsList;

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import './AdvisingStudentsList.css';

const AdvisingStudentsList = () => {
  const navigate = useNavigate();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Toggle states for header overlays
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);

  // Search state (Req 51)
  const [searchQuery, setSearchQuery] = useState('');

  // Filter state (Req 52)
  const [filterParams, setFilterParams] = useState({
    advisor: '',
    major: '',
    advisingReason: '',
    scheduleStatus: '',
    pendingRequestType: ''
  });

  // Student Details Modal State (Req 53)
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  // Academic History Modal State (Req 54 / Req 5)
  const [academicHistory, setAcademicHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [activeHistoryTab, setActiveHistoryTab] = useState('completed');

  // Academic Year Transcript State (Req 55 & 56 / Req 6 & 7)
  const [transcriptData, setTranscriptData] = useState(null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptError, setTranscriptError] = useState(null);
  const [activeTranscriptStudent, setActiveTranscriptStudent] = useState(null);
  const [selectedAcademicYear, setSelectedAcademicYear] = useState('2023-2024');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Scheduling Preferences Modal State (Req 58 / Req 8)
  const [preferenceData, setPreferenceData] = useState(null);
  const [preferenceLoading, setPreferenceLoading] = useState(false);
  const [preferenceError, setPreferenceError] = useState(null);
  const [activePrefStudentId, setActivePrefStudentId] = useState(null);

  // Mandatory Candidates Modal State (Req 61 / Req 9)
  const [mandatoryData, setMandatoryData] = useState(null);
  const [mandatoryLoading, setMandatoryLoading] = useState(false);
  const [mandatoryError, setMandatoryError] = useState(null);
  const [activeMandatoryStudentId, setActiveMandatoryStudentId] = useState(null);
  const [activeMandatoryTab, setActiveMandatoryTab] = useState('failed');

  // Fetch all advising students (Req 50)
  const fetchAllStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/advisors/advising-students', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch advising students');
      }

      setStudents(result.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Search submit handler (Req 51)
  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      fetchAllStudents();
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `/api/advisors/advising-students/search?query=${encodeURIComponent(searchQuery.trim())}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        }
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to search advising students');
      }

      setStudents(result.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Filter submit handler (Req 52)
  const handleFilterSubmit = async (e) => {
    if (e) e.preventDefault();

    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const queryParams = new URLSearchParams();

      if (filterParams.advisor) queryParams.append('advisor', filterParams.advisor);
      if (filterParams.major) queryParams.append('major', filterParams.major);
      if (filterParams.advisingReason) queryParams.append('advisingReason', filterParams.advisingReason);
      if (filterParams.scheduleStatus) queryParams.append('scheduleStatus', filterParams.scheduleStatus);
      if (filterParams.pendingRequestType) queryParams.append('pendingRequestType', filterParams.pendingRequestType);

      const response = await fetch(
        `/api/advisors/advising-students/filter?${queryParams.toString()}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        }
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to filter advising students');
      }

      setStudents(result.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // View specific advising student details handler (Req 53)
  const handleSelectStudent = async (studentIdentifier) => {
    setDetailLoading(true);
    setDetailError(null);
    setSelectedStudent(null);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/advisors/advising-students/${studentIdentifier}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to load student details');
      }

      setSelectedStudent(result.data);
    } catch (err) {
      setDetailError(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  // View Academic History handler (Req 54 / Req 5)
  const handleViewAcademicHistory = async (e, studentIdentifier) => {
    e.stopPropagation();
    setHistoryLoading(true);
    setHistoryError(null);
    setAcademicHistory(null);
    setActiveHistoryTab('completed');

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/advisors/academic-history/${studentIdentifier}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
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

  // Fetch Academic Year Transcript handler (Req 55 / Req 6)
  const fetchTranscript = useCallback(async (studentId, year) => {
    setTranscriptLoading(true);
    setTranscriptError(null);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/advisors/transcript/${studentId}/${year}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to load transcript data');
      }

      setTranscriptData(result.data);
    } catch (err) {
      setTranscriptError(err.message);
    } finally {
      setTranscriptLoading(false);
    }
  }, []);

  // Open Transcript Modal
  const handleOpenTranscript = (e, studentIdentifier) => {
    e.stopPropagation();
    setActiveTranscriptStudent(studentIdentifier);
    fetchTranscript(studentIdentifier, selectedAcademicYear);
  };

  // Handle Year Change inside Transcript Modal
  const handleYearChange = (newYear) => {
    setSelectedAcademicYear(newYear);
    if (activeTranscriptStudent) {
      fetchTranscript(activeTranscriptStudent, newYear);
    }
  };

  // Download Transcript PDF handler (Req 56 / Req 7)
  const handleDownloadPDF = async () => {
    if (!activeTranscriptStudent || !selectedAcademicYear) return;

    setDownloadingPdf(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `/api/advisors/transcript/${activeTranscriptStudent}/${selectedAcademicYear}/pdf`,
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );

      if (!response.ok) {
        let errorMessage = 'Failed to download PDF';
        try {
          const errorJson = await response.json();
          errorMessage = errorJson.message || errorMessage;
        } catch (_) {}
        throw new Error(errorMessage);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `Transcript_${activeTranscriptStudent}_${selectedAcademicYear}.pdf`
      );
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setTranscriptError(err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Open Scheduling Preferences Modal (Req 58 / Req 8)
  const handleOpenPreferences = async (e, studentIdentifier) => {
    e.stopPropagation();
    setActivePrefStudentId(studentIdentifier);
    setPreferenceLoading(true);
    setPreferenceError(null);
    setPreferenceData(null);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/advisors/scheduling-preferences/${studentIdentifier}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch scheduling preferences');
      }

      setPreferenceData(result.data);
    } catch (err) {
      setPreferenceError(err.message);
    } finally {
      setPreferenceLoading(false);
    }
  };

  // Redirect to Schedule Builder Page with preserved Student ID (Req 58 / Req 8)
  const handleNavigateToScheduleBuilder = (studentId) => {
    // Navigates directly via client-side router, preserving auth token in localStorage
    navigate(`/advisor/schedule-builder?studentId=${encodeURIComponent(studentId)}`);
  };

  // Reset search and filters
  const handleResetAll = () => {
    setSearchQuery('');
    setFilterParams({
      advisor: '',
      major: '',
      advisingReason: '',
      scheduleStatus: '',
      pendingRequestType: ''
    });
    setSearchOpen(false);
    setFilterOpen(false);
    fetchAllStudents();
  };

  // Fetch & Open Mandatory Candidates Modal (Req 61 / Req 9)
  const handleOpenMandatoryCandidates = async (e, studentIdentifier) => {
    e.stopPropagation();
    setActiveMandatoryStudentId(studentIdentifier);
    setMandatoryLoading(true);
    setMandatoryError(null);
    setMandatoryData(null);
    setActiveMandatoryTab('failed');

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/advisors/mandatory-candidates/${studentIdentifier}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch mandatory candidates');
      }

      setMandatoryData(result.data);
    } catch (err) {
      setMandatoryError(err.message);
    } finally {
      setMandatoryLoading(false);
    }
  };

  useEffect(() => {
    fetchAllStudents();
  }, [fetchAllStudents]);

  return (
    <div className="dashboard-card students-card-container">
      {/* Header */}
      <div className="students-card-header">
        <h2 className="students-title">STUDENTS</h2>
        <div className="header-actions">
          <button
            type="button"
            className={`icon-action-btn ${searchOpen ? 'active' : ''}`}
            aria-label="Search"
            onClick={() => {
              setSearchOpen(!searchOpen);
              if (filterOpen) setFilterOpen(false);
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
          </button>
          <button
            type="button"
            className={`icon-action-btn ${filterOpen ? 'active' : ''}`}
            aria-label="Filter"
            onClick={() => {
              setFilterOpen(!filterOpen);
              if (searchOpen) setSearchOpen(false);
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
            </svg>
          </button>
        </div>
      </div>

      {/* Search Input Bar */}
      {searchOpen && (
        <form onSubmit={handleSearchSubmit} className="search-bar-form">
          <input
            type="text"
            className="search-input"
            placeholder="Search by ID, name, or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          <button type="submit" className="search-submit-btn">
            Search
          </button>
          {searchQuery && (
            <button type="button" className="search-reset-btn" onClick={handleResetAll}>
              Reset
            </button>
          )}
        </form>
      )}

      {/* Filter Panel */}
      {filterOpen && (
        <form onSubmit={handleFilterSubmit} className="filter-panel-form">
          <div className="filter-grid">
            <div className="filter-group">
              <label className="filter-label">Advisor</label>
              <select
                className="filter-select"
                value={filterParams.advisor}
                onChange={(e) => setFilterParams({ ...filterParams, advisor: e.target.value })}
              >
                <option value="">All Advisors</option>
                <option value="me">Assigned to Me</option>
              </select>
            </div>

            <div className="filter-group">
              <label className="filter-label">Major</label>
              <select
                className="filter-select"
                value={filterParams.major}
                onChange={(e) => setFilterParams({ ...filterParams, major: e.target.value })}
              >
                <option value="">All Majors</option>
                <option value="CS">CS</option>
                <option value="DMET">DMET</option>
              </select>
            </div>

            <div className="filter-group">
              <label className="filter-label">Reason</label>
              <input
                type="text"
                className="filter-input"
                placeholder="e.g. Overload"
                value={filterParams.advisingReason}
                onChange={(e) => setFilterParams({ ...filterParams, advisingReason: e.target.value })}
              />
            </div>

            <div className="filter-group">
              <label className="filter-label">Schedule Status</label>
              <select
                className="filter-select"
                value={filterParams.scheduleStatus}
                onChange={(e) => setFilterParams({ ...filterParams, scheduleStatus: e.target.value })}
              >
                <option value="">All Statuses</option>
                <option value="PENDING">PENDING</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>

            <div className="filter-group filter-full-width">
              <label className="filter-label">Pending Request</label>
              <select
                className="filter-select"
                value={filterParams.pendingRequestType}
                onChange={(e) => setFilterParams({ ...filterParams, pendingRequestType: e.target.value })}
              >
                <option value="">All Request Types</option>
                <option value="SWAP">SWAP</option>
                <option value="SLOT_CHANGE">SLOT CHANGE</option>
                <option value="EXTRA_HOURS">EXTRA HOURS</option>
              </select>
            </div>
          </div>

          <div className="filter-actions-bar">
            <button type="submit" className="search-submit-btn">
              Apply Filters
            </button>
            <button type="button" className="search-reset-btn" onClick={handleResetAll}>
              Clear
            </button>
          </div>
        </form>
      )}

      {/* Content Area */}
      {loading && <div className="state-message">Loading students...</div>}
      {error && <div className="state-message error-message">{error}</div>}

      {!loading && !error && (
        <>
          <div className="students-list">
            {students.length === 0 ? (
              <div className="state-message">No matching advising students found.</div>
            ) : (
              students.map((student, index) => (
                <div
                  key={student.studentID || index}
                  className="dashboard-item-pill student-item clickable-pill"
                  onClick={() => handleSelectStudent(student.studentID)}
                >
                  <div className="icon-box-yellow">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                      <polyline points="22,6 12,13 2,6"></polyline>
                    </svg>
                  </div>
                  <div className="student-details">
                    <div className="student-name-row">
                      <span className="student-email">{student.gucEmail.toUpperCase()}</span>
                      <div className="student-action-btns">
                        <button
                          type="button"
                          className="btn-pref-tag"
                          onClick={(e) => handleOpenPreferences(e, student.studentID)}
                        >
                          Preferences
                        </button>
                        <button
                          type="button"
                          className="btn-history-tag"
                          onClick={(e) => handleViewAcademicHistory(e, student.studentID)}
                        >
                          History
                        </button>
                        <button
                          type="button"
                          className="btn-transcript-tag"
                          onClick={(e) => handleOpenTranscript(e, student.studentID)}
                        >
                          Transcript
                        </button>
                        <button
                          type="button"
                          className="btn-mandatory-tag"
                          onClick={(e) => handleOpenMandatoryCandidates(e, student.studentID)}
                        >
                          Mandatory
                        </button>
                      </div>
                    </div>
                    <span className="student-subtitle">
                      {student.studentName !== 'N/A' ? `${student.studentName.toUpperCase()} | ` : ''}ADVISING STUDENT
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Bottom Action */}
          <div className="card-footer">
            <button type="button" className="btn-yellow view-all-btn" onClick={handleResetAll}>
              View All
            </button>
          </div>
        </>
      )}

      {/* Student Details Overlay (Req 53) */}
      {(selectedStudent || detailLoading || detailError) && (
        <div className="modal-backdrop" onClick={() => setSelectedStudent(null)}>
          <div className="modal-card dashboard-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">STUDENT DETAILS</h3>
              <button type="button" className="modal-close-btn" onClick={() => setSelectedStudent(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            {detailLoading && <div className="state-message">Loading details...</div>}
            {detailError && <div className="state-message error-message">{detailError}</div>}

            {selectedStudent && (
              <div className="modal-body">
                <div className="detail-row">
                  <span className="detail-label">Full Name</span>
                  <span className="detail-value">{selectedStudent.fullName}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Student ID</span>
                  <span className="detail-value">{selectedStudent.studentId}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">GUC Email</span>
                  <span className="detail-value">{selectedStudent.gucEmail}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Faculty / Major</span>
                  <span className="detail-value">{selectedStudent.faculty} - {selectedStudent.major}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Semester / Group</span>
                  <span className="detail-value">Semester {selectedStudent.currentSemester} (Group {selectedStudent.studyGroup})</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">GPA</span>
                  <span className="detail-value">{selectedStudent.gpa != null ? selectedStudent.gpa : 'N/A'}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Academic Standing</span>
                  <span className="detail-value highlight-standing">{selectedStudent.academicStanding}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Enrollment Status</span>
                  <span className="detail-value">{selectedStudent.enrollmentStatus}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Assigned Advisor</span>
                  <span className="detail-value">
                    {selectedStudent.assignedAdvisor ? selectedStudent.assignedAdvisor.name : 'Unassigned'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Academic History Overlay (Req 54 / Req 5) */}
      {(academicHistory || historyLoading || historyError) && (
        <div className="modal-backdrop" onClick={() => setAcademicHistory(null)}>
          <div className="modal-card dashboard-card history-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">ACADEMIC HISTORY</h3>
              <button type="button" className="modal-close-btn" onClick={() => setAcademicHistory(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            {historyLoading && <div className="state-message">Loading academic history...</div>}
            {historyError && <div className="state-message error-message">{historyError}</div>}

            {academicHistory && (
              <div className="modal-body">
                <div className="history-summary-grid">
                  <div className="summary-item">
                    <span className="summary-label">Student</span>
                    <span className="summary-value">{academicHistory.summary.studentName}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">ID / Major</span>
                    <span className="summary-value">{academicHistory.summary.studentId} ({academicHistory.summary.major})</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">GPA</span>
                    <span className="summary-value">{academicHistory.summary.gpa}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Completed Hours</span>
                    <span className="summary-value">{academicHistory.summary.completedHours} hrs</span>
                  </div>
                </div>

                <div className="history-tabs">
                  <button
                    type="button"
                    className={`history-tab-btn ${activeHistoryTab === 'completed' ? 'active' : ''}`}
                    onClick={() => setActiveHistoryTab('completed')}
                  >
                    Completed ({academicHistory.completedCourses.length})
                  </button>
                  <button
                    type="button"
                    className={`history-tab-btn ${activeHistoryTab === 'current' ? 'active' : ''}`}
                    onClick={() => setActiveHistoryTab('current')}
                  >
                    Current ({academicHistory.currentCourses.length})
                  </button>
                  <button
                    type="button"
                    className={`history-tab-btn ${activeHistoryTab === 'remaining' ? 'active' : ''}`}
                    onClick={() => setActiveHistoryTab('remaining')}
                  >
                    Remaining ({academicHistory.remainingCourses.length})
                  </button>
                </div>

                <div className="history-course-list">
                  {activeHistoryTab === 'completed' && (
                    academicHistory.completedCourses.length === 0 ? (
                      <div className="state-message">No completed courses recorded.</div>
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
                      <div className="state-message">No current courses enrolled.</div>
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
                      <div className="state-message">No remaining courses. All requirements met!</div>
                    ) : (
                      academicHistory.remainingCourses.map((c, i) => (
                        <div key={i} className="history-course-row">
                          <div className="course-main-info">
                            <span className="course-code">{c.courseCode} - {c.courseName}</span>
                            <span className="course-sub">Hours: {c.creditHours} | Season: {c.offeringSeason}</span>
                          </div>
                          <span className="remaining-badge">REMAINING</span>
                        </div>
                      ))
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Academic Year Transcript Overlay (Req 55 & 56 / Req 6 & 7) */}
      {(activeTranscriptStudent || transcriptLoading || transcriptError) && (
        <div className="modal-backdrop" onClick={() => setActiveTranscriptStudent(null)}>
          <div className="modal-card dashboard-card history-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">ACADEMIC TRANSCRIPT</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setActiveTranscriptStudent(null)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            {/* Year Selection Dropdown & PDF Download Action */}
            <div className="transcript-year-bar">
              <div className="year-selector-group">
                <label className="filter-label">Academic Year</label>
                <select
                  className="filter-select transcript-year-select"
                  value={selectedAcademicYear}
                  onChange={(e) => handleYearChange(e.target.value)}
                >
                  <option value="2023-2024">2023-2024</option>
                  <option value="2022-2023">2022-2023</option>
                  <option value="2021-2022">2021-2022</option>
                </select>
              </div>

              <button
                type="button"
                className="btn-download-pdf"
                onClick={handleDownloadPDF}
                disabled={downloadingPdf || transcriptLoading}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
                {downloadingPdf ? 'Downloading...' : 'Download PDF'}
              </button>
            </div>

            {transcriptLoading && <div className="state-message">Loading transcript data...</div>}
            {transcriptError && <div className="state-message error-message">{transcriptError}</div>}

            {transcriptData && !transcriptLoading && (
              <div className="modal-body">
                {/* Summary Banner */}
                <div className="history-summary-grid">
                  <div className="summary-item">
                    <span className="summary-label">Student</span>
                    <span className="summary-value">{transcriptData.studentDetails.studentName}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Cumulative GPA</span>
                    <span className="summary-value">{transcriptData.studentDetails.cumulativeGPA}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Year GPA</span>
                    <span className="summary-value">{transcriptData.summary.academicYearGPA}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Credits (Earned / Attempted)</span>
                    <span className="summary-value">
                      {transcriptData.summary.totalCreditsEarned} / {transcriptData.summary.totalCreditsAttempted} hrs
                    </span>
                  </div>
                </div>

                {/* Term Season Sections */}
                <div className="transcript-terms-container">
                  {Object.entries(transcriptData.transcript).map(([seasonKey, courses]) => {
                    if (!courses || courses.length === 0) return null;
                    return (
                      <div key={seasonKey} className="transcript-season-block">
                        <div className="season-title">{seasonKey.replace('_', ' ')} SEMESTER</div>
                        <div className="history-course-list">
                          {courses.map((c, i) => (
                            <div key={i} className="history-course-row">
                              <div className="course-main-info">
                                <span className="course-code">{c.courseCode} - {c.courseName}</span>
                                <span className="course-sub">Semester {c.semester} | Hours: {c.creditHours}</span>
                              </div>
                              <span className="grade-badge">{c.grade}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}

                  {Object.values(transcriptData.transcript).every((arr) => !arr || arr.length === 0) && (
                    <div className="state-message">No course records found for {selectedAcademicYear}.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Scheduling Preferences Overlay (Req 58 / Req 8) */}
      {(activePrefStudentId || preferenceLoading || preferenceError) && (
        <div className="modal-backdrop" onClick={() => setActivePrefStudentId(null)}>
          <div className="modal-card dashboard-card history-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">SCHEDULING PREFERENCES</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setActivePrefStudentId(null)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            {preferenceLoading && <div className="state-message">Loading preferences...</div>}
            {preferenceError && <div className="state-message error-message">{preferenceError}</div>}

            {preferenceData && !preferenceLoading && (
              <div className="modal-body">
                {/* Student Details Summary Header */}
                <div className="history-summary-grid">
                  <div className="summary-item">
                    <span className="summary-label">Student</span>
                    <span className="summary-value">{preferenceData.studentDetails.studentName}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">ID / Major</span>
                    <span className="summary-value">
                      {preferenceData.studentDetails.studentId} ({preferenceData.studentDetails.major})
                    </span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Advisor</span>
                    <span className="summary-value">{preferenceData.studentDetails.advisor}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Submission Status</span>
                    <span className="summary-value highlight-standing">
                      {preferenceData.hasSubmittedPreferences ? 'SUBMITTED' : 'NOT SUBMITTED'}
                    </span>
                  </div>
                </div>

                {/* Preferences Body / Unsubmitted Warning */}
                {!preferenceData.hasSubmittedPreferences ? (
                  <div className="pref-notice-box">
                    <p className="pref-notice-text">
                      No scheduling preferences submitted by this student. Schedule can be created/updated using standard academic rules.
                    </p>
                  </div>
                ) : (
                  <div className="pref-details-container">
                    <div className="pref-section">
                      <span className="pref-label">Preferred Days Off:</span>
                      <div className="pref-tags-row">
                        {preferenceData.preferences.preferredDaysOff.length > 0 ? (
                          preferenceData.preferences.preferredDaysOff.map((day, idx) => (
                            <span key={idx} className="pref-pill-tag">{day}</span>
                          ))
                        ) : (
                          <span className="pref-none">None specified</span>
                        )}
                      </div>
                    </div>

                    <div className="pref-section">
                      <span className="pref-label">Preferred Time Slots:</span>
                      <div className="pref-tags-row">
                        {preferenceData.preferences.preferredTimeSlots.length > 0 ? (
                          preferenceData.preferences.preferredTimeSlots.map((slot, idx) => (
                            <span key={idx} className="pref-pill-tag">{slot}</span>
                          ))
                        ) : (
                          <span className="pref-none">None specified</span>
                        )}
                      </div>
                    </div>

                    <div className="pref-section">
                      <span className="pref-label">Priority Order:</span>
                      <ol className="pref-priority-list">
                        {preferenceData.preferences.priorityOrder.map((p, idx) => (
                          <li key={idx}>{p}</li>
                        ))}
                      </ol>
                    </div>

                    <div className="pref-section">
                      <span className="pref-label">Notes:</span>
                      <p className="pref-notes-text">{preferenceData.preferences.notes}</p>
                    </div>
                  </div>
                )}

                {/* Redirect Action Footer to Schedule Builder */}
                <div className="modal-footer-actions">
                  <button
                    type="button"
                    className="btn-yellow full-width-btn"
                    onClick={() => handleNavigateToScheduleBuilder(preferenceData.studentDetails.studentId)}
                  >
                    Open in Schedule Builder
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Mandatory Course Candidates Overlay (Req 61 / Req 9) */}
      {(activeMandatoryStudentId || mandatoryLoading || mandatoryError) && (
        <div className="modal-backdrop" onClick={() => setActiveMandatoryStudentId(null)}>
          <div className="modal-card dashboard-card history-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">MANDATORY COURSE CANDIDATES</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setActiveMandatoryStudentId(null)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            {mandatoryLoading && <div className="state-message">Loading mandatory candidates...</div>}
            {mandatoryError && <div className="state-message error-message">{mandatoryError}</div>}

            {mandatoryData && !mandatoryLoading && (
              <div className="modal-body">
                {/* Summary Grid */}
                <div className="history-summary-grid">
                  <div className="summary-item">
                    <span className="summary-label">Student</span>
                    <span className="summary-value">{mandatoryData.studentDetails.studentName}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">ID / Major</span>
                    <span className="summary-value">{mandatoryData.studentDetails.studentId} ({mandatoryData.studentDetails.major})</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Failed Candidates</span>
                    <span className="summary-value">{mandatoryData.summary.totalFailedCandidates}</span>
                  </div>
                  <div className="summary-item">
                    <span className="summary-label">Unattended Candidates</span>
                    <span className="summary-value">{mandatoryData.summary.totalUnattendedCandidates}</span>
                  </div>
                </div>

                {/* Navigation Tabs */}
                <div className="history-tabs">
                  <button
                    type="button"
                    className={`history-tab-btn ${activeMandatoryTab === 'failed' ? 'active' : ''}`}
                    onClick={() => setActiveMandatoryTab('failed')}
                  >
                    Failed Courses ({mandatoryData.mandatoryCandidates.failedCourses.length})
                  </button>
                  <button
                    type="button"
                    className={`history-tab-btn ${activeMandatoryTab === 'unattended' ? 'active' : ''}`}
                    onClick={() => setActiveMandatoryTab('unattended')}
                  >
                    Unattended Courses ({mandatoryData.mandatoryCandidates.unattendedCourses.length})
                  </button>
                </div>

                {/* Course List */}
                <div className="history-course-list">
                  {activeMandatoryTab === 'failed' && (
                    mandatoryData.mandatoryCandidates.failedCourses.length === 0 ? (
                      <div className="state-message">No failed course candidates.</div>
                    ) : (
                      mandatoryData.mandatoryCandidates.failedCourses.map((c, i) => (
                        <div key={i} className="history-course-row">
                          <div className="course-main-info">
                            <span className="course-code">{c.courseCode} - {c.courseName}</span>
                            <span className="course-sub">
                              Semester Failed: {c.failedSemester} | Credit Hours: {c.creditHours}
                            </span>
                            <small className="mandatory-reason">{c.reason}</small>
                          </div>
                          <span className="grade-badge">{c.grade}</span>
                        </div>
                      ))
                    )
                  )}

                  {activeMandatoryTab === 'unattended' && (
                    mandatoryData.mandatoryCandidates.unattendedCourses.length === 0 ? (
                      <div className="state-message">No unattended core courses.</div>
                    ) : (
                      mandatoryData.mandatoryCandidates.unattendedCourses.map((c, i) => (
                        <div key={i} className="history-course-row">
                          <div className="course-main-info">
                            <span className="course-code">{c.courseCode} - {c.courseName}</span>
                            <span className="course-sub">
                              Hours: {c.creditHours} | Recommended Semesters: {c.recommendedSemesters.join(', ') || 'N/A'}
                            </span>
                            <small className="mandatory-reason">{c.reason}</small>
                          </div>
                          <span className="remaining-badge">UNATTENDED</span>
                        </div>
                      ))
                    )
                  )}
                </div>

                {/* Redirect Action Footer */}
                <div className="modal-footer-actions">
                  <button
                    type="button"
                    className="btn-yellow full-width-btn"
                    onClick={() => handleNavigateToScheduleBuilder(mandatoryData.studentDetails.studentId)}
                  >
                    Open in Schedule Builder
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdvisingStudentsList;