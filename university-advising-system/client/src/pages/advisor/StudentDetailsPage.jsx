// Requirements 70-82: Advisor Student Details Page
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { getAuthToken } from '../../services/authStorage';
import { studentService } from '../../services/studentService';
import { advisorService } from '../../services/advisorService'; 
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import '../../components/common/ExtraHours/extraHours.css';

// const REMOVAL_REASONS = [
//   {
//     key: 'FIRST_MAKEUP',
//     label: 'First makeup eligibility',
//     description: 'Incorrect mandatory designation — student is eligible for a first makeup.',
//   },
//   {
//     key: 'SECOND_MAKEUP',
//     label: 'Second makeup eligibility',
//     description: 'Only available when the student has 1 or 2 failed courses in semesters 1–6.',
//   },
//   {
//     key: 'INCORRECT_DESIGNATION',
//     label: 'Incorrect mandatory designation',
//     description: 'Course was flagged as mandatory in error.',
//   },
//   {
//     key: 'HOURS_EXCEEDED',
//     label: 'Completed more than 157 hours',
//     description: 'Deferral because the student has already exceeded 157 completed credit hours.',
//   },
//   {
//     key: 'RESTRICTED_PAIR',
//     label: 'Restricted pair deferral',
//     description: 'Deferral to avoid taking restricted pairs of CS, Math, or Physics in the same term.',
//   },
// ];

// Bachelor Project rules — mirrors backend HUMANITIES_COURSE_CODES + validateBachelorProjectConstraints
const HUMANITIES_COURSE_CODES = [
  'DE 101', 'DE 202', 'DE 303', 'DE 404',
  'HUMA 1001', 'MNGT 601',
];

const isHumanitiesCourse = (course) => {
  const code = (course?.courseCode || '').toUpperCase();
  const name = (course?.courseName || '').toLowerCase();
  return (
    HUMANITIES_COURSE_CODES.includes(code) ||
    name.includes('seminar') ||
    name.includes('introduction to management') ||
    name.includes('project management') ||
    name.includes('german')
  );
};

// Given "Winter 2026" → [{value:'Winter 2026'}, {value:'Spring 2026'}]
const buildBachelorTermOptions = (currentTermName) => {
  const match = (currentTermName || '').match(/([A-Za-z]+)\s*(\d{4})/);
  const year = match ? match[2] : String(new Date().getFullYear());
  return [
    { value: `Winter ${year}`, label: `Winter ${year}` },
    { value: `Spring ${year}`, label: `Spring ${year}` },
  ];
};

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

  // Bachelor Project states
  const [bachelorModalOpen, setBachelorModalOpen] = useState(false);
  const [bachelorTerm, setBachelorTerm] = useState('');
  const [bachelorSubmitting, setBachelorSubmitting] = useState(false);
  const [bachelorError, setBachelorError] = useState('');
  const [bachelorSuccess, setBachelorSuccess] = useState('');
  const [bachelorProjectAlreadyAdded, setBachelorProjectAlreadyAdded] = useState(false);
  const [draftedCourses, setDraftedCourses] = useState([]); // [{courseCode, courseName, creditHours}]



  // const [removalModalOpen, setRemovalModalOpen] = useState(false);
  // const [removalReason, setRemovalReason] = useState('');       // single-select key
  // const [removalCourseId, setRemovalCourseId] = useState('');   // ← was missing
  // const [removalSubmitting, setRemovalSubmitting] = useState(false);
  // const [removalError, setRemovalError] = useState('');
  // const [removalSuccess, setRemovalSuccess] = useState('');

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
        loadBachelorContext();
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

  // Loads the draft schedule to compute the Bachelor Project rule audit (courses/counts).
  const loadBachelorContext = useCallback(async () => {
    try {
      const token = getAuthToken();
      const headers = { 'Authorization': `Bearer ${token}` };

      // Draft (courses only — slots don't matter for the rule audit)
      const draftRes = await fetch(`/api/advisors/draft-schedule/${id}`, { headers });
      const draftJson = await draftRes.json();
      const draft = draftJson?.data?.draft || draftJson?.data || null;

      const courses = [
        ...(draft?.courses || []).map((c) => ({
          courseCode: c.course?.courseCode || c.courseCode,
          courseName: c.course?.courseName || c.courseName,
          creditHours: c.course?.creditHours || c.creditHours || 4,
        })),
        ...(draft?.slots || []).map((s) => ({
          courseCode: s.courseCode,
          courseName: s.courseName,
          creditHours: s.creditHours || 4,
        })),
      ];

      // de-dup by courseCode
      const seen = new Set();
      const uniq = courses.filter((c) => {
        if (!c.courseCode || seen.has(c.courseCode)) return false;
        seen.add(c.courseCode);
        return true;
      });

      setDraftedCourses(uniq);
      setBachelorProjectAlreadyAdded(
        uniq.some((c) => (c.courseCode || '').toUpperCase() === 'BACH801')
      );
    } catch (err) {
      console.warn('Could not load bachelor project context:', err);
    }
  }, [id]);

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

  // Bachelor Project: add to draft via the same endpoint used by the Schedule Builder.
  const handleAddBachelorProject = async (termOverride) => {
    const targetTerm = termOverride || bachelorCurrentTerm;
    setBachelorSubmitting(true);
    setBachelorError('');
    setBachelorSuccess('');
    try {
      await advisorService.addBachelorProject(id, {
        term: targetTerm,
        academicTerm: targetTerm,
      });
      setBachelorSuccess(`Bachelor Project added for ${targetTerm}.`);
      setBachelorProjectAlreadyAdded(true);
      // refresh draft context so the rule meter updates
      await loadBachelorContext();
      setTimeout(() => {
        setBachelorModalOpen(false);
        setBachelorSuccess('');
      }, 1200);
    } catch (err) {
      setBachelorError(
        err.response?.data?.message || 'Failed to add Bachelor Project.'
      );
    } finally {
      setBachelorSubmitting(false);
    }
  };

  // const toggleRemovalReason = (key) => {
  //   setRemovalReason((prev) => (prev === key ? '' : key));
  // };

  // const handleSubmitRemovalRequest = async () => {
  //   if (!removalCourseId) {
  //     setRemovalError('Select a course.');
  //     return;
  //   }
  //   if (!removalReason) {
  //     setRemovalError('Select a valid reason.');
  //     return;
  //   }
  //   setRemovalSubmitting(true);
  //   setRemovalError('');
  //   setRemovalSuccess('');
  //   try {
  //     await advisorService.requestMandatoryCourseRemoval(
  //       student.studentId || student.studentID,
  //       { courseId: removalCourseId, reason: removalReason }
  //     );
  //     setRemovalSuccess('Removal request submitted successfully.');
  //     setRemovalReason('');
  //     setRemovalCourseId('');
  //     setTimeout(() => {
  //       setRemovalModalOpen(false);
  //       setRemovalSuccess('');
  //     }, 1200);
  //   } catch (err) {
  //     setRemovalError(
  //       err.response?.data?.message || err.message || 'Could not submit removal request.'
  //     );
  //   } finally {
  //     setRemovalSubmitting(false);
  //   }
  // };
  
  if (loading) return <div className="state-message" style={{ padding: '2rem', textAlign: 'center' }}>Loading student details...</div>;
  if (error || !student) return <div className="admin-alert-error" style={{ margin: '2rem' }}>{error || 'Student not found.'}</div>;

  // ----- Bachelor Project derivation -----
  const draftCoursesList = draftedCourses.filter(
    (c) => (c.courseCode || '').toUpperCase() !== 'BACH801'
  );

  const totalCourseCount = draftCoursesList.length;
  const coreCount = draftCoursesList.filter((c) => !isHumanitiesCourse(c)).length;
  const humanitiesCount = draftCoursesList.filter((c) => isHumanitiesCourse(c)).length;

  const bachelorRuleViolations = [];
  if (totalCourseCount >= 4) {
    bachelorRuleViolations.push(
      `Maximum of four courses total with the project. Draft has ${totalCourseCount}.`
    );
  }
  if (coreCount > 2) {
    bachelorRuleViolations.push(
      `Maximum of two core courses allowed. Draft has ${coreCount}.`
    );
  }
  if (humanitiesCount > 2) {
    bachelorRuleViolations.push(
      `Maximum of two humanities courses allowed. Draft has ${humanitiesCount}.`
    );
  }

  // The details page needs the current term; reuse advisingStatus if it has one,
  // otherwise default to "Winter {current year}" like the builder does.
  const bachelorCurrentTerm =
    advisingStatus?.currentTerm ||
    advisingStatus?.academicTerm ||
    `Winter ${new Date().getFullYear()}`;

  const bachelorTermOptions = buildBachelorTermOptions(bachelorCurrentTerm);

  const passedCreditHours =
    student?.passedCreditHours ??
    advisingStatus?.passedCreditHours ??
    0;

  const canAddBachelorProject =
    passedCreditHours >= 161 &&
    !bachelorProjectAlreadyAdded &&
    bachelorRuleViolations.length === 0;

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
          {/* <button
            type="button"
            className="btn-primary"
onClick={() => {
              setRemovalError('');
              setRemovalSuccess('');
              setRemovalReason('');
              setRemovalCourseId('');
              setRemovalModalOpen(true);
              if (!mandData) loadTabData('advising');
            }}
          >
            Request Mandatory Removal
          </button> */}
          <button
            type="button"
            className="btn-primary"
            onClick={() => navigate(`/advisor/schedule-builder?studentId=${encodeURIComponent(student.studentId || id)}`)}
          >
            Build Schedule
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

          {/* Bachelor Project Eligibility */}
          {passedCreditHours >= 161 && (
            <div
              style={{
                background: bachelorRuleViolations.length > 0 ? '#fef2f2' : '#fefce8',
                border: `1px solid ${bachelorRuleViolations.length > 0 ? '#fca5a5' : '#fde047'}`,
                borderRadius: 12,
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                marginTop: '1.5rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <span
                    className="btn-primary"
                    style={{
                      display: 'inline-block',
                      borderRadius: 6,
                      padding: '3px 10px',  // kill the button's tap-target min-height
                      height: 'auto',       
                      lineHeight: 1,             
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      verticalAlign: 'middle',   
                    }}
                  >
                    Bachelor Project
                  </span>
                  <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>
                    Eligible for Bachelor Project (Passed {passedCreditHours} Credit Hours)
                  </div>
                  <div style={{ fontSize: 11.5, color: '#737373', marginTop: 2 }}>
                    Must be taken in Winter or Spring of {bachelorCurrentTerm.split(' ').slice(-1)[0]}.
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setBachelorTerm(bachelorTermOptions[0].value);
                    setBachelorError('');
                    setBachelorSuccess('');
                    setBachelorModalOpen(true);
                  }}
                  disabled={!canAddBachelorProject}
                  title={
                    bachelorProjectAlreadyAdded
                      ? 'Bachelor Project is already added to this draft.'
                      : bachelorRuleViolations[0] ||
                        `Add Bachelor Project (choose Winter or Spring ${bachelorCurrentTerm.split(' ').slice(-1)[0]})`
                  }
                >
                  + Add Bachelor Project
                </button>
              </div>

              {/* Rule meter */}
              <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#525252', flexWrap: 'wrap' }}>
                <span><strong>{totalCourseCount}/4</strong> courses in draft</span>
                <span><strong>{coreCount}/2</strong> core</span>
                <span><strong>{humanitiesCount}/2</strong> humanities</span>
                {bachelorProjectAlreadyAdded && (
                  <span style={{ color: '#166534', fontWeight: 600 }}>✓ Project already added</span>
                )}
              </div>

              {bachelorRuleViolations.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 18, color: '#991b1b', fontSize: 12, lineHeight: 1.5 }}>
                  {bachelorRuleViolations.map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ul>
              )}

              <p style={{ margin: 0, fontSize: 11.5, color: '#737373', fontStyle: 'italic' }}>
                Humanities (German courses, Seminar, Introduction to Management, Project Management) count
                as extra hours and follow the extra-hours approval and payment flow.
              </p>
            </div>
          )}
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
                  <label className="review-meta-label">Ideal Days Off</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                    {prefData?.preferences?.preferredDaysOff?.join(', ') || 'None specified'}
                  </div>
                </div>
                <div>
                  <label className="review-meta-label">Preferred Days to Attend</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                    {prefData?.preferences?.preferredDaysToAttend?.join(', ') || 'None specified'}
                  </div>
                </div>
                <div>
                  <label className="review-meta-label">Avoided Days</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                    {prefData?.preferences?.avoidedDays?.join(', ') || 'None specified'}
                  </div>
                </div>
                <div>
                  <label className="review-meta-label">Preferred Time Slots</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                    {prefData?.preferences?.preferredTimeSlots?.map((t) => {
                      const s = String(t || '').trim().toLowerCase();
                      if (s === 'early morning' || s === 'first' || s === 'first slot') return 'Slot 1';
                      if (s === 'late morning' || s === 'second' || s === 'second slot') return 'Slot 2';
                      if (s === 'afternoon' || s === 'third' || s === 'third slot') return 'Slot 3';
                      if (s === 'late afternoon' || s === 'fourth' || s === 'fourth slot') return 'Slot 4';
                      if (s === 'evening' || s === 'fifth' || s === 'fifth slot') return 'Slot 5';
                      return t;
                    }).join(', ') || 'None specified'}
                  </div>
                </div>
                <div>
                  <label className="review-meta-label">Avoided Time Slots</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                    {prefData?.preferences?.avoidedTimeRanges?.map((t) => {
                      const s = String(t || '').trim().toLowerCase();
                      if (s === 'early morning' || s === 'first' || s === 'first slot') return 'Slot 1';
                      if (s === 'late morning' || s === 'second' || s === 'second slot') return 'Slot 2';
                      if (s === 'afternoon' || s === 'third' || s === 'third slot') return 'Slot 3';
                      if (s === 'late afternoon' || s === 'fourth' || s === 'fourth slot') return 'Slot 4';
                      if (s === 'evening' || s === 'fifth' || s === 'fifth slot') return 'Slot 5';
                      return t;
                    }).join(', ') || 'None specified'}
                  </div>
                </div>
                <div>
                  <label className="review-meta-label">Preferred Groups</label>
                  <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                    {prefData?.preferences?.preferredGroups?.join(', ') || 'None specified'}
                  </div>
                </div>
                {prefData?.preferences?.notes && prefData.preferences.notes !== 'None' && (
                  <div>
                    <label className="review-meta-label">Student Note</label>
                    <div style={{ fontSize: '0.95rem', color: 'var(--admin-ink)' }}>
                      {prefData.preferences.notes}
                    </div>
                  </div>
                )}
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

      {/* ==================================================================================== */}
      {/* MODAL: ADD BACHELOR PROJECT (Winter / Spring of current term's year) */}
      {/* ==================================================================================== */}
      {bachelorModalOpen && (
        <div
          className="asb-modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !bachelorSubmitting) setBachelorModalOpen(false);
          }}
        >
          <div className="asb-modal-box" style={{ width: 560 }}>
            <div className="asb-modal-head">
              <h3>Add Bachelor Project</h3>
              <button
                type="button"
                className="asb-modal-close"
                onClick={() => setBachelorModalOpen(false)}
                disabled={bachelorSubmitting}
              >
                &times;
              </button>
            </div>

            <div className="asb-modal-body">
              {/* Student summary */}
              <div
                style={{
                  background: '#faf9f5',
                  border: '1px solid #e5e5e5',
                  borderRadius: 10,
                  padding: 14,
                  fontSize: 13,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div><strong>Student:</strong> {student?.fullName}</div>
                <div><strong>ID:</strong> {student?.studentId || student?.studentID || id}</div>
                <div><strong>Passed Credit Hours:</strong> {passedCreditHours}</div>
              </div>

              {/* Term selector */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#171717' }}>
                  Select term for Bachelor Project
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {bachelorTermOptions.map((opt) => {
  const selected = bachelorTerm === opt.value;
  return (
    <button
      key={opt.value}
      type="button"
      onClick={() => setBachelorTerm(opt.value)}
      className={selected ? 'btn-primary' : 'btn-secondary'}
      style={{
        flex: 1,
        padding: '10px 14px',
        borderRadius: 10,
        fontWeight: 600,
        fontSize: 13,
        cursor: 'pointer',
      }}
      aria-pressed={selected}
    >
      {opt.label}
    </button>
  );
})}
                </div>
                <span style={{ fontSize: 11, color: '#737373' }}>
                  Only Winter or Spring of the current term's year ({bachelorCurrentTerm}) is allowed.
                </span>
              </div>

              {/* Rules summary */}
              <div
                style={{
                  background: '#fefce8',
                  border: '1px solid #fde047',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 12.5,
                  color: '#713f12',
                  lineHeight: 1.55,
                }}
              >
                <strong style={{ display: 'block', marginBottom: 4 }}>Bachelor Project Rules</strong>
                <ul style={{ margin: 0, paddingLeft: 16 }}>
                  <li>Up to <strong>four courses total</strong> with the project (currently {totalCourseCount}).</li>
                  <li>At most <strong>two core courses</strong> (currently {coreCount}).</li>
                  <li>At most <strong>two humanities courses</strong> (currently {humanitiesCount}).</li>
                  <li>Humanities = German courses, Seminar, Introduction to Management, Project Management.</li>
                  <li>Humanities are treated as <strong>extra hours</strong> and follow the extra-hours approval &amp; payment flow.</li>
                </ul>
              </div>

              {bachelorError && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fca5a5',
                    color: '#991b1b',
                    padding: 10,
                    borderRadius: 8,
                    fontSize: 12.5,
                  }}
                >
                  {bachelorError}
                </div>
              )}

              {bachelorSuccess && (
                <div
                  style={{
                    background: '#dcfce7',
                    color: '#166534',
                    padding: 10,
                    borderRadius: 8,
                    fontSize: 12.5,
                  }}
                >
                  {bachelorSuccess}
                </div>
              )}
            </div>

            <div className="asb-modal-foot">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setBachelorModalOpen(false)}
                disabled={bachelorSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={bachelorSubmitting || !bachelorTerm || bachelorRuleViolations.length > 0}
                onClick={() => handleAddBachelorProject(bachelorTerm)}
              >
                {bachelorSubmitting ? 'Adding...' : 'Confirm & Add Project'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}