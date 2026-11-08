import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useNavigate } from 'react-router-dom'; //natalie
import { studentService } from '../../services/studentService';
import { formatDateTime } from '../../utils/dateUtils';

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


  }, [id]);

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>;
  if (!student) return <div style={{ padding: '2rem', textAlign: 'center' }}>Student not found.</div>;

   // schedule button
const goToSchedule = () => {
  if (!student?.studentId) return;
  navigate(`/coordinator/schedule/${student.studentId}`);
};
//natalie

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
      </div>
      <section style={{
        marginTop: '1.5rem',
        background: '#fff',
        padding: '2rem',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
      }}>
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
<div style={{ gridColumn: '1 / -1', textAlign: 'right', marginTop: '0.5rem' }}>
  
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
      marginRight: '10px',
    }}
  >
    Open Schedule Builder
  </button>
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
</div>
{/* //ends here - natalie */}
    </div>
  );
}
