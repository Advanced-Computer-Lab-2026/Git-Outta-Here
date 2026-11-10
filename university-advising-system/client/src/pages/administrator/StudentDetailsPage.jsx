import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import WeeklySchedule from '../../components/schedule/WeeklySchedule';
import ScheduleHistory from '../../components/common/ScheduleHistory/ScheduleHistory';
import './adminStudents.css';

const displayValue = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  return value;
};

const displayDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

function DetailField({ label, value }) {
  return (
    <div className="admin-student-details__field">
      <dt>{label}</dt>
      <dd>{displayValue(value)}</dd>
    </div>
  );
}

export default function StudentDetailsPage() {
  const { id } = useParams();
  const [student, setStudent] = useState(null);
  const [advisingStatus, setAdvisingStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');

  useEffect(() => {
    let isCurrent = true;

    const fetchDetails = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await studentService.getStudentDetails(id);
        if (isCurrent) {
          setStudent(data);
          // If the student is an advising student, fetch their specific status
          if (data.studentType === 'ADVISING') {
            fetchAdvisingStatus(id);
          }
        }
      } catch (err) {
        console.error('Error loading student details:', err);
        if (isCurrent) {
          setError(err.response?.data?.message || 'Could not load this student profile. Please try again.');
        }
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    const fetchAdvisingStatus = async (studentId) => {
      setStatusLoading(true);
      setStatusError('');
      try {
        const statusData = await studentService.getAdvisingStatus(studentId);
        if (isCurrent) setAdvisingStatus(statusData);
      } catch (err) {
        console.error('Error loading advising status:', err);
        if (isCurrent) {
          setStatusError(err.response?.data?.message || 'Could not load advising status.');
        }
      } finally {
        if (isCurrent) setStatusLoading(false);
      }
    };

    fetchDetails();
    return () => {
      isCurrent = false;
    };
  }, [id]);

  if (loading) {
    return <div className="admin-student-details__state">Loading student profile…</div>;
  }

  if (error || !student) {
    return (
      <div className="admin-student-details__state" role="alert">
        {error || 'Student not found.'}
      </div>
    );
  }

  const advisor = typeof student.advisor === 'object' && student.advisor !== null
    ? student.advisor
    : { name: student.advisor || 'No advisor assigned' };

  return (
    <div className="admin-student-details">
      <section className="admin-student-details__card">
        <div className="admin-student-details__left">
          <div className="admin-student-details__hero">
            <div className="admin-student-details__hero-copy">
              <h2>{displayValue(student.fullName)}</h2>
              <p className="admin-student-details__email">{displayValue(student.gucEmail)}</p>
              <div className="admin-student-details__badges">
                <span className="admin-student-details__badge admin-student-details__badge--yellow">
                  {displayValue(student.studentType)}
                </span>
                <span className="admin-student-details__badge">
                  {displayValue(student.enrollmentStatus)}
                </span>
              </div>
            </div>
          </div>

          <section className="admin-student-details__section">
            <dl className="admin-student-details__grid">
              <DetailField label="Student ID" value={student.studentId} />
              <DetailField label="Faculty" value={student.faculty} />
              <DetailField label="Major" value={student.major} />
              <DetailField label="Current Semester" value={student.currentSemester} />
              <DetailField label="Study Group" value={student.studyGroup} />
              <DetailField label="Academic Standing" value={student.academicStanding} />
              <DetailField label="GPA" value={student.gpa} />
              <DetailField label="Last Updated" value={displayDate(student.updatedAt)} />
            </dl>
          </section>

          {student.studentType === 'ADVISING' && (
            <section className="admin-student-details__section advising-status-section">
              <h3 className="admin-student-details__section-title">Advising Status</h3>
              {statusLoading ? (
                <div className="admin-student-details__loading">Loading advising status…</div>
              ) : statusError ? (
                <div className="admin-student-details__error">{statusError}</div>
              ) : advisingStatus ? (
                <dl className="admin-student-details__grid">
                  <DetailField label="Advising Reason" value={advisingStatus.advisingReason} />
                  <DetailField label="Credit-Hour Allowance" value={`${advisingStatus.creditHourAllowance} hours`} />
                  <DetailField label="Schedule Status" value={advisingStatus.scheduleStatus} />
                  <DetailField label="Bachelor Project Eligibility" value={advisingStatus.isEligibleForBachelorProject ? 'Eligible' : 'Not Eligible'} />
                </dl>
              ) : (
                <div className="admin-student-details__empty">No advising status available for this student.</div>
              )}
            </section>
          )}

          {student.studentType === 'ADVISING' && (
            <section className="admin-student-details__advisor">
              <h3>Assigned Advisor</h3>
              <p>{displayValue(advisor.name)}</p>
              {advisor.email && <p>{advisor.email}</p>}
            </section>
          )}

          {student.studentType === 'ADVISING' && (
            <section className="admin-student-details__section">
              <h3 className="admin-student-details__section-title">Schedule Processing History</h3>
              <ScheduleHistory studentId={id} />
            </section>
          )}
        </div>

        <section className="admin-student-details__schedule-panel">
          <h3>Weekly Schedule</h3>
          <WeeklySchedule adminView studentId={student.studentId} embedded />
        </section>
      </section>
    </div>
  );
}
