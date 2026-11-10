import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import { coordinatorService } from '../../services/coordinatorService';
import { formatDateTime } from '../../utils/dateUtils';
import ScheduleHistory from '../../components/common/ScheduleHistory/ScheduleHistory';

export default function StudentDetailsPage() {
  const { id } = useParams();
    const navigate = useNavigate();       //natalie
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


  }, [id]);

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>;
  if (!student) return <div style={{ padding: '2rem', textAlign: 'center' }}>Student not found.</div>;

   // schedule button
const goToSchedule = () => {
  if (!student?.studentId) return;
  navigate(`/coordinator/schedule/${student.studentId}`);
};
//natalie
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
      <h2 style={{ color: '#1e3a8a', marginBottom: '1.5rem' }}>Student Details</h2>
      <div style={{
        background: '#fff',
        padding: '2rem',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '1.5rem'
      }}>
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
                    <span style={{ fontSize: '0.9rem', fontWeight: '500' }}>{advisingStatus.isEligibleForBachelorProject ? 'Eligible' : 'Not Eligible'}</span>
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
      </div>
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
       {/* //schedule button starts here */}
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
    // Deliberately do NOT read advisingStatus.scheduleStatus here: calculateScheduleStatus()
    // returns 'Processed' as its default, which would show the button for students
    // who have never had a draft.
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
)};
  </div>
  );
}