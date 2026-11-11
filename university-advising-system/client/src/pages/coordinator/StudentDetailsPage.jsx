import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import { coordinatorService } from '../../services/coordinatorService';
import { formatDateTime } from '../../utils/dateUtils';
import ScheduleHistory from '../../components/common/ScheduleHistory/ScheduleHistory';
import { advisorService } from '../../services/advisorService';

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
  const [student, setStudent] = useState(null);
  const [advisingStatus, setAdvisingStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  // Requirement 123: Schedule Processing & Reopening History
  const [scheduleHistoryLogs, setScheduleHistoryLogs] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [draftPreferences, setDraftPreferences] = useState(null);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [draftError, setDraftError] = useState('');

  // Bachelor Project states
  const [bachelorModalOpen, setBachelorModalOpen] = useState(false);
  const [bachelorTerm, setBachelorTerm] = useState('');
  const [bachelorSubmitting, setBachelorSubmitting] = useState(false);
  const [bachelorError, setBachelorError] = useState('');
  const [bachelorSuccess, setBachelorSuccess] = useState('');
  const [bachelorProjectAlreadyAdded, setBachelorProjectAlreadyAdded] = useState(false);
  const [draftedCourses, setDraftedCourses] = useState([]); // [{courseCode, courseName, creditHours}]

  // Loads the draft schedule to compute the Bachelor Project rule audit (courses/counts).
  // Defined ABOVE useEffect so it's in scope when the effect calls it.
  const loadBachelorContext = useCallback(async () => {
    try {
      // use the shared axios wrapper — it injects Authorization automatically
      const res = await advisorService.getDraftSchedule(id);

      // backend shape: { success: true, data: { draft: {...}, ... } }
      const draft = res?.data?.draft || res?.data || null;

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

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        // The backend has getById in studentController
        const data = await studentService.getStudentDetails(id);
        setStudent(data);
        if (data.studentType === 'ADVISING') {
          fetchAdvisingStatus(id);
        }
      } catch (err) {
        console.error('Error loading details:', err);
      } finally {
        setLoading(false);
      }
    };

    const fetchAdvisingStatus = async (studentId) => {
      setStatusLoading(true);
      setStatusError('');
      try {
        const statusData = await studentService.getAdvisingStatus(studentId);
        setAdvisingStatus(statusData);
      } catch (err) {
        console.error('Error loading advising status:', err);
        setStatusError(err.response?.data?.message || 'Could not load advising status.');
      } finally {
        setStatusLoading(false);
      }
    };

    fetchDetails();

    const fetchHistory = async (studentId) => {
      setHistoryLoading(true);
      try {
        const token = localStorage.getItem('token') || '';
        const res = await fetch(`/api/activity/student/${studentId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const resJson = await res.json();
        if (res.ok) setScheduleHistoryLogs(resJson.data || []);
      } catch (err) {
        console.error('Error fetching schedule history:', err);
      } finally {
        setHistoryLoading(false);
      }
    };
    fetchHistory(id);

    // Fetch preferences on mount so the panel shows even when the draft
    // already exists on the server (i.e. it was created in a previous session).
    const fetchPreferences = async (studentId) => {
      try {
        const token = localStorage.getItem('token') || '';
        const res = await fetch(
          `/api/advisors/scheduling-preferences/${encodeURIComponent(studentId)}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        const json = await res.json();
        // Backend shape:
        //   { success, data: { studentDetails, hasSubmittedPreferences, preferences: { preferredDaysOff, preferredTimeSlots, notes } } }
        if (res.ok && json?.data?.hasSubmittedPreferences) {
          const prefs = json.data.preferences || {};
          setDraftPreferences({
            preferredDaysOff: prefs.preferredDaysOff || [],
            preferredTimeSlots: prefs.preferredTimeSlots || [],
            notes: prefs.notes || 'None',
          });
        } else {
          setDraftPreferences(null);
        }
      } catch (err) {
        console.error('Error fetching scheduling preferences:', err);
        setDraftPreferences(null);
      }
    };
    fetchPreferences(id);

    loadBachelorContext();
  }, [id, loadBachelorContext]);

  // Bachelor Project: add to draft via the same endpoint used by the Schedule Builder.
  const handleAddBachelorProject = async (termOverride) => {
    const targetTerm =
      termOverride ||
      advisingStatus?.currentTerm ||
      advisingStatus?.academicTerm ||
      `Winter ${new Date().getFullYear()}`;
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

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>;
  if (!student) return <div style={{ padding: '2rem', textAlign: 'center' }}>Student not found.</div>;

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
    Boolean(advisingStatus?.bachelorProjectEligibility) &&
    !bachelorProjectAlreadyAdded &&
    bachelorRuleViolations.length === 0;


  // schedule button
  const goToSchedule = () => {
    if (!student?.studentId) return;
    navigate(`/coordinator/schedule/${student.studentId}`);
  };

  const handleCreateDraft = async () => {
    if (!student?.studentId) return;
    setCreatingDraft(true);
    setDraftError('');
    try {
      // Adjust the term value / method name to match your coordinatorService
      const result = await coordinatorService.createDraftSchedule(student.studentId, 'Winter 2026');
      // If the backend returns preferences with hasSubmittedPreferences === true, show them.
      const prefs = result?.preferences;
      if (prefs && prefs.hasSubmittedPreferences) {
        setDraftPreferences({
          preferredDaysOff: prefs.preferredDaysOff || [],
          preferredTimeSlots: prefs.preferredTimeSlots || [],
          notes: prefs.notes || 'None',
        });
      } else {
        setDraftPreferences(null);
      }
      // Reflect the new workflow status locally so the button hides
      setStudent((prev) => ({ ...prev, workflowStatus: 'Draft' }));
    } catch (err) {
      console.error('Error creating draft:', err);
      setDraftError(err.response?.data?.message || 'Could not create draft schedule.');
    } finally {
      setCreatingDraft(false);
    }
  };

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h2 style={{ color: '#1e3a8a', marginBottom: '1.5rem', fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', lineHeight: 1.15 }}>Student Details</h2>

      {/* Details grid */}
      <div style={{
        background: '#fff',
        padding: '2rem',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '1.5rem'
      }}>
        {/* LEFT COLUMN */}
        <div>
          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Full Name</label>
          <div style={{ fontSize: '1.1rem', fontWeight: '500', marginBottom: '1rem' }}>{student.fullName}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>GUC Email</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.gucEmail}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Student ID</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.studentId}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Academic Standing</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.academicStanding}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>GPA</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.gpa}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Student Type</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.studentType}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Enrollment Status</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.enrollmentStatus}</div>

          {student.studentType === 'ADVISING' && (
            <div style={{ marginBottom: '1.5rem', padding: '1rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
              <h4 style={{ margin: '0 0 0.75rem', color: '#1e3a8a', fontSize: '1rem' }}>Advising Status</h4>
              {statusLoading ? (
                <div style={{ fontSize: '0.9rem', color: '#64748b' }}>Loading advising status…</div>
              ) : statusError ? (
                <div style={{ fontSize: '0.9rem', color: '#ef4444' }}>{statusError}</div>
              ) : advisingStatus ? (
                <div style={{ display: 'grid', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.25rem' }}>
                    <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Advising Reason</span>
                    <span style={{ fontSize: '0.9rem', fontWeight: '500' }}>{advisingStatus.advisingReason || '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.25rem' }}>
                    <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Credit-Hour Allowance</span>
                    <span style={{ fontSize: '0.9rem', fontWeight: '500' }}>{advisingStatus.creditHourAllowance ? `${advisingStatus.creditHourAllowance} hours` : '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.25rem' }}>
                    <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Schedule Status</span>
                    <span style={{ fontSize: '0.9rem', fontWeight: '500' }}>{advisingStatus.scheduleStatus || '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Bachelor Project Eligibility</span>
                    <span className={`status-badge ${advisingStatus.bachelorProjectEligibility ? 'status-pending' : 'status-submitted'}`}>
                      {advisingStatus.bachelorProjectEligibility ? 'Eligible' : 'Not Eligible'}
                    </span>                  
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: '0.9rem', color: '#64748b' }}>No advising status available for this student.</div>
              )}
            </div>
          )}

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Workflow Status</label>
          <div style={{ marginBottom: '1rem' }}>
            <StatusBadge status={student.workflowStatus || (student.studentType === 'NORMAL' ? 'Not Assigned' : 'Not Started')} />
          </div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Blocking Step</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.blockingStep || 'None'}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Last Updated</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>
            {(student.statusUpdatedAt || student.updatedAt) && new Date(student.statusUpdatedAt || student.updatedAt).toLocaleString()}
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div>
          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Faculty</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.faculty}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Major</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.major}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Current Semester</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.currentSemester}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Advisor</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.advisor?.name || student.advisor}</div>
        </div>

        {/* Student Scheduling Preferences — full-width row */}
        {(draftPreferences || (student.workflowStatus && student.workflowStatus !== 'Not Started')) && (
          <div style={{
            gridColumn: '1 / -1',
            background: draftPreferences ? '#fffbeb' : '#f8fafc',
            padding: '1rem',
            borderRadius: '8px',
            border: `1px solid ${draftPreferences ? '#fef3c7' : '#e2e8f0'}`,
            marginTop: '1rem'
          }}>
            <h4 style={{
              margin: '0 0 0.5rem',
              color: draftPreferences ? '#92400e' : '#64748b',
              fontSize: '0.9rem'
            }}>
              Student Scheduling Preferences
            </h4>
            {draftPreferences ? (
              <div style={{ fontSize: '0.85rem', color: '#b45309', display: 'grid', gap: '0.5rem' }}>
                <div><strong>Days Off:</strong> {draftPreferences.preferredDaysOff?.join(', ') || 'None'}</div>
                <div><strong>Time Slots:</strong> {draftPreferences.preferredTimeSlots?.join(', ') || 'None'}</div>
                <div><strong>Notes:</strong> {draftPreferences.notes || 'None'}</div>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                No scheduling preferences submitted by this student. Schedule can be created using standard academic rules.
              </p>
            )}
          </div>
        )}

        {/* Bachelor Project Eligibility — full-width row, same layout pattern as preferences */}
        {advisingStatus?.bachelorProjectEligibility && !bachelorProjectAlreadyAdded && (
          <div
            style={{
              gridColumn: '1 / -1',
              marginTop: '1rem',
              background: bachelorRuleViolations.length > 0 ? '#fef2f2' : '#fefce8',
              border: `1px solid ${bachelorRuleViolations.length > 0 ? '#fca5a5' : '#fde047'}`,
              borderRadius: 12,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <span
                  className="btn-primary"
                  style={{
                    display: 'inline-block',
                    borderRadius: 6,
                    padding: '3px 10px',
                    minHeight: 'unset',       // kill the button's tap-target min-height
                    height: 'auto',            // let it shrink to content
                    lineHeight: 1,             // tight line box → no extra vertical space
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    verticalAlign: 'middle',   // keeps it aligned with surrounding text
                  }}
                >
                  Bachelor Project
                </span>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>
                  Eligible for Bachelor Project 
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

      {/* Advisor History */}
      <section style={{
        marginTop: '1.5rem',
        background: '#fff',
        padding: '2rem',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
      }}>
        {student.studentType === 'ADVISING' && (
          <div style={{ marginBottom: '2rem' }}>
            <h3 style={{ margin: '0 0 1rem', color: '#1e3a8a' }}>Schedule Processing History</h3>
            <ScheduleHistory studentId={id} />
          </div>
        )}
        <h3 style={{ margin: '0 0 1rem', color: '#1e3a8a' }}>Advisor History</h3>
        {student.advisorHistory?.length ? (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {[...student.advisorHistory].reverse().map((assignment, index) => (
              <div
                key={`${assignment.advisor?.id || 'unknown'}-${assignment.assignedAt || index}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  padding: '0.75rem 1rem',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                }}
              >
                <div>
                  <strong>{assignment.advisor?.name || 'Advisor unavailable'}</strong>
                  {assignment.advisor?.email && (
                    <div style={{ color: '#64748b', fontSize: '0.9rem' }}>
                      {assignment.advisor.email}
                    </div>
                  )}
                </div>
                <span style={{ color: '#64748b', fontSize: '0.9rem', textAlign: 'right' }}>
                  {assignment.removedAt ? 'Former advisor' : 'Current advisor'}
                  <br />
                  Assigned: {formatDateTime(assignment.assignedAt) || 'Date unavailable'}
                  <br />
                  Removed: {formatDateTime(assignment.removedAt) || 'Not removed'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ margin: 0, color: '#64748b' }}>No advisor assignment history is available.</p>
        )}
      </section>

      {/* Action buttons */}
      <div style={{ textAlign: 'right', marginTop: '0.5rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          onClick={() => navigate(`/coordinator/schedule-builder?studentId=${encodeURIComponent(student?.studentId || id)}`)}
          style={{
            background: '#1e3a8a',
            color: '#ffffff',
            border: 'none',
            padding: '10px 22px',
            borderRadius: 999,
            fontWeight: 700,
            cursor: 'pointer',
            fontSize: 14,
            boxShadow: '0 2px 6px rgba(30,58,138,0.3)',
          }}
        >
          Open Schedule Builder
        </button>
        {student.studentType === 'ADVISING' && student.workflowStatus !== 'Draft' && (
          <button
            onClick={handleCreateDraft}
            disabled={creatingDraft}
            style={{
              background: creatingDraft ? '#94a3b8' : '#1e3a8a',
              color: 'white',
              border: 'none',
              padding: '10px 22px',
              borderRadius: 999,
              fontWeight: 700,
              cursor: creatingDraft ? 'not-allowed' : 'pointer',
              fontSize: 14,
              boxShadow: '0 2px 6px rgba(30,58,138,0.3)',
            }}
          >
            {creatingDraft ? 'Creating draft...' : 'Create Draft Schedule'}
          </button>
        )}
        {(() => {
          // Show "View Schedule" for any student who has an actual schedule state.
          // 'Not Started' is the only workflow value that means "no draft, nothing processed",
          // so exclude it and show the button for everything else.
          const status = (student?.workflowStatus || '').toString();
          if (!status || status === 'Not Started') return null;

          return (
            <button
              onClick={goToSchedule}
              style={{
                background: '#F5C518',
                color: '#1A1A1A',
                border: 'none',
                padding: '10px 22px',
                borderRadius: 999,
                fontWeight: 700,
                cursor: 'pointer',
                fontSize: 14,
                boxShadow: '0 2px 6px rgba(245,197,24,0.4)',
              }}
            >
              View Schedule
            </button>
          );
        })()}
      </div>

      {draftError && (
        <div style={{ marginTop: '0.5rem', textAlign: 'right', fontSize: '0.85rem', color: '#ef4444' }}>
          {draftError}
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
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              width: 560,
              background: '#ffffff',
              borderRadius: 12,
              boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: '90vh',
              overflow: 'hidden',
            }}
          >
            {/* Head */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid #e5e5e5' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Add Bachelor Project</h3>
              <button
                type="button"
                onClick={() => setBachelorModalOpen(false)}
                disabled={bachelorSubmitting}
                style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#737373' }}
              >
                &times;
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' }}>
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
                <div><strong>ID:</strong> {student?.studentId || id}</div>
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

            {/* Foot */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '12px 20px', borderTop: '1px solid #e5e5e5' }}>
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