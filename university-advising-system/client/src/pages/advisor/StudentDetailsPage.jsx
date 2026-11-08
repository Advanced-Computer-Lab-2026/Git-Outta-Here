// import React, { useState, useEffect, useCallback } from 'react';
// import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
// import { getAuthToken } from '../../services/authStorage';
// import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
// import '../../components/common/ExtraHours/extraHours.css';

// export default function StudentDetailsPage() {
//   const { id } = useParams();
//   const navigate = useNavigate();
//   const [searchParams, setSearchParams] = useSearchParams();

//   const currentTab = searchParams.get('tab') || 'overview';
//   const [activeTab, setActiveTab] = useState(currentTab);

//   const [student, setStudent] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState(null);

//   const [academicData, setAcademicData] = useState(null);
//   const [transcriptData, setTranscriptData] = useState(null);
//   const [selectedYear, setSelectedYear] = useState('2023-2024');
//   const [prefData, setPrefData] = useState(null);
//   const [mandData, setMandData] = useState(null);
//   const [historyTab, setHistoryTab] = useState('completed');
//   const [subLoading, setSubLoading] = useState(false);

//   useEffect(() => {
//     const tabFromUrl = searchParams.get('tab') || 'overview';
//     setActiveTab(tabFromUrl);
//     if (tabFromUrl !== 'overview') {
//       loadTabData(tabFromUrl);
//     }
//   }, [searchParams]);

//   useEffect(() => {
//     const fetchDetails = async () => {
//       try {
//         setLoading(true);
//         const token = getAuthToken();
//         const response = await fetch(`/api/advisors/advising-students/${id}`, {
//           method: 'GET',
//           headers: {
//             'Content-Type': 'application/json',
//             'Authorization': `Bearer ${token}`
//           }
//         });
//         const result = await response.json();
//         if (!response.ok) {
//           throw new Error(result.message || 'Student not found.');
//         }
//         setStudent(result.data);
//       } catch (err) {
//         setError(err.message);
//       } finally {
//         setLoading(false);
//       }
//     };
//     if (id) {
//       fetchDetails();
//     }
//   }, [id]);

//   const loadTabData = useCallback(async (tabName, year = selectedYear) => {
//     setSubLoading(true);
//     try {
//       const token = getAuthToken();
//       const headers = { 'Authorization': `Bearer ${token}` };

//       if (tabName === 'academic' && (!academicData || year !== selectedYear)) {
//         const [histRes, transRes] = await Promise.all([
//           fetch(`/api/advisors/academic-history/${id}`, { headers }),
//           fetch(`/api/advisors/transcript/${id}/${year}`, { headers })
//         ]);
//         const histJson = await histRes.json();
//         const transJson = await transRes.json();
//         if (histRes.ok) setAcademicData(histJson.data);
//         if (transRes.ok) setTranscriptData(transJson.data);
//       } else if (tabName === 'advising' && !prefData) {
//         const [pRes, mRes] = await Promise.all([
//           fetch(`/api/advisors/scheduling-preferences/${id}`, { headers }),
//           fetch(`/api/advisors/mandatory-candidates/${id}`, { headers })
//         ]);
//         const pJson = await pRes.json();
//         const mJson = await mRes.json();
//         if (pRes.ok) setPrefData(pJson.data);
//         if (mRes.ok) setMandData(mJson.data);
//       }
//     } catch (err) {
//       console.error('Error loading tab sub-data:', err);
//     } finally {
//       setSubLoading(false);
//     }
//   }, [id, selectedYear, academicData, prefData]);

//   const handleTabSwitch = (tab) => {
//     setActiveTab(tab);
//     setSearchParams({ tab });
//     loadTabData(tab);
//   };

//   const handleDownloadPDF = async () => {
//     try {
//       const token = getAuthToken();
//       const res = await fetch(`/api/advisors/transcript/${id}/${selectedYear}/pdf`, {
//         headers: { 'Authorization': `Bearer ${token}` }
//       });
//       const blob = await res.blob();
//       const url = window.URL.createObjectURL(blob);
//       const link = document.createElement('a');
//       link.href = url;
//       link.setAttribute('download', `Transcript_${id}_${selectedYear}.pdf`);
//       document.body.appendChild(link);
//       link.click();
//       link.parentNode.removeChild(link);
//     } catch (err) {
//       console.error('PDF download failed:', err);
//     }
//   };

//   if (loading) return <div className="state-message" style={{ padding: '2rem', textAlign: 'center' }}>Loading student details...</div>;
//   if (error || !student) return <div className="admin-alert-error" style={{ margin: '2rem' }}>{error || 'Student not found.'}</div>;

//   return (
//     <div className="extra-hours-container">
//       <div className="extra-hours-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
//         <div>
//           <h2>Student Advising Hub: {student.fullName}</h2>
//           <p>ID: {student.studentId} | {student.faculty} - {student.major}</p>
//         </div>
//         <div style={{ display: 'flex', gap: '8px' }}>
//           <button type="button" className="btn-secondary" onClick={() => navigate('/advisor/students')}>
//             Back to Roster
//           </button>
//           <button type="button" className="btn-primary" onClick={() => navigate(`/advisor/schedule/${id}`)}>
//             Manage Schedule
//           </button>
//         </div>
//       </div>

//       {/* Professional Section Tabs Navigation with Gold Underline Active State */}
//       <div className="advisor-tabs-container">
//         <button
//           type="button"
//           className={`advisor-tab-item ${activeTab === 'overview' ? 'active' : ''}`}
//           onClick={() => handleTabSwitch('overview')}
//         >
//           Profile Overview
//         </button>
//         <button
//           type="button"
//           className={`advisor-tab-item ${activeTab === 'academic' ? 'active' : ''}`}
//           onClick={() => handleTabSwitch('academic')}
//         >
//           Academic Records & Transcript
//         </button>
//         <button
//           type="button"
//           className={`advisor-tab-item ${activeTab === 'advising' ? 'active' : ''}`}
//           onClick={() => handleTabSwitch('advising')}
//         >
//           Preferences & Mandatory Candidates
//         </button>
//       </div>

//       {/* TAB 1: PROFILE OVERVIEW */}
//       {activeTab === 'overview' && (
//         <div className="content-section-box" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
//           <div>
//             <label className="review-meta-label">Full Name</label>
//             <div style={{ fontSize: '1.05rem', fontWeight: '500', marginBottom: '1rem', color: 'var(--admin-ink)' }}>{student.fullName}</div>

//             <label className="review-meta-label">GUC Email</label>
//             <div style={{ fontSize: '0.95rem', marginBottom: '1rem', color: 'var(--admin-ink)' }}>{student.gucEmail}</div>

//             <label className="review-meta-label">Academic Standing</label>
//             <div style={{ fontSize: '0.95rem', marginBottom: '1rem', color: 'var(--admin-ink)' }}>{student.academicStanding}</div>
          
//             <label className="review-meta-label">GPA</label>
//             <div style={{ fontSize: '0.95rem', marginBottom: '1rem', color: 'var(--admin-ink)' }}>{student.gpa}</div>
//           </div>
//           <div>
//             <label className="review-meta-label">Current Semester & Group</label>
//             <div style={{ fontSize: '0.95rem', marginBottom: '1rem', color: 'var(--admin-ink)' }}>Semester {student.currentSemester} (Group {student.studyGroup})</div>

//             <label className="review-meta-label">Advisor</label>
//             <div style={{ fontSize: '0.95rem', marginBottom: '1rem', color: 'var(--admin-ink)' }}>{student.assignedAdvisor?.name || student.advisor?.name || student.advisor || 'Unassigned'}</div>

//             <label className="review-meta-label">Workflow Status</label>
//             <div style={{ marginBottom: '1rem' }}>
//               <StatusBadge status={student.workflowStatus || student.workflow || 'Not Started'} />
//             </div>

//             <label className="review-meta-label">Blocking Step</label>
//             <div style={{ fontSize: '0.95rem', marginBottom: '1rem', color: 'var(--admin-ink)' }}>{student.blockingStep || student.blocking || 'None'}</div>
//           </div>
//         </div>
//       )}

//       {/* TAB 2: ACADEMIC RECORDS & TRANSCRIPTS */}
//       {activeTab === 'academic' && (
//         <div className="content-section-box">
//           {subLoading && <div className="state-message">Loading records...</div>}
//           {!subLoading && academicData && (
//             <div>
//               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
//                 <div style={{ display: 'flex', gap: '6px' }}>
//                   {['completed', 'current', 'remaining'].map((tab) => (
//                     <button
//                       key={tab}
//                       type="button"
//                       className={`btn-secondary view-section-btn ${historyTab === tab ? 'active' : ''}`}
//                       style={{ fontSize: '12px', padding: '4px 12px', height: '34px' }}
//                       onClick={() => setHistoryTab(tab)}
//                     >
//                       {tab.charAt(0).toUpperCase() + tab.slice(1)} ({academicData[`${tab}Courses`]?.length || 0})
//                     </button>
//                   ))}
//                 </div>
//                 <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
//                   <select
//                     className="filter-select"
//                     value={selectedYear}
//                     onChange={(e) => {
//                       setSelectedYear(e.target.value);
//                       loadTabData('academic', e.target.value);
//                     }}
//                     style={{ padding: '6px 10px', fontSize: '12px', height: '34px' }}
//                   >
//                     <option value="2023-2024">2023-2024</option>
//                     <option value="2022-2023">2022-2023</option>
//                     <option value="2021-2022">2021-2022</option>
//                   </select>
//                   <button type="button" className="btn-secondary" style={{ fontSize: '12px', height: '34px' }} onClick={handleDownloadPDF}>
//                     Download PDF
//                   </button>
//                 </div>
//               </div>

//               <div className="admin-table-wrapper">
//                 <table className="admin-table">
//                   <thead>
//                     <tr>
//                       <th>Course Code</th>
//                       <th>Course Name</th>
//                       <th>Credit Hours</th>
//                       <th className="text-right">Grade / Status</th>
//                     </tr>
//                   </thead>
//                   <tbody>
//                     {academicData[`${historyTab}Courses`]?.length === 0 ? (
//                       <tr><td colSpan="4" className="text-center">No courses found in this category.</td></tr>
//                     ) : (
//                       academicData[`${historyTab}Courses`]?.map((c, i) => (
//                         <tr key={i}>
//                           <td><strong>{c.courseCode}</strong></td>
//                           <td>{c.courseName}</td>
//                           <td>{c.creditHours} hrs</td>
//                           <td className="text-right">
//                             <span className="badge-hours">{c.grade || c.status || 'Active'}</span>
//                           </td>
//                         </tr>
//                       ))
//                     )}
//                   </tbody>
//                 </table>
//               </div>
//             </div>
//           )}
//         </div>
//       )}

//       {/* TAB 3: PREFERENCES & MANDATORY CANDIDATES */}
//       {activeTab === 'advising' && (
//         <div className="content-section-box">
//           {subLoading && <div className="state-message">Loading advising data...</div>}
//           {!subLoading && prefData && mandData && (
//             <div className="equal-cards-grid">
//               <div className="equal-height-card">
//                 <div>
//                   <h4>Scheduling Preferences</h4>
//                   <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', color: 'var(--admin-ink)' }}>
//                     <div><strong>Status:</strong> {prefData.hasSubmittedPreferences ? 'SUBMITTED' : 'NOT SUBMITTED'}</div>
//                     <div><strong>Preferred Days Off:</strong> {prefData.preferences?.preferredDaysOff?.join(', ') || 'None'}</div>
//                     <div><strong>Preferred Time Slots:</strong> {prefData.preferences?.preferredTimeSlots?.join(', ') || 'None'}</div>
//                   </div>
//                 </div>
//               </div>

//               <div className="equal-height-card">
//                 <div>
//                   <h4>Mandatory Candidates</h4>
//                   <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', color: 'var(--admin-ink)' }}>
//                     <div><strong>Failed Course Candidates:</strong> {mandData.summary.totalFailedCandidates}</div>
//                     <div><strong>Unattended Core Candidates:</strong> {mandData.summary.totalUnattendedCandidates}</div>
//                   </div>
//                 </div>
//                 <div style={{ marginTop: '16px' }}>
//                   <button
//                     type="button"
//                     className="btn-primary-sm"
//                     onClick={() => navigate(`/advisor/schedule-builder?studentId=${encodeURIComponent(id)}`)}
//                   >
//                     Open in Schedule Builder
//                   </button>
//                 </div>
//               </div>
//             </div>
//           )}
//         </div>
//       )}
//     </div>
//   );
// }

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { getAuthToken } from '../../services/authStorage';
import { studentService } from '../../services/studentService';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import '../../components/common/ExtraHours/extraHours.css';

export default function StudentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentTab = searchParams.get('tab') || 'overview';
  const [activeTab, setActiveTab] = useState(currentTab);

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Advising Status states
  const [advisingStatus, setAdvisingStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');

  const [academicData, setAcademicData] = useState(null);
  const [transcriptData, setTranscriptData] = useState(null);
  const [selectedYear, setSelectedYear] = useState('2023-2024');
  const [prefData, setPrefData] = useState(null);
  const [mandData, setMandData] = useState(null);
  const [historyTab, setHistoryTab] = useState('completed');
  const [subLoading, setSubLoading] = useState(false);

  useEffect(() => {
    const tabFromUrl = searchParams.get('tab') || 'overview';
    setActiveTab(tabFromUrl);
    if (tabFromUrl !== 'overview') {
      loadTabData(tabFromUrl);
    }
  }, [searchParams]);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        setLoading(true);
        const token = getAuthToken();
        const response = await fetch(`/api/advisors/advising-students/${id}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.message || 'Student not found.');
        }
        const studentData = result.data;
        setStudent(studentData);
        loadAdvisingStatusData();
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchDetails();
    }
  }, [id]);

  const loadAdvisingStatusData = async () => {
    if (advisingStatus) return;
    setStatusLoading(true);
    setStatusError('');
    try {
      const statusData = await studentService.getAdvisingStatus(id);
      setAdvisingStatus(statusData);
    } catch (err) {
      console.error('Error loading advising status:', err);
      setStatusError(err.response?.data?.message || err.message || 'Could not load advising status.');
    } finally {
      setStatusLoading(false);
    }
  };

  const loadTabData = useCallback(async (tabName, year = selectedYear) => {
    setSubLoading(true);
    try {
      const token = getAuthToken();
      const headers = { 'Authorization': `Bearer ${token}` };

      if (tabName === 'academic' && (!academicData || year !== selectedYear)) {
        const [histRes, transRes] = await Promise.all([
          fetch(`/api/advisors/academic-history/${id}`, { headers }),
          fetch(`/api/advisors/transcript/${id}/${year}`, { headers })
        ]);
        const histJson = await histRes.json();
        const transJson = await transRes.json();
        if (histRes.ok) setAcademicData(histJson.data);
        if (transRes.ok) setTranscriptData(transJson.data);
      } else if (tabName === 'advising' && (!prefData || !mandData)) {
        const [pRes, mRes] = await Promise.all([
          fetch(`/api/advisors/scheduling-preferences/${id}`, { headers }),
          fetch(`/api/advisors/mandatory-candidates/${id}`, { headers })
        ]);
        const pJson = await pRes.json();
        const mJson = await mRes.json();
        if (pRes.ok) setPrefData(pJson.data);
        if (mRes.ok) setMandData(mJson.data);
      }
    } catch (err) {
      console.error('Error loading tab sub-data:', err);
    } finally {
      setSubLoading(false);
    }
  }, [id, selectedYear, academicData, prefData, mandData]);

  const handleTabSwitch = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
    if (tab !== 'overview') {
      loadTabData(tab);
    }
  };

  const handleDownloadPDF = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch(`/api/advisors/transcript/${id}/${selectedYear}/pdf`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Transcript_${id}_${selectedYear}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      console.error('PDF download failed:', err);
    }
  };

  if (loading) return <div className="state-message" style={{ padding: '2rem', textAlign: 'center' }}>Loading student details...</div>;
  if (error || !student) return <div className="admin-alert-error" style={{ margin: '2rem' }}>{error || 'Student not found.'}</div>;

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2>Student Advising Hub: {student.fullName}</h2>
          <p>ID: {student.studentId || student.studentID} | {student.faculty} - {student.major}</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="btn-secondary" onClick={() => navigate('/advisor/students')}>
            Back to Roster
          </button>
          <button type="button" className="btn-primary" onClick={() => navigate(`/advisor/schedule/${id}`)}>
            Manage Schedule
          </button>
        </div>
      </div>

      {/* Professional Section Tabs Navigation */}
      <div className="advisor-tabs-container">
        <button
          type="button"
          className={`advisor-tab-item ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => handleTabSwitch('overview')}
        >
          Profile Overview
        </button>
        <button
          type="button"
          className={`advisor-tab-item ${activeTab === 'academic' ? 'active' : ''}`}
          onClick={() => handleTabSwitch('academic')}
        >
          Academic Records & Transcript
        </button>
        <button
          type="button"
          className={`advisor-tab-item ${activeTab === 'advising' ? 'active' : ''}`}
          onClick={() => handleTabSwitch('advising')}
        >
          Preferences & Mandatory Candidates
        </button>
      </div>

      {/* TAB 1: PROFILE OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="content-section-box">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '2rem' }}>
            
            {/* Column 1: Core Bio & Identification */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h4 style={{ color: 'var(--admin-ink)', fontSize: '0.95rem', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '2px solid var(--admin-border)', paddingBottom: '0.35rem', margin: 0 }}>
                Personal Info
              </h4>
              <div>
                <label className="review-meta-label">Full Name</label>
                <div style={{ fontSize: '0.95rem', fontWeight: '500', color: 'var(--admin-ink)' }}>{student.fullName}</div>
              </div>
              <div>
                <label className="review-meta-label">Student ID</label>
                <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontFamily: 'monospace', fontWeight: '600' }}>
                  {student.studentId || student.studentID || 'N/A'}
                </div>
              </div>
              <div>
                <label className="review-meta-label">GUC Email</label>
                <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', wordBreak: 'break-all' }}>{student.gucEmail}</div>
              </div>
              <div>
                <label className="review-meta-label">Academic Standing</label>
                <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>{student.academicStanding}</div>
              </div>
              <div>
                <label className="review-meta-label">GPA</label>
                <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '500' }}>{student.gpa}</div>
              </div>
            </div>

            {/* Column 2: Academic Setup & Workflow State */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h4 style={{ color: 'var(--admin-ink)', fontSize: '0.95rem', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '2px solid var(--admin-border)', paddingBottom: '0.35rem', margin: 0 }}>
                Academic Setup
              </h4>
              <div>
                <label className="review-meta-label">Current Semester & Group</label>
                <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>Semester {student.currentSemester} (Group {student.studyGroup})</div>
              </div>
              <div>
                <label className="review-meta-label">Assigned Advisor</label>
                <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '600' }}>
                  {student.assignedAdvisor?.name || student.advisor?.name || student.advisor || 'Unassigned'}
                </div>
              </div>
              <div>
                <label className="review-meta-label">Workflow Status</label>
                <div style={{ marginTop: '2px' }}>
                  <StatusBadge status={student.workflowStatus || student.workflow || student.scheduleStatus || 'Not Started'} />
                </div>
              </div>
              <div>
                <label className="review-meta-label">Blocking Step</label>
                <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>{student.blockingStep || student.blocking || 'None'}</div>
              </div>
              <div>
                <label className="review-meta-label">Last Update Time</label>
                <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                  {(student.lastUpdate || student.statusUpdatedAt || student.updatedAt) 
                    ? new Date(student.lastUpdate || student.statusUpdatedAt || student.updatedAt).toLocaleString() 
                    : 'N/A'}
                </div>
              </div>
            </div>

            {/* Column 3: Advising Status Details */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h4 style={{ color: 'var(--admin-ink)', fontSize: '0.95rem', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '2px solid var(--admin-border)', paddingBottom: '0.35rem', margin: 0 }}>
                Advising Status
              </h4>
              {statusLoading ? (
                <div className="state-message" style={{ fontSize: '0.9rem', padding: '0.5rem 0' }}>Loading advising status...</div>
              ) : statusError ? (
                <div className="admin-alert-error" style={{ fontSize: '0.85rem', padding: '0.5rem' }}>{statusError}</div>
              ) : advisingStatus ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div>
                    <label className="review-meta-label">Advising Reason</label>
                    <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '500' }}>{advisingStatus.advisingReason || '—'}</div>
                  </div>
                  <div>
                    <label className="review-meta-label">Credit-Hour Allowance</label>
                    <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '500' }}>{advisingStatus.creditHourAllowance ? `${advisingStatus.creditHourAllowance} hours` : '—'}</div>
                  </div>
                  <div>
                    <label className="review-meta-label">Schedule Status</label>
                    <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '500' }}>{advisingStatus.scheduleStatus || '—'}</div>
                  </div>
                  <div>
                    <label className="review-meta-label">Bachelor Project Eligibility</label>
                    <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '500', marginTop: '2px' }}>
                      <span className={`status-badge ${advisingStatus.isEligibleForBachelorProject ? 'status-submitted' : 'status-pending'}`}>
                        {advisingStatus.isEligibleForBachelorProject ? 'Eligible' : 'Not Eligible'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <p style={{ color: 'var(--admin-muted)', fontSize: '0.95rem' }}>No advising status available.</p>
              )}
            </div>

          </div>
        </div>
      )}

      {/* TAB 2: ACADEMIC RECORDS & TRANSCRIPTS */}
      {activeTab === 'academic' && (
        <div className="content-section-box">
          {subLoading && <div className="state-message">Loading records...</div>}
          {!subLoading && academicData && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {['completed', 'current', 'remaining'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      className={`btn-secondary view-section-btn ${historyTab === tab ? 'active' : ''}`}
                      style={{ fontSize: '12px', padding: '4px 12px', height: '34px' }}
                      onClick={() => setHistoryTab(tab)}
                    >
                      {tab.charAt(0).toUpperCase() + tab.slice(1)} ({academicData[`${tab}Courses`]?.length || 0})
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <select
                    className="filter-select"
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(e.target.value);
                      loadTabData('academic', e.target.value);
                    }}
                    style={{ padding: '6px 10px', fontSize: '12px', height: '34px' }}
                  >
                    <option value="2023-2024">2023-2024</option>
                    <option value="2022-2023">2022-2023</option>
                    <option value="2021-2022">2021-2022</option>
                  </select>
                  <button type="button" className="btn-secondary" style={{ fontSize: '12px', height: '34px' }} onClick={handleDownloadPDF}>
                    Download PDF
                  </button>
                </div>
              </div>

              <div className="admin-table-wrapper">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Course Code</th>
                      <th>Course Name</th>
                      <th>Credit Hours</th>
                      <th className="text-right">Grade / Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {academicData[`${historyTab}Courses`]?.length === 0 ? (
                      <tr><td colSpan="4" className="text-center">No courses found in this category.</td></tr>
                    ) : (
                      academicData[`${historyTab}Courses`]?.map((c, i) => (
                        <tr key={i}>
                          <td><strong>{c.courseCode}</strong></td>
                          <td>{c.courseName}</td>
                          <td>{c.creditHours} hrs</td>
                          <td className="text-right">
                            <span className="badge-hours">{c.grade || c.status || 'Active'}</span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PREFERENCES & MANDATORY CANDIDATES */}
      {activeTab === 'advising' && (
        <div className="content-section-box">
          {subLoading && <div className="state-message">Loading advising data...</div>}
          {!subLoading && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '2rem' }}>
              
              {/* Column 1: Scheduling Preferences */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h4 style={{ color: 'var(--admin-ink)', fontSize: '0.95rem', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '2px solid var(--admin-border)', paddingBottom: '0.35rem', margin: 0 }}>
                  Scheduling Preferences
                </h4>
                <div>
                  <label className="review-meta-label">Submission Status</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '600' }}>
                    {prefData?.hasSubmittedPreferences ? 'SUBMITTED' : 'NOT SUBMITTED'}
                  </div>
                </div>
                <div>
                  <label className="review-meta-label">Preferred Days Off</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                    {prefData?.preferences?.preferredDaysOff?.join(', ') || 'None specified'}
                  </div>
                </div>
                <div>
                  <label className="review-meta-label">Preferred Time Slots</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                    {prefData?.preferences?.preferredTimeSlots?.join(', ') || 'None specified'}
                  </div>
                </div>
              </div>

              {/* Column 2: Mandatory Candidates */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h4 style={{ color: 'var(--admin-ink)', fontSize: '0.95rem', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '2px solid var(--admin-border)', paddingBottom: '0.35rem', margin: 0 }}>
                  Mandatory Candidates
                </h4>
                <div>
                  <label className="review-meta-label">Failed Course Candidates</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '500' }}>
                    {mandData?.summary?.totalFailedCandidates ?? 0}
                  </div>
                </div>
                <div>
                  <label className="review-meta-label">Unattended Core Candidates</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)', fontWeight: '500' }}>
                    {mandData?.summary?.totalUnattendedCandidates ?? 0}
                  </div>
                </div>
                <div style={{ marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    onClick={() => navigate(`/advisor/schedule-builder?studentId=${encodeURIComponent(id)}`)}
                  >
                    Open in Schedule Builder
                  </button>
                </div>
              </div>

            </div>
          )}
        </div>
      )}
    </div>
  );
}